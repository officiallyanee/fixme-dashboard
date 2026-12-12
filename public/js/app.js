/**
* @license Apache-2.0
*
* Copyright (c) 2026 The Stdlib Authors.
*
* Licensed under the Apache License, Version 2.0 (the "License");
* you may not use this file except in compliance with the License.
* You may obtain a copy of the License at
*
*    http://www.apache.org/licenses/LICENSE-2.0
*
* Unless required by applicable law or agreed to in writing, software
* distributed under the License is distributed on an "AS IS" BASIS,
* WITHOUT WARRANTIES OR CONDITIONS OF ANY KIND, either express or implied.
* See the License for the specific language governing permissions and
* limitations under the License.
*/

(function mainWrapper() {
	'use strict';

	// VARIABLES //

	var THEME_STORAGE_KEY = 'stdlib-annotations-theme';
	var DATA_URL = './data/annotations.json';
	var YEAR_SEC = 365.25 * 86400;
	var state = {
		'includeNoColon': true,
		'pageSize': 100,
		'dataset': null,
		'filtered': [],
		'sort': 'file',
		'refTs': 0,
		'area': '',
		'role': '',
		'page': 1,
		'age': '',
		'tag': '',
		'q': ''
	};
	var dom = {};


	// FUNCTIONS //

	/**
	* Queries a single DOM element by ID.
	*
	* @private
	* @param {string} id - element identifier
	* @returns {(Element|null)} DOM element
	*/
	function byId( id ) {
		return document.getElementById( id );
	}

	/**
	* Creates a DOM element with optional class name and text content.
	*
	* @private
	* @param {string} tagName - HTML tag name
	* @param {string} [className] - CSS class name
	* @param {string} [text] - text content
	* @returns {Element} created element
	*/
	function createEl( tagName, className, text ) {
		var el;

		el = document.createElement( tagName );
		if ( className ) {
			el.className = className;
		}
		if ( text !== undefined && text !== null ) {
			el.textContent = String( text );
		}
		return el;
	}

	/**
	* Formats an integer with locale thousands separators.
	*
	* @private
	* @param {number} n - integer value
	* @returns {string} formatted number
	*/
	function formatNumber( n ) {
		return Number( n || 0 ).toLocaleString();
	}

	/**
	* Formats a concise display label for an annotation's file and line number.
	*
	* @private
	* @param {Object} item - annotation record
	* @returns {string} display label
	*/
	function formatDisplayLocation( item ) {
		var prefix;
		var file;

		prefix = 'lib/node_modules/';
		file = item.file || '';
		if ( file.indexOf( prefix ) === 0 ) {
			file = file.slice( prefix.length );
		}
		return file + '#L' + item.line;
	}

	/**
	* Builds a GitHub `blob/<sha>/<file>#L<line>` URL.
	*
	* ## Notes
	*
	* -   GitHub renders Markdown files by default, and line anchors only work in the source view (`?plain=1`).
	*
	* @private
	* @param {Object} meta - dataset metadata
	* @param {string} file - repository-relative file path
	* @param {number} line - 1-based line number
	* @returns {string} GitHub source URL
	*/
	function buildSourceUrl( meta, file, line ) {
		var query;
		var ref;

		query = ( /\.(?:md|markdown)$/i.test( file ) ) ? '?plain=1' : '';
		ref = ( meta && meta.sha ) ? meta.sha : ( ( meta && meta.ref ) || 'develop' );
		return 'https://github.com/stdlib-js/stdlib/blob/' + encodeURIComponent( ref ) + '/' + file + query + '#L' + line;
	}

	/**
	* Applies light or dark theme to the document root.
	*
	* @private
	* @param {string} theme - `'light'` or `'dark'`
	*/
	function applyTheme( theme ) {
		var next;

		next = ( theme === 'dark' ) ? 'dark' : 'light';
		document.documentElement.setAttribute( 'data-theme', next );
		if ( dom.themeToggle ) {
			dom.themeToggle.textContent = ( next === 'dark' ) ? 'Light theme' : 'Dark theme';
		}
	}

	/**
	* Saves an explicitly chosen theme.
	*
	* @private
	* @param {string} theme - `'light'` or `'dark'`
	*/
	function saveTheme( theme ) {
		try {
			window.localStorage.setItem( THEME_STORAGE_KEY, theme );
		} catch ( err ) {
			// Ignore storage errors in restricted environments.
		}
	}

	/**
	* Initializes the color theme from `localStorage` or system preference.
	*
	* @private
	*/
	function initTheme() {
		var saved;

		saved = '';
		try {
			saved = window.localStorage.getItem( THEME_STORAGE_KEY ) || '';
		} catch ( err ) {
			saved = '';
		}
		if ( !saved && window.matchMedia && window.matchMedia( '(prefers-color-scheme: dark)' ).matches ) {
			saved = 'dark';
		}
		applyTheme( saved || 'light' );
	}

	/**
	* Reads filter state from URL query parameters.
	*
	* @private
	*/
	function readQueryParams() {
		var params;
		var size;
		var page;

		if ( typeof window.URLSearchParams !== 'function' ) {
			return;
		}
		params = new window.URLSearchParams( window.location.search );
		state.tag = params.get( 'tag' ) || '';
		state.area = params.get( 'area' ) || '';
		state.role = params.get( 'role' ) || '';
		state.age = params.get( 'age' ) || '';
		state.q = params.get( 'q' ) || '';
		state.sort = params.get( 'sort' ) || 'file';
		if ( params.get( 'colon' ) === '1' ) {
			state.includeNoColon = false;
		}
		page = parseInt( params.get( 'page' ) || '1', 10 );
		state.page = ( page > 0 ) ? page : 1;
		size = parseInt( params.get( 'size' ) || '100', 10 );
		if ( size === 100 || size === 250 || size === 500 ) {
			state.pageSize = size;
		}
	}

	/**
	* Tests whether a `<select>` element has an option with a specified value.
	*
	* @private
	* @param {Element} select - `<select>` element
	* @param {string} value - option value
	* @returns {boolean} boolean indicating whether an option exists
	*/
	function hasOption( select, value ) {
		var i;

		for ( i = 0; i < select.options.length; i++ ) {
			if ( select.options[ i ].value === value ) {
				return true;
			}
		}
		return false;
	}

	/**
	* Reconciles filter state read from a URL with the loaded dataset so that every active filter is visible in the controls.
	*
	* @private
	* @param {Object} meta - dataset metadata
	*/
	function reconcileState( meta ) {
		var selects;
		var opt;
		var key;
		var i;

		// Ignore values which can never match:
		if ( state.tag && meta.keywords.indexOf( state.tag ) === -1 ) {
			state.tag = '';
		}
		if ( !hasOption( dom.sortSelect, state.sort ) ) {
			state.sort = 'file';
		}
		if ( !meta.ageEnabled || !hasOption( dom.ageSelect, state.age ) ) {
			state.age = '';
		}

		// An area or role can legitimately drop to zero annotations, so keep the filter and show it as empty:
		selects = {
			'area': dom.areaSelect,
			'role': dom.roleSelect
		};
		for ( i = 0; i < 2; i++ ) {
			key = [ 'area', 'role' ][ i ];
			if ( !hasOption( selects[ key ], state[ key ] ) ) {
				opt = createEl( 'option', '', state[ key ] + ' (0)' );
				opt.value = state[ key ];
				selects[ key ].appendChild( opt );
			}
		}
	}

	/**
	* Synchronizes current filter state to URL query parameters.
	*
	* @private
	*/
	function syncQueryParams() {
		var params;
		var query;
		var url;

		if ( typeof window.URLSearchParams !== 'function' || !window.history || !window.history.replaceState ) {
			return;
		}
		params = new window.URLSearchParams();
		if ( state.tag ) {
			params.set( 'tag', state.tag );
		}
		if ( state.area ) {
			params.set( 'area', state.area );
		}
		if ( state.role ) {
			params.set( 'role', state.role );
		}
		if ( state.age ) {
			params.set( 'age', state.age );
		}
		if ( state.q ) {
			params.set( 'q', state.q );
		}
		if ( state.sort && state.sort !== 'file' ) {
			params.set( 'sort', state.sort );
		}
		if ( !state.includeNoColon ) {
			params.set( 'colon', '1' );
		}
		if ( state.page > 1 ) {
			params.set( 'page', String( state.page ) );
		}
		if ( state.pageSize !== 100 ) {
			params.set( 'size', String( state.pageSize ) );
		}
		query = params.toString();
		url = window.location.pathname + ( query ? ( '?' + query ) : '' );
		window.history.replaceState( null, '', url );
	}

	/**
	* Returns sorted `[ key, count ]` pairs from a count map.
	*
	* @private
	* @param {Object} map - map of label to count
	* @returns {Array<Array>} sorted entries descending by count
	*/
	function sortedEntries( map ) {
		var keys;
		var out;
		var i;

		keys = Object.keys( map || {} );
		out = [];
		for ( i = 0; i < keys.length; i++ ) {
			out.push( [ keys[ i ], map[ keys[ i ] ] ] );
		}
		out.sort( function cmp( a, b ) {
			if ( b[ 1 ] !== a[ 1 ] ) {
				return b[ 1 ] - a[ 1 ];
			}
			if ( a[ 0 ] < b[ 0 ] ) {
				return -1;
			}
			if ( a[ 0 ] > b[ 0 ] ) {
				return 1;
			}
			return 0;
		});
		return out;
	}

	/**
	* Populates area/role `<select>` dropdowns and top-area quick filter chips.
	*
	* @private
	* @param {Object} stats - dataset stats object
	*/
	function renderFilterOptions( stats ) {
		var areas;
		var roles;
		var limit;
		var chip;
		var opt;
		var i;

		areas = sortedEntries( stats.byArea );
		roles = sortedEntries( stats.byRole );

		dom.areaSelect.innerHTML = '<option value="">All areas (' + areas.length + ')</option>';
		for ( i = 0; i < areas.length; i++ ) {
			opt = createEl( 'option', '', areas[ i ][ 0 ] + ' (' + formatNumber( areas[ i ][ 1 ] ) + ')' );
			opt.value = areas[ i ][ 0 ];
			dom.areaSelect.appendChild( opt );
		}

		dom.roleSelect.innerHTML = '<option value="">All roles (' + roles.length + ')</option>';
		for ( i = 0; i < roles.length; i++ ) {
			opt = createEl( 'option', '', roles[ i ][ 0 ] + ' (' + formatNumber( roles[ i ][ 1 ] ) + ')' );
			opt.value = roles[ i ][ 0 ];
			dom.roleSelect.appendChild( opt );
		}

		dom.areaChips.innerHTML = '';
		dom.areaChips.appendChild( createEl( 'span', 'chips-label', 'Top areas:' ) );
		limit = areas.length < 10 ? areas.length : 10;
		for ( i = 0; i < limit; i++ ) {
			chip = createEl( 'button', 'area-chip', areas[ i ][ 0 ] + ' (' + formatNumber( areas[ i ][ 1 ] ) + ')' );
			chip.type = 'button';
			chip.setAttribute( 'data-area', areas[ i ][ 0 ] );
			dom.areaChips.appendChild( chip );
		}
	}

	/**
	* Returns the age bucket (`'5y+'`, `'2-5y'`, `'1-2y'`, `'<1y'`, or `''`) for a Unix timestamp.
	*
	* @private
	* @param {number} ts - Unix timestamp in seconds
	* @returns {string} age bucket label
	*/
	function getAgeBucket( ts ) {
		var ageSec;

		if ( !ts || !state.refTs ) {
			return '';
		}
		ageSec = state.refTs - ts;
		if ( ageSec >= 5 * YEAR_SEC ) {
			return '5y+';
		}
		if ( ageSec >= 2 * YEAR_SEC ) {
			return '2-5y';
		}
		if ( ageSec >= YEAR_SEC ) {
			return '1-2y';
		}
		return '<1y';
	}

	/**
	* Formats a concise relative age string and CSS tier class for an item timestamp.
	*
	* @private
	* @param {number} ts - Unix timestamp in seconds
	* @returns {Object} `{ label, tierClass }`
	*/
	function formatRelativeAge( ts ) {
		var months;
		var years;
		var days;
		var diff;

		if ( !ts || !state.refTs ) {
			return { 'label': 'n/a', 'tierClass': 'age-mid' };
		}
		diff = Math.max( 0, state.refTs - ts );
		days = Math.floor( diff / 86400 );
		if ( days < 30 ) {
			return {
				'label': ( days <= 1 ) ? 'recent' : ( days + 'd ago' ),
				'tierClass': 'age-recent'
			};
		}
		months = Math.floor( days / 30.44 );
		if ( months < 24 ) {
			return {
				'label': months + 'mo ago',
				'tierClass': 'age-recent'
			};
		}
		years = Math.floor( diff / YEAR_SEC );
		return {
			'label': years + 'y ago',
			'tierClass': ( years >= 5 ) ? 'age-stale' : 'age-mid'
		};
	}

	/**
	* Renders snapshot metadata pills in the hero header.
	*
	* @private
	* @param {Object} dataset - full annotations payload
	*/
	function renderSnapshotMeta( dataset ) {
		var shortSha;
		var scanned;
		var commit;
		var meta;
		var link;
		var span;

		meta = dataset.meta;
		dom.snapshotMeta.innerHTML = '';

		span = createEl( 'span', '' );
		span.appendChild( createEl( 'span', '', 'Commit: ' ) );
		if ( meta.sha ) {
			shortSha = meta.sha.slice( 0, 8 );
			link = createEl( 'a', '', shortSha );
			link.href = 'https://github.com/stdlib-js/stdlib/tree/' + encodeURIComponent( meta.sha );
			link.target = '_blank';
			link.rel = 'noopener noreferrer';
			span.appendChild( link );
		} else {
			span.appendChild( createEl( 'strong', '', meta.ref || 'local' ) );
		}
		dom.snapshotMeta.appendChild( span );

		span = createEl( 'span', '' );
		span.appendChild( createEl( 'span', '', 'Files scanned: ' ) );
		span.appendChild( createEl( 'strong', '', formatNumber( meta.scannedFiles ) ) );
		dom.snapshotMeta.appendChild( span );

		if ( meta.commitDate || meta.scannedAt ) {
			commit = ( meta.commitDate || meta.scannedAt ).slice( 0, 10 );
			scanned = ( meta.scannedAt || '' ).slice( 0, 10 );
			span = createEl( 'span', '' );
			span.appendChild( createEl( 'span', '', meta.commitDate ? 'Commit date: ' : 'Scanned: ' ) );
			span.appendChild( createEl( 'strong', '', meta.commitDate ? commit : scanned ) );
			dom.snapshotMeta.appendChild( span );
		}

		if ( meta.ageEnabled && dataset.stats && dataset.stats.byAge && dataset.stats.byAge[ '5y+' ] > 0 ) {
			span = createEl( 'span', '' );
			span.appendChild( createEl( 'span', '', '5+ yr old: ' ) );
			span.appendChild( createEl( 'strong', '', formatNumber( dataset.stats.byAge[ '5y+' ] ) ) );
			dom.snapshotMeta.appendChild( span );
		}
	}

	/**
	* Renders clickable tag summary tabs.
	*
	* @private
	* @param {Object} dataset - full annotations payload
	*/
	function renderSummaryCards( dataset ) {
		var keywords;
		var label;
		var card;
		var tags;
		var tag;
		var i;

		keywords = ( dataset.meta && dataset.meta.keywords ) ? dataset.meta.keywords : [ 'TODO', 'FIXME', 'OPTIMIZE' ];
		tags = [ '' ].concat( keywords );
		dom.summaryCards.innerHTML = '';

		for ( i = 0; i < tags.length; i++ ) {
			tag = tags[ i ];
			card = createEl( 'button', 'summary-card' + ( state.tag === tag ? ' is-active' : '' ) );
			card.type = 'button';
			card.setAttribute( 'data-tag', tag );

			label = ( tag === '' ) ? 'All' : tag;
			card.appendChild( createEl( 'span', '', label ) );
			card.appendChild( createEl( 'span', 'summary-card-count', '(' + formatNumber( tag === '' ? dataset.stats.total : ( dataset.stats.byTag[ tag ] || 0 ) ) + ')' ) );
			dom.summaryCards.appendChild( card );
		}
	}

	/**
	* Updates active visual highlights on summary cards and area chips.
	*
	* @private
	*/
	function updateActiveIndicators() {
		var cards;
		var chips;
		var val;
		var i;

		cards = dom.summaryCards.querySelectorAll( '.summary-card' );
		for ( i = 0; i < cards.length; i++ ) {
			val = cards[ i ].getAttribute( 'data-tag' ) || '';
			if ( val === state.tag ) {
				cards[ i ].classList.add( 'is-active' );
			} else {
				cards[ i ].classList.remove( 'is-active' );
			}
		}

		chips = dom.areaChips.querySelectorAll( '.area-chip' );
		for ( i = 0; i < chips.length; i++ ) {
			val = chips[ i ].getAttribute( 'data-area' ) || '';
			if ( val === state.area ) {
				chips[ i ].classList.add( 'is-active' );
			} else {
				chips[ i ].classList.remove( 'is-active' );
			}
		}
	}

	/**
	* Applies filters and sorting to `state.dataset.items` and renders the current page.
	*
	* @private
	*/
	function applyFiltersAndRender() {
		var totalPages;
		var filtered;
		var needle;
		var items;
		var item;
		var i;

		if ( !state.dataset ) {
			return;
		}
		items = state.dataset.items || [];
		needle = state.q.replace( /^\s+|\s+$/g, '' ).toLowerCase();
		filtered = [];

		for ( i = 0; i < items.length; i++ ) {
			item = items[ i ];
			if ( state.tag && item.tag !== state.tag ) {
				continue;
			}
			if ( state.area && item.area !== state.area ) {
				continue;
			}
			if ( state.role && item.role !== state.role ) {
				continue;
			}
			if ( state.age && getAgeBucket( item.touchedTs ) !== state.age ) {
				continue;
			}
			if ( !state.includeNoColon && !item.hasColon ) {
				continue;
			}
			if ( needle ) {
				if (
					item.tag.toLowerCase().indexOf( needle ) === -1 &&
					item.file.toLowerCase().indexOf( needle ) === -1 &&
					item.text.toLowerCase().indexOf( needle ) === -1 &&
					( item.pkg || '' ).toLowerCase().indexOf( needle ) === -1 &&
					item.area.toLowerCase().indexOf( needle ) === -1
				) {
					continue;
				}
			}
			filtered.push( item );
		}

		filtered.sort( function cmp( a, b ) {
			var ka;
			var kb;

			if ( state.sort === 'oldest' ) {
				ka = a.touchedTs || Number.MAX_SAFE_INTEGER;
				kb = b.touchedTs || Number.MAX_SAFE_INTEGER;
				if ( ka !== kb ) {
					return ka - kb;
				}
			} else if ( state.sort === 'newest' ) {
				ka = a.touchedTs || 0;
				kb = b.touchedTs || 0;
				if ( ka !== kb ) {
					return kb - ka;
				}
			} else if ( state.sort === 'tag' ) {
				ka = a.tag;
				kb = b.tag;
				if ( ka < kb ) {
					return -1;
				}
				if ( ka > kb ) {
					return 1;
				}
			} else if ( state.sort === 'area' ) {
				ka = a.area;
				kb = b.area;
				if ( ka < kb ) {
					return -1;
				}
				if ( ka > kb ) {
					return 1;
				}
			} else if ( state.sort === 'role' ) {
				ka = a.role;
				kb = b.role;
				if ( ka < kb ) {
					return -1;
				}
				if ( ka > kb ) {
					return 1;
				}
			}
			if ( a.file < b.file ) {
				return -1;
			}
			if ( a.file > b.file ) {
				return 1;
			}
			return a.line - b.line;
		});

		state.filtered = filtered;
		totalPages = Math.max( 1, Math.ceil( filtered.length / state.pageSize ) );
		if ( state.page > totalPages ) {
			state.page = totalPages;
		}
		updateActiveIndicators();
		syncQueryParams();
		renderTablePage( totalPages );
	}

	/**
	* Renders the current page of filtered annotations into the table.
	*
	* @private
	* @param {number} totalPages - total number of pages
	*/
	function renderTablePage( totalPages ) {
		var commitLink;
		var ageInfo;
		var frag;
		var meta;
		var item;
		var link;
		var td1;
		var td2;
		var td3;
		var td4;
		var td5;
		var start;
		var end;
		var tr;
		var i;

		meta = state.dataset.meta;
		start = ( state.page - 1 ) * state.pageSize;
		end = Math.min( start + state.pageSize, state.filtered.length );

		if ( state.filtered.length === 0 ) {
			dom.resultsCount.textContent = '0 matching annotations';
		} else {
			dom.resultsCount.textContent = 'Showing ' + formatNumber( start + 1 ) + '–' + formatNumber( end ) + ' of ' + formatNumber( state.filtered.length ) + ' matching annotations';
		}

		dom.pageIndicator.textContent = 'Page ' + state.page + ' of ' + totalPages;
		dom.prevBtn.disabled = state.page <= 1;
		dom.nextBtn.disabled = state.page >= totalPages;

		dom.tbody.innerHTML = '';
		if ( state.filtered.length === 0 ) {
			tr = createEl( 'tr' );
			td1 = createEl( 'td', 'empty-cell', 'No annotations match the active filters.' );
			td1.colSpan = 5;
			tr.appendChild( td1 );
			dom.tbody.appendChild( tr );
			return;
		}

		frag = document.createDocumentFragment();
		for ( i = start; i < end; i++ ) {
			item = state.filtered[ i ];
			tr = createEl( 'tr' );

			td1 = createEl( 'td', 'col-tag' );
			td1.appendChild( createEl( 'span', 'tag-label tag-' + item.tag, item.tag ) );
			if ( !item.hasColon ) {
				td1.appendChild( createEl( 'span', 'muted-sub', '(no colon)' ) );
			}
			tr.appendChild( td1 );

			td2 = createEl( 'td', 'col-area' );
			td2.appendChild( createEl( 'div', 'area-name', item.area ) );
			td2.appendChild( createEl( 'span', 'muted-sub', item.role ) );
			tr.appendChild( td2 );

			td3 = createEl( 'td', 'col-age' );
			if ( item.touchedAt ) {
				if ( item.blameSha ) {
					commitLink = createEl( 'a', 'age-date', item.touchedAt );
					commitLink.href = 'https://github.com/stdlib-js/stdlib/commit/' + encodeURIComponent( item.blameSha );
					commitLink.target = '_blank';
					commitLink.rel = 'noopener noreferrer';
					td3.appendChild( commitLink );
				} else {
					td3.appendChild( createEl( 'span', 'age-date', item.touchedAt ) );
				}
				ageInfo = formatRelativeAge( item.touchedTs );
				td3.appendChild( createEl( 'span', 'muted-sub' + ( ageInfo.tierClass === 'age-stale' ? ' age-stale-text' : '' ), ageInfo.label ) );
			} else {
				td3.appendChild( createEl( 'span', 'muted-sub', '—' ) );
			}
			tr.appendChild( td3 );

			td4 = createEl( 'td', 'col-file' );
			link = createEl( 'a', 'file-link', formatDisplayLocation( item ) );
			link.href = buildSourceUrl( meta, item.file, item.line );
			link.title = item.file + '#L' + item.line;
			link.target = '_blank';
			link.rel = 'noopener noreferrer';
			td4.appendChild( link );
			tr.appendChild( td4 );

			td5 = createEl( 'td', 'col-text annotation-text', item.text || '(no comment text)' );
			tr.appendChild( td5 );

			frag.appendChild( tr );
		}
		dom.tbody.appendChild( frag );
	}

	/**
	* Syncs UI form controls from `state`.
	*
	* @private
	*/
	function syncControlsFromState() {
		dom.searchInput.value = state.q;
		dom.areaSelect.value = state.area;
		dom.roleSelect.value = state.role;
		dom.ageSelect.value = state.age;
		dom.sortSelect.value = state.sort;
		dom.colonCheckbox.checked = state.includeNoColon;
		dom.pageSizeSelect.value = String( state.pageSize );
	}

	/**
	* Registers DOM event handlers.
	*
	* @private
	*/
	function bindEvents() {
		dom.themeToggle.addEventListener( 'click', function onToggle() {
			var cur;

			cur = document.documentElement.getAttribute( 'data-theme' );
			cur = ( cur === 'dark' ) ? 'light' : 'dark';
			applyTheme( cur );
			saveTheme( cur );
		});

		dom.summaryCards.addEventListener( 'click', function onCardClick( e ) {
			var target;

			target = e.target.closest( '.summary-card' );
			if ( !target ) {
				return;
			}
			state.tag = target.getAttribute( 'data-tag' ) || '';
			state.page = 1;
			applyFiltersAndRender();
		});

		dom.areaChips.addEventListener( 'click', function onChipClick( e ) {
			var target;
			var area;

			target = e.target.closest( '.area-chip' );
			if ( !target ) {
				return;
			}
			area = target.getAttribute( 'data-area' ) || '';
			state.area = ( state.area === area ) ? '' : area;
			state.page = 1;
			dom.areaSelect.value = state.area;
			applyFiltersAndRender();
		});

		dom.searchInput.addEventListener( 'input', function onSearch() {
			state.q = dom.searchInput.value;
			state.page = 1;
			applyFiltersAndRender();
		});

		dom.areaSelect.addEventListener( 'change', function onAreaChange() {
			state.area = dom.areaSelect.value;
			state.page = 1;
			applyFiltersAndRender();
		});

		dom.roleSelect.addEventListener( 'change', function onRoleChange() {
			state.role = dom.roleSelect.value;
			state.page = 1;
			applyFiltersAndRender();
		});

		dom.ageSelect.addEventListener( 'change', function onAgeChange() {
			state.age = dom.ageSelect.value;
			state.page = 1;
			applyFiltersAndRender();
		});

		dom.sortSelect.addEventListener( 'change', function onSortChange() {
			state.sort = dom.sortSelect.value;
			state.page = 1;
			applyFiltersAndRender();
		});

		dom.colonCheckbox.addEventListener( 'change', function onColonToggle() {
			state.includeNoColon = dom.colonCheckbox.checked;
			state.page = 1;
			applyFiltersAndRender();
		});

		dom.pageSizeSelect.addEventListener( 'change', function onSizeChange() {
			state.pageSize = parseInt( dom.pageSizeSelect.value, 10 ) || 100;
			state.page = 1;
			applyFiltersAndRender();
		});

		dom.prevBtn.addEventListener( 'click', function onPrev() {
			if ( state.page > 1 ) {
				state.page -= 1;
				applyFiltersAndRender();
			}
		});

		dom.nextBtn.addEventListener( 'click', function onNext() {
			state.page += 1;
			applyFiltersAndRender();
		});

		dom.resetBtn.addEventListener( 'click', function onReset() {
			state.tag = '';
			state.area = '';
			state.role = '';
			state.age = '';
			state.q = '';
			state.sort = 'file';
			state.includeNoColon = true;
			state.page = 1;
			state.pageSize = 100;
			syncControlsFromState();
			applyFiltersAndRender();
		});

		dom.copyBtn.addEventListener( 'click', function onCopy() {
			var orig;

			if ( !navigator.clipboard || !navigator.clipboard.writeText ) {
				return;
			}
			orig = dom.copyBtn.textContent;
			navigator.clipboard.writeText( window.location.href ).then( function onCopied() {
				dom.copyBtn.textContent = 'Copied!';
				window.setTimeout( function restore() {
					dom.copyBtn.textContent = orig;
				}, 1500 );
			});
		});

		document.addEventListener( 'keydown', function onKey( e ) {
			var tag;

			tag = ( e.target && e.target.tagName ) ? e.target.tagName.toLowerCase() : '';
			if ( e.key === '/' && tag !== 'input' && tag !== 'textarea' && tag !== 'select' ) {
				e.preventDefault();
				dom.searchInput.focus();
			} else if ( e.key === 'Escape' && document.activeElement === dom.searchInput ) {
				dom.searchInput.blur();
			}
		});
	}

	/**
	* Loads `annotations.json` and renders the dashboard.
	*
	* @private
	*/
	function loadData() {
		window.fetch( DATA_URL ).then( function onResponse( res ) {
			if ( !res.ok ) {
				throw new Error( 'HTTP ' + res.status );
			}
			return res.json();
		}).then( function onData( payload ) {
			var refStr;

			state.dataset = payload;
			refStr = ( payload.meta && ( payload.meta.commitDate || payload.meta.scannedAt ) ) || '';
			state.refTs = refStr ? Math.floor( Date.parse( refStr ) / 1000 ) : Math.floor( Date.now() / 1000 );
			dom.ageSelect.disabled = !( payload.meta && payload.meta.ageEnabled );
			renderSnapshotMeta( payload );
			renderFilterOptions( payload.stats );
			reconcileState( payload.meta );
			renderSummaryCards( payload );
			syncControlsFromState();
			applyFiltersAndRender();
		}).catch( function onError( err ) {
			var td;
			var tr;

			dom.snapshotMeta.innerHTML = '<span>Failed to load snapshot</span>';
			dom.resultsCount.textContent = 'Error loading annotations.json: ' + err.message;
			dom.tbody.innerHTML = '';
			tr = createEl( 'tr' );
			td = createEl( 'td', 'empty-cell', 'Run `make extract` to generate public/data/annotations.json.' );
			td.colSpan = 5;
			tr.appendChild( td );
			dom.tbody.appendChild( tr );
		});
	}

	/**
	* Initializes DOM references, theme, query state, events, and data loading.
	*
	* @private
	*/
	function init() {
		dom.themeToggle = byId( 'theme-toggle' );
		dom.snapshotMeta = byId( 'snapshot-meta' );
		dom.summaryCards = byId( 'summary-cards' );
		dom.searchInput = byId( 'filter-search' );
		dom.areaSelect = byId( 'filter-area' );
		dom.roleSelect = byId( 'filter-role' );
		dom.ageSelect = byId( 'filter-age' );
		dom.sortSelect = byId( 'filter-sort' );
		dom.colonCheckbox = byId( 'filter-colon' );
		dom.copyBtn = byId( 'copy-link-btn' );
		dom.resetBtn = byId( 'reset-filters-btn' );
		dom.areaChips = byId( 'area-chips' );
		dom.resultsCount = byId( 'results-count' );
		dom.pageSizeSelect = byId( 'page-size' );
		dom.prevBtn = byId( 'prev-page-btn' );
		dom.nextBtn = byId( 'next-page-btn' );
		dom.pageIndicator = byId( 'page-indicator' );
		dom.tbody = byId( 'annotations-tbody' );

		initTheme();
		readQueryParams();
		bindEvents();
		loadData();
	}


	// MAIN //

	init();
})();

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
	var REPO_URL = 'https://github.com/stdlib-js/stdlib';
	var DATA_URL = './data/annotations.json';
	var PAGE_SIZE = 100;
	var YEAR_SEC = 365.25 * 86400;
	var state = {
		'dataset': null,
		'filtered': [],
		'sort': 'file',
		'refTs': 0,
		'area': '',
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
	* Creates a link which opens in a new tab.
	*
	* @private
	* @param {string} className - CSS class name
	* @param {string} text - link text
	* @param {string} url - link URL
	* @returns {Element} created element
	*/
	function createLink( className, text, url ) {
		var el;

		el = createEl( 'a', className, text );
		el.href = url;
		el.target = '_blank';
		el.rel = 'noopener noreferrer';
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
		return REPO_URL + '/blob/' + encodeURIComponent( ref ) + '/' + file + query + '#L' + line;
	}

	/**
	* Applies a light or dark theme.
	*
	* @private
	* @param {string} theme - `'light'` or `'dark'`
	*/
	function applyTheme( theme ) {
		document.documentElement.setAttribute( 'data-theme', theme );
		dom.themeToggle.textContent = ( theme === 'dark' ) ? 'light' : 'dark';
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
	* Reads filter state from URL query parameters.
	*
	* @private
	*/
	function readQueryParams() {
		var params;
		var page;

		if ( typeof window.URLSearchParams !== 'function' ) {
			return;
		}
		params = new window.URLSearchParams( window.location.search );
		state.tag = params.get( 'tag' ) || '';
		state.area = params.get( 'area' ) || '';
		state.age = params.get( 'age' ) || '';
		state.q = params.get( 'q' ) || '';
		state.sort = params.get( 'sort' ) || 'file';
		page = parseInt( params.get( 'page' ) || '1', 10 );
		state.page = ( page > 0 ) ? page : 1;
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
		var opt;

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

		// An area can legitimately drop to zero annotations, so keep the filter and show it as empty:
		if ( !hasOption( dom.areaSelect, state.area ) ) {
			opt = createEl( 'option', '', state.area );
			opt.value = state.area;
			dom.areaSelect.appendChild( opt );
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
		if ( state.age ) {
			params.set( 'age', state.age );
		}
		if ( state.q ) {
			params.set( 'q', state.q );
		}
		if ( state.sort && state.sort !== 'file' ) {
			params.set( 'sort', state.sort );
		}
		if ( state.page > 1 ) {
			params.set( 'page', String( state.page ) );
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
	* Appends an option for each label in a count map.
	*
	* @private
	* @param {Element} select - `<select>` element
	* @param {Object} counts - map of label to count
	*/
	function renderOptions( select, counts ) {
		var entries;
		var opt;
		var i;

		entries = sortedEntries( counts );
		for ( i = 0; i < entries.length; i++ ) {
			opt = createEl( 'option', '', entries[ i ][ 0 ] );
			opt.value = entries[ i ][ 0 ];
			select.appendChild( opt );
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
	* Formats the age of an annotation.
	*
	* @private
	* @param {number} ts - Unix timestamp in seconds
	* @returns {string} relative age
	*/
	function formatAge( ts ) {
		var days;

		days = Math.max( 0, Math.floor( ( state.refTs-ts ) / 86400 ) );
		if ( days < 31 ) {
			return days + 'd';
		}
		if ( days < 365.25 ) {
			return Math.floor( days / 30.44 ) + 'mo';
		}
		return Math.floor( days / 365.25 ) + 'y';
	}

	/**
	* Renders the scanned commit.
	*
	* @private
	* @param {Object} meta - dataset metadata
	*/
	function renderSnapshot( meta ) {
		var date;

		date = ( meta.commitDate || meta.scannedAt || '' ).slice( 0, 10 );
		dom.snapshot.textContent = 'As of ' + date + ' ';
		if ( meta.sha ) {
			dom.snapshot.appendChild( createLink( '', meta.sha.slice( 0, 8 ), REPO_URL + '/tree/' + encodeURIComponent( meta.sha ) ) );
		}
	}

	/**
	* Renders tags along with the number of annotations matching all other filters.
	*
	* @private
	* @param {Object} counts - map of tag to count
	* @param {number} total - total number of annotations across all tags
	*/
	function renderTags( counts, total ) {
		var focused;
		var tags;
		var el;
		var i;

		focused = dom.tags.contains( document.activeElement );
		tags = [ '' ].concat( state.dataset.meta.keywords );
		dom.tags.innerHTML = '';
		for ( i = 0; i < tags.length; i++ ) {
			el = createEl( 'button', 'tag', tags[ i ] || 'All' );
			el.type = 'button';
			el.setAttribute( 'data-tag', tags[ i ] );
			el.setAttribute( 'aria-pressed', String( tags[ i ] === state.tag ) );
			el.appendChild( createEl( 'span', 'count', formatNumber( ( tags[ i ] ) ? counts[ tags[ i ] ] : total ) ) );
			dom.tags.appendChild( el );
			if ( focused && tags[ i ] === state.tag ) {
				el.focus();
			}
		}
	}

	/**
	* Tests whether an annotation matches every filter except for the tag filter.
	*
	* @private
	* @param {Object} item - annotation record
	* @param {string} needle - lowercase search text
	* @returns {boolean} boolean indicating whether an annotation matches
	*/
	function isMatch( item, needle ) {
		var text;

		if (
			( state.area && item.area !== state.area ) ||
			( state.age && getAgeBucket( item.touchedTs ) !== state.age )
		) {
			return false;
		}
		if ( !needle ) {
			return true;
		}
		text = [ item.tag, item.file, item.text, item.pkg, item.area ].join( '\n' );
		return text.toLowerCase().indexOf( needle ) !== -1;
	}

	/**
	* Compares two annotations according to the active sort order.
	*
	* @private
	* @param {Object} a - annotation record
	* @param {Object} b - annotation record
	* @returns {number} comparison result
	*/
	function compare( a, b ) {
		var d;

		if ( state.sort !== 'file' && a.touchedTs !== b.touchedTs ) {
			// Place annotations having an unknown age last:
			if ( !a.touchedTs || !b.touchedTs ) {
				return ( a.touchedTs ) ? -1 : 1;
			}
			d = a.touchedTs - b.touchedTs;
			return ( state.sort === 'oldest' ) ? d : -d;
		}
		if ( a.file !== b.file ) {
			return ( a.file < b.file ) ? -1 : 1;
		}
		return a.line - b.line;
	}

	/**
	* Applies filters and renders the current page.
	*
	* @private
	*/
	function update() {
		var counts;
		var needle;
		var total;
		var items;
		var item;
		var max;
		var i;

		if ( !state.dataset ) {
			return;
		}
		items = state.dataset.items;
		needle = state.q.replace( /^\s+|\s+$/g, '' ).toLowerCase();
		counts = {};
		total = 0;
		state.filtered = [];
		for ( i = 0; i < items.length; i++ ) {
			item = items[ i ];
			if ( !isMatch( item, needle ) ) {
				continue;
			}
			total += 1;
			counts[ item.tag ] = ( counts[ item.tag ] || 0 ) + 1;
			if ( !state.tag || item.tag === state.tag ) {
				state.filtered.push( item );
			}
		}
		state.filtered.sort( compare );

		max = Math.max( 1, Math.ceil( state.filtered.length / PAGE_SIZE ) );
		state.page = Math.min( state.page, max );
		syncQueryParams();
		renderTags( counts, total );
		renderPage( max );
	}

	/**
	* Creates an element displaying the source code surrounding an annotation and the commit which last changed the annotation.
	*
	* @private
	* @param {Object} item - annotation record
	* @returns {Element} created element
	*/
	function createContext( item ) {
		var lines;
		var code;
		var line;
		var pre;
		var num;
		var el;
		var i;

		el = createEl( 'div', 'context' );
		pre = createEl( 'pre', '' );
		pre.tabIndex = 0;
		code = createEl( 'code', '' );
		lines = item.context.split( '\n' );
		for ( i = 0; i < lines.length; i++ ) {
			num = item.contextStart + i;
			line = createEl( 'span', ( num === item.line ) ? 'line is-annotated' : 'line' );

			// Highlighted HTML is generated (and escaped) by the extractor:
			line.innerHTML = lines[ i ] + '\n';
			line.setAttribute( 'data-line', num );
			code.appendChild( line );
		}
		pre.appendChild( code );
		el.appendChild( pre );
		if ( item.blameSha ) {
			line = createEl( 'p', '', 'Last changed ' + item.touchedAt + ' in ' );
			line.appendChild( createLink( '', item.blameSha.slice( 0, 8 ), REPO_URL + '/commit/' + encodeURIComponent( item.blameSha ) ) );
			el.appendChild( line );
		}
		return el;
	}

	/**
	* Creates a tag label and toggles the surrounding source code whenever a list item is clicked.
	*
	* @private
	* @param {Element} parent - list item
	* @param {Object} item - annotation record
	* @returns {Element} button
	*/
	function createToggle( parent, item ) {
		var context;
		var el;

		el = createEl( 'button', 'label label-' + item.tag.toLowerCase(), item.tag );
		el.type = 'button';
		el.setAttribute( 'aria-expanded', 'false' );
		el.setAttribute( 'aria-label', item.tag + ': code around ' + formatDisplayLocation( item ) );
		parent.addEventListener( 'click', function onClick( e ) {
			// Ignore links, the source code itself, and clicks which end a text selection:
			if (
				e.target.closest( 'a, .context' ) ||
				( e.target !== el && String( window.getSelection() ) )
			) {
				return;
			}
			if ( context ) {
				context.hidden = !context.hidden;
			} else {
				context = createContext( item );
				parent.appendChild( context );
			}
			el.setAttribute( 'aria-expanded', String( !context.hidden ) );
		});
		return el;
	}

	/**
	* Creates a list item for an annotation.
	*
	* @private
	* @param {Object} item - annotation record
	* @returns {Element} list item
	*/
	function createItem( item ) {
		var text;
		var age;
		var loc;
		var el;

		el = createEl( 'li', 'annotation' );
		el.appendChild( createToggle( el, item ) );

		// Annotations without a comment show the annotated code instead:
		if ( item.text.indexOf( '(on) ' ) === 0 ) {
			text = createEl( 'code', 'text', item.text.slice( 5 ) );
		} else {
			text = createEl( 'span', 'text', item.text );
		}
		el.appendChild( text );

		if ( item.touchedTs ) {
			age = createEl( 'span', 'age', formatAge( item.touchedTs ) );
			age.title = 'Last changed ' + item.touchedAt;
			el.appendChild( age );
		}
		loc = createLink( 'location', formatDisplayLocation( item ), buildSourceUrl( state.dataset.meta, item.file, item.line ) );
		el.appendChild( loc );
		return el;
	}

	/**
	* Renders the current page of annotations.
	*
	* @private
	* @param {number} max - number of pages
	*/
	function renderPage( max ) {
		var start;
		var frag;
		var end;
		var i;

		start = ( state.page-1 ) * PAGE_SIZE;
		end = Math.min( start+PAGE_SIZE, state.filtered.length );
		frag = document.createDocumentFragment();
		for ( i = start; i < end; i++ ) {
			frag.appendChild( createItem( state.filtered[ i ] ) );
		}
		if ( end === 0 ) {
			frag.appendChild( createEl( 'li', 'message', 'No matching annotations.' ) );
		}
		dom.list.innerHTML = '';
		dom.list.appendChild( frag );

		dom.pagination.hidden = ( max === 1 );
		dom.range.textContent = formatNumber( start+1 ) + '–' + formatNumber( end ) + ' of ' + formatNumber( state.filtered.length );
		dom.prev.disabled = ( state.page === 1 );
		dom.next.disabled = ( state.page === max );
	}

	/**
	* Updates a filter and returns to the first page.
	*
	* @private
	* @param {string} key - filter name
	* @param {string} value - filter value
	*/
	function setFilter( key, value ) {
		state[ key ] = value;
		state.page = 1;
		update();
	}

	/**
	* Moves to another page.
	*
	* @private
	* @param {number} delta - number of pages to move
	*/
	function movePage( delta ) {
		state.page += delta;
		update();
		window.scrollTo( 0, 0 );
	}

	/**
	* Registers event handlers.
	*
	* @private
	*/
	function bindEvents() {
		dom.themeToggle.addEventListener( 'click', function onToggle() {
			var theme;

			theme = document.documentElement.getAttribute( 'data-theme' );
			theme = ( theme === 'dark' ) ? 'light' : 'dark';
			applyTheme( theme );
			saveTheme( theme );
		});
		dom.tags.addEventListener( 'click', function onTag( e ) {
			var el;

			el = e.target.closest( '.tag' );
			if ( el ) {
				setFilter( 'tag', el.getAttribute( 'data-tag' ) );
			}
		});
		dom.search.addEventListener( 'input', function onSearch() {
			setFilter( 'q', dom.search.value );
		});
		dom.areaSelect.addEventListener( 'change', function onArea() {
			setFilter( 'area', dom.areaSelect.value );
		});
		dom.ageSelect.addEventListener( 'change', function onAge() {
			setFilter( 'age', dom.ageSelect.value );
		});
		dom.sortSelect.addEventListener( 'change', function onSort() {
			setFilter( 'sort', dom.sortSelect.value );
		});
		dom.prev.addEventListener( 'click', function onPrevious() {
			movePage( -1 );
		});
		dom.next.addEventListener( 'click', function onNext() {
			movePage( 1 );
		});
		document.addEventListener( 'keydown', function onKey( e ) {
			if ( e.key === '/' && !/^(?:input|select|textarea)$/i.test( e.target.tagName ) ) {
				e.preventDefault();
				dom.search.focus();
			}
		});
	}

	/**
	* Loads annotations and renders the dashboard.
	*
	* @private
	*/
	function loadData() {
		window.fetch( DATA_URL ).then( function onResponse( res ) {
			if ( !res.ok ) {
				throw new Error( 'HTTP ' + res.status );
			}
			return res.json();
		}).then( function onData( data ) {
			state.dataset = data;
			state.refTs = Math.floor( Date.parse( data.meta.commitDate || data.meta.scannedAt ) / 1000 );
			dom.ageSelect.hidden = !data.meta.ageEnabled;
			renderSnapshot( data.meta );
			renderOptions( dom.areaSelect, data.stats.byArea );
			reconcileState( data.meta );
			dom.search.value = state.q;
			dom.areaSelect.value = state.area;
			dom.ageSelect.value = state.age;
			dom.sortSelect.value = state.sort;
			update();
		}).catch( function onError( err ) {
			dom.list.innerHTML = '';
			dom.list.appendChild( createEl( 'li', 'message', 'Unable to load annotations (' + err.message + ').' ) );
		});
	}

	/**
	* Initializes the dashboard.
	*
	* @private
	*/
	function init() {
		dom.themeToggle = byId( 'theme-toggle' );
		dom.tags = byId( 'tags' );
		dom.search = byId( 'filter-search' );
		dom.areaSelect = byId( 'filter-area' );
		dom.ageSelect = byId( 'filter-age' );
		dom.sortSelect = byId( 'filter-sort' );
		dom.list = byId( 'annotations' );
		dom.pagination = byId( 'pagination' );
		dom.prev = byId( 'prev-page' );
		dom.range = byId( 'page-range' );
		dom.next = byId( 'next-page' );
		dom.snapshot = byId( 'snapshot' );

		applyTheme( document.documentElement.getAttribute( 'data-theme' ) );
		readQueryParams();
		bindEvents();
		loadData();
	}


	// MAIN //

	init();
})();

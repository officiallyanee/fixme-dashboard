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

/**
* Entry point which loads annotations, renders pages, and handles events.
*/
(function mainWrapper() {
	'use strict';

	// VARIABLES //

	var THEME_STORAGE_KEY;
	var PAGE_SIZE;
	var DATA_URL;
	var state;
	var dom;
	var ns;

	ns = window.stdlibAnnotations;
	THEME_STORAGE_KEY = 'stdlib-annotations-theme';
	DATA_URL = './data/annotations.json';
	PAGE_SIZE = 100;
	state = ns.state;
	dom = ns.dom;


	// FUNCTIONS //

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
		} catch ( err ) { // eslint-disable-line no-unused-vars
			// Ignore storage errors in restricted environments.
		}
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
			if ( !ns.isMatch( item, needle ) ) {
				continue;
			}
			total += 1;
			counts[ item.tag ] = ( counts[ item.tag ] || 0 ) + 1;
			if ( !state.tag || item.tag === state.tag ) {
				state.filtered.push( item );
			}
		}
		state.filtered.sort( ns.compare );
		state.filtered = ns.groupItems( state.filtered );

		max = Math.max( 1, Math.ceil( state.filtered.length / PAGE_SIZE ) );
		state.page = Math.min( state.page, max );
		ns.syncQueryParams();
		ns.renderTags( counts, total );
		renderPage( max );
	}

	/**
	* Renders the current page of annotations.
	*
	* @private
	* @param {number} max - number of pages
	*/
	function renderPage( max ) {
		var start;
		var count;
		var frag;
		var end;
		var i;

		start = ( state.page-1 ) * PAGE_SIZE;
		end = Math.min( start+PAGE_SIZE, state.filtered.length );
		frag = document.createDocumentFragment();
		for ( i = start; i < end; i++ ) {
			if ( state.filtered[ i ].length === 1 ) {
				frag.appendChild( ns.createItem( state.filtered[ i ][ 0 ] ) );
			} else {
				frag.appendChild( ns.createGroup( state.filtered[ i ] ) );
			}
		}
		if ( end === 0 ) {
			frag.appendChild( ns.createEl( 'li', 'message', 'No matching annotations.' ) );
		}
		dom.list.innerHTML = '';
		dom.list.appendChild( frag );

		// Announce the number of matching annotations to screen readers, rather than the list itself:
		count = 0;
		for ( i = 0; i < state.filtered.length; i++ ) {
			count += state.filtered[ i ].length;
		}
		dom.status.textContent = ( count === 1 ) ? '1 annotation' : count.toLocaleString( 'en-US' ) + ' annotations';

		dom.pagination.hidden = ( max === 1 );
		dom.range.textContent = ( start+1 ).toLocaleString( 'en-US' ) + '–' + end.toLocaleString( 'en-US' ) + ' of ' + state.filtered.length.toLocaleString( 'en-US' );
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
		dom.viewSelect.addEventListener( 'change', function onView() {
			setFilter( 'view', dom.viewSelect.value );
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
	* Parses a response containing annotation data.
	*
	* @private
	* @param {Response} res - fetch response
	* @throws {Error} response must have a successful status
	* @returns {Promise} promise which resolves to annotation data
	*/
	function parseResponse( res ) {
		if ( !res.ok ) {
			throw new Error( 'HTTP ' + res.status ); // eslint-disable-line stdlib/no-error-string-concat
		}
		return res.json();
	}

	/**
	* Loads annotations and renders the dashboard.
	*
	* @private
	*/
	function loadData() {
		var req;

		req = window.fetch( DATA_URL );
		req.then( parseResponse ).then( onData ).catch( onError );

		/**
		* Renders loaded annotation data.
		*
		* @private
		* @param {Object} data - annotation data
		*/
		function onData( data ) {
			var date;

			date = data.meta.commitDate || data.meta.scannedAt;
			state.dataset = data;
			state.refTs = Math.floor( Date.parse( date ) / 1000 );
			dom.ageSelect.hidden = !data.meta.ageEnabled;
			ns.renderSnapshot( data.meta );
			ns.renderOptions( dom.areaSelect, data.stats.byArea );
			ns.reconcileState( data.meta );
			dom.search.value = state.q;
			dom.areaSelect.value = state.area;
			dom.ageSelect.value = state.age;
			dom.sortSelect.value = state.sort;
			dom.viewSelect.value = state.view;
			update();
		}

		/**
		* Displays an error message when annotation data cannot be loaded.
		*
		* @private
		* @param {Error} err - error object
		*/
		function onError( err ) {
			var msg;

			msg = 'Unable to load annotations (' + err.message + ').';
			dom.list.innerHTML = '';
			dom.list.appendChild( ns.createEl( 'li', 'message', msg ) );

			// Announce the error to screen readers, as the list itself is not announced:
			dom.status.textContent = msg;
		}
	}


	// MAIN //

	/**
	* Initializes the dashboard.
	*
	* @private
	*/
	function init() {
		dom.themeToggle = document.getElementById( 'theme-toggle' );
		dom.tags = document.getElementById( 'tags' );
		dom.search = document.getElementById( 'filter-search' );
		dom.areaSelect = document.getElementById( 'filter-area' );
		dom.ageSelect = document.getElementById( 'filter-age' );
		dom.sortSelect = document.getElementById( 'filter-sort' );
		dom.viewSelect = document.getElementById( 'filter-view' );
		dom.list = document.getElementById( 'annotations' );
		dom.pagination = document.getElementById( 'pagination' );
		dom.prev = document.getElementById( 'prev-page' );
		dom.range = document.getElementById( 'page-range' );
		dom.next = document.getElementById( 'next-page' );
		dom.snapshot = document.getElementById( 'snapshot' );
		dom.status = document.getElementById( 'status' );

		applyTheme( document.documentElement.getAttribute( 'data-theme' ) );
		ns.readQueryParams();
		bindEvents();
		loadData();
	}

	init();
})();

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
* Filter state, URL synchronization, filtering, sorting, and grouping.
*/
(function mainWrapper() {
	'use strict';

	// VARIABLES //

	var YEAR_SEC;
	var state;
	var dom;
	var ns;

	ns = window.stdlibAnnotations;
	YEAR_SEC = 365.25 * 86400;
	state = ns.state;
	dom = ns.dom;


	// FUNCTIONS //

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
		state.sort = params.get( 'sort' ) || 'newest';
		state.view = params.get( 'view' ) || '';
		page = parseInt( params.get( 'page' ) || '1', 10 );
		state.page = ( page > 0 ) ? page : 1;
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
		if ( !ns.hasOption( dom.sortSelect, state.sort ) ) {
			state.sort = 'newest';
		}
		if ( !ns.hasOption( dom.viewSelect, state.view ) ) {
			state.view = '';
		}
		if ( !meta.ageEnabled || !ns.hasOption( dom.ageSelect, state.age ) ) {
			state.age = '';
		}

		// An area can legitimately drop to zero annotations, so keep the filter and show it as empty:
		if ( !ns.hasOption( dom.areaSelect, state.area ) ) {
			opt = ns.createEl( 'option', '', state.area );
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
		if ( state.sort && state.sort !== 'newest' ) {
			params.set( 'sort', state.sort );
		}
		if ( state.view ) {
			params.set( 'view', state.view );
		}
		if ( state.page > 1 ) {
			params.set( 'page', String( state.page ) );
		}
		query = params.toString();
		url = window.location.pathname + ( ( query ) ? ( '?' + query ) : '' );
		window.history.replaceState( null, '', url );
	}

	/**
	* Returns the key used to sort an area label alphabetically, ignoring the `@stdlib/` prefix and case.
	*
	* @private
	* @param {string} label - area label
	* @returns {string} sort key
	*/
	function areaSortKey( label ) {
		return label.replace( /^@stdlib\//, '' ).toLowerCase();
	}

	/**
	* Appends an option for each label in a count map, sorted alphabetically.
	*
	* @private
	* @param {Element} select - `<select>` element
	* @param {Object} counts - map of label to count
	*/
	function renderOptions( select, counts ) {
		var labels;
		var opt;
		var i;

		labels = Object.keys( counts || {} );
		labels.sort( function cmp( a, b ) {
			var ka;
			var kb;

			ka = areaSortKey( a );
			kb = areaSortKey( b );
			if ( ka !== kb ) {
				return ( ka < kb ) ? -1 : 1;
			}
			return ( a < b ) ? -1 : 1;
		});
		for ( i = 0; i < labels.length; i++ ) {
			opt = ns.createEl( 'option', '', labels[ i ] );
			opt.value = labels[ i ];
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
			el = ns.createEl( 'button', 'tag', tags[ i ] || 'All' );
			el.type = 'button';
			el.setAttribute( 'data-tag', tags[ i ] );
			el.setAttribute( 'aria-pressed', String( tags[ i ] === state.tag ) );
			el.appendChild( ns.createEl( 'span', 'count', ns.formatNumber( ( tags[ i ] ) ? counts[ tags[ i ] ] : total ) ) );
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
	* Groups sorted annotations into rows, placing annotations having the same tag and text in a single row unless every annotation should be listed separately.
	*
	* ## Notes
	*
	* -   A group takes the position of its first annotation in sort order.
	* -   Annotations without text are never grouped, as they are unrelated to one another.
	*
	* @private
	* @param {Array<Object>} items - sorted annotation records
	* @returns {Array<Array<Object>>} rows of annotation records
	*/
	function groupItems( items ) {
		var rows;
		var idx;
		var key;
		var i;

		rows = [];
		idx = {};
		for ( i = 0; i < items.length; i++ ) {
			key = items[ i ].tag + '\n' + items[ i ].text;
			if ( state.view === 'all' || !items[ i ].text || !ns.hasOwn( idx, key ) ) {
				idx[ key ] = rows.length;
				rows.push( [ items[ i ] ] );
			} else {
				rows[ idx[ key ] ].push( items[ i ] );
			}
		}
		return rows;
	}


	// EXPORTS //

	ns.readQueryParams = readQueryParams;
	ns.reconcileState = reconcileState;
	ns.syncQueryParams = syncQueryParams;
	ns.renderOptions = renderOptions;
	ns.renderTags = renderTags;
	ns.isMatch = isMatch;
	ns.compare = compare;
	ns.groupItems = groupItems;
})();

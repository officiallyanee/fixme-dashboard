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
* Shared state and helpers for creating and formatting elements.
*/
(function mainWrapper() {
	'use strict';

	// VARIABLES //

	var REPO_URL;
	var state;
	var dom;
	var ns;

	REPO_URL = 'https://github.com/stdlib-js/stdlib';
	ns = {};
	state = {
		'dataset': null,
		'filtered': [],
		'sort': 'newest',
		'view': '',
		'refTs': 0,
		'area': '',
		'page': 1,
		'age': '',
		'tag': '',
		'q': ''
	};
	dom = {};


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
		if ( text !== void 0 && text !== null ) {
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
	* Tests whether an object has a specified own property.
	*
	* @private
	* @param {Object} obj - input object
	* @param {string} key - property name
	* @returns {boolean} boolean indicating whether an object has the property
	*/
	function hasOwn( obj, key ) {
		return Object.prototype.hasOwnProperty.call( obj, key );
	}


	// EXPORTS //

	ns.REPO_URL = REPO_URL;
	ns.state = state;
	ns.dom = dom;
	ns.byId = byId;
	ns.createEl = createEl;
	ns.createLink = createLink;
	ns.formatNumber = formatNumber;
	ns.formatDisplayLocation = formatDisplayLocation;
	ns.buildSourceUrl = buildSourceUrl;
	ns.hasOption = hasOption;
	ns.hasOwn = hasOwn;
	window.stdlibAnnotations = ns;
})();

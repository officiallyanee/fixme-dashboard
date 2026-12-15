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
* Applies the color theme before the page renders, so that the page does not flash the wrong theme, and handles the theme menu.
*
* ## Notes
*
* -   Unless a theme has been explicitly chosen, the page follows the operating system setting, including when the setting changes.
*/
(function mainWrapper() {
	'use strict';

	// VARIABLES //

	var STORAGE_KEY;
	var DARK_QUERY;
	var choice;

	STORAGE_KEY = 'stdlib-annotations-theme';
	DARK_QUERY = '(prefers-color-scheme: dark)';


	// FUNCTIONS //

	/**
	* Returns the saved theme choice, defaulting to following the operating system setting.
	*
	* @private
	* @returns {string} `'auto'`, `'light'`, or `'dark'`
	*/
	function readChoice() {
		var value;

		try {
			value = window.localStorage.getItem( STORAGE_KEY );
		} catch ( err ) { // eslint-disable-line no-unused-vars
			// Ignore storage errors in restricted environments.
		}
		return ( value === 'light' || value === 'dark' ) ? value : 'auto';
	}

	/**
	* Saves a theme choice, forgetting any explicit choice when following the operating system setting.
	*
	* @private
	* @param {string} value - `'auto'`, `'light'`, or `'dark'`
	*/
	function saveChoice( value ) {
		try {
			if ( value === 'auto' ) {
				window.localStorage.removeItem( STORAGE_KEY );
			} else {
				window.localStorage.setItem( STORAGE_KEY, value );
			}
		} catch ( err ) { // eslint-disable-line no-unused-vars
			// Ignore storage errors in restricted environments.
		}
	}

	/**
	* Applies a theme choice to the page.
	*
	* @private
	* @param {string} value - `'auto'`, `'light'`, or `'dark'`
	*/
	function apply( value ) {
		choice = value;
		if ( value === 'auto' ) {
			value = ( window.matchMedia && window.matchMedia( DARK_QUERY ).matches ) ? 'dark' : 'light';
		}
		document.documentElement.setAttribute( 'data-theme', value );
	}

	/**
	* Updates the page when the operating system setting changes, unless a theme has been explicitly chosen.
	*
	* @private
	*/
	function onSystemChange() {
		if ( choice === 'auto' ) {
			apply( 'auto' );
		}
	}

	/**
	* Binds the theme menu once the page has loaded.
	*
	* @private
	*/
	function onReady() {
		var select;
		var media;

		select = document.getElementById( 'theme-select' );
		select.value = choice;
		select.addEventListener( 'change', function onChange() {
			apply( select.value );
			saveChoice( select.value );
		});
		if ( window.matchMedia ) {
			media = window.matchMedia( DARK_QUERY );
			if ( media.addEventListener ) {
				media.addEventListener( 'change', onSystemChange );
			}
		}
	}


	// MAIN //

	apply( readChoice() );
	document.addEventListener( 'DOMContentLoaded', onReady );
})();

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
* Applies the color theme before the page renders, so that the page does not flash the wrong theme, and handles the theme toggle.
*
* ## Notes
*
* -   Unless a theme has been explicitly chosen, the page follows the operating system setting, including when the setting changes.
* -   The toggle cycles through following the operating system setting, the opposite theme, and the same theme as the operating system setting, so that the first click always changes how the page looks.
*/
(function mainWrapper() {
	'use strict';

	// VARIABLES //

	var STORAGE_KEY;
	var DARK_QUERY;
	var LABELS;
	var button;
	var choice;

	STORAGE_KEY = 'stdlib-annotations-theme';
	DARK_QUERY = '(prefers-color-scheme: dark)';
	LABELS = {
		'auto': 'Theme: system',
		'light': 'Theme: light',
		'dark': 'Theme: dark'
	};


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
	* Returns the theme of the operating system setting.
	*
	* @private
	* @returns {string} `'light'` or `'dark'`
	*/
	function systemTheme() {
		return ( window.matchMedia && window.matchMedia( DARK_QUERY ).matches ) ? 'dark' : 'light';
	}

	/**
	* Returns the theme choice following the current choice.
	*
	* @private
	* @returns {string} `'auto'`, `'light'`, or `'dark'`
	*/
	function nextChoice() {
		var system;

		system = systemTheme();
		if ( choice === 'auto' ) {
			return ( system === 'dark' ) ? 'light' : 'dark';
		}
		return ( choice === system ) ? 'auto' : system;
	}

	/**
	* Applies a theme choice to the page and to the toggle.
	*
	* ## Notes
	*
	* -   The choice is also set on the root element, so that the toggle shows the icon for the choice as soon as it renders (see the styles for `.theme-toggle`).
	*
	* @private
	* @param {string} value - `'auto'`, `'light'`, or `'dark'`
	*/
	function apply( value ) {
		choice = value;
		document.documentElement.setAttribute( 'data-theme-choice', value );
		document.documentElement.setAttribute( 'data-theme', ( value === 'auto' ) ? systemTheme() : value );
		if ( button ) {
			button.setAttribute( 'aria-label', LABELS[ value ] );
			button.setAttribute( 'title', LABELS[ value ] );
		}
	}

	/**
	* Switches to the next theme choice.
	*
	* @private
	*/
	function onToggle() {
		apply( nextChoice() );
		saveChoice( choice );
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
	* Binds the theme toggle once the page has loaded.
	*
	* @private
	*/
	function onReady() {
		var media;

		button = document.getElementById( 'theme-toggle' );
		button.addEventListener( 'click', onToggle );
		apply( choice );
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

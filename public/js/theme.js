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
* Applies the saved or preferred color theme before the page renders, so that the page does not flash the wrong theme.
*/
(function mainWrapper() {
	'use strict';

	var theme;

	// Apply the theme before the page renders in order to avoid a flash of the wrong theme:
	try {
		theme = window.localStorage.getItem( 'stdlib-annotations-theme' );
	} catch ( err ) { // eslint-disable-line no-unused-vars
		// Ignore storage errors in restricted environments.
	}
	if ( !theme && window.matchMedia && window.matchMedia( '(prefers-color-scheme: dark)' ).matches ) {
		theme = 'dark';
	}
	document.documentElement.setAttribute( 'data-theme', ( theme === 'dark' ) ? 'dark' : 'light' );
})();

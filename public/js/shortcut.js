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
* Focuses the search field on Ctrl+K or Cmd+K, and shows the shortcut at the end of the field.
*
* ## Notes
*
* -   The shortcut includes a modifier key, so that it is not triggered by accident when typing or using speech input (WCAG 2.1.4).
* -   Once the field has focus, the keys are left to the browser (e.g., Ctrl+K deletes to the end of the line on macOS).
* -   The shortcut is only shown on devices with a precise pointer, which are likely to have a keyboard, and uses the modifier key of the platform.
*/
(function mainWrapper() {
	'use strict';

	// VARIABLES //

	var search;
	var hint;


	// FUNCTIONS //

	/**
	* Focuses the search field when the shortcut is pressed.
	*
	* @private
	* @param {KeyboardEvent} e - event object
	*/
	function onKey( e ) {
		if ( ( e.ctrlKey || e.metaKey ) && !e.altKey && !e.shiftKey && ( e.key === 'k' || e.key === 'K' ) && e.target !== search ) {
			e.preventDefault();
			search.focus();
		}
	}


	// MAIN //

	search = document.getElementById( 'filter-search' );
	hint = document.getElementById( 'search-shortcut' );
	document.addEventListener( 'keydown', onKey );
	if ( window.matchMedia && window.matchMedia( '(hover: hover) and (pointer: fine)' ).matches ) {
		hint.textContent = ( /mac|iphone|ipad/i.test( navigator.platform ) ) ? '⌘K' : 'Ctrl+K';
		hint.hidden = false;
	}
})();

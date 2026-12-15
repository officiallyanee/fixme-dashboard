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
* Dropdown menus which replace the native menus of select elements, so that their styling and behavior are consistent across browsers.
*
* ## Notes
*
* -   Each select element having a `data-dropdown` attribute is replaced by a button and a list box. The select element remains the source of truth: choosing an option sets the select element's value and fires a `change` event on it.
* -   A `data-dropdown` value of `icon` displays only the selected option's icon in the button.
* -   An option's `data-icon` attribute names an SVG symbol (e.g., `icon-light`) to display beside the option's text.
* -   Setting a select element's value or options programmatically does not fire an event, so callers must then call `refreshDropdowns()`.
*/
(function mainWrapper() {
	'use strict';

	// VARIABLES //

	var TYPEAHEAD_DELAY;
	var dropdowns;
	var ns;

	ns = window.stdlibAnnotations;
	TYPEAHEAD_DELAY = 500; // milliseconds
	dropdowns = [];


	// FUNCTIONS //

	/**
	* Creates an element displaying an SVG symbol.
	*
	* @private
	* @param {string} name - symbol identifier
	* @param {string} className - CSS class name
	* @returns {Element} SVG element
	*/
	function createIcon( name, className ) {
		var svg;
		var use;

		svg = document.createElementNS( 'http://www.w3.org/2000/svg', 'svg' );
		svg.setAttribute( 'aria-hidden', 'true' );
		svg.setAttribute( 'class', className );
		use = document.createElementNS( 'http://www.w3.org/2000/svg', 'use' );
		use.setAttribute( 'href', '#' + name );
		svg.appendChild( use );
		return svg;
	}

	/**
	* Renders a dropdown's button and options from its select element.
	*
	* @private
	* @param {Object} dd - dropdown
	*/
	function render( dd ) {
		var select;
		var opt;
		var li;
		var i;

		select = dd.select;
		opt = select.options[ select.selectedIndex ];
		dd.wrapper.hidden = select.hidden;

		dd.button.innerHTML = '';
		if ( dd.iconOnly ) {
			dd.button.appendChild( createIcon( opt.getAttribute( 'data-icon' ), 'icon' ) );
		} else {
			dd.button.appendChild( ns.createEl( 'span', 'dropdown-label', opt.text ) );
		}
		dd.button.appendChild( createIcon( 'icon-caret', 'icon caret' ) );
		dd.button.setAttribute( 'aria-label', select.getAttribute( 'aria-label' ) + ': ' + opt.text );

		dd.list.innerHTML = '';
		for ( i = 0; i < select.options.length; i++ ) {
			opt = select.options[ i ];
			li = ns.createEl( 'li', 'dropdown-option' );
			li.id = dd.list.id + '-' + i;
			li.setAttribute( 'role', 'option' );
			li.setAttribute( 'data-index', String( i ) );
			li.setAttribute( 'aria-selected', String( i === select.selectedIndex ) );
			if ( opt.getAttribute( 'data-icon' ) ) {
				li.appendChild( createIcon( opt.getAttribute( 'data-icon' ), 'icon' ) );
			}
			li.appendChild( ns.createEl( 'span', '', opt.text ) );
			dd.list.appendChild( li );
		}
	}

	/**
	* Highlights the option which keyboard actions apply to.
	*
	* @private
	* @param {Object} dd - dropdown
	* @param {number} idx - option index
	*/
	function setActive( dd, idx ) {
		var items;
		var i;

		items = dd.list.children;
		idx = Math.max( 0, Math.min( items.length-1, idx ) );
		for ( i = 0; i < items.length; i++ ) {
			items[ i ].classList.toggle( 'active', i === idx );
		}
		dd.active = idx;
		dd.list.setAttribute( 'aria-activedescendant', items[ idx ].id );
		items[ idx ].scrollIntoView({
			'block': 'nearest'
		});
	}

	/**
	* Opens a dropdown.
	*
	* @private
	* @param {Object} dd - dropdown
	*/
	function open( dd ) {
		dd.list.hidden = false;
		dd.button.setAttribute( 'aria-expanded', 'true' );
		dd.list.focus();
		setActive( dd, dd.select.selectedIndex );
	}

	/**
	* Closes a dropdown.
	*
	* @private
	* @param {Object} dd - dropdown
	* @param {boolean} restoreFocus - boolean indicating whether to move focus back to the button
	*/
	function close( dd, restoreFocus ) {
		dd.list.hidden = true;
		dd.button.setAttribute( 'aria-expanded', 'false' );
		if ( restoreFocus ) {
			dd.button.focus();
		}
	}

	/**
	* Chooses an option and closes a dropdown.
	*
	* @private
	* @param {Object} dd - dropdown
	* @param {number} idx - option index
	* @param {boolean} restoreFocus - boolean indicating whether to move focus back to the button
	*/
	function choose( dd, idx, restoreFocus ) {
		if ( idx !== dd.select.selectedIndex ) {
			dd.select.selectedIndex = idx;
			dd.select.dispatchEvent( new Event( 'change' ) );
		}
		render( dd );
		close( dd, restoreFocus );
	}

	/**
	* Highlights the next option whose text starts with the characters typed in quick succession.
	*
	* ## Notes
	*
	* -   Matching ignores a leading `@stdlib/`, so that typing a package name finds its area (e.g., `st` finds `@stdlib/stats`).
	*
	* @private
	* @param {Object} dd - dropdown
	* @param {string} ch - typed character
	*/
	function typeahead( dd, ch ) {
		var options;
		var start;
		var text;
		var idx;
		var i;

		clearTimeout( dd.timer );
		dd.timer = setTimeout( function onTimeout() {
			dd.query = '';
		}, TYPEAHEAD_DELAY );
		dd.query += ch.toLowerCase();

		// Search from the active option when continuing a query, and from the next option when starting one, so that repeatedly typing a letter cycles through matching options:
		options = dd.select.options;
		start = ( dd.query.length === 1 ) ? dd.active+1 : dd.active;
		for ( i = 0; i < options.length; i++ ) {
			idx = ( start+i ) % options.length;
			text = options[ idx ].text.toLowerCase().replace( /^@stdlib\//, '' );
			if ( text.indexOf( dd.query ) === 0 ) {
				setActive( dd, idx );
				return;
			}
		}
	}

	/**
	* Handles key presses on a dropdown's button.
	*
	* @private
	* @param {Object} dd - dropdown
	* @param {KeyboardEvent} e - event object
	*/
	function onButtonKey( dd, e ) {
		if ( e.key === 'ArrowDown' || e.key === 'ArrowUp' ) {
			e.preventDefault();
			open( dd );
		}
	}

	/**
	* Handles key presses on a dropdown's open list box.
	*
	* @private
	* @param {Object} dd - dropdown
	* @param {KeyboardEvent} e - event object
	*/
	function onListKey( dd, e ) {
		var key;

		key = e.key;
		if ( key === 'ArrowDown' ) {
			setActive( dd, dd.active+1 );
		} else if ( key === 'ArrowUp' ) {
			setActive( dd, dd.active-1 );
		} else if ( key === 'Home' ) {
			setActive( dd, 0 );
		} else if ( key === 'End' ) {
			setActive( dd, dd.list.children.length-1 );
		} else if ( key === 'Enter' || key === ' ' ) {
			choose( dd, dd.active, true );
		} else if ( key === 'Escape' ) {
			close( dd, true );
		} else if ( key.length === 1 && !e.ctrlKey && !e.metaKey ) {
			typeahead( dd, key );
		} else {
			return;
		}
		e.preventDefault();
	}

	/**
	* Replaces the native menu of a select element with a dropdown.
	*
	* @private
	* @param {HTMLSelectElement} select - select element
	* @returns {Object} dropdown
	*/
	function enhance( select ) {
		var dd;

		dd = {
			'select': select,
			'iconOnly': ( select.getAttribute( 'data-dropdown' ) === 'icon' ),
			'wrapper': ns.createEl( 'div', 'dropdown' ),
			'button': ns.createEl( 'button', 'dropdown-button' ),
			'list': ns.createEl( 'ul', 'dropdown-list' ),
			'active': 0,
			'query': '',
			'timer': null
		};
		dd.wrapper.setAttribute( 'data-for', select.id );
		dd.wrapper.classList.toggle( 'dropdown-icon', dd.iconOnly );
		dd.button.type = 'button';
		dd.button.setAttribute( 'aria-haspopup', 'listbox' );
		dd.button.setAttribute( 'aria-expanded', 'false' );
		dd.list.id = select.id + '-list';
		dd.list.hidden = true;
		dd.list.tabIndex = -1;
		dd.list.setAttribute( 'role', 'listbox' );
		dd.list.setAttribute( 'aria-label', select.getAttribute( 'aria-label' ) );
		dd.button.setAttribute( 'aria-controls', dd.list.id );

		// Keep the select element, hidden, inside the dropdown, so that its value and events remain available:
		select.parentNode.insertBefore( dd.wrapper, select );
		dd.wrapper.appendChild( select );
		dd.wrapper.appendChild( dd.button );
		dd.wrapper.appendChild( dd.list );

		// Keep focus in an open list box while pressing the button, as the list box losing focus would close the dropdown and the click would then reopen it:
		dd.button.addEventListener( 'mousedown', function onPress( e ) {
			e.preventDefault();
		});

		// Only move focus back to the button after keyboard actions, as browsers draw a focus ring on an element focused by a script, even after a mouse click:
		dd.button.addEventListener( 'click', function onClick() {
			if ( dd.list.hidden ) {
				open( dd );
			} else {
				close( dd, false );
			}
		});
		dd.button.addEventListener( 'keydown', onButtonKey.bind( null, dd ) );
		dd.list.addEventListener( 'keydown', onListKey.bind( null, dd ) );
		dd.list.addEventListener( 'click', function onChoose( e ) {
			var li;

			li = e.target.closest( '.dropdown-option' );
			if ( li ) {
				choose( dd, parseInt( li.getAttribute( 'data-index' ), 10 ), false );
			}
		});

		// Close the dropdown when focus leaves the list box, such as when pressing Tab or clicking elsewhere on the page:
		dd.list.addEventListener( 'focusout', function onFocusOut() {
			close( dd, false );
		});
		render( dd );
		return dd;
	}

	/**
	* Updates every dropdown from its select element.
	*
	* @private
	*/
	function refreshDropdowns() {
		dropdowns.forEach( render );
	}

	/**
	* Replaces the native menus of select elements once the page has loaded.
	*
	* ## Notes
	*
	* -   Waiting for the page to load allows other scripts to first set the initial values of select elements (e.g., the saved theme).
	*
	* @private
	*/
	function onReady() {
		var selects;

		selects = document.querySelectorAll( 'select[data-dropdown]' );
		dropdowns = Array.prototype.map.call( selects, enhance );
	}


	// EXPORTS //

	ns.refreshDropdowns = refreshDropdowns;


	// MAIN //

	document.addEventListener( 'DOMContentLoaded', onReady );
})();

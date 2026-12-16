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
* Rendering of annotation rows, groups of repeated annotations, source code previews, and the scanned commit.
*/
(function mainWrapper() {
	'use strict';

	// VARIABLES //

	var state;
	var dom;
	var ns;

	ns = window.stdlibAnnotations;
	state = ns.state;
	dom = ns.dom;


	// FUNCTIONS //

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

		el = ns.createEl( 'div', 'context' );
		pre = ns.createEl( 'pre', '' );
		pre.tabIndex = 0;
		code = ns.createEl( 'code', '' );
		lines = item.context.split( '\n' );
		for ( i = 0; i < lines.length; i++ ) {
			num = item.contextStart + i;
			line = ns.createEl( 'span', ( num === item.line ) ? 'line is-annotated' : 'line' );

			// Highlighted HTML is generated (and escaped) by the extractor:
			line.innerHTML = lines[ i ] + '\n';
			line.setAttribute( 'data-line', num );
			code.appendChild( line );
		}
		pre.appendChild( code );
		el.appendChild( pre );
		if ( item.blameSha ) {
			line = ns.createEl( 'p', '', 'Last changed ' + item.touchedAt + ' in ' );
			line.appendChild( ns.createLink( '', item.blameSha.slice( 0, 8 ), ns.REPO_URL + '/commit/' + encodeURIComponent( item.blameSha ) ) );
			el.appendChild( line );
		}
		return el;
	}

	/**
	* Creates a toggle button and shows or hides expandable content whenever a list item is clicked.
	*
	* @private
	* @param {Element} parent - list item
	* @param {Object} item - annotation record
	* @param {string} label - button text
	* @param {string} description - accessible button label
	* @param {Function} create - function which creates the content to show
	* @returns {Element} button
	*/
	function createToggle( parent, item, label, description, create ) {
		var content;
		var el;

		el = ns.createEl( 'button', 'label label-' + item.tag.toLowerCase(), label );
		el.type = 'button';
		el.setAttribute( 'aria-expanded', 'false' );
		el.setAttribute( 'aria-label', description );
		parent.addEventListener( 'click', function onClick( e ) {
			var target = e.target.closest( 'a, .context, .group-items' );

			// Ignore links and content within this row, and clicks which end a text selection:
			if (
				( target && parent.contains( target ) ) ||
				( e.target !== el && String( window.getSelection() ) )
			) {
				return;
			}
			if ( content ) {
				content.hidden = !content.hidden;
			} else {
				content = create();
				parent.appendChild( content );
			}
			el.setAttribute( 'aria-expanded', String( !content.hidden ) );
		});
		return el;
	}

	/**
	* Creates an element displaying an annotation's text.
	*
	* @private
	* @param {Object} item - annotation record
	* @returns {Element} created element
	*/
	function createText( item ) {
		// Annotations without a comment show the annotated code instead:
		if ( item.text.indexOf( '(on) ' ) === 0 ) {
			return ns.createEl( 'code', 'text', item.text.slice( 5 ) );
		}
		if ( item.text ) {
			return ns.createEl( 'span', 'text', item.text );
		}
		return ns.createEl( 'span', 'text is-empty', '(no description)' );
	}

	/**
	* Creates an element displaying the age of an annotation.
	*
	* @private
	* @param {Object} item - annotation record
	* @returns {Element} created element
	*/
	function createAge( item ) {
		var el;

		el = ns.createEl( 'span', 'age', formatAge( item.touchedTs ) );
		el.title = 'Last changed ' + item.touchedAt;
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
		var el;

		el = ns.createEl( 'li', 'annotation' );
		el.appendChild( createToggle( el, item, item.tag, item.tag + ': code around ' + ns.formatDisplayLocation( item ), createContext.bind( null, item ) ) );
		el.appendChild( createText( item ) );
		if ( item.touchedTs ) {
			el.appendChild( createAge( item ) );
		}
		el.appendChild( createLocation( item ) );
		return el;
	}

	/**
	* Creates a link to an annotation's source.
	*
	* @private
	* @param {Object} item - annotation record
	* @returns {Element} link
	*/
	function createLocation( item ) {
		return ns.createLink( 'location', ns.formatDisplayLocation( item ), ns.buildSourceUrl( state.dataset.meta, item.file, item.line ) );
	}

	/**
	* Creates a nested list item for one location of a group of annotations.
	*
	* @private
	* @param {Object} item - annotation record
	* @returns {Element} list item
	*/
	function createGroupItem( item ) {
		var el;

		el = ns.createEl( 'li', 'annotation group-item' );
		el.appendChild( createToggle( el, item, '', 'Code around ' + ns.formatDisplayLocation( item ), createContext.bind( null, item ) ) );
		el.appendChild( createLocation( item ) );
		if ( item.touchedTs ) {
			el.appendChild( createAge( item ) );
		}
		return el;
	}

	/**
	* Creates a nested list of every location of a group of annotations.
	*
	* @private
	* @param {Array<Object>} items - annotation records
	* @returns {Element} list
	*/
	function createGroupItems( items ) {
		var el;
		var i;

		el = ns.createEl( 'ul', 'group-items' );
		for ( i = 0; i < items.length; i++ ) {
			el.appendChild( createGroupItem( items[ i ] ) );
		}
		return el;
	}

	/**
	* Creates a list item for a group of annotations having the same tag and text.
	*
	* @private
	* @param {Array<Object>} items - annotation records
	* @returns {Element} list item
	*/
	function createGroup( items ) {
		var newest;
		var item;
		var el;
		var i;

		item = items[ 0 ];
		el = ns.createEl( 'li', 'annotation group' );
		el.appendChild( createToggle( el, item, item.tag, item.tag + ': ' + items.length + ' locations', createGroupItems.bind( null, items ) ) );
		el.appendChild( createText( item ) );

		// Show the oldest age when sorting oldest first, and otherwise the most recent age:
		newest = item;
		if ( state.sort !== 'oldest' ) {
			for ( i = 1; i < items.length; i++ ) {
				if ( items[ i ].touchedTs > ( newest.touchedTs || 0 ) ) {
					newest = items[ i ];
				}
			}
		}
		if ( newest.touchedTs ) {
			el.appendChild( createAge( newest ) );
		}
		el.appendChild( ns.createEl( 'span', 'location-count', items.length.toLocaleString( 'en-US' ) + ' locations' ) );
		return el;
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
			dom.snapshot.appendChild( ns.createLink( '', meta.sha.slice( 0, 8 ), ns.REPO_URL + '/tree/' + encodeURIComponent( meta.sha ) ) );
		}
	}


	// EXPORTS //

	ns.createItem = createItem;
	ns.createGroup = createGroup;
	ns.renderSnapshot = renderSnapshot;
})();

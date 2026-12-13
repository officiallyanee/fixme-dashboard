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

'use strict';

// VARIABLES //

var PKG_SECTION_DIRS = {
	'benchmark': true,
	'bin': true,
	'docs': true,
	'examples': true,
	'include': true,
	'lib': true,
	'scripts': true,
	'src': true,
	'static': true,
	'test': true
};

var LABELER_AREAS = [
	{
		'label': 'BLAS',
		're': /(?:^|\/)blas\//
	},
	{
		'label': 'LAPACK',
		're': /(?:^|\/)lapack\//
	},
	{
		'label': 'Math',
		're': /(?:^|\/)math\//
	},
	{
		'label': 'REPL',
		're': /(?:^|\/)repl\//
	},
	{
		'label': 'Statistics',
		're': /(?:^|\/)stats\//
	},
	{
		'label': 'Tools',
		're': /(?:^|\/)_tools\//
	}
];


// FUNCTIONS //

/**
* Resolves the domain area aligned with `.github/labeler.yml` and `@stdlib` namespaces.
*
* @private
* @param {string} posixPath - POSIX-normalized relative file path
* @returns {string} area label
*/
function resolveArea( posixPath ) {
	var parts;
	var i;

	for ( i = 0; i < LABELER_AREAS.length; i++ ) {
		if ( LABELER_AREAS[ i ].re.test( posixPath ) ) {
			return LABELER_AREAS[ i ].label;
		}
	}
	if ( posixPath.indexOf( 'lib/node_modules/@stdlib/' ) === 0 ) {
		parts = posixPath.slice( 'lib/node_modules/@stdlib/'.length ).split( '/' );
		if ( parts.length > 0 && parts[ 0 ] ) {
			return '@stdlib/' + parts[ 0 ];
		}
	}
	if ( posixPath.indexOf( '/' ) === -1 ) {
		return 'root';
	}
	parts = posixPath.split( '/' );
	if ( parts[ 0 ] === 'tools' || parts[ 0 ] === '.github' ) {
		return 'Tools';
	}
	return parts[ 0 ];
}

/**
* Extracts the `@stdlib/...` package name when a file sits inside `lib/node_modules/@stdlib/`.
*
* @private
* @param {string} posixPath - POSIX-normalized relative file path
* @returns {string} package name or empty string
*/
function resolvePackage( posixPath ) {
	var prefix;
	var parts;
	var out;
	var i;

	prefix = 'lib/node_modules/@stdlib/';
	if ( posixPath.indexOf( prefix ) !== 0 ) {
		return '';
	}
	parts = posixPath.slice( prefix.length ).split( '/' );
	out = [ '@stdlib' ];
	for ( i = 0; i < parts.length - 1; i++ ) {
		if ( PKG_SECTION_DIRS[ parts[ i ] ] ) {
			break;
		}
		out.push( parts[ i ] );
	}
	if ( out.length < 2 ) {
		return '';
	}
	return out.join( '/' );
}

/**
* Classifies a repository-relative path into area and package metadata.
*
* @private
* @param {string} posixPath - POSIX-normalized relative file path
* @returns {Object} classification object with `area` and `pkg`
*
* @example
* var info = classifyPath( 'lib/node_modules/@stdlib/math/base/special/sin/lib/main.js' );
* // returns { 'area': 'Math', 'pkg': '@stdlib/math/base/special/sin' }
*/
function classifyPath( posixPath ) {
	return {
		'area': resolveArea( posixPath ),
		'pkg': resolvePackage( posixPath )
	};
}


// EXPORTS //

module.exports = classifyPath;

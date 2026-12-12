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

// MODULES //

var path = require( 'path' );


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

var C_NATIVE_EXTS = {
	'.c': true,
	'.cpp': true,
	'.f': true,
	'.f90': true,
	'.h': true,
	'.hpp': true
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
* Resolves the functional role of a file (e.g., `lib`, `tests`, `docs`).
*
* @private
* @param {string} posixPath - POSIX-normalized relative file path
* @returns {string} role label
*/
function resolveRole( posixPath ) {
	var base;
	var ext;

	base = path.basename( posixPath );
	ext = path.extname( base ).toLowerCase();

	// Project tooling mirrors package directory names (e.g., `tools/make/lib/test`), so resolve before applying package conventions:
	if ( /^(?:tools|bin|\.github)\//.test( posixPath ) ) {
		return ( ext === '.md' ) ? 'docs' : 'tools';
	}
	if ( /(?:^|\/)test(?:\/|$)/.test( posixPath ) || /^test[._-]/.test( base ) || /\.test\./.test( base ) ) {
		return 'tests';
	}
	if ( /(?:^|\/)benchmark(?:\/|$)/.test( posixPath ) ) {
		return 'benchmarks';
	}
	if ( /(?:^|\/)examples?(?:\/|$)/.test( posixPath ) ) {
		return 'examples';
	}
	if ( /\.d\.ts$/.test( base ) || /(?:^|\/)types(?:\/|$)/.test( posixPath ) ) {
		return 'TypeScript';
	}
	if ( C_NATIVE_EXTS[ ext ] || base === 'binding.gyp' ) {
		return 'C / native';
	}
	if ( posixPath.indexOf( 'docs/' ) === 0 || /(?:^|\/)docs(?:\/|$)/.test( posixPath ) || ext === '.md' ) {
		return 'docs';
	}
	if ( /(?:^|\/)_tools(?:\/|$)/.test( posixPath ) ) {
		return 'tools';
	}
	if ( /(?:^|\/)(?:lib|src)(?:\/|$)/.test( posixPath ) ) {
		return 'lib';
	}
	return 'other';
}

/**
* Classifies a repository-relative path into area, role, and package metadata.
*
* @private
* @param {string} posixPath - POSIX-normalized relative file path
* @returns {Object} classification object with `area`, `role`, and `pkg`
*
* @example
* var info = classifyPath( 'lib/node_modules/@stdlib/math/base/special/sin/lib/main.js' );
* // returns { 'area': 'Math', 'role': 'lib', 'pkg': '@stdlib/math/base/special/sin' }
*/
function classifyPath( posixPath ) {
	return {
		'area': resolveArea( posixPath ),
		'role': resolveRole( posixPath ),
		'pkg': resolvePackage( posixPath )
	};
}


// EXPORTS //

module.exports = classifyPath;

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

var ROOT_EXCLUDED_DIRS = {
	'node_modules': true,
	'coverage': true,
	'reports': true,
	'dist': true,
	'deps': true
};

var ANY_EXCLUDED_DIRS = {
	'.git': true,
	'build': true,
	'tmp': true,
	'data': true
};

// Templates containing placeholder annotations and scripts which search for annotations:
var EXCLUDED_EXACT_DIRS = {
	'.github/ISSUE_TEMPLATE': true,
	'.github/workflows/scripts/track_todos': true,
	'docs/editors/sublime-text/snippets': true,
	'tools/snippets': true
};

var EXCLUDED_EXACT_FILES = {
	'.github/PULL_REQUEST_TEMPLATE.md': true,
	'.github/workflows/track_todos.yml': true,
	'etc/dict.json': true,
	'tools/make/lib/notes/Makefile': true
};

var BINARY_EXTS = {
	'.png': true,
	'.jpg': true,
	'.jpeg': true,
	'.gif': true,
	'.webp': true,
	'.ico': true,
	'.pdf': true,
	'.woff': true,
	'.woff2': true,
	'.ttf': true,
	'.eot': true,
	'.otf': true,
	'.zip': true,
	'.gz': true,
	'.tar': true,
	'.tgz': true,
	'.wasm': true,
	'.node': true,
	'.so': true,
	'.dylib': true,
	'.dll': true,
	'.a': true,
	'.o': true,
	'.exe': true,
	'.bin': true,
	'.dat': true,
	'.npy': true,
	'.npz': true,
	'.xlsx': true,
	'.xls': true
};

var RE_DATASETS_DATA_JS = /(?:^|\/)datasets\/.*\/data\.js$/;
var RE_JSON_TXT = /\.json\.txt$/i;
var RE_MINIFIED = /\.min\.(?:js|css)$/;

var DATA_EXTS = {
	'.csv': true,
	'.json': true,
	'.tsv': true
};


// FUNCTIONS //

/**
* Normalizes a relative path to use POSIX forward slashes.
*
* @private
* @param {string} relPath - relative file or directory path
* @returns {string} normalized path
*/
function toPosix( relPath ) {
	if ( path.sep === '/' ) {
		return relPath;
	}
	return relPath.split( path.sep ).join( '/' );
}

/**
* Tests whether a directory should be excluded from traversal.
*
* @private
* @param {string} relPath - repository-relative directory path
* @param {string} name - directory basename
* @returns {boolean} boolean indicating whether a directory should be excluded
*
* @example
* var bool = shouldExcludeDir( 'tools/snippets', 'snippets' );
* // returns true
*/
function shouldExcludeDir( relPath, name ) {
	var posix;

	if ( !relPath || !name ) {
		return false;
	}
	posix = toPosix( relPath );
	if ( ANY_EXCLUDED_DIRS[ name ] ) {
		return true;
	}
	if ( name.charAt( 0 ) === '.' && name !== '.github' ) {
		return true;
	}
	if ( posix.indexOf( '/' ) === -1 && ROOT_EXCLUDED_DIRS[ name ] ) {
		return true;
	}
	if ( EXCLUDED_EXACT_DIRS[ posix ] ) {
		return true;
	}
	if ( posix.indexOf( 'docs/' ) === 0 && name === 'node_modules' ) {
		return true;
	}

	// Fixtures of internal tools contain copies of annotations and annotations within test strings:
	if ( name === 'fixtures' && posix.indexOf( 'lib/node_modules/@stdlib/_tools/' ) === 0 ) {
		return true;
	}
	return false;
}

/**
* Tests whether a file should be excluded from scanning.
*
* @private
* @param {string} relPath - repository-relative file path
* @param {string} name - file basename
* @returns {boolean} boolean indicating whether a file should be excluded
*
* @example
* var bool = shouldExcludeFile( 'etc/dict.json', 'dict.json' );
* // returns true
*/
function shouldExcludeFile( relPath, name ) {
	var posix;
	var ext;

	if ( !relPath || !name ) {
		return true;
	}
	if ( name === '.DS_Store' || name === 'TODO.md' ) {
		return true;
	}
	posix = toPosix( relPath );
	if ( EXCLUDED_EXACT_FILES[ posix ] ) {
		return true;
	}
	if ( RE_MINIFIED.test( name ) || RE_JSON_TXT.test( name ) ) {
		return true;
	}
	if ( RE_DATASETS_DATA_JS.test( posix ) ) {
		return true;
	}
	ext = path.extname( name ).toLowerCase();
	if ( BINARY_EXTS[ ext ] || DATA_EXTS[ ext ] ) {
		return true;
	}
	return false;
}

/**
* Tests whether a repository-relative file path should be excluded under all directory and file rules.
*
* @private
* @param {string} posixPath - POSIX-normalized relative file path
* @returns {boolean} boolean indicating whether a path should be excluded
*
* @example
* var bool = shouldExcludePath( 'tools/snippets/lib/main.js' );
* // returns true
*/
function shouldExcludePath( posixPath ) {
	var parts;
	var acc;
	var i;

	if ( !posixPath ) {
		return true;
	}
	parts = posixPath.split( '/' );
	acc = '';
	for ( i = 0; i < parts.length - 1; i++ ) {
		acc = ( acc ) ? ( acc + '/' + parts[ i ] ) : parts[ i ];
		if ( shouldExcludeDir( acc, parts[ i ] ) ) {
			return true;
		}
	}
	return shouldExcludeFile( posixPath, parts[ parts.length - 1 ] );
}


// EXPORTS //

module.exports = {
	'shouldExcludeDir': shouldExcludeDir,
	'shouldExcludeFile': shouldExcludeFile,
	'shouldExcludePath': shouldExcludePath,
	'toPosix': toPosix
};

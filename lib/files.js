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

var fs = require( 'fs' );
var join = require( 'path' ).join;
var execFileSync = require( 'child_process' ).execFileSync;
var exclusions = require( './exclusions.js' );


// FUNCTIONS //

/**
* Lists tracked files using `git ls-files` when a `.git` directory is present.
*
* @private
* @param {string} rootDir - repository root directory
* @returns {(Array<string>|null)} array of POSIX relative paths or `null` if unavailable
*/
function listGitFiles( rootDir ) {
	var posix;
	var parts;
	var raw;
	var out;
	var i;

	if ( !fs.existsSync( join( rootDir, '.git' ) ) ) {
		return null;
	}
	try {
		raw = execFileSync( 'git', [ '-C', rootDir, 'ls-files', '-z' ], {
			'encoding': 'utf8',
			'maxBuffer': 64 * 1024 * 1024,
			'stdio': [ 'ignore', 'pipe', 'ignore' ]
		});
	} catch ( err ) { // eslint-disable-line no-unused-vars
		return null;
	}
	parts = raw.split( '\0' );
	out = [];
	for ( i = 0; i < parts.length; i++ ) {
		if ( !parts[ i ] ) {
			continue;
		}
		posix = exclusions.toPosix( parts[ i ] );
		if ( !exclusions.shouldExcludePath( posix ) ) {
			out.push( posix );
		}
	}
	out.sort();
	return out;
}

/**
* Recursively collects non-excluded files under a directory.
*
* @private
* @param {string} rootDir - repository root directory
* @param {string} relDir - current relative directory
* @param {Array<string>} out - accumulator array of POSIX relative paths
*/
function walkDir( rootDir, relDir, out ) {
	var entries;
	var fullDir;
	var relPath;
	var entry;
	var i;

	fullDir = ( relDir ) ? join( rootDir, relDir ) : rootDir;
	entries = fs.readdirSync( fullDir, {
		'withFileTypes': true
	});
	entries.sort( function cmp( a, b ) {
		if ( a.name < b.name ) {
			return -1;
		}
		if ( a.name > b.name ) {
			return 1;
		}
		return 0;
	});

	for ( i = 0; i < entries.length; i++ ) {
		entry = entries[ i ];
		relPath = ( relDir ) ? ( relDir + '/' + entry.name ) : entry.name;
		if ( entry.isSymbolicLink() ) {
			continue;
		}
		if ( entry.isDirectory() ) {
			if ( !exclusions.shouldExcludeDir( relPath, entry.name ) ) {
				walkDir( rootDir, relPath, out );
			}
		} else if ( entry.isFile() ) {
			if ( !exclusions.shouldExcludeFile( relPath, entry.name ) ) {
				out.push( exclusions.toPosix( relPath ) );
			}
		}
	}
}


// MAIN //

/**
* Lists the files to scan in a repository, using `git ls-files` when available and otherwise walking the directory tree.
*
* @private
* @param {string} rootDir - repository root directory
* @returns {Array<string>} sorted POSIX relative paths
*
* @example
* var files = listFiles( '/path/to/stdlib' );
*/
function listFiles( rootDir ) {
	var out;

	out = listGitFiles( rootDir );
	if ( out === null ) {
		out = [];
		walkDir( rootDir, '', out );
	}
	return out;
}


// EXPORTS //

module.exports = listFiles;

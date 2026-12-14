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

var execFileSync = require( 'child_process' ).execFileSync;
var GIT_FLAGS = require( './git.js' ).GIT_FLAGS;


// VARIABLES //

var RE_ZERO_SHA = /^0+$/;
var PREFETCH_FILE_CHUNK = 200;
var PREFETCH_BLOB_CHUNK = 2000;
var MAX_ATTEMPTS = 3;

// Use the same options as git's own on-demand fetches. Without `noop` negotiation, the server assumes that a partial clone already has the blobs of every commit it has and may omit requested blobs:
var FETCH_ARGS = [ '-c', 'fetch.negotiationAlgorithm=noop', 'fetch', 'origin', '--no-tags', '--no-write-fetch-head', '--recurse-submodules=no', '--filter=blob:none', '--stdin' ];


// FUNCTIONS //

/**
* Returns the basename of a POSIX path.
*
* @private
* @param {string} file - POSIX path
* @returns {string} basename
*/
function basename( file ) {
	return file.slice( file.lastIndexOf( '/' )+1 );
}

/**
* Parses a `git log --raw` line.
*
* @private
* @param {string} line - raw diff line
* @returns {Object} parsed `{ oldSha, newSha, status, file }`
*/
function parseRawLine( line ) {
	var parts;
	var idx;

	idx = line.indexOf( '\t' );
	parts = line.slice( 0, idx ).split( ' ' );
	return {
		'oldSha': parts[ 2 ],
		'newSha': parts[ 3 ],
		'status': parts[ 4 ],
		'file': line.slice( idx+1 )
	};
}

/**
* Finds deleted files having either a specified basename or a specified blob.
*
* @private
* @param {Array<Object>} deletions - deleted files
* @param {string} name - basename (ignored if empty)
* @param {string} sha - blob object name (ignored if empty)
* @returns {Array<Object>} matching deleted files
*/
function findDeletions( deletions, name, sha ) {
	var out;
	var i;

	out = [];
	for ( i = 0; i < deletions.length; i++ ) {
		if (
			( sha && deletions[ i ].oldSha === sha ) ||
			( name && basename( deletions[ i ].file ) === name )
		) {
			out.push( deletions[ i ] );
		}
	}
	return out;
}

/**
* Finds the previous paths of renamed files, along with the blobs which `git blame` must read in order to detect those renames.
*
* ## Notes
*
* -   A rename appears as a commit which adds one path and deletes another. When a deleted file has identical contents, git follows that file. Otherwise, git compares contents against every file deleted in the same commit.
* -   Only trees are read, so the function does not trigger any blob downloads.
*
* @private
* @param {string} rootDir - repository root directory
* @param {Array<string>} files - repository-relative file paths
* @returns {Object} object having `files` (current and previous paths) and `shas` (map of rename candidate blobs)
*/
function resolveRenames( rootDir, files ) {
	var deletions;
	var additions;
	var tracked;
	var matches;
	var lines;
	var entry;
	var queue;
	var file;
	var list;
	var shas;
	var out;
	var d;
	var i;
	var j;
	var k;

	out = execFileSync( 'git', [ '-C', rootDir ].concat( GIT_FLAGS, [ 'log', '--raw', '--no-abbrev', '--no-renames', '--diff-filter=AD', '--format=tformat:commit' ] ), {
		'encoding': 'utf8',
		'maxBuffer': 1024 * 1024 * 1024,
		'stdio': [ 'ignore', 'pipe', 'ignore' ]
	});

	// Group deletions by commit and index additions by path:
	additions = Object.create( null );
	deletions = null;
	lines = out.split( '\n' );
	for ( i = 0; i < lines.length; i++ ) {
		if ( lines[ i ] === 'commit' ) {
			deletions = [];
		} else if ( lines[ i ].charAt( 0 ) === ':' ) {
			entry = parseRawLine( lines[ i ] );
			if ( entry.status === 'D' ) {
				deletions.push( entry );
			} else {
				if ( !additions[ entry.file ] ) {
					additions[ entry.file ] = [];
				}
				additions[ entry.file ].push({
					'sha': entry.newSha,
					'deletions': deletions
				});
			}
		}
	}

	shas = {};
	tracked = Object.create( null );
	queue = files.slice();
	for ( i = 0; i < queue.length; i++ ) {
		tracked[ queue[ i ] ] = true;
	}
	for ( i = 0; i < queue.length; i++ ) {
		file = queue[ i ];
		list = additions[ file ] || [];
		for ( j = 0; j < list.length; j++ ) {
			d = list[ j ].deletions;
			matches = findDeletions( d, '', list[ j ].sha );
			if ( matches.length === 0 ) {
				for ( k = 0; k < d.length; k++ ) {
					shas[ d[ k ].oldSha ] = true;
				}
				matches = findDeletions( d, basename( file ), '' );
			}
			for ( k = 0; k < matches.length; k++ ) {
				if ( !tracked[ matches[ k ].file ] ) {
					tracked[ matches[ k ].file ] = true;
					queue.push( matches[ k ].file );
				}
			}
		}
	}
	return {
		'files': queue,
		'shas': shas
	};
}

/**
* Downloads a list of blobs, retrying on failure.
*
* @private
* @param {string} rootDir - repository root directory
* @param {Array<string>} blobs - blob object names
* @returns {boolean} boolean indicating whether the blobs were downloaded
*/
function fetchBlobs( rootDir, blobs ) {
	var i;

	for ( i = 0; i < MAX_ATTEMPTS; i++ ) {
		try {
			execFileSync( 'git', [ '-C', rootDir ].concat( GIT_FLAGS, FETCH_ARGS ), {
				'input': blobs.join( '\n' ) + '\n',
				'stdio': [ 'pipe', 'ignore', 'pipe' ]
			});
			return true;
		} catch ( err ) { // eslint-disable-line no-unused-vars
			// Network failures are often transient, so try again...
		}
	}
	return false;
}


// MAIN //

/**
* Collects and batch-fetches missing historical blob OIDs for annotated files in a partial clone.
*
* @private
* @param {string} rootDir - repository root directory
* @param {Array<string>} files - unique repository-relative file paths
* @returns {boolean} true if prefetch succeeded (or nothing missing); false on fetch error
*/
function prefetchMissingBlobs( rootDir, files ) {
	var renames;
	var allShas;
	var missing;
	var noLazy;
	var chunk;
	var lines;
	var parts;
	var shas;
	var chk;
	var out;
	var i;
	var j;

	try {
		renames = resolveRenames( rootDir, files );
	} catch ( err ) { // eslint-disable-line no-unused-vars
		return false;
	}
	shas = renames.shas;
	files = renames.files;
	for ( i = 0; i < files.length; i += PREFETCH_FILE_CHUNK ) {
		chunk = files.slice( i, i + PREFETCH_FILE_CHUNK );
		try {
			out = execFileSync( 'git', [ '-C', rootDir ].concat( GIT_FLAGS, [ 'log', '--raw', '--no-abbrev', '--no-renames', '--format=', '--' ], chunk ), {
				'encoding': 'utf8',
				'maxBuffer': 64 * 1024 * 1024,
				'stdio': [ 'ignore', 'pipe', 'ignore' ]
			});
		} catch ( err ) { // eslint-disable-line no-unused-vars
			return false;
		}
		lines = out.split( '\n' );
		for ( j = 0; j < lines.length; j++ ) {
			if ( lines[ j ].charAt( 0 ) !== ':' ) {
				continue;
			}
			parts = lines[ j ].split( /\s+/ );
			if ( parts[ 2 ] && !RE_ZERO_SHA.test( parts[ 2 ] ) ) {
				shas[ parts[ 2 ] ] = true;
			}
			if ( parts[ 3 ] && !RE_ZERO_SHA.test( parts[ 3 ] ) ) {
				shas[ parts[ 3 ] ] = true;
			}
		}
	}

	allShas = Object.keys( shas );
	if ( allShas.length === 0 ) {
		return true;
	}
	noLazy = Object.assign( {}, process.env, { // eslint-disable-line n/no-process-env
		'GIT_NO_LAZY_FETCH': '1'
	});
	try {
		chk = execFileSync( 'git', [ '-C', rootDir, 'cat-file', '--batch-check=%(objectname) %(objecttype)' ], {
			'input': allShas.join( '\n' ) + '\n',
			'encoding': 'utf8',
			'env': noLazy,
			'maxBuffer': 64 * 1024 * 1024
		});
	} catch ( err ) { // eslint-disable-line no-unused-vars
		return false;
	}

	missing = [];
	lines = chk.split( '\n' );
	for ( i = 0; i < lines.length; i++ ) {
		if ( lines[ i ].slice( -8 ) === ' missing' ) {
			missing.push( lines[ i ].split( ' ' )[ 0 ] );
		}
	}
	if ( missing.length === 0 ) {
		return true;
	}

	for ( i = 0; i < missing.length; i += PREFETCH_BLOB_CHUNK ) {
		chunk = missing.slice( i, i + PREFETCH_BLOB_CHUNK );
		if ( !fetchBlobs( rootDir, chunk ) ) {
			return false;
		}
	}
	return true;
}


// EXPORTS //

module.exports = prefetchMissingBlobs;

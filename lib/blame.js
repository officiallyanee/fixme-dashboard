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
var path = require( 'path' );
var cp = require( 'child_process' );


// VARIABLES //

var RE_HEADER = /^([0-9a-f]{40})\s+\d+\s+(\d+)/;
var ZERO_SHA = '0000000000000000000000000000000000000000';
var RE_ZERO_SHA = /^0+$/;
var DEFAULT_CONCURRENCY = 8;
var MAX_RANGES_PER_CALL = 50;
var PREFETCH_FILE_CHUNK = 200;
var PREFETCH_BLOB_CHUNK = 2000;
var MAX_ATTEMPTS = 3;

// Prevent on-demand fetches from triggering background repacking, which can remove packfiles while concurrent `git blame` processes are reading them:
var GIT_FLAGS = [ '-c', 'gc.auto=0', '-c', 'maintenance.auto=false', '-c', 'core.quotePath=false' ];

// Use the same options as git's own on-demand fetches. Without `noop` negotiation, the server assumes that a partial clone already has the blobs of every commit it has and may omit requested blobs:
var FETCH_ARGS = [ '-c', 'fetch.negotiationAlgorithm=noop', 'fetch', 'origin', '--no-tags', '--no-write-fetch-head', '--recurse-submodules=no', '--filter=blob:none', '--stdin' ];


// FUNCTIONS //

/**
* Checks whether a git repository is a shallow clone.
*
* @private
* @param {string} rootDir - repository root directory
* @returns {boolean} true if shallow or git unavailable; otherwise false
*/
function isShallowRepo( rootDir ) {
	var out;

	if ( !fs.existsSync( path.join( rootDir, '.git' ) ) ) {
		return true;
	}
	try {
		out = cp.execFileSync( 'git', [ '-C', rootDir, 'rev-parse', '--is-shallow-repository' ], {
			'encoding': 'utf8',
			'stdio': [ 'ignore', 'pipe', 'ignore' ]
		});
		return out.replace( /^\s+|\s+$/g, '' ) === 'true';
	} catch ( err ) {
		return true;
	}
}

/**
* Checks whether a git repository uses partial clone promisor filtering.
*
* @private
* @param {string} rootDir - repository root directory
* @returns {boolean} true if partial clone; otherwise false
*/
function isPartialClone( rootDir ) {
	var out;

	try {
		out = cp.execFileSync( 'git', [ '-C', rootDir, 'config', '--get', 'remote.origin.promisor' ], {
			'encoding': 'utf8',
			'stdio': [ 'ignore', 'pipe', 'ignore' ]
		});
		return out.replace( /^\s+|\s+$/g, '' ) === 'true';
	} catch ( err ) {
		return false;
	}
}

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
* Writes a commit-graph file with changed-path Bloom filters.
*
* ## Notes
*
* -   Bloom filters record which paths each commit changes, which allows `git log -- <path>` and `git blame` to skip commits which do not touch a file. On a `stdlib` clone, this makes the age lookup about six times faster.
* -   Failure is not fatal, as git works without a commit-graph file, only more slowly.
*
* @private
* @param {string} rootDir - repository root directory
*/
function writeCommitGraph( rootDir ) {
	try {
		cp.execFileSync( 'git', [ '-C', rootDir ].concat( GIT_FLAGS, [ 'commit-graph', 'write', '--reachable', '--changed-paths' ] ), {
			'stdio': [ 'ignore', 'ignore', 'ignore' ]
		});
	} catch ( err ) {
		// Continue without a commit-graph file...
	}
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

	out = cp.execFileSync( 'git', [ '-C', rootDir ].concat( GIT_FLAGS, [ 'log', '--raw', '--no-abbrev', '--no-renames', '--diff-filter=AD', '--format=tformat:commit' ] ), {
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
			cp.execFileSync( 'git', [ '-C', rootDir ].concat( GIT_FLAGS, FETCH_ARGS ), {
				'input': blobs.join( '\n' ) + '\n',
				'stdio': [ 'pipe', 'ignore', 'pipe' ]
			});
			return true;
		} catch ( err ) {
			// Network failures are often transient, so try again...
		}
	}
	return false;
}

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
	} catch ( err ) {
		return false;
	}
	shas = renames.shas;
	files = renames.files;
	for ( i = 0; i < files.length; i += PREFETCH_FILE_CHUNK ) {
		chunk = files.slice( i, i + PREFETCH_FILE_CHUNK );
		try {
			out = cp.execFileSync( 'git', [ '-C', rootDir ].concat( GIT_FLAGS, [ 'log', '--raw', '--no-abbrev', '--no-renames', '--format=', '--' ], chunk ), {
				'encoding': 'utf8',
				'maxBuffer': 64 * 1024 * 1024,
				'stdio': [ 'ignore', 'pipe', 'ignore' ]
			});
		} catch ( err ) {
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
	noLazy = Object.assign( {}, process.env, { 'GIT_NO_LAZY_FETCH': '1' } );
	try {
		chk = cp.execFileSync( 'git', [ '-C', rootDir, 'cat-file', '--batch-check=%(objectname) %(objecttype)' ], {
			'input': allShas.join( '\n' ) + '\n',
			'encoding': 'utf8',
			'env': noLazy,
			'maxBuffer': 64 * 1024 * 1024
		});
	} catch ( err ) {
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
		if ( !fetchBlobs( rootDir, missing.slice( i, i + PREFETCH_BLOB_CHUNK ) ) ) {
			return false;
		}
	}
	return true;
}

/**
* Parses `git blame --line-porcelain` output into a map keyed by 1-based line number.
*
* @private
* @param {string} stdout - raw git blame output
* @returns {Object} map of line number to `{ commit, authorTime }`
*/
function parsePorcelain( stdout ) {
	var curAuthorTime;
	var curCommit;
	var curLine;
	var lines;
	var line;
	var out;
	var m;
	var i;

	out = {};
	lines = stdout.split( '\n' );
	curCommit = '';
	curLine = 0;
	curAuthorTime = 0;

	for ( i = 0; i < lines.length; i++ ) {
		line = lines[ i ];
		if ( line.charAt( 0 ) === '\t' ) {
			if ( curLine > 0 && curCommit && curCommit !== ZERO_SHA && curAuthorTime > 0 ) {
				out[ curLine ] = {
					'commit': curCommit,
					'authorTime': curAuthorTime
				};
			}
			curCommit = '';
			curLine = 0;
			curAuthorTime = 0;
			continue;
		}
		m = RE_HEADER.exec( line );
		if ( m ) {
			curCommit = m[ 1 ];
			curLine = parseInt( m[ 2 ], 10 );
			curAuthorTime = 0;
			continue;
		}
		if ( line.indexOf( 'author-time ' ) === 0 ) {
			curAuthorTime = parseInt( line.slice( 'author-time '.length ), 10 ) || 0;
		}
	}
	return out;
}

/**
* Runs `git blame --line-porcelain` for a subset of line numbers in a single file.
*
* @private
* @param {string} rootDir - repository root directory
* @param {string} file - POSIX relative file path
* @param {Array<number>} lineNums - 1-based line numbers
* @param {Function} clbk - callback `( err, resultMap )`
*/
function blameFileBatch( rootDir, file, lineNums, clbk ) {
	var args;
	var i;

	args = [ '-C', rootDir ].concat( GIT_FLAGS, [ 'blame', '--line-porcelain' ] );
	for ( i = 0; i < lineNums.length; i++ ) {
		args.push( '-L', lineNums[ i ] + ',' + lineNums[ i ] );
	}
	args.push( '--', file );

	cp.execFile( 'git', args, {
		'encoding': 'utf8',
		'maxBuffer': 8 * 1024 * 1024
	}, function onBlame( err, stdout ) {
		if ( err ) {
			clbk( err );
			return;
		}
		clbk( null, parsePorcelain( stdout ) );
	});
}

/**
* Runs `git blame` for all annotated lines in a single file, chunked if needed.
*
* @private
* @param {string} rootDir - repository root directory
* @param {string} file - POSIX relative file path
* @param {Array<number>} lineNums - unique sorted line numbers
* @param {Function} clbk - callback `( err, resultMap )`
*/
function blameFile( rootDir, file, lineNums, clbk ) {
	var merged;
	var offset;

	merged = {};
	offset = 0;

	function nextBatch() {
		var batch;

		if ( offset >= lineNums.length ) {
			clbk( null, merged );
			return;
		}
		batch = lineNums.slice( offset, offset + MAX_RANGES_PER_CALL );
		offset += MAX_RANGES_PER_CALL;
		blameFileBatch( rootDir, file, batch, function onBatch( err, part ) {
			var keys;
			var i;

			if ( err ) {
				clbk( err );
				return;
			}
			keys = Object.keys( part );
			for ( i = 0; i < keys.length; i++ ) {
				merged[ keys[ i ] ] = part[ keys[ i ] ];
			}
			nextBatch();
		});
	}

	nextBatch();
}

/**
* Enriches annotation items in-place with `blameSha`, `touchedAt` (YYYY-MM-DD), and `touchedTs` (Unix seconds).
*
* @private
* @param {string} rootDir - repository root directory
* @param {Array<Object>} items - extracted annotation records
* @param {Object} [opts] - options
* @param {number} [opts.concurrency=8] - worker pool concurrency
* @param {Function} clbk - completion callback `( err, info )`
*
* @example
* enrichWithBlame( '/path/to/stdlib', items, { 'concurrency': 8 }, function done( err, info ) {
*     console.log( info );
* });
*/
function enrichWithBlame( rootDir, items, opts, clbk ) {
	var concurrency;
	var uniqueFiles;
	var fileLines;
	var fileItems;
	var attempt;
	var failed;
	var active;
	var blamed;
	var cursor;
	var queue;
	var item;
	var info;
	var seen;
	var i;

	if ( typeof opts === 'function' ) {
		clbk = opts;
		opts = {};
	}
	opts = opts || {};
	concurrency = opts.concurrency || DEFAULT_CONCURRENCY;

	if ( !items || items.length === 0 ) {
		clbk( null, { 'enabled': true, 'reason': '', 'blamed': 0 } );
		return;
	}
	if ( isShallowRepo( rootDir ) ) {
		clbk( null, { 'enabled': false, 'reason': 'shallow-or-no-git', 'blamed': 0 } );
		return;
	}

	fileLines = {};
	fileItems = {};
	seen = {};
	for ( i = 0; i < items.length; i++ ) {
		item = items[ i ];
		if ( !fileItems[ item.file ] ) {
			fileItems[ item.file ] = [];
			fileLines[ item.file ] = [];
		}
		fileItems[ item.file ].push( item );
		if ( !seen[ item.file + ':' + item.line ] ) {
			seen[ item.file + ':' + item.line ] = true;
			fileLines[ item.file ].push( item.line );
		}
	}

	uniqueFiles = Object.keys( fileLines );
	writeCommitGraph( rootDir );
	if ( isPartialClone( rootDir ) ) {
		if ( !prefetchMissingBlobs( rootDir, uniqueFiles ) ) {
			clbk( null, { 'enabled': false, 'reason': 'partial-clone-prefetch-failed', 'blamed': 0 } );
			return;
		}
	}
	queue = uniqueFiles;
	attempt = 1;
	failed = [];
	cursor = 0;
	active = 0;
	blamed = 0;

	/**
	* Returns the file path of a failure record.
	*
	* @private
	* @param {Object} record - failure record
	* @returns {string} file path
	*/
	function getFile( record ) {
		return record.file;
	}

	/**
	* Launches `git blame` processes until reaching the concurrency limit, retrying failures once the queue is empty.
	*
	* @private
	*/
	function launchNext() {
		var file;

		while ( active < concurrency && cursor < queue.length ) {
			file = queue[ cursor ];
			cursor += 1;
			active += 1;
			runOne( file );
		}
		if ( active === 0 && cursor >= queue.length ) {
			// Retry failed files one at a time:
			if ( failed.length > 0 && attempt < MAX_ATTEMPTS ) {
				attempt += 1;
				concurrency = 1;
				queue = failed.map( getFile );
				failed = [];
				cursor = 0;
				launchNext();
				return;
			}
			info = {
				'enabled': true,
				'reason': '',
				'blamed': blamed,
				'files': uniqueFiles.length,
				'failed': failed
			};
			clbk( null, info );
		}
	}

	function runOne( file ) {
		blameFile( rootDir, file, fileLines[ file ], function onFileDone( err, map ) {
			var list;
			var rec;
			var it;
			var dt;
			var j;

			active -= 1;
			if ( err ) {
				failed.push({
					'file': file,
					'message': err.message
				});
			} else {
				list = fileItems[ file ];
				for ( j = 0; j < list.length; j++ ) {
					it = list[ j ];
					rec = map[ it.line ];
					if ( rec ) {
						dt = new Date( rec.authorTime * 1000 );
						it.blameSha = rec.commit;
						it.touchedTs = rec.authorTime;
						it.touchedAt = dt.toISOString().slice( 0, 10 );
						blamed += 1;
					}
				}
			}
			launchNext();
		});
	}

	launchNext();
}


// EXPORTS //

module.exports = enrichWithBlame;

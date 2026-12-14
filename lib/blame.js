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

var execFile = require( 'child_process' ).execFile;
var git = require( './git.js' );
var prefetchMissingBlobs = require( './prefetch.js' );


// VARIABLES //

var RE_HEADER = /^([0-9a-f]{40})\s+\d+\s+(\d+)/;
var ZERO_SHA = '0000000000000000000000000000000000000000';
var DEFAULT_CONCURRENCY = 8;
var MAX_RANGES_PER_CALL = 50;
var MAX_ATTEMPTS = 3;


// FUNCTIONS //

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
			if (
				curLine > 0 &&
				curCommit &&
				curCommit !== ZERO_SHA &&
				curAuthorTime > 0
			) {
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

	args = [ '-C', rootDir ].concat( git.GIT_FLAGS, [ 'blame', '--line-porcelain' ] );
	for ( i = 0; i < lineNums.length; i++ ) {
		args.push( '-L', lineNums[ i ] + ',' + lineNums[ i ] );
	}
	args.push( '--', file );

	execFile( 'git', args, {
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

	/**
	* Runs `git blame` for the next batch of line numbers, invoking the callback once every batch has completed.
	*
	* @private
	*/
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
* Returns the file path of a failure record.
*
* @private
* @param {Object} record - failure record
* @returns {string} file path
*/
function getFile( record ) {
	return record.file;
}


// MAIN //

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
		clbk( null, {
			'enabled': true,
			'reason': '',
			'blamed': 0
		});
		return;
	}
	if ( git.isShallowRepo( rootDir ) ) {
		clbk( null, {
			'enabled': false,
			'reason': 'shallow-or-no-git',
			'blamed': 0
		});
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
	git.writeCommitGraph( rootDir );
	if ( git.isPartialClone( rootDir ) ) {
		if ( !prefetchMissingBlobs( rootDir, uniqueFiles ) ) {
			clbk( null, {
				'enabled': false,
				'reason': 'partial-clone-prefetch-failed',
				'blamed': 0
			});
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
		if ( active > 0 || cursor < queue.length ) {
			return;
		}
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

	/**
	* Runs `git blame` for a file and records the result.
	*
	* @private
	* @param {string} file - POSIX relative file path
	*/
	function runOne( file ) {
		blameFile( rootDir, file, fileLines[ file ], onFileDone );

		/**
		* Callback invoked upon running `git blame` for a file.
		*
		* @private
		* @param {(Error|null)} err - error object
		* @param {Object} map - map of line number to blame record
		*/
		function onFileDone( err, map ) {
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
		}
	}

	launchNext();
}


// EXPORTS //

module.exports = enrichWithBlame;

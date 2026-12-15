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
var format = require( 'util' ).format;
var path = require( 'path' );
var listFiles = require( './files.js' );
var resolveArea = require( './classify.js' );
var highlightLines = require( './highlight.js' );
var extractCommentBody = require( './comment.js' );


// VARIABLES //

// Annotation keywords (in display order):
var KEYWORDS = [ 'TODO', 'FIXME', 'OPTIMIZE' ];
var RE_TAG = new RegExp( '\\b(' + KEYWORDS.join( '|' ) + ')\\b(:?)', 'g' );

// Number of lines to include before and after an annotation:
var CONTEXT_LINES = 10;

// File types in which `#` does not begin a comment:
var RE_NO_HASH_COMMENT = /\.(?:c|cpp|css|f|f90|h|hpp|html|js|md|ts)$/i;


// FUNCTIONS //

/**
* Scans a single file for annotation comments.
*
* @private
* @param {string} rootDir - repository root directory
* @param {string} posixPath - POSIX-normalized relative file path
* @param {Array<Object>} out - accumulator array of annotation records
*/
function scanFile( rootDir, posixPath, out ) {
	var isMarkdown;
	var seenOnLine;
	var allowHash;
	var fullPath;
	var hasColon;
	var lines;
	var start;
	var html;
	var stat;
	var area;
	var line;
	var body;
	var buf;
	var raw;
	var tag;
	var len;
	var idx;
	var m;
	var i;

	fullPath = path.join( rootDir, posixPath );
	try {
		stat = fs.lstatSync( fullPath );
		if ( !stat.isFile() ) {
			return;
		}
	} catch ( err ) { // eslint-disable-line no-unused-vars
		return;
	}
	buf = fs.readFileSync( fullPath );

	// Skip binary files containing NUL bytes:
	if ( buf.indexOf( 0 ) !== -1 ) {
		return;
	}
	allowHash = !RE_NO_HASH_COMMENT.test( posixPath );
	isMarkdown = /\.md$/i.test( posixPath );
	raw = buf.toString( 'utf8' );
	lines = raw.replace( /\r?\n$/, '' ).split( /\r?\n/ );
	html = null;

	for ( i = 0; i < lines.length; i++ ) {
		line = lines[ i ];
		RE_TAG.lastIndex = 0;
		seenOnLine = {};
		for ( m = RE_TAG.exec( line ); m !== null; m = RE_TAG.exec( line ) ) {
			tag = m[ 1 ];
			if ( seenOnLine[ tag ] ) {
				continue;
			}
			hasColon = m[ 2 ] === ':';

			// Skip Markdown inline code which documents a keyword (e.g., "Use `// TODO:` to annotate tasks."):
			if ( isMarkdown && line.slice( 0, m.index ).split( '`' ).length % 2 === 0 ) {
				continue;
			}
			len = m[ 0 ].length;
			idx = m.index;
			body = extractCommentBody( line, idx, len, hasColon, allowHash );
			if ( !body ) {
				continue;
			}
			if ( !html ) {
				area = resolveArea( posixPath );
				html = highlightLines( posixPath, lines );
			}
			seenOnLine[ tag ] = true;
			start = Math.max( 0, i-CONTEXT_LINES );
			out.push({
				'tag': tag,
				'hasColon': hasColon,
				'file': posixPath,
				'line': i + 1,
				'text': body.text,
				'area': area,
				'contextStart': start + 1,
				'context': html.slice( start, i+CONTEXT_LINES+1 ).join( '\n' )
			});
		}
	}
}

/**
* Increments a key counter in a plain object map.
*
* @private
* @param {Object} map - counter object
* @param {string} key - key name
*/
function incCount( map, key ) {
	if ( Object.prototype.hasOwnProperty.call( map, key ) ) {
		map[ key ] += 1;
	} else {
		map[ key ] = 1;
	}
}


// MAIN //

/**
* Scans a `stdlib` repository checkout and returns structured annotation data.
*
* @private
* @param {Object} opts - extraction options
* @param {string} opts.root - repository root directory
* @param {string} [opts.sha=''] - scanned commit SHA
* @param {string} [opts.ref='develop'] - scanned git ref
* @param {string} [opts.commitDate=''] - scanned commit ISO timestamp
* @throws {TypeError} options must include a `root` directory path
* @throws {Error} repository root must be an existing directory
* @returns {Object} extraction payload `{ meta, stats, items }`
*
* @example
* var data = extractAnnotations({ 'root': '/path/to/stdlib', 'sha': 'abc1234' });
*/
function extractAnnotations( opts ) {
	var commitDate;
	var scannedAt;
	var byColon;
	var byArea;
	var byTag;
	var files;
	var items;
	var root;
	var item;
	var sha;
	var ref;
	var i;

	if ( !opts || typeof opts.root !== 'string' || !opts.root ) {
		throw new TypeError( 'invalid argument. Options must include a valid `root` directory path.' );
	}
	root = path.resolve( opts.root );
	if ( !fs.existsSync( root ) || !fs.statSync( root ).isDirectory() ) {
		throw new Error( format( 'invalid argument. Repository root must be an existing directory. Value: `%s`.', root ) );
	}
	sha = opts.sha || '';
	ref = opts.ref || 'develop';
	commitDate = opts.commitDate || '';
	scannedAt = new Date().toISOString();

	files = listFiles( root );

	items = [];
	for ( i = 0; i < files.length; i++ ) {
		scanFile( root, files[ i ], items );
	}

	byTag = {};
	byArea = {};
	byColon = {
		'withColon': 0,
		'withoutColon': 0
	};
	for ( i = 0; i < items.length; i++ ) {
		item = items[ i ];
		incCount( byTag, item.tag );
		incCount( byArea, item.area );
		if ( item.hasColon ) {
			byColon.withColon += 1;
		} else {
			byColon.withoutColon += 1;
		}
	}

	return {
		'meta': {
			'repository': 'stdlib-js/stdlib',
			'ref': ref,
			'sha': sha,
			'commitDate': commitDate,
			'scannedAt': scannedAt,
			'keywords': KEYWORDS,
			'scannedFiles': files.length
		},
		'stats': {
			'total': items.length,
			'byTag': byTag,
			'byArea': byArea,
			'byColon': byColon
		},
		'items': items
	};
}


// EXPORTS //

module.exports = extractAnnotations;

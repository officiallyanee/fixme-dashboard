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
var execFileSync = require( 'child_process' ).execFileSync;
var exclusions = require( './exclusions.js' );
var classifyPath = require( './classify.js' );
var highlightLines = require( './highlight.js' );


// VARIABLES //

var DEFAULT_KEYWORDS = [ 'TODO', 'FIXME', 'OPTIMIZE' ];

// Number of lines to include before and after an annotation:
var CONTEXT_LINES = 10;

var RE_COMMENT_PREFIX = /^(?:\/\/+|#+|<!--+|\/\*+|\*+)\s*/;
var RE_TRAILING_CLOSE = /\s*(?:\*\/|-->)\s*$/;
var RE_LEADING_PUNCT = /^[:\-]\s*/;
var RE_BLOCK_PREFIX = /^\*(?:\s+|$)/;
var RE_ANNOTATION_START = /(?:^|[([,;:.])\s*$/;
var RE_QUOTE = /["'`]/;

// Trailing comments which suppress linter warnings (e.g., `# nolint: todo_comment_linter` or `// eslint-disable-line no-console`):
var RE_LINT_DIRECTIVE = /\s+(?:#|\/\/|\/\*)\s*(?:nolint|noqa|NOLINT(?:NEXTLINE)?|eslint-(?:disable|enable)[\w-]*|pylint:|shellcheck\s+disable|cspell:|@ts-(?:ignore|expect-error|nocheck)|prettier-ignore|istanbul\s+ignore|c8\s+ignore)\b.*$/;

// File types in which `#` does not begin a comment:
var RE_NO_HASH_COMMENT = /\.(?:c|cpp|css|f|f90|h|hpp|html|js|md|ts)$/i;


// FUNCTIONS //

/**
* Compiles a word-boundary regular expression for a list of annotation keywords.
*
* @private
* @param {Array<string>} keywords - list of uppercase annotation keywords
* @returns {RegExp} compiled regular expression
*/
function buildKeywordRegex( keywords ) {
	var escaped;
	var i;

	escaped = [];
	for ( i = 0; i < keywords.length; i++ ) {
		escaped.push( keywords[ i ].replace( /[.*+?^${}()|[\]\\]/g, '\\$&' ) );
	}
	return new RegExp( '\\b(' + escaped.join( '|' ) + ')\\b(:?)', 'g' );
}

/**
* Finds the index of a comment starter preceding an annotation match on a line.
*
* @private
* @param {string} before - substring preceding the keyword match
* @param {boolean} allowHashComment - whether `#` indicates a comment in the current file type
* @returns {number} index of comment marker or `-1`
*/
function findCommentContext( before, allowHashComment ) {
	var idx;

	idx = before.lastIndexOf( '//' );
	if ( idx !== -1 ) {
		return idx;
	}
	idx = before.lastIndexOf( '/*' );
	if ( idx !== -1 ) {
		return idx;
	}
	idx = before.lastIndexOf( '<!--' );
	if ( idx !== -1 ) {
		return idx;
	}
	if ( /^\s*\*(?!\/)/.test( before ) ) {
		return before.indexOf( '*' );
	}
	if ( allowHashComment ) {
		if ( /^\s*#/.test( before ) ) {
			return before.indexOf( '#' );
		}
		if ( /\s#(?:\s|$)/.test( before ) ) {
			return before.lastIndexOf( '#' );
		}
	}
	return -1;
}

/**
* Tests whether a keyword is a template placeholder (e.g., `{{TODO:name}}`) or a quoted reference to the keyword itself (e.g., `"TODO:"`).
*
* @private
* @param {string} before - substring preceding the keyword match
* @param {string} rest - substring following the keyword match
* @returns {boolean} boolean indicating whether a keyword is not an annotation
*/
function isMention( before, rest ) {
	var ch;

	if ( /\{\{\s*$/.test( before ) ) {
		return true;
	}
	ch = before.charAt( before.length-1 );
	return RE_QUOTE.test( ch ) && rest.charAt( 0 ) === ch;
}

/**
* Extracts a clean annotation body from a matched line.
*
* @private
* @param {string} line - raw source line
* @param {number} matchIndex - character index of the keyword
* @param {number} matchLength - length of the keyword + optional colon
* @param {boolean} hasColon - whether the keyword is immediately followed by `:`
* @param {boolean} allowHashComment - whether `#` indicates a comment in the current file type
* @returns {(Object|null)} extracted `{ text, inComment }` or `null` if non-comment prose
*/
function extractCommentBody( line, matchIndex, matchLength, hasColon, allowHashComment ) {
	var commentIdx;
	var before;
	var body;
	var rest;

	before = line.slice( 0, matchIndex );
	commentIdx = findCommentContext( before, allowHashComment );

	rest = line.slice( matchIndex + matchLength );
	if ( isMention( before, rest ) ) {
		return null;
	}

	// When there is no colon, require an explicit comment marker so English prose (e.g., "todo list") is not falsely flagged:
	if ( !hasColon && commentIdx === -1 ) {
		return null;
	}

	rest = rest.replace( RE_LINT_DIRECTIVE, '' ).replace( RE_TRAILING_CLOSE, '' );

	// When there is no colon, require that the keyword either begin or end the comment so that comments which merely refer to a keyword (e.g., "list TODO comments") are not falsely flagged:
	if (
		!hasColon &&
		/\S/.test( rest ) &&
		!RE_ANNOTATION_START.test( before.slice( commentIdx ).replace( RE_COMMENT_PREFIX, '' ) )
	) {
		return null;
	}
	rest = rest.replace( RE_LEADING_PUNCT, '' );
	body = rest.replace( /^\s+|\s+$/g, '' );

	if ( !body && commentIdx !== -1 ) {
		// Handle trailing markers like `'skip': IS_BROWSER // FIXME` or `// TODO`:
		body = before.slice( 0, commentIdx ).replace( /^\s+|\s+$/g, '' );

		// Discard the leading asterisk of a block comment (e.g., ` * // TODO`):
		body = body.replace( RE_BLOCK_PREFIX, '' );
		if ( body.length > 120 ) {
			body = body.slice( 0, 117 ) + '...';
		}
		if ( body ) {
			body = '(on) ' + body;
		}
	}
	return {
		'text': body,
		'inComment': ( commentIdx !== -1 ) || RE_COMMENT_PREFIX.test( before.replace( /^\s+/, '' ) )
	};
}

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

	if ( !fs.existsSync( path.join( rootDir, '.git' ) ) ) {
		return null;
	}
	try {
		raw = execFileSync( 'git', [ '-C', rootDir, 'ls-files', '-z' ], {
			'encoding': 'utf8',
			'maxBuffer': 64 * 1024 * 1024,
			'stdio': [ 'ignore', 'pipe', 'ignore' ]
		});
	} catch ( err ) {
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

	fullDir = relDir ? path.join( rootDir, relDir ) : rootDir;
	entries = fs.readdirSync( fullDir, { 'withFileTypes': true } );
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
		relPath = relDir ? ( relDir + '/' + entry.name ) : entry.name;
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

/**
* Scans a single file for annotation comments.
*
* @private
* @param {string} rootDir - repository root directory
* @param {string} posixPath - POSIX-normalized relative file path
* @param {RegExp} re - compiled keyword regex
* @param {Array<Object>} out - accumulator array of annotation records
*/
function scanFile( rootDir, posixPath, re, out ) {
	var allowHashComment;
	var isMarkdown;
	var seenOnLine;
	var fullPath;
	var hasColon;
	var lines;
	var start;
	var html;
	var stat;
	var meta;
	var line;
	var body;
	var buf;
	var raw;
	var tag;
	var m;
	var i;

	fullPath = path.join( rootDir, posixPath );
	try {
		stat = fs.lstatSync( fullPath );
		if ( !stat.isFile() ) {
			return;
		}
	} catch ( err ) {
		return;
	}
	buf = fs.readFileSync( fullPath );

	// Skip binary files containing NUL bytes:
	if ( buf.indexOf( 0 ) !== -1 ) {
		return;
	}
	allowHashComment = !RE_NO_HASH_COMMENT.test( posixPath );
	isMarkdown = /\.md$/i.test( posixPath );
	raw = buf.toString( 'utf8' );
	lines = raw.replace( /\r?\n$/, '' ).split( /\r?\n/ );
	meta = null;

	for ( i = 0; i < lines.length; i++ ) {
		line = lines[ i ];
		re.lastIndex = 0;
		seenOnLine = {};
		while ( ( m = re.exec( line ) ) !== null ) {
			tag = m[ 1 ];
			if ( seenOnLine[ tag ] ) {
				continue;
			}
			hasColon = m[ 2 ] === ':';

			// Skip Markdown inline code which documents a keyword (e.g., "Use `// TODO:` to annotate tasks."):
			if ( isMarkdown && line.slice( 0, m.index ).split( '`' ).length % 2 === 0 ) {
				continue;
			}
			body = extractCommentBody( line, m.index, m[ 0 ].length, hasColon, allowHashComment );
			if ( !body ) {
				continue;
			}
			if ( !meta ) {
				meta = classifyPath( posixPath );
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
				'area': meta.area,
				'pkg': meta.pkg,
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

/**
* Scans a `stdlib` repository checkout and returns structured annotation data.
*
* @private
* @param {Object} opts - extraction options
* @param {string} opts.root - repository root directory
* @param {string} [opts.sha=''] - scanned commit SHA
* @param {string} [opts.ref='develop'] - scanned git ref
* @param {string} [opts.commitDate=''] - scanned commit ISO timestamp
* @param {Array<string>} [opts.keywords] - keywords to extract
* @returns {Object} extraction payload `{ meta, stats, items }`
*
* @example
* var data = extractAnnotations({ 'root': '/path/to/stdlib', 'sha': 'abc1234' });
*/
function extractAnnotations( opts ) {
	var commitDate;
	var scannedAt;
	var keywords;
	var byColon;
	var byArea;
	var byTag;
	var files;
	var items;
	var root;
	var item;
	var sha;
	var ref;
	var re;
	var i;

	if ( !opts || typeof opts.root !== 'string' || !opts.root ) {
		throw new TypeError( 'invalid argument. Options must include a valid `root` directory path.' );
	}
	root = path.resolve( opts.root );
	if ( !fs.existsSync( root ) ) {
		throw new Error( 'repository root directory does not exist: ' + root );
	}
	keywords = ( opts.keywords && opts.keywords.length ) ? opts.keywords : DEFAULT_KEYWORDS;
	sha = opts.sha || '';
	ref = opts.ref || 'develop';
	commitDate = opts.commitDate || '';
	scannedAt = new Date().toISOString();

	re = buildKeywordRegex( keywords );
	files = listGitFiles( root );
	if ( files === null ) {
		files = [];
		walkDir( root, '', files );
	}

	items = [];
	for ( i = 0; i < files.length; i++ ) {
		scanFile( root, files[ i ], re, items );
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
			'keywords': keywords,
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

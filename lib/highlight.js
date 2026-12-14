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
var hljs = require( 'highlight.js' );
var markdown = require( 'highlight.js/lib/languages/markdown' ); // eslint-disable-line stdlib/require-file-extensions


// VARIABLES //

// Map of file extensions and names to highlight.js languages:
var LANGUAGES = {
	'.c': 'c',
	'.clang-format': 'yaml',
	'.cpp': 'cpp',
	'.css': 'css',
	'.f': 'fortran',
	'.f90': 'fortran',
	'.h': 'c',
	'.hpp': 'cpp',
	'.html': 'xml',
	'.jl': 'julia',
	'.js': 'javascript',
	'.json': 'json',
	'.md': 'markdown',
	'.mk': 'makefile',
	'.py': 'python',
	'.r': 'r',
	'.sh': 'bash',
	'.ts': 'typescript',
	'.yaml': 'yaml',
	'.yml': 'yaml',
	'Makefile': 'makefile'
};

// Map of interpreters named in a shebang line to highlight.js languages:
var INTERPRETERS = {
	'bash': 'bash',
	'node': 'javascript',
	'python': 'python',
	'python3': 'python',
	'Rscript': 'r',
	'sh': 'bash'
};

var RE_TOKEN = /<span[^>]*>|<\/span>|\n/g;


// FUNCTIONS //

/**
* Returns the highlight.js Markdown grammar extended to recognize HTML comments.
*
* ## Notes
*
* -   The built-in grammar only hands HTML tags to the XML grammar, so HTML comments (which hold many annotations in stdlib READMEs) are otherwise left uncolored and any tags inside them are colored as markup.
*
* @private
* @param {Object} hljs - highlight.js instance
* @returns {Object} language definition
*/
function markdownWithComments( hljs ) {
	var lang = markdown( hljs );
	lang.contains.unshift( hljs.COMMENT( '<!--', '-->' ) ); // eslint-disable-line new-cap
	return lang;
}

/**
* Resolves the highlight.js language for a file.
*
* @private
* @param {string} file - file path
* @param {string} firstLine - first line of the file
* @returns {string} language name or empty string
*/
function resolveLanguage( file, firstLine ) {
	var parts;
	var base;
	var ext;
	var cmd;

	base = path.basename( file );
	if ( LANGUAGES[ base ] ) {
		return LANGUAGES[ base ];
	}
	ext = path.extname( base ).toLowerCase() || base.toLowerCase();
	if ( LANGUAGES[ ext ] ) {
		return LANGUAGES[ ext ];
	}
	if ( firstLine.slice( 0, 2 ) !== '#!' ) {
		return '';
	}
	// Resolve the interpreter (e.g., `#!/usr/bin/env bash` or `#!/bin/sh`):
	parts = firstLine.slice( 2 ).trim().split( /\s+/ );
	cmd = path.basename( parts[ 0 ] );
	if ( cmd === 'env' ) {
		cmd = parts[ ( parts[ 1 ] === '-S' ) ? 2 : 1 ] || '';
	}
	return INTERPRETERS[ cmd ] || '';
}

/**
* Repeats a string.
*
* @private
* @param {string} str - string to repeat
* @param {NonNegativeInteger} n - number of repetitions
* @returns {string} repeated string
*/
function repeat( str, n ) {
	var out;
	var i;

	out = '';
	for ( i = 0; i < n; i++ ) {
		out += str;
	}
	return out;
}

/**
* Escapes HTML special characters.
*
* @private
* @param {string} str - input string
* @returns {string} escaped string
*/
function escapeHTML( str ) {
	return str.replace( /&/g, '&amp;' ).replace( /</g, '&lt;' ).replace( />/g, '&gt;' );
}

/**
* Splits highlighted HTML into lines, closing and reopening elements which span multiple lines so that each line is valid HTML on its own.
*
* @private
* @param {string} html - highlighted HTML
* @returns {Array<string>} lines
*/
function splitLines( html ) {
	var stack;
	var line;
	var last;
	var out;
	var tok;
	var m;

	RE_TOKEN.lastIndex = 0;
	stack = [];
	out = [];
	line = '';
	last = 0;
	for ( m = RE_TOKEN.exec( html ); m !== null; m = RE_TOKEN.exec( html ) ) {
		tok = m[ 0 ];
		line += html.slice( last, m.index );
		last = m.index + tok.length;
		if ( tok === '\n' ) {
			out.push( line + repeat( '</span>', stack.length ) );
			line = stack.join( '' );
		} else if ( tok === '</span>' ) {
			stack.pop();
			line += tok;
		} else {
			stack.push( tok );
			line += tok;
		}
	}
	out.push( line + html.slice( last ) );
	return out;
}


// MAIN //

/**
* Highlights the lines of a source file.
*
* @private
* @param {string} file - file path
* @param {Array<string>} lines - file lines
* @returns {Array<string>} lines of HTML
*
* @example
* var out = highlightLines( 'main.js', [ 'var x = 1;' ] );
* // returns [ '<span class="hljs-keyword">var</span> x = <span class="hljs-number">1</span>;' ]
*/
function highlightLines( file, lines ) {
	var lang;
	var src;

	src = lines.join( '\n' );
	lang = resolveLanguage( file, lines[ 0 ] );
	if ( !lang ) {
		return escapeHTML( src ).split( '\n' );
	}
	return splitLines( hljs.highlight( src, {
		'language': lang,
		'ignoreIllegals': true
	}).value );
}

// Recognize HTML comments in Markdown:
hljs.registerLanguage( 'markdown', markdownWithComments );


// EXPORTS //

module.exports = highlightLines;

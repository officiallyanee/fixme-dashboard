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

var RE_COMMENT_PREFIX = /^(?:\/\/+|#+|<!--+|\/\*+|\*+)\s*/;
var RE_TRAILING_CLOSE = /\s*(?:\*\/|-->)\s*$/;
var RE_LEADING_PUNCT = /^[:-]\s*/;
var RE_BLOCK_PREFIX = /^\*(?:\s+|$)/;
var RE_ANNOTATION_START = /(?:^|[([,;:.])\s*$/;
var RE_QUOTE = /["'`]/;

// Trailing comments which suppress linter warnings (e.g., `# nolint: todo_comment_linter` or `// eslint-disable-line no-console`):
var RE_LINT_DIRECTIVE = /\s+(?:#|\/\/|\/\*)\s*(?:nolint|noqa|NOLINT(?:NEXTLINE)?|eslint-(?:disable|enable)[\w-]*|pylint:|shellcheck\s+disable|cspell:|@ts-(?:ignore|expect-error|nocheck)|prettier-ignore|istanbul\s+ignore|c8\s+ignore)\b.*$/;


// FUNCTIONS //

/**
* Finds the index of a comment starter preceding an annotation match on a line.
*
* @private
* @param {string} before - substring preceding the keyword match
* @param {boolean} allowHash - whether `#` indicates a comment in the current file type
* @returns {number} index of comment marker or `-1`
*/
function findCommentContext( before, allowHash ) {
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
	if ( allowHash ) {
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


// MAIN //

/**
* Extracts a clean annotation body from a matched line.
*
* @private
* @param {string} line - raw source line
* @param {number} idx - character index of the keyword
* @param {number} len - length of the keyword and optional colon
* @param {boolean} hasColon - whether the keyword is immediately followed by `:`
* @param {boolean} allowHash - whether `#` indicates a comment in the current file type
* @returns {(Object|null)} extracted `{ text, inComment }` or `null` if non-comment prose
*/
function extractCommentBody( line, idx, len, hasColon, allowHash ) {
	var commentIdx;
	var before;
	var body;
	var rest;

	before = line.slice( 0, idx );
	commentIdx = findCommentContext( before, allowHash );

	rest = line.slice( idx + len );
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


// EXPORTS //

module.exports = extractCommentBody;

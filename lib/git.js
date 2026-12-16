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

var existsSync = require( 'fs' ).existsSync;
var join = require( 'path' ).join;
var execFileSync = require( 'child_process' ).execFileSync;


// VARIABLES //

// Prevent on-demand fetches from triggering background repacking, which can remove packfiles while concurrent `git blame` processes are reading them:
var GIT_FLAGS = [ '-c', 'gc.auto=0', '-c', 'maintenance.auto=false', '-c', 'core.quotePath=false' ];


// FUNCTIONS //

/**
* Executes a git command in a repository root and trims stdout.
*
* @private
* @param {string} rootDir - repository root directory
* @param {Array<string>} args - git arguments
* @returns {string} trimmed stdout or empty string on error
*/
function readGit( rootDir, args ) {
	var out;

	try {
		out = execFileSync( 'git', [ '-C', rootDir ].concat( args ), {
			'encoding': 'utf8',
			'stdio': [ 'ignore', 'pipe', 'ignore' ]
		});
		return out.replace( /^\s+|\s+$/g, '' );
	} catch ( err ) { // eslint-disable-line no-unused-vars
		return '';
	}
}

/**
* Checks whether a git repository is a shallow clone.
*
* @private
* @param {string} rootDir - repository root directory
* @returns {boolean} boolean indicating whether a repository is a shallow clone or git is unavailable
*/
function isShallowRepo( rootDir ) {
	var out;

	if ( !existsSync( join( rootDir, '.git' ) ) ) {
		return true;
	}
	out = readGit( rootDir, [ 'rev-parse', '--is-shallow-repository' ] );
	return out === '' || out === 'true';
}

/**
* Checks whether a git repository uses partial clone promisor filtering.
*
* @private
* @param {string} rootDir - repository root directory
* @returns {boolean} boolean indicating whether a repository is a partial clone
*/
function isPartialClone( rootDir ) {
	return readGit( rootDir, [ 'config', '--get', 'remote.origin.promisor' ] ) === 'true';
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
		execFileSync( 'git', [ '-C', rootDir ].concat( GIT_FLAGS, [ 'commit-graph', 'write', '--reachable', '--changed-paths' ] ), {
			'stdio': [ 'ignore', 'ignore', 'ignore' ]
		});
	} catch ( err ) { // eslint-disable-line no-unused-vars
		// Continue without a commit-graph file...
	}
}


// EXPORTS //

module.exports = {
	'GIT_FLAGS': GIT_FLAGS,
	'isPartialClone': isPartialClone,
	'isShallowRepo': isShallowRepo,
	'readGit': readGit,
	'writeCommitGraph': writeCommitGraph
};

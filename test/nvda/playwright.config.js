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

/**
* Playwright configuration for the NVDA tests.
*
* ## Notes
*
* -   NVDA runs only on Windows, so these tests run in the `test_nvda` workflow, rather than locally.
* -   The tests expect annotation data at `public/data/annotations.json`. The workflow downloads the published data.
*/

'use strict';

// MODULES //

var resolve = require( 'path' ).resolve;
var devices = require( '@playwright/test' ).devices;
var withGuidepup = require( '@guidepup/playwright' ).withGuidepup;


// VARIABLES //

var PORT = 8080;


// MAIN //

/**
* Configuration (`withGuidepup` runs the tests one at a time in a headed browser, as there is only one screen reader).
*
* @private
* @type {Object}
*/
var config = withGuidepup({
	'testMatch': 'test.js',
	'timeout': 5 * 60 * 1000,
	'retries': 2,
	'reportSlowTests': null,
	'reporter': [
		[ 'list' ],
		[ 'html', {
			'open': 'never'
		}]
	],
	'use': {
		'baseURL': 'http://127.0.0.1:' + PORT
	},
	'projects': [
		{
			'name': 'chromium',
			'use': devices[ 'Desktop Chrome' ]
		}
	],
	'webServer': {
		'command': 'node ./bin/serve --port ' + PORT,
		'cwd': resolve( __dirname, '../..' ),
		'url': 'http://127.0.0.1:' + PORT,
		'reuseExistingServer': true
	}
});


// EXPORTS //

module.exports = config;

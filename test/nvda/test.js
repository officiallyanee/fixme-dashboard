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
* Checks what NVDA says on the dashboard.
*
* ## Notes
*
* -   Keys are pressed through NVDA (`nvda.press`), so that NVDA handles them as it would for a user. Typing and waiting for page updates go through Playwright, inside `nvda.capture`, which records what NVDA says meanwhile.
* -   Counts depend on the data, so the checks match patterns rather than exact phrases.
* -   Each test attaches everything NVDA said, as `nvda-spoken-phrases.txt`, which is worth reading even when the tests pass.
*/

'use strict';

// MODULES //

var test = require( '@guidepup/playwright' ).nvdaTest;
var expect = require( '@playwright/test' ).expect;


// VARIABLES //

var MAX_TABS = 30;
var STATUS_WAIT = 1500; // milliseconds (the status is announced after a 500 ms pause)


// FUNCTIONS //

/**
* Presses Tab until NVDA says a phrase matching a pattern.
*
* @private
* @param {Object} nvda - NVDA instance
* @param {RegExp} re - pattern
* @throws {Error} must find a match within `MAX_TABS` presses
* @returns {Promise<string>} matching phrase
*/
async function tabUntil( nvda, re ) {
	var phrase;
	var i;

	for ( i = 0; i < MAX_TABS; i++ ) {
		await nvda.press( 'Tab' );
		phrase = await nvda.lastSpokenPhrase();
		if ( re.test( phrase ) ) {
			return phrase;
		}
	}
	throw new Error( 'NVDA did not say anything matching ' + re + ' within ' + MAX_TABS + ' presses of Tab.' );
}


// TESTS //

test.use({
	'nvdaStartOptions': {
		'capture': true
	}
});

test.beforeEach( async function setup({ page, nvda }) {
	await page.goto( '/', {
		'waitUntil': 'load'
	});

	// Wait for the data to load:
	await expect( page.locator( '#status' ) ).toContainText( 'annotations' );
	await nvda.navigateToWebContent();
});

test.afterEach( async function attachLog({ nvda }, testInfo ) {
	var log = await nvda.spokenPhraseLog();
	await testInfo.attach( 'nvda-spoken-phrases.txt', {
		'body': log.join( '\n' ),
		'contentType': 'text/plain'
	});
});

test( 'reads each tag with its count and pressed state', async function tags({ nvda }) {
	var phrase = await tabUntil( nvda, /TODO/ );
	expect( phrase ).toMatch( /TODO,\s*[\d,]+\s*annotations/ ); // NVDA may join the visually hidden text without spaces
	expect( phrase ).toMatch( /pressed/i );
});

test( 'moves to the search field on Ctrl+K, and announces the results', async function search({ page, nvda }) {
	var status = page.locator( '#status' );
	var prev;
	var out;

	await nvda.press( 'Control+k' );
	expect( await nvda.lastSpokenPhrase() ).toMatch( /Search/ );

	prev = await status.textContent();
	out = await nvda.capture( async function type() {
		await page.keyboard.type( 'better examples' );
		await expect( status ).not.toHaveText( prev );
		await page.waitForTimeout( STATUS_WAIT );
	});
	expect( out.spokenPhrase ).toMatch( /[\d,]+ annotations?/ );
});

test( 'opens a filter dropdown, moves through it, and closes it with Escape', async function dropdown({ page, nvda }) {
	var list = page.locator( '#filter-area-list' );
	var phrase;

	await nvda.press( 'Control+k' );
	phrase = await tabUntil( nvda, /Area:/ );
	expect( phrase ).toMatch( /Area: All areas/ );
	expect( phrase ).toMatch( /collapsed/i );

	await nvda.press( 'Enter' );
	expect( await nvda.lastSpokenPhrase() ).toMatch( /All areas/ );

	await nvda.press( 'ArrowDown' );
	expect( await nvda.lastSpokenPhrase() ).toMatch( /stdlib/ ); // e.g., "at stdlib slash array"

	// NVDA may use the first Escape to leave focus mode, rather than passing it to the page, so record whether the list closed after each press:
	await nvda.press( 'Escape' );
	test.info().annotations.push({
		'type': 'Escape 1',
		'description': ( await list.isVisible() ) ? 'list still open' : 'list closed'
	});
	if ( await list.isVisible() ) {
		await nvda.press( 'Escape' );
		test.info().annotations.push({
			'type': 'Escape 2',
			'description': ( await list.isVisible() ) ? 'list still open' : 'list closed'
		});
	}
	await expect( list ).toBeHidden();
	expect( await nvda.lastSpokenPhrase() ).toMatch( /Area:/ );
});

test( 'reads an annotation\'s age in words', async function age({ nvda }) {
	await tabUntil( nvda, /locations|code around/i );
	await nvda.navigateNextUntil( /last changed .+ ago/, {
		'maxNavigationAttempts': 10
	});
	expect( await nvda.lastSpokenPhrase() ).toMatch( /last changed \d+ \w+ ago/ );
});

test( 'moves to the top of the list after changing page, and announces the range', async function paging({ page, nvda }) {
	var out;

	await page.locator( '#next-page' ).focus();
	out = await nvda.capture( async function next() {
		await page.keyboard.press( 'Enter' );
		await expect( page.locator( '#status' ) ).toContainText( '101 to 200' );
		await page.waitForTimeout( STATUS_WAIT );
	});
	await expect( page.locator( '#annotations' ) ).toBeFocused();
	expect( out.spokenPhrase ).toMatch( /showing results 101 to 200/ );
});

import assert from "node:assert/strict";
import test from "node:test";
import { launchBrowser, openPage } from "./site.js";

test( "search exposes all results and resets paging when the query changes", async ( t ) => {
	const browser = await launchBrowser( t );
	const page = await browser.newPage();
	await openPage( page, "/topics/" );
	const input = "#post-search-input";
	const links = "[data-post-search-results] a";
	const more = "[data-search-more]";
	const urls = () => page.$$eval( links, nodes => nodes.map( link => link.pathname ) );
	await page.type( input, "the" );
	await page.waitForSelector( more, { visible: true } );
	const total = await page.$eval( "#post-search-status", el => Number.parseInt( el.textContent, 10 ) );
	assert.ok( total > 20 );
	assert.equal( ( await urls() ).length, 20 );
	for ( let shown = 20; shown < total; shown += 20 ) {
		await page.focus( more );
		await page.keyboard.press( "Enter" );
		assert.ok( await page.$$eval( links, ( nodes, i ) => nodes[i].matches( ":focus" ), shown ) );
		assert.equal( ( await urls() ).length, Math.min( total, shown + 20 ) );
	}
	assert.equal( new Set( await urls() ).size, total );
	assert.ok( await page.$eval( more, el => el.hidden ) );

	await page.focus( input );
	await page.keyboard.press( "Escape" );
	await page.keyboard.type( "node.js" );
	const dotted = await urls();
	assert.ok( dotted.length > 0 );
	await page.keyboard.press( "Escape" );
	await page.keyboard.type( "nodejs" );
	assert.deepEqual( await urls(), dotted );
	await page.keyboard.press( "Escape" );
	await page.keyboard.type( "the" );
	assert.equal( ( await urls() ).length, 20 );
} );

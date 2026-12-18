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

test( "find a project by name or keyword and follow its deep link on mobile", async ( t ) => {
	const browser = await launchBrowser( t );
	const page = await browser.newPage();
	await page.setViewport( { width: 375, height: 812, isMobile: true } );
	await openPage( page, "/topics/" );
	await page.type( "#post-search-input", "DoodleBot" );
	await page.waitForSelector( "[data-project-matches] a[href='/projects/#mongodb-site-agent']", { visible: true } );
	await page.keyboard.press( "Escape" );
	assert.ok( await page.$eval( "[data-project-matches]", el => el.hidden ) );
	await page.keyboard.type( "inkleaf" );
	const link = "[data-project-matches] a[href='/projects/#inkleaf']";
	await page.waitForSelector( link, { visible: true } );
	await Promise.all( [ page.waitForNavigation(), page.click( link ) ] );
	assert.equal( await page.$eval( ":target h2", el => el.textContent ), "Inkleaf" );
	assert.ok( await page.$eval( "html", el => el.scrollWidth <= el.clientWidth ) );
	await page.$$eval( ".project-entry img", async ( images ) => {
		await Promise.all( images.map( ( image ) => {
			image.loading = "eager";
			return image.decode();
		} ) );
	} );
} );

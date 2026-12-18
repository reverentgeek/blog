import assert from "node:assert/strict";
import test from "node:test";
import { launchBrowser, openPage } from "./site.js";

test( "keyboard navigation and search", async ( t ) => {
	const browser = await launchBrowser( t );

	await t.test( "mobile skip link and menu move focus and restore it on Escape", async ( t ) => {
		const page = await browser.newPage();
		t.after( () => page.close() );
		await page.setViewport( { width: 375, height: 812, isMobile: true } );
		await openPage( page, "/" );
		await page.keyboard.press( "Tab" );
		await page.waitForSelector( ".skip-link:focus" );
		await page.keyboard.press( "Enter" );
		await page.waitForSelector( "#main:focus" );

		const button = "[data-mobile-menu-button]";
		await page.focus( button );
		await page.keyboard.press( "Enter" );
		await page.waitForSelector( "#mobile-menu", { visible: true } );
		assert.equal( await page.$eval( button, el => el.ariaExpanded ), "true" );
		assert.ok( await page.$eval( "html", el => el.scrollWidth <= el.clientWidth ) );
		await page.keyboard.press( "Tab" );
		await page.waitForSelector( "#mobile-menu a:focus" );
		await page.keyboard.press( "Escape" );
		await page.waitForSelector( "#mobile-menu", { hidden: true } );
		assert.equal( await page.$eval( button + ":focus", el => el.ariaExpanded ), "false" );
	} );

	await t.test( "gallery arrow keys wrap and Escape restores the original link", async ( t ) => {
		const page = await browser.newPage();
		t.after( () => page.close() );
		await openPage( page, "/doodles/" );
		const links = ".gallery-grid a";
		const count = await page.$$eval( links, nodes => nodes.length );
		assert.ok( count > 1 );
		await page.focus( links );
		await page.keyboard.press( "Enter" );
		await page.waitForSelector( ".lightbox-close:focus" );
		assert.ok( await page.$eval( "#main", el => el.inert ) );
		const image = ".lightbox-content img";
		const first = await page.$eval( image, el => el.src );
		await page.keyboard.press( "ArrowLeft" );
		assert.equal( await page.$eval( ".lightbox-counter", el => el.textContent ), `${ count } / ${ count }` );
		assert.notEqual( await page.$eval( image, el => el.src ), first );
		await page.keyboard.press( "ArrowRight" );
		assert.equal( await page.$eval( image, el => el.src ), first );
		await page.waitForFunction( () => globalThis.document.querySelector( ".lightbox-content img" ).naturalWidth > 0 );
		await page.keyboard.press( "Escape" );
		assert.ok( await page.$eval( links, el => el.matches( ":focus" ) ) );
		assert.equal( await page.$eval( "#main", el => el.inert ), false );
	} );

	await t.test( "search retries after an outage and reuses the recovered index", async ( t ) => {
		const page = await browser.newPage();
		t.after( () => page.close() );
		let requests = 0;
		await openPage( page, "/topics/", ( request, pathname ) => {
			if ( pathname !== "/search.json" || ++requests > 1 ) return false;
			request.abort();
			return true;
		} );
		assert.equal( requests, 0 );
		await page.focus( "#post-search-input" );
		await page.keyboard.press( "t" );
		await page.waitForFunction( () => globalThis.document.querySelector( "#post-search-status" ).textContent.includes( "isn't available" ) );
		await page.keyboard.type( "eleprompter" );
		const result = "[data-post-search-results] a";
		await page.waitForSelector( result, { visible: true } );
		assert.match( await page.$eval( result, el => el.textContent ), /teleprompter/i );
		await page.keyboard.type( "zzzzzz" );
		assert.equal( await page.$( result ), null );
		assert.match( await page.$eval( "#post-search-status", el => el.textContent ), /No posts/ );
		await page.keyboard.press( "Escape" );
		assert.equal( await page.$eval( "#post-search-status", el => el.textContent ), "" );
		assert.equal( requests, 2 );
	} );
} );

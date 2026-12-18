import assert from "node:assert/strict";
import { fileURLToPath } from "node:url";
import test from "node:test";
import { launchBrowser, openPage } from "./site.js";

const axePath = fileURLToPath( import.meta.resolve( "axe-core/axe.min.js" ) );

test( "automated WCAG A and AA checks", async ( t ) => {
	const browser = await launchBrowser( t );
	const cases = [
		{ path: "/" },
		{ path: "/", activate: "[data-mobile-menu-button]", waitFor: "#mobile-menu", mobile: true },
		{ path: "/", activate: "[data-agent-launcher]", waitFor: "#agent-panel" },
		{ path: "/projects/" },
		{ path: "/topics/", query: "inkleaf", waitFor: "[data-project-matches]", mobile: true },
		{ path: "/topics/", waitFor: "#post-search-input" },
		{ path: "/topics/", query: "the", waitFor: "[data-search-more]", mobile: true },
		{ path: "/building-an-ai-agent-for-my-website/" },
		{ path: "/doodles/", activate: ".gallery-grid a", waitFor: ".lightbox.active" },
		{ path: "/draw/", mobile: true }
	];

	for ( const { path, activate, waitFor, mobile, query } of cases ) {
		await t.test( [ path, activate, query ].filter( Boolean ).join( " " ), async ( t ) => {
			const page = await browser.newPage();
			t.after( () => page.close() );
			await page.setViewport( mobile ? { width: 375, height: 812, isMobile: true } : { width: 1280, height: 900 } );
			await openPage( page, path );
			if ( activate ) await page.click( activate );
			if ( query ) await page.type( "#post-search-input", query );
			if ( waitFor ) await page.waitForSelector( waitFor, { visible: true } );
			await page.waitForSelector( "main", { visible: true } );
			await page.addScriptTag( { path: axePath } );
			const failures = await page.evaluate( async () => {
				const { document } = globalThis;
				await document.fonts.ready;
				// Measuring contrast mid-fade gives different results depending on runner speed.
				const transitions = document.getAnimations().filter( animation =>
					animation.playState === "running" && Number.isFinite( animation.effect.getComputedTiming().endTime ) );
				await Promise.allSettled( transitions.map( animation => animation.finished ) );
				const { violations } = await globalThis.axe.run( {
					runOnly: { type: "tag", values: [ "wcag2a", "wcag2aa", "wcag21a", "wcag21aa", "wcag22aa" ] }
				} );
				return violations.map( ( { id, nodes } ) => `${ id } (${ nodes.length }): ${ nodes[0].target } ${ nodes[0].failureSummary }` );
			} );
			assert.equal( failures.length, 0, failures.join( "\n" ) );
		} );
	}
} );

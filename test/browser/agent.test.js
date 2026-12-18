import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import test from "node:test";
import { launchBrowser, openPage } from "./site.js";

const launcher = "[data-agent-launcher]";

test( "DoodleBot loads on demand and recovers from failed assets", async ( t ) => {
	const browser = await launchBrowser( t );

	for ( const failure of [ "css", "js", "initialization", "timeout" ] ) {
		await t.test( failure, async () => {
			const page = await browser.newPage();
			try {
				const requests = [];
				let failed = false;
				let stalled;
				await openPage( page, "/", ( request, pathname, contentType ) => {
					if ( !pathname.startsWith( "/agent/" ) ) return false;
					requests.push( pathname );
					if ( failed || !pathname.endsWith( failure === "css" ? ".css" : ".js" ) ) return false;
					failed = true;
					if ( failure === "timeout" ) stalled = request;
					else if ( failure === "initialization" ) request.respond( { contentType, body: "// no widget" } );
					else request.abort();
					return true;
				} );
				assert.deepEqual( requests, [] );
				await page.$eval( launcher, ( button ) => {
					button.click();
					button.click();
				} );
				await page.waitForSelector( ".load-failed:not([aria-busy])" );
				assert.match( await page.$eval( "#agent-status", el => el.textContent ), /retry/ );
				assert.equal( await page.$$eval( "link[href^='/agent/'], script[src^='/agent/']", nodes => nodes.length ), 0 );
				await page.click( launcher );
				await page.waitForSelector( "#agent-panel", { visible: true } );
				assert.equal( await page.$eval( "#agent-status", el => el.textContent ), "" );
				assert.equal( requests.length, failure === "css" ? 3 : 4 );
				if ( stalled ) {
					await stalled.respond( { contentType: "text/javascript", body: await readFile( "dist/agent/agent.js" ) } );
					await page.waitForNetworkIdle();
				}
				assert.equal( await page.$$eval( "#agent-panel", nodes => nodes.length ), 1 );
				await page.keyboard.press( "Escape" );
				await page.waitForSelector( "#agent-panel", { hidden: true } );
				assert.ok( await page.$eval( launcher, el => el === el.ownerDocument.activeElement ) );
				await page.click( launcher );
				await page.waitForSelector( "#agent-panel", { visible: true } );
				assert.equal( requests.length, failure === "css" ? 3 : 4 );
			} finally {
				await page.close();
			}
		} );
	}
} );

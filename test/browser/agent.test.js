import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import test from "node:test";
import puppeteer from "puppeteer-core"; // eslint-disable-line n/no-unpublished-import

const launcher = "[data-agent-launcher]";

test( "DoodleBot loads on demand and recovers from failed assets", async ( t ) => {
	const browser = await puppeteer.launch( process.env.CHROME_PATH ? { executablePath: process.env.CHROME_PATH } : { channel: "chrome" } );
	t.after( () => browser.close() );

	for ( const failure of [ "css", "js", "initialization", "timeout" ] ) {
		await t.test( failure, async () => {
			const page = await browser.newPage();
			try {
				const requests = [];
				let failed = false;
				let stalled;
				await page.setRequestInterception( true );
				// Serve only the built homepage and bundles from disk. No analytics, Turnstile or API calls.
				page.on( "request", async ( request ) => {
					const { origin, pathname } = new URL( request.url() );
					if ( origin !== "https://blog.test" ) return request.abort();
					if ( pathname === "/" ) return request.respond( { contentType: "text/html", body: await readFile( "dist/index.html" ) } );
					if ( !/^\/(assets|agent)\/[\w.-]+\.(js|css)$/.test( pathname ) ) return request.abort();
					const contentType = pathname.endsWith( ".js" ) ? "text/javascript" : "text/css";
					if ( pathname.startsWith( "/agent/" ) ) {
						requests.push( pathname );
						if ( !failed && pathname.endsWith( failure === "css" ? ".css" : ".js" ) ) {
							failed = true;
							if ( failure === "timeout" ) {
								stalled = request;
								return;
							}
							if ( failure === "initialization" ) return request.respond( { contentType, body: "// no widget" } );
							return request.abort();
						}
					}
					return request.respond( { contentType, body: await readFile( "dist" + pathname ) } );
				} );
				await page.goto( "https://blog.test/" );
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

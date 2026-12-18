import assert from "node:assert/strict";
import test from "node:test";
import { launchBrowser, openPage } from "./site.js";

// Each question consumes one token. The widget requests the next via reset().
function installTurnstileStub() {
	let issue;
	let serial = 0;
	globalThis.turnstile = {
		render( container, { callback } ) {
			issue = () => queueMicrotask( () => callback( `test-token-${ ++serial }` ) );
			issue();
			return "test-widget";
		},
		reset() {
			issue();
		}
	};
}

const source = { title: "Building an AI Agent", url: "https://blog.test/building-an-ai-agent-for-my-website/" };

test( "DoodleBot shows sources, keeps the session and recovers from a failed follow-up", async ( t ) => {
	const browser = await launchBrowser( t );
	const page = await browser.newPage();
	const questions = [];
	await openPage( page, "/", ( request, pathname, contentType, origin ) => {
		if ( origin === "https://challenges.cloudflare.com" && pathname === "/turnstile/v0/api.js" ) {
			request.respond( { contentType: "text/javascript", body: `(${ installTurnstileStub })();` } );
			return true;
		}
		if ( origin !== "https://blog.test" || pathname !== "/api/ask" ) return false;
		questions.push( JSON.parse( request.postData() ) );
		if ( questions.length === 2 ) {
			request.respond( { status: 500, contentType: "application/json", body: JSON.stringify( { error: "Temporary failure" } ) } );
			return true;
		}
		const events = [
			{ type: "sources", sources: [ source ] },
			{ type: "text", text: "David uses " },
			{ type: "text", text: questions.length === 1 ? "SiteSquatch." : "MongoDB Atlas." },
			{ type: "done" }
		];
		request.respond( { contentType: "application/x-ndjson", body: events.map( event => JSON.stringify( event ) ).join( "\n" ) + "\n" } );
		return true;
	} );

	await page.click( "[data-agent-launcher]" );
	await page.waitForSelector( "#agent-input", { visible: true } );
	async function ask( question, expected ) {
		await page.type( "#agent-input", question );
		await page.keyboard.press( "Enter" );
		await page.waitForFunction( text => globalThis.document.querySelector( ".agent-log[aria-busy=false]" )?.textContent.includes( text ), {}, expected );
		assert.equal( questions.at( -1 ).question, question );
		assert.equal( await page.$eval( ".agent-send", button => button.disabled ), false );
	}

	await ask( "How is this site built?", "David uses SiteSquatch." );
	assert.deepEqual( await page.$eval( ".agent-sources a", link => ( { title: link.textContent, url: link.href } ) ), source );
	await ask( "What database does he use?", "Temporary failure" );
	await ask( "Try that again", "David uses MongoDB Atlas." );
	assert.ok( questions[0].sessionId );
	assert.ok( questions.every( question => question.sessionId === questions[0].sessionId ) );
	assert.deepEqual( questions.map( question => question.token ), [ "test-token-1", "test-token-2", "test-token-3" ] );
} );

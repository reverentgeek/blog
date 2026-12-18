import assert from "node:assert/strict";
import test from "node:test";
import { waitForDeploy } from "../scripts/wait-for-deploy.js";

const sha = "a".repeat( 40 );

test( "wait for the exact production revision through outages and stale responses", async () => {
	const responses = [ new Error( "offline" ), new Response( sha, { status: 503 } ), new Response( "b".repeat( 40 ) ), new Response( sha + "\n" ) ];
	let waits = 0;
	await waitForDeploy( sha, {
		request: () => {
			const result = responses.shift();
			if ( result instanceof Error ) throw result;
			return result;
		},
		delay: () => waits++,
		attempts: responses.length
	} );
	assert.equal( waits, 3 );
} );

test( "a missing or stale revision stops ingestion", async () => {
	await assert.rejects( waitForDeploy( "" ), /commit SHA/ );
	await assert.rejects( waitForDeploy( sha, {
		request: () => new Response( "stale" ),
		attempts: 1
	} ), /Skipping ingestion/ );
} );

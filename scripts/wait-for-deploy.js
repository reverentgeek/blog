import { pathToFileURL } from "node:url";
import { setTimeout as sleep } from "node:timers/promises";

export async function waitForDeploy( sha, { request = fetch, attempts = 40, delay = sleep } = {} ) {
	if ( !/^[a-f0-9]{40}$/.test( sha ) ) throw new Error( "Expected a Git commit SHA" );
	let last;
	for ( let attempt = 1; attempt <= attempts; attempt++ ) {
		try {
			const response = await request( `https://reverentgeek.com/deploy.txt?revision=${ sha }&attempt=${ attempt }`, {
				signal: AbortSignal.timeout( 5000 ),
				cache: "no-store"
			} );
			if ( response.ok && ( await response.text() ).trim() === sha ) return;
			last = response.ok ? "revision mismatch" : `HTTP ${ response.status }`;
		} catch ( error ) {
			last = error.message;
		}
		if ( attempt < attempts ) await delay( 15000 );
	}
	throw new Error( `Production did not publish ${ sha } in time (${ last }). Skipping ingestion.` );
}

if ( import.meta.url === pathToFileURL( process.argv[1] ).href ) await waitForDeploy( process.env.GITHUB_SHA );

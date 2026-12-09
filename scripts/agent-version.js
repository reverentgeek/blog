// Prints a short hash of the built chat panel (agent.js and agent.css in the folder given),
// for the ?v= on the URLs index.js loads them from. The files keep plain names, and
// Cloudflare tells browsers to keep them for 4 hours without asking (its Browser Cache
// TTL replaces Netlify's revalidate-every-time header), so without a new URL a visitor
// could get a stale panel for hours after a deploy.
//
// Usage: node scripts/agent-version.js dist/agent

import { createHash } from "node:crypto";
import { readFile } from "node:fs/promises";
import { join } from "node:path";

const dir = process.argv[2];
if ( !dir ) throw new Error( "Usage: node scripts/agent-version.js <folder with agent.js and agent.css>" );

const hash = createHash( "sha256" );
for ( const file of [ "agent.js", "agent.css" ] ) hash.update( await readFile( join( dir, file ) ) );
process.stdout.write( hash.digest( "hex" ).slice( 0, 8 ) );

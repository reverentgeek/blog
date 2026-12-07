// Writes the terminal calling card (the `reverentgeek` npm package, what `npx reverentgeek`
// prints) to card.txt in the build's output, for netlify/edge-functions/terminal-card.js to
// answer `curl https://reverentgeek.com` with. A beforeBuild hook in ssqch.config.js runs it.
//
//   node scripts/build-card.js [output folder]   (default: $SSQCH_OUTPUT, then dist)
import { mkdir, writeFile } from "node:fs/promises";
import path from "node:path";

// Chalk picks its colors from the terminal it runs in, and a build has none (Netlify's least
// of all), so it would write no colors. Truecolor is what the card looks like in a modern
// terminal. Set before the import: chalk reads it when it loads.
process.env.FORCE_COLOR = "3";
const { buildCard } = await import( "reverentgeek/bin/build-card.js" );

const output = process.argv[2] ?? process.env.SSQCH_OUTPUT ?? "dist";
await mkdir( output, { recursive: true } );
await writeFile( path.join( output, "card.txt" ), `${ buildCard() }\n` );

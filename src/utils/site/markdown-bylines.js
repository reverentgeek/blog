import { readFile, writeFile } from "node:fs/promises";
import path from "node:path";
import site from "../../site/_data/site.json";

// ssqch/llms takes Markdown before layouts run. Put the post layout's byline
// below the heading in both the individual copy and the combined document.
export async function addMarkdownBylines( { written, dirs } ) {
	const bylines = new Map();
	const copies = written.filter( file => path.basename( file ) === "index.md" );
	await Promise.all( copies.map( async ( file ) => {
		const folder = path.dirname( file );
		const html = await readFile( path.join( folder, "index.html" ), "utf8" );
		const byline = html.match( /<span class="post-byline">([^<]+)<\/span>/ )?.[1];
		if ( !byline ) return;

		const url = path.relative( dirs.output, folder ).split( path.sep ).join( "/" );
		bylines.set( `${ site.url }/${ url }/`, byline );
		const copy = await readFile( file, "utf8" );
		const updated = addByline( copy, byline );
		if ( updated !== copy ) await writeFile( file, updated );
	} ) );

	const fullPath = path.join( dirs.output, "llms-full.txt" );
	const full = await readFile( fullPath, "utf8" );
	const updated = full.replace( /^---\nurl: (\S+)\n---\n\n# [^\n]+\n\n/gm, ( header, url, offset ) => {
		const byline = bylines.get( url );
		return byline && !full.startsWith( byline, offset + header.length ) ? `${ header }${ byline }\n\n` : header;
	} );
	if ( updated !== full ) await writeFile( fullPath, updated );
}

function addByline( copy, byline ) {
	const header = copy.match( /^# [^\n]+\n\n/ )?.[0];
	if ( !header || copy.startsWith( byline, header.length ) ) return copy;
	return `${ header }${ byline }\n\n${ copy.slice( header.length ) }`;
}

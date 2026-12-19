import test from "node:test";
import assert from "node:assert/strict";
import { readdir, readFile } from "node:fs/promises";
import path from "node:path";
import { fileURLToPath } from "node:url";

const __dirname = path.dirname( fileURLToPath( import.meta.url ) );
const distDir = path.join( __dirname, "..", "dist" );

async function readDistFile( relativePath ) {
	return readFile( path.join( distDir, relativePath ), "utf8" );
}

test( "homepage smoke test", async () => {
	const homepage = await readDistFile( "index.html" );

	assert.match( homepage, /<title>Home\s+[–-]\s+ReverentGeek<\/title>/i );
	assert.match( homepage, /<section class="post-list">/i );
	assert.match( homepage, /href="\/feed\.xml"/i );
	assert.match( homepage, /<link rel="canonical" href="https:\/\/reverentgeek\.com\/">/i );
	assert.match( homepage, /data-mobile-menu-button/i );

	// One button per goal, and the books strip, on page 1.
	assert.match( homepage, /href="?\/commissions\/"?[^>]*data-cta="?start-commission/ );
	assert.match( homepage, /href="?\/devrel\/"?[^>]*data-cta="?view-devrel/ );
	assert.match( homepage, /class="?book-strip"?/ );
} );

test( "post page smoke test", async () => {
	const postPage = await readDistFile( "edgejs-template-plugin-for-11ty/index.html" );

	assert.match( postPage, /<h1[^>]*>\s*Edge\.js Template Plugin for 11ty\s*<\/h1>/i );
	assert.match( postPage, /eleventy-plugin-edgejs/i );
	assert.match( postPage, /<meta[^>]+property="og:title"[^>]+Edge\.js Template Plugin for 11ty/i );

	// Extract and validate JSON-LD structured data
	const jsonLdMatch = postPage.match( /<script type="application\/ld\+json">\s*([\s\S]*?)\s*<\/script>/ );
	assert.ok( jsonLdMatch, "JSON-LD script block should be present" );
	const jsonLd = JSON.parse( jsonLdMatch[1] );
	assert.equal( jsonLd["@type"], "Article" );
	assert.equal( jsonLd.headline, "Edge.js Template Plugin for 11ty" );
	assert.ok( jsonLd.description, "description should not be empty" );
	assert.match( jsonLd.datePublished, /^\d{4}-\d{2}-\d{2}$/ );
	assert.equal( jsonLd.author["@type"], "Person" );
	assert.equal( jsonLd.publisher["@type"], "Organization" );
	assert.ok( !jsonLd.dateModified, "dateModified should not be present" );
} );

test( "post Markdown and llms-full.txt include the same byline as the post", async () => {
	const full = await readDistFile( "llms-full.txt" );
	const posts = JSON.parse( await readDistFile( "search.json" ) );
	for ( const { u, y } of posts ) {
		const date = new Date( y ).toLocaleDateString( "en-US", { dateStyle: "long", timeZone: "UTC" } );
		const byline = `By David Neal · ${ date }`;
		const copy = await readDistFile( `${ u }index.md` );
		assert.equal( copy.split( "\n" )[2], byline, u );
		assert.equal( copy.split( byline ).length, 2, u );
		assert.ok( full.includes( `url: https://reverentgeek.com${ u }\n---\n\n${ copy }` ), u );
	}
	assert.doesNotMatch( await readDistFile( "about/index.md" ), /^By David Neal · /m );
} );

test( "the featured image description reaches the post and social cards", async () => {
	const post = await readDistFile( "why-use-a-static-site-generator-lets-build-a-website-with-sitesquatch/index.html" );
	const alt = "SiteSquatch pulls the starter cord on a red generator that spits out web pages.";
	assert.ok( post.includes( `alt="${ alt }"` ) );
	assert.ok( post.includes( `property="og:image:alt" content="${ alt }"` ) );
	assert.ok( post.includes( `name="twitter:image:alt" content="${ alt }"` ) );
	const older = await readDistFile( "edgejs-template-plugin-for-11ty/index.html" );
	assert.ok( older.includes( "alt=\"Edge.js Template Plugin for 11ty\"" ) );
} );

test( "home page and /about/ describe David as one schema.org Person", async () => {
	const jsonLdOf = html => JSON.parse( html.match( /<script type="application\/ld\+json">\s*([\s\S]*?)\s*<\/script>/ )[1] );
	const home = jsonLdOf( await readDistFile( "index.html" ) );
	const about = jsonLdOf( await readDistFile( "about/index.html" ) );
	const post = jsonLdOf( await readDistFile( "edgejs-template-plugin-for-11ty/index.html" ) );

	const website = home["@graph"].find( node => node["@type"] === "WebSite" );
	const person = home["@graph"].find( node => node["@type"] === "Person" );
	assert.equal( website.publisher["@id"], person["@id"] );
	assert.equal( person.name, "David Neal" );
	assert.ok( person.sameAs.length > 0, "sameAs should list David's profiles" );
	assert.match( person.image, /^https:\/\/reverentgeek\.com\/img\// );

	assert.equal( about["@type"], "ProfilePage" );
	// Google rejects a date-only dateModified on a ProfilePage: it wants a time and a timezone.
	assert.match( about.dateModified, /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}(\.\d+)?(Z|[+-]\d{2}:\d{2})$/ );
	assert.equal( about.mainEntity["@id"], person["@id"] );
	assert.equal( post.author["@id"], person["@id"] );
} );

test( "feed smoke test", async () => {
	const feed = await readDistFile( "feed.xml" );

	assert.match( feed, /<feed xmlns="http:\/\/www\.w3\.org\/2005\/Atom">/i );
	assert.match( feed, /<title>ReverentGeek<\/title>/i );
	assert.match( feed, /<link href="https:\/\/reverentgeek\.com\/edgejs-template-plugin-for-11ty\/"\/>/i );
	assert.ok( ( feed.match( /<entry>/g ) || [] ).length <= 30 );
} );

async function listBuiltPages() {
	const files = await readdir( distDir, { recursive: true } );
	return files.filter( file => file.endsWith( "index.html" ) && !file.startsWith( "img" ) );
}

// Code fences are highlighted while the site builds, so posts load no highlighting script.
// (Front matter is checked by the `posts` schema in ssqch.config.js on every build.)
test( "code is highlighted at build time", async () => {
	const postPage = await readDistFile( "edgejs-template-plugin-for-11ty/index.html" );

	assert.match( postPage, /<pre class="highlight"><code class="language-edge">/ );
	assert.match( postPage, /<span class="hl-keyword">@if<\/span>/ );
	assert.doesNotMatch( postPage, /prism/i );
} );

test( "sitemap lists only pages", async () => {
	const sitemap = await readDistFile( "sitemap.xml" );
	const urls = [ ...sitemap.matchAll( /<loc>([^<]+)<\/loc>/g ) ].map( match => match[1] );

	assert.ok( urls.length > 0, "sitemap should list URLs" );

	for ( const url of urls ) {
		assert.match( url, /^https:\/\/reverentgeek\.com\/(.*\/)?$/, `unexpected sitemap URL: ${ url }` );
	}
} );

test( "every page has a unique title", async () => {
	const seen = new Map();

	for ( const file of await listBuiltPages() ) {
		const html = await readDistFile( file );
		const head = html.slice( 0, html.indexOf( "</head>" ) );
		const title = head.match( /<title>\s*([^<]*?)\s*<\/title>/ )?.[1];

		assert.ok( title, `${ file } should have a <title>` );
		assert.ok( !seen.has( title ), `${ file } and ${ seen.get( title ) } share the title "${ title }"` );
		seen.set( title, file );
	}
} );

test( "commission and DevRel pages have their calls to action", async () => {
	const commissions = await readDistFile( "commissions/index.html" );
	assert.match( commissions, /data-cta="?start-commission/ );
	assert.match( commissions, /data-cta="?commission-inquiry/ );

	const avatars = await readDistFile( "avatars/index.html" );
	assert.match( avatars, /id="?order"?/ );
	assert.match( avatars, /collection-component-/, "the Shopify avatar buy button should be on the avatars page" );

	const draw = await readDistFile( "draw/index.html" );
	assert.match( draw, /href="?\/avatars\/#order"?[^>]*data-cta="?order-avatar/ );
	assert.doesNotMatch( draw, /data-mobile-menu-button/, "the landing page has no site navigation" );

	const dadJokes = await readDistFile( "dad-jokes/index.html" );
	assert.match( dadJokes, /data-cta="?buy-dad-jokes/ );
	assert.match( dadJokes, /aria-current="?page"?[^>]*href="?\/dad-jokes\/"?/, "Dad Jokes! is in the nav and marked current" );

	const devrel = await readDistFile( "devrel/index.html" );
	assert.match( devrel, /data-cta="?devrel-talk/ );
	assert.match( devrel, /data-cta="?resume/ );
} );

test( "end-of-post callout depends on the post's tags", async () => {
	const callouts = {
		"wordcamp-us-2024-illustrations": "commissions",
		"5-essential-ingredients-for-an-awesome-tech-talk": "devrel",
		"developer-relations-activity-patterns": "devrel",
		"edgejs-template-plugin-for-11ty": "kofi"
	};
	for ( const [ slug, variant ] of Object.entries( callouts ) ) {
		const html = await readDistFile( `${ slug }/index.html` );
		assert.match( html, new RegExp( `data-cta="?post-callout-${ variant }` ), `${ slug } should get the ${ variant } callout` );
	}
} );

// Post dates are calendar dates. Formatting them in local time showed the day before on
// builds west of UTC, so run this with TZ=America/New_York as well as UTC.
test( "post dates match the front matter in any timezone", async () => {
	const post = await readDistFile( "leveling-guitar-patches-with-tauri/index.html" );
	assert.match( post, /June 17, 2026/ );
	assert.doesNotMatch( post, /June 16, 2026/ );
} );

test( "every standard page has a skip link, main target and labeled menu button", async () => {
	for ( const file of await readdir( distDir, { recursive: true } ) ) {
		if ( !file.endsWith( ".html" ) || [ "draw/index.html", "links/index.html" ].includes( file.split( path.sep ).join( "/" ) ) ) continue;
		const html = await readDistFile( file );
		assert.match( html, /<a class="?skip-link"? href="?#main"?/, file );
		assert.match( html, /<main id="?main"?/, file );
		assert.match( html, /<button[^>]+aria-label="?Menu"?/, file );
	}
} );

test( "search index lists every post", async () => {
	const index = JSON.parse( await readDistFile( "search.json" ) );
	const files = await readdir( path.join( __dirname, "../src/site/posts" ) );
	const expected = files.filter( file => file.endsWith( ".md" ) ).map( file => `/${ path.basename( file, ".md" ) }/` );
	assert.deepEqual( index.map( entry => entry.u ).sort(), expected.sort() );
	const teleprompter = index.find( entry => /teleprompter/i.test( entry.t ) );
	assert.ok( teleprompter, "a teleprompter post should be in the index" );
	assert.ok( teleprompter.t && teleprompter.u && Array.isArray( teleprompter.k ) );

	const topics = await readDistFile( "topics/index.html" );
	assert.match( topics, /data-post-search/ );
} );

test( "posts link to related posts, and the 404 page links to topics and the archive", async () => {
	const post = await readDistFile( "leveling-guitar-patches-with-tauri/index.html" );
	assert.match( post, /class="?post-related"?/ );

	const notFound = await readDistFile( "404.html" );
	assert.match( notFound, /href="?\/topics\/"?/ );
	assert.match( notFound, /href="?\/archive\/"?/ );
} );

// Feed images and the JSON-LD publisher logo pointing at published files is the link checker's
// job (linksPlugin reads feeds, <meta> URLs and JSON-LD), so a broken one fails the build.

test( "terminal card smoke test", async () => {
	const card = await readDistFile( "card.txt" );

	// The card that `curl https://reverentgeek.com` gets: colored (chalk forced on), framed, and named.
	assert.ok( card.includes( "\x1b[38;2;" ), "card should have truecolor escape codes" );
	assert.match( card, /╭─/ );
	assert.match( card, /DAVID NEAL/ );
} );

// Patrol's copy-long check (50,000) is off in test:smoke; this is the site's own limit.
// Patrol still fails a copy over 100,000 (copy-cut-off), where Claude Code's fetch stops reading.
const COPY_LIMIT = 60000;

test( `every Markdown copy is at most ${ COPY_LIMIT.toLocaleString( "en-US" ) } characters`, async () => {
	const files = ( await readdir( distDir, { recursive: true } ) ).filter( file => file.endsWith( "index.md" ) );
	assert.ok( files.length > 0, "the build should have Markdown copies" );
	const long = [];
	for ( const file of files ) {
		const length = ( await readDistFile( file ) ).length;
		if ( length > COPY_LIMIT ) long.push( `${ file } (${ length.toLocaleString( "en-US" ) })` );
	}
	assert.deepEqual( long, [], `Markdown copies over ${ COPY_LIMIT.toLocaleString( "en-US" ) } characters` );
} );

test( "every reading path links its published posts in order and has a way back", async () => {
	const paths = JSON.parse( await readFile( path.join( __dirname, "../src/site/_data/readingPaths.json" ), "utf8" ) );
	const topics = await readDistFile( "topics/index.html" );
	const seen = new Set();
	assert.ok( paths.length );
	for ( const { slug, steps } of paths ) {
		assert.ok( steps.length >= 2 );
		assert.ok( topics.includes( `href="#${ slug }"` ) );
		for ( const [ index, step ] of steps.entries() ) {
			assert.ok( !seen.has( step.url ), `Ambiguous next step for ${ step.url }` );
			seen.add( step.url );
			const post = await readDistFile( step.url.slice( 1 ) + "index.html" );
			const progress = post.match( /<nav class="reading-progress"[^>]*>(.*?)<\/nav>/s )?.[1];
			assert.ok( progress?.includes( `href="/topics/#${ slug }"` ), step.url );
			assert.ok( progress.includes( `Part ${ index + 1 } of ${ steps.length }` ) );
			const next = steps[index + 1]?.url || "/topics/#reading-paths";
			assert.ok( progress.includes( `href="${ next }"` ), step.url );
		}
	}
} );

import { readFile } from "node:fs/promises";
import puppeteer from "puppeteer-core"; // eslint-disable-line n/no-unpublished-import

export async function launchBrowser( t ) {
	const browser = await puppeteer.launch( process.env.CHROME_PATH ? { executablePath: process.env.CHROME_PATH } : { channel: "chrome" } );
	t.after( () => browser.close() );
	return browser;
}

const types = {
	html: "text/html",
	js: "text/javascript",
	css: "text/css",
	json: "application/json",
	woff2: "font/woff2",
	webp: "image/webp",
	avif: "image/avif",
	jpg: "image/jpeg",
	jpeg: "image/jpeg",
	svg: "image/svg+xml",
	png: "image/png"
};

// Serve built files only. Tests can intercept individual requests to simulate failures.
export async function openPage( page, path, intercept ) {
	await page.setRequestInterception( true );
	page.on( "request", async ( request ) => {
		const { origin, pathname } = new URL( request.url() );
		const file = pathname.endsWith( "/" ) ? pathname + "index.html" : pathname;
		const contentType = types[file.split( "." ).pop()];
		// Explicit mocks (including Turnstile) can respond locally before the network block.
		if ( intercept?.( request, pathname, contentType, origin ) ) return;
		if ( origin !== "https://blog.test" ) return request.abort();
		if ( !contentType || !/^\/[\w./-]+$/.test( file ) || file.includes( ".." ) ) return request.abort();
		const body = await readFile( "dist" + file ).catch( () => null );
		if ( !body ) return request.abort();
		return request.respond( { contentType, body } );
	} );
	await page.goto( "https://blog.test" + path );
}

// Answers `curl https://reverentgeek.com` (or wget, HTTPie, xh) with the terminal calling card,
// the same one `npx reverentgeek` prints, instead of the home page's HTML. The card is
// card.txt, which scripts/build-card.js writes when the site builds. Browsers get the page.

const terminalClient = /^(curl|wget|httpie|xh)\//i;

export default async ( request ) => {
	if ( !terminalClient.test( request.headers.get( "user-agent" ) ?? "" ) ) return;
	const card = await fetch( new URL( "/card.txt", request.url ) );
	if ( !card.ok ) return;
	// Vary and no-store: a cache must never give the card to a browser, or the page to curl.
	return new Response( card.body, { headers: { "Content-Type": "text/plain; charset=utf-8", "Cache-Control": "no-store", Vary: "User-Agent" } } );
};

export const config = { path: "/" };

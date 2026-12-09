// The "Ask about this site" chat panel. index.js loads this file (and agent.css) on the
// first click of the sticker button, then calls window.siteAgent.open(). It talks to
// /api/ask (netlify/functions/ask.js), which streams newline-delimited JSON events:
// { type: "sources" }, { type: "text" } (many), then { type: "done" } or { type: "error" }.
//
// Model output is never inserted as HTML: renderMarkdown() builds DOM nodes for a small
// Markdown subset (paragraphs, lists, code, bold, links), and links must be http(s).
//
// David's drawings sit beside the answers, like a comic strip: waving for answers, thinking
// while one is on its way, a shrug for questions it won't answer and for errors. They're
// bundled as text (esbuild's --loader:.svg=text), so they inherit the ink color and their
// dots can pulse.

import "./agent.css";
import okArt from "./agent-art/ok.svg";
import shrugArt from "./agent-art/shrug.svg";
import thinkingArt from "./agent-art/thinking.svg";
import thinkingDotsArt from "./agent-art/thinking-dots.svg";
import thinkingTextArt from "./agent-art/thinking-text.svg";

( function () {
	const ENDPOINT = "/api/ask";
	const MAX_LENGTH = 500;
	const STORE_KEY = "site-agent";
	const SUGGESTIONS = [
		"What is inkleaf?",
		"How much does a custom avatar cost?",
		"What does David speak about?",
		"Which of David's projects use TypeScript?"
	];

	const launcher = document.querySelector( "[data-agent-launcher]" );
	if ( !launcher ) return;
	const siteKey = launcher.dataset.turnstileSitekey || "";
	const stickerSrc = launcher.querySelector( "img" )?.currentSrc || launcher.querySelector( "img" )?.src || "";

	// --- Saved state: the session id and transcript survive moving between pages -------------

	function load() {
		try {
			const saved = JSON.parse( sessionStorage.getItem( STORE_KEY ) );
			if ( saved?.sessionId && Array.isArray( saved.messages ) ) return saved;
		} catch {
			// no storage, or something unreadable: start fresh
		}
		return { sessionId: crypto.randomUUID(), messages: [] };
	}

	const state = load();

	function save() {
		try {
			sessionStorage.setItem( STORE_KEY, JSON.stringify( state ) );
		} catch {
			// private mode or full: the chat still works, it just won't survive a page change
		}
	}

	// --- Small DOM helpers ---------------------------------------------------------------------

	function el( tag, attrs = {}, ...children ) {
		const node = document.createElement( tag );
		for ( const [ key, value ] of Object.entries( attrs ) ) {
			if ( key === "class" ) node.className = value;
			else if ( key === "text" ) node.textContent = value;
			else node.setAttribute( key, value );
		}
		for ( const child of children ) if ( child ) node.append( child );
		return node;
	}

	function safeUrl( href ) {
		try {
			const url = new URL( href, location.href );
			return url.protocol === "https:" || url.protocol === "http:" ? url : null;
		} catch {
			return null;
		}
	}

	function link( text, href ) {
		const url = safeUrl( href );
		if ( !url ) return document.createTextNode( text );
		const a = el( "a", { href: url.href, text } );
		if ( url.origin !== location.origin ) {
			a.target = "_blank";
			a.rel = "noopener";
		}
		return a;
	}

	// --- A small, safe Markdown renderer --------------------------------------------------------

	const INLINE = /(`[^`\n]+`)|(\*\*[^*\n]+\*\*)|\[([^\]\n]+)\]\(([^)\s]+)\)/g;

	function inline( text ) {
		const fragment = document.createDocumentFragment();
		let last = 0;
		for ( const match of text.matchAll( INLINE ) ) {
			fragment.append( text.slice( last, match.index ) );
			if ( match[1] ) fragment.append( el( "code", { text: match[1].slice( 1, -1 ) } ) );
			else if ( match[2] ) fragment.append( el( "strong", { text: match[2].slice( 2, -2 ) } ) );
			else fragment.append( link( match[3], match[4] ) );
			last = match.index + match[0].length;
		}
		fragment.append( text.slice( last ) );
		return fragment;
	}

	function renderMarkdown( markdown ) {
		const fragment = document.createDocumentFragment();
		const lines = markdown.split( "\n" );
		let paragraph = [];
		let list = null;

		const flushParagraph = () => {
			if ( paragraph.length ) fragment.append( el( "p", {}, inline( paragraph.join( " " ) ) ) );
			paragraph = [];
		};
		const flushList = () => {
			if ( list ) fragment.append( list );
			list = null;
		};

		for ( let i = 0; i < lines.length; i++ ) {
			const line = lines[i];
			const trimmed = line.trim();
			if ( trimmed.startsWith( "```" ) ) {
				flushParagraph();
				flushList();
				const code = [];
				while ( ++i < lines.length && !lines[i].trim().startsWith( "```" ) ) code.push( lines[i].replace( /^ {0,4}/, "" ) );
				fragment.append( el( "pre", {}, el( "code", { text: code.join( "\n" ) } ) ) );
				continue;
			}
			const bullet = trimmed.match( /^[-*]\s+(.*)$/ );
			const numbered = trimmed.match( /^(\d+)\.\s+(.*)$/ );
			if ( bullet || numbered ) {
				flushParagraph();
				const tag = bullet ? "UL" : "OL";
				if ( !list || list.tagName !== tag ) {
					flushList();
					list = el( tag.toLowerCase() );
					if ( numbered && numbered[1] !== "1" ) list.start = Number( numbered[1] );
				}
				list.append( el( "li", {}, inline( bullet ? bullet[1] : numbered[2] ) ) );
				continue;
			}
			if ( !trimmed ) {
				flushParagraph();
				flushList();
				continue;
			}
			flushList();
			paragraph.push( trimmed.replace( /^#{1,6}\s+/, "" ) );
		}
		flushParagraph();
		flushList();
		return fragment;
	}

	// --- Turnstile (only when the site has a key) -----------------------------------------------

	let turnstileReady = null;
	let widgetId = null;
	let token = "";
	let tokenWaiters = [];
	const VERIFY_ERROR = "The check that you're a person didn't finish. Reload the page and try again.";

	function settleWaiters( settle ) {
		tokenWaiters.forEach( settle );
		tokenWaiters = [];
	}

	function loadTurnstile( container ) {
		if ( !siteKey ) return Promise.resolve();
		if ( turnstileReady ) return turnstileReady;
		turnstileReady = new Promise( ( resolve, reject ) => {
			const script = el( "script", { src: "https://challenges.cloudflare.com/turnstile/v0/api.js?render=explicit", async: "" } );
			script.onload = () => {
				widgetId = window.turnstile.render( container, {
					sitekey: siteKey,
					appearance: "interaction-only",
					size: "flexible",
					callback( value ) {
						token = value;
						settleWaiters( waiter => waiter.resolve( value ) );
					},
					"expired-callback"() {
						token = "";
					},
					// Turnstile retries on its own; a question waiting on it gets an answer now.
					// Returning true marks the error handled, so it isn't thrown on the page.
					"error-callback"() {
						settleWaiters( waiter => waiter.reject( new Error( VERIFY_ERROR ) ) );
						return true;
					}
				} );
				resolve();
			};
			script.onerror = () => reject( new Error( VERIFY_ERROR ) );
			document.head.append( script );
		} );
		return turnstileReady;
	}

	/** A fresh Turnstile token (each is good for one question), or "" without a site key. */
	async function nextToken() {
		if ( !siteKey ) return "";
		await turnstileReady;
		if ( token ) {
			const value = token;
			token = "";
			window.turnstile.reset( widgetId ); // start on the next one
			return value;
		}
		// Usually a second or two, and invisible. Give up after 20 seconds rather than wait forever.
		const value = await new Promise( ( resolve, reject ) => {
			const waiter = { resolve, reject };
			tokenWaiters.push( waiter );
			setTimeout( () => {
				tokenWaiters = tokenWaiters.filter( w => w !== waiter );
				reject( new Error( VERIFY_ERROR ) );
			}, 20000 );
		} );
		token = "";
		window.turnstile.reset( widgetId );
		return value;
	}

	// --- The panel ------------------------------------------------------------------------------

	const close = el( "button", { type: "button", class: "agent-close", "aria-label": "Close" }, "×" );
	const log = el( "div", { class: "agent-log", role: "log", "aria-live": "polite", "aria-label": "Conversation" } );
	const input = el( "textarea", {
		id: "agent-input",
		class: "agent-input",
		rows: "1",
		maxlength: String( MAX_LENGTH ),
		placeholder: "Ask a question",
		autocomplete: "off"
	} );
	const send = el( "button", { type: "submit", class: "agent-send" }, "Ask" );
	const label = el( "label", { for: "agent-input", class: "agent-visually-hidden", text: "Your question" } );
	const form = el( "form", { class: "agent-form" }, label, input, send );
	const turnstileBox = el( "div", { class: "agent-turnstile" } );
	const sticker = stickerSrc && el( "img", { class: "agent-head-sticker", src: stickerSrc, alt: "", width: "72", height: "72" } );
	const title = el( "h2", { id: "agent-title", class: "agent-title", text: "Ask about this site" } );
	const subtitle = el( "p", { class: "agent-subtitle", text: "From David's posts, talks and projects" } );
	const heading = el( "div", {}, title, subtitle );
	const NOTE = "An AI writes these answers from this site's pages, so check the links. Questions are kept for 90 days to improve answers.";
	const note = el( "p", { class: "agent-note", text: NOTE } );
	const head = el( "header", { class: "agent-head" }, sticker, heading, close );
	const panel = el( "section", {
		id: "agent-panel",
		class: "agent-panel",
		role: "dialog",
		"aria-modal": "false",
		"aria-labelledby": "agent-title",
		hidden: ""
	} );
	panel.append( head, log, form, turnstileBox, note );
	document.body.append( panel );

	/** One of the drawings. innerHTML is safe here: the markup is our own, from the bundle. */
	function art( svg, className ) {
		const node = el( "span", { class: className, "aria-hidden": "true" } );
		node.innerHTML = svg;
		return node;
	}

	/** A bot message with the drawing beside it, under the bubble's tail. */
	function turn( pose, bubble ) {
		return el( "div", { class: "agent-turn" }, art( pose, "agent-figure" ), bubble );
	}

	function intro() {
		const list = el( "ul", { class: "agent-suggestions" } );
		for ( const question of SUGGESTIONS ) {
			const button = el( "button", { type: "button", class: "agent-suggestion", text: question } );
			button.addEventListener( "click", () => ask( question ) );
			list.append( el( "li", {}, button ) );
		}
		const hello = el( "p", { text: "Hi! I can answer questions about David's blog posts, talks, illustration work and GitHub projects." } );
		const greeting = el( "div", { class: "agent-msg agent-msg-bot" }, hello, el( "p", { text: "Try one of these, or ask your own:" } ) );
		return el( "div", { class: "agent-intro" }, turn( okArt, greeting ), list );
	}

	function sourcesList( sources ) {
		if ( !sources?.length ) return null;
		const list = el( "ul" );
		for ( const source of sources ) list.append( el( "li", {}, link( source.title || source.url, source.url ) ) );
		return el( "div", { class: "agent-sources" }, document.createTextNode( "Sources" ), list );
	}

	function messageNode( message ) {
		if ( message.role === "user" ) return el( "div", { class: "agent-msg agent-msg-user", text: message.text } );
		const node = el( "div", { class: `agent-msg agent-msg-bot${ message.error ? " agent-msg-error" : "" }` } );
		node.append( renderMarkdown( message.text ) );
		const sources = sourcesList( message.sources );
		if ( sources ) node.append( sources );
		return turn( message.gated || message.error ? shrugArt : okArt, node );
	}

	function renderLog() {
		log.replaceChildren( ...( state.messages.length ? state.messages.map( messageNode ) : [ intro() ] ) );
		log.scrollTop = log.scrollHeight;
	}

	function thinking() {
		return el( "div", { class: "agent-msg agent-msg-bot is-thinking", "aria-label": "Thinking" }, art( thinkingTextArt, "agent-thinking-text" ) );
	}

	const ERRORS = {
		404: "The assistant isn't available on this copy of the site.",
		429: "That's the limit for today. Try again tomorrow."
	};

	let busy = false;

	async function ask( question ) {
		question = question.trim().slice( 0, MAX_LENGTH );
		if ( !question || busy ) return;
		busy = true;
		send.disabled = true;
		input.value = "";
		resize();

		if ( !state.messages.length ) log.replaceChildren();
		state.messages.push( { role: "user", text: question } );
		const asked = messageNode( state.messages.at( -1 ) );
		const bubble = thinking();
		const reply = turn( thinkingArt, bubble );
		log.append( asked, reply );
		// Follow the answer as it grows, but never past the question: a long answer is read
		// from its start.
		const follow = () => {
			log.scrollTop = Math.min( log.scrollHeight - log.clientHeight, asked.offsetTop - 12 );
		};
		follow();
		log.setAttribute( "aria-busy", "true" );

		const answer = { role: "bot", text: "", sources: [] };
		let pending = false;
		const paint = () => {
			pending = false;
			if ( bubble.classList.contains( "is-thinking" ) ) {
				// The first words: from thinking to talking
				bubble.className = "agent-msg agent-msg-bot";
				bubble.removeAttribute( "aria-label" );
				reply.firstChild.replaceWith( art( okArt, "agent-figure" ) );
			}
			// The dots say more is coming, until the answer is done
			bubble.replaceChildren( renderMarkdown( answer.text ), art( thinkingDotsArt, "agent-writing" ) );
			follow();
		};

		try {
			const response = await fetch( ENDPOINT, {
				method: "POST",
				headers: { "Content-Type": "application/json" },
				body: JSON.stringify( { question, sessionId: state.sessionId, token: await nextToken() } )
			} );
			if ( !response.ok ) {
				const body = await response.json().catch( () => ( {} ) );
				throw new Error( ERRORS[response.status] || body.error || "The assistant didn't answer. Try again in a moment." );
			}

			const reader = response.body.getReader();
			const decoder = new TextDecoder();
			let buffer = "";
			for ( ;; ) {
				const { value, done } = await reader.read();
				if ( done ) break;
				buffer += decoder.decode( value, { stream: true } );
				let newline;
				while ( ( newline = buffer.indexOf( "\n" ) ) >= 0 ) {
					const event = JSON.parse( buffer.slice( 0, newline ) );
					buffer = buffer.slice( newline + 1 );
					if ( event.type === "sources" ) answer.sources = event.sources;
					else if ( event.type === "text" ) {
						answer.text += event.text;
						if ( !pending ) {
							pending = true;
							requestAnimationFrame( paint );
						}
					} else if ( event.type === "error" ) throw new Error( event.message );
					else if ( event.type === "done" && event.gated ) {
						answer.sources = [];
						answer.gated = true;
					}
				}
			}
		} catch ( err ) {
			answer.text = err.message || "The assistant didn't answer. Try again in a moment.";
			answer.error = true;
			answer.sources = [];
		}

		state.messages.push( answer );
		save();
		reply.replaceWith( messageNode( answer ) );
		follow();
		log.setAttribute( "aria-busy", "false" );
		busy = false;
		send.disabled = false;
		input.focus();
	}

	function resize() {
		input.style.height = "auto";
		input.style.height = `${ Math.min( input.scrollHeight, 128 ) }px`;
	}

	form.addEventListener( "submit", ( e ) => {
		e.preventDefault();
		ask( input.value );
	} );
	input.addEventListener( "input", resize );
	input.addEventListener( "keydown", ( e ) => {
		// Enter asks; Shift+Enter adds a line
		if ( e.key === "Enter" && !e.shiftKey && !e.isComposing ) {
			e.preventDefault();
			form.requestSubmit();
		}
	} );

	// --- Opening and closing --------------------------------------------------------------------

	function open() {
		if ( !panel.hidden ) return;
		renderLog();
		panel.hidden = false;
		panel.classList.add( "is-opening" );
		panel.addEventListener( "animationend", () => panel.classList.remove( "is-opening" ), { once: true } );
		launcher.setAttribute( "aria-expanded", "true" );
		launcher.classList.add( "is-open" );
		loadTurnstile( turnstileBox ).catch( () => {} );
		input.focus();
	}

	function hide() {
		if ( panel.hidden ) return;
		panel.hidden = true;
		launcher.setAttribute( "aria-expanded", "false" );
		launcher.classList.remove( "is-open" );
		launcher.focus();
	}

	close.addEventListener( "click", hide );
	document.addEventListener( "keydown", ( e ) => {
		if ( e.key === "Escape" && !panel.hidden ) hide();
	} );

	window.siteAgent = { open, close: hide, toggle: () => ( panel.hidden ? open() : hide() ) };
} )();

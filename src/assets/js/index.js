import { preparePosts, searchPosts } from "./post-search.js";

// Analytics: a click on any element with `data-cta` sends a GA4 `cta_click` event. The
// value names the action (e.g. "order-avatar"), and `page_path` says where it was clicked.
// gtag sends events with sendBeacon, so they survive navigating away. Clicks inside the
// Shopify buy button can't be seen (it's a cross-origin iframe); Shopify reports orders.
( function () {
	document.addEventListener( "click", ( e ) => {
		const el = e.target.closest( "[data-cta]" );
		if ( !el || typeof window.gtag !== "function" ) return;
		window.gtag( "event", "cta_click", {
			cta: el.dataset.cta,
			link_url: el.href || "",
			page_path: window.location.pathname
		} );
	} );
} )();

// Mobile navigation toggle
( function () {
	document.addEventListener( "DOMContentLoaded", () => {
		const button = document.querySelector( "[data-mobile-menu-button]" );
		const menu = document.querySelector( "[data-mobile-menu]" );

		if ( !button || !menu ) return;

		function closeMenu() {
			button.setAttribute( "aria-expanded", "false" );
			menu.classList.add( "hidden" );
		}

		button.addEventListener( "click", () => {
			const isExpanded = button.getAttribute( "aria-expanded" ) === "true";
			button.setAttribute( "aria-expanded", isExpanded ? "false" : "true" );
			menu.classList.toggle( "hidden", isExpanded );
		} );

		menu.querySelectorAll( "a" ).forEach( ( link ) => {
			link.addEventListener( "click", closeMenu );
		} );

		// Escape closes the open menu and puts focus back on the button.
		document.addEventListener( "keydown", ( e ) => {
			if ( e.key !== "Escape" || button.getAttribute( "aria-expanded" ) !== "true" ) return;
			closeMenu();
			button.focus();
		} );
	} );
} )();

// Lightbox functionality for image galleries
( function () {
	let lightbox = null;
	let lightboxImg = null;
	let lightboxCounter = null;
	let currentImages = [];
	let currentIndex = 0;
	let lastTrigger = null;
	let inertSiblings = [];

	function createLightbox() {
		if ( lightbox ) return;

		lightbox = document.createElement( "div" );
		lightbox.className = "lightbox";
		lightbox.setAttribute( "role", "dialog" );
		lightbox.setAttribute( "aria-modal", "true" );
		lightbox.setAttribute( "aria-label", "Image viewer" );
		// Hidden with opacity, so keep the buttons out of the tab order until opened
		lightbox.inert = true;
		lightbox.innerHTML = `
      <button class="lightbox-close" aria-label="Close">&times;</button>
      <button class="lightbox-nav lightbox-prev" aria-label="Previous">&#8249;</button>
      <div class="lightbox-content">
        <img src="" alt="">
      </div>
      <button class="lightbox-nav lightbox-next" aria-label="Next">&#8250;</button>
      <div class="lightbox-counter" aria-live="polite"></div>
    `;
		document.body.appendChild( lightbox );

		lightboxImg = lightbox.querySelector( ".lightbox-content img" );
		lightboxCounter = lightbox.querySelector( ".lightbox-counter" );

		// Event listeners
		lightbox.querySelector( ".lightbox-close" ).addEventListener( "click", closeLightbox );
		lightbox.querySelector( ".lightbox-prev" ).addEventListener( "click", showPrev );
		lightbox.querySelector( ".lightbox-next" ).addEventListener( "click", showNext );

		lightbox.addEventListener( "click", ( e ) => {
			if ( e.target === lightbox ) closeLightbox();
		} );

		document.addEventListener( "keydown", handleKeydown );
	}

	function handleKeydown( e ) {
		if ( !lightbox || !lightbox.classList.contains( "active" ) ) return;

		if ( e.key === "Escape" ) closeLightbox();
		if ( e.key === "ArrowLeft" ) showPrev();
		if ( e.key === "ArrowRight" ) showNext();
	}

	function openLightbox( images, index, trigger ) {
		createLightbox();
		currentImages = images;
		currentIndex = index;
		lastTrigger = trigger;
		showImage();

		// Make the rest of the page inert so focus stays inside the lightbox
		inertSiblings = Array.from( document.body.children ).filter( el => el !== lightbox && !el.inert );
		inertSiblings.forEach( ( el ) => {
			el.inert = true;
		} );

		lightbox.inert = false;
		lightbox.classList.add( "active" );
		document.body.style.overflow = "hidden";
		lightbox.querySelector( ".lightbox-close" ).focus();
	}

	function closeLightbox() {
		if ( !lightbox || !lightbox.classList.contains( "active" ) ) return;
		lightbox.classList.remove( "active" );
		lightbox.inert = true;
		document.body.style.overflow = "";

		inertSiblings.forEach( ( el ) => {
			el.inert = false;
		} );
		inertSiblings = [];

		if ( lastTrigger ) lastTrigger.focus();
	}

	function showImage() {
		if ( !lightboxImg || currentImages.length === 0 ) return;
		const { src, alt } = currentImages[currentIndex];
		lightboxImg.src = src;
		lightboxImg.alt = alt;
		lightboxCounter.textContent = `${ currentIndex + 1 } / ${ currentImages.length }`;
	}

	function showPrev() {
		currentIndex = ( currentIndex - 1 + currentImages.length ) % currentImages.length;
		showImage();
	}

	function showNext() {
		currentIndex = ( currentIndex + 1 ) % currentImages.length;
		showImage();
	}

	// Initialize on DOM ready
	document.addEventListener( "DOMContentLoaded", () => {
		const galleries = document.querySelectorAll( ".gallery-grid, .gallery-single" );

		galleries.forEach( ( gallery ) => {
			// Links inside a caption (a client's website, say) aren't gallery images.
			const links = Array.from( gallery.querySelectorAll( "a" ) ).filter( link => !link.closest( "figcaption" ) );
			// Get the actual image src from <img> tags (which have optimized paths)
			// or fall back to href if no img found
			const images = Array.from( links ).map( ( link ) => {
				const img = link.querySelector( "img" );
				if ( img ) {
					// For responsive images, get the largest source from srcset or use src
					if ( img.srcset ) {
						const srcsetParts = img.srcset.split( "," ).map( s => s.trim() );
						const lastSrc = srcsetParts[srcsetParts.length - 1];
						return { src: lastSrc.split( " " )[0], alt: img.alt }; // URL without size descriptor
					}
					return { src: img.src, alt: img.alt };
				}
				return { src: link.href, alt: "" };
			} );

			links.forEach( ( link, index ) => {
				link.addEventListener( "click", ( e ) => {
					e.preventDefault();
					openLightbox( images, index, link );
				} );
			} );
		} );
	} );
} )();

// Post search on /topics/: loads /search.json the first time someone types, then shows
// posts whose title, description, or topics contain every word typed.
( function () {
	document.addEventListener( "DOMContentLoaded", () => {
		const box = document.querySelector( "[data-post-search]" );
		if ( !box ) return;

		const input = box.querySelector( "input" );
		const status = box.querySelector( "[role=status]" );
		const results = box.querySelector( "[data-post-search-results]" );
		const more = box.querySelector( "[data-search-more]" );
		const projectGroup = box.querySelector( "[data-project-matches]" );
		const projects = preparePosts( Array.from( projectGroup.querySelectorAll( "li" ), el => ( {
			t: el.textContent,
			d: el.dataset.keywords,
			k: [],
			el
		} ) ) );
		const PAGE_SIZE = 20;
		let index = null;
		let loading = false;
		let matches = [];
		let projectStatus = "";

		function showProjects() {
			const found = searchPosts( projects, input.value );
			for ( const { entry } of projects ) entry.el.hidden = !found.includes( entry );
			projectGroup.hidden = !found.length;
			projectStatus = found.length ? `${ found.length } ${ found.length === 1 ? "project" : "projects" } found. ` : "";
		}

		function formatDate( isoDate ) {
			return new Date( `${ isoDate }T00:00:00Z` ).toLocaleDateString( "en-US", {
				year: "numeric",
				month: "long",
				day: "numeric",
				timeZone: "UTC"
			} );
		}

		function appendPage() {
			const start = results.childElementCount;
			for ( const entry of matches.slice( start, start + PAGE_SIZE ) ) {
				const item = document.createElement( "li" );
				const link = document.createElement( "a" );
				link.href = entry.u;
				link.textContent = entry.t;
				const date = document.createElement( "span" );
				date.className = "post-search-date";
				date.textContent = formatDate( entry.y );
				const description = document.createElement( "p" );
				description.textContent = entry.d;
				item.append( link, date, description );
				results.append( item );
			}
			const shown = results.childElementCount;
			more.hidden = shown >= matches.length;
			const postStatus = matches.length
				? `${ matches.length } ${ matches.length === 1 ? "post" : "posts" } found${ more.hidden ? "" : `, showing ${ shown }` }.`
				: projectStatus ? "No matching posts." : "No posts found. Try a different word, or browse the topics below.";
			status.textContent = projectStatus + postStatus;
			// Keep keyboard users at the first new link, even when the button disappears.
			if ( start ) results.children[start].querySelector( "a" ).focus();
		}

		more.addEventListener( "click", appendPage );

		input.addEventListener( "input", async () => {
			results.replaceChildren();
			showProjects();
			more.hidden = true;
			if ( !input.value.trim() ) {
				status.textContent = "";
				return;
			}
			if ( !index ) {
				status.textContent = "Loading…";
				// One fetch handles every keystroke while the index is in flight.
				if ( loading ) return;
				loading = true;
				try {
					const response = await fetch( "/search.json" );
					if ( !response.ok ) throw new Error( "Search index unavailable" );
					index = preparePosts( await response.json() );
				} catch {
					if ( input.value.trim() ) status.textContent = projectStatus + "Search isn't available right now. Try the topics or the archive.";
					return;
				} finally {
					loading = false;
				}
			}
			if ( !input.value.trim() ) return;
			matches = searchPosts( index, input.value );
			appendPage();
		} );

		box.hidden = false;
	} );
} )();

// Code blocks that scroll sideways need keyboard focus, or keyboard users can't scroll them.
// Only the ones that actually overflow get a tab stop, so short snippets don't add noise.
( function () {
	document.addEventListener( "DOMContentLoaded", () => {
		document.querySelectorAll( ".content-body pre, .legacy-comment-body pre" ).forEach( ( pre ) => {
			if ( pre.scrollWidth <= pre.clientWidth ) return;
			pre.tabIndex = 0;
			pre.setAttribute( "role", "region" );
			pre.setAttribute( "aria-label", "Code example" );
		} );
	} );
} )();

// The "Ask about this site" button. The panel's script and styles (src/assets/js/agent.js,
// which sets up mongodb-site-agent's widget, built to /agent/) load on the first click, so
// pages that never use it don't pay for it.
( function () {
	// A hash of the built panel (ssqch.config.js), so a new version gets a new URL. Not
	// defined while serving, where nothing is cached.
	/* global AGENT_VERSION */
	const version = typeof AGENT_VERSION === "string" ? `?v=${ AGENT_VERSION }` : "";

	function loadAsset( element ) {
		return new Promise( ( resolve, reject ) => {
			const timer = setTimeout( () => reject( new Error( "Agent asset timed out" ) ), 15000 );
			element.onload = () => {
				clearTimeout( timer );
				resolve();
			};
			element.onerror = () => {
				clearTimeout( timer );
				reject( new Error( "Agent asset failed" ) );
			};
			document.head.append( element );
		} );
	}

	let attempts = 0;

	async function loadAgent() {
		// A browser can hold a retry behind an earlier stalled request for the same URL.
		const suffix = attempts ? `${ version }${ version ? "&" : "?" }retry=${ attempts }` : version;
		attempts++;
		const css = document.createElement( "link" );
		css.rel = "stylesheet";
		css.href = `/agent/agent.css${ suffix }`;
		const script = document.createElement( "script" );
		script.src = `/agent/agent.js${ suffix }`;
		try {
			// The widget creates a panel on initialization. Only run it once styles are ready.
			await loadAsset( css );
			await loadAsset( script );
			if ( !window.siteAgent ) throw new Error( "Agent did not initialize" );
		} catch ( error ) {
			css.remove();
			script.remove();
			throw error;
		}
	}

	// Once someone has opened the panel, they know it's there: no more nudges, ever
	const OPENED_KEY = "site-agent-opened";
	const NUDGED_KEY = "site-agent-nudged";

	document.addEventListener( "click", async ( e ) => {
		const launcher = e.target.closest( "[data-agent-launcher]" );
		if ( !launcher || launcher.hasAttribute( "aria-busy" ) ) return;
		launcher.classList.remove( "is-nudging", "load-failed" );
		const label = launcher.querySelector( ".agent-launcher-label" );
		const status = document.getElementById( "agent-status" );
		status.textContent = "";
		label.textContent = "Ask about this site";
		launcher.setAttribute( "aria-busy", "true" );
		try {
			if ( window.siteAgent ) {
				window.siteAgent.toggle();
			} else {
				await loadAgent();
				window.siteAgent.open();
			}
		} catch {
			launcher.classList.add( "load-failed" );
			label.textContent = "DoodleBot offline. Tap to retry.";
			status.textContent = "DoodleBot couldn't open. Press the button again to retry.";
			window.gtag?.( "event", "agent_load_failed" );
			return;
		} finally {
			launcher.removeAttribute( "aria-busy" );
		}
		try {
			localStorage.setItem( OPENED_KEY, "1" );
		} catch {
			// Storage blocked: the nudge just can't remember
		}
	} );

	// The nudge: once a visit (per tab session), after 10 seconds of the page being visible,
	// the sticker wiggles and a speech bubble says what it's for, then fades after 6 seconds
	// (longer while the pointer is on it). Reduced motion skips the wiggle in CSS.
	const NUDGE_AFTER_MS = 10000;
	const NUDGE_FOR_MS = 6000;

	function nudge( launcher ) {
		if ( window.siteAgent || launcher.classList.contains( "load-failed" ) || launcher.hasAttribute( "aria-busy" ) ) return;
		try {
			if ( localStorage.getItem( OPENED_KEY ) || sessionStorage.getItem( NUDGED_KEY ) ) return;
			sessionStorage.setItem( NUDGED_KEY, "1" );
		} catch {
			return; // without storage it would nudge on every page
		}
		launcher.classList.add( "is-nudging" );
		const end = () => {
			if ( launcher.matches( ":hover" ) ) {
				launcher.addEventListener( "mouseleave", () => setTimeout( end, 1500 ), { once: true } );
				return;
			}
			launcher.classList.remove( "is-nudging" );
		};
		setTimeout( end, NUDGE_FOR_MS );
	}

	function scheduleNudge() {
		const launcher = document.querySelector( "[data-agent-launcher]" );
		if ( !launcher ) return;
		try {
			if ( localStorage.getItem( OPENED_KEY ) || sessionStorage.getItem( NUDGED_KEY ) ) return;
		} catch {
			return;
		}
		// Count only time the page is in front of someone
		let timer = null;
		const start = () => {
			if ( !document.hidden && !timer ) timer = setTimeout( () => nudge( launcher ), NUDGE_AFTER_MS );
		};
		document.addEventListener( "visibilitychange", () => {
			if ( document.hidden ) {
				clearTimeout( timer );
				timer = null;
			} else {
				start();
			}
		} );
		start();
	}

	scheduleNudge();
} )();

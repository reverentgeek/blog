// The "Ask about this site" chat panel, from mongodb-site-agent's widget. index.js loads
// this file (and agent.css, which esbuild writes next to it from the import below) on the
// first click of the sticker button, then calls window.siteAgent.open(). The panel talks
// to /api/ask (netlify/functions/ask.js).
//
// David's drawings sit beside the answers, like a comic strip: thinking while an answer is
// on its way, a plunger box while a tool runs (the quest, a message), waving for answers,
// and a shrug for questions it won't answer and for errors.
// They're bundled as text (esbuild's --loader:.svg=text), so they inherit the ink color
// and their dots can pulse.

import { createSiteAgent } from "mongodb-site-agent/widget";
import "mongodb-site-agent/widget/agent.css";
import ok from "./agent-art/ok.svg";
import shrug from "./agent-art/shrug.svg";
import thinking from "./agent-art/thinking.svg";
import thinkingDots from "./agent-art/thinking-dots.svg";
import thinkingText from "./agent-art/thinking-text.svg";
import working from "./agent-art/working.svg";

const launcher = document.querySelector( "[data-agent-launcher]" );
// A script removed after a timeout can still finish downloading. Ignore that stale attempt.
if ( launcher && document.currentScript?.isConnected ) {
	const sticker = launcher.querySelector( "img" );
	window.siteAgent = createSiteAgent( {
		launcher,
		turnstileSiteKey: launcher.dataset.turnstileSitekey || "",
		headerImage: sticker?.currentSrc || sticker?.src || "",
		title: "DoodleBot",
		subtitle: "Ask about David's posts, talks, and projects",
		greeting: "Hi! I'm DoodleBot. I can answer questions about David's blog posts, talks, illustration work and GitHub projects. I can also send David a message, or you can play the avatar quest for a discount.",
		note: "An AI writes these answers from this site's pages, so check the links. Questions are kept for 90 days to improve answers.",
		suggestions: [
			"Who is David Neal?",
			"How much does a hand-drawn avatar cost?",
			"What is SiteSquatch?",
			"What are David's favorite projects?",
			"Can I play the avatar quest?"
		],
		art: { ok, shrug, thinking, thinkingDots, thinkingText, working },
		// Netlify's per-minute limit (the function's own daily limit has its own message)
		errors: { 429: "Whoa, that's a lot of questions at once! Give me a minute to catch my breath." }
	} );
}

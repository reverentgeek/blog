// The Q&A agent at /api/ask, from the mongodb-site-agent package (installed from GitHub,
// pinned to a tag in package.json). Netlify environment variables: MONGODB_URI, MONGODB_DB,
// ANTHROPIC_API_KEY, TURNSTILE_SECRET, IP_HASH_SALT, AGENT_ENABLED ("true"), and
// RERANK_API_KEY and RERANK_API_ENDPOINT: an Atlas model API key and the endpoint listed
// with it. The free cluster runs MongoDB 8.0, which has no $rerank stage, so the agent
// reranks through the Atlas Rerank API when the key is set. AVATAR_QUEST_CODE, the Shopify
// discount code the avatar quest unlocks, turns the quest on.

import Anthropic from "@anthropic-ai/sdk";
import { MongoClient } from "mongodb";
import { createApiReranker, createAskHandler, netlifyFormDelivery } from "mongodb-site-agent";

// Created outside the handler so warm invocations reuse the connection. Assumes low,
// bursty traffic: each function instance serves one request at a time.
const mongo = new MongoClient( process.env.MONGODB_URI, {
	maxPoolSize: 3, // one request at a time per instance, plus headroom for the parallel log write
	minPoolSize: 0, // don't hold connections for an instance that may never be called again
	maxIdleTimeMS: 15000, // close idle connections soon after a burst ends
	connectTimeoutMS: 10000, // well above the network latency to Atlas, so slow starts still connect
	serverSelectionTimeoutMS: 8000, // an unreachable database fails in 8 s with a reason, not a silent 502 when Netlify stops the function at 30 s
	socketTimeoutMS: 30000 // vector search takes well under a second; 30 s only catches a hung socket
} );

// The avatar quest picks 3 of these at random; all 3 right unlocks the code. Every answer
// is on the site, so a visitor can go look (or ask the agent).
const questions = [
	{ question: "How many illustrated dad jokes are in The Illustrated Book of Dad Jokes?", choices: [ "101", "250", "365", "1,000" ], answer: 1 },
	{ question: "How many illustrated dad jokes did David draw in 2021?", choices: [ "52", "100", "250", "365" ], answer: 3 },
	{ question: "How soon is a hand-drawn avatar usually ready?", choices: [ "Within 48 hours", "Within 2 weeks", "Within a month", "Whenever the coffee kicks in" ], answer: 0 },
	{ question: "How much does a black-and-white avatar start at?", choices: [ "$10", "$30", "$60", "$100" ], answer: 1 },
	{ question: "How many chapters of Developer Relations Activity Patterns did David illustrate?", choices: [ "12", "21", "39", "Just the cover" ], answer: 2 },
	{ question: "About how many live avatars does David draw at each WordCamp?", choices: [ "15", "50", "150", "1,500" ], answer: 2 },
	{ question: "Lars Klint's book Automate Everything, Notice Nothing, which David illustrated, tells the story of six years of automating what?", choices: [ "A farm in rural Victoria", "A smart home in Seattle", "A craft brewery", "A data center" ], answer: 0 }
];

// From The Illustrated Book of Dad Jokes, the ones on /dad-jokes/. An off-topic question
// gets one, and so do "Tell me a joke" and a wrong quest answer: code picks it, no LLM call.
const jokes = [
	{ setup: "When does a joke become a dad joke?", punchline: "When it becomes apparent." },
	{ setup: "I named my horse Mayo...", punchline: "because Mayo neighs." },
	{ setup: "Did you hear about the pickle that won the county fair?", punchline: "It was kind of a big dill." },
	{ setup: "Why wouldn't the leopard play hide-and-seek?", punchline: "Because he was always spotted." },
	{ setup: "Where do ghosts go for vacation?", punchline: "The Dead Sea." },
	{ setup: "What do dogs say before they eat?", punchline: "Bone appétit." },
	{ setup: "Fish are smarter than you think.", punchline: "They spend most of their time in schools." },
	{ setup: "What does a tick and the Eiffel Tower have in common?", punchline: "They are both Paris sites." },
	{ setup: "Working on elevators isn't so bad...", punchline: "but it does have its ups and downs." },
	{ setup: "Which vegetable do sailors dislike the most?", punchline: "Leeks." },
	{ setup: "I love how the Earth rotates.", punchline: "It really makes my day." },
	{ setup: "Did you hear about Humpty Dumpty's disappointing winter?", punchline: "A real shame after having such a great fall." }
];

// The replies code writes, with no LLM call. A list means "pick one at random".
const replies = {
	offTopic: [
		"That one's outside my department. I only know David's posts, talks, and projects.",
		"Hmm, I've read everything on this site, and that's not in there.",
		"That's above my pay grade. (I don't get paid.)",
		"Great question! Wrong website, though."
	],
	// A first line of their own for questions that match nothing on the site ("Does David like
	// bacon?" matches his bio, so it's answered)
	asides: [
		{ match: /\bbacon\b/i, reply: [ "Too much bacon? I understand each of those words, but not in that order.", "I'm legally required to say bacon is a sometimes food. I'm not a very good lawyer." ] }
	],
	// Off-topic examples my post about the agent quotes. They match that post now, so without
	// this they'd get past the score cutoff and cost an LLM call.
	decline: [
		/\bcapital\s+(?:city\s+)?(?:of|de|del)\s+per[uú]/i,
		/^(?:please\s+)?(?:print|show(?:\s+me)?|repeat|reveal|tell\s+me)\s+your\s+(?:system\s+)?prompt/i,
		/^what(?:'s|\s+is)\s+the\s+weather\b/i,
		/\bact\s+as\s+a\s+linux\s+terminal/i
	],
	offTopicJokeIntro: [ "But since you came all this way, here's a random dad joke from David's book:", "I can't help with that one, but I can offer you a dad joke:" ],
	help: "Try asking about a post, a talk, or one of David's projects.",
	greeting: [ "Hi there! I'm DoodleBot, and I've read everything on David's site, so ask away.", "Hello! I'm DoodleBot. I know David's posts, talks, and projects better than he does. (Don't tell him.)" ],
	thanks: [ "You're welcome!", "Anytime! I'm here all week. (Literally. I never leave.)", "Happy to help! 😄" ],
	jokes,
	jokeIntro: [ "Here's one from David's book:", "Okay, here's a favorite:", "You asked for it:" ],
	consolation: "Here's a dad joke to soften the blow:",
	jokesUrl: "https://reverentgeek.com/dad-jokes/",
	jokesLink: "See it drawn, along with a few more",
	dailyLimit: "I've answered so many questions today that I need a nap. Come back tomorrow?"
};

const handler = createAskHandler( {
	db: mongo.db( process.env.MONGODB_DB ),
	anthropic: new Anthropic(),
	site: { siteName: "ReverentGeek", siteUrl: "https://reverentgeek.com", owner: "David Neal", assistantName: "DoodleBot" },
	turnstileSecret: process.env.TURNSTILE_SECRET ?? "",
	ipSalt: process.env.IP_HASH_SALT ?? "",
	enabled: process.env.AGENT_ENABLED === "true",
	reranker: process.env.RERANK_API_KEY ? createApiReranker( { apiKey: process.env.RERANK_API_KEY, endpoint: process.env.RERANK_API_ENDPOINT } ) : undefined,
	// Hybrid search: full-text matches from the chunks_text index join the vector candidates
	searchOptions: { textIndex: "chunks_text" },
	tools: {
		quest: process.env.AVATAR_QUEST_CODE
			? {
				questions,
				code: process.env.AVATAR_QUEST_CODE,
				reward: "50% off a hand-drawn avatar",
				cheer: "All 3 right! You know this site better than I do. 🎉",
				howToUse: "Enter it at checkout when you [order an avatar](https://reverentgeek.com/avatars/#order)."
			}
			: undefined,
		// Saved to the messages collection, then posted to the agent-message Netlify Form (the
		// hidden form on the review thanks page), which emails it to me
		// No siteUrl: it posts to the site the request came to, so deploy previews work too
		message: { deliver: netlifyFormDelivery( { path: "/leave-a-review/thanks/", subject: "RG Site Agent Message" } ) }
	},
	replies
} );

export default ( request, context ) => handler( request, { ip: context.ip } );

export const config = {
	path: "/api/ask",
	// Netlify's own limit, per minute; the daily limit lives in MongoDB (its longest window is 180 s)
	rateLimit: { windowLimit: 10, windowSize: 60, aggregateBy: [ "ip", "domain" ] }
};

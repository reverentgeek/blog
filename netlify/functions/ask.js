// The Q&A agent at /api/ask (lib/site-agent). Netlify environment variables: MONGODB_URI,
// MONGODB_DB, ANTHROPIC_API_KEY, TURNSTILE_SECRET, IP_HASH_SALT and AGENT_ENABLED ("true").

import Anthropic from "@anthropic-ai/sdk";
import { MongoClient } from "mongodb";
import { createAskHandler } from "../../lib/site-agent/index.js";

// Created outside the handler so warm invocations reuse the connection. Assumes low,
// bursty traffic: each function instance serves one request at a time.
const mongo = new MongoClient( process.env.MONGODB_URI, {
	maxPoolSize: 3, // one request at a time per instance, plus headroom for the parallel log write
	minPoolSize: 0, // don't hold connections for an instance that may never be called again
	maxIdleTimeMS: 15000, // close idle connections soon after a burst ends
	connectTimeoutMS: 10000, // well above the network latency to Atlas, so slow starts still connect
	socketTimeoutMS: 30000 // vector search plus reranking takes about 300 ms; 30 s only catches a hung socket
} );

const handler = createAskHandler( {
	db: mongo.db( process.env.MONGODB_DB ),
	anthropic: new Anthropic(),
	site: { siteName: "ReverentGeek", siteUrl: "https://reverentgeek.com", owner: "David Neal" },
	turnstileSecret: process.env.TURNSTILE_SECRET ?? "",
	ipSalt: process.env.IP_HASH_SALT ?? "",
	enabled: process.env.AGENT_ENABLED === "true"
} );

export default ( request, context ) => handler( request, { ip: context.ip } );

export const config = {
	path: "/api/ask",
	// Netlify's own limit, per minute; the daily limit lives in MongoDB (its longest window is 180 s)
	rateLimit: { windowLimit: 10, windowSize: 60, aggregateBy: [ "ip", "domain" ] }
};

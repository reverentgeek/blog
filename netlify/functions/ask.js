// The Q&A agent at /api/ask, from the mongodb-site-agent package (installed from GitHub,
// pinned to a tag in package.json). Netlify environment variables: MONGODB_URI, MONGODB_DB,
// ANTHROPIC_API_KEY, TURNSTILE_SECRET, IP_HASH_SALT, AGENT_ENABLED ("true"), and
// RERANK_API_KEY and RERANK_API_ENDPOINT: an Atlas model API key and the endpoint listed
// with it. The free cluster runs MongoDB 8.0, which has no $rerank stage, so the agent
// reranks through the Atlas Rerank API when the key is set.

import Anthropic from "@anthropic-ai/sdk";
import { MongoClient } from "mongodb";
import { createApiReranker, createAskHandler } from "mongodb-site-agent";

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

const handler = createAskHandler( {
	db: mongo.db( process.env.MONGODB_DB ),
	anthropic: new Anthropic(),
	site: { siteName: "ReverentGeek", siteUrl: "https://reverentgeek.com", owner: "David Neal" },
	turnstileSecret: process.env.TURNSTILE_SECRET ?? "",
	ipSalt: process.env.IP_HASH_SALT ?? "",
	enabled: process.env.AGENT_ENABLED === "true",
	reranker: process.env.RERANK_API_KEY ? createApiReranker( { apiKey: process.env.RERANK_API_KEY, endpoint: process.env.RERANK_API_ENDPOINT } ) : undefined,
	// Hybrid search: full-text matches from the chunks_text index join the vector candidates
	searchOptions: { textIndex: "chunks_text" }
} );

export default ( request, context ) => handler( request, { ip: context.ip } );

export const config = {
	path: "/api/ask",
	// Netlify's own limit, per minute; the daily limit lives in MongoDB (its longest window is 180 s)
	rateLimit: { windowLimit: 10, windowSize: 60, aggregateBy: [ "ip", "domain" ] }
};

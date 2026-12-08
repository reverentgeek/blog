// The checks that run before any search or LLM call, cheapest first.

import { createHash } from "node:crypto";

export const MAX_QUESTION_LENGTH = 500;
const SESSION_ID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

/** Validates the request body. Returns `{ question, sessionId, token }` or `{ error }`. */
export function readBody( body ) {
	if ( !body || typeof body !== "object" ) return { error: "Send JSON with a question." };
	const question = typeof body.question === "string" ? body.question.trim() : "";
	if ( !question ) return { error: "Ask a question." };
	if ( question.length > MAX_QUESTION_LENGTH ) return { error: `Questions can be up to ${ MAX_QUESTION_LENGTH } characters.` };
	const sessionId = typeof body.sessionId === "string" && SESSION_ID.test( body.sessionId ) ? body.sessionId.toLowerCase() : null;
	const token = typeof body.token === "string" ? body.token : "";
	return { question, sessionId, token };
}

/** A salted hash of the visitor's IP address: enough to count requests, not to identify anyone. */
export function hashIp( ip, salt ) {
	return createHash( "sha256" ).update( `${ salt }:${ ip ?? "unknown" }` ).digest( "hex" ).slice( 0, 32 );
}

/** Checks a Cloudflare Turnstile token with Cloudflare. */
export async function verifyTurnstile( token, { secret, ip, fetchImpl = fetch } ) {
	if ( !token ) return false;
	const form = new URLSearchParams( { secret, response: token } );
	if ( ip ) form.set( "remoteip", ip );
	try {
		const response = await fetchImpl( "https://challenges.cloudflare.com/turnstile/v0/siteverify", { method: "POST", body: form } );
		return response.ok && ( await response.json() ).success === true;
	} catch {
		return false;
	}
}

/**
 * Counts a request against a daily limit per hashed IP. Each day's count is one document
 * that a TTL index on `expiresAt` removes after two days. Returns true when over the limit.
 */
export async function overDailyLimit( rateLimits, ipHash, { limit, now = new Date() } ) {
	const day = now.toISOString().slice( 0, 10 ); // UTC day
	const expiresAt = new Date( now.getTime() + 2 * 24 * 60 * 60 * 1000 );
	const doc = await rateLimits.findOneAndUpdate(
		{ _id: `${ ipHash }:${ day }` },
		{ $inc: { count: 1 }, $setOnInsert: { expiresAt } },
		{ upsert: true, returnDocument: "after" }
	);
	return ( doc?.count ?? 1 ) > limit;
}

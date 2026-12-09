// The ask handler: a web-standard (Request) => Response function, so it runs in a Netlify
// Function as is, and in anything else that speaks fetch's Request and Response.
//
// Errors found before any work (bad input, rate limits) are JSON with a 4xx or 5xx
// status. Everything else is a stream of newline-delimited JSON events:
//
//   { "type": "sources", "sources": [ { "url", "title" } ] }
//   { "type": "text", "text": "..." }          (many; append them in order)
//   { "type": "done", "gated": false }
//   { "type": "error", "message": "..." }      (instead of "done")

import { hashIp, overDailyLimit, readBody, verifyTurnstile } from "./guards.js";
import { offTopicReply, sourcesOf, systemPrompt, userMessage } from "./prompt.js";
import { search } from "./search.js";

export const ASK_DEFAULTS = {
	model: "claude-haiku-5-5",
	effort: "low", // quick answers; Haiku 5.5 defaults to medium
	maxTokens: 2000, // thinking counts toward this too
	minScore: 0.55, // rerank score; see scripts/tune.js
	dailyLimit: 50, // questions per visitor (hashed IP) per UTC day
	historyTurns: 6, // earlier messages (3 questions and answers) sent with a follow-up
	logDays: 90 // how long questions are kept
};

const DAY_MS = 24 * 60 * 60 * 1000;
const json = ( status, body ) => new Response( JSON.stringify( body ), { status, headers: { "Content-Type": "application/json" } } );
const line = event => `${ JSON.stringify( event ) }\n`;

/**
 * Creates the handler.
 * - `db`: a MongoDB Db with the `chunks` collection (others are created as needed)
 * - `anthropic`: an Anthropic client
 * - `site`: `{ siteName, siteUrl, owner }` for the prompt
 * - `turnstileSecret`: when set, every request needs a valid Turnstile token
 * - `ipSalt`: salt for the IP hashes
 * - `enabled`: false turns the assistant off (the kill switch)
 * - `reranker`: from createApiReranker(), to rerank through the Atlas Rerank API instead of
 *   the $rerank stage (which needs MongoDB 9.0 or later, so not a free cluster)
 */
export function createAskHandler( { db, anthropic, site, turnstileSecret = "", ipSalt = "", enabled = true, reranker, options = {}, log = console } ) {
	const settings = { ...ASK_DEFAULTS, ...options };
	const chunks = db.collection( "chunks" );
	const conversations = db.collection( "conversations" );
	const questions = db.collection( "questions" );
	const rateLimits = db.collection( "rate_limits" );
	const system = systemPrompt( site );

	return async function ask( request, { ip } = {} ) {
		if ( !enabled ) return json( 503, { error: "The assistant is offline right now." } );
		if ( request.method !== "POST" ) return json( 405, { error: "Use POST." } );

		let body;
		try {
			body = await request.json();
		} catch {
			return json( 400, { error: "Send JSON with a question." } );
		}
		const { question, sessionId, token, error } = readBody( body );
		if ( error ) return json( 400, { error } );

		if ( turnstileSecret && !( await verifyTurnstile( token, { secret: turnstileSecret, ip } ) ) ) {
			return json( 403, { error: "Verification failed. Reload the page and try again." } );
		}
		const ipHash = hashIp( ip, ipSalt );
		if ( await overDailyLimit( rateLimits, ipHash, { limit: settings.dailyLimit } ) ) {
			return json( 429, { error: "That's the limit for today. Try again tomorrow." } );
		}

		const started = Date.now();
		const history = sessionId ? ( await conversations.findOne( { _id: sessionId } ) )?.turns ?? [] : [];
		const recent = history.slice( -settings.historyTurns );

		// A follow-up ("how do I run it?") means little alone, so search with the last question too
		const lastQuestion = recent.findLast( t => t.role === "user" )?.content;
		let hits;
		try {
			hits = await search( chunks, lastQuestion ? `${ lastQuestion }\n${ question }` : question, { reranker } );
		} catch ( err ) {
			log.error( `search failed: ${ err?.message ?? err }` ); // a string: some log viewers drop Error objects
			return json( 503, { error: "The assistant can't search the site right now. Try again in a moment." } );
		}
		const relevant = hits.filter( h => h.score >= settings.minScore );
		const topScore = hits[0]?.score ?? 0;

		const record = async ( fields ) => {
			const now = new Date();
			await questions.insertOne( {
				question,
				sessionId,
				ipHash,
				topScore,
				model: settings.model,
				ms: Date.now() - started,
				createdAt: now,
				expiresAt: new Date( now.getTime() + settings.logDays * DAY_MS ),
				...fields
			} );
		};

		if ( relevant.length === 0 ) {
			await record( { gated: true } );
			const reply = offTopicReply( site );
			return new Response( [ line( { type: "sources", sources: [] } ), line( { type: "text", text: reply } ), line( { type: "done", gated: true } ) ].join( "" ), {
				headers: { "Content-Type": "application/x-ndjson; charset=utf-8" }
			} );
		}

		const encoder = new TextEncoder();
		const output = new ReadableStream( {
			async start( controller ) {
				const send = event => controller.enqueue( encoder.encode( line( event ) ) );
				let answer = "";
				try {
					send( { type: "sources", sources: sourcesOf( relevant ) } );
					const stream = anthropic.messages.stream( {
						model: settings.model,
						max_tokens: settings.maxTokens,
						output_config: { effort: settings.effort },
						system,
						messages: [ ...recent, { role: "user", content: userMessage( question, relevant ) } ]
					} );
					for await ( const event of stream ) {
						if ( event.type === "content_block_delta" && event.delta.type === "text_delta" ) {
							answer += event.delta.text;
							send( { type: "text", text: event.delta.text } );
						}
					}
					const message = await stream.finalMessage();
					if ( message.stop_reason === "refusal" ) {
						// Haiku 5.5 has no server-side fallback; say something rather than nothing
						const note = "Sorry, I can't help with that one.";
						send( { type: "text", text: answer ? `\n\n${ note }` : note } );
						answer += answer ? `\n\n${ note }` : note;
					}
					send( { type: "done", gated: false } );

					if ( sessionId ) {
						await conversations.updateOne(
							{ _id: sessionId },
							{
								$push: { turns: { $each: [ { role: "user", content: question }, { role: "assistant", content: answer } ], $slice: -settings.historyTurns * 2 } },
								$set: { updatedAt: new Date(), expiresAt: new Date( Date.now() + DAY_MS ) }
							},
							{ upsert: true }
						);
					}
					await record( { gated: false, stopReason: message.stop_reason, usage: message.usage, sources: relevant.map( r => r._id ) } );
				} catch ( err ) {
					log.error( `ask failed: ${ err?.message ?? err }` );
					send( { type: "error", message: "Something went wrong answering that. Please try again." } );
					await record( { gated: false, error: String( err?.message ?? err ) } ).catch( () => {} );
				} finally {
					controller.close();
				}
			}
		} );

		return new Response( output, { headers: { "Content-Type": "application/x-ndjson; charset=utf-8", "Cache-Control": "no-store" } } );
	};
}

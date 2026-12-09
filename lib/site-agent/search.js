// Finds the chunks that answer a question: vector search for candidates (Atlas embeds the
// question with the index's model), then a reranker, which scores each candidate against
// the question's full text. The rerank score is what the agent's cutoff uses: it separates
// questions about the site from everything else far better than vector scores do (see
// scripts/tune.js).
//
// Two ways to rerank, with the same models and scores:
// - Atlas native reranking (the $rerank stage), the default. It needs MongoDB 9.0 or
//   later, and rerank-3 needs a dedicated cluster (M10 or larger).
// - The Atlas Rerank API, for any cluster, free ones included: pass a reranker from
//   createApiReranker(). It needs a model API key from Atlas (AI Models, API keys).

export const SEARCH_DEFAULTS = {
	index: "chunks_auto",
	candidates: 20, // vector search results sent to the reranker
	keep: 8, // reranked chunks given to the LLM
	rerankModel: "rerank-3"
};

export const RERANK_URL = "https://ai.mongodb.com/v1/rerank";

/**
 * The rerank URL for an endpoint as Atlas lists it with a model API key: a host
 * ("ai.mongodb.com", or a region's, like "eu.ai.mongodb.com") or a full URL.
 */
export function rerankUrl( endpoint ) {
	if ( !endpoint ) return RERANK_URL;
	const url = new URL( /^https?:\/\//.test( endpoint ) ? endpoint : `https://${ endpoint }` );
	if ( url.pathname === "/" ) url.pathname = "/v1/rerank";
	else if ( !url.pathname.endsWith( "/rerank" ) ) url.pathname = `${ url.pathname.replace( /\/$/, "" ) }/rerank`;
	return url.href;
}

/** The aggregation pipeline, reranked with $rerank. `rerankModel: null` skips reranking (scores are then vector scores). */
export function searchPipeline( text, { index, candidates, keep, rerankModel } = SEARCH_DEFAULTS ) {
	const stages = [
		{ $vectorSearch: { index, path: "text", query: { text }, numCandidates: Math.max( 150, candidates * 5 ), limit: candidates } }
	];
	if ( rerankModel ) {
		stages.push(
			{ $rerank: { query: { text }, path: "text", numDocsToRerank: candidates, model: rerankModel } },
			{ $addFields: { score: { $meta: "score" } } }
		);
	} else {
		stages.push( { $addFields: { score: { $meta: "vectorSearchScore" } } } );
	}
	stages.push(
		{ $limit: keep },
		{ $project: { _id: 1, kind: 1, url: 1, title: 1, section: 1, text: 1, generated: 1, score: 1 } }
	);
	return stages;
}

/**
 * A reranker that calls the Atlas Rerank API: `(query, texts) => scores`, one score per
 * text, in the same order. It throws when the API fails, so the handler shows an error
 * instead of answering from chunks nobody ranked. `endpoint` is the host or URL Atlas
 * lists with the key (keys made for a region only work at that region's host).
 */
export function createApiReranker( { apiKey, endpoint, model = SEARCH_DEFAULTS.rerankModel, timeoutMs = 8000, fetchImpl = fetch } = {} ) {
	if ( !apiKey ) throw new Error( "createApiReranker needs a model API key" );
	const url = rerankUrl( endpoint );
	return async function rerank( query, texts ) {
		if ( texts.length === 0 ) return [];
		const response = await fetchImpl( url, {
			method: "POST",
			headers: { Authorization: `Bearer ${ apiKey }`, "Content-Type": "application/json" },
			body: JSON.stringify( { query, documents: texts, model } ),
			signal: AbortSignal.timeout( timeoutMs )
		} );
		if ( !response.ok ) {
			const detail = await response.text().catch( () => "" );
			throw new Error( `Rerank API answered ${ response.status }: ${ detail.slice( 0, 200 ) }` );
		}
		const { data } = await response.json();
		const scores = texts.map( () => 0 );
		for ( const { index, relevance_score: score } of data ) scores[index] = score;
		return scores;
	};
}

/**
 * Searches the chunks. With `options.reranker` (from createApiReranker), vector search
 * finds the candidates and the reranker scores them; without one, the pipeline uses $rerank.
 */
export async function search( chunks, text, options = {} ) {
	const { reranker, ...rest } = options;
	const settings = { ...SEARCH_DEFAULTS, ...rest };
	if ( !reranker ) return chunks.aggregate( searchPipeline( text, settings ) ).toArray();

	const candidates = await chunks.aggregate( searchPipeline( text, { ...settings, rerankModel: null, keep: settings.candidates } ) ).toArray();
	const scores = await reranker( text, candidates.map( c => c.text ) );
	return candidates
		.map( ( chunk, i ) => ( { ...chunk, score: scores[i] } ) )
		.sort( ( a, b ) => b.score - a.score )
		.slice( 0, settings.keep );
}

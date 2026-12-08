// Finds the chunks that answer a question: vector search for candidates (Atlas embeds the
// question with the index's model), then Atlas native reranking, which scores each
// candidate against the question's full text. The rerank score is what the agent's
// cutoff uses: it separates questions about the site from everything else far better
// than vector scores do (see scripts/tune.js).

export const SEARCH_DEFAULTS = {
	index: "chunks_auto",
	candidates: 20, // vector search results sent to the reranker
	keep: 8, // reranked chunks given to the LLM
	rerankModel: "rerank-3" // needs a dedicated cluster on MongoDB 9.0+; use rerank-2.5 on M0 or Flex
};

/** The aggregation pipeline. `rerankModel: null` skips reranking (scores are then vector scores). */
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

export function search( chunks, text, options = {} ) {
	return chunks.aggregate( searchPipeline( text, { ...SEARCH_DEFAULTS, ...options } ) ).toArray();
}

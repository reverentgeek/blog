// Use the same spelling in both the query and the index. Match Node.js before
// expanding standalone JS so that "nodejs" also finds "Node JS" and "Node.js".
function normalize( value ) {
	return value.toLowerCase()
		.replace( /\bnode[.\s-]*js\b/g, "nodejs" )
		.replace( /\b([a-z0-9]+)\.js\b/g, "$1js" )
		.replace( /\bjs\b/g, "javascript" )
		.replace( /['’]/g, "" )
		.replace( /[^\p{L}\p{N}+#]+/gu, " " ).trim();
}

export function preparePosts( entries ) {
	return entries.map( entry => ( {
		entry,
		title: normalize( entry.t ),
		tags: entry.k.map( normalize ).join( " " ),
		description: normalize( entry.d )
	} ) );
}

export function searchPosts( prepared, query ) {
	const terms = normalize( query ).split( " " ).filter( Boolean );
	if ( !terms.length ) return [];
	const matches = [];
	for ( const { entry, title, tags, description } of prepared ) {
		let score = 0;
		let matched = true;
		for ( const term of terms ) {
			if ( title.includes( term ) ) score += 2;
			else if ( tags.includes( term ) ) score++;
			else if ( !description.includes( term ) ) {
				matched = false;
				break;
			}
		}
		if ( matched ) matches.push( { entry, score } );
	}
	// Stable sorting keeps the index's newest-first order for equally relevant posts.
	return matches.sort( ( a, b ) => b.score - a.score ).map( match => match.entry );
}

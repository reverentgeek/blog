import test from "node:test";
import assert from "node:assert/strict";
import { preparePosts, searchPosts } from "../src/assets/js/post-search.js";

const entries = [
	{ t: "JavaScript guide", d: "Learn Node.js", k: [ "coding" ], u: "/a", y: 2024 },
	{ t: "Coding guide", d: "JavaScript and Node", k: [ "javascript" ], u: "/b", y: 2023 },
	{ t: "Node.js tips", d: "JavaScript", k: [], u: "/c", y: 2022 }
];
const prepared = preparePosts( entries );

test( "blank queries return no results", () => {
	assert.deepEqual( searchPosts( prepared, "  !!! " ), [] );
} );

test( "matches every term across fields and accepts aliases and punctuation", () => {
	assert.deepEqual( searchPosts( prepared, "nodejs, js" ), [ entries[0], entries[2] ] );
	assert.equal( searchPosts( prepared, "JavaScript Node" ).length, 3 );
	assert.deepEqual( searchPosts( prepared, "Node JS" ), [ entries[2], entries[0] ] );
	assert.deepEqual( searchPosts( prepared, "node.js" ), searchPosts( prepared, "nodejs" ) );
	assert.deepEqual( searchPosts( prepared, "js" ), searchPosts( prepared, "javascript" ) );
	assert.deepEqual( searchPosts( prepared, "guide javascript missing" ), [] );
} );

test( "ranks title matches before tag matches and keeps original order on ties", () => {
	assert.deepEqual( searchPosts( prepared, "javascript" ), [ entries[0], entries[1], entries[2] ] );
} );

test( "framework names don't count as standalone JavaScript keywords", () => {
	const post = { t: "What's new in Edge.js?", d: "", k: [] };
	const index = preparePosts( [ post ] );
	assert.deepEqual( searchPosts( index, "whats new edgejs" ), [ post ] );
	assert.deepEqual( searchPosts( index, "JavaScript" ), [] );
} );

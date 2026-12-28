import assert from "node:assert/strict";
import { test } from "node:test";
import { catalog } from "./library.js";
import { albumIndex, albumResults } from "./albums.js";
const tracks = [
	{
		remote: "a",
		albumKey: "1",
		album: "Blue",
		year: 2010,
		artist: "Alan",
		plays: 3,
		genre: "Soul",
		added: "2025-01-02",
	},
	{
		remote: "b",
		albumKey: "2",
		album: "Amber",
		year: 2022,
		artist: "Zed",
		plays: 7,
		genre: "Jazz",
		added: "2026-03-10",
	},
	{
		remote: "c",
		albumKey: "1",
		album: "Blue",
		year: 2010,
		artist: "Alan",
		plays: 6,
		genres: ["Soul", "R&B"],
		added: "2025-01-01",
	},
];
const data = catalog({
	tracks,
	starredAlbums: ["2"],
	recentAlbums: ["2", "1"],
});
const index = albumIndex(data);
const view = (order, patch = {}) =>
	albumResults(
		data,
		index,
		{ order, search: "", ...patch },
		[2],
		new Map([
			[0, 0.3],
			[1, 0.1],
		]),
	);
test("Album views and album favorites are distinct from track favorites", () => {
	assert.deepEqual(view("new"), [1, 0]);
	assert.deepEqual(view("fav"), [1]);
	assert.deepEqual(view("byArtist"), [0, 1]);
	assert.deepEqual(view("byName"), [1, 0]);
	assert.deepEqual(view("top"), [0, 1]);
	assert.deepEqual(view("recent"), [0, 1]);
	assert.deepEqual(view("byGenre", { genre: "R&B" }), [0]);
	assert.deepEqual(view("random"), [1, 0]);
	assert.deepEqual(view("releaseYear"), [1, 0]);
	assert.deepEqual(view("releaseYear", { ascending: true }), [0, 1]);
	assert.deepEqual(view("byName", { search: "ZeD" }), [1]);
});
test("Refresh preserves queue slots even when songs move or disappear", () => {
	const next = catalog(
		{ tracks: [tracks[2], { remote: "x", albumKey: "4" }, tracks[0]] },
		data,
	);
	assert.equal(next.library[2].remote, "c");
	assert.deepEqual(next.toIds(["a", "c", "x"]), [0, 2, 3]);
	assert.deepEqual(next.toIds(["b"]), []);
	assert.equal(next.library[1].remote, "b");
	assert.deepEqual(next.ids, [2, 3, 0]);
});

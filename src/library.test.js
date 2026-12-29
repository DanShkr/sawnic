import { test } from "node:test";
import assert from "node:assert/strict";
import { catalog, makeMix } from "./library.js";
const tracks = [
	{
		remote: "one",
		name: "One",
		artistKey: "P",
		albumKey: "A",
		number: 2,
		genre: "Rock",
		plays: 9,
		played: "2025-03-10",
		cover: "c1",
	},
	{
		remote: "two",
		name: "Two",
		artistKey: "P",
		albumKey: "A",
		number: 1,
		genre: "Rock",
		plays: 1,
		played: "2026-03-10",
		cover: "c1",
	},
	{
		remote: "three",
		name: "Three",
		artistKey: "P",
		albumKey: "B",
		genre: "Pop",
		cover: "c2",
	},
	{
		remote: "four",
		name: "Four",
		artistKey: "Q",
		albumKey: "C",
		genre: "Soul",
		cover: "c3",
		added: "2026-12-01",
	},
];
test("Link tracks, albums and artists independently of response order", () => {
	const d = catalog({ tracks, favIds: ["three", "one", "unknown"] });
	assert.deepEqual(d.favs, [2, 0]);
	assert.deepEqual(d.top, [0, 1]);
	assert.deepEqual(d.recent, [1, 0]);
	assert.equal(d.albums.length, 3);
	assert.equal(d.artists.length, 2);
	assert.equal(d.newest[0], 3);
	assert.deepEqual(d.group(0), [1, 0]);
	assert.deepEqual(d.group(0, true), [0, 1, 2]);
	assert.deepEqual(d.toIds(["two", "four", "two"]), [1, 3, 1]);
});
test("Discover excludes favorites and previously played tracks", () => {
	const d = catalog({ tracks, favIds: ["three"] });
	const m = makeMix(d, 1, d.favs, d.recent);
	assert.deepEqual(m.ids, [3]);
	assert.equal(new Set(m.art).size, 3);
	assert.equal(makeMix(d, 1, d.favs, [3]), null);
});
test("Handle a small library without history or cover art", () => {
	const d = catalog({ tracks: [{ remote: "a/b", liked: "2024-01-05" }] });
	assert.deepEqual(d.favs, [0]);
	assert.deepEqual(makeMix(d, 0, [], []).ids, [0]);
	assert.equal(makeMix(d, 2, [], []), null);
	assert.equal(d.library[0].url, "sawnic://stream/?id=a%2Fb");
});

test("Large mixes keep the highest scoring track per artist before filling remaining slots", (t) => {
	for (const n of [1, 10, 35, 40, 100]) {
		const rows = Array.from({ length: 420 }, (_, i) => ({
			remote: String(i),
			artistKey: String(i % n),
			albumKey: String(i),
		}));
		const db = catalog({ tracks: rows });
		const scores = rows.map((_, i) => ((i * 43) % 79) / 80);
		let index = 0;
		const mock = t.mock.method(Math, "random", () => scores[index++]);
		const result = makeMix(db, 0, [], []);
		mock.mock.restore();
		const ranked = db.ids.slice().sort((a, b) => scores[b] - scores[a]);
		const artists = new Set();
		const first = ranked.filter((i) => {
			if (artists.has(i % n)) return false;
			artists.add(i % n);
			return true;
		});
		assert.deepEqual(
			result.ids,
			[...new Set([...first, ...ranked])].slice(0, 35),
		);
	}
});

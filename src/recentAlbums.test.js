import { test } from "node:test";
import assert from "node:assert/strict";
import { catalog, recentAlbums, recentTracks } from "./library.js";

test("Recent albums combine device and server history, dropping duplicates and missing songs", () => {
	const data = catalog({
		tracks: ["a", "b", "a", "c", "d"].map((albumKey, i) => ({
			remote: "t" + i,
			albumKey,
			played: i === 4 ? "2026-03-08T12:00:00Z" : "",
		})),
		recentAlbums: ["missing", "b", "a", "b", "c"],
	});
	assert.deepEqual(
		recentAlbums(data, ["t2", "t0", "missing"]).map(
			(id) => data.library[id].albumKey,
		),
		["a", "b", "c", "d"],
	);
	assert.deepEqual(
		recentAlbums(catalog({ tracks: [{ remote: "t", albumKey: "new" }] }), []),
		[],
	);
});

test("Recently played keeps both tracks on the same album and ignores missing or repeated IDs", () => {
	const db = catalog({
		tracks: [
			{ remote: "one", albumKey: "a", played: "2026-03-10T12:00:00Z" },
			{ remote: "two", albumKey: "a" },
			{ remote: "three", albumKey: "b", played: "2026-03-14T12:00:00Z" },
			{ remote: "four", albumKey: "c" },
		],
		recentAlbums: ["c"],
	});
	const local = ["two", "missing", "one", "two"];
	assert.deepEqual(recentTracks(db, local), [1, 0, 2]);
	assert.deepEqual(recentTracks(db, []), [2, 0]);
	assert.deepEqual(recentAlbums(db, local), [1, 3, 2]);
	assert.deepEqual(recentTracks(catalog({ tracks: [] }), []), []);
});

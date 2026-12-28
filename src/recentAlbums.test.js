import { test } from "node:test";
import assert from "node:assert/strict";
import { catalog, recentAlbums } from "./library.js";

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

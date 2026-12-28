import { test } from "node:test";
import assert from "node:assert/strict";
import { duration, moreAlbums, shuffled } from "../android/albums.js";
import { catalog, makeMix } from "./library.js";

test("Album suggestions use the album artist and exclude the open release", () => {
	const db = catalog({
		tracks: [
			{
				remote: "a",
				albumKey: "first",
				artist: "Guest",
				albumArtist: "Main",
				seconds: 32,
			},
			{ remote: "b", albumKey: "second", artist: "Main", seconds: 100 },
			{ remote: "c", albumKey: "second", artist: "Guest", albumArtist: "Main" },
			{ remote: "d", albumKey: "other", artist: "Guest" },
		],
	});
	assert.deepEqual(moreAlbums(db, db.library[0]), [1]);
	assert.match(duration([0], db.library, "en"), /32 seconds/);
	assert.match(duration([0, 1], db.library, "ru"), /2 минуты/);
	assert.equal(duration([2], db.library, "en"), "");
	const ids = Object.freeze([0, 1, 2, 3]);
	assert.deepEqual(shuffled(ids).sort(), [...ids]);
});

test("The four home mixes keep the desktop order and use eligible tracks", () => {
	const db = catalog({
		tracks: [
			{
				remote: "a",
				albumKey: "old",
				plays: 3,
				liked: "2026-01-02",
				added: "2026-01-02",
			},
			{ remote: "b", albumKey: "new", added: "2026-01-03" },
		],
	});
	const mixes = [0, 1, 2, 3].map((k) => makeMix(db, k, db.favs, db.recent));
	assert.deepEqual(
		mixes.map((m) => m.nameKey),
		["yourMix", "discover", "onRepeat", "fresh"],
	);
	assert.deepEqual(mixes[1].ids, [1]);
	assert.deepEqual(mixes[2].ids, [0]);
	assert.deepEqual(mixes[3].ids, [1, 0]);
});

import { test } from "node:test";
import assert from "node:assert/strict";
import { catalog } from "./library.js";
import {
	makeQueue,
	saveOrder,
	restoreOrder,
	enqueueNext,
	toggleShuffle,
	advance,
} from "./queue.js";
import { extendQueue, stopAutoplay, recommend } from "./radio.js";
import { trackGain } from "./sound.js";
import { browseIndex, browseRows, playlistItems } from "./browse.js";
import { playlistChange } from "../desktop/actions.mjs";
import { Navidrome } from "../desktop/navidrome.mjs";

const data = catalog({
	tracks: Array.from({ length: 80 }, (_, i) => ({
		remote: "t" + i,
		name: "Track " + i,
		album: "Album " + i,
		artist: "Band " + i,
		genre: i % 2 ? "Jazz" : "Rock",
	})),
});

test("Radio uses genre, optional server suggestions and skips without repeating the seed", () => {
	const options = { random: () => 0, similar: [7, 8, 90], skipped: [2] };
	const ids = recommend(data, 0, options);
	assert.equal(ids.length, 39);
	assert.equal(ids[0], 8);
	assert.equal(new Set(ids).size, 39);
	assert.ok(!ids.includes(0) && !ids.includes(2) && !ids.includes(90));
	assert.equal(recommend(data, 0, { random: () => 0 })[0], 2);
});
test("Autoplay preserves manually queued tracks, saved order and shuffle priority", () => {
	const base = makeQueue([1, 2, 3, 4]);
	assert.equal(extendQueue(base, data), base);
	const q = extendQueue(advance(base, 1, true, 0), data);
	assert.equal(q.entries.length, 19);
	assert.equal(new Set(q.entries.map((e) => e.id)).size, 19);
	const shuffled = toggleShuffle(enqueueNext(q, 77));
	assert.equal(shuffled.entries[2].id, 77);
	assert.ok(shuffled.entries.slice(5).every((e) => e.auto));
	const restored = restoreOrder(
		saveOrder(shuffled, data.library, 0),
		null,
		data,
	).queue;
	assert.deepEqual(restored.entries, shuffled.entries);
	assert.deepEqual(
		stopAutoplay(restored).entries,
		shuffled.entries.slice(0, 5),
	);
	const cleared = {
		...base,
		entries: base.entries.slice(0, 1),
		autoStopped: true,
	};
	assert.equal(extendQueue(cleared, data), cleared);
	assert.ok(
		restoreOrder(saveOrder(cleared, data.library, 0), null, data).queue
			.autoStopped,
	);
});
test("Autoplay cycles a small library, keeps a bounded history and stops for a single track", () => {
	const pair = { ...data, ids: [0, 1] };
	let q = makeQueue([0]);
	assert.equal(extendQueue(q, { ...pair, ids: [0] }), q);
	for (let i = 0; i < 200; i++) {
		q = advance(extendQueue(q, pair), 1, true, 0);
		assert.equal(q.entries[q.index].id, 1 - (i % 2));
	}
	assert.ok(q.entries.length < 105);
});
test("Normalization respects partial tags, zero gain, peak protection and level selection", () => {
	for (const t of [
		undefined,
		{},
		{ trackGain: NaN },
		{ albumGain: -8 },
		{ trackGain: null },
	])
		assert.equal(trackGain(t, "normal"), 1);
	const tags = { trackGain: 0, trackPeak: 0.5 };
	assert.ok(trackGain(tags, "quiet") < 1);
	assert.ok(trackGain(tags, "normal") > 1);
	assert.equal(trackGain(tags, "loud"), 2);
	assert.equal(trackGain({ trackGain: 6 }, "loud"), 1);
	assert.equal(trackGain({ trackGain: -4 }, "normal"), 1);
});
test("Playlist search preserves positions of duplicates and unavailable songs after sorting", () => {
	const list = playlistItems(data, ["missing", "t2", "t1", "t2"]);
	const index = browseIndex(data, "list/demo", list.ids);
	for (const search of ["track 2", "ALBUM 2", "Band 2"]) {
		const rows = browseRows(index, {
			order: "playlistOrder",
			search,
			reverse: true,
		});
		assert.deepEqual(
			rows.map((r) => list.positions[r.position]),
			[3, 1],
		);
	}
	assert.deepEqual(
		browseRows(index, { order: "trackTitle" }).map(
			(r) => list.positions[r.position],
		),
		[2, 1, 3],
	);
	assert.deepEqual(list.ids, [2, 1, 2]);
});
test("Saving a station sends separate, ordered song IDs and rejects invalid lists", async () => {
	const client = new Navidrome({
		server: "https://music.example.org",
		user: "test",
		password: "test",
	});
	let sent;
	client.call = async (name, args) => {
		assert.equal(name, "createPlaylist");
		sent = client.params(args).getAll("songId");
		return { playlist: { id: "list", name: "Radio", owner: "test" } };
	};
	const create = (track) =>
		playlistChange(client, { action: "create", name: "Radio", track });
	await create(["one", "two", "three"]);
	assert.deepEqual(sent, ["one", "two", "three"]);
	for (const invalid of [[], ["one", null], Array(51).fill("one")])
		await assert.rejects(create(invalid));
});

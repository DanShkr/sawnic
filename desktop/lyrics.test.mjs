import { test } from "node:test";
import assert from "node:assert/strict";
import { normalizeLyrics } from "./lyrics.mjs";
import { Navidrome } from "./navidrome.mjs";
import { activeLine } from "../src/lyrics.js";

test("Prefer timed lyrics, respecting signed offsets and exact end times", () => {
	const lyrics = normalizeLyrics([
		{ synced: false, line: [{ value: "Test" }] },
		{
			synced: true,
			offset: 250,
			line: [
				{ value: "A", start: 500, end: 800 },
				{ value: "B", start: 1500 },
			],
		},
	]);
	assert.equal(lyrics.synced, true);
	assert.equal(lyrics.lines[0].start, 250);
	assert.equal(activeLine(lyrics.lines, 249), -1);
	assert.equal(activeLine(lyrics.lines, 250), 0);
	assert.equal(activeLine(lyrics.lines, 550), -1);
	assert.equal(activeLine(lyrics.lines, 1250), 1);
});
test("Parse LRC timestamps and preserve plain text from the library", () => {
	assert.deepEqual(
		normalizeLyrics([
			{ line: [{ value: "[00:04.25][00:06.000]A" }] },
		]).lines.map((l) => l.start),
		[4250, 6000],
	);
	assert.equal(
		normalizeLyrics([{ line: [{ value: "A\nB" }] }]).lines.length,
		2,
	);
	assert.equal(normalizeLyrics([{ line: [] }]), null);
});
test("Fallback uses only the signed-in server", async () => {
	const client = new Navidrome({
		server: "https://example.org",
		user: "test",
		password: "test",
	});
	const calls = [];
	client.call = async (name) => {
		calls.push(name);
		if (name === "getLyricsBySongId") throw new Error("api");
		return { lyrics: { value: "Test" } };
	};
	assert.equal((await client.lyrics("id", "A", "B")).synced, false);
	assert.deepEqual(calls, ["getLyricsBySongId", "getLyrics"]);
});
test("Avoid full scans until server changes or fallback timer expires", async () => {
	const client = new Navidrome({
		server: "https://example.org",
		user: "test",
		password: "test",
	});
	let count = 1,
		scanning = false;
	client.call = async (name) =>
		name === "getScanStatus" ? { scanStatus: { count, scanning } } : {};
	client.lastRevision = await client.revision();
	client.lastLoad = Date.now();
	client.load = async () => true;
	assert.equal(await client.sync(), null);
	scanning = true;
	count++;
	assert.equal(await client.sync(), null);
	scanning = false;
	assert.equal(await client.sync(), true);
	count--;
	client.lastLoad = 0;
	assert.equal(await client.sync(), true);
});

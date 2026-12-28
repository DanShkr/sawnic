import { test } from "node:test";
import assert from "node:assert/strict";
import { mkdtemp, rm, writeFile, readFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import path from "node:path";
import { Downloads } from "./offline.mjs";
import { Navidrome } from "./navidrome.mjs";

async function setup(t) {
	const root = await mkdtemp(path.join(tmpdir(), "sawnic-catalog-"));
	t.after(() => rm(root, { recursive: true, force: true }));
	const state = { count: 1001, calls: [], stars: [], scan: false };
	state.start = async (user = "test", remember = true) => {
		const client = new Navidrome({
			server: "https://example.test",
			user,
			password: "test-secret",
		});
		client.call = async (route, args) => {
			state.calls.push(route);
			if (state.error) throw Error(state.error);
			if (route === "getScanStatus")
				return { scanStatus: { count: state.count, scanning: state.scan } };
			if (route === "getAlbumList2") return { albumList2: {} };
			if (route === "getStarred2")
				return { starred2: { song: state.stars.map((id) => ({ id })) } };
			if (route === "search3") {
				if (state.failPage && args.songOffset) throw Error("offline");
				const end = Math.min(state.count, args.songOffset + args.songCount);
				const song = [];
				for (let i = args.songOffset; i < end; i++)
					song.push({ id: String(i), title: "Test " + i });
				return { searchResult3: { song } };
			}
			return {};
		};
		const store = new Downloads(root, client, remember);
		await store.open();
		return store;
	};
	const cold = await state.start();
	assert.equal((await cold.library()).tracks.length, 1001);
	assert.equal(state.calls.filter((x) => x === "search3").length, 4);
	state.calls = [];
	return state;
}

test("Restored library opens without any network request and skips unchanged song pages", async (t) => {
	const s = await setup(t);
	const warm = await s.start();
	const snapshot = await warm.library();
	assert.deepEqual(s.calls, []);
	assert.equal(snapshot.tracks.length, 1001);
	s.stars = ["5"];
	const fresh = await warm.library(true);
	assert.deepEqual(fresh.favIds, ["5"]);
	warm.client.lastLoad = 0;
	await warm.library(true);
	assert.ok(!s.calls.includes("search3"));
	assert.equal((await (await s.start()).library()).favIds[0], "5");
});
test("Do not replace a complete catalog with a running scan or a failed page", async (t) => {
	const s = await setup(t);
	const store = await s.start();
	await store.library();
	s.count++;
	s.scan = true;
	assert.equal(await store.library(true), null);
	assert.ok(!s.calls.includes("search3"));
	s.scan = false;
	s.failPage = true;
	await assert.rejects(store.library(true), /offline/);
	s.calls = [];
	s.failPage = false;
	const next = await s.start();
	assert.equal((await next.library()).tracks.length, 1001);
	assert.deepEqual(s.calls, []);
	assert.equal((await next.library(true)).tracks.length, 1002);
	assert.equal((await (await s.start()).library()).tracks.length, 1002);
});
test("Reject a corrupt snapshot, isolate profiles and forget the cache on logout", async (t) => {
	const s = await setup(t);
	s.error = "login";
	await assert.rejects((await s.start("other")).library(), /login/);
	const warm = await s.start();
	assert.ok(!(await readFile(warm.cacheFile, "utf8")).includes("test-secret"));
	await writeFile(warm.cacheFile, "{broken");
	s.error = "";
	s.calls = [];
	await warm.library();
	assert.ok(s.calls.includes("search3"));
	await warm.remember(false);
	s.error = "offline";
	await assert.rejects((await s.start()).library(), /offline/);
});
test("Failed startup refresh can retry without reloading pages or losing downloaded-only rows", async (t) => {
	const s = await setup(t);
	const warm = await s.start();
	warm.available.set("download", { track: { remote: "download" } });
	assert.equal((await warm.library()).tracks.at(-1).remote, "download");
	s.error = "offline";
	await assert.rejects(warm.library(true), /offline/);
	s.error = "";
	s.stars = ["22"];
	const update = await warm.library(true);
	assert.deepEqual(update.favIds, ["22"]);
	assert.equal(update.tracks.filter((t) => t.remote === "download").length, 1);
	assert.equal((await (await s.start()).library()).tracks.length, 1001);
	assert.ok(!s.calls.includes("search3"));
});
test("A session without remember sign-in neither restores nor saves a catalog", async (t) => {
	const s = await setup(t);
	const temp = await s.start("guest", false);
	await temp.library();
	await assert.rejects(readFile(temp.cacheFile), { code: "ENOENT" });
	s.calls = [];
	await (await s.start("test", false)).library();
	assert.ok(s.calls.includes("search3"));
});

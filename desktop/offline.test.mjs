import { test } from "node:test";
import assert from "node:assert/strict";
import { tmpdir } from "node:os";
import { mkdtemp, rm } from "node:fs/promises";
import path from "node:path";
import { Downloads } from "./offline.mjs";
test("Downloads survive a restart and honor ranges, isolation and removal", async (t) => {
	const root = await mkdtemp(path.join(tmpdir(), "sawnic-files-"));
	t.after(() => rm(root, { recursive: true, force: true }));
	const track = { remote: "../track", name: "Sample" };
	const client = {
		account: { user: "u", server: "https://example.test" },
		load: async () => ({ tracks: [track] }),
		media: async () =>
			new Response("0123456789", { headers: { "Content-Type": "audio/mpeg" } }),
	};
	let store = new Downloads(root, client);
	await store.open();
	await store.library();
	await store.change(track.remote, true);
	client.load = client.media = async () => {
		throw Error("offline");
	};
	store = new Downloads(root, client);
	await store.open();
	assert.deepEqual((await store.library()).tracks, [track]);
	const range = (value) =>
		store.media(
			new Request("sawnic://stream/?id=..%2Ftrack", {
				headers: { range: value },
			}),
		);
	assert.equal(await (await range("bytes=3-5")).text(), "345");
	assert.equal(await (await range("bytes=-2")).text(), "89");
	assert.equal((await range("bytes=100-")).status, 416);
	const other = new Downloads(root, {
		...client,
		account: { ...client.account, user: "another" },
	});
	await other.open();
	assert.equal(other.available.size, 0);
	await store.change(track.remote, false);
	await assert.rejects(store.library(), /offline/);
});

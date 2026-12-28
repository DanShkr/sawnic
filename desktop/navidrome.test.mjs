import { test } from "node:test";
import assert from "node:assert/strict";
import { Navidrome, normalize } from "./navidrome.mjs";
const account = {
	server: "https://music.example.org/base/",
	user: "listener",
	password: "test-password",
};
test("Только HTTPS или локальный сервер, без пересылки учётных данных через редирект", async () => {
	assert.throws(() => normalize({ ...account, server: "http://example.org" }));
	assert.throws(() =>
		normalize({ ...account, server: "https://me:password@example.org" }),
	);
	const client = new Navidrome(account, (url, opts) => {
		assert.equal(url, "https://music.example.org/base/rest/ping.view");
		assert.equal(opts.redirect, "error");
		assert.equal(opts.method, "POST");
		assert.equal(opts.body.get("u"), account.user);
		assert.ok(!opts.body.toString().includes(account.password));
		assert.ok(opts.body.get("s") && opts.body.get("t"));
		return Response.json({
			"subsonic-response": { status: "failed", error: { code: 40 } },
		});
	});
	await assert.rejects(client.call("ping"), /login/);
});
test("Загрузка всех страниц, в том числе когда сервер уменьшает размер порции", async () => {
	const client = new Navidrome(account);
	const pages = [];
	client.call = async (name, args) => {
		if (name === "search3") {
			pages.push(args.songOffset);
			return {
				searchResult3: {
					song: [{ id: "one" }, { id: "two" }].slice(
						args.songOffset,
						args.songOffset + 1,
					),
				},
			};
		}
		if (name === "getStarred2") return { starred2: { song: [{ id: "one" }] } };
		if (name === "getPlaylists") throw new Error("api");
		return {};
	};
	const d = await client.load();
	assert.deepEqual(pages, [0, 1, 2]);
	assert.deepEqual(
		d.tracks.map((t) => t.remote),
		["one", "two"],
	);
	assert.deepEqual(d.favIds, ["one"]);
	assert.deepEqual(d.playlists, []);
	assert.equal(JSON.stringify(d).includes(account.password), false);
});
test("Запросы диапазонов для перемотки и фильтрация заголовков ответа", async () => {
	const client = new Navidrome(account, (url, options) => {
		assert.equal(new URL(url).searchParams.get("id"), "one");
		assert.equal(options.headers.Range, "bytes=2-4");
		return new Response("123", {
			status: 206,
			headers: {
				"Content-Type": "audio/flac",
				"Content-Range": "bytes 2-4/10",
				"Set-Cookie": "private=1",
			},
		});
	});
	const r = await client.media(
		new Request("sawnic://stream/?id=one", { headers: { Range: "bytes=2-4" } }),
	);
	assert.equal(r.status, 206);
	assert.equal(r.headers.get("Content-Range"), "bytes 2-4/10");
	assert.equal(r.headers.get("Set-Cookie"), null);
	assert.equal(await r.text(), "123");
});
test("Ответ с HTML вместо обложки отклоняется", async () => {
	const client = new Navidrome(
		account,
		() => new Response("error", { headers: { "content-type": "text/html" } }),
	);
	assert.equal(
		(await client.media(new Request("sawnic://cover/?id=one"))).status,
		404,
	);
});

import { test } from "node:test";
import assert from "node:assert/strict";
import { createServer } from "node:net";
import { once } from "node:events";
import { mkdtempSync, readFileSync, rmSync } from "node:fs";
import { join } from "node:path";
import { tmpdir } from "node:os";
import {
	DiscordPresence,
	frame,
	validAppId,
	socketPaths,
	activity,
} from "./discord.mjs";
import { startupManager } from "./startup.mjs";

test("XDG startup writes a quoted command and removes it when disabled", (t) => {
	const dir = mkdtempSync(join(tmpdir(), "sawn-login-"));
	t.after(() => rmSync(dir, { recursive: true, force: true }));
	const manager = startupManager(
		{ isPackaged: false, getAppPath: () => "/home/example/Sawn Music" },
		{
			platform: "linux",
			env: { XDG_CONFIG_HOME: dir },
			execPath: "/opt/Test Path/electron",
		},
	);
	assert.equal(manager.enabled(), false);
	manager.set(true);
	assert.equal(manager.enabled(), true);
	const file = join(dir, "autostart", "sawn-music.desktop");
	assert.match(
		readFileSync(file, "utf8"),
		/Exec="\/opt\/Test Path\/electron" "--class=sawn-music" "\/home\/example\/Sawn Music" "--autostart"/,
	);
	manager.set(false);
	assert.equal(manager.enabled(), false);
});
test("Packaged Windows startup registers the current executable", () => {
	let registration;
	const manager = startupManager(
		{
			isPackaged: true,
			setLoginItemSettings: (options) => (registration = options),
			getLoginItemSettings: () => registration,
		},
		{ platform: "win32", execPath: "Sawn Music.exe" },
	);
	manager.set(true);
	assert.deepEqual(registration, {
		openAtLogin: true,
		path: "Sawn Music.exe",
		args: ["--autostart"],
	});
	manager.set(false);
	assert.equal(manager.enabled(), false);
});
test("Discord publishes only playback information, excluding any library URLs", () => {
	assert.ok(validAppId("1234567890123456789"));
	assert.equal(validAppId("wrong-id"), false);
	assert.equal(socketPaths("win32")[0], "\\\\.\\pipe\\discord-ipc-0");
	const playing = activity({
		title: "Sound",
		artist: "Singer",
		duration: 30,
		start: 10000,
		url: "https://example.org/private",
		user: "secret",
	});
	assert.deepEqual(playing, {
		type: 2,
		details: "Sound",
		state: "Singer",
		timestamps: { start: 10, end: 40 },
	});
	assert.equal(activity(null), null);
});
test(
	"Local IPC handles fragmented READY, ping, updates, pause and disconnect",
	{ timeout: 5000 },
	async (t) => {
		const dir = mkdtempSync(join(tmpdir(), "sawn-ipc-"));
		const address =
			process.platform === "win32"
				? "\\\\.\\pipe\\sawn-test-" + process.pid
				: join(dir, "mock");
		const server = createServer();
		const statuses = [];
		const rpc = new DiscordPresence(
			(status) => statuses.push(status),
			[address],
		);
		let peer;
		t.after(() => {
			rpc.disconnect();
			peer?.destroy();
			server.close();
			rmSync(dir, { recursive: true, force: true });
		});
		server.listen(address);
		await once(server, "listening");
		const connected = once(server, "connection");
		rpc.configure("1234567890123456789");
		[peer] = await connected;
		const read = async () => {
			const [buf] = await once(peer, "data");
			return {
				op: buf.readUInt32LE(0),
				msg: JSON.parse(buf.toString("utf8", 8, 8 + buf.readUInt32LE(4))),
			};
		};
		const hello = await read();
		assert.deepEqual(hello, {
			op: 0,
			msg: { v: 1, client_id: "1234567890123456789" },
		});
		const ready = frame(1, { evt: "READY" });
		peer.write(ready.subarray(0, 5));
		setTimeout(
			() =>
				peer.write(Buffer.concat([ready.subarray(5), frame(3, { ping: 1 })])),
			20,
		);
		assert.deepEqual(await read(), { op: 4, msg: { ping: 1 } });
		rpc.update({ title: "Song", artist: "Artist" });
		const event = await read();
		assert.equal(event.msg.cmd, "SET_ACTIVITY");
		assert.equal(event.msg.args.activity.details, "Song");
		peer.write(frame(1, { cmd: "SET_ACTIVITY", nonce: event.msg.nonce }));
		await new Promise((resolve) => setTimeout(resolve, 25));
		assert.equal(rpc.status, "sharing");
		rpc.update(null);
		assert.equal((await read()).msg.args.activity, null);
		rpc.disconnect();
		assert.equal(rpc.status, "off");
	},
);

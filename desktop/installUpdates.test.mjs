import { test } from "node:test";
import assert from "node:assert/strict";
import { installationManager } from "./installUpdates.mjs";
import { EventEmitter } from "node:events";

test("install on quit requires consent, a matching version and a checksummed release", async () => {
	const updater = new EventEmitter();
	let downloads = 0;
	const file = {
		url: "Sawnic-0.4.3-Setup-x64.exe",
		sha512: Buffer.alloc(64).toString("base64"),
	};
	updater.checkForUpdates = async () => ({
		isUpdateAvailable: true,
		updateInfo: { version: "0.4.3", files: [file] },
	});
	updater.downloadUpdate = async () => downloads++;
	const states = [];
	const installer = installationManager(updater, (s) => states.push(s));
	await installer.offer("v0.4.4");
	assert.equal(downloads, 0);
	installer.enable(true);
	await installer.offer("v0.4.4");
	assert.equal(states.at(-1), "failed");
	assert.equal(downloads, 0);
	await installer.offer("v0.4.3");
	assert.equal(downloads, 1);
	assert.equal(states.at(-1), "ready");
	assert.equal(updater.autoInstallOnAppQuit, true);
	installer.enable(false);
	assert.equal(updater.autoInstallOnAppQuit, false);
	file.sha512 = "";
	installer.enable(true);
	await installer.offer("v0.4.3");
	assert.equal(downloads, 1);
	assert.equal(states.at(-1), "failed");
});

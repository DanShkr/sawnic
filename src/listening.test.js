import { test } from "node:test";
import assert from "node:assert/strict";
import { listenState, recordProgress } from "./listening.js";
test("seeking is not listening and a resumed song is not counted twice", () => {
	const state = listenState();
	const at = (currentTime, seeking = false) =>
		recordProgress(state, { currentTime, seeking }, 120);
	at(0);
	at(15);
	at(90, true);
	assert.equal(at(91), false);
	at(20, true);
	at(20);
	assert.equal(at(65), true);
	assert.equal(at(80), false);
	const restored = listenState(state);
	assert.equal(recordProgress(restored, { currentTime: 81 }, 120), false);
});
test("long tracks reach the threshold at four minutes of playback", () => {
	const state = listenState();
	recordProgress(state, { currentTime: 0 }, 1200);
	assert.equal(recordProgress(state, { currentTime: 239 }, 1200), false);
	assert.equal(recordProgress(state, { currentTime: 240 }, 1200), true);
});

import { test } from "node:test";
import assert from "node:assert/strict";
import {
	bands,
	presets,
	validBands,
	headroom,
	transitionLength,
	remaining,
} from "./sound.js";

test("EQ presets and persisted gains stay within the slider range", () => {
	assert.equal(bands.length, 6);
	for (const values of Object.values(presets))
		assert.equal(validBands(values), values);
	assert.equal(validBands([1, 1]), presets.flat);
	assert.equal(validBands([12, 0, 0, 0, 0, 13]), presets.flat);
	assert.equal(headroom(presets.flat), 1);
	assert.ok(Math.abs(headroom(presets.bass) - 0.501) < 0.001);
});
test("Disabled transitions and paused, ended or seeking players never overlap", () => {
	const a = { duration: 200, playbackRate: 1 };
	assert.equal(transitionLength(0, a, 200, 1), 0);
	for (const key of ["ended", "paused", "seeking"])
		assert.equal(transitionLength(3, { ...a, [key]: true }, 200, 1), 0);
	assert.equal(transitionLength(3, { ...a, duration: NaN }, 200, 1), 0);
});
test("Transitions account for both playback speeds and preserve short songs", () => {
	const a = { duration: 60, playbackRate: 2, currentTime: 52 };
	assert.equal(remaining(a), 4);
	assert.equal(transitionLength(12, a, 180, 1), 10);
	assert.equal(transitionLength(12, a, 6, 2), 1);
	assert.equal(transitionLength(5, a, 120, 1), 5);
});

import { test } from "node:test";
import assert from "node:assert/strict";
import {
	library,
	albums,
	artists,
	favs,
	recent,
	initialLists,
	mixes,
	recommend,
} from "./library.js";

test("Идентификаторы треков и обложек соответствуют библиотеке", () => {
	library.forEach((track, index) => {
		assert.equal(track.id, index);
		assert.equal(library[track.art].album, track.album);
		assert.equal(library[track.art].artist, track.artist);
	});
	for (const ids of [
		albums,
		artists,
		favs,
		recent,
		...initialLists.map((l) => l.ids),
		...mixes.map((m) => m.ids),
	]) {
		for (const id of ids) assert.ok(library[id]);
	}
});
test("Новые рекомендации исключают избранное, прослушанное и локальные файлы", () => {
	const ids = recommend(1, [...favs, library.length], recent);
	assert.equal(ids.length, 12);
	assert.equal(new Set(ids).size, ids.length);
	assert.ok(
		ids.every(
			(id) => library[id] && !favs.includes(id) && !recent.includes(id),
		),
	);
});
test("Топ отсортирован по прослушиваниям", () => {
	const ids = recommend(2, [], []);
	for (let i = 1; i < ids.length; i++)
		assert.ok(library[ids[i - 1]].plays >= library[ids[i]].plays);
});

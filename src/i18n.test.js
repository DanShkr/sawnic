import { test } from "node:test";
import assert from "node:assert/strict";
import { messages, createLocale, languages } from "./i18n.js";
import { makeMix, catalog } from "./library.js";
test("English is the default even on a Russian system, explicit language takes precedence", () => {
	for (const value of [undefined, null, "", "fr", "constructor"])
		assert.equal(createLocale(value).language, "en");
	assert.equal(createLocale("ru").ui.settings, "Настройки");
});
test("Translations have matching keys and placeholders", () => {
	for (const language of Object.keys(languages)) {
		const dict = messages[language];
		assert.deepEqual(Object.keys(dict).sort(), Object.keys(messages.en).sort());
		for (const [key, value] of Object.entries(messages.en)) {
			if (typeof value === "string") {
				assert.ok(dict[key].trim());
				const tokens = (s) => (s.match(/\{\w+\}/g) || []).sort();
				assert.deepEqual(tokens(value), tokens(dict[key]));
			} else {
				for (const category of new Intl.PluralRules(language).resolvedOptions()
					.pluralCategories)
					assert.ok(dict[key][category]);
			}
		}
	}
});
test("Localized counts and user-provided track names", () => {
	const ru = createLocale("ru"),
		en = createLocale("en");
	assert.equal(en.quantity("trackCount", 20460), "20,460 tracks");
	assert.equal(en.quantity("albumCount", 1), "1 album");
	assert.deepEqual(
		[1, 2, 11, 21].map((n) => ru.quantity("trackCount", n)),
		["1 трек", "2 трека", "11 треков", "21 трек"],
	);
	assert.equal(
		en.format("playItem", { name: "Любимая $& {name}" }),
		"Play Любимая $& {name}",
	);
});
test("Mix labels resolve in both languages without regenerating the queue", () => {
	const data = catalog({
		tracks: [
			{ remote: "1", plays: 2 },
			{ remote: "2", plays: 0 },
		],
	});
	for (let kind = 0; kind < 4; kind++) {
		const m = makeMix(data, kind, [], []);
		for (const d of Object.values(messages))
			assert.ok(d[m.nameKey] && d[m.descKey]);
	}
});

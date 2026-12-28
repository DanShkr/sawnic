import test from "node:test";
import assert from "node:assert/strict";
import { themes, accents, palette } from "./appearance.js";
import en from "./locales/en.js";
import ru from "./locales/ru.js";

function contrast(a, b) {
	function y(hex) {
		const [r, g, b] = hex
			.slice(1)
			.match(/../g)
			.map((v) => {
				const n = parseInt(v, 16) / 255;
				return n <= 0.04045 ? n / 12.92 : ((n + 0.055) / 1.055) ** 2.4;
			});
		return r * 0.2126 + g * 0.7152 + b * 0.0722 + 0.05;
	}
	return Math.max(y(a) / y(b), y(b) / y(a));
}

test("Theme and accent labels, surfaces and selected states work together", () => {
	const surfaces = {
		dark: "#28282b",
		oled: "#161616",
		light: "#eeedf0",
		linen: "#efe6d9",
	};
	for (const theme of themes)
		for (const accent of Object.keys(accents)) {
			for (const locale of [en, ru]) assert.ok(locale[theme] && locale[accent]);
			const { color, active } = palette(theme, accent);
			assert.ok(contrast(active, surfaces[theme]) >= 4.5, theme + " " + accent);
			assert.ok(contrast(color, "#15151a") >= 4.5);
			assert.ok(contrast(color, "#141317") >= 3);
		}
	assert.deepEqual(
		palette("invalid", "constructor"),
		palette("dark", "orange"),
	);
});

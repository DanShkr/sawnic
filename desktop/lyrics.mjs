function timedLines(text) {
	const lines = [];
	const shift = Number(text.match(/\[offset:([+-]?\d+)\]/i)?.[1]) || 0;
	for (const raw of text.split(/\r?\n/)) {
		const stamps = [...raw.matchAll(/\[(\d+):(\d{2})(?:[.:](\d{1,3}))?\]/g)];
		const value = raw
			.slice(stamps.at(-1)?.index + stamps.at(-1)?.[0].length || 0)
			.trim();
		for (const [, m, s, f = ""] of stamps)
			lines.push({
				value,
				start: Math.max(
					0,
					Number(m) * 60000 +
						Number(s) * 1000 +
						Number(f.padEnd(3, "0")) -
						shift,
				),
			});
	}
	return lines.sort((a, b) => a.start - b.start);
}
export function normalizeLyrics(items = []) {
	const choices = [];
	for (const item of items || []) {
		const source = Array.isArray(item.line) ? item.line : [];
		const text = source
			.map((l) => l.value || "")
			.join("\n")
			.trim();
		if (!text) continue;
		const offset = Number(item.offset) || 0;
		let lines = [];
		if (item.synced !== false && source.some((l) => Number.isFinite(l.start))) {
			lines = source
				.filter((l) => Number.isFinite(l.start))
				.map((l) => ({
					value: l.value || "",
					start: Math.max(0, l.start - offset),
					end: Number.isFinite(l.end) ? l.end - offset : null,
				}))
				.sort((a, b) => a.start - b.start);
		} else lines = timedLines(text);
		const synced = lines.some((l) => l.value);
		if (!synced) lines = text.split(/\r?\n/).map((value) => ({ value }));
		choices.push({ synced, lines, lang: item.lang });
	}
	return choices.find((c) => c.synced) || choices[0] || null;
}

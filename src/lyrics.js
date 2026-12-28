export function activeLine(lines, ms) {
	let lo = 0,
		hi = lines.length;
	while (lo < hi) {
		const mid = (lo + hi) >> 1;
		if (lines[mid].start <= ms) lo = mid + 1;
		else hi = mid;
	}
	const line = lines[lo - 1];
	return line?.end != null && ms >= line.end ? -1 : lo - 1;
}

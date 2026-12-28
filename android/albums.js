export function moreAlbums(db, record) {
	const artist = record.albumArtist || record.artist;
	return db.albums.filter((id) => {
		const t = db.library[id];
		return (
			t.albumKey !== record.albumKey && (t.albumArtist || t.artist) === artist
		);
	});
}

export function shuffled(ids) {
	const order = ids.slice();
	for (let i = order.length - 1; i > 0; i--) {
		const j = Math.floor(Math.random() * (i + 1));
		[order[j], order[i]] = [order[i], order[j]];
	}
	return order;
}

export function duration(ids, tracks, lang) {
	const seconds = ids.reduce((n, id) => n + tracks[id].seconds, 0);
	if (!seconds) return "";
	const minutes = Math.floor(seconds / 60);
	return new Intl.NumberFormat(lang, {
		style: "unit",
		unit: minutes ? "minute" : "second",
		unitDisplay: "long",
	}).format(minutes || Math.round(seconds));
}

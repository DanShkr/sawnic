// Fictional music metadata. The preview has no remote dependencies.
const records = [
	[
		"Solar Echoes",
		"Solstice",
		"Miro Lane",
		"Электроника",
		"Arid Light",
		"Our Horizon",
	],
	[
		"In the Quiet",
		"Stay Close",
		"Ellis Grey",
		"Соул",
		"This Time",
		"Late Bloom",
	],
	["Ultramarine", "Dissolve", "Onda", "Электроника", "La Mare", "Aquamarine"],
	["Mono", "In Motion", "Mønt", "Инди", "Drawing Lines", "Curve"],
	["Red Shift", "Velvet", "Noa Rey", "Инди", "All Yours", "Slow Burn"],
	[
		"Somewhere",
		"Desert Drive",
		"April Park",
		"Инди",
		"Heat Haze",
		"Goodbye June",
	],
	[
		"Soft Machines",
		"Glass Garden",
		"Veya",
		"Электроника",
		"Opaline",
		"Soft Machines",
	],
	["North", "Pinewood", "Fjordline", "Эмбиент", "Sleepwalker", "The Shore"],
	["Airborne", "Breathe In", "Yuki Rose", "Поп", "After Rain", "Between Us"],
	[
		"After Hours",
		"Night Ride",
		"Neon Lake",
		"Синтвейв",
		"Drive On",
		"Fast Lane",
	],
	["Lemon High", "Daylight", "Sonny Vale", "Соул", "Bitter Sun", "Too Late"],
	["Pale Orbit", "Gravity", "Orion Tape", "Эмбиент", "Europa", "Far Away"],
	["Wild", "Run With Me", "White Pines", "Инди", "Sundown", "Mustang"],
	[
		"Transit",
		"Flight Mode",
		"Forty West",
		"Электроника",
		"Crossroads",
		"Small Hours",
	],
	[
		"Night District",
		"Tokyo Rain",
		"Sora Blue",
		"Синтвейв",
		"Night Market",
		"Highway 2",
	],
	[
		"Slow Seasons",
		"Wildflowers",
		"Lumi Wells",
		"Поп",
		"Spring Again",
		"Wander",
	],
];
export const library = records
	.flatMap(([album, title, artist, genre, a, b], art) =>
		[title, a, b].map((name, i) => ({
			name,
			album,
			artist,
			art,
			genre,
			id: art + i * 16,
			year: 2026 - ((art * 7) % 11),
			seconds: art === 9 && !i ? 247 : 166 + ((art * 31 + i * 25) % 154),
			plays: 5 + ((art * 19 + i * 7) % 105),
		})),
	)
	.sort((a, b) => a.id - b.id);
export const favs = [9, 4, 2, 7, 6, 5, 1, 3, 11, 13, 12, 8];
export const albums = [8, 13, 12, 6, 14, 15, 0, 2, 5, 11, 3, 4, 9, 10, 7, 1];
export const artists = [1, 4, 10, 8, 0, 12, 6, 7, 9, 5, 2, 11, 14, 3, 15, 13];
export const recent = [9, 3, 15, 4, 2, 11, 5, 18, 17, 14, 16, 20, 7, 10];
export const initialLists = [
	{
		title: "Ночной город",
		ids: [14, 9, 2, 6, 17, 18, 23, 4, 8, 11, 30, 31, 34, 41, 20, 1, 0, 3],
	},
	{ title: "В фокусе", ids: [11, 7, 2, 3, 6, 13, 18, 22, 25, 30, 10, 12] },
	{ title: "В дорогу", ids: [5, 9, 10, 3, 11, 14, 12, 4, 15, 0] },
	{ title: "Спокойное утро", ids: [15, 7, 12, 1, 3, 8, 4, 20, 2] },
];
export const mixes = [
	{
		name: "Твой микс",
		desc: "На основе твоих любимых треков и исполнителей",
		art: [12, 0, 4],
		tone: "#ad4c23",
		ids: [
			0, 12, 4, 13, 8, 14, 9, 3, 15, 11, 7, 1, 6, 5, 2, 10, 20, 27, 24, 17, 22,
			21, 29, 25,
		],
	},
	{
		name: "Открой новое",
		desc: "Музыка из твоих любимых жанров, которую ты ещё не слышал",
		art: [3, 8, 6],
		tone: "#62458c",
		ids: [24, 19, 22, 33, 45, 38, 47, 44, 37, 35, 26, 36],
	},
	{
		name: "На повторе",
		desc: "Треки, к которым ты возвращаешься чаще всего",
		art: [1, 10, 3],
		tone: "#99631f",
		ids: [...library]
			.sort((a, b) => b.plays - a.plays)
			.slice(0, 20)
			.map((t) => t.id),
	},
	{
		name: "После заката",
		desc: "Мягкая электроника и синтвейв для позднего вечера",
		art: [2, 14, 9],
		tone: "#284786",
		ids: [14, 9, 6, 11, 22, 25, 30, 2, 13, 29, 7, 27],
	},
];

// Пересобираем демоподборки по сигналам текущего сеанса.
export function recommend(mixID, liked, history) {
	const seen = new Set(history);
	const weights = new Map();
	for (const [ids, strength] of [
		[liked, 3],
		[history.slice(0, 10), 1],
	]) {
		for (const id of ids) {
			const track = library[id];
			if (!track) continue;
			weights.set(track.genre, (weights.get(track.genre) || 0) + strength);
		}
	}
	if (mixID === 2) return mixes[2].ids;
	const pool = library.filter((t) => {
		if (mixID === 1) return !seen.has(t.id) && !liked.includes(t.id);
		if (mixID === 3)
			return ["Эмбиент", "Электроника", "Синтвейв"].includes(t.genre);
		return true;
	});
	return pool
		.map((t) => ({
			id: t.id,
			score:
				(weights.get(t.genre) || 0) +
				Math.random() * 14 +
				(liked.includes(t.id) ? 6 : 0) -
				(seen.has(t.id) ? 4 : 0),
		}))
		.sort((a, b) => b.score - a.score)
		.slice(0, mixes[mixID].ids.length)
		.map((x) => x.id);
}

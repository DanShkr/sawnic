import { useEffect, useMemo, useRef, useState, useLayoutEffect } from "react";
import {
	Sun,
	Moon,
	Check,
	Search,
	ListFilter,
	Shuffle,
	MicVocal,
} from "lucide-react";
import { useLocale } from "./locale";
import { albumIndex, albumResults, albumOrders } from "./albums";
import { activeLine } from "./lyrics";

function preference(key, values, fallback) {
	try {
		const value = localStorage.getItem("sawn." + key);
		if (values.includes(value)) return value;
	} catch {}
	return fallback;
}
function save(key, value) {
	try {
		localStorage.setItem("sawn." + key, value);
	} catch {}
}
const accents = {
	orange: ["#ff7238", "#bb400a"],
	rose: ["#ff789b", "#b51a56"],
	purple: ["#b79aff", "#6f3ccc"],
	blue: ["#69adff", "#1364c5"],
	teal: ["#52cfcd", "#037976"],
	green: ["#5fda91", "#007b48"],
};
const themes = ["dark", "light"];
function applyTheme(theme, color) {
	const root = document.documentElement;
	root.dataset.theme = theme;
	root.style.setProperty("--accent", accents[color][0]);
	root.style.setProperty("--active", accents[color][Number(theme === "light")]);
}
const initialTheme = () => preference("theme", themes, "dark");
const initialColor = () => preference("accent", Object.keys(accents), "orange");
applyTheme(initialTheme(), initialColor());
export function Appearance() {
	const { ui } = useLocale();
	const [theme, setTheme] = useState(initialTheme);
	const [accent, setAccent] = useState(initialColor);
	useLayoutEffect(() => {
		applyTheme(theme, accent);
		save("theme", theme);
		save("accent", accent);
	}, [theme, accent]);
	return (
		<div className="appearance">
			<div role="group" aria-label={ui.theme} className="themes">
				{themes.map((t) => (
					<button
						key={t}
						aria-pressed={t === theme}
						onClick={() => setTheme(t)}
					>
						{t === "dark" ? <Moon size={16} /> : <Sun size={16} />}
						{ui[t]}
					</button>
				))}
			</div>
			<div className="swatchLabel">{ui.accent}</div>
			<div className="swatches" role="group" aria-label={ui.accent}>
				{Object.entries(accents).map(([name, [color]]) => (
					<button
						key={name}
						title={ui[name]}
						aria-label={ui[name]}
						style={{ background: color }}
						aria-pressed={name === accent}
						onClick={() => setAccent(name)}
					>
						{name === accent && <Check size={18} />}
					</button>
				))}
			</div>
		</div>
	);
}
export function useAlbumFilter(data, history, reset, enabled) {
	const { ui } = useLocale();
	const [filter, setFilter] = useState(() => ({
		order: preference("albums", albumOrders, "new"),
		genre: "",
		ascending: preference("year", ["up", "down"], "down") === "up",
		search: "",
		seed: 0,
	}));
	const index = useMemo(() => albumIndex(data), [data]);
	const random = useMemo(
		() =>
			filter.order === "random"
				? new Map(data.albums.map((id) => [id, Math.random()]))
				: null,
		[data, filter.order, filter.seed],
	);
	const ids = useMemo(
		() => (enabled ? albumResults(data, index, filter, history, random) : []),
		[data, index, filter, history, random, enabled],
	);
	function change(patch) {
		if (patch.order) save("albums", patch.order);
		if ("ascending" in patch) save("year", patch.ascending ? "up" : "down");
		setFilter((f) => ({ ...f, ...patch }));
		reset();
	}
	const controls = (
		<div className="albumFilters">
			<label>
				<ListFilter size={16} />
				<select
					aria-label={ui.albumFilter}
					value={filter.order}
					onChange={(e) => change({ order: e.target.value })}
				>
					{albumOrders.map((id) => (
						<option key={id} value={id}>
							{ui[id]}
						</option>
					))}
				</select>
			</label>
			{filter.order === "releaseYear" && (
				<label>
					<select
						aria-label={ui.yearOrder}
						value={filter.ascending ? "up" : "down"}
						onChange={(e) => change({ ascending: e.target.value === "up" })}
					>
						<option value="down">{ui.newer}</option>
						<option value="up">{ui.older}</option>
					</select>
				</label>
			)}
			{filter.order === "byGenre" && (
				<label>
					<select
						aria-label={ui.genres}
						value={filter.genre}
						onChange={(e) => change({ genre: e.target.value })}
					>
						<option value="">{ui.allGenres}</option>
						{index.genres.map((g) => (
							<option key={g}>{g}</option>
						))}
					</select>
				</label>
			)}
			{filter.order === "random" && (
				<button
					className="icon"
					aria-label={ui.shuffle}
					onClick={() => change({ seed: filter.seed + 1 })}
				>
					<Shuffle size={18} />
				</button>
			)}
			<label>
				<Search size={16} />
				<input
					aria-label={ui.searchAlbums}
					type="search"
					value={filter.search}
					placeholder={ui.searchAlbums}
					onChange={(e) => change({ search: e.target.value })}
				/>
			</label>
		</div>
	);
	return { ids, controls };
}
export function Lyrics({ track, elapsed, jump }) {
	const { ui } = useLocale();
	const [state, setState] = useState({ loading: true });
	const [retry, setRetry] = useState(0);
	const [follow, setFollow] = useState(true);
	const box = useRef(null);
	useEffect(() => {
		let active = true;
		setState({ loading: true });
		window.sawnic
			.lyrics(track.remote, track.artist, track.name)
			.then((lyrics) => {
				if (active) setState({ lyrics });
			})
			.catch(() => {
				if (active) setState({ error: true });
			});
		return () => {
			active = false;
		};
	}, [track.remote, retry]);
	const { lyrics } = state;
	const current = lyrics?.synced
		? activeLine(lyrics.lines, elapsed * 1000)
		: -1;
	useEffect(() => {
		if (!follow || current < 0) return;
		const el = box.current?.children[current];
		if (el)
			el.scrollIntoView({
				block: "center",
				behavior: matchMedia("(prefers-reduced-motion: reduce)").matches
					? "instant"
					: "smooth",
			});
	}, [current, follow]);
	return (
		<div className="lyrics">
			<div className="lyricInfo">
				<MicVocal size={20} />
				<div className="meta">
					<strong>{track.name}</strong>
					<small>{track.artist}</small>
				</div>
			</div>
			{state.loading ? (
				<p>{ui.loadingLyrics}</p>
			) : state.error ? (
				<>
					<p>{ui.lyricsError}</p>
					<button className="primary" onClick={() => setRetry(retry + 1)}>
						{ui.retry}
					</button>
				</>
			) : !lyrics ? (
				<p>{ui.noLyrics}</p>
			) : (
				<>
					<div
						className={"lines " + (lyrics.synced ? "timed" : "")}
						ref={box}
						onWheel={() => setFollow(false)}
						onTouchMove={() => setFollow(false)}
					>
						{lyrics.lines.map((l, i) =>
							lyrics.synced ? (
								<button
									key={i}
									aria-current={current === i}
									onClick={() => {
										jump(l.start / 1000);
										setFollow(true);
									}}
								>
									{l.value || "♪"}
								</button>
							) : (
								<div key={i}>{l.value || " "}</div>
							),
						)}
					</div>
					{lyrics.synced && !follow && (
						<button className="primary follow" onClick={() => setFollow(true)}>
							{ui.followLyrics}
						</button>
					)}
				</>
			)}
		</div>
	);
}

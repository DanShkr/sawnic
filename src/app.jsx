import {
	trackPlayback,
	updateTrackPlayback,
	playbackTiming,
} from "./playback.js";
import { UpdatesProvider } from "./updates";
import { usePreference } from "./usePreference";
import { Preferences, PlaybackSettings } from "./preferences";
import { LocaleProvider, useLocale } from "./locale";
import { Brand, Session } from "./session";
import { useContext, createContext, useMemo } from "react";
import { useEffect, useRef, useState } from "react";
import { createRoot } from "react-dom/client";
import {
	House,
	Heart,
	Disc3,
	UsersRound,
	Music2,
	Library,
	History,
	Plus,
	ChevronRight,
	ChevronLeft,
	Settings,
	PanelLeft,
	Search,
	Play,
	Pause,
	SkipForward,
	SkipBack,
	Shuffle,
	Repeat2,
	Repeat1,
	Volume2,
	VolumeX,
	ListMusic,
	Maximize2,
	X,
	RefreshCw,
	Ellipsis,
	AudioLines,
	ListPlus,
	MicVocal,
	Gauge,
	Check,
	Menu,
} from "lucide-react";
import { Lyrics, useAlbumFilter } from "./features";
import { catalog, makeMix } from "./library";
const Catalog = createContext(null);
const nav = [
	["home", House],
	["fav", Heart],
	["albums", Disc3],
	["artists", UsersRound],
	["songs", Music2],
	["genres", Library],
	["recent", History],
];
const sidebarSections = [...nav, ["playlists", ListMusic]];
function TrackLead({ art, number, running }) {
	const Glyph = running ? Pause : Play;
	return (
		<span
			aria-hidden="true"
			className={"trackLead" + (number ? " numbered" : "")}
		>
			{number && <span className="num">{number}</span>}
			<Cover n={art} />
			<span className="trackAction">
				{running && (
					<span className="equalizer">
						<i />
						<i />
						<i />
						<i />
					</span>
				)}
				<Glyph className="trackGlyph" fill="currentColor" size={17} />
			</span>
		</span>
	);
}
const time = (n) =>
	Math.floor(n / 60) + ":" + String(Math.floor(n % 60)).padStart(2, "0");
function shuffle(ids) {
	const a = [...ids];
	for (let i = a.length - 1; i > 0; i--) {
		const j = Math.floor(Math.random() * (i + 1));
		[a[i], a[j]] = [a[j], a[i]];
	}
	return a;
}
function Icon({
	icon: El,
	label,
	onClick,
	size = 20,
	cls = "",
	solid = false,
	...props
}) {
	return (
		<button
			type="button"
			className={"icon " + cls}
			title={label}
			aria-label={label}
			onClick={onClick}
			{...props}
		>
			<El size={size} fill={solid ? "currentColor" : "none"} />
		</button>
	);
}
function Cover({ n, cls = "" }) {
	const [failed, setFailed] = useState(null);

	const source = "sawnic://cover/?id=" + encodeURIComponent(n);
	return (
		<span aria-hidden className={"art " + cls}>
			<Music2 size={20} />
			{n && failed !== n && (
				<img
					alt=""
					loading="lazy"
					decoding="async"
					src={source}
					onError={() => setFailed(n)}
				/>
			)}
		</span>
	);
}
function Title({ children, right }) {
	return (
		<div className="section-title">
			<h2>{children}</h2>
			<div className="row">{right}</div>
		</div>
	);
}
function Shelf({ ids, people, onSelect, onPlay }) {
	const { ui, format } = useLocale();
	const ref = useRef(null);
	const slide = (d) =>
		ref.current.scrollBy({
			left: d * ref.current.clientWidth,
			behavior: "smooth",
		});
	return (
		<section>
			<Title
				right={
					<>
						<button className="subtle" onClick={() => onSelect()}>
							{ui.showAll}
						</button>
						<Icon
							cls="round"
							icon={ChevronLeft}
							size={17}
							label={ui.scrollBack}
							onClick={() => slide(-1)}
						/>
						<Icon
							cls="round"
							icon={ChevronRight}
							size={17}
							label={ui.scrollForward}
							onClick={() => slide(1)}
						/>
					</>
				}
			>
				{people ? ui.artists : ui.albums}
			</Title>
			<div ref={ref} className="shelf">
				{ids.map((id) => (
					<Tile key={id} {...{ people, id, onSelect, onPlay }} />
				))}
			</div>
		</section>
	);
}
function Tile({ people, id, onSelect, onPlay }) {
	const { ui, format } = useLocale();
	const t = useContext(Catalog)[id];
	return (
		<div className={"tile " + (people ? "artist" : "")}>
			<button className="tileMain" onClick={() => onSelect(id)}>
				<Cover n={t.art} />
				<strong>{people ? t.artist : t.album}</strong>
				<small>
					{people ? ui.artist : [t.artist, t.year].filter(Boolean).join(" · ")}
				</small>
			</button>
			<Icon
				cls="pop"
				label={format("playItem", { name: people ? t.artist : t.album })}
				size={19}
				solid
				icon={Play}
				onClick={() => onPlay(id)}
			/>
		</div>
	);
}
function App({ data: initialData, account, logout, setAccount }) {
	const [data, setData] = useState(initialData);
	const [syncError, setSyncError] = useState(false);
	const favRevision = useRef(0);
	const [saving, setSaving] = useState(false);

	const { ui, quantity, format, number } = useLocale();
	const { library, albums, artists, favs, recent, initialLists } = data;
	const [mixes] = useState(() =>
		[0, 1, 2, 3].map((k) => makeMix(data, k, favs, recent)).filter(Boolean),
	);
	const initial = account.user[0].toUpperCase();
	const [limit, setLimit] = useState(100);
	const [queueLimit, setQueueLimit] = useState(80);
	const [loadingList, setLoadingList] = useState(false);
	const pending = useRef(new Set());
	const [compact, setCompact] = useState(false),
		[mobile, setMobile] = useState(false);
	const [trail, setTrail] = useState(["home"]),
		[pos, setPos] = useState(0),
		[query, setQuery] = useState("");
	const [lists, setLists] = useState(initialLists),
		[fav, setFav] = useState(favs),
		[history, setHistory] = useState(recent);
	const [panel, setPanel] = useState(""),
		[menu, setMenu] = useState(null),
		[notice, say] = useState("");
	const all = useMemo(
		() =>
			library.map((t) => {
				if (t.name && t.album && t.artist && t.genre) return t;
				return {
					...t,
					name: t.name || ui.untitled,
					album: t.album || ui.unknownAlbum,
					artist: t.artist || ui.unknownArtist,
					genre: t.genre || ui.unknownGenre,
				};
			}),
		[library, ui],
	);
	const [mixID, setMixID] = useState(0),
		[mixList, setMixList] = useState(mixes);
	const [queue, setQueue] = useState(mixes[0].ids),
		[index, setIndex] = useState(0);
	const [playing, setPlaying] = useState(false),
		[elapsed, setElapsed] = useState(0),
		[volume, setVolume] = useState(72),
		[repeat, setRepeat] = useState(0),
		[random, setRandom] = useState(false);
	const [picked, setPicked] = useState(null),
		[showSpeed, setShowSpeed] = usePreference("showSpeed", false),
		[trackRates, setTrackRates] = usePreference("trackRates", []),
		[dense, setDense] = usePreference("dense", false),
		[hidden, setHidden] = usePreference("hiddenSections", []),
		[duration, setDuration] = useState(0),
		[mp3Fallback, setMp3Fallback] = useState(false);
	const input = useRef(null),
		audio = useRef(null),
		main = useRef(null),
		timer = useRef(),
		lastVolume = useRef(72);
	const page = query ? "search" : trail[pos],
		current = all[queue[index]],
		mix = mixList[mixID];
	const rateKey = JSON.stringify([
		account.server,
		account.user,
		current.remote,
	]);
	const { speed, preservePitch } = useMemo(
		() => trackPlayback(trackRates, rateKey, showSpeed),
		[trackRates, rateKey, showSpeed],
	);
	function changePlayback(patch) {
		setTrackRates((rates) => updateTrackPlayback(rates, rateKey, patch));
	}
	const total = duration || current.seconds;
	const base = useMemo(() => {
		const ids = data.ids;
		const q = query.toLowerCase().trim();
		return {
			fav,
			albums,
			artists,
			songs: ids,
			recent: history,
			new: data.newest,
			recentAlbums: data.recentRecords,
			top: data.top,

			search: q
				? ids.filter((i) =>
						[all[i].name, all[i].artist, all[i].album]
							.join(" ")
							.toLowerCase()
							.includes(q),
					)
				: [],
		};
	}, [data, all, query, fav, history]);
	const albumFilter = useAlbumFilter(
		data,
		history,
		() => {
			setLimit(100);
			main.current.scrollTop = 0;
		},
		page === "albums",
	);
	const [kind, ...parts] = page.split("/"),
		key = parts.join("/");
	const album = kind === "album" || kind === "artist" ? all[key] : null;
	const list = kind === "list" ? lists[key] : null;
	const content = useMemo(
		() =>
			album
				? data.group(album.id, kind === "artist")
				: list
					? list.ids
					: kind === "genre"
						? data.ids.filter((i) => library[i].genre === library[key].genre)
						: kind === "mix"
							? mixList[key].ids
							: page === "albums"
								? albumFilter.ids
								: base[page] || [],
		[page, base, mixList, list, albumFilter.ids],
	);
	const pageTitle = album
		? kind === "artist"
			? album.artist
			: album.album
		: list
			? list.title
			: kind === "genre"
				? all[key].genre
				: kind === "mix"
					? ui[mixList[key].nameKey]
					: page === "search"
						? ui.searchResults
						: ui[page];
	function notify(s) {
		clearTimeout(timer.current);
		say(s);
		timer.current = setTimeout(() => say(""), 2600);
	}
	function close() {
		setMenu(null);
		setPanel("");
		setMobile(false);
	}
	function go(p) {
		if (p === "recent" && !history.length && data.recentRecords.length)
			p = "recentAlbums";
		setLimit(100);
		close();
		setQuery("");
		if (trail[pos] !== p) {
			setTrail([...trail.slice(0, pos + 1), p]);
			setPos(pos + 1);
		}
		main.current.scrollTop = 0;
	}
	function move(d) {
		setLimit(100);
		close();
		if (query) {
			setQuery("");
			return;
		}
		setPos((v) => Math.max(0, Math.min(v + d, trail.length - 1)));
		main.current.scrollTop = 0;
	}
	async function toggleFav(id) {
		if (pending.current.has(id)) return;
		const liked = !fav.includes(id);
		pending.current.add(id);
		try {
			await window.sawnic.star(all[id].remote, liked);
			favRevision.current++;
			setFav((f) => (liked ? [id, ...f] : f.filter((i) => i !== id)));
		} catch {
			notify(ui.favoriteFailed);
		} finally {
			pending.current.delete(id);
		}
	}
	useEffect(() => {
		let active = true;
		setLoadingList(false);
		if (list?.key && !list.loaded) {
			setLoadingList(true);
			window.sawnic
				.playlist(list.key)
				.then((remoteIds) => {
					if (active)
						setLists((prev) =>
							prev.map((l) =>
								l === list
									? { ...l, ids: data.toIds(remoteIds), loaded: true }
									: l,
							),
						);
				})
				.catch(() => {
					if (active) notify(ui.playlistFailed);
				})
				.finally(() => {
					if (active) setLoadingList(false);
				});
		}
		return () => {
			active = false;
		};
	}, [list]);
	useEffect(() => {
		let closed = false,
			busy = false,
			last = 0;
		async function sync() {
			if (closed || busy || Date.now() - last < 20000) return;
			busy = true;
			last = Date.now();
			const atStart = favRevision.current;
			try {
				const fresh = await window.sawnic.sync();
				if (closed) return;
				setSyncError(false);
				if (!fresh) return;
				const next = catalog(fresh, data);
				const active = new Set(next.ids);
				setData(next);
				if (atStart === favRevision.current && !pending.current.size)
					setFav(next.favs);
				setHistory((prev) =>
					[
						...new Set([
							...prev.filter((id) => !data.recent.includes(id)),
							...next.recent,
							...prev,
						]),
					]
						.filter((id) => active.has(id))
						.slice(0, 100),
				);
				setLists((prev) => {
					const incoming = new Map(next.initialLists.map((l) => [l.key, l]));
					const updated = prev.map((l) => {
						if (!l.key)
							return { ...l, ids: l.ids.filter((id) => active.has(id)) };
						const item = incoming.get(l.key);
						incoming.delete(l.key);
						return item || { ...l, hidden: true, loaded: true, ids: [] };
					});
					return [...updated, ...incoming.values()];
				});
				setMixList((prev) =>
					prev.map((m) => {
						if (m.kind > 1 || m.ids.some((id) => !active.has(id)))
							return (
								makeMix(next, m.kind, next.favs, next.recent) ||
								makeMix(next, 0, next.favs, next.recent)
							);
						return m;
					}),
				);
			} catch {
				if (!closed) setSyncError(true);
			} finally {
				busy = false;
			}
		}
		const timer = setInterval(sync, 60000);
		window.addEventListener("focus", sync);
		window.addEventListener("online", sync);
		return () => {
			closed = true;
			clearInterval(timer);
			window.removeEventListener("focus", sync);
			window.removeEventListener("online", sync);
		};
	}, [data]);
	async function remember(enabled) {
		setSaving(true);
		try {
			setAccount(await window.sawnic.remember(enabled));
		} catch {
			notify(ui.storageError);
		} finally {
			setSaving(false);
		}
	}
	function jump(seconds) {
		if (!audio.current.hasAttribute("src")) audio.current.src = current.url;
		audio.current.currentTime = seconds;
		setElapsed(seconds);
		setPlaying(true);
	}
	function togglePanel(name) {
		setMenu(null);
		setMobile(false);
		setPanel((v) => (v === name ? "" : name));
	}
	function play(q, i = 0) {
		if (!q.length) return;
		setQueueLimit(80);
		setQueue(q);
		setIndex(i);
		setPlaying(true);
		setElapsed(0);
		if (q[i] === current.id && current.url) {
			audio.current.currentTime = 0;
			if (playing) startAudio();
		}
	}
	function select(id, q) {
		if (current.id === id && (playing || elapsed > 0)) setPlaying(!playing);
		else play(q, q.indexOf(id));
	}
	function next(d = 1, ended = false) {
		if (ended && repeat === 2) {
			play(queue, index);
			return;
		}
		if (ended && !random && !repeat && index === queue.length - 1) {
			setElapsed(0);
			setPlaying(false);
			return;
		}
		let to = (index + d + queue.length) % queue.length;
		if (random && queue.length > 1 && d === 1)
			to =
				(index + 1 + Math.floor(Math.random() * (queue.length - 1))) %
				queue.length;
		play(queue, to);
	}
	function startAudio(fallback = false) {
		const a = audio.current;
		if (fallback || a.error || !a.hasAttribute("src")) {
			setMp3Fallback(fallback);
			const url = new URL(current.url);
			if (fallback) url.searchParams.set("format", "mp3");
			// Chromium can reuse a failed media response for the same URL.
			if (a.error) url.searchParams.set("retry", String(Date.now()));
			a.src = url.href;
			if (elapsed > 0) a.currentTime = elapsed;
		}
		const source = a.src;
		a.play().catch((err) => {
			// Media errors are handled by onError. Ignore rejected plays from an old source.
			if (err.name !== "AbortError" && !a.error && a.src === source) {
				notify(ui.playFailed);
				setPlaying(false);
			}
		});
	}
	function playbackError(e) {
		const a = e.currentTarget;
		if (!a.error || !a.src) return;
		const params = new URL(a.src).searchParams;
		if (params.get("id") !== String(current.remote)) return;
		window.sawnic.playback(null);
		if (
			playing &&
			a.error.code === MediaError.MEDIA_ERR_SRC_NOT_SUPPORTED &&
			!params.has("format") &&
			current.format?.toLowerCase() !== "mp3"
		) {
			startAudio(true);
			return;
		}
		notify(ui.playFailed);
		setPlaying(false);
	}
	function publishTrack() {
		const a = audio.current;
		if (!a || a.paused || a.ended) return;
		window.sawnic.playback({
			title: current.name,
			artist: current.artist,
			...playbackTiming(a, current.seconds),
		});
	}
	useEffect(
		() => () => {
			window.sawnic.playback(null);
		},
		[],
	);
	function seek(n) {
		setElapsed(n);
		if (audio.current.hasAttribute("src") && total)
			audio.current.currentTime = n;
	}
	function options(e, id) {
		e.preventDefault();
		e.stopPropagation();
		setPanel("");
		setMenu({
			id,
			x: Math.max(6, Math.min(e.clientX, innerWidth - 246)),
			y: Math.max(6, Math.min(e.clientY, innerHeight - 245)),
		});
	}
	function toggleList(id) {
		setPicked(id);
		togglePanel("add");
	}
	function addList(name) {
		const v = name.trim();
		if (!v) return;
		setLists([...lists, { title: v, ids: picked == null ? [] : [picked] }]);
		setPicked(null);
		go("list/" + lists.length);
		notify(ui.playlistCreated);
	}
	useEffect(() => {
		const a = audio.current;
		a.pause();
		a.removeAttribute("src");
		setMp3Fallback(false);
		setDuration(0);
		a.load();
	}, [current.id]);
	useEffect(() => {
		audio.current.preservesPitch = preservePitch;
	}, [preservePitch]);
	useEffect(() => {
		const a = audio.current;
		// New streams and retries reset playbackRate to defaultPlaybackRate.
		a.defaultPlaybackRate = speed;
		if (a.playbackRate === speed) return;
		a.playbackRate = speed;
		if (a.paused) return;
		const timer = setTimeout(publishTrack, 300);
		return () => clearTimeout(timer);
	}, [speed, current.id]);
	useEffect(() => {
		audio.current.volume = volume / 100;
	}, [volume]);
	useEffect(() => {
		if (!playing) {
			audio.current.pause();
			return;
		}

		startAudio();
	}, [playing, current.id]);
	useEffect(() => {
		const keydown = (e) => {
			if (e.key === "Escape") {
				close();
				setQuery("");
				input.current.blur();
				return;
			}
			if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === "k") {
				e.preventDefault();
				input.current.focus();
				input.current.select();
				return;
			}
			if (
				/INPUT|TEXTAREA|SELECT/.test(e.target.tagName) ||
				e.target.isContentEditable
			)
				return;
			if (e.code === "Space" && e.target.tagName !== "BUTTON") {
				e.preventDefault();
				setPlaying(!playing);
			}
		};
		window.addEventListener("keydown", keydown);
		return () => window.removeEventListener("keydown", keydown);
	});
	function heart(id) {
		return (
			<Icon
				cls={fav.includes(id) ? "accent" : ""}
				label={fav.includes(id) ? ui.removeFavorite : ui.favorite}
				icon={Heart}
				solid={fav.includes(id)}
				onClick={() => toggleFav(id)}
				size={19}
			/>
		);
	}
	function trackRows(q, limit = q.length, mode = "normal") {
		return (
			<div className={"tracks " + mode}>
				{q.slice(0, limit).map((id, i) => {
					const t = all[id],
						active = mode !== "queue" && id === current.id;
					return (
						<div
							className={"track " + (active ? "active" : "")}
							key={i + "-" + id}
							onContextMenu={(e) => options(e, id)}
						>
							<button
								className="trackmain"
								aria-label={format(
									active && playing ? "pauseItem" : "playItem",
									{ name: t.name + " · " + t.artist },
								)}
								onClick={() =>
									mode === "queue" ? play(queue, index + i + 1) : select(id, q)
								}
							>
								<TrackLead
									number={i + 1}
									art={t.art}
									running={active && playing}
								/>
								<span className="meta">
									<strong>{t.name}</strong>
									<small>{t.artist}</small>
								</span>
							</button>
							<button className="albumlink" onClick={() => go("album/" + t.id)}>
								{t.album}
							</button>
							{page === "top" && mode === "normal" && (
								<small>{quantity("playCount", t.plays)}</small>
							)}
							{heart(id)}
							<small className="dur">{t.seconds ? time(t.seconds) : "—"}</small>
							{mode === "queue" ? (
								<Icon
									label={ui.removeQueue}
									icon={X}
									size={17}
									onClick={() =>
										setQueue(queue.filter((_, k) => k !== index + i + 1))
									}
								/>
							) : (
								<Icon
									label={format("trackMenu", { name: t.name })}
									icon={Ellipsis}
									onClick={(e) => options(e, id)}
								/>
							)}
						</div>
					);
				})}
			</div>
		);
	}
	function favorites() {
		return (
			<section>
				<Title
					right={
						<button className="subtle" onClick={() => go("fav")}>
							{ui.showAll} <ChevronRight size={16} />
						</button>
					}
				>
					{ui.fav}
				</Title>
				<div className="favorites">
					{fav.slice(0, 8).map((id) => {
						const t = all[id];
						return (
							<button
								className={
									"quick " + (current.id === id && playing ? "playing" : "")
								}
								key={id}
								onContextMenu={(e) => options(e, id)}
								aria-label={format(
									current.id === id && playing ? "pauseItem" : "playItem",
									{ name: t.name + " · " + t.artist },
								)}
								onClick={() => select(id, fav)}
							>
								<TrackLead art={t.art} running={current.id === id && playing} />
								<span className="meta">
									<strong>{t.name}</strong>
									<small>{t.artist}</small>
								</span>
							</button>
						);
					})}
				</div>
				{!fav.length && <p>{ui.emptyFavorites}</p>}
			</section>
		);
	}
	function refreshMix() {
		const refreshed = makeMix(data, mix.kind, fav, history);
		if (!refreshed) return notify(ui.noMix);
		setMixList(mixList.map((m, i) => (i === mixID ? refreshed : m)));
		notify(ui.mixUpdated);
	}
	function changeMix(d) {
		setMixID((mixID + d + mixes.length) % mixes.length);
	}
	function mixPlay(m) {
		const active = queue === m.ids && playing;
		return (
			<button
				className="primary"
				onClick={() =>
					active
						? setPlaying(false)
						: queue === m.ids
							? setPlaying(true)
							: play(m.ids)
				}
			>
				{active ? (
					<Pause size={18} fill="currentColor" />
				) : (
					<Play size={18} fill="currentColor" />
				)}
				{active ? ui.pause : ui.play}
			</button>
		);
	}
	function bundle(id) {
		return (
			<div className="bundle">
				{mixList[id].art.map((n, i) => (
					<Cover n={n} key={i} cls={"record r" + i} />
				))}
			</div>
		);
	}
	function banner() {
		return (
			<div
				className="hero"
				style={{
					"--tone":
						mix.kind === 0
							? "color-mix(in srgb,var(--accent) 65%, #200e01)"
							: mix.tone,
				}}
			>
				<div className="grain" />
				<div className="copy">
					<div className="kicker">
						<AudioLines size={21} />
						{ui.madeForYou}
					</div>
					<h1 onClick={() => go("mix/" + mixID)}>{ui[mix.nameKey]}</h1>
					<p>{ui[mix.descKey]}</p>
					<div className="actions row">
						{mixPlay(mix)}
						<Icon
							label={ui.shuffleMix}
							icon={Shuffle}
							cls="glass"
							onClick={() => play(shuffle(mix.ids))}
						/>
						{mix.kind < 2 && (
							<Icon
								label={ui.refreshMix}
								icon={RefreshCw}
								size={18}
								cls="glass"
								onClick={refreshMix}
							/>
						)}
					</div>
				</div>
				<button
					className="visual"
					onClick={() => go("mix/" + mixID)}
					aria-label={format("openItem", { name: ui[mix.nameKey] })}
					key={mixID}
				>
					{bundle(mixID)}
				</button>
				<div className="dots">
					{mixList.map((m, i) => (
						<button
							key={i}
							className={i === mixID ? "chosen" : ""}
							aria-label={ui[m.nameKey]}
							onClick={() => setMixID(i)}
						/>
					))}
				</div>
				<div className="navmix row">
					<Icon
						label={ui.previousMix}
						cls="dark"
						icon={ChevronLeft}
						size={18}
						onClick={() => changeMix(-1)}
					/>
					<Icon
						label={ui.nextMix}
						cls="dark"
						icon={ChevronRight}
						size={18}
						onClick={() => changeMix(1)}
					/>
				</div>
			</div>
		);
	}
	function shelf(people = false) {
		return (
			<Shelf
				ids={(people ? artists : albums).slice(0, 30)}
				people={people}
				onPlay={(id) => play(data.group(id, people))}
				onSelect={(id) =>
					go(
						id === undefined
							? people
								? "artists"
								: "albums"
							: (people ? "artist/" : "album/") + id,
					)
				}
			/>
		);
	}
	function historySection(p) {
		const people = false;
		const recentFallback =
			p === "recent" && !history.length && data.recentRecords.length;
		const tracks = recentFallback ? data.recentRecords : base[p];
		if (!tracks.length) return null;

		return (
			<section>
				<Title
					right={
						<button
							className="subtle"
							onClick={() => go(recentFallback ? "recentAlbums" : p)}
						>
							{ui.showAll} <ChevronRight size={16} />
						</button>
					}
				>
					{ui[p]}
				</Title>
				{p === "new" || recentFallback ? (
					<div className="shelf">
						{tracks.slice(0, 24).map((id) => (
							<Tile
								key={id}
								id={id}
								onPlay={(id) => play(data.group(id, people))}
								onSelect={(id) => go("album/" + id)}
							/>
						))}
					</div>
				) : (
					trackRows(base[p], 6)
				)}
			</section>
		);
	}
	function home() {
		const lower = (
			<>
				{shelf(true)}
				{historySection("recent")}
				{historySection("new")}
				{historySection("top")}
			</>
		);
		return (
			<>
				{banner()}
				{favorites()}
				{shelf()}
				{lower}
			</>
		);
	}
	function view() {
		const grid =
				page === "artists" ||
				page === "recentAlbums" ||
				page === "albums" ||
				page === "new",
			people = page === "artists";
		return (
			<div className="page">
				<div className="pagehead">
					{(album || kind === "mix") && (
						<Cover n={album ? album.art : mixList[key].art[1]} />
					)}
					<div>
						<h1>{pageTitle}</h1>
						{album && (
							<p>
								{kind === "artist"
									? quantity("trackCount", content.length)
									: [album.artist, album.year].filter(Boolean).join(" · ")}
							</p>
						)}
						{!grid && !!content.length && (
							<div className="row">
								<button className="primary" onClick={() => play(content)}>
									<Play size={18} fill="currentColor" />
									{ui.play}
								</button>
								<Icon
									icon={Shuffle}
									label={ui.shuffle}
									onClick={() => play(shuffle(content))}
								/>
								<small>{quantity("trackCount", content.length)}</small>
							</div>
						)}
					</div>
				</div>
				{page === "albums" && albumFilter.controls}
				{page === "albums" && !content.length ? (
					<p>{ui.noAlbums}</p>
				) : page === "genres" ? (
					<div className="genres">
						{data.genres.slice(0, limit).map(({ id, art }) => (
							<button key={id} onClick={() => go("genre/" + id)}>
								<Cover n={art} />
								<strong>{all[id].genre}</strong>
							</button>
						))}
					</div>
				) : grid ? (
					<div className="grids">
						{content.slice(0, limit).map((id) => (
							<Tile
								key={id}
								{...{ id, people }}
								onSelect={(id) => go((people ? "artist/" : "album/") + id)}
								onPlay={(id) => play(data.group(id, people))}
							/>
						))}
					</div>
				) : loadingList ? (
					<p>{ui.loadingPlaylist}</p>
				) : content.length ? (
					trackRows(content, limit)
				) : (
					<p>
						{page === "search"
							? ui.noResults
							: list?.key
								? ui.playlistEmpty
								: page === "recent"
									? ui.historyEmpty
									: ui.playlistHint}
					</p>
				)}
				{(page === "genres" ? data.genres.length : content.length) > limit && (
					<button
						className="more primary"
						onClick={() => setLimit(limit + 100)}
					>
						{ui.showMore}
					</button>
				)}
			</div>
		);
	}
	function sidePanel() {
		if (panel === "speed") {
			return (
				<aside className="drawer speedDrawer" aria-label={ui.playbackSpeed}>
					<div className="speedTrack">
						<Cover n={current.art} />
						<div className="meta">
							<strong>{current.name}</strong>
							<small>{current.artist}</small>
						</div>
						<Icon icon={X} label={ui.close} onClick={close} />
					</div>
					<PlaybackSettings
						speed={speed}
						preservePitch={preservePitch}
						setSpeed={(speed) => changePlayback({ speed })}
						setPreservePitch={(preservePitch) =>
							changePlayback({ preservePitch })
						}
					/>
				</aside>
			);
		}
		const titles = {
			add: ui.add,
			create: ui.create,
			queue: ui.queue,
			now: ui.now,
			settings: ui.settings,
			profile: ui.profile,
			lyrics: ui.lyrics,
		};
		const form = (
			<form
				onSubmit={(e) => {
					e.preventDefault();
					addList(e.target.titleInput.value);
				}}
			>
				<small>{ui.playlistSession}</small>
				<input
					required
					maxLength={50}
					name="titleInput"
					placeholder={ui.playlistName}
					aria-label={ui.playlistName}
				/>
				<button className="primary">
					<Plus size={18} />
					{ui.createButton}
				</button>
			</form>
		);
		return (
			<aside
				className={
					"drawer " +
					(panel === "lyrics"
						? "lyricsDrawer"
						: panel === "settings"
							? "settingsDrawer"
							: "")
				}
			>
				<Title right={<Icon icon={X} label={ui.close} onClick={close} />}>
					{titles[panel]}
				</Title>
				{panel === "lyrics" && (
					<Lyrics
						key={current.remote}
						track={current}
						elapsed={elapsed}
						jump={jump}
					/>
				)}
				{panel === "queue" && (
					<>
						<small>{ui.now}</small>
						{trackRows([current.id], 1, "mini")}
						<div className="section-title">
							<h3>{ui.upNext}</h3>
							<button
								className="subtle"
								disabled={queue.length <= index + 1}
								onClick={() => setQueue(queue.slice(0, index + 1))}
							>
								{ui.clear}
							</button>
						</div>
						{queue.length <= index + 1 ? (
							<p>{ui.queueEmpty}</p>
						) : (
							<>
								{trackRows(
									queue.slice(index + 1, index + 1 + queueLimit),
									queueLimit,
									"queue",
								)}
								{queue.length > index + 1 + queueLimit && (
									<button
										className="more primary"
										onClick={() => setQueueLimit(queueLimit + 80)}
									>
										{ui.showMore}
									</button>
								)}
							</>
						)}
					</>
				)}
				{panel === "now" && (
					<>
						<Cover n={current.art} cls="jumbo" />
						<Title right={heart(current.id)}>{current.name}</Title>
						<p>{current.artist}</p>
						<p>{current.album}</p>
						<button className="link" onClick={() => togglePanel("lyrics")}>
							<MicVocal />
							{ui.lyrics}
						</button>
						<div className="row">{controls()}</div>
					</>
				)}
				{panel === "add" &&
					lists.map(
						(l, i) =>
							!l.key && (
								<button
									className="link"
									key={i}
									onClick={() => {
										if (!l.ids.includes(picked)) {
											setLists(
												lists.map((x, k) =>
													k === i ? { ...l, ids: [...l.ids, picked] } : x,
												),
											);
											notify(format("addedTo", { name: l.title }));
										}
										close();
									}}
								>
									<Cover n={l.cover || all[l.ids[0]]?.art} />
									{l.title}
									{l.ids.includes(picked) && <Check size={17} />}
								</button>
							),
					)}
				{(panel === "add" || panel === "create") && form}
				{panel === "profile" && (
					<>
						<div className="row">
							<span className="avatar">{initial}</span>
							<div className="meta">
								<strong>{account.user}</strong>
								<small>{new URL(account.server).host}</small>
							</div>
						</div>
						<p>
							{quantity("trackCount", data.ids.length)} ·{" "}
							{quantity("albumCount", albums.length)}
						</p>
						<button className="link" onClick={logout}>
							{ui.signOut}
						</button>
					</>
				)}
				{panel === "settings" && (
					<Preferences
						{...{
							account,
							remember,
							saving,
							syncError,
							dense,
							setDense,
							showSpeed,
							setShowSpeed,
							hidden,
							setHidden,
						}}
						format={
							mp3Fallback
								? [current.format, "mp3"].filter(Boolean).join(" → ")
								: current.format
						}
						sections={sidebarSections}
					/>
				)}
			</aside>
		);
	}
	function controls() {
		return (
			<>
				<Icon
					icon={Shuffle}
					label={ui.shuffleOrder}
					cls={random ? "accent" : ""}
					onClick={() => setRandom(!random)}
					size={18}
				/>
				<Icon
					icon={SkipBack}
					label={ui.previousTrack}
					solid
					onClick={() => next(-1)}
				/>
				<Icon
					icon={playing ? Pause : Play}
					cls="master"
					solid
					label={playing ? ui.pause : ui.resume}
					onClick={() => setPlaying(!playing)}
				/>
				<Icon
					icon={SkipForward}
					label={ui.nextTrack}
					solid
					onClick={() => next()}
				/>
				<Icon
					icon={repeat === 2 ? Repeat1 : Repeat2}
					label={[ui.repeatOff, ui.repeatAll, ui.repeatOne][repeat]}
					cls={repeat ? "accent" : ""}
					onClick={() => setRepeat((repeat + 1) % 3)}
					size={18}
				/>
			</>
		);
	}
	return (
		<Catalog.Provider value={all}>
			<div
				className={
					"app " +
					(compact ? "compact " : "") +
					(mobile ? "mobile " : "") +
					(dense ? "dense" : "")
				}
				onClick={() => setMenu(null)}
			>
				<audio
					preload="none"
					ref={audio}
					onLoadedMetadata={() =>
						setDuration(
							Number.isFinite(audio.current.duration)
								? audio.current.duration
								: 0,
						)
					}
					onTimeUpdate={() => {
						setElapsed(audio.current.currentTime);
					}}
					onPause={() => window.sawnic.playback(null)}
					onSeeked={publishTrack}
					onPlaying={() => {
						publishTrack();
						setHistory((h) =>
							h[0] === current.id
								? h
								: [current.id, ...h.filter((i) => i !== current.id)].slice(
										0,
										100,
									),
						);
					}}
					onEnded={() => {
						window.sawnic.playback(null);
						next(1, true);
					}}
					onError={playbackError}
				/>
				<aside className="rail">
					<button
						aria-label="Sawnic"
						className="brand"
						onClick={() => go("home")}
					>
						<Brand />
					</button>
					<nav>
						{nav
							.filter(([p]) => !hidden.includes(p))
							.map(([p, I]) => (
								<button
									title={ui[p]}
									className={"link " + (page === p ? "selected" : "")}
									key={p}
									onClick={() => go(p)}
								>
									<I
										size={21}
										fill={
											(p === "home" && page === p) || p === "fav"
												? "currentColor"
												: "none"
										}
									/>
									<span>{ui[p]}</span>
								</button>
							))}
					</nav>
					{!hidden.includes("playlists") && (
						<>
							{" "}
							<div className="divider" />
							<div className="playlisthead">
								<b>{ui.playlists}</b>
								<Icon
									label={ui.createPlaylist}
									icon={Plus}
									size={19}
									onClick={() => {
										setPicked(null);
										togglePanel("create");
									}}
								/>
							</div>
							<div className="playlists">
								{lists.map((l, i) => (
									<button
										key={i}
										hidden={l.hidden}
										title={l.title}
										className={
											"link " + (page === "list/" + i ? "selected" : "")
										}
										onClick={() => go("list/" + i)}
									>
										<Cover n={l.cover || all[l.ids[0]]?.art} />
										<span className="meta">
											<strong>{l.title}</strong>
											<small>
												{quantity("trackCount", l.count ?? l.ids.length)}
											</small>
										</span>
									</button>
								))}
							</div>
						</>
					)}
				</aside>
				<header>
					<div className="row tools">
						<Icon
							cls="burger"
							icon={Menu}
							label={ui.openMenu}
							onClick={() => {
								setMobile(true);
								setPanel("");
							}}
						/>
						<Icon
							cls="collapse"
							icon={PanelLeft}
							label={compact ? ui.expandMenu : ui.collapseMenu}
							size={19}
							onClick={() => setCompact(!compact)}
						/>
						<Icon
							cls="prev"
							icon={ChevronLeft}
							label={ui.back}
							disabled={!pos && !query}
							onClick={() => move(-1)}
						/>
						<Icon
							cls="forward"
							icon={ChevronRight}
							label={ui.forward}
							disabled={pos === trail.length - 1 || !!query}
							onClick={() => move(1)}
						/>
					</div>
					<label className="search">
						<Search size={19} />
						<input
							ref={input}
							value={query}
							placeholder={ui.placeholder}
							aria-label={ui.search}
							onFocus={close}
							onChange={(e) => {
								setLimit(100);
								setQuery(e.target.value);
								main.current.scrollTop = 0;
							}}
						/>
						{query ? (
							<Icon
								label={ui.clearSearch}
								size={16}
								icon={X}
								onClick={() => setQuery("")}
							/>
						) : (
							<kbd>Ctrl K</kbd>
						)}
					</label>
					<div className="row account">
						<Icon
							icon={Settings}
							label={ui.settings}
							size={21}
							onClick={() => togglePanel("settings")}
						/>
						<button
							className="avatar"
							aria-label={ui.profile}
							onClick={() => togglePanel("profile")}
						>
							{initial}
						</button>
					</div>
				</header>
				<main
					ref={main}
					onClick={() => {
						if (panel) close();
					}}
				>
					{page === "home" ? home() : view()}
				</main>
				{mobile && (
					<button className="scrim" onClick={close} aria-label={ui.closeMenu} />
				)}
				{panel && sidePanel()}
				<footer>
					<div className="footLeft row">
						<button className="row current" onClick={() => togglePanel("now")}>
							<Cover n={current.art} />
							<span className="meta">
								<strong>{current.name}</strong>
								<small>{current.artist}</small>
							</span>
						</button>
						{heart(current.id)}
					</div>
					<div className="middle">
						<div className="row controls">{controls()}</div>
						<div className="row progress">
							<span>{time(elapsed)}</span>
							<input
								aria-label={ui.seek}
								type="range"
								min="0"
								max={total || 1}
								step="0.1"
								value={Math.min(total, elapsed)}
								style={{
									"--value": (total ? (elapsed * 100) / total : 0) + "%",
								}}
								onChange={(e) => seek(+e.target.value)}
							/>
							<span>{time(total)}</span>
						</div>
					</div>
					<div className="row footRight">
						{showSpeed && (
							<button
								type="button"
								className={
									"icon speedButton" +
									(panel === "speed" || speed !== 1 ? " accent" : "")
								}
								aria-label={ui.playbackSpeed}
								title={ui.playbackSpeed}
								aria-expanded={panel === "speed"}
								onClick={() => togglePanel("speed")}
							>
								<Gauge size={19} />
								{speed !== 1 && (
									<span>{number(Number(speed.toFixed(2)))}×</span>
								)}
							</button>
						)}
						<Icon
							icon={MicVocal}
							label={ui.lyrics}
							cls={panel === "lyrics" ? "accent" : ""}
							onClick={() => togglePanel("lyrics")}
						/>
						<Icon
							icon={ListMusic}
							cls={panel === "queue" ? "accent" : ""}
							label={ui.queue}
							onClick={() => togglePanel("queue")}
						/>
						<div
							className="row volume"
							onWheel={(e) =>
								setVolume(
									Math.min(100, Math.max(0, volume - Math.sign(e.deltaY) * 4)),
								)
							}
						>
							<Icon
								icon={volume ? Volume2 : VolumeX}
								size={19}
								label={volume ? ui.mute : ui.unmute}
								onClick={() => {
									if (volume) lastVolume.current = volume;
									setVolume(volume ? 0 : lastVolume.current);
								}}
							/>
							<input
								type="range"
								aria-label={ui.volume}
								value={volume}
								style={{ "--value": volume + "%" }}
								onChange={(e) => setVolume(+e.target.value)}
							/>
						</div>
						<Icon
							icon={Maximize2}
							size={17}
							label={ui.now}
							cls="expand"
							onClick={() => togglePanel("now")}
						/>
					</div>
				</footer>
				{menu && (
					<div className="context" style={{ left: menu.x, top: menu.y }}>
						<strong>{all[menu.id].name}</strong>
						<button onClick={() => play([menu.id])}>
							<Play />
							{ui.play}
						</button>
						<button onClick={() => toggleFav(menu.id)}>
							<Heart />
							{fav.includes(menu.id) ? ui.removeFavorite : ui.favorite}
						</button>
						<button
							onClick={() => {
								setQueue([
									...queue.slice(0, index + 1),
									menu.id,
									...queue.slice(index + 1),
								]);
								notify(ui.nextAdded);
							}}
						>
							<ListMusic />
							{ui.playNext}
						</button>
						<button onClick={() => toggleList(menu.id)}>
							<ListPlus />
							{ui.add}
						</button>
						{
							<button onClick={() => go("album/" + menu.id)}>
								<Disc3 />
								{ui.goToAlbum}
							</button>
						}
					</div>
				)}
				{notice && (
					<div className="toast" role="status">
						{notice}
					</div>
				)}
			</div>
		</Catalog.Provider>
	);
}
createRoot(document.getElementById("root")).render(
	<LocaleProvider>
		<UpdatesProvider>
			<Session Player={App} />
		</UpdatesProvider>
	</LocaleProvider>,
);

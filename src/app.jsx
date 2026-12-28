// Проверяем, что удобнее для старта музыки: большой микс, трек-лист или полка подборок.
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
	SlidersHorizontal,
	Ellipsis,
	AudioLines,
	ListPlus,
	FolderOpen,
	Check,
	Menu,
	LayoutGrid,
} from "lucide-react";
import {
	library,
	albums,
	artists,
	favs,
	recent,
	initialLists,
	mixes,
	recommend,
} from "./library";
const sections = {
	home: "Главная",
	fav: "Избранное",
	albums: "Альбомы",
	artists: "Исполнители",
	songs: "Треки",
	genres: "Жанры",
	recent: "Недавно слушали",
	new: "Недавно добавленные",
	top: "Чаще всего слушаешь",
	files: "Мои файлы",
};
const nav = [
	["home", House],
	["fav", Heart],
	["albums", Disc3],
	["artists", UsersRound],
	["songs", Music2],
	["genres", Library],
	["recent", History],
];
const variants = ["A", "B", "C"];
const labels = ["Микс", "Список", "Витрина"];
const startVariant = Math.max(
	0,
	variants.indexOf(new URLSearchParams(location.search).get("variant")),
);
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
	return n == null ? (
		<span className={"art missing " + cls}>
			<Music2 />
		</span>
	) : (
		<span
			aria-hidden
			className={"art " + cls}
			style={{
				backgroundPosition:
					((n % 4) * 100) / 3 + "% " + (Math.floor(n / 4) * 100) / 3 + "%",
			}}
		/>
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
function PreviewSwitcher({ variant, cycle, close }) {
	return (
		<div className="switch">
			<Icon
				icon={ChevronLeft}
				size={16}
				label="Предыдущий вариант"
				onClick={() => cycle(-1)}
			/>
			<b>{variants[variant]}</b>
			{labels[variant]}
			<Icon
				icon={ChevronRight}
				size={16}
				label="Следующий вариант"
				onClick={() => cycle(1)}
			/>
			<Icon icon={X} size={14} label="Скрыть варианты" onClick={close} />
		</div>
	);
}
function Shelf({ ids, people, onSelect, onPlay }) {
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
							Показать всё
						</button>
						<Icon
							cls="round"
							icon={ChevronLeft}
							size={17}
							label="Назад по ленте"
							onClick={() => slide(-1)}
						/>
						<Icon
							cls="round"
							icon={ChevronRight}
							size={17}
							label="Вперёд по ленте"
							onClick={() => slide(1)}
						/>
					</>
				}
			>
				{people ? "Исполнители" : "Альбомы"}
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
	const t = library[id];
	return (
		<div className={"tile " + (people ? "artist" : "")}>
			<button className="tileMain" onClick={() => onSelect(id)}>
				<Cover n={t.art} />
				<strong>{people ? t.artist : t.album}</strong>
				<small>{people ? "Исполнитель" : t.artist + " · " + t.year}</small>
			</button>
			<Icon
				cls="pop"
				label={"Слушать " + (people ? t.artist : t.album)}
				size={19}
				solid
				icon={Play}
				onClick={() => onPlay(id)}
			/>
		</div>
	);
}
function App() {
	const [variant, setVariant] = useState(startVariant),
		[showSwitch, setSwitch] = useState(true);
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
	const [all, setAll] = useState(library),
		[mixID, setMixID] = useState(0),
		[mixList, setMixList] = useState(mixes);
	const [queue, setQueue] = useState([9, 4, 0, 2, 7, 5, 8, 12, 11, 1]),
		[index, setIndex] = useState(0);
	const [playing, setPlaying] = useState(false),
		[elapsed, setElapsed] = useState(84),
		[volume, setVolume] = useState(72),
		[repeat, setRepeat] = useState(0),
		[random, setRandom] = useState(false);
	const [picked, setPicked] = useState(null),
		[dense, setDense] = useState(false),
		[duration, setDuration] = useState(0);
	const input = useRef(null),
		audio = useRef(null),
		main = useRef(null),
		files = useRef(null),
		timer = useRef(),
		lastVolume = useRef(72);
	const page = query ? "search" : trail[pos],
		current = all[queue[index]],
		mix = mixList[mixID];
	const total = current.url ? duration || 0 : current.seconds;
	const byArt = (id) => all.filter((t) => t.art === id).map((t) => t.id);
	const ids = all.map((t) => t.id);
	const base = {
		fav,
		albums,
		artists,
		songs: ids,
		recent: history,
		new: [15, 3, 7, 2, 0, 10, 9, 13, 6, 14, 1, 11, 12, 5, 8, 4],
		top: mixes[2].ids,
		files: ids.filter((i) => all[i].url),
		search: ids.filter((i) =>
			[all[i].name, all[i].artist, all[i].album]
				.join(" ")
				.toLowerCase()
				.includes(query.trim().toLowerCase()),
		),
	};
	const [kind, key] = page.split("/");
	const album = kind === "album" || kind === "artist" ? all[key] : null;
	const list = kind === "list" ? lists[key] : null;
	const content = album
		? byArt(album.art)
		: list
			? list.ids
			: kind === "genre"
				? ids.filter((i) => all[i].genre === key)
				: kind === "mix"
					? mixList[key].ids
					: base[page] || [];
	const pageTitle = album
		? kind === "artist"
			? album.artist
			: album.album
		: list
			? list.title
			: kind === "genre"
				? key
				: kind === "mix"
					? mixList[key].name
					: page === "search"
						? "Результаты поиска"
						: sections[page];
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
		close();
		setQuery("");
		if (trail[pos] !== p) {
			setTrail([...trail.slice(0, pos + 1), p]);
			setPos(pos + 1);
		}
		main.current.scrollTop = 0;
	}
	function move(d) {
		close();
		if (query) {
			setQuery("");
			return;
		}
		setPos((v) => Math.max(0, Math.min(v + d, trail.length - 1)));
		main.current.scrollTop = 0;
	}
	function cycle(d) {
		const v = (variant + d + 3) % 3;
		setVariant(v);
		setSwitch(true);
		go("home");
		const u = new URL(location.href);
		u.searchParams.set("variant", variants[v]);
		try {
			window.history.replaceState(null, "", u);
		} catch {}
	}
	function toggleFav(id) {
		setFav((f) => (f.includes(id) ? f.filter((i) => i !== id) : [id, ...f]));
	}
	function togglePanel(name) {
		setMenu(null);
		setMobile(false);
		setPanel((v) => (v === name ? "" : name));
	}
	function play(q, i = 0) {
		if (!q.length) return;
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
		if (current.id === id) setPlaying(!playing);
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
	function startAudio() {
		audio.current.play().catch((err) => {
			if (err.name !== "AbortError") {
				notify("Не удалось воспроизвести файл");
				setPlaying(false);
			}
		});
	}
	function seek(n) {
		setElapsed(n);
		if (current.url && total) audio.current.currentTime = n;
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
		notify("Плейлист создан");
	}
	function loadFiles(e) {
		const local = [...e.target.files].map((f, i) => ({
			name: f.name.replace(/\.[^.]+$/, ""),
			artist: "Локальный файл",
			album: "Мои файлы",
			id: all.length + i,
			url: URL.createObjectURL(f),
			seconds: 0,
			genre: "Локальные",
		}));
		if (local.length) {
			setAll([...all, ...local]);
			go("files");
			play(local.map((t) => t.id));
		}
		e.target.value = "";
	}
	useEffect(() => {
		const a = audio.current;
		a.pause();
		a.removeAttribute("src");
		setDuration(0);
		if (current.url) a.src = current.url;
		a.load();
	}, [current.id]);
	useEffect(() => {
		audio.current.volume = volume / 100;
	}, [volume]);
	useEffect(() => {
		if (!playing) {
			audio.current.pause();
			return;
		}
		setHistory((h) =>
			[current.id, ...h.filter((i) => i !== current.id)].slice(0, 35),
		);
		if (current.url) {
			startAudio();
			return;
		}
		const clock = setInterval(() => setElapsed((t) => t + 1), 1000);
		return () => clearInterval(clock);
	}, [playing, current.id]);
	useEffect(() => {
		if (playing && !current.url && elapsed >= total) next(1, true);
	}, [elapsed]);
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
			if (
				__PREVIEW__ &&
				page === "home" &&
				!panel &&
				["ArrowRight", "ArrowLeft"].includes(e.key)
			)
				cycle(e.key === "ArrowRight" ? 1 : -1);
		};
		window.addEventListener("keydown", keydown);
		return () => window.removeEventListener("keydown", keydown);
	});
	function heart(id) {
		return (
			<Icon
				cls={fav.includes(id) ? "accent" : ""}
				label={fav.includes(id) ? "Убрать из избранного" : "В избранное"}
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
						active = id === current.id;
					return (
						<div
							className={"track " + (active ? "active" : "")}
							key={i + "-" + id}
							onContextMenu={(e) => options(e, id)}
						>
							<button
								className="trackmain"
								onClick={() =>
									mode === "queue" ? play(queue, index + i + 1) : select(id, q)
								}
							>
								<span className="num">
									{active && playing ? <AudioLines size={17} /> : i + 1}
								</span>
								<Cover n={t.art} />
								<span className="meta">
									<strong>{t.name}</strong>
									<small>{t.artist}</small>
								</span>
							</button>
							<button
								className="albumlink"
								onClick={() => go(t.url ? "files" : "album/" + t.art)}
							>
								{t.album}
							</button>
							{page === "top" && mode === "normal" && (
								<small>{t.plays} просл.</small>
							)}
							{heart(id)}
							<small className="dur">{t.seconds ? time(t.seconds) : "—"}</small>
							{mode === "queue" ? (
								<Icon
									label="Убрать из очереди"
									icon={X}
									size={17}
									onClick={() =>
										setQueue(queue.filter((_, k) => k !== index + i + 1))
									}
								/>
							) : (
								<Icon
									label={"Меню " + t.name}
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
							Показать всё <ChevronRight size={16} />
						</button>
					}
				>
					Избранное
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
								onClick={() => select(id, fav)}
							>
								<Cover n={t.art} />
								<span className="meta">
									<strong>{t.name}</strong>
									<small>{t.artist}</small>
								</span>
								{current.id === id && playing ? (
									<AudioLines className="accent indicator" size={18} />
								) : (
									<Play size={16} fill="currentColor" className="onhover" />
								)}
							</button>
						);
					})}
				</div>
				{!fav.length && (
					<p>Нажми на сердечко у трека, чтобы добавить его сюда.</p>
				)}
			</section>
		);
	}
	function refreshMix() {
		const ids = recommend(mixID, fav, history);
		if (!ids.length) {
			notify("Пока нет новых рекомендаций");
			return;
		}
		setMixList(mixList.map((m, i) => (i === mixID ? { ...mix, ids } : m)));
		notify("Подборка обновлена");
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
				{active ? "Пауза" : "Слушать"}
			</button>
		);
	}
	function bundle(id) {
		return (
			<div className="bundle">
				{mixes[id].art.map((n, i) => (
					<Cover n={n} key={i} cls={"record r" + i} />
				))}
			</div>
		);
	}
	function banner() {
		return (
			<div className="hero" style={{ "--tone": mix.tone }}>
				<div className="grain" />
				<div className="copy">
					<div className="kicker">
						<AudioLines size={21} />
						Собрано для тебя
					</div>
					<h1 onClick={() => go("mix/" + mixID)}>{mix.name}</h1>
					<p>{mix.desc}</p>
					<div className="actions row">
						{mixPlay(mix)}
						<Icon
							label="Слушать вперемешку"
							icon={Shuffle}
							cls="glass"
							onClick={() => play(shuffle(mix.ids))}
						/>
						{mixID !== 2 && (
							<Icon
								label="Обновить подборку"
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
					aria-label={"Открыть " + mix.name}
					key={mixID}
				>
					{bundle(mixID)}
				</button>
				<div className="dots">
					{mixes.map((m, i) => (
						<button
							key={i}
							className={i === mixID ? "chosen" : ""}
							aria-label={m.name}
							onClick={() => setMixID(i)}
						/>
					))}
				</div>
				<div className="navmix row">
					<Icon
						label="Предыдущая подборка"
						cls="dark"
						icon={ChevronLeft}
						size={18}
						onClick={() => changeMix(-1)}
					/>
					<Icon
						label="Следующая подборка"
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
				ids={people ? artists : albums}
				people={people}
				onPlay={(id) => play(byArt(id))}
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
		return (
			<section>
				<Title
					right={
						<button className="subtle" onClick={() => go(p)}>
							Показать всё <ChevronRight size={16} />
						</button>
					}
				>
					{sections[p]}
				</Title>
				{p === "new" ? (
					<div className="shelf">
						{base.new.map((id) => (
							<Tile
								key={id}
								id={id}
								onPlay={(id) => play(byArt(id))}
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
		if (variant === 1)
			return (
				<>
					<div className="split">
						<div className="feature">
							<button
								aria-label={"Открыть " + mix.name}
								onClick={() => go("mix/" + mixID)}
							>
								<Cover n={mix.art[1]} />
							</button>
							<h1>{mix.name}</h1>
							<div className="row">
								{mixPlay(mix)}
								<Icon
									icon={RefreshCw}
									label="Сменить микс"
									onClick={() => changeMix(1)}
								/>
							</div>
						</div>
						<div>
							<Title
								right={
									<button className="subtle" onClick={() => go("mix/" + mixID)}>
										Все треки
									</button>
								}
							>
								Для тебя
							</Title>
							{trackRows(mix.ids, 6, "mini")}
						</div>
					</div>
					{favorites()}
					{shelf()}
					{lower}
				</>
			);
		if (variant === 2)
			return (
				<>
					<Title>Подборки для тебя</Title>
					<div className="posters">
						{mixList.map((m, i) => (
							<div key={i} style={{ "--tone": m.tone }}>
								<button onClick={() => go("mix/" + i)}>
									{bundle(i)}
									<strong>{m.name}</strong>
								</button>
								<Icon
									cls="pop"
									icon={Play}
									solid
									label={"Слушать " + m.name}
									onClick={() => play(m.ids)}
								/>
							</div>
						))}
					</div>
					<div className="columns">
						<section>
							<Title
								right={
									<button className="subtle" onClick={() => go("fav")}>
										Все треки
									</button>
								}
							>
								Избранное
							</Title>
							{trackRows(fav, 6, "mini")}
						</section>
						{historySection("recent")}
					</div>
					{shelf()}
					{shelf(true)}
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
		const grid = page === "artists" || page === "albums" || page === "new",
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
								{album.artist} · {album.year}
							</p>
						)}
						{page === "files" && (
							<button className="primary" onClick={() => files.current.click()}>
								<FolderOpen size={18} />
								Выбрать файлы
							</button>
						)}
						{!grid && !!content.length && (
							<div className="row">
								<button className="primary" onClick={() => play(content)}>
									<Play size={18} fill="currentColor" />
									Слушать
								</button>
								<Icon
									icon={Shuffle}
									label="Перемешать"
									onClick={() => play(shuffle(content))}
								/>
								<small>{content.length} комп.</small>
							</div>
						)}
					</div>
				</div>
				{page === "genres" ? (
					<div className="genres">
						{[...new Set(library.map((t) => t.genre))].map((g) => (
							<button key={g} onClick={() => go("genre/" + g)}>
								<Cover n={library.find((t) => t.genre === g).art} />
								<strong>{g}</strong>
							</button>
						))}
					</div>
				) : grid ? (
					<div className="grids">
						{content.map((id) => (
							<Tile
								key={id}
								{...{ id, people }}
								onSelect={(id) => go((people ? "artist/" : "album/") + id)}
								onPlay={(id) => play(byArt(id))}
							/>
						))}
					</div>
				) : content.length ? (
					trackRows(content)
				) : (
					<p>
						{page === "search"
							? "Ничего не нашлось. Попробуй другое название."
							: page === "files"
								? "Выбранная музыка останется на твоём устройстве."
								: "Добавь сюда треки через меню песни."}
					</p>
				)}
			</div>
		);
	}
	function sidePanel() {
		const titles = {
			add: "В плейлист",
			create: "Новый плейлист",
			queue: "Очередь",
			now: "Сейчас играет",
			settings: "Настройки",
			profile: "Профиль",
		};
		const form = (
			<form
				onSubmit={(e) => {
					e.preventDefault();
					addList(e.target.titleInput.value);
				}}
			>
				<input
					required
					maxLength={50}
					name="titleInput"
					placeholder="Название плейлиста"
					aria-label="Название плейлиста"
				/>
				<button className="primary">
					<Plus size={18} />
					Создать
				</button>
			</form>
		);
		return (
			<aside className="drawer">
				<Title right={<Icon icon={X} label="Закрыть" onClick={close} />}>
					{titles[panel]}
				</Title>
				{panel === "queue" && (
					<>
						<small>Сейчас играет</small>
						{trackRows([current.id], 1, "mini")}
						<div className="section-title">
							<h3>Далее</h3>
							<button
								className="subtle"
								disabled={queue.length <= index + 1}
								onClick={() => setQueue(queue.slice(0, index + 1))}
							>
								Очистить
							</button>
						</div>
						{queue.length <= index + 1 ? (
							<p>Очередь пуста</p>
						) : (
							trackRows(queue.slice(index + 1), queue.length, "queue")
						)}
					</>
				)}
				{panel === "now" && (
					<>
						<Cover n={current.art} cls="jumbo" />
						<Title right={heart(current.id)}>{current.name}</Title>
						<p>{current.artist}</p>
						<p>{current.album}</p>
						<div className="row">{controls()}</div>
					</>
				)}
				{panel === "add" &&
					lists.map((l, i) => (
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
									notify("Добавлено в «" + l.title + "»");
								}
								close();
							}}
						>
							<Cover n={all[l.ids[0]]?.art} />
							{l.title}
							{l.ids.includes(picked) && <Check size={17} />}
						</button>
					))}
				{(panel === "add" || panel === "create") && form}
				{(panel === "profile" || panel === "settings") && (
					<>
						<div className="row">
							<span className="avatar">К</span>
							<div className="meta">
								<strong>Кирилл</strong>
								<small>Демопрофиль</small>
							</div>
						</div>
						<p>
							Треки в деморежиме вымышленные и звучать не будут. Чтобы услышать
							музыку, выбери аудиофайлы с устройства.
						</p>
						<button className="link" onClick={() => files.current.click()}>
							<FolderOpen />
							Открыть музыку
						</button>
						<button className="link" onClick={() => setDense(!dense)}>
							<SlidersHorizontal />
							Компактный вид {dense && <Check size={18} />}
						</button>
						<button
							className="link"
							onClick={() => {
								setSwitch(!showSwitch);
								go("home");
							}}
						>
							<LayoutGrid />
							Варианты главной {showSwitch && <Check size={18} />}
						</button>
						<p>
							Настройки, очередь и избранное сохраняются до перезагрузки
							страницы.
						</p>
					</>
				)}
			</aside>
		);
	}
	function controls() {
		return (
			<>
				<Icon
					icon={Shuffle}
					label="Случайный порядок"
					cls={random ? "accent" : ""}
					onClick={() => setRandom(!random)}
					size={18}
				/>
				<Icon
					icon={SkipBack}
					label="Предыдущий трек"
					solid
					onClick={() => next(-1)}
				/>
				<Icon
					icon={playing ? Pause : Play}
					cls="master"
					solid
					label={playing ? "Пауза" : "Воспроизвести"}
					onClick={() => setPlaying(!playing)}
				/>
				<Icon
					icon={SkipForward}
					label="Следующий трек"
					solid
					onClick={() => next()}
				/>
				<Icon
					icon={repeat === 2 ? Repeat1 : Repeat2}
					label={["Повтор выключен", "Повтор очереди", "Повтор трека"][repeat]}
					cls={repeat ? "accent" : ""}
					onClick={() => setRepeat((repeat + 1) % 3)}
					size={18}
				/>
			</>
		);
	}
	return (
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
				ref={audio}
				onLoadedMetadata={() =>
					setDuration(
						Number.isFinite(audio.current.duration)
							? audio.current.duration
							: 0,
					)
				}
				onTimeUpdate={() => {
					if (current.url) setElapsed(audio.current.currentTime);
				}}
				onEnded={() => next(1, true)}
				onError={() => {
					if (current.url) {
						notify("Не удалось воспроизвести файл");
						setPlaying(false);
					}
				}}
			/>
			<input
				type="file"
				ref={files}
				multiple
				accept="audio/*,.flac,.ogg,.m4a,.mp3,.wav"
				hidden
				onChange={loadFiles}
			/>
			<aside className="rail">
				<button
					aria-label="Sawn Music"
					className="brand"
					onClick={() => go("home")}
				>
					<span className="wordmark" />
					<span className="musicword">music</span>
				</button>
				<nav>
					{nav.map(([p, I]) => (
						<button
							title={sections[p]}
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
							<span>{sections[p]}</span>
						</button>
					))}
				</nav>
				<div className="divider" />
				<div className="playlisthead">
					<b>Плейлисты</b>
					<Icon
						label="Создать плейлист"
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
							title={l.title}
							className={"link " + (page === "list/" + i ? "selected" : "")}
							onClick={() => go("list/" + i)}
						>
							<Cover n={all[l.ids[0]]?.art} />
							<span className="meta">
								<strong>{l.title}</strong>
								<small>{l.ids.length} комп.</small>
							</span>
						</button>
					))}
				</div>
				<div className="railfoot">
					<button
						className="link files"
						title="Мои файлы"
						onClick={() => go("files")}
					>
						<FolderOpen size={20} />
						<span>Мои файлы</span>
					</button>
					<button
						className="connection"
						title="Деморежим"
						onClick={() => togglePanel("profile")}
					>
						<i />
						<span>Деморежим</span>
					</button>
				</div>
			</aside>
			<header>
				<div className="row tools">
					<Icon
						cls="burger"
						icon={Menu}
						label="Открыть меню"
						onClick={() => {
							setMobile(true);
							setPanel("");
						}}
					/>
					<Icon
						cls="collapse"
						icon={PanelLeft}
						label={compact ? "Развернуть меню" : "Свернуть меню"}
						size={19}
						onClick={() => setCompact(!compact)}
					/>
					<Icon
						cls="prev"
						icon={ChevronLeft}
						label="Назад"
						disabled={!pos && !query}
						onClick={() => move(-1)}
					/>
					<Icon
						cls="forward"
						icon={ChevronRight}
						label="Вперёд"
						disabled={pos === trail.length - 1 || !!query}
						onClick={() => move(1)}
					/>
				</div>
				<label className="search">
					<Search size={19} />
					<input
						ref={input}
						value={query}
						placeholder="Что хочешь послушать?"
						aria-label="Поиск музыки"
						onFocus={close}
						onChange={(e) => {
							setQuery(e.target.value);
							main.current.scrollTop = 0;
						}}
					/>
					{query ? (
						<Icon
							label="Очистить поиск"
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
						label="Настройки"
						size={21}
						onClick={() => togglePanel("settings")}
					/>
					<button
						className="avatar"
						aria-label="Профиль"
						onClick={() => togglePanel("profile")}
					>
						К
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
				<button className="scrim" onClick={close} aria-label="Закрыть меню" />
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
							aria-label="Перемотка"
							type="range"
							min="0"
							max={total || 1}
							step="0.1"
							value={Math.min(total, elapsed)}
							style={{ "--value": (total ? (elapsed * 100) / total : 0) + "%" }}
							onChange={(e) => seek(+e.target.value)}
						/>
						<span>{time(total)}</span>
					</div>
				</div>
				<div className="row footRight">
					<button
						className="quality"
						title="Источник трека"
						onClick={() => togglePanel("profile")}
					>
						{current.url ? "LOCAL" : "DEMO"}
					</button>
					<Icon
						icon={ListMusic}
						cls={panel === "queue" ? "accent" : ""}
						label="Очередь"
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
							label={volume ? "Выключить звук" : "Включить звук"}
							onClick={() => {
								if (volume) lastVolume.current = volume;
								setVolume(volume ? 0 : lastVolume.current);
							}}
						/>
						<input
							type="range"
							aria-label="Громкость"
							value={volume}
							style={{ "--value": volume + "%" }}
							onChange={(e) => setVolume(+e.target.value)}
						/>
					</div>
					<Icon
						icon={Maximize2}
						size={17}
						label="Сейчас играет"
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
						Слушать
					</button>
					<button onClick={() => toggleFav(menu.id)}>
						<Heart />
						{fav.includes(menu.id) ? "Убрать из избранного" : "В избранное"}
					</button>
					<button
						onClick={() => {
							setQueue([
								...queue.slice(0, index + 1),
								menu.id,
								...queue.slice(index + 1),
							]);
							notify("Трек будет следующим");
						}}
					>
						<ListMusic />
						Слушать следующим
					</button>
					<button onClick={() => toggleList(menu.id)}>
						<ListPlus />В плейлист
					</button>
					{!all[menu.id].url && (
						<button onClick={() => go("album/" + all[menu.id].art)}>
							<Disc3 />К альбому
						</button>
					)}
				</div>
			)}
			{notice && (
				<div className="toast" role="status">
					{notice}
				</div>
			)}
			{__PREVIEW__ && page === "home" && showSwitch && !mobile && !panel && (
				<PreviewSwitcher
					{...{ variant, cycle }}
					close={() => setSwitch(false)}
				/>
			)}
		</div>
	);
}
createRoot(document.getElementById("root")).render(<App />);

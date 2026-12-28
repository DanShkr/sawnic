import { useEffect, useLayoutEffect, useRef, useState } from "react";
import { normalizeLyrics } from "../desktop/lyrics.mjs";
import { activeLine } from "../src/lyrics.js";

export function LyricsPanel({ call, ui, now, seek, offline }) {
	const [lyrics, setLyrics] = useState();
	const [attempt, retry] = useState(0);
	const [follow, setFollow] = useState(true);
	const lines = useRef(null);
	useEffect(() => {
		if (offline) return;
		let active = true;
		setLyrics(undefined);
		call("lyrics", { id: now.id })
			.then((result) => {
				if (active) setLyrics(normalizeLyrics(result));
			})
			.catch(() => {
				if (active) setLyrics(false);
			});
		return () => {
			active = false;
		};
	}, [call, now.id, attempt, offline]);
	const current = lyrics?.synced ? activeLine(lyrics.lines, now.position) : -1;
	useEffect(() => {
		if (!follow || current < 0) return;
		const el = lines.current;
		const line = el?.children[current];
		if (line)
			el.scrollTo({
				top: line.offsetTop - (el.clientHeight - line.offsetHeight) / 2,
				behavior: matchMedia("(prefers-reduced-motion: reduce)").matches
					? "instant"
					: "smooth",
			});
	}, [follow, current]);
	if (offline) return <p className="panelStatus">{ui.offlineError}</p>;
	if (lyrics === false)
		return (
			<div className="panelStatus">
				<p>{ui.lyricsError}</p>
				<button onClick={() => retry((n) => n + 1)}>{ui.retry}</button>
			</div>
		);
	if (!lyrics)
		return (
			<p className="panelStatus">
				{lyrics === undefined ? ui.loadingLyrics : ui.noLyrics}
			</p>
		);
	return (
		<>
			<div
				ref={lines}
				className="lyricLines"
				onTouchMove={() => setFollow(false)}
				onWheel={() => setFollow(false)}
			>
				{lyrics.lines.map((l, i) =>
					lyrics.synced && l.value ? (
						<button
							key={i}
							aria-current={current === i}
							onClick={() => {
								seek(l.start);
								setFollow(true);
							}}
						>
							{l.value}
						</button>
					) : (
						<div key={i}>{l.value || "\u00a0"}</div>
					),
				)}
			</div>
			{lyrics.synced && !follow && (
				<button className="followLyrics" onClick={() => setFollow(true)}>
					{ui.followLyrics}
				</button>
			)}
		</>
	);
}

export function QueuePanel({
	call,
	ui,
	now,
	db,
	current,
	playAt,
	toggle,
	renderTrack,
}) {
	const [items, setItems] = useState(null);
	const active = useRef(null);
	const centered = useRef(-1);
	const index = now.queueIndex;
	const [range, setRange] = useState(() => [
		Math.max(0, index - 30),
		index + 60,
	]);
	useEffect(() => {
		let open = true;
		call("queueIds")
			.then((ids) => {
				if (open) setItems(ids.map((id) => db.library[db.toIds([id])[0]]));
			})
			.catch(() => {
				if (open) setItems(false);
			});
		return () => {
			open = false;
		};
	}, [call, db]);
	useLayoutEffect(() => {
		if (!items || centered.current === index) return;
		if (index < range[0] || index >= range[1]) {
			setRange([Math.max(0, index - 30), index + 60]);
		} else if (active.current) {
			const row = active.current;
			const list = row.parentElement;
			list.scrollTop =
				row.offsetTop - (list.clientHeight - row.offsetHeight) / 2;
			centered.current = index;
		}
	}, [items, index, range]);
	if (!items?.length)
		return (
			<p className="panelStatus">
				{items === null
					? ui.loadingMusic
					: items === false
						? ui.playFailed
						: ui.queueEmpty}
			</p>
		);
	return (
		<div className="queueLines">
			{range[0] > 0 && (
				<button
					className="more"
					onClick={() => setRange([Math.max(0, range[0] - 60), range[1]])}
				>
					{ui.showMore}
				</button>
			)}
			{items.slice(...range).map((item, i) => {
				const at = range[0] + i,
					selected = at === index,
					t = item ?? (selected ? current : null);
				return (
					t && (
						<button
							key={at}
							ref={selected ? active : null}
							aria-current={selected}
							className={"main" + (selected ? " active" : "")}
							onClick={() => (selected ? toggle() : playAt(at))}
						>
							{renderTrack(t)}
						</button>
					)
				);
			})}
			{items.length > range[1] && (
				<button
					className="more"
					onClick={() => setRange([range[0], range[1] + 60])}
				>
					{ui.showMore}
				</button>
			)}
		</div>
	);
}

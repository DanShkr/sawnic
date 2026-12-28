import { useEffect, useRef, useState } from "react";

function storageKey(account) {
	return account
		? "sawn.offline." + JSON.stringify([account.server, account.user])
		: null;
}
function read(key) {
	try {
		return JSON.parse(localStorage.getItem(key)) || {};
	} catch {
		return {};
	}
}

// Preserve the order and duplicates in saved playlists, but show only available copies offline.
export function offlineLibrary(account, data) {
	if (!data.offline) return data;
	const snapshot = read(storageKey(account));
	const ids = new Set(data.tracks.map((t) => t.remote));
	const playlists = (snapshot.lists || [])
		.map((l) => {
			const items = l.items.filter((id) => ids.has(id));
			return { ...l, items, count: items.length, readonly: true };
		})
		.filter((l) => l.count);
	return { ...data, playlists, favIds: snapshot.likes };
}

export function useDownloads(account, library, fav, ui, notify, api) {
	const key = storageKey(account);
	const queue = useRef(null);
	const [saved, setSaved] = useState(new Set());
	const [jobs, setJobs] = useState(new Set());
	const [auto, setAuto] = useState(false);
	const [ready, setReady] = useState(false);
	function persist(state) {
		try {
			localStorage.setItem(state.key, JSON.stringify(state.settings));
		} catch {
			notify(ui.storageError);
		}
	}
	useEffect(() => {
		setReady(false);
		setJobs(new Set());
		setSaved(new Set());
		if (!key) return;
		const settings = read(key);
		const state = {
			key,
			settings,
			waiting: new Map(),
			active: new Set(),
			saved: new Set(),
			failed: false,
		};
		queue.current = state;
		setAuto(!!settings.auto);
		api
			.list()
			.then((ids) => {
				if (queue.current !== state) return;
				state.saved = new Set(ids);
				setSaved(new Set(ids));
				setReady(true);
			})
			.catch(() => notify(ui.downloadFailed));
		return () => {
			queue.current = null;
		};
	}, [key]);

	async function drain(state) {
		if (state.running) return;
		state.running = true;
		while (queue.current === state && state.waiting.size) {
			const [id, kind] = state.waiting.entries().next().value;
			state.waiting.delete(id);
			state.active.add(id);
			const save = kind !== "remove";
			try {
				await api.change(id, save);
				if (queue.current !== state) return;
				if (save) state.saved.add(id);
				else state.saved.delete(id);
				setSaved(new Set(state.saved));
				if (!save && !state.waiting.size) notify(ui.downloadRemoved);
			} catch {
				state.failed = true;
			}
			state.active.delete(id);
			if (queue.current === state) setJobs(new Set(state.waiting.keys()));
		}
		state.running = false;
		if (queue.current === state && state.failed) notify(ui.downloadFailed);
		state.failed = false;
	}
	function enqueue(ids, kind) {
		const state = queue.current;
		if (!state || !ready) return;
		for (const id of ids) {
			if (state.active.has(id) || state.saved.has(id) === (kind !== "remove"))
				continue;
			if (kind === "auto" && state.waiting.has(id)) continue;
			state.waiting.set(id, kind);
		}
		setJobs(new Set([...state.waiting.keys(), ...state.active]));
		drain(state);
	}
	useEffect(() => {
		const state = queue.current;
		if (!state || !ready || !key) return;
		if (api.offline) {
			state.settings.auto = auto;
			persist(state);
			return;
		}
		const likes = fav.map((i) => library[i].remote);
		const liked = new Set(likes);
		const ignored = (state.settings.ignored || []).filter((id) =>
			liked.has(id),
		);
		state.settings = { ...state.settings, auto, likes, ignored };
		persist(state);
		for (const [id, kind] of state.waiting)
			if (kind === "auto" && (!auto || !liked.has(id)))
				state.waiting.delete(id);
		const skip = new Set(ignored);
		enqueue(auto ? likes.filter((id) => !skip.has(id)) : [], "auto");
	}, [ready, key, auto, fav, library, api.offline]);

	function toggle(t) {
		const state = queue.current;
		if (!state || jobs.has(t.remote)) return;
		const remove = saved.has(t.remote);
		const individual = new Set(state.settings.individual);
		if (remove) individual.delete(t.remote);
		else individual.add(t.remote);
		state.settings.individual = [...individual];
		const ignored = new Set(state.settings.ignored);
		if (remove && auto) ignored.add(t.remote);
		else ignored.delete(t.remote);
		state.settings.ignored = [...ignored];
		persist(state);
		enqueue([t.remote], remove ? "remove" : "manual");
	}
	function playlist(list) {
		const state = queue.current;
		const items = list.ids.map((id) => library[id].remote);
		const unique = [...new Set(items)];
		const count = unique.filter((id) => saved.has(id)).length;
		const working = unique.some((id) => jobs.has(id));
		const previous = state?.settings.lists?.find((l) => l.key === list.key);
		const done =
			count === unique.length &&
			previous?.title === list.title &&
			JSON.stringify(previous.items) === JSON.stringify(items);
		return {
			working,
			done,
			disabled: !ready || working || !items.length || (api.offline && !done),
			remove() {
				if (!state || !ready || !done) return;
				const other = state.settings.lists.filter((l) => l.key !== list.key);
				const keep = new Set([
					...(state.settings.likes || []),
					...(state.settings.individual || []),
				]);
				for (const l of other) for (const id of l.items) keep.add(id);
				state.settings.lists = other;
				persist(state);
				enqueue(
					unique.filter((id) => !keep.has(id)),
					"remove",
				);
				notify(ui.offlineRemoved);
			},
			label: working
				? count + " / " + unique.length
				: done
					? ui.savedOffline
					: ui.download,
			start() {
				if (!state || !ready) return;
				state.settings.lists = [
					...(state.settings.lists || []).filter((l) => l.key !== list.key),
					{ key: list.key, title: list.title, items },
				];
				persist(state);
				enqueue(unique, "manual");
			},
		};
	}
	return {
		auto,
		enable(value) {
			if (value && queue.current) queue.current.settings.ignored = [];
			setAuto(value);
		},
		ready,
		saved,
		jobs,
		toggle,
		playlist,
	};
}

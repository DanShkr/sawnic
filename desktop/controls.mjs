import { createServer } from "node:net";
import { statSync } from "node:fs";
import path from "node:path";

const labels = {
	en: {
		previoustrack: "Previous track",
		restart: "Restart or previous track",
		play: "Play",
		pause: "Pause",
		nexttrack: "Next track",
	},
	ru: {
		previoustrack: "Предыдущий трек",
		restart: "С начала или предыдущий трек",
		play: "Воспроизвести",
		pause: "Пауза",
		nexttrack: "Следующий трек",
	},
};

export function thumbnailButtons(state, language, icons, send) {
	if (state === null) return [];
	const text = labels[language] || labels.en;
	return ["previoustrack", state ? "pause" : "play", "nexttrack"].map(
		(key) => ({
			icon: icons[key],
			tooltip: key === "previoustrack" && state ? text.restart : text[key],
			click: () => send(key),
		}),
	);
}

// Chromium only publishes MPRIS after the first play. The Cinnamon preview
// also needs controls while the saved queue is still paused after startup.
export function previewSocket(directory, send) {
	if (!directory || !path.isAbsolute(directory)) return;
	try {
		const stat = statSync(directory);
		if (
			!stat.isDirectory() ||
			stat.uid !== process.getuid() ||
			(stat.mode & 0o077) !== 0
		)
			return;
	} catch {
		return;
	}
	const file = path.join(directory, "sawnic-" + process.pid + ".sock");
	if (Buffer.byteLength(file) > 106) return;
	let state = null;
	const peers = new Set();
	const message = () =>
		state === null ? "inactive\n" : state ? "playing\n" : "paused\n";
	const server = createServer((socket) => {
		peers.add(socket);
		socket.on("close", () => peers.delete(socket));
		socket.on("error", () => socket.destroy());
		socket.write(message());
		// One byte per command. No paths, arguments or account data cross this socket.
		socket.on("data", (chunk) => {
			if (chunk.length > 16) return socket.destroy();
			for (const byte of chunk) {
				if (state === null) continue;
				if (byte === 60) send("previoustrack");
				if (byte === 62) send("nexttrack");
				if (byte === 61) send(state ? "pause" : "play");
			}
		});
	});
	server.maxConnections = 16;
	server.on("error", () => server.close());
	server.listen(file);
	return {
		update(value) {
			state = value;
			for (const peer of peers) peer.write(message());
		},
		close() {
			for (const peer of peers) peer.destroy();
			server.close();
		},
	};
}

export function desktopControls(
	win,
	handle,
	nativeImage,
	onMenuChange,
	platform = process.platform,
) {
	let state = null,
		language = "en";
	const send = (key) => {
		if (state !== null && !win.isDestroyed())
			win.webContents.send("transport-action", key);
	};
	const socket =
		platform === "linux"
			? previewSocket(process.env.XDG_RUNTIME_DIR, send)
			: null;
	const icons = {};
	let retry,
		registered = false;
	function toolbar(again = true) {
		if (
			platform !== "win32" ||
			win.isDestroyed() ||
			(!win.isVisible() && !win.isMinimized())
		)
			return;
		clearTimeout(retry);
		if (state === null && !registered) return;
		const buttons = thumbnailButtons(state, language, icons, send);
		if (win.setThumbarButtons(buttons)) registered = buttons.length > 0;
		else if (again) retry = setTimeout(() => toolbar(false), 500);
	}
	if (platform === "win32") {
		for (const name of ["previoustrack", "nexttrack", "play", "pause"])
			icons[name] = nativeImage.createFromPath(
				path.join(import.meta.dirname, "taskbar", name + ".png"),
			);
		win.on("show", () => toolbar());
		win.on("restore", () => toolbar());
	}
	function update(value) {
		if (state === value) return;
		state = value;
		socket?.update(value);
		onMenuChange();
		toolbar();
	}
	handle("transport-state", (value) => {
		if (typeof value === "boolean" || value === null) update(value);
	});
	win.webContents.on("did-start-loading", () => update(null));
	win.webContents.on("render-process-gone", () => update(null));
	return {
		trayItems() {
			const items = thumbnailButtons(state, language, icons, send);
			return items.length
				? [
						...items.map(({ tooltip, click }) => ({ label: tooltip, click })),
						{ type: "separator" },
					]
				: [];
		},
		language(value) {
			language = value;
			if (state !== null) toolbar();
		},
		clear: () => update(null),
		close() {
			clearTimeout(retry);
			socket?.close();
		},
	};
}

const { contextBridge, ipcRenderer } = require("electron");
contextBridge.exposeInMainWorld("sawnic", {
	appVersion: () => ipcRenderer.invoke("app-version"),
	checkUpdates: () => ipcRenderer.invoke("check-updates"),
	openRelease: () => ipcRenderer.invoke("open-release"),
	desktopInfo: () => ipcRenderer.invoke("desktop-info"),
	desktopUpdate: (patch) => ipcRenderer.invoke("desktop-update", patch),
	desktopLanguage: (language) =>
		ipcRenderer.invoke("desktop-language", language),
	discordPortal: () => ipcRenderer.invoke("discord-portal"),
	playback: (track) => ipcRenderer.invoke("playback", track),
	discordStatus: (callback) => {
		const listener = (_, status) => callback(status);
		ipcRenderer.on("discord-status", listener);
		return () => ipcRenderer.removeListener("discord-status", listener);
	},
	restore: () => ipcRenderer.invoke("restore"),
	connect: (account) => ipcRenderer.invoke("connect", account),
	disconnect: () => ipcRenderer.invoke("disconnect"),
	load: () => ipcRenderer.invoke("load"),
	sync: () => ipcRenderer.invoke("sync"),
	lyrics: (id, artist, title) =>
		ipcRenderer.invoke("lyrics", id, artist, title),
	remember: (enabled) => ipcRenderer.invoke("remember", enabled),
	star: (id, value) => ipcRenderer.invoke("star", id, value),
	playlist: (id) => ipcRenderer.invoke("playlist", id),
	progress: (callback) => {
		const listener = (_, count) => callback(count);
		ipcRenderer.on("progress", listener);
		return () => ipcRenderer.removeListener("progress", listener);
	},
});

const { contextBridge, ipcRenderer } = require("electron");
contextBridge.exposeInMainWorld("sawn", {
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

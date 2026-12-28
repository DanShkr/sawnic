import { releaseChecker } from "./updates.mjs";
import { desktopIntegration } from "./integration.mjs";
import {
	app,
	BrowserWindow,
	protocol,
	ipcMain,
	safeStorage,
	shell,
	session,
} from "electron";
import { existsSync } from "node:fs";
import { readFile, writeFile, rm, rename } from "node:fs/promises";
import path from "node:path";
import { pathToFileURL } from "node:url";
import { Navidrome } from "./navidrome.mjs";

app.setName("Sawnic");
// Keep an existing profile intact when upgrading from the original client.
const previousProfile = path.join(app.getPath("appData"), "Sawn Music");
if (
	!app.commandLine.hasSwitch("user-data-dir") &&
	!existsSync(app.getPath("userData")) &&
	existsSync(previousProfile)
) {
	app.setPath("userData", previousProfile);
}
if (process.platform === "linux") app.setDesktopName("sawnic.desktop");
app.setAppUserModelId("space.sawn.sawnic");
protocol.registerSchemesAsPrivileged([
	{
		scheme: "sawnic",
		privileges: {
			standard: true,
			secure: true,
			stream: true,
			supportFetchAPI: true,
		},
	},
]);
if (!app.requestSingleInstanceLock()) app.quit();
else app.whenReady().then(start);
app.on("window-all-closed", () => app.quit());

async function start() {
	const icon = path.join(
		app.getAppPath(),
		"assets",
		process.platform === "win32" ? "icon.ico" : "icon.png",
	);
	const win = new BrowserWindow({
		width: 1420,
		height: 940,
		minWidth: 770,
		minHeight: 580,
		backgroundColor: "#111112",
		title: "Sawnic",
		icon,
		autoHideMenuBar: true,
		show: false,
		webPreferences: {
			preload: path.join(import.meta.dirname, "preload.cjs"),
			sandbox: true,
			contextIsolation: true,
			nodeIntegration: false,
		},
	});
	win.removeMenu();
	const page = path.join(app.getAppPath(), "dist/index.html");
	const file = path.join(app.getPath("userData"), "account.bin");
	let client,
		remembered = false;
	const canSave = () =>
		safeStorage.isEncryptionAvailable() &&
		(process.platform !== "linux" ||
			safeStorage.getSelectedStorageBackend() !== "basic_text");
	const info = () => ({
		user: client?.account.user,
		server: client?.account.server,
		canSave: canSave(),
		remembered,
	});
	function handle(name, fn) {
		ipcMain.handle(name, async (e, ...args) => {
			if (
				e.sender !== win.webContents ||
				e.senderFrame !== win.webContents.mainFrame ||
				e.senderFrame.url !== pathToFileURL(page).href
			)
				throw new Error("untrusted");
			try {
				return await fn(...args);
			} catch (err) {
				throw new Error(
					["login", "address", "empty", "pages", "api", "storage"].includes(
						err.message,
					)
						? err.message
						: "offline",
				);
			}
		});
	}
	const updates = releaseChecker(app.getVersion(), (url) =>
		shell.openExternal(url),
	);
	handle("check-updates", updates.check);
	handle("open-release", updates.open);
	handle("app-version", () => app.getVersion());
	const integration = desktopIntegration(win, handle, icon);
	async function saveAccount(account, enabled) {
		try {
			if (enabled) {
				if (!canSave()) throw new Error("storage");
				await writeFile(
					file + ".tmp",
					safeStorage.encryptString(JSON.stringify(account)),
					{ mode: 0o600 },
				);
				await rename(file + ".tmp", file);
			} else await rm(file, { force: true });
			remembered = enabled;
		} catch {
			throw new Error("storage");
		}
	}
	handle("restore", async () => {
		if (!client) {
			try {
				const encrypted = await readFile(file);
				if (!canSave()) return { ...info(), restoreFailed: true };
				client = new Navidrome(
					JSON.parse(safeStorage.decryptString(encrypted)),
				);
				remembered = true;
			} catch (error) {
				if (error.code !== "ENOENT") return { ...info(), restoreFailed: true };
			}
		}
		return info();
	});
	handle("connect", async (input) => {
		let next;
		try {
			next = new Navidrome(input);
		} catch {
			throw new Error("address");
		}
		await next.call("ping");
		await saveAccount(next.account, input.remember === true);
		client = next;
		return info();
	});
	handle("remember", async (enabled) => {
		if (!client || typeof enabled !== "boolean") throw new Error("storage");
		await saveAccount(client.account, enabled);
		return info();
	});
	handle("sync", () => client.sync());
	handle("lyrics", (id, artist, title) => client.lyrics(id, artist, title));
	handle("load", async () => {
		const data = await client.load((n) => {
			if (!win.isDestroyed()) win.webContents.send("progress", n);
		});
		if (!app.isPackaged)
			console.info("Library loaded:", data.tracks.length, "tracks");
		return data;
	});
	handle("disconnect", async () => {
		await saveAccount(null, false);
		integration.clear();
		client = undefined;
		return info();
	});
	handle("star", async (id, liked) => {
		if (typeof id !== "string" || typeof liked !== "boolean")
			throw new Error("api");
		await client.call(liked ? "star" : "unstar", { id });
	});
	handle(
		"playlist",
		async (id) =>
			(await client.call("getPlaylist", { id })).playlist?.entry?.map(
				(t) => t.id,
			) || [],
	);
	protocol.handle("sawnic", async (req) => {
		try {
			if (client) return await client.media(req);
		} catch {}
		return new Response(null, { status: 404 });
	});
	session.defaultSession.setPermissionRequestHandler((_, __, cb) => cb(false));
	win.webContents.setWindowOpenHandler(() => ({ action: "deny" }));
	win.webContents.on("will-navigate", (e) => e.preventDefault());
	win.once("ready-to-show", integration.ready);
	await win.loadFile(page);
}

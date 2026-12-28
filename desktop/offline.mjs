import { createHash } from "node:crypto";
import { createReadStream, createWriteStream } from "node:fs";
import {
	mkdir,
	readFile,
	writeFile,
	readdir,
	rename,
	rm,
	stat,
} from "node:fs/promises";
import { Readable } from "node:stream";
import { pipeline } from "node:stream/promises";
import path from "node:path";

const hash = (value) => createHash("sha256").update(value).digest("hex");
export class Downloads {
	constructor(root, client) {
		this.client = client;
		const { server, user } = client.account;
		this.folder = path.join(
			root,
			"downloads",
			hash(JSON.stringify([server, user])),
		);
		this.available = new Map();
		this.jobs = new Set();
		this.tracks = new Map();
	}
	file(id) {
		return path.join(this.folder, hash(id));
	}
	async open() {
		await mkdir(this.folder, { recursive: true, mode: 0o700 });
		for (const name of await readdir(this.folder)) {
			if (!/^[a-f0-9]{64}\.json$/.test(name)) continue;
			try {
				const item = JSON.parse(
					await readFile(path.join(this.folder, name), "utf8"),
				);
				const id = item.track.remote;
				if (
					name === hash(id) + ".json" &&
					(await stat(this.file(id))).size === item.size
				)
					this.available.set(id, item);
			} catch {}
		}
	}
	async library(refresh = false, progress) {
		let data;
		try {
			data = refresh
				? await this.client.sync()
				: await this.client.load(progress);
		} catch (err) {
			if (refresh || !this.available.size || err.message === "login") throw err;
			return {
				tracks: [...this.available.values()].map((item) => item.track),
				offline: true,
			};
		}
		if (!data) return null;
		this.tracks = new Map(data.tracks.map((t) => [t.remote, t]));
		for (const [id, item] of this.available)
			if (!this.tracks.has(id)) data.tracks.push(item.track);
		return data;
	}
	async change(id, save) {
		if (
			typeof id !== "string" ||
			typeof save !== "boolean" ||
			this.jobs.has(id)
		)
			throw Error("api");
		const file = this.file(id);
		this.jobs.add(id);
		try {
			if (!save) {
				if (!this.available.has(id)) throw Error("api");
				await rm(file, { force: true });
				this.available.delete(id);
				await rm(file + ".json", { force: true });
				return;
			}
			if (this.available.has(id)) return;
			const track = this.tracks.get(id);
			if (!track) throw Error("api");
			// Store a playable copy for formats Chromium cannot decode directly.
			const mp3 = ["wma", "aiff", "aif", "ac3", "alac"].includes(
				track.format?.toLowerCase(),
			);
			const req = new Request(
				"sawnic://stream/?" +
					new URLSearchParams({ id, ...(mp3 ? { format: "mp3" } : {}) }),
				{ signal: AbortSignal.timeout(600000) },
			);
			const response = await this.client.media(req);
			if (response.status !== 200 || !response.body) throw Error("api");
			await pipeline(
				response.body,
				createWriteStream(file + ".part", { mode: 0o600 }),
			);
			const size = (await stat(file + ".part")).size;
			const expected = Number(response.headers.get("content-length"));
			if (!size || (expected && expected !== size)) throw Error("api");
			const item = {
				track,
				size,
				type: response.headers.get("content-type"),
				mp3,
			};
			await writeFile(file + ".json.part", JSON.stringify(item), {
				mode: 0o600,
			});
			await rename(file + ".part", file);
			await rename(file + ".json.part", file + ".json");
			this.available.set(id, item);
		} finally {
			this.jobs.delete(id);
			await Promise.all(
				[".part", ".json.part"].map((s) =>
					rm(file + s, { force: true }).catch(() => {}),
				),
			);
		}
	}
	async media(req) {
		const url = new URL(req.url),
			id = url.searchParams.get("id"),
			item = this.available.get(id);
		if (
			!item ||
			url.hostname !== "stream" ||
			(url.searchParams.get("format") === "mp3" && !item.mp3)
		)
			return this.client.media(req);
		const { size, type } = item;
		const headers = {
			"Content-Type": type,
			"Accept-Ranges": "bytes",
			"Access-Control-Allow-Origin": "file://",
			"Cache-Control": "no-store",
		};
		const range = req.headers.get("range");
		let start = 0,
			end = size - 1;
		if (range) {
			const m = /^bytes=(\d*)-(\d*)$/.exec(range);
			if (m?.[1]) {
				start = +m[1];
				if (m[2]) end = Math.min(end, +m[2]);
			} else if (m?.[2]) start = Math.max(0, size - Number(m[2]));
			else start = size;
			if (start > end)
				return new Response(null, {
					status: 416,
					headers: { "Content-Range": "bytes */" + size },
				});
			headers["Content-Range"] = "bytes " + start + "-" + end + "/" + size;
		}
		headers["Content-Length"] = String(end - start + 1);
		return new Response(
			Readable.toWeb(
				createReadStream(this.file(id), { start, end, signal: req.signal }),
			),
			{ status: range ? 206 : 200, headers },
		);
	}
}

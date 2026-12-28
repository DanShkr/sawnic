import { createHash, randomBytes } from "node:crypto";

export function normalize({ server, user, password }) {
	const url = new URL(server.trim());
	if (
		url.protocol !== "https:" &&
		!(
			url.protocol === "http:" &&
			["127.0.0.1", "localhost", "[::1]"].includes(url.hostname)
		)
	)
		throw new Error("address");
	if (
		!user.trim() ||
		!password ||
		url.username ||
		url.password ||
		url.search ||
		url.hash
	)
		throw new Error("address");
	return { server: url.href.replace(/\/+$/, ""), user: user.trim(), password };
}

export class Navidrome {
	constructor(account, request = fetch) {
		this.account = normalize(account);
		this.request = request;
	}
	params(args) {
		const { user, password } = this.account;
		const s = randomBytes(16).toString("hex");
		const t = createHash("md5")
			.update(password + s)
			.digest("hex");
		return new URLSearchParams({
			u: user,
			v: "1.16.1",
			c: "SawnMusic",
			s,
			t,
			...args,
		});
	}
	endpoint(name) {
		return this.account.server + "/rest/" + name + ".view";
	}
	async call(name, args = {}) {
		const r = await this.request(this.endpoint(name), {
			method: "POST",
			body: this.params({ f: "json", ...args }),
			redirect: "error",
			signal: AbortSignal.timeout(30000),
		});
		if (!r.ok) throw new Error("offline");
		const data = (await r.json())["subsonic-response"];
		if (data?.status !== "ok")
			throw new Error(
				[40, 41, 44].includes(data?.error?.code) ? "login" : "api",
			);
		return data;
	}
	async songs(progress) {
		const songs = new Map();
		for (let offset = 0; ; ) {
			const page =
				(
					await this.call("search3", {
						query: "",
						artistCount: 0,
						albumCount: 0,
						songCount: 500,
						songOffset: offset,
					})
				).searchResult3?.song || [];
			if (!page.length) break;
			const size = songs.size;
			for (const t of page) songs.set(t.id, t);
			if (songs.size === size) throw new Error("pages");
			progress(songs.size);
			offset += page.length;
		}
		return [...songs.values()];
	}
	async load(progress = () => {}) {
		const [tracks, starred, lists, recent] = await Promise.all([
			this.songs(progress),
			this.call("getStarred2").catch(() => null),
			this.call("getPlaylists").catch(() => null),
			this.call("getAlbumList2", { type: "recent", size: 40 }).catch(
				() => null,
			),
		]);
		if (!tracks.length) throw new Error("empty");
		return {
			tracks: tracks.map((t) => ({
				remote: t.id,
				name: t.title,
				album: t.album,
				artist: t.artist,
				albumKey: t.albumId,
				artistKey: t.artistId,
				cover: t.coverArt || t.albumId,
				seconds: t.duration,
				year: t.year,
				genre: t.genre,
				plays: t.playCount,
				played: t.played,
				added: t.created,
				liked: t.starred,
				number: t.track,
				disc: t.discNumber,
				format: t.suffix,
			})),
			favIds: starred?.starred2?.song?.map((t) => t.id),
			playlists: (lists?.playlists?.playlist || []).map((l) => ({
				key: l.id,
				title: l.name,
				count: l.songCount,
				cover: l.coverArt,
			})),
			recentAlbums: (recent?.albumList2?.album || []).map((a) => a.id),
		};
	}
	async media(req) {
		const url = new URL(req.url);
		const id = url.searchParams.get("id");
		if (!id || !["cover", "stream"].includes(url.hostname))
			return new Response(null, { status: 404 });
		const stream = url.hostname === "stream";
		const headers = {};
		if (stream && req.headers.has("range"))
			headers.Range = req.headers.get("range");
		const args = stream
			? { id }
			: { id, size: url.searchParams.get("size") === "96" ? 96 : 440 };
		const dest =
			this.endpoint(stream ? "stream" : "getCoverArt") +
			"?" +
			this.params(args);
		const r = await this.request(dest, {
			headers,
			redirect: "error",
			signal: req.signal,
		});
		const mime = r.headers.get("content-type") || "";
		if (
			!r.ok ||
			!(
				stream
					? /^(audio\/|application\/(octet-stream|ogg)|video\/mp4)/i
					: /^image\/(png|jpeg|webp|gif|avif)/i
			).test(mime)
		) {
			await r.body?.cancel();
			return new Response(null, { status: r.status === 416 ? 416 : 404 });
		}
		const out = new Headers({
			"Cache-Control": stream ? "no-store" : "private, max-age=900",
		});
		for (const name of [
			"Content-Type",
			"Content-Range",
			"Accept-Ranges",
			"Content-Length",
		]) {
			if (
				r.headers.has(name) &&
				!(name === "Content-Length" && r.headers.has("content-encoding"))
			)
				out.set(name, r.headers.get(name));
		}
		return new Response(r.body, { status: r.status, headers: out });
	}
}

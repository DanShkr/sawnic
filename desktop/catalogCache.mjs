import { open, rename, rm } from "node:fs/promises";
import { randomUUID } from "node:crypto";

// Chunk the rows so a large library doesn't need another catalog-sized string.
export async function readCatalog(file) {
	const input = await open(file, "r");
	try {
		let header;
		const tracks = [];
		for await (const line of input.readLines({ autoClose: false })) {
			const row = JSON.parse(line);
			if (!header) {
				if (
					row.version !== 1 ||
					!Number.isSafeInteger(row.count) ||
					typeof row.savedAt !== "number" ||
					!row.meta ||
					!["playlists", "recentAlbums", "starredAlbums", "favIds"].every(
						(key) => row.meta[key] == null || Array.isArray(row.meta[key]),
					)
				)
					throw Error("cache");
				header = row;
			} else {
				if (
					!Array.isArray(row) ||
					row.length > 1000 ||
					row.some((t) => typeof t?.remote !== "string")
				)
					throw Error("cache");
				tracks.push(...row);
			}
		}
		if (!tracks.length || header.count !== tracks.length) throw Error("cache");
		return { ...header, tracks };
	} finally {
		await input.close();
	}
}

export async function writeCatalog(
	file,
	{ tracks, ...meta },
	revision,
	savedAt,
) {
	const tmp = file + "." + randomUUID() + ".tmp";
	const header = { version: 1, revision, savedAt, count: tracks.length, meta };
	try {
		const output = await open(tmp, "wx", 0o600);
		try {
			await output.writeFile(JSON.stringify(header) + "\n");
			for (let i = 0; i < tracks.length; i += 1000)
				await output.writeFile(
					JSON.stringify(tracks.slice(i, i + 1000)) + "\n",
				);
		} finally {
			await output.close();
		}
		await rename(tmp, file);
	} finally {
		await rm(tmp, { force: true }).catch(() => {});
	}
}

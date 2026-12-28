// Download only after the user opts in and our release check finds a newer stable tag.
export function installationManager(updater, notify) {
	let enabled = false;
	let offer,
		state = "idle",
		pending;
	function status(next) {
		state = next;
		notify(state);
	}
	if (updater) {
		updater.autoDownload = false;
		updater.autoInstallOnAppQuit = false;
		updater.allowPrerelease = false;
		updater.allowDowngrade = false;
		updater.on("error", () => {
			if (enabled) status("failed");
		});
	}
	async function prepare(tag) {
		status("downloading");
		const result = await updater.checkForUpdates();
		if (!enabled) return;
		const info = result?.updateInfo;
		if (
			!result?.isUpdateAvailable ||
			info?.version !== tag.replace(/^v/, "") ||
			!info.files?.length ||
			!info.files.every(
				(file) =>
					/^[a-zA-Z0-9._-]+$/.test(file.url) &&
					/^[A-Za-z0-9+/]{86}==$/.test(file.sha512),
			)
		)
			throw new Error("metadata");
		await updater.downloadUpdate(result.cancellationToken);
		if (enabled) status("ready");
	}
	function schedule() {
		if (!updater || !enabled || !offer || pending || state === "ready")
			return pending;
		pending = prepare(offer)
			.catch(() => {
				if (enabled) status("failed");
			})
			.finally(() => {
				pending = undefined;
			});
		return pending;
	}
	return {
		enable(value) {
			if (!updater) return { supported: false, state: "idle" };
			enabled = value === true;
			updater.autoInstallOnAppQuit = enabled;
			if (!enabled) status("idle");
			else schedule();
			return { supported: true, state };
		},
		offer(tag) {
			offer = tag;
			return schedule();
		},
	};
}

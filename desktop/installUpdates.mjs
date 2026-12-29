// Download only after the user opts in and our release check finds a newer stable tag.
export function installationManager(updater, notify) {
	let enabled = false;
	let manual, readyTag;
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
			updater.autoInstallOnAppQuit = false;
			if (enabled || manual) status("failed");
		});
	}
	async function prepare(tag) {
		status("downloading");
		const result = await updater.checkForUpdates();
		if ((!enabled && !manual) || offer !== tag) return;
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
		// The updater attaches its quit handler before downloadUpdate resolves.
		updater.autoInstallOnAppQuit = enabled;
		await updater.downloadUpdate(result.cancellationToken);
		if (offer === tag && (enabled || manual)) {
			readyTag = tag;
			updater.autoInstallOnAppQuit = enabled;
			status("ready");
		}
	}
	function schedule() {
		if (
			!updater ||
			(!enabled && !manual) ||
			!offer ||
			pending ||
			readyTag === offer
		)
			return pending;
		pending = prepare(offer)
			.catch(() => {
				updater.autoInstallOnAppQuit = false;
				if (enabled || manual) status("failed");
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
			updater.autoInstallOnAppQuit = enabled && !!readyTag;
			if (!enabled && !manual) {
				readyTag = undefined;
				status("idle");
			} else if (offer && readyTag === offer) status("ready");
			else schedule();
			return { supported: true, state };
		},
		async install(tag) {
			if (!updater || !tag || tag !== offer) throw Error("metadata");
			if (manual) return manual;
			manual = Promise.resolve()
				.then(async () => {
					await schedule();
					if (tag !== offer || tag !== readyTag) throw Error("metadata");
					updater.quitAndInstall(false, true);
				})
				.finally(() => {
					manual = undefined;
				});
			return manual;
		},
		offer(tag) {
			if (offer !== tag) {
				readyTag = undefined;
				if (updater) updater.autoInstallOnAppQuit = false;
				if (state !== "idle") status("idle");
			}
			offer = tag;
			return schedule();
		},
	};
}

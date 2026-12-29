import { useState } from "react";
import { ArrowUpCircle, RefreshCw } from "lucide-react";
import { version } from "../package.json";
import { selectRelease } from "../desktop/updates.mjs";
import { useReleaseCheck } from "../src/useReleaseCheck";

export function useMobileUpdate(checkLatest, install, ui, format) {
	const check = useReleaseCheck(checkLatest);
	const [downloading, setDownloading] = useState(false);
	const { result, automatic, dismissed, dismiss, setError } = check;
	const { tag } = result;
	async function update() {
		if (downloading || !tag) return;
		setDownloading(true);
		setError("");
		try {
			await install("installUpdate", { tag });
			dismiss(tag);
		} catch (error) {
			setError(error === "installPermission" ? error : "installError");
		} finally {
			setDownloading(false);
		}
	}
	return {
		...check,
		downloading,
		update,
		ui,
		available:
			tag && format("updateAvailable", { version: tag.replace(/^v/, "") }),
		visible: automatic && tag && tag !== dismissed,
		later: () => dismiss(tag),
	};
}

export async function mobileRelease(call) {
	return selectRelease(await call("checkUpdates"), version);
}

function UpdateAction({ state }) {
	const { ui, update, downloading } = state;
	return (
		<button
			className="primary"
			onClick={update}
			disabled={downloading || state.checking}
		>
			{downloading ? ui.install_downloading : ui.updateNow}
		</button>
	);
}

export function UpdateNotice({ state }) {
	const { ui, available, error, later } = state;
	return (
		<aside className="mobileUpdateNotice" role="status">
			<strong>
				<ArrowUpCircle size={23} />
				{available}
			</strong>
			<small>{error ? ui[error] : ui.installMobile}</small>
			<div>
				<button onClick={later} disabled={state.downloading}>
					{ui.updateLater}
				</button>
				<UpdateAction state={state} />
			</div>
		</aside>
	);
}

export function UpdateSettings({ state, Switch }) {
	const { ui, check, checking, error, result, available } = state;
	const message = checking
		? ui.checkingUpdates
		: error
			? ui[error]
			: available ||
				(result.status === "current"
					? ui.upToDate
					: result.status === "empty"
						? ui.noReleases
						: "");
	return (
		<section className="mobileUpdates">
			<div className="row">
				<h2>{ui.updates}</h2>
				<small>Sawnic {version}</small>
			</div>
			<Switch
				label={ui.autoCheck}
				hint={ui.autoCheckHint}
				value={state.automatic}
				change={state.setAutomatic}
			/>
			<button
				className="checkRelease"
				onClick={() => check(true)}
				disabled={checking || state.downloading}
			>
				<RefreshCw size={17} /> {ui.checkUpdates}
			</button>
			{message && <small role="status">{message}</small>}
			{available && <UpdateAction state={state} />}
		</section>
	);
}

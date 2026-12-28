import {
	createContext,
	useCallback,
	useContext,
	useEffect,
	useRef,
	useState,
} from "react";
import { ArrowUpCircle, ExternalLink, RefreshCw, X } from "lucide-react";
import { useLocale } from "./locale";
import { usePreference } from "./usePreference";

const Updates = createContext(null);
const interval = 12 * 60 * 60 * 1000;

export function UpdatesProvider({ children }) {
	const { ui, format } = useLocale();
	const [automatic, setAutomatic] = usePreference("automaticUpdates", true);
	const [install, setInstall] = usePreference("autoInstall", false);
	const [installer, setInstaller] = useState({
		supported: false,
		state: "idle",
	});
	useEffect(() => {
		let active = true;
		const stop = window.sawnic.installState((state) =>
			setInstaller((prev) => ({ ...prev, state })),
		);
		window.sawnic
			.autoInstall(automatic && install)
			.then((value) => {
				if (active) setInstaller(value);
			})
			.catch(() => {
				if (active) setInstaller({ supported: false, state: "idle" });
			});
		return () => {
			active = false;
			stop();
		};
	}, [automatic, install]);
	const [dismissed, dismiss] = usePreference("dismissedRelease", "");
	const [version, setVersion] = useState("");
	const [result, setResult] = useState({});
	const [checking, setChecking] = useState(false);
	const [error, setError] = useState("");
	const busy = useRef(false);
	const lastAttempt = useRef(0);

	const check = useCallback(
		async (manual = false) => {
			if (busy.current || (!manual && Date.now() - lastAttempt.current < 60000))
				return;
			lastAttempt.current = Date.now();
			busy.current = true;
			setChecking(true);
			setError("");
			try {
				const next = await window.sawnic.checkUpdates();
				setResult(next);
				if (manual && next.tag) dismiss(next.tag);
			} catch {
				lastAttempt.current = 0;
				setError("updateFailed");
			} finally {
				busy.current = false;
				setChecking(false);
			}
		},
		[dismiss],
	);

	useEffect(() => {
		window.sawnic
			.appVersion()
			.then(setVersion)
			.catch(() => setError("updateFailed"));
	}, []);
	useEffect(() => {
		if (!automatic) return;
		const startup = setTimeout(() => check(), 5000);
		const repeat = setInterval(() => check(), interval);
		function online() {
			if (Date.now() - lastAttempt.current >= interval) check();
		}
		window.addEventListener("online", online);
		return () => {
			clearTimeout(startup);
			clearInterval(repeat);
			window.removeEventListener("online", online);
		};
	}, [automatic, check]);

	const tag = result.tag;
	const available =
		tag && format("updateAvailable", { version: tag.replace(/^v/, "") });
	async function open() {
		try {
			await window.sawnic.openRelease();
			dismiss(tag);
			setError("");
		} catch {
			setError("releaseFailed");
		}
	}
	return (
		<Updates.Provider
			value={{
				automatic,
				setAutomatic,
				install,
				setInstall,
				installer,
				version,
				available,
				checking,
				check,
				open,
				error,
				status: result.status,
			}}
		>
			{children}
			{automatic && tag && tag !== dismissed && (
				<aside className="updateNotice" role="status">
					<ArrowUpCircle size={23} aria-hidden="true" />
					<div>
						<strong>{available}</strong>
						{installer.state !== "idle" && (
							<small>{ui["install_" + installer.state]}</small>
						)}
						<button className="releaseLink" onClick={open}>
							{ui.viewRelease} <ExternalLink size={14} />
						</button>
						{error === "releaseFailed" && <small>{ui[error]}</small>}
					</div>
					<button
						className="icon"
						aria-label={ui.close}
						onClick={() => dismiss(tag)}
					>
						<X size={18} />
					</button>
				</aside>
			)}
		</Updates.Provider>
	);
}

export function AppVersion() {
	const { version } = useContext(Updates);
	return version ? (
		<small className="appVersion">Sawnic {version}</small>
	) : null;
}

export function UpdateSettings({ Toggle }) {
	const { ui } = useLocale();
	const {
		automatic,
		setAutomatic,
		install,
		setInstall,
		installer,
		available,
		checking,
		check,
		open,
		error,
		status,
	} = useContext(Updates);
	const message = checking
		? ui.checkingUpdates
		: error
			? ui[error]
			: available ||
				(status === "current"
					? ui.upToDate
					: status === "empty"
						? ui.noReleases
						: "");
	return (
		<section className="updateSettings" aria-label={ui.updates}>
			<div className="updateHeading">
				<strong>{ui.updates}</strong>
				<button
					className="releaseLink"
					onClick={() => check(true)}
					disabled={checking}
				>
					<RefreshCw size={14} className={checking ? "spin" : ""} />
					{ui.checkUpdates}
				</button>
			</div>
			{message && <small role="status">{message}</small>}
			{available && (
				<button className="releaseLink" onClick={open}>
					{ui.viewRelease} <ExternalLink size={14} />
				</button>
			)}
			<Toggle
				label={ui.autoCheck}
				description={ui.autoCheckHint}
				checked={automatic}
				onChange={(on) => {
					setAutomatic(on);
					if (!on) setInstall(false);
				}}
			/>
			<Toggle
				label={ui.autoInstall}
				description={
					!installer.supported
						? ui.installUnavailable
						: installer.state !== "idle"
							? ui["install_" + installer.state]
							: ui.installHint
				}
				checked={installer.supported && automatic && install}
				disabled={!installer.supported}
				onChange={(on) => {
					if (on) setAutomatic(true);
					setInstall(on);
				}}
			/>
		</section>
	);
}

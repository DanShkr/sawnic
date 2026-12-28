import { useEffect, useRef, useState } from "react";
import {
	PanelsTopLeft,
	Palette,
	PanelLeft,
	Plug,
	ExternalLink,
} from "lucide-react";
import { LanguageSelect, useLocale } from "./locale";
import { Appearance } from "./features";

export function usePreference(key, defaultValue) {
	const [value, setValue] = useState(() => {
		try {
			const stored = JSON.parse(localStorage.getItem("sawn." + key));
			if (
				Array.isArray(defaultValue)
					? Array.isArray(stored)
					: typeof stored === typeof defaultValue
			)
				return stored;
		} catch {}
		return defaultValue;
	});
	useEffect(() => {
		try {
			localStorage.setItem("sawn." + key, JSON.stringify(value));
		} catch {}
	}, [key, value]);
	return [value, setValue];
}
function Toggle({
	label,
	description,
	checked,
	disabled,
	onChange,
	icon: Icon,
}) {
	return (
		<label className="prefToggle">
			{Icon && <Icon size={18} />}
			<span>
				{label}
				{description && <small>{description}</small>}
			</span>
			<input
				type="checkbox"
				role="switch"
				aria-label={label}
				disabled={disabled}
				checked={checked}
				onChange={(e) => onChange(e.target.checked)}
			/>
		</label>
	);
}
const tabs = [
	["general", PanelsTopLeft],
	["appearance", Palette],
	["sidebar", PanelLeft],
	["integrations", Plug],
];
export function Preferences({
	account,
	remember,
	saving,
	syncError,
	format,
	dense,
	setDense,
	sections,
	hidden,
	setHidden,
}) {
	const { ui } = useLocale();
	const [tab, setTab] = useState("general");
	const [prefs, setPrefs] = useState(null),
		[busy, setBusy] = useState(false),
		[error, setError] = useState(false);
	const [draft, setDraft] = useState("");
	const tabsRef = useRef(null);
	useEffect(() => {
		let mounted = true;
		window.sawnic
			.desktopInfo()
			.then((state) => {
				if (mounted) {
					setPrefs(state);
					setDraft(state.appId);
				}
			})
			.catch(() => setError(true));
		const stop = window.sawnic.discordStatus((status) =>
			setPrefs((last) => last && { ...last, status }),
		);
		return () => {
			mounted = false;
			stop();
		};
	}, []);
	async function update(patch) {
		setBusy(true);
		setError(false);
		try {
			setPrefs(await window.sawnic.desktopUpdate(patch));
		} catch {
			setError(true);
		} finally {
			setBusy(false);
		}
	}
	const valid = /^[1-9]\d{16,19}$/.test(draft);
	const changed = draft !== prefs?.appId;
	function navigate(e) {
		const step = { ArrowLeft: -1, ArrowRight: 1 }[e.key];
		if (!step) return;
		e.preventDefault();
		e.stopPropagation();
		const i =
			(tabs.findIndex(([t]) => t === tab) + step + tabs.length) % tabs.length;
		setTab(tabs[i][0]);
		tabsRef.current.children[i].focus();
	}
	return (
		<>
			<div
				className="prefTabs"
				role="tablist"
				aria-label={ui.settings}
				onKeyDown={navigate}
				ref={tabsRef}
			>
				{tabs.map(([id, Icon]) => (
					<button
						type="button"
						key={id}
						id={"tab-" + id}
						role="tab"
						aria-selected={tab === id}
						tabIndex={tab === id ? 0 : -1}
						aria-controls="pref-body"
						onClick={() => setTab(id)}
					>
						<Icon size={18} />
						{ui[id]}
					</button>
				))}
			</div>
			<div
				role="tabpanel"
				className="prefBody"
				id="pref-body"
				aria-labelledby={"tab-" + tab}
			>
				{error && <p role="alert">{ui.prefFailed}</p>}
				{tab === "general" && (
					<>
						<LanguageSelect />
						{prefs && (
							<>
								<Toggle
									label={ui.autostart}
									checked={prefs.autostart}
									disabled={busy}
									onChange={(autostart) => update({ autostart })}
								/>
								<Toggle
									label={ui.closeToTray}
									description={prefs.trayAvailable ? ui.trayHint : ui.noTray}
									checked={prefs.closeToTray && prefs.trayAvailable}
									disabled={busy || !prefs.trayAvailable}
									onChange={(closeToTray) => update({ closeToTray })}
								/>
							</>
						)}
						{account.canSave ? (
							<Toggle
								label={ui.remember}
								checked={account.remembered}
								disabled={saving}
								onChange={remember}
							/>
						) : (
							<p>{ui.sessionOnly}</p>
						)}
						<dl className="sourceInfo">
							<div>
								<dt>{ui.server}</dt>
								<dd>Navidrome</dd>
							</div>
							{format && (
								<div>
									<dt>{ui.trackFormat}</dt>
									<dd>{format.toUpperCase()}</dd>
								</div>
							)}
						</dl>
						{syncError && <p role="status">{ui.syncError}</p>}
					</>
				)}
				{tab === "appearance" && (
					<>
						<Appearance />
						<Toggle label={ui.compact} checked={dense} onChange={setDense} />
					</>
				)}
				{tab === "sidebar" && (
					<>
						<small className="prefHint">{ui.sidebarHint}</small>
						{sections.map(([key, Icon]) => (
							<Toggle
								key={key}
								label={ui[key]}
								icon={Icon}
								checked={!hidden.includes(key)}
								onChange={(on) =>
									setHidden((prev) =>
										on ? prev.filter((k) => k !== key) : [...prev, key],
									)
								}
							/>
						))}
						<button
							className="resetNav"
							disabled={!hidden.length}
							onClick={() => setHidden([])}
						>
							{ui.showAll}
						</button>
					</>
				)}
				{tab === "integrations" && prefs && (
					<>
						<Toggle
							label="Discord Rich Presence"
							checked={prefs.discord}
							description={ui.discordHint}
							disabled={busy || (!valid && !prefs.discord)}
							onChange={(discord) =>
								update(discord ? { discord, appId: draft } : { discord })
							}
						/>
						<div className="discordConfig">
							<label>
								Application ID
								<input
									inputMode="numeric"
									autoComplete="off"
									maxLength={20}
									value={draft}
									onChange={(e) => setDraft(e.target.value.trim())}
									placeholder={ui.discordPlaceholder}
									aria-invalid={Boolean(draft && !valid)}
								/>
							</label>
							{draft && !valid && <small role="alert">{ui.badId}</small>}
							{changed && (valid || !draft) && (
								<button
									className="primary"
									disabled={busy}
									onClick={() =>
										update({ appId: draft, discord: prefs.discord && !!draft })
									}
								>
									{ui.saveId}
								</button>
							)}
							<small role="status" className={"discordState " + prefs.status}>
								{ui["discord_" + prefs.status]}
							</small>
							<small>{ui.discordHelp}</small>
							<button
								className="portalLink"
								onClick={() =>
									window.sawnic.discordPortal().catch(() => setError(true))
								}
							>
								Discord Developer Portal <ExternalLink size={15} />
							</button>
						</div>
					</>
				)}
			</div>
		</>
	);
}

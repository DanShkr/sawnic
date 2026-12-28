import path from "node:path";
import {
	mkdirSync,
	writeFileSync,
	readFileSync,
	renameSync,
	rmSync,
} from "node:fs";

export function startupManager(
	app,
	{
		platform = process.platform,
		env = process.env,
		execPath = process.execPath,
	} = {},
) {
	const args = [...(app.isPackaged ? [] : [app.getAppPath()]), "--autostart"];
	const options = { path: execPath, args };
	if (platform !== "linux") {
		return {
			enabled: () => app.getLoginItemSettings(options).openAtLogin,
			set: (enabled) =>
				app.setLoginItemSettings({ ...options, openAtLogin: enabled }),
		};
	}
	const directory = path.join(
		env.XDG_CONFIG_HOME || path.join(app.getPath("home"), ".config"),
		"autostart",
	);
	const file = path.join(directory, "sawnic.desktop");
	const quote = (s) =>
		'"' +
		s
			.replaceAll("%", "%%")
			.replace(/["`$\\]/g, (m) => "\\" + m)
			.replaceAll("\\", "\\\\") +
		'"';
	const exec = [execPath, "--class=sawnic", ...args].map(quote).join(" ");
	return {
		enabled() {
			try {
				const content = readFileSync(file, "utf8");
				return (
					/^Exec=/m.test(content) &&
					!/^Hidden=true|^X-GNOME-Autostart-enabled=false/m.test(content)
				);
			} catch {
				return false;
			}
		},
		set(enabled) {
			if (!enabled) {
				rmSync(file, { force: true });
				return;
			}
			mkdirSync(directory, { recursive: true });
			writeFileSync(
				file + ".tmp",
				[
					"[Desktop Entry]",
					"Type=Application",
					"Name=Sawnic",
					"Icon=sawnic",
					"Exec=" + exec,
					"StartupWMClass=sawnic",
					"Terminal=false",
					"X-GNOME-Autostart-enabled=true",
					"",
				].join("\n"),
				{ mode: 0o600 },
			);
			renameSync(file + ".tmp", file);
		},
	};
}

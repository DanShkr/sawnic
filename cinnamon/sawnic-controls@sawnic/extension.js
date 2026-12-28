// Cinnamon 6.6, grouped-window-list@cinnamon.org. No changes to the applet on disk.
const { Gio, GLib, St } = imports.gi;
const AppletManager = imports.ui.appletManager;
const groupId = "grouped-window-list@cinnamon.org";
const subscriptions = new Map();
const bars = new Map();
let changed = 0,
	retry = 0;

function attach(thumb) {
	const win = thumb?.metaWindow;
	if (!win || win.get_wm_class()?.toLowerCase() !== "sawnic" || bars.has(thumb))
		return;
	const pid = win.get_pid();
	if (!(pid > 0)) return;
	const path = GLib.build_filenamev([
		GLib.get_user_runtime_dir(),
		"sawnic-" + pid + ".sock",
	]);
	if (!GLib.file_test(path, GLib.FileTest.EXISTS)) return;
	const cancel = new Gio.Cancellable();
	let channel;
	const bar = new St.BoxLayout({ style: "spacing: 0px; padding-top: 5px;" });
	const wrapper = new St.Bin({
		x_align: St.Align.MIDDLE,
		reactive: true,
		child: bar,
	});
	// Cinnamon recreates its window preview on each bubbled enter event.
	// Keep crossings between buttons local while allowing real entry and exit.
	function withinControls(_actor, event) {
		const other = event.get_related();
		return !!other && (other === wrapper || wrapper.contains(other));
	}
	wrapper.connect("enter-event", withinControls);
	wrapper.connect("leave-event", withinControls);
	bars.set(thumb, wrapper);
	wrapper.connect("destroy", () => {
		bars.delete(thumb);
		cancel.cancel();
		if (channel) channel.close_async(0, null, null);
	});
	function add(icon, byte) {
		const symbol = new St.Icon({
			icon_name: icon,
			icon_type: St.IconType.SYMBOLIC,
			icon_size: 17,
		});
		const button = new St.Button({
			can_focus: true,
			reactive: true,
			track_hover: true,
			child: symbol,
		});
		const base = "padding: 6px 9px; border-radius: 12px;";
		button.set_style(base);
		button.connect("notify::hover", () =>
			button.set_style(
				base +
					(button.hover ? " background-color: rgba(130,130,130,0.35);" : ""),
			),
		);
		button.connect("clicked", () => {
			if (!channel || cancel.is_cancelled()) return;
			channel
				.get_output_stream()
				.write_bytes_async(
					new GLib.Bytes(new Uint8Array([byte])),
					0,
					cancel,
					(stream, result) => {
						try {
							stream.write_bytes_finish(result);
						} catch {
							if (!cancel.is_cancelled()) wrapper.destroy();
						}
					},
				);
		});
		bar.add_actor(button);
		return symbol;
	}
	add("media-skip-backward", 60);
	const middle = add("media-playback-start", 61);
	add("media-skip-forward", 62);
	thumb.actor.add_actor(wrapper);
	function receive(stream) {
		stream.read_line_async(0, cancel, (input, result) => {
			if (cancel.is_cancelled()) return;
			try {
				const [state] = input.read_line_finish_utf8(result);
				if (!state) {
					wrapper.destroy();
					return;
				}
				wrapper.visible = state === "playing" || state === "paused";
				middle.icon_name =
					state === "playing" ? "media-playback-pause" : "media-playback-start";
				receive(input);
			} catch {
				wrapper.destroy();
			}
		});
	}
	const client = new Gio.SocketClient();
	client.connect_async(
		new Gio.UnixSocketAddress({ path }),
		cancel,
		(source, result) => {
			if (cancel.is_cancelled()) return;
			try {
				channel = source.connect_finish(result);
				receive(
					new Gio.DataInputStream({ base_stream: channel.get_input_stream() }),
				);
			} catch {
				wrapper.destroy();
			}
		},
	);
}

function sync() {
	const defs = AppletManager.filterDefinitionsByUUID(groupId);
	const applets = defs.map((d) => d.applet).filter((a) => a?.state?.connect);
	for (const [app, id] of subscriptions) {
		if (applets.includes(app)) continue;
		app.state?.disconnect?.(id);
		subscriptions.delete(app);
	}
	for (const app of applets) {
		if (subscriptions.has(app)) continue;
		const id = app.state.connect(
			"thumbnailMenuOpen",
			({ thumbnailMenuOpen }) => {
				if (!thumbnailMenuOpen) return;
				try {
					for (const ws of app.workspaces || [])
						for (const group of ws?.appGroups || [])
							for (const thumb of group?.hoverMenu?.appThumbnails || [])
								attach(thumb);
				} catch (error) {
					global.logError(error);
				}
			},
		);
		subscriptions.set(app, id);
	}
	return defs.length > 0 && applets.length === defs.length;
}
function watch() {
	if (retry) GLib.source_remove(retry);
	let attempts = 0;
	retry = GLib.timeout_add(GLib.PRIORITY_DEFAULT, 750, () => {
		if (!sync() && ++attempts < 20) return GLib.SOURCE_CONTINUE;
		retry = 0;
		return GLib.SOURCE_REMOVE;
	});
}
function init() {}
function enable() {
	changed = global.settings.connect("changed::enabled-applets", watch);
	if (!sync()) watch();
}
function disable() {
	if (retry) GLib.source_remove(retry);
	retry = 0;
	if (changed) global.settings.disconnect(changed);
	changed = 0;
	for (const [app, id] of subscriptions) app.state?.disconnect?.(id);
	subscriptions.clear();
	for (const actor of bars.values()) actor.destroy();
	bars.clear();
}

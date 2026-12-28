export const bands = [60, 150, 400, 1000, 2500, 10000];
export const presets = {
	flat: [0, 0, 0, 0, 0, 0],
	bass: [6, 4, 1, 0, 0, 0],
	vocal: [-2, -1, 1, 3, 3, 1],
	bright: [-1, 0, 0, 1, 3, 5],
	rock: [4, 2, -1, -2, 2, 4],
};
export function validBands(values) {
	return values.length === bands.length &&
		values.every((v) => Number.isInteger(v) && Math.abs(v) <= 12)
		? values
		: presets.flat;
}

// Leave room for boosted bands, including the overlap of adjacent filters.
export function headroom(values) {
	return 10 ** (-Math.max(0, ...values) / 20);
}

// Relative to the ReplayGain reference. Without peak metadata, avoid boosting.
export function trackGain(tags, level) {
	if (!Number.isFinite(tags?.trackGain)) return 1;
	const offset = level === "quiet" ? -1 : level === "loud" ? 7 : 4;
	const peak = tags.trackPeak;
	const ceiling = Number.isFinite(peak) && peak > 0 ? Math.min(4, 1 / peak) : 1;
	return Math.min(ceiling, 10 ** ((tags.trackGain + offset) / 20));
}

export function remaining(a) {
	return (a.duration - a.currentTime) / a.playbackRate;
}
export function transitionLength(seconds, a, nextSeconds, nextRate) {
	if (
		!a ||
		a.paused ||
		a.ended ||
		a.seeking ||
		!Number.isFinite(a.duration) ||
		!seconds
	)
		return 0;
	return Math.max(
		0,
		Math.min(
			seconds,
			a.duration / a.playbackRate / 3,
			nextSeconds > 0 ? nextSeconds / nextRate / 3 : seconds,
		),
	);
}

// Both players feed the same EQ. Only their individual gains change during a fade.
export function createMixer(context) {
	const input = context.createGain();
	let tail = input;
	const filters = bands.map((frequency, i) => {
		const node = context.createBiquadFilter();
		node.type =
			i === 0 ? "lowshelf" : i === bands.length - 1 ? "highshelf" : "peaking";
		node.frequency.value = frequency;
		node.Q.value = 1;
		tail.connect(node);
		tail = node;
		return node;
	});
	const master = context.createGain();
	tail.connect(master).connect(context.destination);
	const channels = new Map();
	function channel(a) {
		if (!channels.has(a)) {
			const gain = context.createGain();
			const trim = context.createGain();
			context
				.createMediaElementSource(a)
				.connect(trim)
				.connect(gain)
				.connect(input);
			channels.set(a, { fade: gain.gain, trim: trim.gain });
		}
		return channels.get(a);
	}
	function ramp(a, to, duration = 0) {
		const value = channel(a).fade,
			now = context.currentTime;
		value.cancelAndHoldAtTime(now);
		if (duration) value.linearRampToValueAtTime(to, now + duration);
		else value.setValueAtTime(to, now);
	}
	let outgoing, timer, seconds;
	function finish() {
		clearTimeout(timer);
		timer = null;
		if (!outgoing) return;
		outgoing.pause();
		outgoing.removeAttribute("src");
		outgoing.load();
		outgoing = null;
	}
	function cancel() {
		finish();
		for (const [a] of channels) ramp(a, 1);
	}
	return {
		equalize(values) {
			filters.forEach((f, i) =>
				f.gain.setTargetAtTime(values[i], context.currentTime, 0.015),
			);
			input.gain.setTargetAtTime(headroom(values), context.currentTime, 0.015);
		},
		volume(value) {
			for (const a of channels.keys()) a.volume = value;
		},
		swap(a, length) {
			cancel();
			if (!length) return;
			outgoing = a;
			seconds = length;
		},
		normalize(a, value) {
			channels.get(a)?.trim.setTargetAtTime(value, context.currentTime, 0.02);
		},
		sleep(value) {
			master.gain.setTargetAtTime(value, context.currentTime, 0.06);
		},
		start(a, value = 1) {
			const trim = channel(a).trim;
			trim.cancelScheduledValues(context.currentTime);
			trim.setValueAtTime(value, context.currentTime);
			if (context.state === "suspended") context.resume();
			ramp(a, outgoing ? 0 : 1);
		},
		// Wait for real samples from the new stream before fading the old one.
		playing(a) {
			if (!outgoing || timer != null) return;
			const duration = Math.min(seconds, remaining(outgoing));
			if (!(duration > 0.04) || outgoing.ended || outgoing.paused)
				return cancel();
			ramp(outgoing, 0, duration);
			ramp(a, 1, duration);
			timer = setTimeout(finish, duration * 1000 + 25);
		},
		cancel,
		close() {
			finish();
			context.close();
		},
	};
}

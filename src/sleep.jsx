import { useEffect, useRef, useState } from "react";
import { useLocale } from "./locale";
import { remaining } from "./sound";

export function useSleep(audio, sound, setPlaying) {
	const [until, setUntil] = useState(null);
	const [left, setLeft] = useState(null);
	const tick = useRef(null);
	const end = until === "end";
	function cancel() {
		setUntil(null);
		setLeft(null);
		sound.sleep(1);
	}
	function pause() {
		sound.cancel();
		audio.current.pause();
		setPlaying(false);
		cancel();
	}
	tick.current = () => {
		const seconds = end
			? remaining(audio.current)
			: (until - Date.now()) / 1000;
		if (!end && seconds <= 0) {
			pause();
			return;
		}
		if (!Number.isFinite(seconds)) {
			setLeft(null);
			sound.sleep(1);
			return;
		}
		setLeft(Math.max(0, Math.ceil(seconds)));
		sound.sleep(Math.min(1, Math.max(0, seconds / 15)));
	};
	useEffect(() => {
		if (!until) return;
		tick.current();
		const interval = setInterval(() => tick.current(), 250);
		return () => clearInterval(interval);
	}, [until]);
	return {
		end,
		active: !!until,
		left,
		cancel,
		pause,
		start: (minutes) =>
			setUntil(minutes === "end" ? "end" : Date.now() + minutes * 60000),
		extend: () => setUntil((t) => t + 900000),
	};
}
export function SleepPanel({ sleep, close, countdown }) {
	const { ui } = useLocale();
	const choose = (value) => {
		sleep.start(value);
		close();
	};
	return (
		<div className="sleepPanel">
			{sleep.active && (
				<div className="timerActive">
					<strong>{countdown}</strong>
					{!sleep.end && (
						<button className="subtle" onClick={sleep.extend}>
							+15 {ui.minutes}
						</button>
					)}
					<button
						className="subtle"
						onClick={() => {
							sleep.cancel();
							close();
						}}
					>
						{ui.cancelTimer}
					</button>
				</div>
			)}
			<div className="eqPresets">
				{[5, 10, 15, 30, 45, 60].map((m) => (
					<button type="button" key={m} onClick={() => choose(m)}>
						{m} {ui.minutes}
					</button>
				))}
				<button
					type="button"
					aria-pressed={sleep.end}
					onClick={() => choose("end")}
				>
					{ui.endTrack}
				</button>
			</div>
			<form
				onSubmit={(e) => {
					e.preventDefault();
					choose(e.currentTarget.minutes.valueAsNumber);
				}}
			>
				<label htmlFor="timerLength">{ui.customMinutes}</label>
				<div className="row">
					<input
						type="number"
						id="timerLength"
						required
						min={1}
						max={1440}
						name="minutes"
						defaultValue={20}
					/>
					<button className="primary">{ui.startTimer}</button>
				</div>
			</form>
		</div>
	);
}

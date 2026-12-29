import { useState, useCallback, useEffect, useRef } from "react";
import { usePreference } from "./usePreference";

const interval = 12 * 60 * 60 * 1000;

export function useReleaseCheck(request) {
	const [automatic, setAutomatic] = usePreference("automaticUpdates", true);
	const [dismissed, dismiss] = usePreference("dismissedRelease", "");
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
				const next = await request();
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
		[request, dismiss],
	);

	useEffect(() => {
		if (!automatic) return;
		const startup = setTimeout(() => check(), 5000);
		const repeat = setInterval(() => check(), interval);
		function resume() {
			if (!document.hidden && Date.now() - lastAttempt.current >= interval)
				check();
		}
		window.addEventListener("online", resume);
		document.addEventListener("visibilitychange", resume);
		return () => {
			clearTimeout(startup);
			clearInterval(repeat);
			window.removeEventListener("online", resume);
			document.removeEventListener("visibilitychange", resume);
		};
	}, [automatic, check]);

	return {
		automatic,
		setAutomatic,
		dismissed,
		dismiss,
		result,
		check,
		checking,
		error,
		setError,
	};
}

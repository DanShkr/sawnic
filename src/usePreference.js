import { useState, useEffect } from "react";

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

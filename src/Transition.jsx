import { cloneElement, useLayoutEffect, useRef, useState } from "react";

// Keep the last frame for a short exit. No input should reach a closing panel.
export function Transition({ children }) {
	const previous = useRef(null);
	const [, redraw] = useState(0);
	const visible = !!children;
	useLayoutEffect(() => {
		if (children) previous.current = children;
	});
	useLayoutEffect(() => {
		if (visible || !previous.current) return;
		const finish = () => {
			previous.current = null;
			redraw((n) => n + 1);
		};
		if (window.matchMedia("(prefers-reduced-motion: reduce)").matches) {
			finish();
			return;
		}
		const timeout = setTimeout(finish, 135);
		return () => clearTimeout(timeout);
	}, [visible]);
	if (children) return children;
	return previous.current
		? cloneElement(previous.current, {
				"data-leaving": "",
				"aria-hidden": true,
				inert: "",
			})
		: null;
}

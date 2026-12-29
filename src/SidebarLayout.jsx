import { useEffect, useState } from "react";
import { useLocale } from "./locale";
import { usePreference } from "./usePreference";
import {
	iconsWidth,
	minimum,
	sidebarKey,
	sidebarLimits,
	sidebarWidth,
} from "./sidebar";

// Keep live drag updates local so the player and library don't re-render on every move.
export function SidebarLayout({ className, onClick, children }) {
	const { ui } = useLocale();
	const [saved, save] = usePreference("sidebarWidth", 0);
	const [collapsed, collapse] = usePreference("sidebarCollapsed", false);
	const [viewport, setViewport] = useState(window.innerWidth);
	const [drag, setDrag] = useState(null);
	useEffect(() => {
		const resize = () => {
			setViewport(window.innerWidth);
			setDrag(null);
		};
		window.addEventListener("resize", resize);
		return () => window.removeEventListener("resize", resize);
	}, []);
	const { initial, max } = sidebarLimits(viewport);
	const expanded =
		saved >= minimum && Number.isFinite(saved) ? Math.min(saved, max) : initial;
	const resting = collapsed ? iconsWidth : expanded;
	const width = drag?.preview ?? resting;
	const compact = width === iconsWidth;
	function commit(next) {
		if (next !== iconsWidth && next !== expanded) save(next);
		collapse(next === iconsWidth);
	}
	function begin(e) {
		if (!e.isPrimary || e.button !== 0 || drag) return;
		e.currentTarget.setPointerCapture(e.pointerId);
		setDrag({ id: e.pointerId, x: e.clientX });
	}
	function targetWidth(e) {
		const delta = e.clientX - drag.x;
		return Math.abs(delta) < 3 ? resting : sidebarWidth(resting + delta, max);
	}
	function move(e) {
		if (drag?.id !== e.pointerId) return;
		const preview = targetWidth(e);
		if (preview !== width) setDrag({ ...drag, preview });
	}
	function end(e) {
		if (drag?.id !== e.pointerId) return;
		commit(targetWidth(e));
		setDrag(null);
	}
	function keyDown(e) {
		if (drag && e.key === "Escape") {
			e.stopPropagation();
			setDrag(null);
			return;
		}
		if (drag || e.altKey || e.ctrlKey || e.metaKey) return;
		const next = sidebarKey(e.key, width, max, expanded);
		if (next !== undefined) {
			e.preventDefault();
			commit(next);
		}
	}
	return (
		<div
			className={"app " + (compact ? "compact " : "") + className}
			style={{ "--sidebar-width": width + "px" }}
			data-resizing={drag ? "" : undefined}
			onClick={onClick}
		>
			{children}
			<div
				className="sidebarDivider"
				role="separator"
				aria-orientation="vertical"
				aria-label={ui.sidebar}
				aria-controls="librarySidebar"
				aria-valuenow={width}
				aria-valuemin={iconsWidth}
				aria-valuemax={max}
				title={ui.resizeSidebar}
				tabIndex={0}
				onPointerDown={begin}
				onPointerMove={move}
				onPointerUp={end}
				onPointerCancel={() => setDrag(null)}
				onLostPointerCapture={(e) => {
					if (drag?.id === e.pointerId) setDrag(null);
				}}
				onDoubleClick={() => commit(compact ? expanded : iconsWidth)}
				onKeyDown={keyDown}
			/>
		</div>
	);
}

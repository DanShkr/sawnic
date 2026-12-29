export const iconsWidth = 76;
export const minimum = 184;

// Keep the search centered on the window, even at the smallest desktop size.
export function sidebarLimits(viewport) {
	const max = Math.max(
		minimum,
		Math.min(460, Math.floor((viewport - 280) / 2)),
	);
	const initial = Math.min(
		max,
		Math.max(216, Math.min(268, Math.round(viewport * 0.17))),
	);
	return { initial, max };
}

export function sidebarWidth(requested, max) {
	if (requested < (minimum + iconsWidth) / 2) return iconsWidth;
	return Math.min(max, Math.max(minimum, Math.round(requested)));
}

export function sidebarKey(key, width, max, expanded) {
	switch (key) {
		case "Home":
			return iconsWidth;
		case "End":
			return max;
		case "Enter":
			return width === iconsWidth ? expanded : iconsWidth;
		case "ArrowLeft":
			return width <= minimum ? iconsWidth : Math.max(minimum, width - 16);
		case "ArrowRight":
			return width === iconsWidth ? minimum : Math.min(max, width + 16);
	}
}

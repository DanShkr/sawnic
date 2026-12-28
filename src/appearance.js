export const themes = ["dark", "light", "oled", "linen"];

// Bright swatches and artwork, with a deeper text color for light surfaces.
export const accents = {
	orange: ["#ff7238", "#aa3908"],
	amber: ["#ffc047", "#865200"],
	coral: ["#ff8073", "#ac3027"],
	rose: ["#ff789b", "#ab174f"],
	lilac: ["#efa0ff", "#9437a3"],
	purple: ["#b79aff", "#6f3ccc"],
	blue: ["#69adff", "#115bad"],
	teal: ["#52cfcd", "#006865"],
	green: ["#5fda91", "#006b40"],
	lime: ["#bbde57", "#506700"],
};

export function palette(theme, accent) {
	const name = themes.includes(theme) ? theme : "dark";
	const light = name === "light" || name === "linen";
	const [color, ink] = Object.hasOwn(accents, accent)
		? accents[accent]
		: accents.orange;
	return {
		name,
		mode: light ? "light" : "dark",
		color,
		active: light ? ink : color,
	};
}

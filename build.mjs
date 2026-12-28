import { build } from "esbuild";
import { readFileSync as read, mkdirSync, writeFileSync } from "node:fs";

const inline = (path, type) =>
	"data:" + type + ";base64," + read("assets/" + path).toString("base64");
const { outputFiles } = await build({
	entryPoints: ["src/app.jsx"],
	write: false,
	bundle: true,
	minify: true,
	target: ["chrome105", "firefox106", "safari16"],
	jsx: "automatic",
	define: { "process.env.NODE_ENV": '"production"', __PREVIEW__: "true" },
});
const css = read("src/app.css", "utf8")
	.replace("ARTWORK", () => inline("sleeves.png", "image/png"))
	.replace("SAWN", () => inline("sawn.svg", "image/svg+xml"))
	.replace("RUBIK", () => inline("rubik-cyrillic-variable.woff2", "font/woff2"))
	.replace("ZALANDO", () =>
		inline("zalando-sans-latin-variable.woff2", "font/woff2"),
	);
const notices = [
	"LICENSE-React.txt",
	"LICENSE-Lucide.txt",
	"OFL-Rubik.txt",
	"OFL-Zalando-Sans.txt",
]
	.map((name) => read("assets/" + name, "utf8"))
	.join("\n")
	.replaceAll("--", "–");
mkdirSync("dist", { recursive: true });
writeFileSync(
	"dist/Sawn Music.html",
	`<!doctype html>
<!-- Sawn Music. Три компоновки демобиблиотеки. ?variant=A, B, C. -->
<html lang="ru"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1, viewport-fit=cover">
<meta name="theme-color" content="#101011"><title>Sawn Music</title>
<style>${css}</style></head><body><div id="root"></div><script>${outputFiles[0].text.replace(/<\/script/gi, "<\\/script")}</script>
<!-- ${notices} --></body></html>`,
);

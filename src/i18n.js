import en from "./locales/en.js";
import ru from "./locales/ru.js";

export const languages = { en: "English", ru: "Русский" };
export const messages = { en, ru };
export function supportedLanguage(value) {
	return Object.hasOwn(languages, value) ? value : "en";
}
export function createLocale(value) {
	const language = supportedLanguage(value);
	const ui = { ...en, ...messages[language] };
	const numbers = new Intl.NumberFormat(language);
	const plurals = new Intl.PluralRules(language);
	function quantity(type, n) {
		const words = ui[type];
		return numbers.format(n) + " " + (words[plurals.select(n)] || words.other);
	}
	function format(key, params) {
		return ui[key].replace(/\{(\w+)\}/g, (_, name) => String(params[name]));
	}
	return { language, ui, quantity, format, number: numbers.format };
}

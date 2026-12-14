import type { ParamValues } from "@/params";

export interface TextPreset {
	id: string;
	label: string;
	content: string;
	params: ParamValues;
}

const box = (color: string, cornerRadius = 12): ParamValues => ({
	"background.enabled": true,
	"background.color": color,
	"background.cornerRadius": cornerRadius,
	"background.paddingX": 30,
	"background.paddingY": 18,
});

/** Ready-made text styles for the Text tab. Fonts are Google Fonts, loaded on add. */
export const TEXT_PRESETS: TextPreset[] = [
	{ id: "plain", label: "Plain", content: "Default text", params: {} },
	{ id: "title", label: "Title", content: "BIG TITLE", params: { fontFamily: "Anton", fontSize: 22, color: "#ffffff", letterSpacing: 2 } },
	{ id: "headline", label: "Headline", content: "Headline", params: { fontFamily: "Montserrat", fontWeight: "bold", fontSize: 18, color: "#ffffff" } },
	{ id: "subtitle", label: "Subtitle", content: "Subtitle text", params: { fontFamily: "Inter", fontSize: 9, color: "#e5e5e5" } },
	{ id: "yellow-pop", label: "Yellow pop", content: "WAIT FOR IT", params: { fontFamily: "Bebas Neue", fontSize: 20, color: "#ffe14d", letterSpacing: 2 } },
	{ id: "highlight", label: "Highlight", content: "HIGHLIGHT", params: { fontFamily: "Anton", fontSize: 14, color: "#111111", ...box("#ffe14d", 8) } },
	{ id: "boxed", label: "Boxed", content: "Boxed caption", params: { fontFamily: "Inter", fontWeight: "bold", fontSize: 10, color: "#ffffff", ...box("rgba(0, 0, 0, 0.75)") } },
	{ id: "red-label", label: "Red label", content: "BREAKING", params: { fontFamily: "Oswald", fontWeight: "bold", fontSize: 12, color: "#ffffff", ...box("#e0262b", 4) } },
	{ id: "bubble", label: "Bubble", content: "hey there!", params: { fontFamily: "Fredoka", fontWeight: "bold", fontSize: 12, color: "#1a1a1a", ...box("#ffffff", 40) } },
	{ id: "neon", label: "Neon", content: "neon nights", params: { fontFamily: "Monoton", fontSize: 14, color: "#ff3cf0" } },
	{ id: "handwritten", label: "Handwritten", content: "a little note", params: { fontFamily: "Caveat", fontWeight: "bold", fontSize: 16, color: "#ffffff" } },
	{ id: "script", label: "Script", content: "Beautiful", params: { fontFamily: "Pacifico", fontSize: 16, color: "#ffd6e7" } },
	{ id: "elegant", label: "Elegant", content: "Elegant Serif", params: { fontFamily: "Playfair Display", fontStyle: "italic", fontSize: 15, color: "#f5f0e6" } },
	{ id: "retro", label: "Retro", content: "RETRO", params: { fontFamily: "Press Start 2P", fontSize: 10, color: "#7cff6b" } },
	{ id: "comic", label: "Comic", content: "POW!", params: { fontFamily: "Bangers", fontSize: 22, color: "#ff5e3a", letterSpacing: 2 } },
	{ id: "typewriter", label: "Typewriter", content: "typed out...", params: { fontFamily: "Special Elite", fontSize: 12, color: "#ffffff" } },
	{ id: "lower-third", label: "Lower third", content: "Your Name · Title", params: { fontFamily: "Inter", fontWeight: "bold", fontSize: 8, color: "#ffffff", textAlign: "left", ...box("rgba(20, 20, 20, 0.85)", 6) } },
	{ id: "minimal", label: "Minimal", content: "minimal", params: { fontFamily: "Poppins", fontSize: 10, color: "#ffffff", letterSpacing: 6 } },
];

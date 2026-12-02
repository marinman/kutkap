import type { Transition } from "gl-transitions";

export type { Transition };

export const DEFAULT_TRANSITION_DURATION = 0.6;
export const MIN_TRANSITION_DURATION = 0.1;
export const MAX_TRANSITION_DURATION = 3;

/** Shown first in the Transitions tab; the rest follow alphabetically. */
export const FEATURED_TRANSITIONS = [
	"Fade",
	"FadeColor",
	"Directional",
	"DirectionalWipe",
	"SimpleZoom",
	"CrossZoom",
	"Cube",
	"Swap",
	"CircleOpen",
	"Dreamy",
	"GlitchMemories",
	"WhipPan",
	"Ripple",
	"Pixelize",
	"FilmBurn",
	"InvertedPageCurl",
];

let loading: Promise<Transition[]> | null = null;
let byName: Map<string, Transition> | null = null;

/**
 * Loads the gl-transitions collection (≈1.9 MB of GLSL) on first use, so the
 * editor's first load stays small. Transitions that need extra image inputs
 * (luma maps, displacement maps) are left out.
 */
export function loadTransitions(): Promise<Transition[]> {
	loading ??= import("gl-transitions/gl-transitions.json").then((module) => {
		const all = (module.default as unknown as Transition[]).filter(
			(transition) => transition.textures.length === 0,
		);
		byName = new Map(all.map((transition) => [transition.name, transition]));
		const featured = FEATURED_TRANSITIONS.flatMap(
			(name) => byName?.get(name) ?? [],
		);
		const rest = all
			.filter((transition) => !FEATURED_TRANSITIONS.includes(transition.name))
			.sort((a, b) => a.name.localeCompare(b.name));
		return [...featured, ...rest];
	});
	return loading;
}

/** Synchronous lookup once `loadTransitions()` has resolved. */
export function getLoadedTransition(name: string): Transition | undefined {
	return byName?.get(name);
}

/** "CrossZoom" → "Cross Zoom" */
export function formatTransitionName(name: string): string {
	return name.replace(/([a-z])([A-Z0-9])/g, "$1 $2");
}

/**
 * FaceFusion's tools as Kutkap shows them. Choices and defaults come from
 * FaceFusion itself (`/api/faceswap/options`); this only adds labels and order.
 */
export interface ToolField {
	flag: string;
	label: string;
	/** Shown under "More settings" for this tool. */
	advanced?: boolean;
	/** Background colors are 4 numbers; shown as swatches. */
	kind?: "color";
}

export interface FaceFusionTool {
	processor: string;
	label: string;
	description: string;
	/** Works on faces (uses "Which faces"), not the whole frame. */
	usesFaces: boolean;
	fields: ToolField[];
}

export const FACEFUSION_TOOLS: FaceFusionTool[] = [
	{
		processor: "face_swapper",
		label: "Swap face",
		description: "Put the face from a photo onto people in the video.",
		usesFaces: true,
		fields: [
			{ flag: "--face-swapper-weight", label: "Strength" },
			{ flag: "--face-swapper-model", label: "Model", advanced: true },
			{ flag: "--face-swapper-pixel-boost", label: "Detail (higher is slower)", advanced: true },
		],
	},
	{
		processor: "face_enhancer",
		label: "Sharpen face",
		description: "Restore detail in faces. Slow.",
		usesFaces: true,
		fields: [
			{ flag: "--face-enhancer-blend", label: "Amount" },
			{ flag: "--face-enhancer-model", label: "Model", advanced: true },
			{ flag: "--face-enhancer-weight", label: "Weight", advanced: true },
		],
	},
	{
		processor: "age_modifier",
		label: "Change age",
		description: "Make faces look younger or older.",
		usesFaces: true,
		fields: [
			{ flag: "--age-modifier-direction", label: "Younger ← → Older" },
			{ flag: "--age-modifier-model", label: "Model", advanced: true },
		],
	},
	{
		processor: "face_editor",
		label: "Edit expression",
		description: "Smile, open eyes or mouth, turn the head.",
		usesFaces: true,
		fields: [
			{ flag: "--face-editor-mouth-smile", label: "Smile" },
			{ flag: "--face-editor-eye-open-ratio", label: "Eyes open" },
			{ flag: "--face-editor-lip-open-ratio", label: "Mouth open" },
			{ flag: "--face-editor-eyebrow-direction", label: "Eyebrows" },
			{ flag: "--face-editor-eye-gaze-horizontal", label: "Look left / right", advanced: true },
			{ flag: "--face-editor-eye-gaze-vertical", label: "Look up / down", advanced: true },
			{ flag: "--face-editor-head-yaw", label: "Turn head", advanced: true },
			{ flag: "--face-editor-head-pitch", label: "Tilt head up / down", advanced: true },
			{ flag: "--face-editor-head-roll", label: "Tilt head sideways", advanced: true },
			{ flag: "--face-editor-mouth-grim", label: "Grimace", advanced: true },
			{ flag: "--face-editor-mouth-pout", label: "Pout", advanced: true },
			{ flag: "--face-editor-mouth-purse", label: "Purse lips", advanced: true },
			{ flag: "--face-editor-mouth-position-horizontal", label: "Mouth left / right", advanced: true },
			{ flag: "--face-editor-mouth-position-vertical", label: "Mouth up / down", advanced: true },
		],
	},
	{
		processor: "expression_restorer",
		label: "Keep original expression",
		description: "After a swap, bring back the original face's expression.",
		usesFaces: true,
		fields: [
			{ flag: "--expression-restorer-factor", label: "Amount" },
			{ flag: "--expression-restorer-areas", label: "Areas", advanced: true },
		],
	},
	{
		processor: "lip_syncer",
		label: "Lip sync",
		description: "Move the mouth to match an audio file.",
		usesFaces: true,
		fields: [
			{ flag: "--lip-syncer-weight", label: "Strength" },
			{ flag: "--lip-syncer-model", label: "Model", advanced: true },
		],
	},
	{
		processor: "background_remover",
		label: "Remove background",
		description: "Replace the background with a solid color (e.g. green screen).",
		usesFaces: false,
		fields: [
			{ flag: "--background-remover-fill-color", label: "Fill with", kind: "color" },
			{ flag: "--background-remover-model", label: "Model", advanced: true },
		],
	},
	{
		processor: "frame_colorizer",
		label: "Colorize",
		description: "Add color to black-and-white footage.",
		usesFaces: false,
		fields: [
			{ flag: "--frame-colorizer-blend", label: "Amount" },
			{ flag: "--frame-colorizer-model", label: "Model", advanced: true },
			{ flag: "--frame-colorizer-size", label: "Detail", advanced: true },
		],
	},
	{
		processor: "frame_enhancer",
		label: "Upscale",
		description: "Make the whole picture sharper and larger. Very slow.",
		usesFaces: false,
		fields: [
			{ flag: "--frame-enhancer-blend", label: "Amount" },
			{ flag: "--frame-enhancer-model", label: "Model", advanced: true },
		],
	},
];

/** Shared face settings, shown once when any face tool is on. */
export const FACE_FIELDS: ToolField[] = [
	{ flag: "--face-selector-order", label: "Start with" },
	{ flag: "--face-selector-gender", label: "Only" },
	{ flag: "--face-selector-age-start", label: "Youngest age", advanced: true },
	{ flag: "--face-selector-age-end", label: "Oldest age", advanced: true },
	{ flag: "--face-mask-types", label: "Mask", advanced: true },
	{ flag: "--face-mask-blur", label: "Mask edge softness", advanced: true },
	{ flag: "--face-occluder-model", label: "Hands/objects in front (occlusion model)", advanced: true },
	{ flag: "--face-detector-score", label: "Face detection confidence", advanced: true },
];

export const BACKGROUND_COLORS: { label: string; value: number[] }[] = [
	{ label: "Green", value: [0, 255, 0, 255] },
	{ label: "Blue", value: [0, 0, 255, 255] },
	{ label: "Black", value: [0, 0, 0, 255] },
	{ label: "White", value: [255, 255, 255, 255] },
];

/** "gfpgan_1.4" → "gfpgan 1.4", "large-small" → "large small" */
export function formatChoice(value: string | number): string {
	return typeof value === "number" ? String(value) : value.replace(/[_-]/g, " ");
}

/** Friendlier names for the face order choices. */
export const ORDER_LABELS: Record<string, string> = {
	"large-small": "Largest face",
	"small-large": "Smallest face",
	"left-right": "Left-most",
	"right-left": "Right-most",
	"top-bottom": "Top-most",
	"bottom-top": "Bottom-most",
	"best-worst": "Clearest face",
	"worst-best": "Least clear face",
};

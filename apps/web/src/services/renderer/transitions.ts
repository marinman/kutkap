import { uploadTexture } from "opencut-wasm";
import { getLoadedTransition, loadTransitions } from "@/transitions/catalog";
import { transitionMixer } from "@/transitions/gl-mixer";
import type { AnyBaseNode } from "./nodes/base-node";
import { RootNode } from "./nodes/root-node";
import type { CanvasRenderer } from "./canvas-renderer";
import { fullCanvasTransform } from "./compositor/frame-descriptor";
import type { FrameDescriptor } from "./compositor/types";
import { wasmCompositor } from "./compositor/wasm-compositor";

const FALLBACK_TRANSITION = "Fade";

let fromCopy: OffscreenCanvas | null = null;

/**
 * Replaces the layers of each active transition (and everything under them)
 * with one layer: the outgoing and incoming frames mixed by a gl-transitions
 * shader. Returns the frame to draw.
 */
export async function applyTransitions({
	node,
	time,
	frame,
	itemRanges,
	renderer,
}: {
	node: AnyBaseNode;
	time: number;
	frame: FrameDescriptor;
	itemRanges: Map<AnyBaseNode, [number, number]>;
	renderer: CanvasRenderer;
}): Promise<FrameDescriptor> {
	if (!(node instanceof RootNode)) return frame;
	const active = node.transitions.filter(
		(transition) =>
			time >= transition.start &&
			time < transition.end &&
			transition.from.resolved &&
			transition.to.resolved,
	);
	if (active.length === 0) return frame;

	await loadTransitions();
	const fallback = getLoadedTransition(FALLBACK_TRANSITION);
	if (!fallback) return frame;

	const { width, height } = frame;
	let items = frame.items;
	let ranges = itemRanges;
	const top = (transition: (typeof active)[number]) =>
		Math.max(
			itemRanges.get(transition.from)?.[1] ?? 0,
			itemRanges.get(transition.to)?.[1] ?? 0,
		);

	// Lowest first: each one collapses everything beneath it into a single layer.
	for (const [index, transition] of active
		.sort((a, b) => top(a) - top(b))
		.entries()) {
		const fromRange = ranges.get(transition.from);
		const toRange = ranges.get(transition.to);
		if (!fromRange || !toRange) continue;
		const end = Math.max(fromRange[1], toRange[1]);
		const below = items.slice(0, end);
		const without = ([start, stop]: [number, number]) =>
			below.filter((_, item) => item < start || item >= stop);

		wasmCompositor.render({ ...frame, items: without(toRange) });
		fromCopy = copyCanvas({ source: wasmCompositor.getCanvas(), target: fromCopy, width, height });
		wasmCompositor.render({ ...frame, items: without(fromRange) });

		const mixed = transitionMixer.mix({
			transition: getLoadedTransition(transition.type) ?? fallback,
			fallback,
			from: fromCopy,
			to: wasmCompositor.getCanvas(),
			progress: (time - transition.start) / (transition.end - transition.start),
			width,
			height,
		});
		if (!mixed) continue;

		const textureId = `kutkap-transition-${index}`;
		// Uploaded directly, not through the compositor's cache: the canvas is the same object every frame.
		uploadTexture({ id: textureId, source: mixed, width, height });
		items = [
			{
				type: "layer",
				textureId,
				transform: fullCanvasTransform(renderer),
				opacity: 1,
				blendMode: "normal",
				effectPassGroups: [],
				mask: null,
			},
			...items.slice(end),
		];
		ranges = new Map(
			[...ranges].flatMap(([key, [start, stop]]) =>
				start >= end ? [[key, [start - end + 1, stop - end + 1]]] : [],
			),
		);
	}

	return { ...frame, items };
}

function copyCanvas({
	source,
	target,
	width,
	height,
}: {
	source: CanvasImageSource;
	target: OffscreenCanvas | null;
	width: number;
	height: number;
}): OffscreenCanvas {
	const canvas =
		target && target.width === width && target.height === height
			? target
			: new OffscreenCanvas(width, height);
	const context = canvas.getContext("2d");
	context?.clearRect(0, 0, width, height);
	context?.drawImage(source, 0, 0, width, height);
	return canvas;
}

"use client";

import { useEffect, useMemo, useState } from "react";
import { PanelView } from "@/components/editor/panels/assets/views/base-panel";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Slider } from "@/components/ui/slider";
import { useEditor } from "@/editor/use-editor";
import { useElementSelection } from "@/timeline/hooks/element/use-element-selection";
import type { ClipTransition } from "@/timeline/types";
import { TICKS_PER_SECOND } from "@/wasm";
import { cn } from "@/utils/ui";
import {
	DEFAULT_TRANSITION_DURATION,
	FEATURED_TRANSITIONS,
	formatTransitionName,
	loadTransitions,
	MAX_TRANSITION_DURATION,
	MIN_TRANSITION_DURATION,
	type Transition,
} from "../catalog";

/** The single selected video/image clip, and whether another clip starts right where it ends. */
function useSelectedClip() {
	const editor = useEditor();
	const { selectedElements } = useElementSelection();
	// Re-render when clips change, so the current transition stays in sync.
	useEditor((e) => e.scenes.getActiveScene().tracks);

	if (selectedElements.length !== 1) return null;
	const entry = editor.timeline.getElementsWithTracks({
		elements: selectedElements,
	})[0];
	if (!entry) return null;
	const { element, track } = entry;
	if (element.type !== "video" && element.type !== "image") return null;

	const cut = element.startTime + element.duration;
	const hasNextClip = track.elements.some(
		(other) =>
			other.id !== element.id &&
			Math.abs(other.startTime - cut) <= TICKS_PER_SECOND / 1000,
	);
	return { element, trackId: track.id, hasNextClip };
}

export function TransitionsView() {
	const editor = useEditor();
	const selected = useSelectedClip();
	const [transitions, setTransitions] = useState<Transition[] | null>(null);
	const [query, setQuery] = useState("");
	const [duration, setDuration] = useState(DEFAULT_TRANSITION_DURATION);
	const current = selected?.element.transitionOut;

	useEffect(() => {
		void loadTransitions().then(setTransitions);
	}, []);
	useEffect(() => {
		if (current) setDuration(current.duration);
	}, [current]);

	const shown = useMemo(() => {
		const words = query.trim().toLowerCase();
		if (!transitions) return [];
		if (!words) return transitions;
		return transitions.filter((transition) =>
			[
				formatTransitionName(transition.name),
				transition.description ?? "",
				...transition.tags,
			]
				.join(" ")
				.toLowerCase()
				.includes(words),
		);
	}, [transitions, query]);

	const setTransition = (transitionOut: ClipTransition | undefined) => {
		if (!selected) return;
		editor.timeline.updateElements({
			updates: [
				{
					trackId: selected.trackId,
					elementId: selected.element.id,
					patch: { transitionOut },
				},
			],
		});
	};

	const canApply = !!selected?.hasNextClip;
	const hint = !selected
		? "Select a video or image clip on the timeline. The transition plays into the clip after it."
		: !selected.hasNextClip
			? "This clip has no clip right after it on its track. Move the next clip so they touch."
			: current
				? `${formatTransitionName(current.type)} into the next clip.`
				: "Pick a transition into the next clip.";

	return (
		<PanelView title="Transitions">
			<div className="flex flex-col gap-3">
				<p className="text-muted-foreground text-xs">{hint}</p>
				<div className="flex items-center gap-3">
					<span className="text-muted-foreground w-16 shrink-0 text-xs">
						{duration.toFixed(1)} s
					</span>
					<Slider
						aria-label="Transition length"
						min={MIN_TRANSITION_DURATION}
						max={MAX_TRANSITION_DURATION}
						step={0.1}
						value={[duration]}
						onValueChange={([value]) => setDuration(value)}
						onValueCommit={([value]) =>
							current && setTransition({ ...current, duration: value })
						}
					/>
				</div>
				<div className="flex gap-2">
					<Input
						placeholder="Search transitions"
						value={query}
						onChange={(event) => setQuery(event.target.value)}
						className="h-8"
					/>
					{current && (
						<Button
							variant="outline"
							size="sm"
							onClick={() => setTransition(undefined)}
						>
							Remove
						</Button>
					)}
				</div>
				{!transitions ? (
					<p className="text-muted-foreground text-xs">Loading transitions…</p>
				) : (
					<div
						className="grid gap-1.5"
						style={{ gridTemplateColumns: "repeat(auto-fill, minmax(104px, 1fr))" }}
					>
						{shown.map((transition) => (
							<button
								key={transition.name}
								type="button"
								disabled={!canApply}
								title={transition.description}
								onClick={() => setTransition({ type: transition.name, duration })}
								className={cn(
									"rounded-md border px-2 py-2 text-left text-xs transition-colors",
									"hover:bg-accent disabled:cursor-not-allowed disabled:opacity-50",
									current?.type === transition.name &&
										"border-primary bg-primary/10",
									!query &&
										FEATURED_TRANSITIONS.at(-1) === transition.name &&
										"mb-2",
								)}
							>
								{formatTransitionName(transition.name)}
							</button>
						))}
					</div>
				)}
				<p className="text-muted-foreground text-[11px]">
					{transitions?.length ?? ""} open-source transitions from gl-transitions.com (MIT).
				</p>
			</div>
		</PanelView>
	);
}

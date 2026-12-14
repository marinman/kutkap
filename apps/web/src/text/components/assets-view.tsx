import { useEffect } from "react";
import { PanelView } from "@/components/editor/panels/assets/views/base-panel";
import { useEditor } from "@/editor/use-editor";
import { loadFonts } from "@/fonts/google-fonts";
import { TEXT_PRESETS, type TextPreset } from "@/text/presets";
import { DEFAULTS } from "@/timeline/defaults";
import { buildTextElement } from "@/timeline/element-utils";

const presetFonts = TEXT_PRESETS.flatMap((preset) =>
	typeof preset.params.fontFamily === "string" ? [preset.params.fontFamily] : [],
);

export function TextView() {
	const editor = useEditor();

	// Previews are drawn in their own fonts.
	useEffect(() => {
		void loadFonts({ families: presetFonts });
	}, []);

	const addPreset = async (preset: TextPreset) => {
		if (!editor.scenes.getActiveScene()) return;
		const family = preset.params.fontFamily;
		if (typeof family === "string") await loadFonts({ families: [family] });
		editor.timeline.insertElement({
			element: buildTextElement({
				raw: {
					name: preset.label,
					params: { ...preset.params, content: preset.content },
				},
				startTime: editor.playback.getCurrentTime(),
			}),
			placement: { mode: "auto" },
		});
	};

	return (
		<PanelView title="Text">
			<p className="text-muted-foreground mb-2 text-xs">
				Click a style to add it at the playhead, or drag it onto the timeline.
				Change the font, color and background in the panel on the right.
			</p>
			<div className="grid grid-cols-2 gap-2">
				{TEXT_PRESETS.map((preset) => (
					<button
						key={preset.id}
						type="button"
						draggable
						title={`Add “${preset.label}” text`}
						onClick={() => void addPreset(preset)}
						onDragStart={(event) =>
							editor.timeline.dragSource.begin({
								dataTransfer: event.dataTransfer,
								dragData: {
									id: `text-preset-${preset.id}`,
									type: DEFAULTS.text.element.type,
									name: preset.label,
									content: preset.content,
									params: preset.params,
								},
							})
						}
						onDragEnd={() => editor.timeline.dragSource.end()}
						className="bg-accent hover:ring-primary flex aspect-video items-center justify-center overflow-hidden rounded-md p-2 hover:ring-2"
					>
						<PresetPreview preset={preset} />
					</button>
				))}
			</div>
		</PanelView>
	);
}

function PresetPreview({ preset }: { preset: TextPreset }) {
	const { params } = preset;
	const hasBox = params["background.enabled"] === true;
	return (
		<span
			className="truncate px-1.5 py-0.5 text-sm leading-tight select-none"
			style={{
				fontFamily: typeof params.fontFamily === "string" ? `"${params.fontFamily}"` : "Arial",
				fontWeight: params.fontWeight === "bold" ? 700 : 400,
				fontStyle: params.fontStyle === "italic" ? "italic" : "normal",
				color: typeof params.color === "string" ? params.color : "#ffffff",
				background: hasBox ? String(params["background.color"]) : undefined,
				borderRadius: hasBox ? 4 : undefined,
			}}
		>
			{preset.content}
		</span>
	);
}

"use client";

import { useEffect } from "react";
import { toast } from "sonner";
import { PanelView } from "@/components/editor/panels/assets/views/base-panel";
import { DraggableItem } from "@/components/editor/panels/assets/draggable-item";
import { MediaPreview } from "@/components/editor/panels/assets/views/assets";
import {
	ContextMenu,
	ContextMenuContent,
	ContextMenuItem,
	ContextMenuTrigger,
} from "@/components/ui/context-menu";
import { useEditor } from "@/editor/use-editor";
import { useLibraryStore } from "@/media/library";
import type { MediaAsset } from "@/media/types";
import { buildElementFromMedia } from "@/timeline/element-utils";
import { DEFAULT_NEW_ELEMENT_DURATION } from "@/timeline/creation";
import { mediaTimeFromSeconds, type MediaTime } from "@/wasm";

export function LibraryView() {
	const { items, isLoaded, load } = useLibraryStore();

	useEffect(() => {
		if (!isLoaded) void load();
	}, [isLoaded, load]);

	return (
		<PanelView title="Library">
			{items.length === 0 ? (
				<p className="text-muted-foreground p-2 text-sm">
					{isLoaded
						? "Your library is empty. In Media, right-click a file and choose Save to library. It will then be here in every project."
						: "Loading…"}
				</p>
			) : (
				<div
					className="grid gap-4"
					style={{ gridTemplateColumns: "repeat(auto-fill, 7rem)" }}
				>
					{items.map((item) => (
						<LibraryItem key={item.id} item={item} />
					))}
				</div>
			)}
		</PanelView>
	);
}

function LibraryItem({ item }: { item: MediaAsset }) {
	const editor = useEditor();
	const remove = useLibraryStore((state) => state.remove);

	/** Copies the library file into the open project (a project only plays its own media). */
	const addToProject = async (): Promise<MediaAsset | null> => {
		const project = editor.project.getActive();
		if (!project) return null;
		const { id: _libraryId, ...rest } = item;
		const asset = await editor.media.addMediaAsset({
			projectId: project.metadata.id,
			asset: { ...rest, url: URL.createObjectURL(item.file) },
		});
		if (!asset) toast.error(`Couldn't add ${item.name} to this project`);
		return asset;
	};

	const addToTimeline = async ({ currentTime }: { currentTime: MediaTime }) => {
		const asset = await addToProject();
		if (!asset) return;
		editor.timeline.insertElement({
			element: buildElementFromMedia({
				mediaId: asset.id,
				mediaType: asset.type,
				name: asset.name,
				duration:
					asset.duration != null
						? mediaTimeFromSeconds({ seconds: asset.duration })
						: DEFAULT_NEW_ELEMENT_DURATION,
				startTime: currentTime,
			}),
			placement: { mode: "auto" },
		});
	};

	return (
		<ContextMenu>
			<ContextMenuTrigger asChild>
				<div>
					<DraggableItem
						name={item.name}
						preview={<MediaPreview item={item} />}
						dragData={{
							id: item.id,
							type: "media",
							mediaType: item.type,
							name: item.name,
						}}
						isDraggable={false}
						onAddToTimeline={addToTimeline}
						isRounded
					/>
				</div>
			</ContextMenuTrigger>
			<ContextMenuContent>
				<ContextMenuItem
					onClick={async () => {
						if (await addToProject()) toast.success(`Added ${item.name} to Media`);
					}}
				>
					Add to project media
				</ContextMenuItem>
				<ContextMenuItem
					variant="destructive"
					onClick={() => void remove({ id: item.id })}
				>
					Remove from library
				</ContextMenuItem>
			</ContextMenuContent>
		</ContextMenu>
	);
}

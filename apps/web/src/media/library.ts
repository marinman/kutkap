import { create } from "zustand";
import { storageService } from "@/services/storage/service";
import type { MediaAsset } from "@/media/types";
import { generateUUID } from "@/utils/id";

/**
 * The long-term library: media kept across all projects. Stored like a
 * project's media (IndexedDB metadata + OPFS files) under a fixed id that no
 * real project uses.
 */
const LIBRARY_ID = "kutkap-library";

interface LibraryStore {
	items: MediaAsset[];
	isLoaded: boolean;
	load: () => Promise<void>;
	save: ({ asset }: { asset: MediaAsset }) => Promise<"saved" | "duplicate">;
	remove: ({ id }: { id: string }) => Promise<void>;
}

/** Same file already in the library (name + size + type). */
function isSameFile(a: MediaAsset, b: MediaAsset): boolean {
	return a.name === b.name && a.file.size === b.file.size && a.type === b.type;
}

export const useLibraryStore = create<LibraryStore>((set, get) => ({
	items: [],
	isLoaded: false,

	load: async () => {
		const items = await storageService.loadAllMediaAssets({ projectId: LIBRARY_ID });
		for (const item of get().items) URL.revokeObjectURL(item.url ?? "");
		set({
			items: items.sort((a, b) => a.name.localeCompare(b.name)),
			isLoaded: true,
		});
	},

	save: async ({ asset }) => {
		if (!get().isLoaded) await get().load();
		if (get().items.some((item) => isSameFile(item, asset))) return "duplicate";
		// Its own id and object URL, so removing it from a project never touches the library copy.
		const copy: MediaAsset = {
			...asset,
			id: generateUUID(),
			url: URL.createObjectURL(asset.file),
			ephemeral: false,
		};
		await storageService.saveMediaAsset({ projectId: LIBRARY_ID, mediaAsset: copy });
		set({
			items: [...get().items, copy].sort((a, b) => a.name.localeCompare(b.name)),
		});
		return "saved";
	},

	remove: async ({ id }) => {
		await storageService.deleteMediaAsset({ projectId: LIBRARY_ID, id });
		const removed = get().items.find((item) => item.id === id);
		if (removed?.url) URL.revokeObjectURL(removed.url);
		set({ items: get().items.filter((item) => item.id !== id) });
	},
}));

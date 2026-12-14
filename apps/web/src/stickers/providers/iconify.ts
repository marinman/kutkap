import { buildStickerId, parseStickerId } from "../sticker-id";
import type {
	StickerBrowseResult,
	StickerItem,
	StickerProvider,
	StickerSearchResult,
} from "../types";

/**
 * Stickers from Iconify's free API (open-source icon sets, CORS-enabled).
 * Needs internet, like Google Fonts.
 */
const API = "https://api.iconify.design";
const PER_SECTION = 48;

interface IconifyCollection {
	categories?: Record<string, string[]>;
	uncategorized?: string[];
}

function createIconifyProvider({
	id,
	prefix,
	color,
	keepIcon = () => true,
}: {
	id: string;
	prefix: string;
	/** For one-color icon sets, so they show on dark video (they'd be black). */
	color?: string;
	keepIcon?: (name: string) => boolean;
}): StickerProvider {
	// Iconify's SVGs are 1em (~32px) by default; ask for a big size so stickers stay sharp.
	const svgUrl = (name: string, height = 512) =>
		`${API}/${prefix}/${name}.svg?height=${height}${color ? `&color=${encodeURIComponent(color)}` : ""}`;

	const toItem = (name: string): StickerItem => ({
		id: buildStickerId({ providerId: id, providerValue: name }),
		provider: id,
		name: name.replace(/-/g, " "),
		previewUrl: svgUrl(name, 96),
		metadata: { prefix },
	});

	let collection: Promise<IconifyCollection> | null = null;
	const loadCollection = () => {
		collection ??= fetch(`${API}/collection?prefix=${prefix}`)
			.then((response) => {
				if (!response.ok) throw new Error(`Iconify ${response.status}`);
				return response.json() as Promise<IconifyCollection>;
			})
			.catch((error) => {
				collection = null; // retry next time (e.g. offline)
				throw error;
			});
		return collection;
	};

	return {
		id,
		async search({ query, options }): Promise<StickerSearchResult> {
			const limit = Math.min(Math.max(options?.limit ?? 64, 32), 200);
			const response = await fetch(
				`${API}/search?query=${encodeURIComponent(query)}&prefixes=${prefix}&limit=${limit}`,
			);
			if (!response.ok) return { items: [], total: 0, hasMore: false };
			const data = (await response.json()) as { icons: string[]; total: number };
			const names = data.icons
				.map((icon) => icon.slice(prefix.length + 1))
				.filter(keepIcon);
			return { items: names.map(toItem), total: data.total, hasMore: data.total > data.icons.length };
		},
		async browse({ options }): Promise<StickerBrowseResult> {
			const data = await loadCollection();
			const groups = data.categories ?? { [id]: data.uncategorized ?? [] };
			const perSection = options?.limit ?? PER_SECTION;
			return {
				sections: Object.entries(groups).map(([title, names]) => ({
					id: `${id}-${title}`,
					title,
					layout: "grid" as const,
					items: names.filter(keepIcon).slice(0, perSection).map(toItem),
					hasMore: names.length > perSection,
				})),
			};
		},
		resolveUrl({ stickerId }) {
			return svgUrl(parseStickerId({ stickerId }).providerValue);
		},
	};
}

/** Microsoft Fluent Emoji (MIT). */
export const emojiProvider = createIconifyProvider({
	id: "emoji",
	prefix: "fluent-emoji-flat",
	// Skin-tone variants crowd out everything else.
	keepIcon: (name) => !/-(light|medium-light|medium|medium-dark|dark)$/.test(name),
});

/** Phosphor icons (MIT), filled style, white. */
export const iconsProvider = createIconifyProvider({
	id: "icons",
	prefix: "ph",
	color: "#ffffff",
	keepIcon: (name) => name.endsWith("-fill"),
});

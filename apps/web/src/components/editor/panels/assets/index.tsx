"use client";

import { Separator } from "@/components/ui/separator";
import { type Tab, useAssetsPanelStore } from "@/components/editor/panels/assets/assets-panel-store";
import { TabBar } from "./tabbar";
import { Captions } from "@/subtitles/components/assets-view";
import { MediaView } from "./views/assets";
import { SettingsView } from "./views/settings";
import { SoundsView } from "@/sounds/components/assets-view";
import { StickersView } from "@/stickers/components/assets-view";
import { TextView } from "@/text/components/assets-view";
import { EffectsView } from "@/effects/components/assets-view";
import { TemplatesView } from "@/templates/components/assets-view";
import { FaceSwapView } from "@/faceswap/components/assets-view";
import { TransitionsView } from "@/transitions/components/assets-view";
import { LibraryView } from "@/media/components/library-view";
import { PanelView } from "./views/base-panel";
import { BackgroundContent } from "./views/settings/background";

export function AssetsPanel() {
	const { activeTab } = useAssetsPanelStore();

	const viewMap: Record<Tab, React.ReactNode> = {
		media: <MediaView />,
		library: <LibraryView />,
		templates: <TemplatesView />,
		sounds: <SoundsView />,
		text: <TextView />,
		stickers: <StickersView />,
		backgrounds: (
			<PanelView title="Backgrounds">
				<BackgroundContent />
			</PanelView>
		),
		effects: <EffectsView />,
		transitions: <TransitionsView />,
		captions: <Captions />,
		faceswap: <FaceSwapView />,
		adjustment: (
			<div className="text-muted-foreground p-4">
				Adjustment view coming soon...
			</div>
		),
		settings: <SettingsView />,
	};

	return (
		<div className="panel bg-background flex h-full rounded-sm border overflow-hidden">
			<TabBar />
			<Separator orientation="vertical" />
			<div className="flex-1 overflow-hidden">{viewMap[activeTab]}</div>
		</div>
	);
}

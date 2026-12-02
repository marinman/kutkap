import { createAudioContext } from "@/media/audio";
import { encodeAudioBuffer, AUDIO_EXPORT_MIME_TYPES } from "@/media/extract-audio";
import type { MediaAsset } from "@/media/types";
import { getSourceTimeAtClipTime } from "@/retime";
import { cutIntoFormats } from "@/services/cut-formats";
import { serviceFileUrl } from "@/templates/api";
import type { AudioElement, VideoElement } from "@/timeline";
import { mediaTimeToSeconds, type MediaTime } from "@/wasm";

/**
 * The part of the source file a timeline clip actually uses, as a new file.
 * Video is trimmed by ffmpeg in Kutkap's local service; audio in the browser.
 * shortcut: speed changes and keyframes aren't baked in (the file plays at normal speed); bake them if asked.
 */
export async function clipToFile({
	element,
	asset,
}: {
	element: VideoElement | AudioElement;
	asset: MediaAsset;
}): Promise<File> {
	const toSeconds = (ticks: number) =>
		mediaTimeToSeconds({ time: Math.round(ticks) as MediaTime });
	const start = toSeconds(element.trimStart);
	const end = toSeconds(
		element.trimStart +
			getSourceTimeAtClipTime({ clipTime: element.duration, retime: element.retime }),
	);
	const baseName = asset.name.replace(/\.[^.]+$/, "");

	if (element.type === "video") {
		const [clip] = await cutIntoFormats({
			file: asset.file,
			start: start.toFixed(3),
			end: end.toFixed(3),
			formats: ["original"],
			fit: "fill",
		});
		const response = await fetch(serviceFileUrl({ path: clip.file }));
		if (!response.ok) throw new Error("Couldn't load the trimmed clip");
		return new File([await response.blob()], `${baseName} ${clipSpan(start, end)}.mp4`, {
			type: "video/mp4",
		});
	}

	const context = createAudioContext();
	try {
		const decoded = await context.decodeAudioData(await asset.file.arrayBuffer());
		const from = Math.floor(start * decoded.sampleRate);
		const to = Math.min(Math.ceil(end * decoded.sampleRate), decoded.length);
		const trimmed = new AudioBuffer({
			length: Math.max(to - from, 1),
			numberOfChannels: decoded.numberOfChannels,
			sampleRate: decoded.sampleRate,
		});
		for (let channel = 0; channel < decoded.numberOfChannels; channel++) {
			trimmed.copyToChannel(decoded.getChannelData(channel).subarray(from, to), channel);
		}
		const { blob, format } = await encodeAudioBuffer({ audioBuffer: trimmed, format: "m4a" });
		return new File([blob], `${baseName} ${clipSpan(start, end)}.${format}`, {
			type: AUDIO_EXPORT_MIME_TYPES[format],
		});
	} finally {
		void context.close();
	}
}

/** 5.2, 12.75 → "0-05-0-12" (file-name safe) */
function clipSpan(start: number, end: number): string {
	const clock = (seconds: number) =>
		`${Math.floor(seconds / 60)}-${String(Math.floor(seconds % 60)).padStart(2, "0")}`;
	return `${clock(start)}-${clock(end)}`;
}

import { LOCAL_SERVICE_URL } from "@/services/transcription/local-service";

export type CutFormat = "original" | "vertical" | "instagram";
export type CutFit = "fill" | "blur";

export const CUT_FORMATS: { id: CutFormat; label: string; detail: string }[] = [
	{ id: "original", label: "Original", detail: "Same shape as the video" },
	{ id: "vertical", label: "9:16", detail: "Reels, TikTok, Shorts · 1080×1920" },
	{ id: "instagram", label: "Instagram feed", detail: "4:5 · 1080×1350" },
];

export interface CutClip {
	format: CutFormat;
	file: string;
	filename: string;
}

interface Job {
	status: "running" | "done" | "error";
	progress: number;
	message: string;
	error: string | null;
	result: { clips: CutClip[] } | null;
}

async function readError({ response }: { response: Response }): Promise<string> {
	try {
		const data = await response.json();
		return data.detail?.message ?? "Cutting failed";
	} catch {
		return "Cutting failed";
	}
}

/**
 * Cuts start..end out of a video and renders each format with ffmpeg in
 * Kutkap's local service. Times are strings like "83", "1:23" or "1:23.5".
 */
export async function cutIntoFormats({
	file,
	start,
	end,
	formats,
	fit,
	onProgress,
}: {
	file: File;
	start: string;
	end: string;
	formats: CutFormat[];
	fit: CutFit;
	onProgress?: (update: { progress: number; message: string }) => void;
}): Promise<CutClip[]> {
	const form = new FormData();
	form.append("file", file);
	form.append("start", start);
	form.append("end", end);
	form.append("formats", formats.join(","));
	form.append("fit", fit);

	let response: Response;
	try {
		response = await fetch(`${LOCAL_SERVICE_URL}/api/cut`, { method: "POST", body: form });
	} catch {
		throw new Error("Kutkap's background service isn't running. Open Kutkap from its app icon.");
	}
	if (!response.ok) throw new Error(await readError({ response }));
	const { job_id: jobId } = (await response.json()) as { job_id: string };

	for (;;) {
		const jobResponse = await fetch(`${LOCAL_SERVICE_URL}/api/jobs/${jobId}`);
		if (!jobResponse.ok) throw new Error(await readError({ response: jobResponse }));
		const job = (await jobResponse.json()) as Job;
		onProgress?.({ progress: job.progress, message: job.message });
		if (job.status === "done" && job.result) return job.result.clips;
		if (job.status === "error") throw new Error(job.error ?? "Cutting failed");
		await new Promise((resolve) => setTimeout(resolve, 500));
	}
}

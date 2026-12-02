import { useEffect, useState } from "react";
import { Button } from "@/components/ui/button";
import { Checkbox } from "@/components/ui/checkbox";
import {
	Dialog,
	DialogBody,
	DialogContent,
	DialogDescription,
	DialogFooter,
	DialogHeader,
	DialogTitle,
} from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Progress } from "@/components/ui/progress";
import type { MediaAsset } from "@/media/types";
import { serviceFileUrl } from "@/templates/api";
import {
	CUT_FORMATS,
	cutIntoFormats,
	type CutFit,
	type CutFormat,
} from "@/services/cut-formats";
import { cn } from "@/utils/ui";

const FITS: { id: CutFit; label: string; detail: string }[] = [
	{ id: "fill", label: "Fill", detail: "Zoom in and crop the center" },
	{ id: "blur", label: "Fit", detail: "Show everything over a blurred background" },
];

/** 83.4 -> "1:23.4"; 83 -> "1:23". */
function formatTime({ seconds }: { seconds: number }): string {
	const tenths = Math.round(seconds * 10) / 10;
	const minutes = Math.floor(tenths / 60);
	const rest = tenths - minutes * 60;
	const restText = Number.isInteger(rest) ? String(rest) : rest.toFixed(1);
	return `${minutes}:${rest < 10 ? "0" : ""}${restText}`;
}

type CutState =
	| { status: "idle"; error: string | null }
	| { status: "working"; progress: number; message: string };

/** Cut a time range out of a video into Original, 9:16 and Instagram 4:5 clips. */
export function CutFormatsDialog({
	asset,
	onClose,
	onFiles,
}: {
	asset: MediaAsset | null;
	onClose: () => void;
	onFiles: (files: File[]) => Promise<void>;
}) {
	const [start, setStart] = useState("0:00");
	const [end, setEnd] = useState("");
	const [formats, setFormats] = useState<CutFormat[]>(["original", "vertical", "instagram"]);
	const [fit, setFit] = useState<CutFit>("fill");
	const [state, setState] = useState<CutState>({ status: "idle", error: null });
	const isWorking = state.status === "working";

	useEffect(() => {
		if (!asset) return;
		setStart("0:00");
		setEnd(asset.duration ? formatTime({ seconds: asset.duration }) : "");
		setState({ status: "idle", error: null });
	}, [asset]);

	const toggleFormat = (id: CutFormat) =>
		setFormats((current) =>
			current.includes(id) ? current.filter((f) => f !== id) : [...current, id],
		);

	const handleCut = async () => {
		if (!asset || formats.length === 0 || !start.trim() || !end.trim()) return;
		setState({ status: "working", progress: 0, message: "Uploading…" });
		try {
			const clips = await cutIntoFormats({
				file: asset.file,
				start,
				end,
				formats: CUT_FORMATS.map((f) => f.id).filter((id) => formats.includes(id)),
				fit,
				onProgress: ({ progress, message }) =>
					setState({ status: "working", progress, message }),
			});
			setState({ status: "working", progress: 100, message: "Adding clips to Media…" });
			const files = await Promise.all(
				clips.map(async (clip) => {
					const response = await fetch(serviceFileUrl({ path: clip.file }));
					if (!response.ok) throw new Error(`Couldn't load ${clip.filename}`);
					return new File([await response.blob()], clip.filename, { type: "video/mp4" });
				}),
			);
			await onFiles(files);
			setState({ status: "idle", error: null });
			onClose();
		} catch (error) {
			setState({
				status: "idle",
				error: error instanceof Error ? error.message : "Cutting failed",
			});
		}
	};

	return (
		<Dialog open={asset !== null} onOpenChange={(open) => !open && !isWorking && onClose()}>
			<DialogContent className="max-w-md">
				<DialogHeader>
					<DialogTitle>Cut into formats</DialogTitle>
					<DialogDescription className="truncate">{asset?.name}</DialogDescription>
				</DialogHeader>
				<DialogBody className="flex flex-col gap-4">
					<div className="grid grid-cols-2 gap-3">
						<div className="flex flex-col gap-1.5">
							<Label htmlFor="cut-start">Start</Label>
							<Input
								id="cut-start"
								value={start}
								onChange={(event) => setStart(event.target.value)}
								placeholder="1:23"
								disabled={isWorking}
							/>
						</div>
						<div className="flex flex-col gap-1.5">
							<Label htmlFor="cut-end">End</Label>
							<Input
								id="cut-end"
								value={end}
								onChange={(event) => setEnd(event.target.value)}
								placeholder="1:45"
								disabled={isWorking}
							/>
						</div>
					</div>
					<p className="text-muted-foreground -mt-2 text-xs">
						Minutes:seconds (1:23), seconds (83) or with tenths (1:23.5).
					</p>

					<div className="flex flex-col gap-2">
						<Label>Formats</Label>
						{CUT_FORMATS.map((format) => (
							<label
								key={format.id}
								htmlFor={`cut-format-${format.id}`}
								className="flex cursor-pointer items-center gap-2.5 text-sm"
							>
								<Checkbox
									id={`cut-format-${format.id}`}
									checked={formats.includes(format.id)}
									onCheckedChange={() => toggleFormat(format.id)}
									disabled={isWorking}
								/>
								<span className="font-medium">{format.label}</span>
								<span className="text-muted-foreground text-xs">{format.detail}</span>
							</label>
						))}
					</div>

					<div className="flex flex-col gap-2">
						<Label>When the shape changes</Label>
						<div role="group" aria-label="Fit" className="bg-accent flex rounded-md p-0.5">
							{FITS.map((option) => (
								<button
									key={option.id}
									type="button"
									title={option.detail}
									aria-pressed={fit === option.id}
									disabled={isWorking}
									onClick={() => setFit(option.id)}
									className={cn(
										"flex-1 rounded px-2 py-1.5 text-xs font-medium",
										fit === option.id
											? "bg-background text-foreground shadow-sm"
											: "text-muted-foreground",
									)}
								>
									{option.label}
								</button>
							))}
						</div>
						<p className="text-muted-foreground text-xs">
							{FITS.find((option) => option.id === fit)?.detail}.
						</p>
					</div>

					{state.status === "working" && (
						<div className="flex flex-col gap-1.5">
							<Progress value={state.progress} className="h-1.5" />
							<p className="text-muted-foreground text-xs">{state.message}</p>
						</div>
					)}
					{state.status === "idle" && state.error && (
						<p className="text-destructive text-sm">{state.error}</p>
					)}
				</DialogBody>
				<DialogFooter>
					<Button variant="outline" onClick={onClose} disabled={isWorking}>
						Cancel
					</Button>
					<Button
						onClick={() => void handleCut()}
						disabled={isWorking || formats.length === 0 || !start.trim() || !end.trim()}
					>
						{isWorking
							? "Cutting…"
							: `Cut ${formats.length} clip${formats.length === 1 ? "" : "s"}`}
					</Button>
				</DialogFooter>
			</DialogContent>
		</Dialog>
	);
}

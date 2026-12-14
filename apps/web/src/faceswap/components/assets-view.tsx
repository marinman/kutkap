import { useEffect, useRef, useState } from "react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Label } from "@/components/ui/label";
import { Progress } from "@/components/ui/progress";
import {
	Select,
	SelectContent,
	SelectItem,
	SelectTrigger,
	SelectValue,
} from "@/components/ui/select";
import { Slider } from "@/components/ui/slider";
import { Spinner } from "@/components/ui/spinner";
import { Switch } from "@/components/ui/switch";
import { PanelView } from "@/components/editor/panels/assets/views/base-panel";
import { useEditor } from "@/editor/use-editor";
import type { MediaAsset } from "@/media/types";
import { cn } from "@/utils/ui";
import {
	fetchFaceFusionOptions,
	fetchFaceSwapStatus,
	openFaceFusion,
	type FaceFusionOption,
	type FaceFusionOptions,
	type FaceSwapStatus,
	type OptionValue,
} from "@/faceswap/api";
import { useFaceSwapStore } from "@/faceswap/faceswap-store";
import {
	BACKGROUND_COLORS,
	FACE_FIELDS,
	FACEFUSION_TOOLS,
	formatChoice,
	ORDER_LABELS,
	type ToolField,
} from "@/faceswap/tools";

const SELECTOR_MODE = "--face-selector-mode";

export function FaceSwapView() {
	const editor = useEditor();
	const assets = useEditor((e) => e.media.getAssets());
	const { run, start, cancel, preferredTargetId, setPreferredTargetId } =
		useFaceSwapStore();
	const [status, setStatus] = useState<FaceSwapStatus | null | "loading">(
		"loading",
	);
	const [schema, setSchema] = useState<FaceFusionOptions | null>(null);
	const [uploadedFace, setUploadedFace] = useState<File | null>(null);
	const [faceId, setFaceId] = useState<string | null>(null);
	const [uploadedAudio, setUploadedAudio] = useState<File | null>(null);
	const [audioId, setAudioId] = useState<string | null>(null);
	const [targetId, setTargetId] = useState<string | null>(null);
	const [tools, setTools] = useState<string[]>(["face_swapper"]);
	// Only the values the user changed; everything else uses FaceFusion's defaults.
	const [values, setValues] = useState<Record<string, OptionValue>>({
		[SELECTOR_MODE]: "one",
	});
	const [fast, setFast] = useState(true);
	const faceInputRef = useRef<HTMLInputElement>(null);
	const audioInputRef = useRef<HTMLInputElement>(null);

	const [uploadedFaceUrl, setUploadedFaceUrl] = useState<string | null>(null);

	useEffect(() => {
		void fetchFaceSwapStatus().then(setStatus);
	}, []);

	useEffect(() => {
		if (status === "loading" || !status?.available) return;
		fetchFaceFusionOptions()
			.then(setSchema)
			.catch((error: unknown) =>
				toast.error(error instanceof Error ? error.message : "Couldn't read FaceFusion's options"),
			);
	}, [status]);

	useEffect(() => {
		if (!preferredTargetId) return;
		setTargetId(preferredTargetId);
		setPreferredTargetId(null);
	}, [preferredTargetId, setPreferredTargetId]);

	useEffect(() => {
		if (!uploadedFace) {
			setUploadedFaceUrl(null);
			return;
		}
		const url = URL.createObjectURL(uploadedFace);
		setUploadedFaceUrl(url);
		return () => URL.revokeObjectURL(url);
	}, [uploadedFace]);

	const images = assets.filter((asset) => asset.type === "image");
	const audios = assets.filter((asset) => asset.type === "audio");
	const targets = assets.filter(
		(asset) => asset.type === "video" || asset.type === "image",
	);
	const faceFile =
		uploadedFace ?? images.find((asset) => asset.id === faceId)?.file ?? null;
	const audioFile =
		uploadedAudio ?? audios.find((asset) => asset.id === audioId)?.file ?? null;
	const target = targets.find((asset) => asset.id === targetId) ?? null;
	const isRunning = run.status === "running";

	const needsFace = tools.includes("face_swapper");
	const needsAudio = tools.includes("lip_syncer");
	const usesFaces = FACEFUSION_TOOLS.some(
		(tool) => tool.usesFaces && tools.includes(tool.processor),
	);
	const missing = !target
		? "Choose a video or image"
		: tools.length === 0
			? "Turn on at least one tool"
			: needsFace && !faceFile
				? "Choose a face photo"
				: needsAudio && !audioFile
					? "Choose an audio file for lip sync"
					: null;

	const setValue = (flag: string, value: OptionValue | undefined) =>
		setValues((current) => {
			const next = { ...current };
			if (value === undefined) delete next[flag];
			else next[flag] = value;
			return next;
		});

	const toggleTool = (processor: string, on: boolean) =>
		setTools((current) =>
			on ? [...current, processor] : current.filter((p) => p !== processor),
		);

	const handleRun = () => {
		if (missing || !target) return;
		// Send only settings that belong to tools that are on.
		const relevant = new Set<string>([
			...FACEFUSION_TOOLS.filter((tool) => tools.includes(tool.processor)).flatMap(
				(tool) => tool.fields.map((field) => field.flag),
			),
			...(usesFaces ? [SELECTOR_MODE, ...FACE_FIELDS.map((field) => field.flag)] : []),
		]);
		const options = Object.fromEntries(
			Object.entries(values).filter(([flag]) => relevant.has(flag)),
		);
		void start({
			editor,
			target: target.file,
			source: needsFace ? faceFile : null,
			audio: needsAudio ? audioFile : null,
			processors: tools,
			options,
			fast,
		});
	};

	const handleOpenFaceFusion = async () => {
		try {
			await openFaceFusion();
		} catch (error) {
			toast.error(error instanceof Error ? error.message : "Couldn't open FaceFusion");
		}
	};

	if (status === "loading" || (status?.available && !schema)) {
		return (
			<PanelView title="FaceFusion">
				<div className="flex justify-center p-6">
					<Spinner />
				</div>
			</PanelView>
		);
	}

	if (!status || !status.available || !schema) {
		return (
			<PanelView title="FaceFusion">
				<p className="text-muted-foreground p-1 text-sm">
					{status === null
						? "Kutkap's background service isn't running. Open Kutkap from its app icon."
						: "FaceFusion wasn't found in ~/facefusion. Install it there to use face swap."}
				</p>
			</PanelView>
		);
	}

	const fieldProps = {
		schema,
		values,
		setValue,
		disabled: isRunning,
	};

	return (
		<PanelView title="FaceFusion">
			<input
				ref={faceInputRef}
				type="file"
				accept="image/jpeg,image/png,image/webp"
				className="hidden"
				onChange={(event) => {
					const file = event.target.files?.[0] ?? null;
					event.target.value = "";
					if (file) {
						setUploadedFace(file);
						setFaceId(null);
					}
				}}
			/>
			<input
				ref={audioInputRef}
				type="file"
				accept="audio/*"
				className="hidden"
				onChange={(event) => {
					const file = event.target.files?.[0] ?? null;
					event.target.value = "";
					if (file) {
						setUploadedAudio(file);
						setAudioId(null);
					}
				}}
			/>
			<div className="flex flex-col gap-4 pb-3">
				<section className="flex flex-col gap-2">
					<Label>Video or image to change</Label>
					<p className="text-muted-foreground -mt-1 text-[11px]">Click a selected item again to unselect it.</p>
					{targets.length === 0 ? (
						<p className="text-muted-foreground text-xs">
							Import a video or image in Media first.
						</p>
					) : (
						<div className="flex max-h-44 flex-col gap-1 overflow-y-auto">
							{targets.map((asset) => (
								<TargetRow
									key={asset.id}
									asset={asset}
									isSelected={targetId === asset.id}
									onClick={() => setTargetId(targetId === asset.id ? null : asset.id)}
								/>
							))}
						</div>
					)}
				</section>

				<section className="flex flex-col gap-2">
					<Label>Tools</Label>
					{FACEFUSION_TOOLS.map((tool) => {
						const isOn = tools.includes(tool.processor);
						return (
							<div
								key={tool.processor}
								className={cn("rounded-md border p-2", isOn && "border-primary/60 bg-accent/40")}
							>
								<div className="flex items-start justify-between gap-2">
									<div>
										<p className="text-xs font-medium">{tool.label}</p>
										<p className="text-muted-foreground text-[11px] leading-snug">
											{tool.description}
										</p>
									</div>
									<Switch
										checked={isOn}
										onCheckedChange={(on) => toggleTool(tool.processor, on)}
										disabled={isRunning}
										aria-label={tool.label}
									/>
								</div>
								{isOn && (
									<div className="mt-2 flex flex-col gap-2">
										{tool.processor === "face_swapper" && (
											<FacePicker
												images={images}
												uploadedFace={uploadedFace}
												uploadedFaceUrl={uploadedFaceUrl}
												faceId={faceId}
												disabled={isRunning}
												onPickAsset={(id) => {
													setUploadedFace(null);
													setFaceId(!uploadedFace && faceId === id ? null : id);
												}}
												onClearUpload={() => setUploadedFace(null)}
												onUpload={() => faceInputRef.current?.click()}
											/>
										)}
										{tool.processor === "lip_syncer" && (
											<AudioPicker
												audios={audios}
												uploadedAudio={uploadedAudio}
												audioId={audioId}
												disabled={isRunning}
												onPickAsset={(id) => {
													setUploadedAudio(null);
													setAudioId(!uploadedAudio && audioId === id ? null : id);
												}}
												onClearUpload={() => setUploadedAudio(null)}
												onUpload={() => audioInputRef.current?.click()}
											/>
										)}
										<FieldList fields={tool.fields} {...fieldProps} />
									</div>
								)}
							</div>
						);
					})}
				</section>

				{usesFaces && (
					<section className="flex flex-col gap-2">
						<Label>Which faces</Label>
						<Segmented
							value={String(values[SELECTOR_MODE] ?? "one")}
							options={[
								{ value: "one", label: "One face" },
								{ value: "many", label: "Everyone" },
							]}
							disabled={isRunning}
							onChange={(value) => setValue(SELECTOR_MODE, value)}
						/>
						<FieldList fields={FACE_FIELDS} {...fieldProps} />
					</section>
				)}

				<section className="flex items-center justify-between gap-2">
					<div>
						<Label htmlFor="facefusion-fast" className="text-xs">
							Fast mode
						</Label>
						<p className="text-muted-foreground text-[11px] leading-snug">
							Videos at 720p and 30 fps. Turn off for full quality (much slower).
						</p>
					</div>
					<Switch
						id="facefusion-fast"
						checked={fast}
						onCheckedChange={setFast}
						disabled={isRunning}
					/>
				</section>

				{isRunning ? (
					<div className="flex flex-col gap-2">
						<Progress value={run.progress} className="h-1.5" />
						<p className="text-muted-foreground text-xs">{run.message}</p>
						<Button variant="outline" size="sm" onClick={() => void cancel()}>
							Cancel
						</Button>
					</div>
				) : (
					<div className="flex flex-col gap-1">
						<Button onClick={handleRun} disabled={Boolean(missing)}>
							{tools.length === 1 && needsFace ? "Swap faces" : "Run FaceFusion"}
						</Button>
						{missing && (
							<p className="text-muted-foreground text-center text-[11px]">{missing}</p>
						)}
					</div>
				)}
				{run.status === "idle" && run.error && (
					<p className="text-destructive text-xs">{run.error}</p>
				)}

				<p className="text-muted-foreground text-[11px] leading-snug">
					Runs on this Mac with your FaceFusion. A tool's AI model downloads
					the first time you use it. Only use faces and voices of people
					who've agreed to it.{" "}
					<button
						type="button"
						className="text-foreground underline underline-offset-2"
						onClick={() => void handleOpenFaceFusion()}
					>
						Open FaceFusion
					</button>{" "}
					to pick one specific person in a group.
				</p>
			</div>
		</PanelView>
	);
}

type FieldProps = {
	schema: FaceFusionOptions;
	values: Record<string, OptionValue>;
	setValue: (flag: string, value: OptionValue | undefined) => void;
	disabled: boolean;
};

/** A tool's main settings, with the rest behind "More settings". */
function FieldList({ fields, ...props }: FieldProps & { fields: ToolField[] }) {
	const [showAdvanced, setShowAdvanced] = useState(false);
	const available = fields.filter((field) => props.schema.options[field.flag]);
	const basic = available.filter((field) => !field.advanced);
	const advanced = available.filter((field) => field.advanced);
	return (
		<>
			{basic.map((field) => (
				<Field key={field.flag} field={field} {...props} />
			))}
			{advanced.length > 0 && (
				<button
					type="button"
					className="text-muted-foreground self-start text-[11px] underline underline-offset-2"
					onClick={() => setShowAdvanced((value) => !value)}
				>
					{showAdvanced ? "Fewer settings" : "More settings"}
				</button>
			)}
			{showAdvanced &&
				advanced.map((field) => <Field key={field.flag} field={field} {...props} />)}
		</>
	);
}

function Field({
	field,
	schema,
	values,
	setValue,
	disabled,
}: FieldProps & { field: ToolField }) {
	const spec = schema.options[field.flag] as FaceFusionOption;
	const value = values[field.flag] ?? (spec.default as OptionValue | null) ?? undefined;
	const choices = spec.choices ?? [];

	if (field.kind === "color") {
		const current = JSON.stringify(value);
		return (
			<FieldRow label={field.label}>
				<div className="flex flex-wrap gap-1">
					{BACKGROUND_COLORS.map((color) => (
						<button
							key={color.label}
							type="button"
							disabled={disabled}
							aria-pressed={current === JSON.stringify(color.value)}
							onClick={() => setValue(field.flag, color.value)}
							className={cn(
								"rounded border px-2 py-0.5 text-[11px]",
								current === JSON.stringify(color.value)
									? "border-primary bg-accent"
									: "border-border",
							)}
						>
							{color.label}
						</button>
					))}
				</div>
			</FieldRow>
		);
	}

	if (spec.multiple && choices.length > 0) {
		const selected = Array.isArray(value) ? value.map(String) : [];
		return (
			<FieldRow label={field.label}>
				<div className="flex flex-wrap gap-1">
					{choices.map((choice) => {
						const isOn = selected.includes(String(choice));
						return (
							<button
								key={String(choice)}
								type="button"
								disabled={disabled || (isOn && selected.length === 1)}
								aria-pressed={isOn}
								onClick={() =>
									setValue(
										field.flag,
										isOn
											? selected.filter((item) => item !== String(choice))
											: [...selected, String(choice)],
									)
								}
								className={cn(
									"rounded border px-2 py-0.5 text-[11px]",
									isOn ? "border-primary bg-accent" : "border-border text-muted-foreground",
								)}
							>
								{formatChoice(choice)}
							</button>
						);
					})}
				</div>
			</FieldRow>
		);
	}

	if (typeof choices[0] === "number") {
		const numbers = choices as number[];
		const min = numbers[0];
		const max = numbers[numbers.length - 1];
		const step = numbers.length > 1 ? numbers[1] - numbers[0] : 1;
		const isAgeEnd = field.flag.endsWith("age-end");
		const current = typeof value === "number" ? value : isAgeEnd ? max : min;
		return (
			<FieldRow label={field.label} detail={formatNumber(current, step)}>
				<Slider
					min={min}
					max={max}
					step={step}
					value={[current]}
					disabled={disabled}
					onValueChange={([next]) => setValue(field.flag, next)}
				/>
			</FieldRow>
		);
	}

	if (choices.length > 0) {
		return (
			<FieldRow label={field.label}>
				<Select
					value={value === undefined ? undefined : String(value)}
					onValueChange={(next) => setValue(field.flag, next)}
					disabled={disabled}
				>
					<SelectTrigger className="h-7 text-xs">
						<SelectValue placeholder="Anyone" />
					</SelectTrigger>
					<SelectContent>
						{choices.map((choice) => (
							<SelectItem key={String(choice)} value={String(choice)} className="text-xs">
								{labelForChoice(field.flag, choice)}
							</SelectItem>
						))}
					</SelectContent>
				</Select>
			</FieldRow>
		);
	}

	return null;
}

function labelForChoice(flag: string, choice: string | number): string {
	if (flag === "--face-selector-order") return ORDER_LABELS[String(choice)] ?? formatChoice(choice);
	if (flag === "--face-selector-gender" && choice === "auto") return "Anyone";
	return formatChoice(choice);
}

function formatNumber(value: number, step: number): string {
	return step < 1 ? value.toFixed(2) : String(value);
}

function FieldRow({
	label,
	detail,
	children,
}: {
	label: string;
	detail?: string;
	children: React.ReactNode;
}) {
	return (
		<div className="flex flex-col gap-1">
			<div className="text-muted-foreground flex justify-between text-[11px]">
				<span>{label}</span>
				{detail && <span className="tabular-nums">{detail}</span>}
			</div>
			{children}
		</div>
	);
}

function Segmented({
	value,
	options,
	disabled,
	onChange,
}: {
	value: string;
	options: { value: string; label: string }[];
	disabled: boolean;
	onChange: (value: string) => void;
}) {
	return (
		<div role="group" className="bg-accent flex rounded-md p-0.5">
			{options.map((option) => (
				<button
					key={option.value}
					type="button"
					aria-pressed={value === option.value}
					disabled={disabled}
					onClick={() => onChange(option.value)}
					className={cn(
						"flex-1 rounded px-2 py-1 text-xs font-medium",
						value === option.value
							? "bg-background text-foreground shadow-sm"
							: "text-muted-foreground",
					)}
				>
					{option.label}
				</button>
			))}
		</div>
	);
}

function FacePicker({
	images,
	uploadedFace,
	uploadedFaceUrl,
	faceId,
	disabled,
	onPickAsset,
	onUpload,
	onClearUpload,
}: {
	images: MediaAsset[];
	uploadedFace: File | null;
	uploadedFaceUrl: string | null;
	faceId: string | null;
	disabled: boolean;
	onPickAsset: (id: string) => void;
	onUpload: () => void;
	onClearUpload: () => void;
}) {
	return (
		<div className="flex flex-col gap-1.5">
			<p className="text-muted-foreground text-[11px]">New face</p>
			{(uploadedFace || images.length > 0) && (
				<div className="grid grid-cols-4 gap-1.5">
					{uploadedFace && (
						<FaceTile
							label={uploadedFace.name}
							src={uploadedFaceUrl ?? undefined}
							isSelected
							onClick={onClearUpload}
						/>
					)}
					{images.map((asset) => (
						<FaceTile
							key={asset.id}
							label={asset.name}
							src={asset.thumbnailUrl ?? asset.url}
							isSelected={!uploadedFace && faceId === asset.id}
							onClick={() => onPickAsset(asset.id)}
						/>
					))}
				</div>
			)}
			<Button variant="outline" size="sm" onClick={onUpload} disabled={disabled}>
				{images.length > 0 || uploadedFace ? "Use another photo…" : "Choose a face photo…"}
			</Button>
		</div>
	);
}

function AudioPicker({
	audios,
	uploadedAudio,
	audioId,
	disabled,
	onPickAsset,
	onUpload,
	onClearUpload,
}: {
	audios: MediaAsset[];
	uploadedAudio: File | null;
	audioId: string | null;
	disabled: boolean;
	onPickAsset: (id: string) => void;
	onUpload: () => void;
	onClearUpload: () => void;
}) {
	return (
		<div className="flex flex-col gap-1">
			<p className="text-muted-foreground text-[11px]">Audio to match</p>
			{uploadedAudio && (
				<button
					type="button"
					aria-pressed
					onClick={onClearUpload}
					className="border-primary bg-accent truncate rounded border px-2 py-1 text-left text-xs"
				>
					{uploadedAudio.name}
				</button>
			)}
			{audios.map((asset) => (
				<button
					key={asset.id}
					type="button"
					aria-pressed={!uploadedAudio && audioId === asset.id}
					onClick={() => onPickAsset(asset.id)}
					className={cn(
						"truncate rounded border px-2 py-1 text-left text-xs",
						!uploadedAudio && audioId === asset.id
							? "border-primary bg-accent"
							: "border-transparent hover:bg-accent/50",
					)}
				>
					{asset.name}
				</button>
			))}
			<Button variant="outline" size="sm" onClick={onUpload} disabled={disabled}>
				Choose an audio file…
			</Button>
		</div>
	);
}

function FaceTile({
	label,
	src,
	isSelected,
	onClick,
}: {
	label: string;
	src?: string;
	isSelected: boolean;
	onClick: () => void;
}) {
	return (
		<button
			type="button"
			title={label}
			aria-pressed={isSelected}
			onClick={onClick}
			className={cn(
				"bg-accent aspect-square overflow-hidden rounded-md border-2",
				isSelected ? "border-primary" : "border-transparent",
			)}
		>
			{src && <img src={src} alt={label} className="size-full object-cover" />}
		</button>
	);
}

function TargetRow({
	asset,
	isSelected,
	onClick,
}: {
	asset: MediaAsset;
	isSelected: boolean;
	onClick: () => void;
}) {
	const preview = asset.thumbnailUrl ?? (asset.type === "image" ? asset.url : undefined);
	return (
		<button
			type="button"
			aria-pressed={isSelected}
			onClick={onClick}
			className={cn(
				"flex items-center gap-2 rounded-md border p-1 text-left text-xs",
				isSelected ? "border-primary bg-accent" : "border-transparent hover:bg-accent/50",
			)}
		>
			<div className="bg-accent h-8 w-12 shrink-0 overflow-hidden rounded">
				{preview && <img src={preview} alt="" className="size-full object-cover" />}
			</div>
			<span className="truncate">{asset.name}</span>
		</button>
	);
}

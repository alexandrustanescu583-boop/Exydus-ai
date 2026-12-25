import { useEffect, useRef, useState } from "react";
import {
  BookmarkPlus,
  Check,
  Download,
  Film,
  Pause,
  Play,
  Camera,
  Circle,
} from "lucide-react";
import type { CollectionItem, PlanConfig, VideoConfig, VideoEngine } from "../types";
import { getUtcDayKey, type CloudUserProfile } from "../lib/cloudSync";
import { VideoEngineCanvas } from "./VideoEngineCanvas";
import { ExydusLoader } from "./ExydusLoader";
import { TikTokAdStudio } from "./TikTokAdStudio";

interface VideoStudioProps {
  initialPrompt?: string;
  initialConfig?: VideoConfig | null;
  onAddToCollection: (item: CollectionItem) => void;
  profile?: CloudUserProfile | null;
  activePlanConfig?: PlanConfig;
  onVideoGenerated?: () => void;
  onNavigatePlans?: () => void;
}

const DEFAULT_CONFIG: VideoConfig = {
  title: "Orizont Exydus",
  subtitle: "Călătorie monocromă prin spațiul profund",
  engine: "blackhole",
  speed: 1.0,
  density: 1.15,
  contrast: 1.15,
  symmetry: 8,
  inverted: false,
  showOverlayText: true,
  aspectRatio: "16:9",
  durationSec: 5,
};

const ENGINES: Array<{ id: VideoEngine; label: string }> = [
  { id: "blackhole", label: "Gaură neagră" },
  { id: "warp", label: "Tunel warp" },
  { id: "galaxy", label: "Galaxie" },
  { id: "waves", label: "Valuri" },
  { id: "orbit", label: "Orbită" },
  { id: "aurora", label: "Auroră" },
];

export function VideoStudio({
  initialPrompt,
  initialConfig,
  onAddToCollection,
  profile,
  activePlanConfig,
  onVideoGenerated,
  onNavigatePlans,
}: VideoStudioProps) {
  const [studioMode, setStudioMode] = useState<"procedural" | "tiktok">(
    initialConfig || initialPrompt ? "procedural" : "tiktok"
  );
  const [prompt, setPrompt] = useState(initialPrompt || "");
  const [config, setConfig] = useState<VideoConfig>(initialConfig ?? DEFAULT_CONFIG);
  const [playing, setPlaying] = useState(true);
  const [loadingDirector, setLoadingDirector] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [recording, setRecording] = useState(false);
  const [recordProgress, setRecordProgress] = useState(0);
  const [recordedUrl, setRecordedUrl] = useState<string | null>(null);
  const [recordedBlob, setRecordedBlob] = useState<Blob | null>(null);
  const [saved, setSaved] = useState(false);

  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const recorderRef = useRef<MediaRecorder | null>(null);
  const timerRef = useRef<number | null>(null);

  const isFounder = profile?.role === "fondator";
  const isSuspended = Boolean(profile?.suspended && !isFounder);
  const isSameDay = profile?.usageDay === getUtcDayKey();
  const videosUsedToday = isSameDay ? profile?.videosToday || 0 : 0;
  const dailyLimit = activePlanConfig?.dailyVideos ?? 9999;
  const limitReached = Boolean(profile && !isFounder && videosUsedToday >= dailyLimit);

  useEffect(() => {
    if (initialPrompt) setPrompt(initialPrompt);
  }, [initialPrompt]);

  useEffect(() => {
    if (initialConfig) {
      setConfig(initialConfig);
      setRecordedBlob(null);
      setRecordedUrl((prev) => {
        if (prev) URL.revokeObjectURL(prev);
        return null;
      });
    }
  }, [initialConfig]);

  useEffect(() => {
    return () => {
      if (timerRef.current) window.clearInterval(timerRef.current);
      if (recordedUrl) URL.revokeObjectURL(recordedUrl);
    };
  }, [recordedUrl]);

  const handleDirectWithAI = async () => {
    if (!prompt.trim() || loadingDirector || isSuspended || limitReached) return;
    setLoadingDirector(true);
    setError(null);
    setSaved(false);
    try {
      const res = await fetch("/api/video-director", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          prompt: prompt.trim(),
          aspectRatio: config.aspectRatio,
          durationSec: config.durationSec,
        }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || "Eroare la regizarea scenei.");
      setConfig((prev) => ({
        ...prev,
        ...data,
        aspectRatio: prev.aspectRatio,
        durationSec: prev.durationSec,
      }));
      setPlaying(true);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Nu am putut regiza scena video.");
    } finally {
      setLoadingDirector(false);
    }
  };

  const captureSnapshot = (): string | undefined => {
    const canvas = canvasRef.current;
    if (!canvas) return undefined;
    try {
      return canvas.toDataURL("image/png");
    } catch {
      return undefined;
    }
  };

  const downloadSnapshot = () => {
    const url = captureSnapshot();
    if (!url) return;
    const a = document.createElement("a");
    a.href = url;
    a.download = `${config.title.toLowerCase().replace(/\s+/g, "-") || "exydus-cadru"}.png`;
    a.click();
  };

  const startRecording = () => {
    const canvas = canvasRef.current;
    if (!canvas || recording || isSuspended || limitReached) return;
    if (typeof MediaRecorder === "undefined" || !canvas.captureStream) {
      setError("Browserul tău nu suportă înregistrare WebM directă din Canvas.");
      return;
    }

    setError(null);
    setPlaying(true);
    setRecordedBlob(null);
    setRecordedUrl((prev) => {
      if (prev) URL.revokeObjectURL(prev);
      return null;
    });

    const stream = canvas.captureStream(30);
    const mimeCandidates = ["video/webm;codecs=vp9", "video/webm;codecs=vp8", "video/webm"];
    const mimeType = mimeCandidates.find((m) => MediaRecorder.isTypeSupported(m)) || "";

    try {
      const recorder = new MediaRecorder(stream, mimeType ? { mimeType, videoBitsPerSecond: 3_500_000 } : undefined);
      const chunks: BlobPart[] = [];
      recorder.ondataavailable = (e) => {
        if (e.data.size > 0) chunks.push(e.data);
      };
      recorder.onstop = () => {
        const blob = new Blob(chunks, { type: mimeType || "video/webm" });
        const url = URL.createObjectURL(blob);
        setRecordedBlob(blob);
        setRecordedUrl(url);
        setRecording(false);
        setRecordProgress(0);
        if (timerRef.current) window.clearInterval(timerRef.current);
        onVideoGenerated?.();
      };

      recorderRef.current = recorder;
      recorder.start();
      setRecording(true);
      setRecordProgress(0);

      const totalMs = config.durationSec * 1000;
      const started = Date.now();
      timerRef.current = window.setInterval(() => {
        const elapsed = Date.now() - started;
        const pct = Math.min(100, (elapsed / totalMs) * 100);
        setRecordProgress(pct);
        if (elapsed >= totalMs) {
          recorder.stop();
        }
      }, 80);
    } catch (err) {
      setRecording(false);
      setError(err instanceof Error ? err.message : "Nu am putut porni înregistrarea video.");
    }
  };

  const downloadVideo = () => {
    if (!recordedUrl) return;
    const a = document.createElement("a");
    a.href = recordedUrl;
    a.download = `${config.title.toLowerCase().replace(/\s+/g, "-") || "exydus-video"}.webm`;
    a.click();
  };

  const handleSave = () => {
    const thumb = captureSnapshot();
    onAddToCollection({
      id: `vid-${Date.now()}`,
      kind: "video",
      title: config.title || "Secvență Video Exydus",
      subtitle: config.subtitle,
      prompt: prompt.trim() || config.subtitle,
      imageUrl: thumb,
      videoBlob: recordedBlob ?? undefined,
      aspectRatio: config.aspectRatio,
      videoConfig: { ...config },
      textContent: config.voiceoverScript,
      tags: ["video", config.engine, recordedBlob ? "webm" : "preset"],
      createdAt: Date.now(),
    });
    setSaved(true);
  };

  return (
    <div className="relative z-10 mx-auto flex h-full w-full max-w-[1380px] flex-col gap-6 overflow-y-auto px-4 pb-28 pt-6 md:px-8">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-end sm:justify-between">
        <div>
          <h2 className="text-2xl font-semibold tracking-tight text-zinc-950 dark:text-white">
            Studio Video
          </h2>
          <p className="mt-1 text-sm leading-relaxed text-zinc-600 dark:text-zinc-400">
            {studioMode === "tiktok"
              ? "Creează și exportă reclama verticală 9:16 pentru TikTok cu numele EXYDUS."
              : "Regizează animații cosmice în alb și negru, ajustează parametrii în timp real și exportă clipuri WebM reale."}
          </p>
        </div>
        <div className="inline-flex w-fit rounded-xl border border-zinc-200 bg-white/85 p-1 dark:border-zinc-800 dark:bg-zinc-950/85">
          <button
            type="button"
            onClick={() => setStudioMode("procedural")}
            className={`rounded-lg px-3.5 py-1.5 text-xs font-medium whitespace-nowrap transition-colors ${
              studioMode === "procedural"
                ? "bg-zinc-900 text-white dark:bg-white dark:text-black"
                : "text-zinc-600 hover:text-zinc-950 dark:text-zinc-400 dark:hover:text-white"
            }`}
          >
            Scene cosmice
          </button>
          <button
            type="button"
            onClick={() => setStudioMode("tiktok")}
            className={`rounded-lg px-3.5 py-1.5 text-xs font-medium whitespace-nowrap transition-colors ${
              studioMode === "tiktok"
                ? "bg-zinc-900 text-white dark:bg-white dark:text-black"
                : "text-zinc-600 hover:text-zinc-950 dark:text-zinc-400 dark:hover:text-white"
            }`}
          >
            Reclamă TikTok 9:16
          </button>
        </div>
      </div>

      {studioMode === "tiktok" ? (
        <TikTokAdStudio
          onAddToCollection={onAddToCollection}
          onVideoGenerated={onVideoGenerated}
        />
      ) : (
      <div className="flex flex-col gap-6 lg:flex-row lg:items-start">
      {/* Left Control Column */}
      <div className="w-full shrink-0 space-y-5 lg:w-[370px]">

        <div className="space-y-4 rounded-2xl border border-zinc-200 bg-white/85 p-5 dark:border-zinc-800 dark:bg-zinc-950/85">
          <div>
            <label htmlFor="video-prompt" className="mb-1.5 block text-xs font-medium text-zinc-600 dark:text-zinc-400">
              Regizare cu inteligență artificială
            </label>
            <textarea
              id="video-prompt"
              value={prompt}
              onChange={(e) => setPrompt(e.target.value)}
              rows={2}
              placeholder="Ex: Zbor cu viteză warp printr-un tunel de stele albe tăcute…"
              className="w-full resize-none rounded-xl border border-zinc-200 bg-zinc-50 px-3.5 py-2.5 text-sm text-zinc-950 placeholder:text-zinc-400 focus:border-zinc-500 focus:outline-none dark:border-zinc-800 dark:bg-zinc-900 dark:text-zinc-100 dark:placeholder:text-zinc-500"
            />
            <button
              type="button"
              onClick={handleDirectWithAI}
              disabled={!prompt.trim() || loadingDirector || isSuspended || limitReached}
              className="mt-2.5 flex w-full items-center justify-center gap-2 rounded-xl bg-zinc-900 px-4 py-2.5 text-sm font-medium text-white transition-opacity hover:opacity-90 disabled:opacity-40 dark:bg-white dark:text-black"
            >
              {loadingDirector ? <ExydusLoader variant="orbit" size="sm" /> : <Film className="h-4 w-4" />}
              {loadingDirector ? "Se configurează scena…" : "Regizează scena"}
            </button>
            {profile && !isFounder && activePlanConfig && (
              <div className="mt-2 flex items-center justify-between text-[11px] text-zinc-500">
                <span>Exporturi video azi ({activePlanConfig.name})</span>
                <span className="font-mono tabular-nums">
                  {videosUsedToday}/{dailyLimit}
                </span>
              </div>
            )}
            {isSuspended && (
              <div className="mt-2 rounded-xl border border-zinc-300 bg-zinc-100 px-3 py-2 text-xs text-zinc-900 dark:border-zinc-700 dark:bg-zinc-900 dark:text-zinc-100">
                Contul tău este suspendat temporar.
              </div>
            )}
            {limitReached && (
              <div className="mt-2 flex flex-wrap items-center justify-between gap-2 rounded-xl border border-zinc-300 bg-zinc-100 px-3 py-2 text-xs text-zinc-900 dark:border-zinc-700 dark:bg-zinc-900 dark:text-zinc-100">
                <span>Ai atins limita zilnică ({dailyLimit} video).</span>
                {onNavigatePlans && (
                  <button
                    type="button"
                    onClick={onNavigatePlans}
                    className="font-semibold underline underline-offset-4"
                  >
                    Vezi Abonamente
                  </button>
                )}
              </div>
            )}
          </div>

          <div className="border-t border-zinc-200/80 pt-4 dark:border-zinc-800/80">
            <div className="mb-2 text-xs font-medium text-zinc-600 dark:text-zinc-400">Scenă vizuală</div>
            <div className="grid grid-cols-3 gap-1.5">
              {ENGINES.map((e) => (
                <button
                  key={e.id}
                  type="button"
                  onClick={() => setConfig((prev) => ({ ...prev, engine: e.id }))}
                  className={`rounded-lg px-2 py-2 text-xs font-medium transition-colors whitespace-nowrap ${
                    config.engine === e.id
                      ? "bg-zinc-900 text-white dark:bg-white dark:text-black"
                      : "border border-zinc-200 bg-zinc-50 text-zinc-700 hover:border-zinc-400 dark:border-zinc-800 dark:bg-zinc-900 dark:text-zinc-300"
                  }`}
                >
                  {e.label}
                </button>
              ))}
            </div>
          </div>

          <div className="grid grid-cols-2 gap-3">
            <div>
              <div className="mb-1.5 text-xs font-medium text-zinc-600 dark:text-zinc-400">Format</div>
              <div className="flex rounded-lg bg-zinc-100 p-0.5 dark:bg-zinc-900">
                {(["16:9", "9:16", "1:1"] as const).map((r) => (
                  <button
                    key={r}
                    type="button"
                    onClick={() => setConfig((prev) => ({ ...prev, aspectRatio: r }))}
                    className={`flex-1 rounded-md py-1.5 font-mono text-xs tabular-nums transition-colors ${
                      config.aspectRatio === r
                        ? "bg-white text-zinc-950 shadow-sm dark:bg-zinc-800 dark:text-white"
                        : "text-zinc-500"
                    }`}
                  >
                    {r}
                  </button>
                ))}
              </div>
            </div>

            <div>
              <div className="mb-1.5 text-xs font-medium text-zinc-600 dark:text-zinc-400">Durată</div>
              <div className="flex rounded-lg bg-zinc-100 p-0.5 dark:bg-zinc-900">
                {[3, 5, 8].map((sec) => (
                  <button
                    key={sec}
                    type="button"
                    onClick={() => setConfig((prev) => ({ ...prev, durationSec: sec }))}
                    className={`flex-1 rounded-md py-1.5 font-mono text-xs tabular-nums transition-colors ${
                      config.durationSec === sec
                        ? "bg-white text-zinc-950 shadow-sm dark:bg-zinc-800 dark:text-white"
                        : "text-zinc-500"
                    }`}
                  >
                    {sec}s
                  </button>
                ))}
              </div>
            </div>
          </div>

          {/* Sliders */}
          <div className="space-y-3 pt-1">
            <div>
              <div className="mb-1 flex justify-between text-xs text-zinc-600 dark:text-zinc-400">
                <span>Viteză</span>
                <span className="font-mono tabular-nums">{config.speed.toFixed(1)}×</span>
              </div>
              <input
                type="range"
                min={0.3}
                max={2.4}
                step={0.1}
                value={config.speed}
                onChange={(e) => setConfig((p) => ({ ...p, speed: Number(e.target.value) }))}
                className="w-full accent-zinc-900 dark:accent-white"
              />
            </div>

            <div>
              <div className="mb-1 flex justify-between text-xs text-zinc-600 dark:text-zinc-400">
                <span>Densitate</span>
                <span className="font-mono tabular-nums">{Math.round(config.density * 100)}%</span>
              </div>
              <input
                type="range"
                min={0.5}
                max={1.8}
                step={0.05}
                value={config.density}
                onChange={(e) => setConfig((p) => ({ ...p, density: Number(e.target.value) }))}
                className="w-full accent-zinc-900 dark:accent-white"
              />
            </div>

            <div>
              <div className="mb-1 flex justify-between text-xs text-zinc-600 dark:text-zinc-400">
                <span>Simetrie / Raze</span>
                <span className="font-mono tabular-nums">{config.symmetry}</span>
              </div>
              <input
                type="range"
                min={2}
                max={12}
                step={1}
                value={config.symmetry}
                onChange={(e) => setConfig((p) => ({ ...p, symmetry: Number(e.target.value) }))}
                className="w-full accent-zinc-900 dark:accent-white"
              />
            </div>
          </div>

          <div className="grid grid-cols-2 gap-2">
            <input
              type="text"
              value={config.title}
              onChange={(e) => setConfig((p) => ({ ...p, title: e.target.value }))}
              placeholder="Titlu pe ecran"
              className="rounded-lg border border-zinc-200 bg-zinc-50 px-2.5 py-1.5 text-xs text-zinc-900 focus:outline-none dark:border-zinc-800 dark:bg-zinc-900 dark:text-zinc-100"
            />
            <input
              type="text"
              value={config.subtitle}
              onChange={(e) => setConfig((p) => ({ ...p, subtitle: e.target.value }))}
              placeholder="Subtitlu"
              className="rounded-lg border border-zinc-200 bg-zinc-50 px-2.5 py-1.5 text-xs text-zinc-900 focus:outline-none dark:border-zinc-800 dark:bg-zinc-900 dark:text-zinc-100"
            />
          </div>

          <div className="flex items-center gap-4 text-xs text-zinc-600 dark:text-zinc-400">
            <label className="flex cursor-pointer items-center gap-2">
              <input
                type="checkbox"
                checked={config.inverted}
                onChange={(e) => setConfig((p) => ({ ...p, inverted: e.target.checked }))}
                className="accent-zinc-900 dark:accent-white"
              />
              Mod Alb (inversat)
            </label>
            <label className="flex cursor-pointer items-center gap-2">
              <input
                type="checkbox"
                checked={config.showOverlayText}
                onChange={(e) => setConfig((p) => ({ ...p, showOverlayText: e.target.checked }))}
                className="accent-zinc-900 dark:accent-white"
              />
              Text cinema
            </label>
          </div>

          {error && (
            <div className="rounded-xl border border-zinc-300 bg-zinc-100 px-3 py-2 text-xs text-zinc-900 dark:border-zinc-700 dark:bg-zinc-900 dark:text-zinc-100">
              {error}
            </div>
          )}
        </div>

        <p className="px-1 text-xs leading-relaxed text-zinc-500 dark:text-zinc-500">
          Generarea video fotorealistă necesită cheie API plătită; studioul procedural Canvas 60fps cu export WebM funcționează direct în browser.
        </p>
      </div>

      {/* Right Preview Stage */}
      <div className="flex min-w-0 flex-1 flex-col space-y-4">
        <div className="flex flex-col items-center justify-center overflow-hidden rounded-2xl border border-zinc-200 bg-zinc-100/70 p-4 sm:p-6 dark:border-zinc-800 dark:bg-zinc-950/80">
          <div
            className={`relative overflow-hidden rounded-xl border border-zinc-300/60 bg-black shadow-xl dark:border-zinc-800 ${
              config.aspectRatio === "9:16"
                ? "aspect-[9/16] max-h-[540px] w-auto"
                : config.aspectRatio === "1:1"
                  ? "aspect-square max-h-[500px] w-full max-w-[500px]"
                  : "aspect-video w-full"
            }`}
          >
            <VideoEngineCanvas config={config} playing={playing} canvasRef={canvasRef} />
          </div>

          {/* Playback & Record Bar */}
          <div className="mt-4 flex w-full flex-wrap items-center justify-between gap-3">
            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={() => setPlaying((p) => !p)}
                className="inline-flex items-center gap-1.5 rounded-lg border border-zinc-300 bg-white px-3 py-2 text-xs font-medium text-zinc-900 transition-colors hover:bg-zinc-100 dark:border-zinc-700 dark:bg-zinc-900 dark:text-zinc-100 dark:hover:bg-zinc-800 whitespace-nowrap shrink-0"
              >
                {playing ? <Pause className="h-3.5 w-3.5" /> : <Play className="h-3.5 w-3.5" />}
                {playing ? "Pauză" : "Redare"}
              </button>
              <button
                type="button"
                onClick={downloadSnapshot}
                className="inline-flex items-center gap-1.5 rounded-lg border border-zinc-300 bg-white px-3 py-2 text-xs font-medium text-zinc-900 transition-colors hover:bg-zinc-100 dark:border-zinc-700 dark:bg-zinc-900 dark:text-zinc-100 dark:hover:bg-zinc-800 whitespace-nowrap shrink-0"
              >
                <Camera className="h-3.5 w-3.5" />
                Cadru PNG
              </button>
            </div>

            <div className="flex flex-wrap items-center gap-2">
              <button
                type="button"
                onClick={startRecording}
                disabled={recording || isSuspended || limitReached}
                className="inline-flex items-center gap-2 rounded-lg bg-zinc-900 px-4 py-2 text-xs font-medium text-white transition-opacity hover:opacity-90 disabled:opacity-40 dark:bg-white dark:text-black whitespace-nowrap shrink-0"
              >
                <Circle className={`h-3 w-3 ${recording ? "fill-current" : ""}`} />
                {recording
                  ? `Se înregistrează ${Math.round(recordProgress)}%`
                  : `Înregistrează ${config.durationSec}s WebM`}
              </button>
              <button
                type="button"
                onClick={handleSave}
                className="inline-flex items-center gap-1.5 rounded-lg border border-zinc-300 bg-white px-3 py-2 text-xs font-medium text-zinc-900 transition-colors hover:bg-zinc-100 dark:border-zinc-700 dark:bg-zinc-900 dark:text-zinc-100 dark:hover:bg-zinc-800 whitespace-nowrap shrink-0"
              >
                {saved ? <Check className="h-3.5 w-3.5" /> : <BookmarkPlus className="h-3.5 w-3.5" />}
                {saved ? "Salvat" : "Salvează"}
              </button>
            </div>
          </div>

          {recording && (
            <div className="mt-3 h-1 w-full overflow-hidden rounded-full bg-zinc-200 dark:bg-zinc-800">
              <div
                className="h-full bg-zinc-900 transition-all duration-100 dark:bg-white"
                style={{ width: `${recordProgress}%` }}
              />
            </div>
          )}
        </div>

        {/* Recorded Video Ready Panel */}
        {recordedUrl && (
          <div className="rounded-2xl border border-zinc-200 bg-white/90 p-5 dark:border-zinc-800 dark:bg-zinc-950/90">
            <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
              <div>
                <h3 className="text-sm font-semibold text-zinc-950 dark:text-white">
                  Clipul video este gata
                </h3>
                <p className="text-xs text-zinc-500">
                  WebM · {config.aspectRatio} · {config.durationSec}s
                </p>
              </div>
              <button
                type="button"
                onClick={downloadVideo}
                className="inline-flex items-center gap-1.5 rounded-lg bg-zinc-900 px-3.5 py-2 text-xs font-medium text-white dark:bg-white dark:text-black"
              >
                <Download className="h-3.5 w-3.5" />
                Descarcă WebM
              </button>
            </div>
            <video
              src={recordedUrl}
              controls
              loop
              playsInline
              className="max-h-72 w-full rounded-xl border border-zinc-200 bg-black dark:border-zinc-800"
            />
          </div>
        )}

        {/* AI Storyboard & Voiceover */}
        {(config.voiceoverScript || (config.scenes && config.scenes.length > 0)) && (
          <div className="rounded-2xl border border-zinc-200 bg-white/85 p-5 dark:border-zinc-800 dark:bg-zinc-950/85">
            <h3 className="text-sm font-semibold text-zinc-950 dark:text-white">
              Plan regizoral & scenariu
            </h3>
            {config.voiceoverScript && (
              <p className="mt-2 text-sm leading-relaxed text-zinc-700 dark:text-zinc-300">
                „{config.voiceoverScript}”
              </p>
            )}
            {config.scenes && config.scenes.length > 0 && (
              <div className="mt-4 divide-y divide-zinc-200/80 dark:divide-zinc-800/80">
                {config.scenes.map((sc, i) => (
                  <div key={i} className="grid grid-cols-1 gap-1 py-2.5 text-xs sm:grid-cols-[80px_1fr_auto] sm:gap-4">
                    <span className="font-mono text-zinc-500 tabular-nums">{sc.timeRange}</span>
                    <span className="text-zinc-800 dark:text-zinc-200">{sc.description}</span>
                    <span className="text-zinc-500">{sc.cameraMove}</span>
                  </div>
                ))}
              </div>
            )}
          </div>
        )}
      </div>
      </div>
      )}
    </div>
  );
}

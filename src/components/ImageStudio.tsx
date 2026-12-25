import { useEffect, useState } from "react";
import { BookmarkPlus, Check, Copy, Download, Image as ImageIcon } from "lucide-react";
import type { CollectionItem, PlanConfig } from "../types";
import { getUtcDayKey, type CloudUserProfile } from "../lib/cloudSync";
import { ExydusLoader } from "./ExydusLoader";

interface ImageStudioProps {
  initialPrompt?: string;
  onAddToCollection: (item: CollectionItem) => void;
  profile?: CloudUserProfile | null;
  activePlanConfig?: PlanConfig;
  onImageGenerated?: () => void;
  onNavigatePlans?: () => void;
}

interface GeneratedArt {
  title: string;
  caption: string;
  svg: string;
  photoPrompt: string;
  tags: string[];
  aspectRatio: "1:1" | "16:9" | "3:4";
}

const STYLE_PRESETS = [
  "Astronomie minimalistă",
  "Arhitectură brutalistă",
  "Gravură geometrică",
  "Poster expoziție modernă",
  "Nebuloasă & halouri",
];

const QUICK_IDEAS = [
  "Eclipsă de soare cu inele orbitale geometrice",
  "Observator spațial izolat pe creasta lunară",
  "Planeta Saturn desenată din linii argintii fine",
  "Caleidoscop cosmic monocrom simetric",
];

export function ImageStudio({
  initialPrompt,
  onAddToCollection,
  profile,
  activePlanConfig,
  onImageGenerated,
  onNavigatePlans,
}: ImageStudioProps) {
  const [prompt, setPrompt] = useState(initialPrompt || "");
  const [stylePreset, setStylePreset] = useState(STYLE_PRESETS[0]);
  const [paletteMode, setPaletteMode] = useState<"dark" | "light" | "silver">("dark");
  const [aspectRatio, setAspectRatio] = useState<"1:1" | "16:9" | "3:4">("1:1");
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [result, setResult] = useState<GeneratedArt | null>(null);
  const [saved, setSaved] = useState(false);
  const [copiedPrompt, setCopiedPrompt] = useState(false);

  const isFounder = profile?.role === "fondator";
  const isSuspended = Boolean(profile?.suspended && !isFounder);
  const isSameDay = profile?.usageDay === getUtcDayKey();
  const imagesUsedToday = isSameDay ? profile?.imagesToday || 0 : 0;
  const dailyLimit = activePlanConfig?.dailyImages ?? 9999;
  const limitReached = Boolean(profile && !isFounder && imagesUsedToday >= dailyLimit);

  useEffect(() => {
    if (initialPrompt) setPrompt(initialPrompt);
  }, [initialPrompt]);

  const handleGenerate = async (overridePrompt?: string) => {
    const target = (overridePrompt ?? prompt).trim();
    if (!target || loading || isSuspended || limitReached) return;
    if (overridePrompt) setPrompt(overridePrompt);

    setLoading(true);
    setError(null);
    setSaved(false);

    try {
      const res = await fetch("/api/svg-art", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ prompt: target, stylePreset, paletteMode, aspectRatio }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || "Eroare la generare.");
      setResult(data);
      onImageGenerated?.();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Nu am putut genera imaginea.");
    } finally {
      setLoading(false);
    }
  };

  const downloadSvg = () => {
    if (!result) return;
    const blob = new Blob([result.svg], { type: "image/svg+xml;charset=utf-8" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = `${result.title.toLowerCase().replace(/\s+/g, "-") || "exydus-art"}.svg`;
    a.click();
    URL.revokeObjectURL(url);
  };

  const downloadPng = () => {
    if (!result) return;
    const w = result.aspectRatio === "16:9" ? 1280 : result.aspectRatio === "3:4" ? 900 : 1080;
    const h = result.aspectRatio === "16:9" ? 720 : result.aspectRatio === "3:4" ? 1200 : 1080;

    const svgBlob = new Blob([result.svg], { type: "image/svg+xml;charset=utf-8" });
    const url = URL.createObjectURL(svgBlob);
    const img = new Image();
    img.onload = () => {
      const canvas = document.createElement("canvas");
      canvas.width = w;
      canvas.height = h;
      const ctx = canvas.getContext("2d");
      if (ctx) {
        ctx.fillStyle = paletteMode === "light" ? "#fafafa" : "#050506";
        ctx.fillRect(0, 0, w, h);
        ctx.drawImage(img, 0, 0, w, h);
        const pngUrl = canvas.toDataURL("image/png");
        const a = document.createElement("a");
        a.href = pngUrl;
        a.download = `${result.title.toLowerCase().replace(/\s+/g, "-") || "exydus-art"}.png`;
        a.click();
      }
      URL.revokeObjectURL(url);
    };
    img.src = url;
  };

  const handleSave = () => {
    if (!result) return;
    onAddToCollection({
      id: `svg-${Date.now()}`,
      kind: "svg",
      title: result.title,
      subtitle: result.caption,
      prompt: prompt.trim(),
      svgContent: result.svg,
      textContent: result.photoPrompt,
      aspectRatio: result.aspectRatio,
      tags: result.tags,
      createdAt: Date.now(),
    });
    setSaved(true);
  };

  const copyPhotoPrompt = async () => {
    if (!result?.photoPrompt) return;
    await navigator.clipboard.writeText(result.photoPrompt);
    setCopiedPrompt(true);
    setTimeout(() => setCopiedPrompt(false), 1600);
  };

  const svgDataUri = result
    ? `data:image/svg+xml;charset=utf-8,${encodeURIComponent(result.svg)}`
    : null;

  return (
    <div className="relative z-10 mx-auto flex h-full w-full max-w-[1380px] flex-col gap-6 overflow-y-auto px-4 py-6 md:px-8 lg:flex-row lg:items-start">
      {/* Left Control Column */}
      <div className="w-full shrink-0 space-y-5 lg:w-[370px]">
        <div>
          <h2 className="text-2xl font-semibold tracking-tight text-zinc-950 dark:text-white">
            Studio Imagini
          </h2>
          <p className="mt-1.5 text-sm leading-relaxed text-zinc-600 dark:text-zinc-400">
            Creează postere vectoriale monocrome stratificate cu export instant SVG și PNG de înaltă rezoluție.
          </p>
        </div>

        <div className="space-y-4 rounded-2xl border border-zinc-200 bg-white/85 p-5 dark:border-zinc-800 dark:bg-zinc-950/85">
          <div>
            <label htmlFor="svg-prompt" className="mb-1.5 block text-xs font-medium text-zinc-600 dark:text-zinc-400">
              Descriere imagine
            </label>
            <textarea
              id="svg-prompt"
              value={prompt}
              onChange={(e) => setPrompt(e.target.value)}
              rows={3}
              placeholder="Ex: Planetă neagră cu inele argintii suspendată între două semilune…"
              className="w-full resize-none rounded-xl border border-zinc-200 bg-zinc-50 px-3.5 py-2.5 text-sm text-zinc-950 placeholder:text-zinc-400 focus:border-zinc-500 focus:outline-none dark:border-zinc-800 dark:bg-zinc-900 dark:text-zinc-100 dark:placeholder:text-zinc-500 dark:focus:border-zinc-500"
            />
          </div>

          <div>
            <div className="mb-2 text-xs font-medium text-zinc-600 dark:text-zinc-400">Stil compozițional</div>
            <div className="flex flex-wrap gap-1.5">
              {STYLE_PRESETS.map((preset) => (
                <button
                  key={preset}
                  type="button"
                  onClick={() => setStylePreset(preset)}
                  className={`rounded-lg px-2.5 py-1.5 text-xs font-medium transition-colors whitespace-nowrap shrink-0 ${
                    stylePreset === preset
                      ? "bg-zinc-900 text-white dark:bg-white dark:text-black"
                      : "border border-zinc-200 bg-zinc-50 text-zinc-700 hover:border-zinc-400 dark:border-zinc-800 dark:bg-zinc-900 dark:text-zinc-300 dark:hover:border-zinc-600"
                  }`}
                >
                  {preset}
                </button>
              ))}
            </div>
          </div>

          <div className="grid grid-cols-2 gap-3">
            <div>
              <div className="mb-1.5 text-xs font-medium text-zinc-600 dark:text-zinc-400">Contrast</div>
              <div className="flex rounded-lg bg-zinc-100 p-0.5 dark:bg-zinc-900">
                {(
                  [
                    { id: "dark", label: "Negru" },
                    { id: "silver", label: "Argint" },
                    { id: "light", label: "Alb" },
                  ] as const
                ).map((p) => (
                  <button
                    key={p.id}
                    type="button"
                    onClick={() => setPaletteMode(p.id)}
                    className={`flex-1 rounded-md py-1.5 text-xs font-medium transition-colors ${
                      paletteMode === p.id
                        ? "bg-white text-zinc-950 shadow-sm dark:bg-zinc-800 dark:text-white"
                        : "text-zinc-500 hover:text-zinc-900 dark:text-zinc-400 dark:hover:text-white"
                    }`}
                  >
                    {p.label}
                  </button>
                ))}
              </div>
            </div>

            <div>
              <div className="mb-1.5 text-xs font-medium text-zinc-600 dark:text-zinc-400">Format</div>
              <div className="flex rounded-lg bg-zinc-100 p-0.5 dark:bg-zinc-900">
                {(["1:1", "16:9", "3:4"] as const).map((r) => (
                  <button
                    key={r}
                    type="button"
                    onClick={() => setAspectRatio(r)}
                    className={`flex-1 rounded-md py-1.5 font-mono text-xs font-medium transition-colors tabular-nums ${
                      aspectRatio === r
                        ? "bg-white text-zinc-950 shadow-sm dark:bg-zinc-800 dark:text-white"
                        : "text-zinc-500 hover:text-zinc-900 dark:text-zinc-400 dark:hover:text-white"
                    }`}
                  >
                    {r}
                  </button>
                ))}
              </div>
            </div>
          </div>

          <button
            type="button"
            onClick={() => handleGenerate()}
            disabled={!prompt.trim() || loading || isSuspended || limitReached}
            className="flex w-full items-center justify-center gap-2 rounded-xl bg-zinc-900 px-4 py-2.5 text-sm font-medium text-white transition-opacity hover:opacity-90 disabled:cursor-not-allowed disabled:opacity-40 dark:bg-white dark:text-black"
          >
            {loading ? <ExydusLoader variant="orbit" size="sm" /> : <ImageIcon className="h-4 w-4" />}
            {loading ? "Se compune imaginea…" : "Generează imagine SVG"}
          </button>

          {profile && !isFounder && activePlanConfig && (
            <div className="flex items-center justify-between text-[11px] text-zinc-500">
              <span>Imagini azi ({activePlanConfig.name})</span>
              <span className="font-mono tabular-nums">
                {imagesUsedToday}/{dailyLimit}
              </span>
            </div>
          )}

          {isSuspended && (
            <div className="rounded-xl border border-zinc-300 bg-zinc-100 px-3.5 py-2.5 text-xs text-zinc-900 dark:border-zinc-700 dark:bg-zinc-900 dark:text-zinc-100">
              Contul tău este suspendat temporar.
            </div>
          )}

          {limitReached && (
            <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-zinc-300 bg-zinc-100 px-3.5 py-2.5 text-xs text-zinc-900 dark:border-zinc-700 dark:bg-zinc-900 dark:text-zinc-100">
              <span>Ai atins limita zilnică ({dailyLimit} imagini).</span>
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

          {error && (
            <div className="rounded-xl border border-zinc-300 bg-zinc-100 px-3.5 py-2.5 text-xs text-zinc-900 dark:border-zinc-700 dark:bg-zinc-900 dark:text-zinc-100">
              {error}
            </div>
          )}
        </div>

        <div className="space-y-2 px-1">
          <div className="text-xs font-medium text-zinc-500 dark:text-zinc-500">Idei rapide</div>
          <div className="space-y-1.5">
            {QUICK_IDEAS.map((idea) => (
              <button
                key={idea}
                type="button"
                onClick={() => handleGenerate(idea)}
                className="block w-full rounded-lg border border-transparent px-2.5 py-1.5 text-left text-xs text-zinc-600 transition-colors hover:border-zinc-200 hover:bg-white hover:text-zinc-950 dark:text-zinc-400 dark:hover:border-zinc-800 dark:hover:bg-zinc-950 dark:hover:text-white"
              >
                {idea}
              </button>
            ))}
          </div>
        </div>

        <p className="px-1 text-xs leading-relaxed text-zinc-500 dark:text-zinc-500">
          Modul fotorealist raster necesită o cheie API plătită; motorul vectorial SVG/PNG Exydus este activ instant fără costuri suplimentare.
        </p>
      </div>

      {/* Right Stage */}
      <div className="flex min-w-0 flex-1 flex-col space-y-4">
        <div className="flex min-h-[460px] flex-1 items-center justify-center overflow-hidden rounded-2xl border border-zinc-200 bg-zinc-100/70 p-6 dark:border-zinc-800 dark:bg-zinc-950/75">
          {loading ? (
            <div className="flex flex-col items-center gap-4 text-center text-zinc-900 dark:text-zinc-100">
              <ExydusLoader variant="ripple" size="lg" />
              <div>
                <div className="text-sm font-medium">Se desenează straturile vectoriale…</div>
                <div className="mt-1 text-xs text-zinc-500">Compoziție, halouri, geometrie orbitală</div>
              </div>
            </div>
          ) : result && svgDataUri ? (
            <div className="flex w-full flex-col items-center">
              <div
                className={`overflow-hidden rounded-xl border border-zinc-300/60 shadow-lg dark:border-zinc-800 ${
                  result.aspectRatio === "16:9"
                    ? "aspect-video w-full max-w-3xl"
                    : result.aspectRatio === "3:4"
                      ? "aspect-[3/4] w-full max-w-md"
                      : "aspect-square w-full max-w-lg"
                }`}
              >
                <img
                  src={svgDataUri}
                  alt={result.title}
                  className="h-full w-full object-contain"
                  referrerPolicy="no-referrer"
                />
              </div>
            </div>
          ) : (
            <div className="flex max-w-md flex-col items-center text-center">
              <div className="mb-5 w-full overflow-hidden rounded-xl border border-zinc-200 dark:border-zinc-800">
                <img
                  src="/src/assets/images/exydus_eclipse_hero_1797771149158.jpg"
                  alt="Exemplu eclipsă monocromă Exydus"
                  referrerPolicy="no-referrer"
                  className="aspect-video w-full object-cover"
                />
              </div>
              <div className="text-sm font-medium text-zinc-900 dark:text-zinc-100">
                Descrie o imagine în stânga pentru a genera un poster original
              </div>
              <p className="mt-1 text-xs text-zinc-500">
                Fiecare creație poate fi exportată ca SVG vectorial, PNG de înaltă rezoluție sau salvată în Colecție.
              </p>
            </div>
          )}
        </div>

        {result && (
          <div className="rounded-2xl border border-zinc-200 bg-white/85 p-5 dark:border-zinc-800 dark:bg-zinc-950/85">
            <div className="flex flex-wrap items-start justify-between gap-4">
              <div className="min-w-0 flex-1">
                <h3 className="text-base font-semibold text-zinc-950 dark:text-white">{result.title}</h3>
                <p className="mt-1 text-sm text-zinc-600 dark:text-zinc-400">{result.caption}</p>
                {result.tags.length > 0 && (
                  <div className="mt-2 flex flex-wrap items-center gap-2 text-xs text-zinc-500">
                    {result.tags.map((t, idx) => (
                      <span key={t} className="flex items-center gap-2">
                        {idx > 0 && <span aria-hidden="true">·</span>}
                        {t}
                      </span>
                    ))}
                  </div>
                )}
              </div>

              <div className="flex flex-wrap items-center gap-2 shrink-0">
                <button
                  type="button"
                  onClick={handleSave}
                  className="inline-flex items-center gap-1.5 rounded-lg bg-zinc-900 px-3.5 py-2 text-xs font-medium text-white transition-opacity hover:opacity-90 dark:bg-white dark:text-black whitespace-nowrap shrink-0"
                >
                  {saved ? <Check className="h-3.5 w-3.5" /> : <BookmarkPlus className="h-3.5 w-3.5" />}
                  {saved ? "Salvat" : "Adaugă în Colecție"}
                </button>
                <button
                  type="button"
                  onClick={downloadPng}
                  className="inline-flex items-center gap-1.5 rounded-lg border border-zinc-300 px-3 py-2 text-xs font-medium text-zinc-900 transition-colors hover:bg-zinc-100 dark:border-zinc-700 dark:text-zinc-100 dark:hover:bg-zinc-900 whitespace-nowrap shrink-0"
                >
                  <Download className="h-3.5 w-3.5" />
                  PNG
                </button>
                <button
                  type="button"
                  onClick={downloadSvg}
                  className="inline-flex items-center gap-1.5 rounded-lg border border-zinc-300 px-3 py-2 text-xs font-medium text-zinc-900 transition-colors hover:bg-zinc-100 dark:border-zinc-700 dark:text-zinc-100 dark:hover:bg-zinc-900 whitespace-nowrap shrink-0"
                >
                  <Download className="h-3.5 w-3.5" />
                  SVG
                </button>
              </div>
            </div>

            {result.photoPrompt && (
              <div className="mt-4 flex items-center justify-between gap-3 border-t border-zinc-200/80 pt-3 dark:border-zinc-800/80">
                <div className="min-w-0 flex-1 text-xs text-zinc-600 dark:text-zinc-400">
                  <span className="font-medium text-zinc-900 dark:text-zinc-200">Prompt extins: </span>
                  {result.photoPrompt}
                </div>
                <button
                  type="button"
                  onClick={copyPhotoPrompt}
                  className="inline-flex items-center gap-1 rounded-md px-2.5 py-1 text-xs font-medium text-zinc-600 hover:bg-zinc-100 hover:text-zinc-950 dark:text-zinc-400 dark:hover:bg-zinc-800 dark:hover:text-white whitespace-nowrap shrink-0"
                >
                  {copiedPrompt ? <Check className="h-3.5 w-3.5" /> : <Copy className="h-3.5 w-3.5" />}
                  {copiedPrompt ? "Copiat" : "Copiază"}
                </button>
              </div>
            )}
          </div>
        )}
      </div>
    </div>
  );
}

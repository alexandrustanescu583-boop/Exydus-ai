import { useState } from "react";
import { BookmarkPlus, Check, Copy, Layers } from "lucide-react";
import type { CollectionItem, PromptPackItem } from "../types";
import { ExydusLoader } from "./ExydusLoader";

interface PromptPacksViewProps {
  onAddToCollection: (item: CollectionItem) => void;
  onSendToStudio: (kind: "images" | "video" | "chat", prompt: string) => void;
}

const CATEGORIES = [
  { id: "mixt", label: "Pachet Mixt" },
  { id: "foto", label: "Prompturi Foto" },
  { id: "video", label: "Scenarii Video" },
  { id: "cod", label: "Idei Aplicații" },
];

const QUICK_TOPICS = [
  "Explorare lunară în alb și negru",
  "Arhitectură futuristă minimalistă",
  "Călătorie prin nebuloase tăcute",
  "Brand personal creativ & social media",
];

export function PromptPacksView({ onAddToCollection, onSendToStudio }: PromptPacksViewProps) {
  const [topic, setTopic] = useState("");
  const [category, setCategory] = useState("mixt");
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [packTitle, setPackTitle] = useState<string | null>(null);
  const [items, setItems] = useState<PromptPackItem[]>([]);
  const [savedIndices, setSavedIndices] = useState<number[]>([]);
  const [copiedIdx, setCopiedIdx] = useState<number | null>(null);

  const generatePack = async (overrideTopic?: string) => {
    const target = (overrideTopic ?? topic).trim();
    if (!target || loading) return;
    if (overrideTopic) setTopic(overrideTopic);

    setLoading(true);
    setError(null);
    setSavedIndices([]);
    try {
      const res = await fetch("/api/prompt-pack", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ topic: target, category }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || "Nu am putut genera pachetul.");
      setPackTitle(data.packTitle || target);
      setItems(Array.isArray(data.items) ? data.items : []);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Eroare la generare.");
    } finally {
      setLoading(false);
    }
  };

  const saveOne = (item: PromptPackItem, idx: number) => {
    onAddToCollection({
      id: `pack-${Date.now()}-${idx}`,
      kind: item.kind === "cod" ? "code" : "prompt",
      title: item.title,
      subtitle: `${packTitle || "Pachet Exydus"} · ${item.kind}`,
      textContent: item.content,
      codeContent: item.kind === "cod" ? undefined : undefined,
      tags: ["pachet", item.kind],
      createdAt: Date.now() + idx,
    });
    setSavedIndices((prev) => (prev.includes(idx) ? prev : [...prev, idx]));
  };

  const saveAll = () => {
    items.forEach((item, idx) => {
      if (!savedIndices.includes(idx)) saveOne(item, idx);
    });
  };

  const copyOne = async (text: string, idx: number) => {
    await navigator.clipboard.writeText(text);
    setCopiedIdx(idx);
    setTimeout(() => setCopiedIdx(null), 1500);
  };

  return (
    <div className="relative z-10 mx-auto h-full w-full max-w-[1160px] overflow-y-auto px-4 py-8 md:px-8">
      <div className="max-w-2xl">
        <h2 className="text-3xl font-semibold tracking-tight text-zinc-950 dark:text-white">
          Pachete de creații
        </h2>
        <p className="mt-2 text-sm leading-relaxed text-zinc-600 dark:text-zinc-400">
          Generează dintr-o singură temă un set de 4 idei gata de folosit — foto, video, text sau aplicații — și strânge-le rapid în colecția ta.
        </p>
      </div>

      <div className="mt-6 rounded-2xl border border-zinc-200 bg-white/85 p-5 dark:border-zinc-800 dark:bg-zinc-950/85">
        <div className="flex flex-col gap-3 sm:flex-row">
          <input
            type="text"
            value={topic}
            onChange={(e) => setTopic(e.target.value)}
            onKeyDown={(e) => e.key === "Enter" && generatePack()}
            placeholder="Scrie o temă (ex: oraș cosmic în stil alb și negru)…"
            className="flex-1 rounded-xl border border-zinc-200 bg-zinc-50 px-4 py-2.5 text-sm text-zinc-950 placeholder:text-zinc-400 focus:border-zinc-500 focus:outline-none dark:border-zinc-800 dark:bg-zinc-900 dark:text-zinc-100"
          />
          <button
            type="button"
            onClick={() => generatePack()}
            disabled={!topic.trim() || loading}
            className="inline-flex items-center justify-center gap-2 rounded-xl bg-zinc-900 px-5 py-2.5 text-sm font-medium text-white transition-opacity hover:opacity-90 disabled:opacity-40 dark:bg-white dark:text-black whitespace-nowrap shrink-0"
          >
            {loading ? <ExydusLoader variant="orbit" size="sm" /> : <Layers className="h-4 w-4" />}
            {loading ? "Se adună ideile…" : "Generează pachet"}
          </button>
        </div>

        <div className="mt-4 flex flex-wrap items-center justify-between gap-3">
          <div className="flex flex-wrap gap-1 rounded-lg bg-zinc-100 p-1 dark:bg-zinc-900">
            {CATEGORIES.map((c) => (
              <button
                key={c.id}
                type="button"
                onClick={() => setCategory(c.id)}
                className={`rounded-md px-3 py-1.5 text-xs font-medium transition-colors whitespace-nowrap shrink-0 ${
                  category === c.id
                    ? "bg-white text-zinc-950 shadow-sm dark:bg-zinc-800 dark:text-white"
                    : "text-zinc-600 hover:text-zinc-950 dark:text-zinc-400 dark:hover:text-white"
                }`}
              >
                {c.label}
              </button>
            ))}
          </div>

          <div className="flex flex-wrap items-center gap-2 text-xs text-zinc-500">
            {QUICK_TOPICS.slice(0, 2).map((qt) => (
              <button
                key={qt}
                type="button"
                onClick={() => generatePack(qt)}
                className="underline decoration-zinc-300 underline-offset-4 hover:text-zinc-950 dark:decoration-zinc-700 dark:hover:text-white"
              >
                {qt}
              </button>
            ))}
          </div>
        </div>

        {error && (
          <div className="mt-4 rounded-xl border border-zinc-300 bg-zinc-100 px-3.5 py-2.5 text-xs text-zinc-900 dark:border-zinc-700 dark:bg-zinc-900 dark:text-zinc-100">
            {error}
          </div>
        )}
      </div>

      {items.length > 0 && (
        <div className="mt-8 space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div>
              <h3 className="text-lg font-semibold text-zinc-950 dark:text-white">{packTitle}</h3>
              <p className="text-xs text-zinc-500">
                <span className="font-mono tabular-nums">{items.length}</span> elemente generate
              </p>
            </div>
            <button
              type="button"
              onClick={saveAll}
              className="inline-flex items-center gap-1.5 rounded-lg border border-zinc-300 bg-white px-3.5 py-2 text-xs font-medium text-zinc-900 transition-colors hover:bg-zinc-100 dark:border-zinc-700 dark:bg-zinc-900 dark:text-zinc-100 dark:hover:bg-zinc-800 whitespace-nowrap shrink-0"
            >
              <BookmarkPlus className="h-3.5 w-3.5" />
              Salvează tot în Colecție
            </button>
          </div>

          <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
            {items.map((item, idx) => {
              const isSaved = savedIndices.includes(idx);
              return (
                <div
                  key={`${item.title}-${idx}`}
                  className="flex flex-col justify-between rounded-2xl border border-zinc-200 bg-white/85 p-5 dark:border-zinc-800 dark:bg-zinc-950/85"
                >
                  <div>
                    <div className="text-xs text-zinc-500 capitalize">{item.kind}</div>
                    <h4 className="mt-1 text-base font-semibold text-zinc-950 dark:text-white">
                      {item.title}
                    </h4>
                    <p className="mt-2 text-sm leading-relaxed text-zinc-700 dark:text-zinc-300">
                      {item.content}
                    </p>
                  </div>

                  <div className="mt-5 flex flex-wrap items-center justify-between gap-2 border-t border-zinc-200/80 pt-3 text-xs dark:border-zinc-800/80">
                    <div className="flex items-center gap-3 text-zinc-600 dark:text-zinc-400">
                      <button
                        type="button"
                        onClick={() => copyOne(item.content, idx)}
                        className="inline-flex items-center gap-1 hover:text-zinc-950 dark:hover:text-white"
                      >
                        {copiedIdx === idx ? <Check className="h-3.5 w-3.5" /> : <Copy className="h-3.5 w-3.5" />}
                        {copiedIdx === idx ? "Copiat" : "Copiază"}
                      </button>
                      <button
                        type="button"
                        onClick={() => saveOne(item, idx)}
                        className="inline-flex items-center gap-1 hover:text-zinc-950 dark:hover:text-white"
                      >
                        {isSaved ? <Check className="h-3.5 w-3.5" /> : <BookmarkPlus className="h-3.5 w-3.5" />}
                        {isSaved ? "Salvat" : "Salvează"}
                      </button>
                    </div>

                    <button
                      type="button"
                      onClick={() =>
                        onSendToStudio(
                          item.kind === "foto" ? "images" : item.kind === "video" ? "video" : "chat",
                          item.content
                        )
                      }
                      className="font-medium text-zinc-900 underline decoration-zinc-300 underline-offset-4 hover:decoration-zinc-900 dark:text-zinc-100 dark:decoration-zinc-700 dark:hover:decoration-white"
                    >
                      {item.kind === "foto"
                        ? "Trimite la Imagini"
                        : item.kind === "video"
                          ? "Trimite la Video"
                          : "Deschide în Chat"}
                    </button>
                  </div>
                </div>
              );
            })}
          </div>
        </div>
      )}
    </div>
  );
}

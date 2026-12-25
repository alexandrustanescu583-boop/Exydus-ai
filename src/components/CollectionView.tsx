import { useEffect, useMemo, useState } from "react";
import {
  Search,
  Star,
  Trash2,
  X,
  Download,
  Copy,
  Check,
  Play,
  Film,
  Code2,
  MessageSquare,
  FileText,
  Image as ImageIcon,
} from "lucide-react";
import type { CollectionItem, CollectionKind, VideoConfig } from "../types";

interface CollectionViewProps {
  items: CollectionItem[];
  onToggleFavorite: (id: string) => void;
  onDelete: (id: string) => void;
  onOpenVideoPreset: (config: VideoConfig) => void;
  onPreviewCode: (code: string, title: string) => void;
  onSendToChat: (prompt: string) => void;
}

const FILTERS: Array<{ id: "all" | "fav" | CollectionKind; label: string }> = [
  { id: "all", label: "Toate" },
  { id: "fav", label: "Favorite" },
  { id: "image", label: "Fotografii" },
  { id: "svg", label: "Grafică SVG" },
  { id: "video", label: "Video" },
  { id: "code", label: "Cod" },
  { id: "prompt", label: "Prompturi" },
  { id: "chat", label: "Note" },
];

const KIND_LABELS: Record<CollectionKind, string> = {
  image: "Imagine",
  svg: "Vector SVG",
  video: "Video",
  code: "Cod",
  prompt: "Prompt",
  chat: "Notă",
};

function useBlobUrl(blob?: Blob): string | null {
  const [url, setUrl] = useState<string | null>(null);
  useEffect(() => {
    if (!blob) {
      setUrl(null);
      return;
    }
    const u = URL.createObjectURL(blob);
    setUrl(u);
    return () => URL.revokeObjectURL(u);
  }, [blob]);
  return url;
}

function LightboxMedia({ item }: { item: CollectionItem }) {
  const blobUrl = useBlobUrl(item.videoBlob);
  const svgUri = item.svgContent
    ? `data:image/svg+xml;charset=utf-8,${encodeURIComponent(item.svgContent)}`
    : null;

  if (blobUrl) {
    return (
      <video
        src={blobUrl}
        controls
        autoPlay
        loop
        playsInline
        className="max-h-[65vh] w-full rounded-xl bg-black object-contain"
      />
    );
  }
  if (svgUri) {
    return (
      <img
        src={svgUri}
        alt={item.title}
        referrerPolicy="no-referrer"
        className="max-h-[65vh] w-full rounded-xl object-contain"
      />
    );
  }
  if (item.imageUrl) {
    return (
      <img
        src={item.imageUrl}
        alt={item.title}
        referrerPolicy="no-referrer"
        className="max-h-[65vh] w-full rounded-xl object-contain"
      />
    );
  }
  return (
    <div className="max-h-[60vh] w-full overflow-y-auto rounded-xl border border-zinc-200 bg-zinc-50 p-5 text-sm leading-relaxed text-zinc-800 whitespace-pre-wrap dark:border-zinc-800 dark:bg-zinc-900 dark:text-zinc-200">
      {item.codeContent || item.textContent || item.subtitle || "Fără previzualizare text."}
    </div>
  );
}

export function CollectionView({
  items,
  onToggleFavorite,
  onDelete,
  onOpenVideoPreset,
  onPreviewCode,
  onSendToChat,
}: CollectionViewProps) {
  const [filter, setFilter] = useState<"all" | "fav" | CollectionKind>("all");
  const [query, setQuery] = useState("");
  const [activeItem, setActiveItem] = useState<CollectionItem | null>(null);
  const [copiedId, setCopiedId] = useState<string | null>(null);

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    return items.filter((it) => {
      if (filter === "fav" && !it.favorite) return false;
      if (filter !== "all" && filter !== "fav" && it.kind !== filter) return false;
      if (!q) return true;
      return (
        it.title.toLowerCase().includes(q) ||
        (it.subtitle || "").toLowerCase().includes(q) ||
        (it.textContent || "").toLowerCase().includes(q) ||
        (it.tags || []).some((t) => t.toLowerCase().includes(q))
      );
    });
  }, [items, filter, query]);

  const counts = useMemo(() => {
    return {
      total: items.length,
      visuals: items.filter((i) => i.kind === "image" || i.kind === "svg").length,
      videos: items.filter((i) => i.kind === "video").length,
      notes: items.filter((i) => i.kind === "prompt" || i.kind === "chat" || i.kind === "code").length,
    };
  }, [items]);

  const handleCopy = async (id: string, text: string) => {
    await navigator.clipboard.writeText(text);
    setCopiedId(id);
    setTimeout(() => setCopiedId(null), 1500);
  };

  const handleDownload = (item: CollectionItem) => {
    if (item.videoBlob) {
      const u = URL.createObjectURL(item.videoBlob);
      const a = document.createElement("a");
      a.href = u;
      a.download = `${item.title.toLowerCase().replace(/\s+/g, "-")}.webm`;
      a.click();
      URL.revokeObjectURL(u);
      return;
    }
    if (item.svgContent) {
      const blob = new Blob([item.svgContent], { type: "image/svg+xml;charset=utf-8" });
      const u = URL.createObjectURL(blob);
      const a = document.createElement("a");
      a.href = u;
      a.download = `${item.title.toLowerCase().replace(/\s+/g, "-")}.svg`;
      a.click();
      URL.revokeObjectURL(u);
      return;
    }
    if (item.imageUrl) {
      const a = document.createElement("a");
      a.href = item.imageUrl;
      a.download = `${item.title.toLowerCase().replace(/\s+/g, "-")}.jpg`;
      a.click();
      return;
    }
    const content = item.codeContent || item.textContent || "";
    if (content) {
      const ext = item.kind === "code" ? "html" : "txt";
      const blob = new Blob([content], { type: "text/plain;charset=utf-8" });
      const u = URL.createObjectURL(blob);
      const a = document.createElement("a");
      a.href = u;
      a.download = `${item.title.toLowerCase().replace(/\s+/g, "-")}.${ext}`;
      a.click();
      URL.revokeObjectURL(u);
    }
  };

  const renderIcon = (kind: CollectionKind) => {
    if (kind === "video") return <Film className="h-4 w-4" />;
    if (kind === "code") return <Code2 className="h-4 w-4" />;
    if (kind === "chat") return <MessageSquare className="h-4 w-4" />;
    if (kind === "prompt") return <FileText className="h-4 w-4" />;
    return <ImageIcon className="h-4 w-4" />;
  };

  return (
    <div className="relative z-10 mx-auto h-full w-full max-w-[1380px] overflow-y-auto px-4 py-8 md:px-8">
      {/* Header & Summary Counts (Clean typographic, zero pills) */}
      <div className="flex flex-col justify-between gap-4 md:flex-row md:items-end">
        <div>
          <h2 className="text-3xl font-semibold tracking-tight text-zinc-950 dark:text-white">
            Colecția Exydus
          </h2>
          <p className="mt-1.5 text-sm text-zinc-600 dark:text-zinc-400">
            <span className="font-mono tabular-nums text-zinc-950 dark:text-white">{counts.total}</span> creații adunate
            <span className="mx-2" aria-hidden="true">·</span>
            <span className="font-mono tabular-nums">{counts.visuals}</span> imagini
            <span className="mx-2" aria-hidden="true">·</span>
            <span className="font-mono tabular-nums">{counts.videos}</span> video
            <span className="mx-2" aria-hidden="true">·</span>
            <span className="font-mono tabular-nums">{counts.notes}</span> texte și cod
          </p>
        </div>

        <div className="relative w-full md:w-72">
          <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-zinc-400" />
          <input
            type="text"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="Caută în colecție…"
            className="w-full rounded-xl border border-zinc-200 bg-white/90 py-2 pl-9 pr-3 text-sm text-zinc-950 placeholder:text-zinc-400 focus:border-zinc-500 focus:outline-none dark:border-zinc-800 dark:bg-zinc-950/90 dark:text-zinc-100"
          />
        </div>
      </div>

      {/* Filter Segmented Bar */}
      <div className="mt-6 flex items-center gap-1 overflow-x-auto pb-1">
        <div className="flex items-center gap-1 rounded-lg bg-zinc-200/60 p-1 dark:bg-zinc-900/90">
          {FILTERS.map((f) => (
            <button
              key={f.id}
              type="button"
              onClick={() => setFilter(f.id)}
              className={`rounded-md px-3 py-1.5 text-xs font-medium transition-colors whitespace-nowrap shrink-0 ${
                filter === f.id
                  ? "bg-white text-zinc-950 shadow-sm dark:bg-zinc-100 dark:text-zinc-950"
                  : "text-zinc-600 hover:text-zinc-950 dark:text-zinc-400 dark:hover:text-white"
              }`}
            >
              {f.label}
            </button>
          ))}
        </div>
      </div>

      {/* Grid */}
      {filtered.length === 0 ? (
        <div className="mt-12 rounded-2xl border border-dashed border-zinc-300 px-6 py-16 text-center dark:border-zinc-800">
          <div className="text-sm font-medium text-zinc-900 dark:text-zinc-100">
            Nicio creație găsită pentru filtrul curent
          </div>
          <p className="mt-1 text-xs text-zinc-500">
            Generează imagini SVG, clipuri video WebM sau salvează răspunsuri din Chat pentru a le aduna aici.
          </p>
        </div>
      ) : (
        <div className="mt-6 grid grid-cols-1 gap-5 sm:grid-cols-2 lg:grid-cols-3">
          {filtered.map((item) => {
            const svgUri = item.svgContent
              ? `data:image/svg+xml;charset=utf-8,${encodeURIComponent(item.svgContent)}`
              : null;
            const previewSrc = svgUri || item.imageUrl;

            return (
              <article
                key={item.id}
                className="group flex flex-col overflow-hidden rounded-2xl border border-zinc-200 bg-white/90 transition-colors hover:border-zinc-400 dark:border-zinc-800/90 dark:bg-zinc-950/85 dark:hover:border-zinc-600"
              >
                <button
                  type="button"
                  onClick={() => setActiveItem(item)}
                  className="relative aspect-[4/3] w-full overflow-hidden border-b border-zinc-200/80 bg-zinc-100 text-left dark:border-zinc-800/80 dark:bg-zinc-900"
                >
                  {previewSrc ? (
                    <img
                      src={previewSrc}
                      alt={item.title}
                      referrerPolicy="no-referrer"
                      className="h-full w-full object-cover transition-transform duration-300 group-hover:scale-[1.03]"
                    />
                  ) : (
                    <div className="flex h-full w-full flex-col justify-between p-5 text-zinc-600 dark:text-zinc-400">
                      <div className="opacity-60">{renderIcon(item.kind)}</div>
                      <p className="line-clamp-4 font-mono text-xs leading-relaxed text-zinc-700 dark:text-zinc-300">
                        {item.codeContent || item.textContent || item.subtitle}
                      </p>
                    </div>
                  )}
                </button>

                <div className="flex flex-1 flex-col justify-between p-4">
                  <div>
                    <div className="flex items-center justify-between gap-2 text-xs text-zinc-500">
                      <span>
                        {KIND_LABELS[item.kind]}
                        {item.aspectRatio ? ` · ${item.aspectRatio}` : ""}
                      </span>
                      <button
                        type="button"
                        onClick={() => onToggleFavorite(item.id)}
                        aria-label={item.favorite ? "Elimină de la favorite" : "Adaugă la favorite"}
                        className="rounded p-1 transition-colors hover:text-zinc-950 dark:hover:text-white"
                      >
                        <Star className={`h-3.5 w-3.5 ${item.favorite ? "fill-current text-zinc-950 dark:text-white" : ""}`} />
                      </button>
                    </div>
                    <h3 className="mt-1 truncate text-base font-semibold text-zinc-950 dark:text-white">
                      {item.title}
                    </h3>
                    {item.subtitle && (
                      <p className="mt-1 line-clamp-2 text-xs leading-relaxed text-zinc-600 dark:text-zinc-400">
                        {item.subtitle}
                      </p>
                    )}
                  </div>

                  <div className="mt-4 flex items-center justify-between gap-2 border-t border-zinc-200/70 pt-3 text-xs dark:border-zinc-800/70">
                    <div className="flex items-center gap-3">
                      {item.videoConfig && (
                        <button
                          type="button"
                          onClick={() => onOpenVideoPreset(item.videoConfig!)}
                          className="inline-flex items-center gap-1 font-medium text-zinc-900 hover:underline dark:text-zinc-100"
                        >
                          <Play className="h-3 w-3" />
                          Studio Video
                        </button>
                      )}
                      {item.codeContent && (
                        <button
                          type="button"
                          onClick={() => onPreviewCode(item.codeContent!, item.title)}
                          className="inline-flex items-center gap-1 font-medium text-zinc-900 hover:underline dark:text-zinc-100"
                        >
                          <Play className="h-3 w-3" />
                          Rulează
                        </button>
                      )}
                      {!item.videoConfig && !item.codeContent && (
                        <button
                          type="button"
                          onClick={() => setActiveItem(item)}
                          className="font-medium text-zinc-900 hover:underline dark:text-zinc-100"
                        >
                          Deschide
                        </button>
                      )}
                    </div>

                    <div className="flex items-center gap-1 text-zinc-500">
                      <button
                        type="button"
                        onClick={() => handleDownload(item)}
                        aria-label="Descarcă"
                        className="rounded p-1.5 hover:bg-zinc-100 hover:text-zinc-950 dark:hover:bg-zinc-800 dark:hover:text-white"
                      >
                        <Download className="h-3.5 w-3.5" />
                      </button>
                      <button
                        type="button"
                        onClick={() => onDelete(item.id)}
                        aria-label="Șterge"
                        className="rounded p-1.5 hover:bg-zinc-100 hover:text-zinc-950 dark:hover:bg-zinc-800 dark:hover:text-white"
                      >
                        <Trash2 className="h-3.5 w-3.5" />
                      </button>
                    </div>
                  </div>
                </div>
              </article>
            );
          })}
        </div>
      )}

      {/* Lightbox Detail Modal */}
      {activeItem && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4">
          <div
            className="fixed inset-0 bg-black/70 backdrop-blur-sm"
            onClick={() => setActiveItem(null)}
          />
          <div className="relative z-10 flex max-h-[90vh] w-full max-w-3xl flex-col overflow-hidden rounded-2xl border border-zinc-200 bg-white dark:border-zinc-800 dark:bg-zinc-950">
            <div className="flex items-center justify-between gap-4 border-b border-zinc-200 px-5 py-3.5 dark:border-zinc-800">
              <div className="min-w-0">
                <div className="truncate text-base font-semibold text-zinc-950 dark:text-white">
                  {activeItem.title}
                </div>
                <div className="text-xs text-zinc-500">
                  {KIND_LABELS[activeItem.kind]}
                  {activeItem.subtitle ? ` · ${activeItem.subtitle}` : ""}
                </div>
              </div>
              <button
                type="button"
                onClick={() => setActiveItem(null)}
                className="rounded-lg p-1.5 text-zinc-500 hover:bg-zinc-100 hover:text-zinc-950 dark:hover:bg-zinc-800 dark:hover:text-white"
                aria-label="Închide"
              >
                <X className="h-5 w-5" />
              </button>
            </div>

            <div className="overflow-y-auto p-5">
              <LightboxMedia item={activeItem} />

              {(activeItem.prompt || activeItem.textContent) && activeItem.kind !== "prompt" && activeItem.kind !== "chat" && (
                <p className="mt-4 text-xs leading-relaxed text-zinc-600 dark:text-zinc-400">
                  <span className="font-medium text-zinc-900 dark:text-zinc-200">Detalii: </span>
                  {activeItem.prompt || activeItem.textContent}
                </p>
              )}
            </div>

            <div className="flex flex-wrap items-center justify-between gap-2 border-t border-zinc-200 px-5 py-3.5 dark:border-zinc-800">
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={() => handleDownload(activeItem)}
                  className="inline-flex items-center gap-1.5 rounded-lg bg-zinc-900 px-3.5 py-2 text-xs font-medium text-white dark:bg-white dark:text-black"
                >
                  <Download className="h-3.5 w-3.5" />
                  Descarcă
                </button>
                {(activeItem.prompt || activeItem.textContent || activeItem.codeContent) && (
                  <button
                    type="button"
                    onClick={() =>
                      handleCopy(
                        activeItem.id,
                        activeItem.codeContent || activeItem.textContent || activeItem.prompt || ""
                      )
                    }
                    className="inline-flex items-center gap-1.5 rounded-lg border border-zinc-300 px-3 py-2 text-xs font-medium text-zinc-900 dark:border-zinc-700 dark:text-zinc-100"
                  >
                    {copiedId === activeItem.id ? <Check className="h-3.5 w-3.5" /> : <Copy className="h-3.5 w-3.5" />}
                    {copiedId === activeItem.id ? "Copiat" : "Copiază"}
                  </button>
                )}
              </div>

              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={() => {
                    const p = activeItem.prompt || activeItem.textContent || activeItem.title;
                    setActiveItem(null);
                    onSendToChat(p);
                  }}
                  className="rounded-lg border border-zinc-300 px-3 py-2 text-xs font-medium text-zinc-900 dark:border-zinc-700 dark:text-zinc-100"
                >
                  Continuă în Chat
                </button>
              </div>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}

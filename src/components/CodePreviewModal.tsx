import { X, Download } from "lucide-react";

interface CodePreviewModalProps {
  code: string;
  title: string;
  onClose: () => void;
}

export function CodePreviewModal({ code, title, onClose }: CodePreviewModalProps) {
  const isSvg = code.trimStart().startsWith("<svg");
  const srcDoc = isSvg
    ? `<!doctype html><html><body style="margin:0;height:100vh;display:grid;place-items:center;background:#050506;">${code}</body></html>`
    : code;

  const handleDownload = () => {
    const ext = isSvg ? "svg" : "html";
    const blob = new Blob([code], { type: isSvg ? "image/svg+xml" : "text/html" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = `${title.toLowerCase().replace(/\s+/g, "-") || "exydus-preview"}.${ext}`;
    a.click();
    URL.revokeObjectURL(url);
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4">
      <div className="fixed inset-0 bg-black/75 backdrop-blur-sm" onClick={onClose} />
      <div className="relative z-10 flex h-[82vh] w-full max-w-5xl flex-col overflow-hidden rounded-2xl border border-zinc-200 bg-white dark:border-zinc-800 dark:bg-zinc-950">
        <div className="flex items-center justify-between gap-4 border-b border-zinc-200 px-5 py-3 dark:border-zinc-800">
          <div className="truncate text-sm font-semibold text-zinc-950 dark:text-white">
            {title}
          </div>
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={handleDownload}
              className="inline-flex items-center gap-1.5 rounded-lg border border-zinc-300 px-3 py-1.5 text-xs font-medium text-zinc-900 dark:border-zinc-700 dark:text-zinc-100"
            >
              <Download className="h-3.5 w-3.5" />
              Descarcă
            </button>
            <button
              type="button"
              onClick={onClose}
              className="rounded-lg p-1.5 text-zinc-500 hover:bg-zinc-100 hover:text-zinc-950 dark:hover:bg-zinc-800 dark:hover:text-white"
              aria-label="Închide"
            >
              <X className="h-5 w-5" />
            </button>
          </div>
        </div>
        <iframe
          title={title}
          sandbox="allow-scripts"
          srcDoc={srcDoc}
          className="h-full w-full flex-1 bg-black"
        />
      </div>
    </div>
  );
}

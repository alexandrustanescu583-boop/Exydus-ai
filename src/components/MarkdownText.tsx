import { useState, type ReactNode } from "react";
import { Check, Copy, Play, BookmarkPlus } from "lucide-react";

interface MarkdownTextProps {
  text: string;
  onPreviewCode?: (code: string, lang: string) => void;
  onSaveCode?: (code: string, lang: string) => void;
}

function CodeBlock({
  code,
  lang,
  onPreviewCode,
  onSaveCode,
}: {
  code: string;
  lang: string;
  onPreviewCode?: (code: string, lang: string) => void;
  onSaveCode?: (code: string, lang: string) => void;
}) {
  const [copied, setCopied] = useState(false);
  const canPreview =
    lang === "html" ||
    lang === "svg" ||
    code.trimStart().startsWith("<!doctype html") ||
    code.trimStart().startsWith("<svg");

  const handleCopy = async () => {
    try {
      await navigator.clipboard.writeText(code);
      setCopied(true);
      setTimeout(() => setCopied(false), 1600);
    } catch {
      // ignore
    }
  };

  return (
    <div className="my-3 overflow-hidden rounded-xl border border-zinc-200 bg-zinc-50 dark:border-zinc-800 dark:bg-zinc-950">
      <div className="flex items-center justify-between gap-2 border-b border-zinc-200 px-3.5 py-2 text-xs text-zinc-500 dark:border-zinc-800 dark:text-zinc-400">
        <span className="font-mono uppercase tracking-wide">{lang || "cod"}</span>
        <div className="flex items-center gap-1.5">
          {canPreview && onPreviewCode && (
            <button
              type="button"
              onClick={() => onPreviewCode(code, lang)}
              className="inline-flex items-center gap-1 rounded-md px-2 py-1 text-xs font-medium text-zinc-900 transition-colors hover:bg-zinc-200/70 dark:text-zinc-100 dark:hover:bg-zinc-800 whitespace-nowrap shrink-0"
            >
              <Play className="h-3 w-3" />
              Rulează
            </button>
          )}
          {onSaveCode && (
            <button
              type="button"
              onClick={() => onSaveCode(code, lang)}
              className="inline-flex items-center gap-1 rounded-md px-2 py-1 text-xs font-medium text-zinc-600 transition-colors hover:bg-zinc-200/70 hover:text-zinc-900 dark:text-zinc-400 dark:hover:bg-zinc-800 dark:hover:text-zinc-100 whitespace-nowrap shrink-0"
            >
              <BookmarkPlus className="h-3 w-3" />
              Salvează
            </button>
          )}
          <button
            type="button"
            onClick={handleCopy}
            className="inline-flex items-center gap-1 rounded-md px-2 py-1 text-xs font-medium text-zinc-600 transition-colors hover:bg-zinc-200/70 hover:text-zinc-900 dark:text-zinc-400 dark:hover:bg-zinc-800 dark:hover:text-zinc-100 whitespace-nowrap shrink-0"
          >
            {copied ? <Check className="h-3 w-3" /> : <Copy className="h-3 w-3" />}
            {copied ? "Copiat" : "Copiază"}
          </button>
        </div>
      </div>
      <pre className="overflow-x-auto p-3.5 text-[13px] leading-relaxed font-mono text-zinc-800 dark:text-zinc-200">
        <code>{code}</code>
      </pre>
    </div>
  );
}

function renderInline(line: string, keyPrefix: string): ReactNode[] {
  const parts: ReactNode[] = [];
  const tokenRegex = /(\*\*[^*]+\*\*|`[^`]+`|\*[^*]+\*|\[[^\]]+\]\(https?:\/\/[^)]+\))/g;
  let lastIndex = 0;
  let match: RegExpExecArray | null;
  let i = 0;

  while ((match = tokenRegex.exec(line)) !== null) {
    if (match.index > lastIndex) {
      parts.push(line.slice(lastIndex, match.index));
    }
    const token = match[0];
    if (token.startsWith("**") && token.endsWith("**")) {
      parts.push(
        <strong key={`${keyPrefix}-b-${i}`} className="font-semibold text-zinc-950 dark:text-white">
          {token.slice(2, -2)}
        </strong>
      );
    } else if (token.startsWith("`") && token.endsWith("`")) {
      parts.push(
        <code
          key={`${keyPrefix}-c-${i}`}
          className="rounded bg-zinc-200/70 px-1.5 py-0.5 font-mono text-[0.86em] text-zinc-900 dark:bg-zinc-800 dark:text-zinc-100"
        >
          {token.slice(1, -1)}
        </code>
      );
    } else if (token.startsWith("*") && token.endsWith("*")) {
      parts.push(
        <em key={`${keyPrefix}-i-${i}`} className="italic">
          {token.slice(1, -1)}
        </em>
      );
    } else if (token.startsWith("[")) {
      const linkMatch = token.match(/^\[([^\]]+)\]\((https?:\/\/[^)]+)\)$/);
      if (linkMatch) {
        parts.push(
          <a
            key={`${keyPrefix}-a-${i}`}
            href={linkMatch[2]}
            target="_blank"
            rel="noopener noreferrer"
            className="underline decoration-zinc-400 underline-offset-4 transition-colors hover:text-black hover:decoration-black dark:decoration-zinc-500 dark:hover:text-white dark:hover:decoration-white"
          >
            {linkMatch[1]}
          </a>
        );
      } else {
        parts.push(token);
      }
    }
    lastIndex = tokenRegex.lastIndex;
    i++;
  }

  if (lastIndex < line.length) {
    parts.push(line.slice(lastIndex));
  }
  return parts;
}

export function MarkdownText({ text, onPreviewCode, onSaveCode }: MarkdownTextProps) {
  const blocks: ReactNode[] = [];
  const fenceRegex = /```([a-zA-Z0-9_-]*)\n([\s\S]*?)```/g;
  let lastIndex = 0;
  let match: RegExpExecArray | null;
  let blockIdx = 0;

  const renderProse = (prose: string, prefix: string) => {
    const lines = prose.split("\n");
    let listItems: { ordered: boolean; text: string }[] = [];

    const flushList = (key: string) => {
      if (listItems.length === 0) return;
      const ordered = listItems[0].ordered;
      const Tag = ordered ? "ol" : "ul";
      blocks.push(
        <Tag
          key={key}
          className={`my-2.5 space-y-1.5 pl-5 ${ordered ? "list-decimal" : "list-disc"} text-zinc-800 dark:text-zinc-200`}
        >
          {listItems.map((item, idx) => (
            <li key={`${key}-li-${idx}`} className="leading-relaxed">
              {renderInline(item.text, `${key}-li-${idx}`)}
            </li>
          ))}
        </Tag>
      );
      listItems = [];
    };

    lines.forEach((rawLine, idx) => {
      const line = rawLine.trimEnd();
      const k = `${prefix}-l-${idx}`;

      if (!line.trim()) {
        flushList(`${k}-flush`);
        return;
      }

      const ulMatch = line.match(/^\s*[-*•]\s+(.*)$/);
      if (ulMatch) {
        if (listItems.length > 0 && listItems[0].ordered) flushList(`${k}-fl`);
        listItems.push({ ordered: false, text: ulMatch[1] });
        return;
      }

      const olMatch = line.match(/^\s*\d+[.)]\s+(.*)$/);
      if (olMatch) {
        if (listItems.length > 0 && !listItems[0].ordered) flushList(`${k}-fl`);
        listItems.push({ ordered: true, text: olMatch[1] });
        return;
      }

      flushList(`${k}-fl`);

      const headingMatch = line.match(/^(#{1,3})\s+(.*)$/);
      if (headingMatch) {
        const level = headingMatch[1].length;
        const content = renderInline(headingMatch[2], k);
        const cls =
          level === 1
            ? "mt-4 mb-2 text-lg font-semibold tracking-tight text-zinc-950 dark:text-white"
            : level === 2
              ? "mt-3.5 mb-1.5 text-base font-semibold tracking-tight text-zinc-950 dark:text-white"
              : "mt-3 mb-1 text-[15px] font-semibold text-zinc-900 dark:text-zinc-100";
        blocks.push(
          <h4 key={k} className={cls}>
            {content}
          </h4>
        );
        return;
      }

      if (line.startsWith("> ")) {
        blocks.push(
          <blockquote
            key={k}
            className="my-2.5 rounded-lg border border-zinc-200 bg-zinc-50 px-3.5 py-2 text-sm text-zinc-700 dark:border-zinc-800 dark:bg-zinc-900/60 dark:text-zinc-300"
          >
            {renderInline(line.slice(2), k)}
          </blockquote>
        );
        return;
      }

      blocks.push(
        <p key={k} className="my-2 leading-relaxed text-zinc-800 dark:text-zinc-200">
          {renderInline(line, k)}
        </p>
      );
    });

    flushList(`${prefix}-end`);
  };

  while ((match = fenceRegex.exec(text)) !== null) {
    if (match.index > lastIndex) {
      renderProse(text.slice(lastIndex, match.index), `p-${blockIdx}`);
      blockIdx++;
    }
    blocks.push(
      <CodeBlock
        key={`code-${blockIdx}`}
        lang={match[1].toLowerCase()}
        code={match[2].replace(/\n$/, "")}
        onPreviewCode={onPreviewCode}
        onSaveCode={onSaveCode}
      />
    );
    lastIndex = fenceRegex.lastIndex;
    blockIdx++;
  }

  if (lastIndex < text.length) {
    renderProse(text.slice(lastIndex), `p-${blockIdx}`);
  }

  return <div className="text-[15px] leading-relaxed">{blocks}</div>;
}

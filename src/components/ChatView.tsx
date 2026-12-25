import { useEffect, useMemo, useRef, useState, type ChangeEvent, type KeyboardEvent } from "react";
import {
  ArrowUp,
  BookmarkPlus,
  Copy,
  Check,
  Download,
  FileText,
  Globe,
  ImagePlus,
  MessageSquare,
  Paperclip,
  Pencil,
  Plus,
  Search,
  Square,
  Trash2,
  X,
  ExternalLink,
  Code2,
  Compass,
  Lightbulb,
  Eye,
  Volume2,
  VolumeX,
} from "lucide-react";
import type {
  ChatMessage,
  ChatMode,
  ChatSession,
  CollectionItem,
  LanguageCode,
  PlanConfig,
  SourceLink,
  ThinkingLevel,
} from "../types";
import { getUtcDayKey, type CloudUserProfile } from "../lib/cloudSync";
import { ExydusMark } from "./ExydusMark";
import { ExydusLoader } from "./ExydusLoader";
import { MarkdownText } from "./MarkdownText";

interface ChatViewProps {
  sessions: ChatSession[];
  activeSession: ChatSession | null;
  onSelectSession: (id: string) => void;
  onNewSession: (mode?: ChatMode) => void;
  onRenameSession: (id: string, newTitle: string) => void;
  onDeleteSession: (id: string) => void;
  onSaveSession: (session: ChatSession, persist?: boolean) => void;
  onAddToCollection: (item: CollectionItem) => void;
  onPreviewCode: (code: string, title?: string) => void;
  onNavigateStudio: (target: "images" | "video", prompt?: string) => void;
  onNavigatePlans: () => void;
  pendingPrompt?: string | null;
  onClearPendingPrompt?: () => void;
  announcement?: string;
  profile?: CloudUserProfile | null;
  activePlanConfig: PlanConfig;
  onAiUsage?: (tokens: number) => void;
  christmasMode?: boolean;
}

const MODES: Array<{ id: ChatMode; label: string; hint: string; icon: typeof Compass }> = [
  { id: "spatial", label: "Spațial", hint: "Dialog direct & cosmic", icon: Compass },
  { id: "search", label: "Web Live", hint: "Căutare cu surse", icon: Globe },
  { id: "code", label: "Cod", hint: "HTML, SVG & aplicații", icon: Code2 },
  { id: "ideas", label: "Idei", hint: "Scenarii & prompturi", icon: Lightbulb },
  { id: "vision", label: "Imagini", hint: "Analiză vizuală & docs", icon: Eye },
];

const LANGUAGES: Array<{ id: LanguageCode; label: string; speech: string }> = [
  { id: "auto", label: "Auto", speech: "ro-RO" },
  { id: "ro", label: "Română", speech: "ro-RO" },
  { id: "en", label: "English", speech: "en-US" },
  { id: "fr", label: "Français", speech: "fr-FR" },
  { id: "de", label: "Deutsch", speech: "de-DE" },
  { id: "es", label: "Español", speech: "es-ES" },
  { id: "it", label: "Italiano", speech: "it-IT" },
];

const QUICK_STARTERS: Array<{ title: string; subtitle: string; mode: ChatMode; prompt: string }> = [
  {
    title: "Roast cosmic cu umor 😂",
    subtitle: "Replici tari, zero supărare",
    mode: "spatial",
    prompt: "Fă-mi o glumă tare și un mini-roast cosmic super amuzant cu emoji-uri despre oamenii care au 47 de taburi deschise în browser 😂",
  },
  {
    title: "Știri spațiale pe scurt 🌍",
    subtitle: "Fapte fresh cu vibe bun",
    mode: "search",
    prompt: "Zi-mi rapid și cu umor care sunt cele mai tari descoperiri sau misiuni spațiale recente!",
  },
  {
    title: "Mini-joc HTML în alb-negru 🕹️",
    subtitle: "Rulabil live într-un click",
    mode: "code",
    prompt: "Creează un mini-joc super fun HTML complet (stil alb și negru) cu o navă spațială care evită asteroizi, cu scor și buton de restart!",
  },
  {
    title: "Scenariu nebun de 10 secunde 🎬",
    subtitle: "Idee virală + replici funny",
    mode: "ideas",
    prompt: "Scrie un scenariu amuzant de 10 secunde în alb-negru despre un extraterestru care gustă pentru prima oară cafea pe Pământ ☕👽",
  },
];

function formatBytes(bytes: number): string {
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
}

export function ChatView({
  sessions,
  activeSession,
  onSelectSession,
  onNewSession,
  onRenameSession,
  onDeleteSession,
  onSaveSession,
  onAddToCollection,
  onPreviewCode,
  onNavigateStudio,
  onNavigatePlans,
  pendingPrompt,
  onClearPendingPrompt,
  announcement,
  profile,
  activePlanConfig,
  onAiUsage,
  christmasMode = false,
}: ChatViewProps) {
  const [input, setInput] = useState("");
  const [mode, setMode] = useState<ChatMode>(activeSession?.mode || "spatial");
  const [language, setLanguage] = useState<LanguageCode>(
    activeSession?.language || profile?.preferredLanguage || "auto"
  );
  const [useSearch, setUseSearch] = useState(false);
  const [thinking, setThinking] = useState<ThinkingLevel>("minimal");
  const [isStreaming, setIsStreaming] = useState(false);
  const [copiedId, setCopiedId] = useState<string | null>(null);
  const [savedMsgId, setSavedMsgId] = useState<string | null>(null);
  const [speakingId, setSpeakingId] = useState<string | null>(null);
  const [attachedImage, setAttachedImage] = useState<{ dataUrl: string; mimeType: string; name: string } | null>(null);
  const [attachedDoc, setAttachedDoc] = useState<{
    dataUrl: string;
    mimeType: string;
    name: string;
    sizeBytes: number;
  } | null>(null);
  const [attachError, setAttachError] = useState<string | null>(null);
  const [showHistoryDrawer, setShowHistoryDrawer] = useState(false);
  const [searchQuery, setSearchQuery] = useState("");
  const [editingId, setEditingId] = useState<string | null>(null);
  const [editingTitle, setEditingTitle] = useState("");
  const [showExportMenu, setShowExportMenu] = useState(false);

  const abortRef = useRef<AbortController | null>(null);
  const bottomRef = useRef<HTMLDivElement | null>(null);
  const imageInputRef = useRef<HTMLInputElement | null>(null);
  const docInputRef = useRef<HTMLInputElement | null>(null);
  const textareaRef = useRef<HTMLTextAreaElement | null>(null);

  useEffect(() => {
    if (activeSession) {
      setMode(activeSession.mode);
      if (activeSession.language) setLanguage(activeSession.language);
    }
  }, [activeSession?.id]);

  useEffect(() => {
    if (pendingPrompt) {
      setInput(pendingPrompt);
      onClearPendingPrompt?.();
      textareaRef.current?.focus();
    }
  }, [pendingPrompt, onClearPendingPrompt]);

  useEffect(() => {
    bottomRef.current?.scrollIntoView({ behavior: isStreaming ? "auto" : "smooth", block: "end" });
  }, [activeSession?.messages.length, isStreaming]);

  useEffect(() => {
    return () => {
      abortRef.current?.abort();
      window.speechSynthesis?.cancel();
    };
  }, []);

  const filteredSessions = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    if (!q) return sessions;
    return sessions.filter(
      (s) =>
        s.title.toLowerCase().includes(q) ||
        s.messages.some((m) => m.text.toLowerCase().includes(q))
    );
  }, [sessions, searchQuery]);

  const isSameUtcDay = profile?.usageDay === getUtcDayKey();
  const usedToday = isSameUtcDay ? profile?.aiRequestsToday || 0 : 0;
  const isFounder = profile?.role === "fondator";
  const isSuspended = Boolean(profile?.suspended && !isFounder);
  const limitReached = Boolean(profile && !isFounder && usedToday >= activePlanConfig.dailyMessages);
  const saveHistoryEnabled = profile ? profile.privacySaveHistory !== false : true;

  const maxBytes = activePlanConfig.maxUploadMb * 1024 * 1024;

  const handleImagePick = (e: ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = "";
    if (!file) return;
    setAttachError(null);
    if (!file.type.startsWith("image/")) {
      setAttachError("Selectează o imagine validă (PNG, JPG, WEBP, GIF).");
      return;
    }
    if (file.size > maxBytes) {
      setAttachError(`Fișierul depășește limita planului (${activePlanConfig.maxUploadMb} MB).`);
      return;
    }
    const reader = new FileReader();
    reader.onload = () => {
      if (typeof reader.result === "string") {
        setAttachedImage({
          dataUrl: reader.result,
          mimeType: file.type,
          name: file.name,
        });
        setMode("vision");
      }
    };
    reader.readAsDataURL(file);
  };

  const handleDocPick = (e: ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = "";
    if (!file) return;
    setAttachError(null);
    const lower = file.name.toLowerCase();
    const allowed =
      file.type === "application/pdf" ||
      file.type.startsWith("text/") ||
      file.type === "application/json" ||
      lower.endsWith(".pdf") ||
      lower.endsWith(".txt") ||
      lower.endsWith(".md") ||
      lower.endsWith(".csv") ||
      lower.endsWith(".json");
    if (!allowed) {
      setAttachError("Formate suportate pentru documente: PDF, TXT, MD, CSV, JSON.");
      return;
    }
    if (file.size > maxBytes) {
      setAttachError(`Documentul depășește limita planului (${activePlanConfig.maxUploadMb} MB).`);
      return;
    }
    const reader = new FileReader();
    reader.onload = () => {
      if (typeof reader.result === "string") {
        setAttachedDoc({
          dataUrl: reader.result,
          mimeType: file.type || (lower.endsWith(".pdf") ? "application/pdf" : "text/plain"),
          name: file.name,
          sizeBytes: file.size,
        });
        setMode("vision");
      }
    };
    reader.readAsDataURL(file);
  };

  const startRename = (s: ChatSession) => {
    setEditingId(s.id);
    setEditingTitle(s.title);
  };

  const commitRename = () => {
    if (editingId && editingTitle.trim()) {
      onRenameSession(editingId, editingTitle.trim().slice(0, 64));
    }
    setEditingId(null);
    setEditingTitle("");
  };

  const handleExportChat = (format: "md" | "json" | "txt") => {
    if (!activeSession || activeSession.messages.length === 0) return;
    setShowExportMenu(false);
    const safeSlug = activeSession.title
      .toLowerCase()
      .replace(/[^a-z0-9]+/gi, "-")
      .replace(/(^-|-$)/g, "")
      .slice(0, 40) || "exydus-chat";

    let content = "";
    let mime = "text/plain;charset=utf-8";
    if (format === "json") {
      content = JSON.stringify(
        {
          exportedFrom: "Exydus",
          exportedAt: new Date().toISOString(),
          title: activeSession.title,
          mode: activeSession.mode,
          language: activeSession.language || language,
          messages: activeSession.messages.map((m) => ({
            role: m.role,
            text: m.text,
            timestamp: new Date(m.timestamp).toISOString(),
            sources: m.sources,
            documentAttachment: m.documentAttachment,
          })),
        },
        null,
        2
      );
      mime = "application/json;charset=utf-8";
    } else if (format === "md") {
      content =
        `# ${activeSession.title}\n\n` +
        activeSession.messages
          .map(
            (m) =>
              `### ${m.role === "user" ? "Tu" : "Exydus"}\n\n${m.text}${
                m.sources?.length
                  ? `\n\nSurse: ${m.sources.map((s) => `[${s.title || s.url}](${s.url})`).join(", ")}`
                  : ""
              }`
          )
          .join("\n\n---\n\n");
      mime = "text/markdown;charset=utf-8";
    } else {
      content =
        `${activeSession.title}\n${"=".repeat(Math.min(48, activeSession.title.length))}\n\n` +
        activeSession.messages
          .map((m) => `${m.role === "user" ? "TU" : "EXYDUS"}:\n${m.text}`)
          .join("\n\n----------------\n\n");
    }

    const blob = new Blob([content], { type: mime });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = `${safeSlug}.${format}`;
    a.click();
    URL.revokeObjectURL(url);
  };

  const stopStreaming = () => {
    abortRef.current?.abort();
    setIsStreaming(false);
  };

  const sendMessage = async (overrideText?: string, overrideMode?: ChatMode) => {
    const text = (overrideText ?? input).trim();
    if ((!text && !attachedImage && !attachedDoc) || isStreaming || isSuspended || limitReached) return;

    const targetMode = overrideMode ?? mode;
    if (overrideMode) setMode(overrideMode);

    const now = Date.now();
    const userMsg: ChatMessage = {
      id: `m-${now}-u`,
      role: "user",
      text: text || (attachedDoc ? `Analizează documentul: ${attachedDoc.name}` : "Analizează această imagine."),
      timestamp: now,
      mode: targetMode,
      language,
      imagePreviewUrl: attachedImage?.dataUrl,
      documentAttachment: attachedDoc
        ? {
            name: attachedDoc.name,
            mimeType: attachedDoc.mimeType,
            sizeBytes: attachedDoc.sizeBytes,
          }
        : undefined,
    };

    const assistantId = `m-${now}-a`;
    const assistantMsg: ChatMessage = {
      id: assistantId,
      role: "assistant",
      text: "",
      timestamp: now + 1,
      mode: targetMode,
      language,
    };

    const defaultTitle = (text || attachedDoc?.name || "Analiză imagine").slice(0, 42);
    const baseSession: ChatSession = activeSession ?? {
      id: `chat-${now}`,
      title: defaultTitle,
      mode: targetMode,
      language,
      createdAt: now,
      updatedAt: now,
      messages: [],
    };

    const priorHistory = baseSession.messages
      .filter((m) => !m.error && m.text.trim().length > 0)
      .slice(-12)
      .map((m) => ({ role: m.role, text: m.text }));

    const updatedSession: ChatSession = {
      ...baseSession,
      title: baseSession.messages.length === 0 ? defaultTitle : baseSession.title,
      mode: targetMode,
      language,
      updatedAt: now,
      messages: [...baseSession.messages, userMsg, assistantMsg],
    };

    const currentImg = attachedImage;
    const currentDoc = attachedDoc;
    setInput("");
    setAttachedImage(null);
    setAttachedDoc(null);
    setAttachError(null);
    setIsStreaming(true);
    onSaveSession(updatedSession, saveHistoryEnabled);

    const controller = new AbortController();
    abortRef.current = controller;

    let accText = "";
    let sources: SourceLink[] = [];
    let tokensUsed = 0;
    let errored = false;

    try {
      const response = await fetch("/api/chat", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        signal: controller.signal,
        body: JSON.stringify({
          message: text,
          history: priorHistory,
          mode: targetMode,
          language,
          useSearch: useSearch || targetMode === "search",
          thinkingLevel: thinking,
          imageData: currentImg?.dataUrl,
          imageMimeType: currentImg?.mimeType,
          documentData: currentDoc?.dataUrl,
          documentMimeType: currentDoc?.mimeType,
          documentName: currentDoc?.name,
        }),
      });

      if (!response.ok || !response.body) {
        const errJson = await response.json().catch(() => ({ error: "Eroare la conectare cu serverul." }));
        throw new Error(errJson.error || `Eroare HTTP ${response.status}`);
      }

      const reader = response.body.getReader();
      const decoder = new TextDecoder();
      let buffer = "";

      while (true) {
        const { value, done } = await reader.read();
        if (done) break;
        buffer += decoder.decode(value, { stream: true });

        const lines = buffer.split("\n\n");
        buffer = lines.pop() ?? "";

        for (const chunk of lines) {
          const line = chunk.trim();
          if (!line.startsWith("data:")) continue;
          const jsonStr = line.slice(5).trim();
          if (!jsonStr) continue;
          try {
            const evt = JSON.parse(jsonStr);
            if (evt.type === "delta" && typeof evt.text === "string") {
              accText += evt.text;
              onSaveSession(
                {
                  ...updatedSession,
                  updatedAt: Date.now(),
                  messages: updatedSession.messages.map((m) =>
                    m.id === assistantId ? { ...m, text: accText } : m
                  ),
                },
                false
              );
            } else if (evt.type === "sources" && Array.isArray(evt.sources)) {
              sources = evt.sources;
              onSaveSession(
                {
                  ...updatedSession,
                  updatedAt: Date.now(),
                  messages: updatedSession.messages.map((m) =>
                    m.id === assistantId ? { ...m, text: accText, sources } : m
                  ),
                },
                false
              );
            } else if (evt.type === "usage") {
              tokensUsed = Number(evt.inputTokens || 0) + Number(evt.outputTokens || 0);
            } else if (evt.type === "error") {
              errored = true;
              accText = evt.message || "Nu am putut finaliza răspunsul.";
            }
          } catch {
            // Skip malformed SSE line
          }
        }
      }
    } catch (err) {
      if ((err as Error).name !== "AbortError") {
        errored = true;
        accText = err instanceof Error ? err.message : "Conexiunea s-a întrerupt.";
      }
    } finally {
      setIsStreaming(false);
      abortRef.current = null;
      const finalText = accText.trim() || (errored ? "A apărut o eroare. Încearcă din nou." : "…");
      onSaveSession(
        {
          ...updatedSession,
          updatedAt: Date.now(),
          messages: updatedSession.messages.map((m) =>
            m.id === assistantId
              ? {
                  ...m,
                  text: finalText,
                  sources: sources.length > 0 ? sources : undefined,
                  tokensEstimated: tokensUsed || undefined,
                  error: errored,
                }
              : m
          ),
        },
        saveHistoryEnabled
      );
      if (!errored && onAiUsage) {
        onAiUsage(tokensUsed);
      }
    }
  };

  const handleKeyDown = (e: KeyboardEvent<HTMLTextAreaElement>) => {
    if (e.key === "Enter" && !e.shiftKey) {
      e.preventDefault();
      sendMessage();
    }
  };

  const handleCopy = async (id: string, text: string) => {
    try {
      await navigator.clipboard.writeText(text);
      setCopiedId(id);
      setTimeout(() => setCopiedId(null), 1500);
    } catch {
      // ignore
    }
  };

  const handleSpeak = (id: string, text: string) => {
    if (!("speechSynthesis" in window)) return;
    if (speakingId === id) {
      window.speechSynthesis.cancel();
      setSpeakingId(null);
      return;
    }
    window.speechSynthesis.cancel();
    const cleaned = text.replace(/```[\s\S]*?```/g, " bloc de cod ").replace(/[*_#>`]/g, "");
    const utter = new SpeechSynthesisUtterance(cleaned);
    utter.lang = LANGUAGES.find((l) => l.id === language)?.speech || "ro-RO";
    utter.onend = () => setSpeakingId(null);
    utter.onerror = () => setSpeakingId(null);
    setSpeakingId(id);
    window.speechSynthesis.speak(utter);
  };

  const handleSaveMessage = (msg: ChatMessage) => {
    onAddToCollection({
      id: `col-${Date.now()}`,
      kind: "chat",
      title: msg.text.split("\n")[0].replace(/[#*]/g, "").slice(0, 48) || "Notă Exydus",
      subtitle: "Răspuns salvat din conversație",
      textContent: msg.text,
      createdAt: Date.now(),
      tags: ["chat", msg.mode || "spațial"],
    });
    setSavedMsgId(msg.id);
    setTimeout(() => setSavedMsgId(null), 1800);
  };

  const handleSaveCodeSnippet = (code: string, lang: string) => {
    onAddToCollection({
      id: `code-${Date.now()}`,
      kind: "code",
      title:
        lang === "html"
          ? "Mini-aplicație HTML"
          : lang === "svg"
            ? "Grafică SVG din Chat"
            : `Cod ${lang || "script"}`,
      subtitle: "Salvat din Laboratorul Cod Exydus",
      codeContent: code,
      svgContent: lang === "svg" ? code : undefined,
      createdAt: Date.now(),
      tags: ["cod", lang || "script"],
    });
  };

  const renderSessionRow = (s: ChatSession, onCloseDrawer?: () => void) => {
    const active = s.id === activeSession?.id;
    const isEditing = editingId === s.id;
    return (
      <div
        key={s.id}
        className={`group flex items-center justify-between gap-1.5 rounded-lg px-2.5 py-2 text-sm transition-colors ${
          active
            ? "bg-zinc-200/80 font-medium text-zinc-950 dark:bg-zinc-800/90 dark:text-white"
            : "text-zinc-600 hover:bg-zinc-100 hover:text-zinc-900 dark:text-zinc-400 dark:hover:bg-zinc-900 dark:hover:text-zinc-200"
        }`}
      >
        {isEditing ? (
          <div className="flex min-w-0 flex-1 items-center gap-1">
            <input
              type="text"
              value={editingTitle}
              autoFocus
              onChange={(e) => setEditingTitle(e.target.value)}
              onKeyDown={(e) => {
                if (e.key === "Enter") commitRename();
                if (e.key === "Escape") setEditingId(null);
              }}
              className="min-w-0 flex-1 rounded bg-white px-2 py-0.5 text-xs text-zinc-950 outline-none ring-1 ring-zinc-400 dark:bg-zinc-950 dark:text-white dark:ring-zinc-600"
            />
            <button
              type="button"
              onClick={commitRename}
              aria-label="Salvează numele"
              className="rounded p-1 text-zinc-700 hover:bg-zinc-300/60 dark:text-zinc-200 dark:hover:bg-zinc-700"
            >
              <Check className="h-3.5 w-3.5" />
            </button>
          </div>
        ) : (
          <>
            <button
              type="button"
              onClick={() => {
                onSelectSession(s.id);
                onCloseDrawer?.();
              }}
              className="flex min-w-0 flex-1 items-center gap-2 text-left"
            >
              <MessageSquare className="h-3.5 w-3.5 shrink-0 opacity-60" />
              <span className="truncate">{s.title}</span>
            </button>
            <div className="flex shrink-0 items-center gap-0.5 opacity-80 sm:opacity-0 sm:group-hover:opacity-100">
              <button
                type="button"
                aria-label="Redenumește conversația"
                onClick={() => startRename(s)}
                className="rounded p-1 text-zinc-400 hover:bg-zinc-300/60 hover:text-zinc-900 dark:hover:bg-zinc-700 dark:hover:text-white"
              >
                <Pencil className="h-3 w-3" />
              </button>
              <button
                type="button"
                aria-label="Șterge conversația"
                onClick={() => onDeleteSession(s.id)}
                className="rounded p-1 text-zinc-400 hover:bg-zinc-300/60 hover:text-zinc-900 dark:hover:bg-zinc-700 dark:hover:text-white"
              >
                <Trash2 className="h-3 w-3" />
              </button>
            </div>
          </>
        )}
      </div>
    );
  };

  const messages = activeSession?.messages ?? [];
  const isEmpty = messages.length === 0;

  return (
    <div className="relative z-10 mx-auto flex h-full w-full max-w-[1400px] flex-1 overflow-hidden">
      {/* Desktop Conversation History Sidebar */}
      <aside className="hidden w-[264px] shrink-0 flex-col border-r border-zinc-200/80 bg-white/55 px-3 py-4 backdrop-blur-md dark:border-zinc-800/80 dark:bg-black/40 lg:flex">
        <button
          type="button"
          onClick={() => onNewSession(mode)}
          className="flex w-full items-center justify-center gap-2 rounded-lg border border-zinc-300 bg-white px-3.5 py-2.5 text-sm font-medium text-zinc-900 transition-colors hover:bg-zinc-100 dark:border-zinc-700 dark:bg-zinc-900 dark:text-zinc-100 dark:hover:bg-zinc-800 whitespace-nowrap"
        >
          <Plus className="h-4 w-4 shrink-0" />
          Conversație nouă
        </button>

        {/* Search Input */}
        <div className="relative mt-3">
          <Search className="pointer-events-none absolute left-2.5 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-zinc-400" />
          <input
            type="text"
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            placeholder="Caută conversații…"
            className="w-full rounded-lg border border-zinc-200 bg-white/80 py-1.5 pl-8 pr-7 text-xs text-zinc-900 placeholder:text-zinc-400 focus:border-zinc-400 focus:outline-none dark:border-zinc-800 dark:bg-zinc-950/70 dark:text-zinc-100"
          />
          {searchQuery && (
            <button
              type="button"
              onClick={() => setSearchQuery("")}
              aria-label="Golește căutarea"
              className="absolute right-2 top-1/2 -translate-y-1/2 text-zinc-400 hover:text-zinc-900 dark:hover:text-white"
            >
              <X className="h-3 w-3" />
            </button>
          )}
        </div>

        <div className="mt-4 mb-2 px-2 text-xs font-medium text-zinc-500">
          Istoric conversații
        </div>

        <div className="flex-1 space-y-1 overflow-y-auto pr-1">
          {filteredSessions.length === 0 ? (
            <p className="px-2 py-6 text-xs leading-relaxed text-zinc-500">
              {searchQuery
                ? "Nicio conversație găsită pentru această căutare."
                : "Conversațiile tale vor fi păstrate aici automat, direct în browser."}
            </p>
          ) : (
            filteredSessions.map((s) => renderSessionRow(s))
          )}
        </div>

        <div className="mt-4 space-y-1.5 border-t border-zinc-200/80 pt-3 px-2 text-xs text-zinc-500 dark:border-zinc-800/80">
          <div className="flex items-center justify-between">
            <span>{saveHistoryEnabled ? "Istoric activ" : "Mod privat"}</span>
            <span className="font-mono tabular-nums">{sessions.length}</span>
          </div>
          {profile && !isFounder && (
            <div className="flex items-center justify-between">
              <span>Mesaje azi ({activePlanConfig.name})</span>
              <span className="font-mono tabular-nums">
                {usedToday}/{activePlanConfig.dailyMessages}
              </span>
            </div>
          )}
        </div>
      </aside>

      {/* Mobile History Drawer */}
      {showHistoryDrawer && (
        <div className="fixed inset-0 z-50 flex lg:hidden">
          <div
            className="fixed inset-0 bg-black/50 backdrop-blur-sm"
            onClick={() => setShowHistoryDrawer(false)}
          />
          <div className="relative z-10 flex w-76 max-w-[85vw] flex-col border-r border-zinc-200 bg-white p-4 dark:border-zinc-800 dark:bg-zinc-950">
            <div className="mb-3 flex items-center justify-between">
              <span className="text-sm font-semibold">Istoric conversații</span>
              <button
                type="button"
                onClick={() => setShowHistoryDrawer(false)}
                className="rounded-md p-1.5 hover:bg-zinc-100 dark:hover:bg-zinc-800"
              >
                <X className="h-4 w-4" />
              </button>
            </div>
            <button
              type="button"
              onClick={() => {
                onNewSession(mode);
                setShowHistoryDrawer(false);
              }}
              className="mb-3 flex w-full items-center justify-center gap-2 rounded-lg bg-zinc-900 px-3 py-2 text-sm font-medium text-white dark:bg-white dark:text-black"
            >
              <Plus className="h-4 w-4" />
              Conversație nouă
            </button>
            <div className="relative mb-3">
              <Search className="pointer-events-none absolute left-2.5 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-zinc-400" />
              <input
                type="text"
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                placeholder="Caută conversații…"
                className="w-full rounded-lg border border-zinc-200 bg-zinc-50 py-1.5 pl-8 pr-3 text-xs focus:outline-none dark:border-zinc-800 dark:bg-zinc-900 dark:text-zinc-100"
              />
            </div>
            <div className="flex-1 space-y-1 overflow-y-auto">
              {filteredSessions.map((s) => renderSessionRow(s, () => setShowHistoryDrawer(false)))}
            </div>
          </div>
        </div>
      )}

      {/* Main Chat Column */}
      <div className="flex min-w-0 flex-1 flex-col">
        {/* Workspace Toolbar */}
        <div className="flex flex-wrap items-center justify-between gap-2 border-b border-zinc-200/70 px-4 py-2.5 md:px-6 dark:border-zinc-800/70">
          <div className="flex items-center gap-1 overflow-x-auto">
            <button
              type="button"
              onClick={() => setShowHistoryDrawer(true)}
              className="mr-1 inline-flex items-center rounded-md border border-zinc-200 p-1.5 text-zinc-600 hover:bg-zinc-100 lg:hidden dark:border-zinc-800 dark:text-zinc-300 dark:hover:bg-zinc-800"
              aria-label="Deschide istoricul"
            >
              <MessageSquare className="h-4 w-4" />
            </button>
            <div className="flex items-center gap-1 rounded-lg bg-zinc-200/60 p-1 dark:bg-zinc-900/90">
              {MODES.map((m) => {
                const Icon = m.icon;
                const active = mode === m.id;
                return (
                  <button
                    key={m.id}
                    type="button"
                    onClick={() => setMode(m.id)}
                    className={`inline-flex items-center gap-1.5 rounded-md px-2.5 py-1.5 text-xs font-medium transition-colors whitespace-nowrap shrink-0 ${
                      active
                        ? "bg-white text-zinc-950 shadow-sm dark:bg-zinc-100 dark:text-zinc-950"
                        : "text-zinc-600 hover:text-zinc-950 dark:text-zinc-400 dark:hover:text-white"
                    }`}
                  >
                    <Icon className="h-3.5 w-3.5 shrink-0" />
                    {m.label}
                  </button>
                );
              })}
            </div>
          </div>

          <div className="flex items-center gap-2">
            {/* Multi-language selector */}
            <select
              value={language}
              onChange={(e) => setLanguage(e.target.value as LanguageCode)}
              aria-label="Limba răspunsurilor"
              className="h-8 rounded-lg border border-zinc-200 bg-white px-2 text-xs font-medium text-zinc-700 focus:border-zinc-400 focus:outline-none dark:border-zinc-800 dark:bg-zinc-900 dark:text-zinc-200"
            >
              {LANGUAGES.map((l) => (
                <option key={l.id} value={l.id}>
                  {l.label}
                </option>
              ))}
            </select>

            {/* Export Menu */}
            {activeSession && activeSession.messages.length > 0 && (
              <div className="relative">
                <button
                  type="button"
                  onClick={() => setShowExportMenu((v) => !v)}
                  className="inline-flex h-8 items-center gap-1.5 rounded-lg border border-zinc-200 bg-white px-2.5 text-xs font-medium text-zinc-700 transition-colors hover:bg-zinc-100 dark:border-zinc-800 dark:bg-zinc-900 dark:text-zinc-200 dark:hover:bg-zinc-800"
                >
                  <Download className="h-3.5 w-3.5" />
                  <span className="hidden sm:inline">Export</span>
                </button>
                {showExportMenu && (
                  <div className="absolute right-0 top-10 z-30 w-36 rounded-xl border border-zinc-200 bg-white p-1.5 shadow-xl dark:border-zinc-800 dark:bg-zinc-950">
                    {(
                      [
                        { id: "md", label: "Markdown (.md)" },
                        { id: "json", label: "JSON (.json)" },
                        { id: "txt", label: "Text (.txt)" },
                      ] as const
                    ).map((fmt) => (
                      <button
                        key={fmt.id}
                        type="button"
                        onClick={() => handleExportChat(fmt.id)}
                        className="block w-full rounded-lg px-2.5 py-1.5 text-left text-xs text-zinc-700 hover:bg-zinc-100 dark:text-zinc-300 dark:hover:bg-zinc-900"
                      >
                        {fmt.label}
                      </button>
                    ))}
                  </div>
                )}
              </div>
            )}

            {/* Depth switcher */}
            <div className="hidden items-center gap-0.5 rounded-lg bg-zinc-200/60 p-0.5 xl:flex dark:bg-zinc-900">
              {(
                [
                  { id: "minimal", label: "Turbo ⚡" },
                  { id: "medium", label: "Echilibrat" },
                  { id: "high", label: "Profund" },
                ] as const
              ).map((level) => (
                <button
                  key={level.id}
                  type="button"
                  onClick={() => setThinking(level.id)}
                  className={`rounded-md px-2 py-1 text-xs font-medium transition-colors whitespace-nowrap shrink-0 ${
                    thinking === level.id
                      ? "bg-white text-zinc-950 shadow-sm dark:bg-zinc-800 dark:text-white"
                      : "text-zinc-600 hover:text-zinc-900 dark:text-zinc-400 dark:hover:text-zinc-200"
                  }`}
                >
                  {level.label}
                </button>
              ))}
            </div>
          </div>
        </div>

        {/* Messages / Empty State */}
        <div className="flex-1 overflow-y-auto px-4 py-6 md:px-8">
          {isEmpty ? (
            <div className="mx-auto flex min-h-full max-w-3xl flex-col items-center justify-center py-6 text-center">
              <div className="mb-5 flex h-14 w-14 items-center justify-center rounded-2xl border border-zinc-200 bg-white text-zinc-950 shadow-sm dark:border-zinc-800 dark:bg-zinc-950 dark:text-white">
                <ExydusMark className="h-8 w-8" festive={christmasMode} />
              </div>

              {christmasMode && (
                <p className="mb-2.5 text-xs font-medium tracking-wide text-zinc-600 dark:text-zinc-300">
                  ❄️ Ediție de Crăciun · Sărbători fericite!
                </p>
              )}

              {announcement && (
                <p className="mb-3 max-w-xl text-xs font-medium text-zinc-600 dark:text-zinc-300">
                  {announcement}
                </p>
              )}

              <h1
                className="max-w-2xl text-3xl font-semibold tracking-tight text-zinc-950 sm:text-5xl dark:text-white"
                style={{ textWrap: "balance" }}
              >
                Întreabă orice. Răspundem cu viteza luminii ⚡
              </h1>
              <p className="mt-3 max-w-xl text-sm leading-relaxed text-zinc-600 sm:text-base dark:text-zinc-400">
                Chatbot spațial rapid, glume bune, emoji-uri, imagini și documente, căutare web, SVG și video WebM — în mai multe limbi 🚀
              </p>

              <div className="mt-8 grid w-full max-w-3xl grid-cols-1 gap-3 text-left sm:grid-cols-2">
                {QUICK_STARTERS.map((s) => (
                  <button
                    key={s.title}
                    type="button"
                    onClick={() => sendMessage(s.prompt, s.mode)}
                    className="group rounded-xl border border-zinc-200 bg-white/80 p-4 text-left transition-colors hover:border-zinc-400 hover:bg-white dark:border-zinc-800/90 dark:bg-zinc-950/75 dark:hover:border-zinc-600 dark:hover:bg-zinc-900/80"
                  >
                    <div className="text-xs text-zinc-500">
                      {MODES.find((m) => m.id === s.mode)?.label}
                      <span className="mx-1.5" aria-hidden="true">
                        ·
                      </span>
                      {s.subtitle}
                    </div>
                    <div className="mt-1.5 text-sm font-medium text-zinc-900 dark:text-zinc-100">
                      {s.title}
                    </div>
                  </button>
                ))}
              </div>

              <div className="mt-6 flex flex-wrap items-center justify-center gap-4 text-xs text-zinc-500 dark:text-zinc-400">
                <button
                  type="button"
                  onClick={() => onNavigateStudio("images", input.trim() || undefined)}
                  className="underline decoration-zinc-300 underline-offset-4 transition-colors hover:text-zinc-950 hover:decoration-zinc-950 dark:decoration-zinc-700 dark:hover:text-white dark:hover:decoration-white"
                >
                  Deschide Studio Imagini SVG
                </button>
                <span aria-hidden="true">·</span>
                <button
                  type="button"
                  onClick={() => onNavigateStudio("video", input.trim() || undefined)}
                  className="underline decoration-zinc-300 underline-offset-4 transition-colors hover:text-zinc-950 hover:decoration-zinc-950 dark:decoration-zinc-700 dark:hover:text-white dark:hover:decoration-white"
                >
                  Deschide Studio Video WebM
                </button>
              </div>
            </div>
          ) : (
            <div className="mx-auto max-w-3xl space-y-8 pb-6">
              {messages.map((msg) => {
                const isUser = msg.role === "user";
                return (
                  <div key={msg.id} className={isUser ? "flex justify-end" : "flex justify-start"}>
                    {isUser ? (
                      <div className="max-w-[82%] space-y-2 rounded-2xl bg-zinc-900 px-4 py-3 text-[15px] leading-relaxed text-zinc-50 dark:bg-zinc-100 dark:text-zinc-950">
                        {msg.imagePreviewUrl && (
                          <img
                            src={msg.imagePreviewUrl}
                            alt="Imagine atașată"
                            referrerPolicy="no-referrer"
                            className="max-h-56 w-auto rounded-lg object-cover"
                          />
                        )}
                        {msg.documentAttachment && (
                          <div className="flex items-center gap-2 rounded-lg bg-white/10 px-2.5 py-1.5 text-xs dark:bg-black/10">
                            <FileText className="h-3.5 w-3.5 shrink-0" />
                            <span className="truncate font-medium">{msg.documentAttachment.name}</span>
                            <span className="opacity-70">{formatBytes(msg.documentAttachment.sizeBytes)}</span>
                          </div>
                        )}
                        <p className="whitespace-pre-wrap">{msg.text}</p>
                      </div>
                    ) : (
                      <div className="w-full max-w-full space-y-2">
                        <div className="flex items-center gap-2 text-xs text-zinc-500 dark:text-zinc-400">
                          <ExydusMark className="h-4 w-4 text-zinc-900 dark:text-white" />
                          <span className="font-medium text-zinc-900 dark:text-zinc-100">Exydus</span>
                          {msg.mode && (
                            <>
                              <span aria-hidden="true">·</span>
                              <span>{MODES.find((m) => m.id === msg.mode)?.label}</span>
                            </>
                          )}
                        </div>

                        <div
                          className={`pl-6 ${
                            msg.error
                              ? "rounded-xl border border-zinc-300 bg-zinc-100 px-4 py-3 text-sm text-zinc-900 dark:border-zinc-700 dark:bg-zinc-900 dark:text-zinc-100"
                              : ""
                          }`}
                        >
                          {msg.text ? (
                            <MarkdownText
                              text={msg.text}
                              onPreviewCode={(code, lang) =>
                                onPreviewCode(code, lang === "svg" ? "Grafică SVG" : "Previzualizare live")
                              }
                              onSaveCode={handleSaveCodeSnippet}
                            />
                          ) : (
                            <div className="flex items-center gap-2.5 py-2 text-sm text-zinc-500 dark:text-zinc-400">
                              <ExydusLoader variant="dots" size="sm" />
                              <span>Exydus decolează 🚀</span>
                            </div>
                          )}

                          {msg.sources && msg.sources.length > 0 && (
                            <div className="mt-4 border-t border-zinc-200/80 pt-3 dark:border-zinc-800/80">
                              <div className="mb-2 text-xs font-medium text-zinc-500 dark:text-zinc-400">
                                Surse web verificate
                              </div>
                              <div className="flex flex-wrap gap-2">
                                {msg.sources.slice(0, 6).map((src, i) => {
                                  let host = src.url;
                                  try {
                                    host = new URL(src.url).hostname.replace(/^www\./, "");
                                  } catch {
                                    // ignore
                                  }
                                  return (
                                    <a
                                      key={`${src.url}-${i}`}
                                      href={src.url}
                                      target="_blank"
                                      rel="noopener noreferrer"
                                      className="inline-flex items-center gap-1.5 rounded-md border border-zinc-200 bg-white px-2.5 py-1 text-xs text-zinc-700 transition-colors hover:border-zinc-400 hover:text-zinc-950 dark:border-zinc-800 dark:bg-zinc-900 dark:text-zinc-300 dark:hover:border-zinc-600 dark:hover:text-white"
                                    >
                                      <span className="max-w-[180px] truncate">{src.title || host}</span>
                                      <ExternalLink className="h-3 w-3 shrink-0 opacity-60" />
                                    </a>
                                  );
                                })}
                              </div>
                            </div>
                          )}

                          {msg.text && !msg.error && (
                            <div className="mt-3 flex flex-wrap items-center gap-3 text-xs text-zinc-500 dark:text-zinc-400">
                              <button
                                type="button"
                                onClick={() => handleCopy(msg.id, msg.text)}
                                className="inline-flex items-center gap-1 transition-colors hover:text-zinc-950 dark:hover:text-white"
                              >
                                {copiedId === msg.id ? <Check className="h-3.5 w-3.5" /> : <Copy className="h-3.5 w-3.5" />}
                                {copiedId === msg.id ? "Copiat" : "Copiază"}
                              </button>
                              <button
                                type="button"
                                onClick={() => handleSaveMessage(msg)}
                                className="inline-flex items-center gap-1 transition-colors hover:text-zinc-950 dark:hover:text-white"
                              >
                                {savedMsgId === msg.id ? (
                                  <Check className="h-3.5 w-3.5" />
                                ) : (
                                  <BookmarkPlus className="h-3.5 w-3.5" />
                                )}
                                {savedMsgId === msg.id ? "Salvat în colecție" : "Salvează"}
                              </button>
                              <button
                                type="button"
                                onClick={() => handleSpeak(msg.id, msg.text)}
                                className="inline-flex items-center gap-1 transition-colors hover:text-zinc-950 dark:hover:text-white"
                              >
                                {speakingId === msg.id ? (
                                  <VolumeX className="h-3.5 w-3.5" />
                                ) : (
                                  <Volume2 className="h-3.5 w-3.5" />
                                )}
                                {speakingId === msg.id ? "Oprește audio" : "Ascultă"}
                              </button>
                            </div>
                          )}
                        </div>
                      </div>
                    )}
                  </div>
                );
              })}
              <div ref={bottomRef} />
            </div>
          )}
        </div>

        {/* Sticky Composer */}
        <div className="border-t border-zinc-200/70 bg-white/75 px-4 py-3.5 backdrop-blur-md md:px-6 dark:border-zinc-800/70 dark:bg-black/60">
          <div className="mx-auto max-w-3xl">
            {isSuspended && (
              <div className="mb-2.5 rounded-xl border border-zinc-300 bg-zinc-100 px-3.5 py-2 text-xs text-zinc-900 dark:border-zinc-700 dark:bg-zinc-900 dark:text-zinc-100">
                Contul tău este suspendat temporar de administrator. Contactează echipa prin formularul de Feedback.
              </div>
            )}

            {limitReached && (
              <div className="mb-2.5 flex flex-wrap items-center justify-between gap-2 rounded-xl border border-zinc-300 bg-zinc-100 px-3.5 py-2 text-xs text-zinc-900 dark:border-zinc-700 dark:bg-zinc-900 dark:text-zinc-100">
                <span>
                  Ai atins limita zilnică de {activePlanConfig.dailyMessages} mesaje pentru planul{" "}
                  <strong>{activePlanConfig.name}</strong>.
                </span>
                <button
                  type="button"
                  onClick={onNavigatePlans}
                  className="font-semibold underline underline-offset-4"
                >
                  Vezi Abonamente
                </button>
              </div>
            )}

            {attachError && (
              <div className="mb-2.5 flex items-center justify-between gap-2 rounded-xl border border-zinc-300 bg-zinc-100 px-3 py-2 text-xs text-zinc-900 dark:border-zinc-700 dark:bg-zinc-900 dark:text-zinc-100">
                <span>{attachError}</span>
                <button type="button" onClick={() => setAttachError(null)}>
                  <X className="h-3.5 w-3.5" />
                </button>
              </div>
            )}

            {(attachedImage || attachedDoc) && (
              <div className="mb-2.5 flex flex-wrap gap-2">
                {attachedImage && (
                  <div className="flex items-center gap-2.5 rounded-xl border border-zinc-200 bg-zinc-50 p-2 dark:border-zinc-800 dark:bg-zinc-900">
                    <img
                      src={attachedImage.dataUrl}
                      alt={attachedImage.name}
                      referrerPolicy="no-referrer"
                      className="h-10 w-10 rounded-lg object-cover"
                    />
                    <div className="max-w-[160px]">
                      <div className="truncate text-xs font-medium">{attachedImage.name}</div>
                      <div className="text-[11px] text-zinc-500">Imagine</div>
                    </div>
                    <button
                      type="button"
                      onClick={() => setAttachedImage(null)}
                      className="rounded-md p-1 text-zinc-500 hover:bg-zinc-200 dark:hover:bg-zinc-800"
                      aria-label="Elimină imaginea"
                    >
                      <X className="h-3.5 w-3.5" />
                    </button>
                  </div>
                )}
                {attachedDoc && (
                  <div className="flex items-center gap-2.5 rounded-xl border border-zinc-200 bg-zinc-50 px-3 py-2 dark:border-zinc-800 dark:bg-zinc-900">
                    <FileText className="h-5 w-5 shrink-0 text-zinc-600 dark:text-zinc-300" />
                    <div className="max-w-[180px]">
                      <div className="truncate text-xs font-medium">{attachedDoc.name}</div>
                      <div className="text-[11px] text-zinc-500">
                        {formatBytes(attachedDoc.sizeBytes)}
                      </div>
                    </div>
                    <button
                      type="button"
                      onClick={() => setAttachedDoc(null)}
                      className="rounded-md p-1 text-zinc-500 hover:bg-zinc-200 dark:hover:bg-zinc-800"
                      aria-label="Elimină documentul"
                    >
                      <X className="h-3.5 w-3.5" />
                    </button>
                  </div>
                )}
              </div>
            )}

            <div className="rounded-2xl border border-zinc-300 bg-white p-2 shadow-sm transition-colors focus-within:border-zinc-500 dark:border-zinc-700/80 dark:bg-zinc-950 dark:focus-within:border-zinc-400">
              <textarea
                ref={textareaRef}
                value={input}
                onChange={(e) => setInput(e.target.value)}
                onKeyDown={handleKeyDown}
                rows={1}
                disabled={isSuspended || limitReached}
                placeholder={
                  mode === "search"
                    ? "Caută rapid pe web… 🌍"
                    : mode === "code"
                      ? "Ce joc sau aplicație construim azi? 💻"
                      : mode === "ideas"
                        ? "Aruncă o idee nebună sau o glumă… 🎬"
                        : "Scrie ceva pentru Exydus… 🚀"
                }
                className="max-h-40 min-h-[44px] w-full resize-none bg-transparent px-3 py-2 text-[15px] leading-relaxed text-zinc-950 placeholder:text-zinc-400 focus:outline-none disabled:opacity-50 dark:text-zinc-50 dark:placeholder:text-zinc-500"
              />

              <div className="flex items-center justify-between gap-2 px-1.5 pt-1">
                <div className="flex items-center gap-1">
                  <input
                    ref={imageInputRef}
                    type="file"
                    accept="image/*"
                    className="hidden"
                    onChange={handleImagePick}
                  />
                  <input
                    ref={docInputRef}
                    type="file"
                    accept=".pdf,.txt,.md,.csv,.json,application/pdf,text/plain,text/markdown,text/csv,application/json"
                    className="hidden"
                    onChange={handleDocPick}
                  />
                  <button
                    type="button"
                    onClick={() => imageInputRef.current?.click()}
                    className="inline-flex h-9 items-center gap-1.5 rounded-lg px-2.5 text-xs font-medium text-zinc-600 transition-colors hover:bg-zinc-100 hover:text-zinc-950 dark:text-zinc-400 dark:hover:bg-zinc-900 dark:hover:text-white whitespace-nowrap shrink-0"
                  >
                    <ImagePlus className="h-4 w-4" />
                    <span className="hidden sm:inline">Imagine</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => docInputRef.current?.click()}
                    className="inline-flex h-9 items-center gap-1.5 rounded-lg px-2.5 text-xs font-medium text-zinc-600 transition-colors hover:bg-zinc-100 hover:text-zinc-950 dark:text-zinc-400 dark:hover:bg-zinc-900 dark:hover:text-white whitespace-nowrap shrink-0"
                  >
                    <Paperclip className="h-4 w-4" />
                    <span className="hidden sm:inline">Document</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => setUseSearch((v) => !v)}
                    className={`inline-flex h-9 items-center gap-1.5 rounded-lg px-2.5 text-xs font-medium transition-colors whitespace-nowrap shrink-0 ${
                      useSearch || mode === "search"
                        ? "bg-zinc-900 text-white dark:bg-zinc-100 dark:text-zinc-950"
                        : "text-zinc-600 hover:bg-zinc-100 hover:text-zinc-950 dark:text-zinc-400 dark:hover:bg-zinc-900 dark:hover:text-white"
                    }`}
                  >
                    <Globe className="h-4 w-4" />
                    <span className="hidden sm:inline">Web</span>
                  </button>
                </div>

                {isStreaming ? (
                  <button
                    type="button"
                    onClick={stopStreaming}
                    aria-label="Oprește generarea"
                    className="inline-flex h-9 w-9 items-center justify-center rounded-xl bg-zinc-900 text-white transition-transform hover:scale-105 dark:bg-white dark:text-black"
                  >
                    <Square className="h-3.5 w-3.5 fill-current" />
                  </button>
                ) : (
                  <button
                    type="button"
                    onClick={() => sendMessage()}
                    disabled={(!input.trim() && !attachedImage && !attachedDoc) || isSuspended || limitReached}
                    aria-label="Trimite mesajul"
                    className="inline-flex h-9 w-9 items-center justify-center rounded-xl bg-zinc-900 text-white transition-opacity hover:opacity-90 disabled:cursor-not-allowed disabled:opacity-30 dark:bg-white dark:text-black"
                  >
                    <ArrowUp className="h-4 w-4" />
                  </button>
                )}
              </div>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}

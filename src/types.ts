export type AppView =
  | "chat"
  | "images"
  | "video"
  | "collection"
  | "prompts"
  | "plans"
  | "account"
  | "founder"
  | "news"
  | "about"
  | "waitlist"
  | "feedback"
  | "status";

export type ChatMode = "spatial" | "search" | "code" | "ideas" | "vision";

export type ThinkingLevel = "minimal" | "medium" | "high";

export type ThemeMode = "dark" | "light";

export type LanguageCode = "auto" | "ro" | "en" | "fr" | "de" | "es" | "it";

export type PlanId = "free" | "plus" | "premium" | "ultra";

export type UserRole = "member" | "staff" | "admin" | "fondator";

export interface PlanConfig {
  id: PlanId;
  name: string;
  priceRon: number;
  dailyMessages: number;
  dailyImages: number;
  dailyVideos: number;
  maxUploadMb: number;
  description: string;
  features: string[];
}

export interface PlatformSettings {
  maintenanceMode: boolean;
  maintenanceMessage: string;
}

export interface SourceLink {
  url: string;
  title?: string;
}

export interface DocumentAttachment {
  name: string;
  mimeType: string;
  sizeBytes: number;
}

export interface ChatMessage {
  id: string;
  role: "user" | "assistant";
  text: string;
  timestamp: number;
  mode?: ChatMode;
  language?: LanguageCode;
  sources?: SourceLink[];
  imagePreviewUrl?: string;
  documentAttachment?: DocumentAttachment;
  tokensEstimated?: number;
  error?: boolean;
}

export interface ChatSession {
  id: string;
  title: string;
  mode: ChatMode;
  language?: LanguageCode;
  createdAt: number;
  updatedAt: number;
  messages: ChatMessage[];
}

export type CollectionKind = "image" | "svg" | "video" | "code" | "prompt" | "chat";

export interface CollectionItem {
  id: string;
  kind: CollectionKind;
  title: string;
  subtitle?: string;
  prompt?: string;
  createdAt: number;
  favorite?: boolean;
  tags?: string[];
  imageUrl?: string;
  svgContent?: string;
  videoUrl?: string;
  videoBlob?: Blob;
  codeContent?: string;
  textContent?: string;
  aspectRatio?: string;
  videoConfig?: VideoConfig;
}

export type VideoEngine = "warp" | "blackhole" | "galaxy" | "waves" | "orbit" | "aurora";

export interface VideoScene {
  timeRange: string;
  description: string;
  cameraMove: string;
}

export interface VideoConfig {
  title: string;
  subtitle: string;
  engine: VideoEngine;
  speed: number;
  density: number;
  contrast: number;
  symmetry: number;
  inverted: boolean;
  showOverlayText: boolean;
  aspectRatio: "16:9" | "9:16" | "1:1";
  durationSec: number;
  voiceoverScript?: string;
  scenes?: VideoScene[];
}

export interface PromptPackItem {
  title: string;
  kind: "foto" | "video" | "idee" | "cod";
  content: string;
}

export interface PromoCode {
  id: string;
  code: string;
  discountPercent: number;
  maxUses: number;
  usedCount: number;
  active: boolean;
  planScope: "all" | "plus" | "premium" | "ultra";
  createdAtMs?: number;
}

export interface ExpenseEntry {
  id: string;
  title: string;
  category: "api" | "hosting" | "marketing" | "altele";
  amountRon: number;
  note?: string;
  createdAtMs?: number;
}

export interface WaitlistEntry {
  id: string;
  email: string;
  name?: string;
  interest?: string;
  referredBy?: string;
  createdAtMs?: number;
}

export interface FeedbackEntry {
  id: string;
  category: "bug" | "idee" | "viteza" | "design" | "altele";
  rating: number;
  message: string;
  userEmail?: string;
  userId?: string;
  resolved: boolean;
  createdAtMs?: number;
}

export interface NewsArticle {
  id: string;
  title: string;
  summary: string;
  body: string;
  authorName: string;
  createdAtMs?: number;
}

export interface StatusIncident {
  id: string;
  title: string;
  severity: "minor" | "major" | "mentenanta";
  status: "investigare" | "monitorizare" | "rezolvat";
  details?: string;
  createdAtMs?: number;
}

export interface ChangelogEntry {
  id: string;
  version: string;
  title: string;
  notes: string;
  createdAtMs?: number;
}

export interface AiUsageSummary {
  totalRequests: number;
  byEndpoint: {
    chat: number;
    svgArt: number;
    videoDirector: number;
    promptPack: number;
  };
  estimatedInputTokens: number;
  estimatedOutputTokens: number;
  estimatedCostUsd: number;
  estimatedCostRon: number;
  rateLimitBlocked: number;
  moderationBlocked: number;
  startedAt: number;
  note: string;
}

export interface ServerStatus {
  ok: boolean;
  name: string;
  version: string;
  uptimeSec: number;
  geminiConfigured: boolean;
  stripeMode: "test";
  stripeTestConfigured: boolean;
  stripeWarning?: string;
  aiUsage: AiUsageSummary;
}

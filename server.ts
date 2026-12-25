import "dotenv/config";
import express, { type Request, type Response, type NextFunction } from "express";
import crypto from "crypto";
import fs from "fs";
import path from "path";
import { fileURLToPath } from "url";
import { GoogleGenAI } from "@google/genai";

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const PORT = Number(process.env.PORT || 3000);
const isProduction = process.env.NODE_ENV === "production";

let APP_VERSION = "1.2.0";
try {
  const pkg = JSON.parse(fs.readFileSync(path.resolve(__dirname, "package.json"), "utf8"));
  if (typeof pkg.version === "string" && pkg.version.trim()) {
    APP_VERSION = pkg.version.trim();
  }
} catch {
  // Keep default version
}

const ai = new GoogleGenAI({
  apiKey: process.env.GEMINI_API_KEY,
  httpOptions: { headers: { "User-Agent": "aistudio-build" } },
});

const MODEL_TURBO = "gemini-3.5-flash-lite";
const MODEL_CHAT = "gemini-helium";

type ChatMode = "spatial" | "search" | "code" | "ideas" | "vision";
type LanguageCode = "auto" | "ro" | "en" | "fr" | "de" | "es" | "it";

const MODE_INSTRUCTIONS: Record<ChatMode, string> = {
  spatial: [
    "Ești Exydus 🚀 — super rapid, cu umor ascuțit, jucăuș și plin de emoji-uri (🚀 😂 🪐 ⚡ 😎 🔥 ✨).",
    "Răspunzi scurt, direct și memorabil (2–5 propoziții rapide, sau mai mult doar dacă ți se cere).",
    "Zero introduceri lungi, zero plictiseală — doar replici tari, glume cosmice și informație utilă instant!",
    "Nu menționa nume de modele interne sau detalii tehnice despre infrastructură.",
  ].join(" "),
  search: [
    "Ești Exydus 🌍 în modul Căutare Web — rapid, isteț și cu un strop de umor fin.",
    "Caută informații reale și actualizate, răspunde scurt, clar și structurat, cu câteva emoji-uri potrivite.",
    "Separă faptele de glume ca să rămână totul 100% corect și ușor de parcurs ⚡.",
  ].join(" "),
  code: [
    "Ești Exydus 💻 în modul Laborator Cod — rapid, eficient și cu umor de programator.",
    "Scrii explicații scurte, prietenoase, cu emoji-uri potrivite, și cod complet, curat, fără erori (nu pune emoji în sintaxa codului).",
    "Când utilizatorul cere o interfață, animație, joc mic sau ilustrație interactivă, oferă un singur bloc ```html complet (cu CSS și JS inline în stil minimalist negru și alb), gata de previzualizare live.",
  ].join(" "),
  ideas: [
    "Ești Exydus 🎬 în modul Idei & Scenarii — creativ, energic, plin de umor și cu zero clișee.",
    "Livrezi concepte vizuale, scenarii video, glume, sloganuri și prompturi foto/video memorabile, cu emoji-uri și ritm rapid ✨.",
  ].join(" "),
  vision: [
    "Ești Exydus 👁️ în modul Analiză Imagini & Documente — ochi de vultur, replici amuzante și stil direct.",
    "Analizezi rapid orice imagine sau document atașat (subiect, structură, date cheie, lumină, contrast sau detalii interesante) folosind emoji-uri potrivite.",
    "Încheie cu 2 idei creative sau acțiuni utile scurte ✨.",
  ].join(" "),
};

const LANGUAGE_GUIDANCE: Record<LanguageCode, string> = {
  auto: "Răspunde în aceeași limbă în care a scris utilizatorul (implicit română dacă nu este clar).",
  ro: "Răspunde obligatoriu în limba română.",
  en: "Reply strictly in English.",
  fr: "Réponds obligatoirement en français.",
  de: "Antworte ausschließlich auf Deutsch.",
  es: "Responde estrictamente en español.",
  it: "Rispondi obbligatoriamente in italiano.",
};

// --- Real-time server-side AI Usage Ledger (persisted to .exydus-usage.json) ---
const USAGE_FILE = path.resolve(__dirname, ".exydus-usage.json");
const USD_TO_RON = 4.6;
const PRICE_PER_1M_INPUT_TURBO = 0.075;
const PRICE_PER_1M_OUTPUT_TURBO = 0.3;
const PRICE_PER_1M_INPUT_CHAT = 0.3;
const PRICE_PER_1M_OUTPUT_CHAT = 2.5;

const usageLedger = {
  startedAt: Date.now(),
  totalRequests: 0,
  byEndpoint: {
    chat: 0,
    svgArt: 0,
    videoDirector: 0,
    promptPack: 0,
  },
  estimatedInputTokens: 0,
  estimatedOutputTokens: 0,
  estimatedCostUsd: 0,
  rateLimitBlocked: 0,
  moderationBlocked: 0,
};

function loadUsageLedger() {
  try {
    if (!fs.existsSync(USAGE_FILE)) return;
    const raw = JSON.parse(fs.readFileSync(USAGE_FILE, "utf8"));
    if (typeof raw?.startedAt === "number") usageLedger.startedAt = raw.startedAt;
    if (typeof raw?.totalRequests === "number") usageLedger.totalRequests = raw.totalRequests;
    if (raw?.byEndpoint && typeof raw.byEndpoint === "object") {
      usageLedger.byEndpoint.chat = Number(raw.byEndpoint.chat) || 0;
      usageLedger.byEndpoint.svgArt = Number(raw.byEndpoint.svgArt) || 0;
      usageLedger.byEndpoint.videoDirector = Number(raw.byEndpoint.videoDirector) || 0;
      usageLedger.byEndpoint.promptPack = Number(raw.byEndpoint.promptPack) || 0;
    }
    if (typeof raw?.estimatedInputTokens === "number") usageLedger.estimatedInputTokens = raw.estimatedInputTokens;
    if (typeof raw?.estimatedOutputTokens === "number") usageLedger.estimatedOutputTokens = raw.estimatedOutputTokens;
    if (typeof raw?.estimatedCostUsd === "number") usageLedger.estimatedCostUsd = raw.estimatedCostUsd;
    if (typeof raw?.rateLimitBlocked === "number") usageLedger.rateLimitBlocked = raw.rateLimitBlocked;
    if (typeof raw?.moderationBlocked === "number") usageLedger.moderationBlocked = raw.moderationBlocked;
  } catch {
    // Keep fresh counters if file is unreadable
  }
}

let persistTimer: NodeJS.Timeout | null = null;
function scheduleSaveUsageLedger() {
  if (persistTimer) return;
  persistTimer = setTimeout(() => {
    persistTimer = null;
    try {
      const tmp = `${USAGE_FILE}.tmp`;
      fs.writeFileSync(tmp, JSON.stringify(usageLedger, null, 2), "utf8");
      fs.renameSync(tmp, USAGE_FILE);
    } catch {
      // Non-fatal persistence error on read-only fs
    }
  }, 400);
}

loadUsageLedger();

function estimateTokens(text: string): number {
  if (!text) return 0;
  return Math.max(1, Math.ceil(text.length / 4));
}

function recordAiUsage(
  endpoint: keyof typeof usageLedger.byEndpoint,
  model: string,
  inputTokens: number,
  outputTokens: number
): number {
  const isTurbo = model === MODEL_TURBO;
  const cost =
    (inputTokens / 1_000_000) * (isTurbo ? PRICE_PER_1M_INPUT_TURBO : PRICE_PER_1M_INPUT_CHAT) +
    (outputTokens / 1_000_000) * (isTurbo ? PRICE_PER_1M_OUTPUT_TURBO : PRICE_PER_1M_OUTPUT_CHAT);
  usageLedger.totalRequests += 1;
  usageLedger.byEndpoint[endpoint] += 1;
  usageLedger.estimatedInputTokens += inputTokens;
  usageLedger.estimatedOutputTokens += outputTokens;
  usageLedger.estimatedCostUsd += cost;
  scheduleSaveUsageLedger();
  return cost;
}

function getUsageSummary() {
  return {
    totalRequests: usageLedger.totalRequests,
    byEndpoint: { ...usageLedger.byEndpoint },
    estimatedInputTokens: usageLedger.estimatedInputTokens,
    estimatedOutputTokens: usageLedger.estimatedOutputTokens,
    estimatedCostUsd: Number(usageLedger.estimatedCostUsd.toFixed(6)),
    estimatedCostRon: Number((usageLedger.estimatedCostUsd * USD_TO_RON).toFixed(4)),
    rateLimitBlocked: usageLedger.rateLimitBlocked,
    moderationBlocked: usageLedger.moderationBlocked,
    startedAt: usageLedger.startedAt,
    note: "Calcul real din cererile procesate de server (salvat persistent pe disk în .exydus-usage.json).",
  };
}

// --- Sliding-window Rate Limiter ---
const rateBuckets = new Map<string, number[]>();

function createRateLimiter(bucketName: string, maxRequests: number, windowMs: number) {
  return (req: Request, res: Response, next: NextFunction) => {
    const ip =
      (typeof req.headers["x-forwarded-for"] === "string"
        ? req.headers["x-forwarded-for"].split(",")[0].trim()
        : "") ||
      req.socket.remoteAddress ||
      "local";
    const key = `${bucketName}:${ip}`;
    const now = Date.now();
    const recent = (rateBuckets.get(key) || []).filter((ts) => now - ts < windowMs);
    if (recent.length >= maxRequests) {
      const oldest = recent[0] ?? now;
      const retryAfterSec = Math.max(1, Math.ceil((windowMs - (now - oldest)) / 1000));
      usageLedger.rateLimitBlocked += 1;
      scheduleSaveUsageLedger();
      res.setHeader("Retry-After", String(retryAfterSec));
      res.status(429).json({
        error: `Prea multe cereri trimise rapid. Așteaptă ${retryAfterSec}s și încearcă din nou.`,
      });
      return;
    }
    recent.push(now);
    rateBuckets.set(key, recent);
    if (rateBuckets.size > 500) {
      // Periodic cleanup of stale buckets
      for (const [bKey, list] of rateBuckets.entries()) {
        if (list.every((ts) => now - ts >= windowMs)) rateBuckets.delete(bKey);
      }
    }
    next();
  };
}

const aiRateLimit = createRateLimiter("ai", 25, 60_000);
const stripeRateLimit = createRateLimiter("stripe", 10, 60_000);

// --- Lightweight Content Moderation ---
const BLOCKED_PATTERNS: RegExp[] = [
  /\b(how to make a bomb|cum sa fac o bomba|exploziv artizanal)\b/i,
  /\b(child sexual|csam|pedofil)\b/i,
  /\b(ransomware|keylogger|steal passwords|fura parole)\b/i,
  /\b(cum sa ma sinucid|how to commit suicide|metode de sinucidere)\b/i,
];

function checkModeration(text: string): { ok: boolean; reason?: string } {
  if (text.length > 15_000) {
    return {
      ok: false,
      reason: "Textul depășește limita de siguranță (15.000 caractere per mesaj).",
    };
  }
  for (const rx of BLOCKED_PATTERNS) {
    if (rx.test(text)) {
      usageLedger.moderationBlocked += 1;
      scheduleSaveUsageLedger();
      return {
        ok: false,
        reason: "Cererea a fost blocată de filtrul de siguranță și moderare EXYDUS.",
      };
    }
  }
  return { ok: true };
}

// --- Stripe Test Mode Guard (strictly rejects sk_live_) ---
const PLAN_PRICES_RON: Record<string, { name: string; amountBani: number }> = {
  plus: { name: "EXYDUS Plus (Lunar · Test)", amountBani: 2000 },
  premium: { name: "EXYDUS Premium (Lunar · Test)", amountBani: 5000 },
  ultra: { name: "EXYDUS Ultra (Lunar · Test)", amountBani: 13200 },
};

function getStripeTestConfig(): {
  configured: boolean;
  key?: string;
  warning?: string;
} {
  const raw = (process.env.STRIPE_SECRET_KEY || "").trim();
  if (!raw) {
    return { configured: false };
  }
  if (raw.startsWith("sk_live_") || raw.startsWith("rk_live_")) {
    return {
      configured: false,
      warning:
        "Cheia STRIPE_SECRET_KEY detectată este de tip LIVE. EXYDUS blochează plățile reale — folosește doar o cheie sk_test_... sau rk_test_...",
    };
  }
  if (!raw.startsWith("sk_test_") && !raw.startsWith("rk_test_")) {
    return {
      configured: false,
      warning:
        "Cheia STRIPE_SECRET_KEY nu începe cu sk_test_ sau rk_test_. Setează o cheie validă de Test Mode.",
    };
  }
  return { configured: true, key: raw };
}

function sanitizeSvg(raw: string): string {
  let svg = (raw || "").trim();
  const match = svg.match(/<svg[\s\S]*?<\/svg>/i);
  if (match) {
    svg = match[0];
  } else {
    return "";
  }
  svg = svg
    .replace(/<script[\s\S]*?<\/script>/gi, "")
    .replace(/<foreignObject[\s\S]*?<\/foreignObject>/gi, "")
    .replace(/<iframe[\s\S]*?<\/iframe>/gi, "")
    .replace(/<object[\s\S]*?<\/object>/gi, "")
    .replace(/<embed[\s\S]*?>/gi, "")
    .replace(/\son[a-z]+\s*=\s*(?:"[^"]*"|'[^']*'|[^\s>]+)/gi, "")
    .replace(/(?:href|xlink:href)\s*=\s*(?:"\s*javascript:[^"]*"|'\s*javascript:[^']*')/gi, "");
  return svg;
}

function getApiErrorMessage(err: unknown): { status: number; message: string } {
  const raw = err instanceof Error ? err.message : String(err);
  if (raw.includes("API_KEY_INVALID") || raw.includes("403") || raw.includes("PERMISSION_DENIED")) {
    return {
      status: 403,
      message: "Cheia API nu este disponibilă sau nu are permisiuni. Verifică setările cheii în panoul Settings > Secrets.",
    };
  }
  if (raw.includes("429") || raw.includes("RESOURCE_EXHAUSTED")) {
    return {
      status: 429,
      message: "Limita de cereri a fost atinsă temporar. Încearcă din nou peste câteva secunde.",
    };
  }
  return {
    status: 500,
    message: raw || "A apărut o eroare neașteptată la comunicarea cu serviciul Exydus.",
  };
}

function isValidMode(value: unknown): value is ChatMode {
  return (
    value === "spatial" ||
    value === "search" ||
    value === "code" ||
    value === "ideas" ||
    value === "vision"
  );
}

function isValidLanguage(value: unknown): value is LanguageCode {
  return (
    value === "auto" ||
    value === "ro" ||
    value === "en" ||
    value === "fr" ||
    value === "de" ||
    value === "es" ||
    value === "it"
  );
}

const app = express();
app.set("trust proxy", 1);
app.use(express.json({ limit: "15mb" }));

// Security headers baseline
app.use((_req: Request, res: Response, next: NextFunction) => {
  res.setHeader("X-Content-Type-Options", "nosniff");
  res.setHeader("Referrer-Policy", "strict-origin-when-cross-origin");
  next();
});

// Health check
app.get("/api/health", (_req: Request, res: Response) => {
  res.json({ ok: true, name: "Exydus", version: APP_VERSION });
});

// Real platform & AI usage status
app.get("/api/status", (_req: Request, res: Response) => {
  const stripe = getStripeTestConfig();
  res.json({
    ok: true,
    name: "Exydus",
    version: APP_VERSION,
    uptimeSec: Math.round(process.uptime()),
    geminiConfigured: Boolean(process.env.GEMINI_API_KEY),
    stripeMode: "test",
    stripeTestConfigured: stripe.configured,
    stripeWarning: stripe.warning,
    aiUsage: getUsageSummary(),
  });
});

// Stripe Test Mode status & Checkout Session
app.get("/api/stripe/status", (_req: Request, res: Response) => {
  const stripe = getStripeTestConfig();
  res.json({
    configured: stripe.configured,
    mode: "test",
    warning: stripe.warning,
    plans: Object.entries(PLAN_PRICES_RON).map(([id, p]) => ({
      id,
      name: p.name,
      priceRon: p.amountBani / 100,
    })),
  });
});

app.post("/api/stripe/create-checkout-session", stripeRateLimit, async (req: Request, res: Response) => {
  const stripe = getStripeTestConfig();
  if (!stripe.configured || !stripe.key) {
    res.status(503).json({
      configured: false,
      mode: "test",
      error:
        stripe.warning ||
        "Stripe Test Mode nu este configurat încă. Adaugă STRIPE_SECRET_KEY=sk_test_... în Settings > Secrets pentru a activa sesiunile de test.",
    });
    return;
  }

  const { planId, customerEmail, discountPercent, promoCode, returnUrl } = req.body ?? {};
  const plan = typeof planId === "string" ? PLAN_PRICES_RON[planId] : undefined;
  if (!plan) {
    res.status(400).json({ error: "Plan invalid. Alege Plus, Premium sau Ultra." });
    return;
  }

  const safeDiscount =
    typeof discountPercent === "number" && Number.isFinite(discountPercent)
      ? Math.min(99, Math.max(0, Math.round(discountPercent)))
      : 0;
  const finalAmountBani = Math.max(250, Math.round(plan.amountBani * (1 - safeDiscount / 100)));

  let safeOrigin = `http://localhost:${PORT}`;
  if (typeof returnUrl === "string") {
    try {
      const parsed = new URL(returnUrl);
      if (parsed.protocol === "https:" || parsed.protocol === "http:") {
        safeOrigin = parsed.origin;
      }
    } catch {
      // Keep default origin
    }
  }

  const params = new URLSearchParams();
  params.set("mode", "payment");
  params.set("success_url", `${safeOrigin}/?stripe_status=success&plan=${encodeURIComponent(planId)}`);
  params.set("cancel_url", `${safeOrigin}/?stripe_status=cancel`);
  params.set("line_items[0][price_data][currency]", "ron");
  params.set("line_items[0][price_data][unit_amount]", String(finalAmountBani));
  params.set(
    "line_items[0][price_data][product_data][name]",
    safeDiscount > 0 && typeof promoCode === "string" && promoCode
      ? `${plan.name} (-${safeDiscount}% ${promoCode.slice(0, 24)})`
      : plan.name
  );
  params.set("line_items[0][quantity]", "1");
  params.set("metadata[planId]", planId);
  params.set("metadata[mode]", "test");
  if (typeof customerEmail === "string" && customerEmail.includes("@")) {
    params.set("customer_email", customerEmail.slice(0, 180));
  }

  try {
    const response = await fetch("https://api.stripe.com/v1/checkout/sessions", {
      method: "POST",
      headers: {
        Authorization: `Bearer ${stripe.key}`,
        "Content-Type": "application/x-www-form-urlencoded",
      },
      body: params.toString(),
    });
    const data = (await response.json()) as { id?: string; url?: string; error?: { message?: string } };
    if (!response.ok || !data.url) {
      res.status(502).json({
        error: data.error?.message || "Stripe Test Mode a refuzat crearea sesiunii.",
      });
      return;
    }
    res.json({
      configured: true,
      mode: "test",
      sessionId: data.id,
      url: data.url,
      amountRon: finalAmountBani / 100,
    });
  } catch (err) {
    res.status(500).json({
      error: err instanceof Error ? err.message : "Eroare la conectarea cu Stripe Test Mode.",
    });
  }
});

// --- 6-Digit Email Verification Code (real Resend email if RESEND_API_KEY is set; honest test-mode otherwise) ---
const otpRateLimit = createRateLimiter("otp", 8, 60_000);
interface OtpRecord {
  salt: string;
  hashHex: string;
  expiresAt: number;
  attempts: number;
  deliveryMode: "email" | "test";
}
const otpStore = new Map<string, OtpRecord>();

function hashOtpCode(code: string, salt: string): string {
  return crypto.createHash("sha256").update(`${salt}:${code}`).digest("hex");
}

app.post("/api/auth/send-code", otpRateLimit, async (req: Request, res: Response) => {
  const rawEmail = typeof req.body?.email === "string" ? req.body.email.trim().toLowerCase() : "";
  const purpose = req.body?.purpose === "verify" ? "verify" : "reset";
  if (!rawEmail || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(rawEmail) || rawEmail.length > 180) {
    res.status(400).json({ error: "Introdu o adresă de email validă." });
    return;
  }

  const code = String(crypto.randomInt(100000, 1000000));
  const salt = crypto.randomBytes(16).toString("hex");
  const hashHex = hashOtpCode(code, salt);
  const expiresAt = Date.now() + 5 * 60_000;

  const resendKey = (process.env.RESEND_API_KEY || "").trim();
  const fromEmail = (process.env.RESEND_FROM_EMAIL || "EXYDUS <onboarding@resend.dev>").trim();

  if (resendKey) {
    try {
      const subject =
        purpose === "verify"
          ? `Codul tău de verificare EXYDUS: ${code}`
          : `Codul de resetare parolă EXYDUS: ${code}`;
      const resp = await fetch("https://api.resend.com/emails", {
        method: "POST",
        headers: {
          Authorization: `Bearer ${resendKey}`,
          "Content-Type": "application/json",
        },
        body: JSON.stringify({
          from: fromEmail,
          to: [rawEmail],
          subject,
          html: `<div style="font-family:system-ui,sans-serif;max-width:440px;margin:0 auto;padding:24px;background:#050506;color:#f4f4f6;border-radius:16px;"><h2 style="margin:0 0 8px;">EXYDUS</h2><p style="color:#a1a1aa;font-size:14px;">Folosește codul de mai jos pentru confirmare (expiră în 5 minute):</p><div style="font-family:monospace;font-size:32px;letter-spacing:8px;font-weight:700;padding:18px;background:#121216;border-radius:12px;text-align:center;margin:20px 0;">${code}</div><p style="color:#71717a;font-size:12px;">Dacă nu ai solicitat acest cod, ignoră mesajul.</p></div>`,
        }),
      });
      if (!resp.ok) {
        const errBody = await resp.text().catch(() => "");
        res.status(502).json({
          error: `Serviciul de email a refuzat trimiterea. (${errBody.slice(0, 120)})`,
        });
        return;
      }
      otpStore.set(rawEmail, { salt, hashHex, expiresAt, attempts: 0, deliveryMode: "email" });
      res.json({ ok: true, deliveryMode: "email", expiresInSec: 300 });
      return;
    } catch {
      res.status(502).json({ error: "Eroare la conectarea cu serviciul de email." });
      return;
    }
  }

  // Cleanup stale OTP records
  const now = Date.now();
  for (const [k, v] of otpStore.entries()) {
    if (v.expiresAt < now) otpStore.delete(k);
  }
  otpStore.set(rawEmail, { salt, hashHex, expiresAt, attempts: 0, deliveryMode: "test" });
  res.json({
    ok: true,
    deliveryMode: "test",
    testCode: code,
    expiresInSec: 300,
    note: "Mod test activ (RESEND_API_KEY nu este setat). Adaugă RESEND_API_KEY în Settings > Secrets pentru trimitere reală pe email.",
  });
});

app.post("/api/auth/verify-code", otpRateLimit, (req: Request, res: Response) => {
  const rawEmail = typeof req.body?.email === "string" ? req.body.email.trim().toLowerCase() : "";
  const rawCode = typeof req.body?.code === "string" ? req.body.code.replace(/\D/g, "") : "";
  if (!rawEmail || rawCode.length !== 6) {
    res.status(400).json({ ok: false, verified: false, error: "Introdu toate cele 6 cifre ale codului." });
    return;
  }

  const record = otpStore.get(rawEmail);
  if (!record || record.expiresAt < Date.now()) {
    otpStore.delete(rawEmail);
    res.status(400).json({ ok: false, verified: false, error: "Codul a expirat. Retrimite un cod nou." });
    return;
  }

  if (record.attempts >= 5) {
    otpStore.delete(rawEmail);
    res.status(429).json({ ok: false, verified: false, error: "Prea multe încercări greșite. Cere un cod nou." });
    return;
  }

  const candidateHex = hashOtpCode(rawCode, record.salt);
  const a = Buffer.from(candidateHex, "hex");
  const b = Buffer.from(record.hashHex, "hex");
  const matched = a.length === b.length && crypto.timingSafeEqual(a, b);

  if (!matched) {
    record.attempts += 1;
    res.status(400).json({
      ok: false,
      verified: false,
      error: "Codul introdus nu este corect.",
      attemptsLeft: Math.max(0, 5 - record.attempts),
    });
    return;
  }

  const deliveryMode = record.deliveryMode;
  otpStore.delete(rawEmail);
  res.json({ ok: true, verified: true, deliveryMode });
});

// 1. Streaming Space Chatbot (multi-language + image + PDF/text documents)
app.post("/api/chat", aiRateLimit, async (req: Request, res: Response) => {
  const {
    message,
    history,
    mode: rawMode,
    language: rawLanguage,
    useSearch,
    thinkingLevel,
    imageData,
    imageMimeType,
    documentData,
    documentMimeType,
    documentName,
  } = req.body ?? {};

  const mode: ChatMode = isValidMode(rawMode) ? rawMode : "spatial";
  const language: LanguageCode = isValidLanguage(rawLanguage) ? rawLanguage : "auto";
  const promptText = typeof message === "string" ? message.trim() : "";

  if (!promptText && !imageData && !documentData) {
    res.status(400).json({ error: "Mesajul nu poate fi gol." });
    return;
  }

  const modCheck = checkModeration(promptText);
  if (!modCheck.ok) {
    res.status(400).json({ error: modCheck.reason });
    return;
  }

  if (!process.env.GEMINI_API_KEY) {
    res.status(503).json({
      error: "Cheia API lipsește din mediul serverului. Verifică panoul Settings > Secrets.",
    });
    return;
  }

  res.setHeader("Content-Type", "text/event-stream; charset=utf-8");
  res.setHeader("Cache-Control", "no-cache, no-transform");
  res.setHeader("Connection", "keep-alive");
  res.setHeader("X-Accel-Buffering", "no");
  res.flushHeaders?.();

  const sendEvent = (payload: Record<string, unknown>) => {
    if (!res.writableEnded) {
      res.write(`data: ${JSON.stringify(payload)}\n\n`);
    }
  };

  try {
    const safeHistory = Array.isArray(history) ? history.slice(-8) : [];
    const inputSteps: Array<Record<string, unknown>> = [];
    let inputCharCount = 0;

    for (const item of safeHistory) {
      if (!item || typeof item !== "object") continue;
      const role = item.role === "assistant" ? "model_output" : "user_input";
      const text = typeof item.text === "string" ? item.text.trim() : "";
      if (!text) continue;
      inputCharCount += text.length;
      inputSteps.push({
        type: role,
        content: [{ type: "text", text }],
      });
    }

    const userContent: Array<Record<string, unknown>> = [];

    // Image attachment
    if (
      typeof imageData === "string" &&
      imageData.length > 0 &&
      typeof imageMimeType === "string" &&
      imageMimeType.startsWith("image/")
    ) {
      const cleanedBase64 = imageData.includes(",") ? imageData.split(",")[1] : imageData;
      inputCharCount += 1000;
      userContent.push({
        type: "image",
        mime_type: imageMimeType,
        data: cleanedBase64,
      });
    }

    // Document attachment (PDF as native document, text/md/csv/json decoded as UTF-8)
    if (typeof documentData === "string" && documentData.length > 0) {
      const mime = typeof documentMimeType === "string" ? documentMimeType : "";
      const safeDocName =
        typeof documentName === "string" ? documentName.slice(0, 80) : "document";
      const cleanedBase64 = documentData.includes(",")
        ? documentData.split(",")[1]
        : documentData;

      if (mime === "application/pdf" || safeDocName.toLowerCase().endsWith(".pdf")) {
        inputCharCount += Math.min(8000, Math.round(cleanedBase64.length / 20));
        userContent.push({
          type: "document",
          mime_type: "application/pdf",
          data: cleanedBase64,
        });
      } else {
        try {
          const decodedText = Buffer.from(cleanedBase64, "base64")
            .toString("utf8")
            .slice(0, 60_000);
          inputCharCount += decodedText.length;
          userContent.push({
            type: "text",
            text: `Document atașat (${safeDocName}):\n\n${decodedText}`,
          });
        } catch {
          // Ignore malformed document buffer
        }
      }
    }

    const finalPromptText =
      promptText ||
      (documentData
        ? "Analizează și rezumă clar acest document."
        : "Analizează această imagine în detaliu.");
    inputCharCount += finalPromptText.length;

    userContent.push({
      type: "text",
      text: finalPromptText,
    });

    inputSteps.push({
      type: "user_input",
      content: userContent,
    });

    const allowedThinking =
      thinkingLevel === "minimal" ||
      thinkingLevel === "low" ||
      thinkingLevel === "medium" ||
      thinkingLevel === "high"
        ? thinkingLevel
        : "minimal";

    const shouldSearch = Boolean(useSearch) || mode === "search";
    const selectedModel = allowedThinking === "minimal" && !shouldSearch ? MODEL_TURBO : MODEL_CHAT;

    const systemInstruction = `${MODE_INSTRUCTIONS[mode]} ${LANGUAGE_GUIDANCE[language]}`;

    const requestBody: Record<string, unknown> = {
      model: selectedModel,
      input: inputSteps,
      system_instruction: systemInstruction,
      generation_config: {
        thinking_level: allowedThinking,
      },
      stream: true,
      store: false,
    };

    if (shouldSearch) {
      requestBody.tools = [{ type: "google_search" }];
    }

    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    const stream = await ai.interactions.create(requestBody as any);
    const sourcesMap = new Map<string, { url: string; title?: string }>();
    let outputCharCount = 0;

    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    for await (const event of stream as any) {
      if (event.event_type === "step.delta" && event.delta?.type === "text" && event.delta.text) {
        outputCharCount += event.delta.text.length;
        sendEvent({ type: "delta", text: event.delta.text });
      } else if (event.event_type === "step.delta" && event.delta?.type === "thought_summary") {
        // Skip internal reasoning blocks in main reply text
      } else if (event.event_type === "step.stop" && event.step?.type === "model_output") {
        for (const block of event.step.content ?? []) {
          if (block.type === "text" && Array.isArray(block.annotations)) {
            for (const ann of block.annotations) {
              if (ann?.type === "url_citation" && ann.url && !sourcesMap.has(ann.url)) {
                sourcesMap.set(ann.url, { url: ann.url, title: ann.title });
              }
            }
          }
        }
      } else if (event.event_type === "interaction.completed" && Array.isArray(event.interaction?.steps)) {
        for (const step of event.interaction.steps) {
          if (step.type === "model_output") {
            for (const block of step.content ?? []) {
              if (block.type === "text" && Array.isArray(block.annotations)) {
                for (const ann of block.annotations) {
                  if (ann?.type === "url_citation" && ann.url && !sourcesMap.has(ann.url)) {
                    sourcesMap.set(ann.url, { url: ann.url, title: ann.title });
                  }
                }
              }
            }
          }
        }
      }
    }

    const inputTokens = Math.max(1, Math.ceil(inputCharCount / 4));
    const outputTokens = Math.max(1, Math.ceil(outputCharCount / 4));
    const costUsd = recordAiUsage("chat", selectedModel, inputTokens, outputTokens);

    if (sourcesMap.size > 0) {
      sendEvent({ type: "sources", sources: Array.from(sourcesMap.values()) });
    }
    sendEvent({
      type: "usage",
      inputTokens,
      outputTokens,
      estimatedCostUsd: Number(costUsd.toFixed(6)),
    });
    sendEvent({ type: "done" });
    res.end();
  } catch (err) {
    const info = getApiErrorMessage(err);
    sendEvent({ type: "error", message: info.message });
    res.end();
  }
});

// 2. AI Layered Monochrome SVG Image Generator (free-tier gemini-helium)
app.post("/api/svg-art", aiRateLimit, async (req: Request, res: Response) => {
  const { prompt, stylePreset, paletteMode, aspectRatio } = req.body ?? {};
  const cleanPrompt = typeof prompt === "string" ? prompt.trim() : "";
  if (!cleanPrompt) {
    res.status(400).json({ error: "Descrie imaginea pe care dorești să o creezi." });
    return;
  }

  const modCheck = checkModeration(cleanPrompt);
  if (!modCheck.ok) {
    res.status(400).json({ error: modCheck.reason });
    return;
  }

  const ratio = aspectRatio === "16:9" ? "16:9" : aspectRatio === "3:4" ? "3:4" : "1:1";
  const viewBox =
    ratio === "16:9" ? "0 0 1280 720" : ratio === "3:4" ? "0 0 768 1024" : "0 0 1000 1000";

  const paletteGuide =
    paletteMode === "light"
      ? "Fundal alb/fildeș (#FAFAFA - #F1F1F3), forme negru pur (#09090B), griuri arhitecturale (#27272A, #52525B, #A1A1AA, #D4D4D8)."
      : paletteMode === "silver"
        ? "Fundal antracit cosmic (#0B0D10), accente argintii și titan (#E5E7EB, #9CA3AF, #4B5563, #F9FAFB) cu gradiente radiale fine."
        : "Fundal negru obsidian pur (#050506), forme alb pur (#F5F5F7), griuri monocrome de contrast înalt (#18181B, #3F3F46, #A1A1AA, #E4E4E7).";

  try {
    const interaction = await ai.interactions.create({
      model: MODEL_CHAT,
      system_instruction: [
        "Ești un director de artă grafică și maestru în compoziții SVG minimaliste, astronomice și editoriale.",
        "Generează un SVG artistic, rafinat, bogat în straturi geometrice, gradiente radiale/liniare, filtre discrete (blur pentru halouri/coroană solară), linii fine orbitale, texturi de stele/puncte și siluete precise.",
        "NU folosi taguri <script>, <foreignObject>, <iframe> sau imagini externe.",
        "Include viewBox exact cerut și xmlns='http://www.w3.org/2000/svg'.",
        "Asigură-te că SVG-ul arată ca un poster de galerie de artă monocrom, cu contrast puternic și compoziție echilibrată.",
        "Scrie titlul, descrierea și etichetele în limba română.",
      ].join(" "),
      input: [
        `Subiect imagine: ${cleanPrompt}`,
        `Stil vizual: ${typeof stylePreset === "string" ? stylePreset : "Astronomie minimalistă & contrast înalt"}`,
        `Paletă: ${paletteGuide}`,
        `Dimensiune viewBox obligatorie: ${viewBox}`,
        "Creează opera SVG completă și un prompt fotorealist asociat.",
      ].join("\n"),
      generation_config: { thinking_level: "minimal" },
      response_format: {
        type: "text",
        mime_type: "application/json",
        schema: {
          type: "object",
          properties: {
            title: { type: "string", description: "Titlu scurt editorial (2-4 cuvinte)" },
            caption: { type: "string", description: "Descriere artistică scurtă (1 propoziție)" },
            svg: { type: "string", description: "Cod SVG complet valid cu viewBox cerut" },
            photoPrompt: { type: "string", description: "Prompt fotorealist detaliat bazat pe aceeași idee" },
            tags: {
              type: "array",
              items: { type: "string" },
              description: "3 cuvinte cheie scurte",
            },
          },
          required: ["title", "caption", "svg", "photoPrompt", "tags"],
        },
      },
      store: false,
    });

    const rawOutput = interaction.output_text?.trim() || "{}";
    recordAiUsage("svgArt", MODEL_CHAT, estimateTokens(cleanPrompt) + 250, estimateTokens(rawOutput));

    const parsed = JSON.parse(rawOutput);
    const safeSvg = sanitizeSvg(parsed.svg);
    if (!safeSvg) {
      res.status(502).json({ error: "Nu am putut genera grafica SVG. Încearcă o descriere mai clară." });
      return;
    }

    res.json({
      title: parsed.title || cleanPrompt.slice(0, 36),
      caption: parsed.caption || "",
      svg: safeSvg,
      photoPrompt: parsed.photoPrompt || cleanPrompt,
      tags: Array.isArray(parsed.tags) ? parsed.tags.slice(0, 4) : [],
      aspectRatio: ratio,
    });
  } catch (err) {
    const info = getApiErrorMessage(err);
    res.status(info.status).json({ error: info.message });
  }
});

// 3. AI Video Director for real-time Canvas WebM Video Studio
app.post("/api/video-director", aiRateLimit, async (req: Request, res: Response) => {
  const { prompt, aspectRatio, durationSec } = req.body ?? {};
  const cleanPrompt = typeof prompt === "string" ? prompt.trim() : "";
  if (!cleanPrompt) {
    res.status(400).json({ error: "Descrie scena video pe care dorești să o regizezi." });
    return;
  }

  const modCheck = checkModeration(cleanPrompt);
  if (!modCheck.ok) {
    res.status(400).json({ error: modCheck.reason });
    return;
  }

  try {
    const interaction = await ai.interactions.create({
      model: MODEL_TURBO,
      system_instruction: [
        "Ești regizorul creativ Exydus pentru un studio video procedural monocrom (negru și alb, stil spațial cosmic).",
        "Alege cel mai potrivit motor de animație dintre: 'warp', 'blackhole', 'galaxy', 'waves', 'orbit', 'aurora'.",
        "Reglează parametrii numerici cu gust cinematografic: speed (0.4-2.4), density (0.5-1.8), contrast (0.7-1.4), symmetry (2-12).",
        "Scrie un titlu scurt, un subtitlu catchy, un scurt text de narare cu personalitate și un storyboard în 3 cadre în limba română (cu un strop de umor și emoji-uri potrivite în descrieri).",
      ].join(" "),
      input: [
        `Concept video: ${cleanPrompt}`,
        `Format: ${aspectRatio === "9:16" ? "9:16" : aspectRatio === "1:1" ? "1:1" : "16:9"}`,
        `Durată țintă: ${Number(durationSec) || 6} secunde`,
      ].join("\n"),
      generation_config: { thinking_level: "minimal" },
      response_format: {
        type: "text",
        mime_type: "application/json",
        schema: {
          type: "object",
          properties: {
            title: { type: "string" },
            subtitle: { type: "string" },
            engine: {
              type: "string",
              enum: ["warp", "blackhole", "galaxy", "waves", "orbit", "aurora"],
            },
            speed: { type: "number" },
            density: { type: "number" },
            contrast: { type: "number" },
            symmetry: { type: "number" },
            inverted: { type: "boolean" },
            showOverlayText: { type: "boolean" },
            voiceoverScript: { type: "string" },
            scenes: {
              type: "array",
              items: {
                type: "object",
                properties: {
                  timeRange: { type: "string" },
                  description: { type: "string" },
                  cameraMove: { type: "string" },
                },
                required: ["timeRange", "description", "cameraMove"],
              },
            },
          },
          required: [
            "title",
            "subtitle",
            "engine",
            "speed",
            "density",
            "contrast",
            "symmetry",
            "inverted",
            "showOverlayText",
            "voiceoverScript",
            "scenes",
          ],
        },
      },
      store: false,
    });

    const rawOutput = interaction.output_text?.trim() || "{}";
    recordAiUsage("videoDirector", MODEL_TURBO, estimateTokens(cleanPrompt) + 180, estimateTokens(rawOutput));

    const parsed = JSON.parse(rawOutput);
    const validEngines = new Set(["warp", "blackhole", "galaxy", "waves", "orbit", "aurora"]);
    const engine = validEngines.has(parsed.engine) ? parsed.engine : "galaxy";

    res.json({
      title: String(parsed.title || "Secvență Cosmică").slice(0, 48),
      subtitle: String(parsed.subtitle || cleanPrompt).slice(0, 96),
      engine,
      speed: Math.min(2.5, Math.max(0.3, Number(parsed.speed) || 1.0)),
      density: Math.min(2.0, Math.max(0.4, Number(parsed.density) || 1.0)),
      contrast: Math.min(1.5, Math.max(0.6, Number(parsed.contrast) || 1.0)),
      symmetry: Math.min(12, Math.max(2, Math.round(Number(parsed.symmetry) || 6))),
      inverted: Boolean(parsed.inverted),
      showOverlayText: parsed.showOverlayText !== false,
      voiceoverScript: String(parsed.voiceoverScript || ""),
      scenes: Array.isArray(parsed.scenes) ? parsed.scenes.slice(0, 4) : [],
    });
  } catch (err) {
    const info = getApiErrorMessage(err);
    res.status(info.status).json({ error: info.message });
  }
});

// 4. Multi-creation Prompt & Idea Pack Generator
app.post("/api/prompt-pack", aiRateLimit, async (req: Request, res: Response) => {
  const { topic, category } = req.body ?? {};
  const cleanTopic = typeof topic === "string" ? topic.trim() : "";
  if (!cleanTopic) {
    res.status(400).json({ error: "Introdu o temă pentru pachetul de creații." });
    return;
  }

  const modCheck = checkModeration(cleanTopic);
  if (!modCheck.ok) {
    res.status(400).json({ error: modCheck.reason });
    return;
  }

  try {
    const interaction = await ai.interactions.create({
      model: MODEL_TURBO,
      system_instruction: [
        "Ești curatorul Exydus 🚀. Creează un pachet coerent, super inventiv și jucăuș de 4 elemente creative gata de salvat în colecție.",
        "Scrie totul în limba română, rapid, memorabil, cu umor fin și emoji-uri expresive.",
      ].join(" "),
      input: `Temă: ${cleanTopic}\nTip pachet: ${typeof category === "string" ? category : "mixt (foto, video, idei, text)"}`,
      generation_config: { thinking_level: "minimal" },
      response_format: {
        type: "text",
        mime_type: "application/json",
        schema: {
          type: "object",
          properties: {
            packTitle: { type: "string" },
            items: {
              type: "array",
              items: {
                type: "object",
                properties: {
                  title: { type: "string" },
                  kind: { type: "string", enum: ["foto", "video", "idee", "cod"] },
                  content: { type: "string" },
                },
                required: ["title", "kind", "content"],
              },
            },
          },
          required: ["packTitle", "items"],
        },
      },
      store: false,
    });

    const rawOutput = interaction.output_text?.trim() || "{}";
    recordAiUsage("promptPack", MODEL_TURBO, estimateTokens(cleanTopic) + 120, estimateTokens(rawOutput));

    const parsed = JSON.parse(rawOutput);
    res.json({
      packTitle: parsed.packTitle || cleanTopic,
      items: Array.isArray(parsed.items) ? parsed.items.slice(0, 4) : [],
    });
  } catch (err) {
    const info = getApiErrorMessage(err);
    res.status(info.status).json({ error: info.message });
  }
});

async function startServer() {
  if (!isProduction) {
    process.env.DISABLE_HMR = "true";
    app.get("/@vite/client", (_req: Request, res: Response) => {
      res.type("application/javascript").send(`
const sheetsMap = new Map();
export function updateStyle(id, content) {
  let style = sheetsMap.get(id);
  if (!style) {
    style = document.createElement("style");
    style.setAttribute("type", "text/css");
    style.setAttribute("data-vite-dev-id", id);
    document.head.appendChild(style);
    sheetsMap.set(id, style);
  }
  if (style.textContent !== content) {
    style.textContent = content;
  }
}
export function removeStyle(id) {
  const style = sheetsMap.get(id);
  if (style) {
    document.head.removeChild(style);
    sheetsMap.delete(id);
  }
}
export function createHotContext() {
  return {
    data: {},
    accept() {},
    acceptExports() {},
    dispose() {},
    prune() {},
    invalidate() {},
    decline() {},
    on() {},
    off() {},
    send() {},
  };
}
export function injectQuery(url, queryToInject) {
  if (url[0] !== "." && url[0] !== "/") return url;
  const pathname = url.replace(/[?#].*$/, "");
  const { search, hash } = new URL(url, "http://vite.dev");
  return pathname + "?" + queryToInject + (search ? "&" + search.slice(1) : "") + (hash || "");
}
export class ErrorOverlay extends HTMLElement {}
`);
    });
    const { createServer: createViteServer } = await import("vite");
    const vite = await createViteServer({
      server: {
        middlewareMode: true,
        hmr: false,
        ws: false,
      },
      appType: "spa",
    });
    app.use(vite.middlewares);
  } else {
    const distDir = path.resolve(__dirname, "dist");
    app.use(express.static(distDir));
    app.get("*", (_req: Request, res: Response) => {
      const indexHtml = path.join(distDir, "index.html");
      if (fs.existsSync(indexHtml)) {
        res.sendFile(indexHtml);
      } else {
        res.status(404).send("Build missing. Run npm run build.");
      }
    });
  }

  app.listen(PORT, "0.0.0.0", () => {
    console.log(`Exydus server v${APP_VERSION} running on http://localhost:${PORT}`);
  });
}

startServer().catch((err) => {
  console.error("Failed to start server:", err);
  process.exit(1);
});

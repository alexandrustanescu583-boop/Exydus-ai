import { useCallback, useEffect, useRef, useState } from "react";
import {
  BookmarkPlus,
  Check,
  Download,
  Pause,
  Play,
  RotateCcw,
  Snowflake,
  Volume2,
  VolumeX,
  Circle,
} from "lucide-react";
import type { CollectionItem } from "../types";

interface TikTokAdStudioProps {
  onAddToCollection: (item: CollectionItem) => void;
  onVideoGenerated?: () => void;
}

interface AdConfig {
  brandName: string;
  hookTop: string;
  hookBottom: string;
  tagline: string;
  demoPrompt: string;
  ctaTitle: string;
  handle: string;
  theme: "dark" | "light";
  includeAudio: boolean;
  christmasEdition: boolean;
}

const DEFAULT_AD: AdConfig = {
  brandName: "EXYDUS",
  hookTop: "Nu ai nevoie de",
  hookBottom: "alt AI.",
  tagline: "Studio spațial AI. În română.",
  demoPrompt: "Creează o ilustrație cosmică și un clip 9:16",
  ctaTitle: "Încearcă gratuit acum",
  handle: "exydus.ai.studio",
  theme: "dark",
  includeAudio: true,
  christmasEdition: true,
};

const WIDTH = 1080;
const HEIGHT = 1920;
const DURATION_SEC = 12;

const FEATURE_BEATS = [
  { label: "CHAT & WEB", sub: "Răspunsuri rapide, surse reale" },
  { label: "SVG & PNG", sub: "Grafică vectorială monocromă" },
  { label: "VIDEO 9:16", sub: "Animații cosmice gata de export" },
  { label: "COD & COLECȚIE", sub: "Salvează și organizează tot" },
];

// Deterministic seeded stars so the loop & export are identical and flicker-free
const STARS = Array.from({ length: 140 }, (_, i) => {
  const s1 = Math.sin(i * 12.9898) * 43758.5453;
  const s2 = Math.sin(i * 78.233) * 19341.1234;
  const s3 = Math.sin(i * 39.425) * 28491.7712;
  const r1 = s1 - Math.floor(s1);
  const r2 = s2 - Math.floor(s2);
  const r3 = s3 - Math.floor(s3);
  return {
    angle: r1 * Math.PI * 2,
    radius: 0.08 + r2 * 0.92,
    size: 1.2 + r3 * 2.8,
    alpha: 0.2 + r3 * 0.65,
    speed: 0.35 + r2 * 1.15,
  };
});

function clamp01(v: number): number {
  return v < 0 ? 0 : v > 1 ? 1 : v;
}

function easeOutCubic(t: number): number {
  const c = clamp01(t);
  return 1 - Math.pow(1 - c, 3);
}

function easeInOutQuart(t: number): number {
  const c = clamp01(t);
  return c < 0.5 ? 8 * c * c * c * c : 1 - Math.pow(-2 * c + 2, 4) / 2;
}

function easeOutExpo(t: number): number {
  const c = clamp01(t);
  return c === 1 ? 1 : 1 - Math.pow(2, -10 * c);
}

function drawRoundedRect(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  w: number,
  h: number,
  r: number
) {
  const rr = Math.min(r, w / 2, h / 2);
  ctx.beginPath();
  ctx.moveTo(x + rr, y);
  ctx.arcTo(x + w, y, x + w, y + h, rr);
  ctx.arcTo(x + w, y + h, x, y + h, rr);
  ctx.arcTo(x, y + h, x, y, rr);
  ctx.arcTo(x, y, x + w, y, rr);
  ctx.closePath();
}

function wrapTextLines(
  ctx: CanvasRenderingContext2D,
  text: string,
  maxWidth: number,
  maxLines: number
): string[] {
  const words = text.split(/\s+/).filter(Boolean);
  const lines: string[] = [];
  let current = "";
  for (const word of words) {
    const candidate = current ? `${current} ${word}` : word;
    if (ctx.measureText(candidate).width <= maxWidth) {
      current = candidate;
    } else {
      if (current) lines.push(current);
      current = word;
      if (lines.length >= maxLines - 1) break;
    }
  }
  if (current) lines.push(current);
  return lines.slice(0, maxLines);
}

function drawExydusMark(
  ctx: CanvasRenderingContext2D,
  cx: number,
  cy: number,
  size: number,
  color: string,
  rotationRad: number,
  ringProgress: number,
  glowAlpha: number
) {
  const unit = size / 32;
  ctx.save();
  ctx.translate(cx, cy);
  ctx.strokeStyle = color;
  ctx.fillStyle = color;
  ctx.lineCap = "round";

  if (glowAlpha > 0.01) {
    const glow = ctx.createRadialGradient(0, 0, size * 0.05, 0, 0, size * 0.95);
    glow.addColorStop(0, `rgba(${color === "#ffffff" ? "255,255,255" : "10,10,10"},${glowAlpha * 0.28})`);
    glow.addColorStop(1, "rgba(0,0,0,0)");
    ctx.fillStyle = glow;
    ctx.beginPath();
    ctx.arc(0, 0, size * 0.95, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = color;
  }

  // Outer circle
  ctx.lineWidth = Math.max(2, 1.55 * unit);
  ctx.beginPath();
  ctx.arc(0, 0, 11.5 * unit, -Math.PI / 2, -Math.PI / 2 + Math.PI * 2 * clamp01(ringProgress));
  ctx.stroke();

  // Tilted orbital ellipse
  ctx.save();
  ctx.rotate((-32 * Math.PI) / 180 + rotationRad);
  ctx.globalAlpha *= clamp01((ringProgress - 0.12) / 0.7);
  ctx.lineWidth = Math.max(2, 1.55 * unit);
  ctx.beginPath();
  ctx.ellipse(0, 0, 14 * unit, 5.2 * unit, 0, 0, Math.PI * 2);
  ctx.stroke();
  ctx.restore();

  // Center dot
  const dotScale = easeOutExpo((ringProgress - 0.2) / 0.6);
  if (dotScale > 0.01) {
    ctx.beginPath();
    ctx.arc(0, 0, 3.4 * unit * dotScale, 0, Math.PI * 2);
    ctx.fill();
  }

  ctx.restore();
}

function drawSpacedText(
  ctx: CanvasRenderingContext2D,
  text: string,
  cx: number,
  cy: number,
  letterSpacing: number
) {
  const chars = Array.from(text);
  const widths = chars.map((ch) => ctx.measureText(ch).width);
  const total = widths.reduce((a, b) => a + b, 0) + Math.max(0, chars.length - 1) * letterSpacing;
  let x = cx - total / 2;
  ctx.textAlign = "left";
  ctx.textBaseline = "middle";
  for (let i = 0; i < chars.length; i++) {
    ctx.fillText(chars[i], x, cy);
    x += widths[i] + letterSpacing;
  }
}

function renderAdFrame(ctx: CanvasRenderingContext2D, t: number, ad: AdConfig) {
  const isDark = ad.theme === "dark";
  const bg = isDark ? "#050507" : "#f7f7f8";
  const fg = isDark ? "#ffffff" : "#0a0a0c";
  const muted = isDark ? "rgba(255,255,255,0.56)" : "rgba(10,10,12,0.54)";
  const subtleLine = isDark ? "rgba(255,255,255,0.16)" : "rgba(10,10,12,0.14)";
  const cardBg = isDark ? "rgba(18,18,22,0.88)" : "rgba(255,255,255,0.94)";

  // 1. Background base + soft monochrome radial bloom
  ctx.fillStyle = bg;
  ctx.fillRect(0, 0, WIDTH, HEIGHT);

  const pulse =
    t >= 2.2 && t < 3.4
      ? Math.sin(((t - 2.2) / 1.2) * Math.PI) * 0.24
      : t >= 10.2
        ? 0.14
        : 0.08;

  const rad = ctx.createRadialGradient(
    WIDTH / 2,
    HEIGHT * 0.46,
    60,
    WIDTH / 2,
    HEIGHT * 0.46,
    920
  );
  rad.addColorStop(
    0,
    isDark ? `rgba(255,255,255,${pulse})` : `rgba(0,0,0,${pulse * 0.35})`
  );
  rad.addColorStop(1, "rgba(0,0,0,0)");
  ctx.fillStyle = rad;
  ctx.fillRect(0, 0, WIDTH, HEIGHT);

  // 2. Subtle cosmic starfield with warp acceleration during reveal & transitions
  const warpBoost =
    t >= 1.8 && t < 2.85
      ? 1 + easeInOutQuart((t - 1.8) / 0.85) * 4.2
      : t >= 7.6 && t < 10.2
        ? 2.2
        : 1.0;

  ctx.save();
  ctx.translate(WIDTH / 2, HEIGHT / 2);
  for (const s of STARS) {
    const prog = (s.radius + t * 0.06 * s.speed * (warpBoost * 0.65)) % 1;
    const dist = Math.pow(prog, 1.5) * 1160;
    const x = Math.cos(s.angle) * dist;
    const y = Math.sin(s.angle) * dist;
    const alpha = s.alpha * Math.min(1, prog * 2.2) * (isDark ? 0.85 : 0.32);

    if (warpBoost > 1.4) {
      const tail = dist - (warpBoost - 1) * 18 * prog;
      const tx = Math.cos(s.angle) * tail;
      const ty = Math.sin(s.angle) * tail;
      ctx.strokeStyle = isDark ? `rgba(255,255,255,${alpha})` : `rgba(10,10,12,${alpha})`;
      ctx.lineWidth = Math.max(1, s.size * prog * 1.15);
      ctx.beginPath();
      ctx.moveTo(tx, ty);
      ctx.lineTo(x, y);
      ctx.stroke();
    } else {
      ctx.fillStyle = isDark ? `rgba(255,255,255,${alpha})` : `rgba(10,10,12,${alpha})`;
      ctx.beginPath();
      ctx.arc(x, y, s.size * (0.45 + prog * 0.8), 0, Math.PI * 2);
      ctx.fill();
    }
  }
  ctx.restore();

  // Subtle corner frame hairlines for editorial launch feel
  ctx.save();
  ctx.strokeStyle = subtleLine;
  ctx.lineWidth = 2;
  const pad = 64;
  const corner = 28;
  // Top-left
  ctx.beginPath();
  ctx.moveTo(pad, pad + corner);
  ctx.lineTo(pad, pad);
  ctx.lineTo(pad + corner, pad);
  // Top-right
  ctx.moveTo(WIDTH - pad - corner, pad);
  ctx.lineTo(WIDTH - pad, pad);
  ctx.lineTo(WIDTH - pad, pad + corner);
  // Bottom-left
  ctx.moveTo(pad, HEIGHT - pad - corner);
  ctx.lineTo(pad, HEIGHT - pad);
  ctx.lineTo(pad + corner, HEIGHT - pad);
  // Bottom-right
  ctx.moveTo(WIDTH - pad - corner, HEIGHT - pad);
  ctx.lineTo(WIDTH - pad, HEIGHT - pad);
  ctx.lineTo(WIDTH - pad, HEIGHT - pad - corner);
  ctx.stroke();
  ctx.restore();

  // Optional festive falling snow across the 9:16 video
  if (ad.christmasEdition) {
    ctx.save();
    for (let i = 0; i < 42; i++) {
      const seedA = Math.sin(i * 41.23) * 43758.5453;
      const seedB = Math.sin(i * 93.17) * 19341.1234;
      const ra = seedA - Math.floor(seedA);
      const rb = seedB - Math.floor(seedB);
      const speedY = 95 + rb * 145;
      const fx = ((ra * WIDTH) + Math.sin(t * (0.9 + ra * 0.8) + i) * 34 + WIDTH) % WIDTH;
      const fy = ((rb * HEIGHT) + t * speedY) % HEIGHT;
      const fr = 2.5 + (i % 4) * 1.4;
      ctx.fillStyle = isDark
        ? `rgba(255,255,255,${(0.28 + rb * 0.52).toFixed(2)})`
        : `rgba(30,41,59,${(0.18 + rb * 0.25).toFixed(2)})`;
      ctx.beginPath();
      ctx.arc(fx, fy, fr, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.restore();
  }

  // Small minimal top indicator
  ctx.save();
  ctx.font = "500 26px ui-monospace, SFMono-Regular, Menlo, monospace";
  ctx.fillStyle = muted;
  ctx.textAlign = "left";
  ctx.textBaseline = "middle";
  ctx.fillText(
    ad.christmasEdition ? `${(ad.brandName || "EXYDUS").toUpperCase()} · CRĂCIUN` : ad.brandName.toUpperCase() || "EXYDUS",
    pad + 18,
    pad + 30
  );
  ctx.textAlign = "right";
  ctx.fillText("9:16", WIDTH - pad - 18, pad + 30);
  ctx.restore();

  // --- SCENE 1: HOOK (0.0s – 2.2s) ---
  if (t < 2.35) {
    const enter1 = easeOutCubic(t / 0.55);
    const enter2 = easeOutCubic((t - 0.55) / 0.55);
    const exit = clamp01((t - 1.95) / 0.4);
    const alpha = 1 - easeInOutQuart(exit);
    const lift = exit * -48;

    ctx.save();
    ctx.globalAlpha = alpha;
    ctx.textAlign = "center";
    ctx.textBaseline = "middle";

    // Hairline sweep
    ctx.strokeStyle = fg;
    ctx.lineWidth = 2.5;
    const lineW = 140 * easeOutExpo((t - 0.1) / 0.5);
    ctx.beginPath();
    ctx.moveTo(WIDTH / 2 - lineW, HEIGHT * 0.415 + lift);
    ctx.lineTo(WIDTH / 2 + lineW, HEIGHT * 0.415 + lift);
    ctx.stroke();

    ctx.font = "400 58px Inter, system-ui, -apple-system, sans-serif";
    ctx.fillStyle = muted;
    ctx.globalAlpha = alpha * enter1;
    ctx.fillText(ad.hookTop, WIDTH / 2, HEIGHT * 0.465 + (1 - enter1) * 32 + lift);

    ctx.font = "700 132px Inter, system-ui, -apple-system, sans-serif";
    ctx.fillStyle = fg;
    ctx.globalAlpha = alpha * enter2;
    ctx.fillText(ad.hookBottom, WIDTH / 2, HEIGHT * 0.545 + (1 - enter2) * 44 + lift);
    ctx.restore();
  }

  // --- SCENE 2: EXYDUS REVEAL (2.15s – 4.9s) ---
  if (t >= 2.15 && t < 5.0) {
    const lt = t - 2.15;
    const exit = clamp01((lt - 2.45) / 0.4);
    const alpha = 1 - easeInOutQuart(exit);
    const scale = 0.84 + 0.16 * easeOutExpo(lt / 0.85) + exit * 0.08;

    // White impact flash right at t = 2.2
    if (lt < 0.28) {
      const flash = Math.pow(1 - lt / 0.28, 2) * (isDark ? 0.32 : 0.18);
      ctx.fillStyle = isDark ? `rgba(255,255,255,${flash})` : `rgba(0,0,0,${flash})`;
      ctx.fillRect(0, 0, WIDTH, HEIGHT);
    }

    ctx.save();
    ctx.globalAlpha = alpha;
    ctx.translate(WIDTH / 2, HEIGHT * 0.455);
    ctx.scale(scale, scale);

    // Expanding concentric pulse rings
    for (let r = 0; r < 2; r++) {
      const rp = clamp01((lt - r * 0.28) / 1.4);
      if (rp > 0 && rp < 1) {
        ctx.strokeStyle = fg;
        ctx.globalAlpha = alpha * (1 - rp) * 0.22;
        ctx.lineWidth = 2;
        ctx.beginPath();
        ctx.arc(0, 0, 120 + rp * 420, 0, Math.PI * 2);
        ctx.stroke();
      }
    }

    ctx.globalAlpha = alpha;
    drawExydusMark(ctx, 0, -90, 290, fg, lt * 0.55, easeOutExpo(lt / 0.9), 0.9);

    // Wordmark reveal with tightening tracking
    const brandEnter = easeOutExpo((lt - 0.35) / 0.75);
    const word = (ad.brandName || "EXYDUS").toUpperCase();
    const spacing = 46 - 24 * brandEnter;
    ctx.font = "700 108px Inter, system-ui, -apple-system, sans-serif";
    ctx.fillStyle = fg;
    ctx.globalAlpha = alpha * clamp01((lt - 0.28) / 0.45);
    drawSpacedText(ctx, word, 0, 145, spacing);

    // Tagline
    const tagEnter = easeOutCubic((lt - 0.85) / 0.55);
    ctx.font = "400 42px Inter, system-ui, -apple-system, sans-serif";
    ctx.fillStyle = muted;
    ctx.textAlign = "center";
    ctx.textBaseline = "middle";
    ctx.globalAlpha = alpha * tagEnter;
    ctx.fillText(ad.tagline, 0, 240 + (1 - tagEnter) * 20);

    ctx.restore();
  }

  // --- SCENE 3: LIVE CHAT DEMO (4.85s – 7.95s) ---
  if (t >= 4.85 && t < 8.0) {
    const lt = t - 4.85;
    const enter = easeOutExpo(lt / 0.55);
    const exit = clamp01((lt - 2.75) / 0.4);
    const alpha = enter * (1 - easeInOutQuart(exit));

    ctx.save();
    ctx.globalAlpha = alpha;
    ctx.translate(0, (1 - enter) * 60 - exit * 40);

    // Eyebrow
    ctx.textAlign = "center";
    ctx.font = "500 30px ui-monospace, SFMono-Regular, Menlo, monospace";
    ctx.fillStyle = muted;
    ctx.fillText("PROMPT -> REZULTAT INSTANT", WIDTH / 2, HEIGHT * 0.29);

    // Glass prompt card
    const cardW = 880;
    const cardH = 320;
    const cardX = (WIDTH - cardW) / 2;
    const cardY = HEIGHT * 0.34;
    ctx.fillStyle = cardBg;
    drawRoundedRect(ctx, cardX, cardY, cardW, cardH, 42);
    ctx.fill();
    ctx.strokeStyle = subtleLine;
    ctx.lineWidth = 2.5;
    ctx.stroke();

    // Prompt text typing
    const typeProg = clamp01((lt - 0.25) / 1.3);
    const visibleChars = Math.floor(ad.demoPrompt.length * typeProg);
    const shownPrompt = ad.demoPrompt.slice(0, visibleChars);
    const cursorOn = Math.floor(lt * 5) % 2 === 0;

    ctx.font = "500 44px Inter, system-ui, -apple-system, sans-serif";
    ctx.fillStyle = fg;
    ctx.textAlign = "left";
    ctx.textBaseline = "top";
    const promptLines = wrapTextLines(ctx, shownPrompt + (cursorOn ? "▍" : ""), cardW - 108, 3);
    promptLines.forEach((line, idx) => {
      ctx.fillText(line, cardX + 54, cardY + 58 + idx * 60);
    });

    // Bottom pill bar inside prompt card
    ctx.font = "500 26px ui-monospace, SFMono-Regular, Menlo, monospace";
    ctx.fillStyle = muted;
    ctx.fillText(`${(ad.brandName || "EXYDUS").toUpperCase()} ENGINE`, cardX + 54, cardY + cardH - 58);

    // Send circle button
    const sent = lt > 1.55;
    ctx.fillStyle = fg;
    ctx.beginPath();
    ctx.arc(cardX + cardW - 72, cardY + cardH - 52, sent ? 30 : 28, 0, Math.PI * 2);
    ctx.fill();
    ctx.strokeStyle = bg;
    ctx.lineWidth = 4;
    ctx.beginPath();
    ctx.moveTo(cardX + cardW - 72, cardY + cardH - 41);
    ctx.lineTo(cardX + cardW - 72, cardY + cardH - 63);
    ctx.moveTo(cardX + cardW - 81, cardY + cardH - 54);
    ctx.lineTo(cardX + cardW - 72, cardY + cardH - 63);
    ctx.lineTo(cardX + cardW - 63, cardY + cardH - 54);
    ctx.stroke();

    // Cascading response card after send
    if (lt > 1.55) {
      const respEnter = easeOutExpo((lt - 1.55) / 0.5);
      const rY = cardY + cardH + 54;
      const rH = 290;
      ctx.save();
      ctx.globalAlpha = alpha * respEnter;
      ctx.translate(0, (1 - respEnter) * 32);

      ctx.fillStyle = isDark ? "rgba(255,255,255,0.06)" : "rgba(10,10,12,0.045)";
      drawRoundedRect(ctx, cardX, rY, cardW, rH, 38);
      ctx.fill();
      ctx.strokeStyle = subtleLine;
      ctx.lineWidth = 2;
      ctx.stroke();

      drawExydusMark(ctx, cardX + 76, rY + 76, 56, fg, lt * 1.4, 1, 0.4);

      ctx.font = "600 32px Inter, system-ui, -apple-system, sans-serif";
      ctx.fillStyle = fg;
      ctx.textAlign = "left";
      ctx.textBaseline = "middle";
      ctx.fillText("Gata în secunde.", cardX + 128, rY + 76);

      // Monochrome output bars
      const barWidths = [680, 560, 410];
      barWidths.forEach((bw, idx) => {
        const bp = easeOutCubic((lt - 1.72 - idx * 0.14) / 0.4);
        ctx.fillStyle = idx === 0 ? fg : muted;
        ctx.globalAlpha = alpha * respEnter * (idx === 0 ? 0.85 : 0.45);
        drawRoundedRect(ctx, cardX + 54, rY + 146 + idx * 42, bw * bp, 18, 9);
        ctx.fill();
      });

      ctx.restore();
    }

    ctx.restore();
  }

  // --- SCENE 4: FEATURE FAST CUTS (7.8s – 10.2s) ---
  if (t >= 7.8 && t < 10.25) {
    const lt = t - 7.8;
    const beatDur = 0.6;
    const beatIdx = Math.min(FEATURE_BEATS.length - 1, Math.floor(lt / beatDur));
    const localBeat = lt - beatIdx * beatDur;
    const beat = FEATURE_BEATS[beatIdx];
    const snap = easeOutExpo(localBeat / 0.25);
    const fadeOut = beatIdx === FEATURE_BEATS.length - 1 ? 1 - clamp01((localBeat - 0.42) / 0.18) : 1;

    ctx.save();
    ctx.globalAlpha = fadeOut;
    ctx.translate(WIDTH / 2, HEIGHT * 0.48);

    // Sharp circular pulse per beat
    const ringR = 140 + snap * 330;
    ctx.strokeStyle = fg;
    ctx.globalAlpha = fadeOut * (1 - clamp01(localBeat / beatDur)) * 0.42;
    ctx.lineWidth = 3;
    ctx.beginPath();
    ctx.arc(0, 0, ringR, 0, Math.PI * 2);
    ctx.stroke();

    // Beat counter
    ctx.globalAlpha = fadeOut * 0.55;
    ctx.font = "500 30px ui-monospace, SFMono-Regular, Menlo, monospace";
    ctx.fillStyle = fg;
    ctx.textAlign = "center";
    ctx.textBaseline = "middle";
    ctx.fillText(`0${beatIdx + 1} / 0${FEATURE_BEATS.length}`, 0, -110);

    // Big kinetic label
    const scale = 0.88 + 0.12 * snap;
    ctx.save();
    ctx.scale(scale, scale);
    ctx.globalAlpha = fadeOut;
    ctx.font = "800 94px Inter, system-ui, -apple-system, sans-serif";
    ctx.fillStyle = fg;
    ctx.fillText(beat.label, 0, 0);
    ctx.restore();

    ctx.globalAlpha = fadeOut * 0.82;
    ctx.font = "400 38px Inter, system-ui, -apple-system, sans-serif";
    ctx.fillStyle = muted;
    ctx.fillText(beat.sub, 0, 92);

    ctx.restore();
  }

  // --- SCENE 5: OUTRO CTA (10.15s – 12.0s) ---
  if (t >= 10.15) {
    const lt = t - 10.15;
    const enter = easeOutExpo(lt / 0.6);

    ctx.save();
    ctx.globalAlpha = enter;
    ctx.translate(WIDTH / 2, HEIGHT * 0.47);

    // Outer gentle orbital halo
    ctx.strokeStyle = subtleLine;
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.arc(0, -140, 225, 0, Math.PI * 2);
    ctx.stroke();

    drawExydusMark(ctx, 0, -140, 230, fg, lt * 0.6, 1, 0.85);

    ctx.font = "700 100px Inter, system-ui, -apple-system, sans-serif";
    ctx.fillStyle = fg;
    drawSpacedText(ctx, (ad.brandName || "EXYDUS").toUpperCase(), 0, 88, 22);

    ctx.textAlign = "center";
    ctx.textBaseline = "middle";
    ctx.font = "500 44px Inter, system-ui, -apple-system, sans-serif";
    ctx.fillStyle = muted;
    ctx.fillText(ad.ctaTitle, 0, 194);

    // Pill CTA handle measured cleanly for domains like exydus.ai.studio
    ctx.font = "600 38px ui-monospace, SFMono-Regular, Menlo, monospace";
    const measuredW = ctx.measureText(ad.handle || "exydus.ai.studio").width;
    const pillW = Math.max(420, Math.min(880, measuredW + 112));
    const pillH = 92;
    ctx.fillStyle = fg;
    drawRoundedRect(ctx, -pillW / 2, 276, pillW, pillH, 46);
    ctx.fill();

    ctx.fillStyle = bg;
    ctx.fillText(ad.handle || "exydus.ai.studio", 0, 323);

    ctx.restore();
  }

  // Subtle bottom progress hairline inside video
  ctx.save();
  const barW = WIDTH - 128;
  const barY = HEIGHT - 84;
  ctx.fillStyle = subtleLine;
  ctx.fillRect(64, barY, barW, 4);
  ctx.fillStyle = fg;
  ctx.fillRect(64, barY, barW * clamp01(t / DURATION_SEC), 4);
  ctx.restore();
}

function scheduleLaunchSoundtrack(
  ctx: AudioContext,
  dest: MediaStreamAudioDestinationNode | null,
  startOffsetSec: number
): () => void {
  const master = ctx.createGain();
  master.gain.value = 0.24;
  master.connect(ctx.destination);
  if (dest) master.connect(dest);

  const now = ctx.currentTime + 0.03;

  const subBoom = (atSec: number, freq: number, dur: number, gainAmt: number) => {
    const t = now + (atSec - startOffsetSec);
    if (t < now - 0.05) return;
    const osc = ctx.createOscillator();
    const g = ctx.createGain();
    osc.type = "sine";
    osc.frequency.setValueAtTime(freq, Math.max(now, t));
    osc.frequency.exponentialRampToValueAtTime(34, Math.max(now, t) + dur);
    g.gain.setValueAtTime(0.0001, Math.max(now, t));
    g.gain.linearRampToValueAtTime(gainAmt, Math.max(now, t) + 0.025);
    g.gain.exponentialRampToValueAtTime(0.0001, Math.max(now, t) + dur);
    osc.connect(g);
    g.connect(master);
    osc.start(Math.max(now, t));
    osc.stop(Math.max(now, t) + dur + 0.04);
  };

  const chime = (atSec: number, freq: number, dur: number, gainAmt: number) => {
    const t = now + (atSec - startOffsetSec);
    if (t < now - 0.05) return;
    const osc = ctx.createOscillator();
    const g = ctx.createGain();
    osc.type = "triangle";
    osc.frequency.setValueAtTime(freq, Math.max(now, t));
    g.gain.setValueAtTime(0.0001, Math.max(now, t));
    g.gain.linearRampToValueAtTime(gainAmt, Math.max(now, t) + 0.015);
    g.gain.exponentialRampToValueAtTime(0.0001, Math.max(now, t) + dur);
    osc.connect(g);
    g.connect(master);
    osc.start(Math.max(now, t));
    osc.stop(Math.max(now, t) + dur + 0.04);
  };

  // Cinematic launch hits aligned with visual scenes
  subBoom(0.15, 92, 0.7, 0.55);
  subBoom(2.2, 118, 1.35, 0.85);
  chime(2.22, 523.25, 0.9, 0.22);
  chime(2.42, 783.99, 1.1, 0.16);
  subBoom(4.9, 85, 0.55, 0.45);
  // Subtle typing ticks
  for (let i = 0; i < 10; i++) {
    chime(5.15 + i * 0.11, 1080 + (i % 3) * 140, 0.045, 0.07);
  }
  chime(6.4, 659.25, 0.45, 0.2);
  // Fast feature cut hits
  [7.8, 8.4, 9.0, 9.6].forEach((beat, idx) => {
    subBoom(beat, 98 + idx * 8, 0.35, 0.52);
    chime(beat, 440 + idx * 90, 0.22, 0.12);
  });
  // Outro chord
  subBoom(10.2, 105, 1.6, 0.78);
  chime(10.22, 523.25, 1.5, 0.18);
  chime(10.35, 659.25, 1.4, 0.14);
  chime(10.48, 1046.5, 1.5, 0.12);

  return () => {
    try {
      master.disconnect();
    } catch {
      // ignore
    }
  };
}

export function TikTokAdStudio({ onAddToCollection, onVideoGenerated }: TikTokAdStudioProps) {
  const [ad, setAd] = useState<AdConfig>(DEFAULT_AD);
  const [playing, setPlaying] = useState(true);
  const [currentSec, setCurrentSec] = useState(0);
  const [recording, setRecording] = useState(false);
  const [recordPct, setRecordPct] = useState(0);
  const [recordedUrl, setRecordedUrl] = useState<string | null>(null);
  const [recordedBlob, setRecordedBlob] = useState<Blob | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [saved, setSaved] = useState(false);

  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const timeRef = useRef(0);
  const rafRef = useRef<number | null>(null);
  const lastFrameRef = useRef<number | null>(null);
  const recorderRef = useRef<MediaRecorder | null>(null);
  const recordStopTimerRef = useRef<number | null>(null);
  const audioCtxRef = useRef<AudioContext | null>(null);
  const audioCleanupRef = useRef<(() => void) | null>(null);
  const adRef = useRef(ad);
  const playingRef = useRef(playing);
  const recordingRef = useRef(recording);

  useEffect(() => {
    adRef.current = ad;
  }, [ad]);

  useEffect(() => {
    playingRef.current = playing;
  }, [playing]);

  useEffect(() => {
    recordingRef.current = recording;
  }, [recording]);

  // Continuous 60fps preview loop
  useEffect(() => {
    const tick = (now: number) => {
      const canvas = canvasRef.current;
      const ctx = canvas?.getContext("2d");
      if (lastFrameRef.current === null) lastFrameRef.current = now;
      const dt = Math.min(0.05, (now - lastFrameRef.current) / 1000);
      lastFrameRef.current = now;

      if (playingRef.current || recordingRef.current) {
        timeRef.current += dt;
        if (!recordingRef.current && timeRef.current >= DURATION_SEC) {
          timeRef.current = timeRef.current % DURATION_SEC;
        }
        if (recordingRef.current && timeRef.current > DURATION_SEC) {
          timeRef.current = DURATION_SEC;
        }
      }

      if (ctx) {
        renderAdFrame(ctx, timeRef.current, adRef.current);
      }

      // Throttle React scrubber UI updates (~15Hz) for butter-smooth canvas
      if (Math.floor(now / 65) !== Math.floor((now - dt * 1000) / 65)) {
        setCurrentSec(timeRef.current);
        if (recordingRef.current) {
          setRecordPct(Math.min(100, (timeRef.current / DURATION_SEC) * 100));
        }
      }

      rafRef.current = window.requestAnimationFrame(tick);
    };

    rafRef.current = window.requestAnimationFrame(tick);
    return () => {
      if (rafRef.current !== null) window.cancelAnimationFrame(rafRef.current);
    };
  }, []);

  // Cleanup URLs and audio on unmount
  useEffect(() => {
    return () => {
      if (recordStopTimerRef.current) window.clearTimeout(recordStopTimerRef.current);
      audioCleanupRef.current?.();
      if (audioCtxRef.current) {
        void audioCtxRef.current.close().catch(() => {});
      }
      if (recordedUrl) URL.revokeObjectURL(recordedUrl);
    };
  }, [recordedUrl]);

  const restartPreview = useCallback(() => {
    timeRef.current = 0;
    setCurrentSec(0);
    setPlaying(true);
  }, []);

  const stopAudio = useCallback(() => {
    audioCleanupRef.current?.();
    audioCleanupRef.current = null;
    if (audioCtxRef.current) {
      void audioCtxRef.current.close().catch(() => {});
      audioCtxRef.current = null;
    }
  }, []);

  const startRecording = useCallback(() => {
    const canvas = canvasRef.current;
    if (!canvas || recordingRef.current) return;

    setError(null);
    setSaved(false);
    setRecordedBlob(null);
    setRecordedUrl((prev) => {
      if (prev) URL.revokeObjectURL(prev);
      return null;
    });
    stopAudio();

    try {
      const videoStream = canvas.captureStream(30);
      const tracks: MediaStreamTrack[] = [...videoStream.getVideoTracks()];

      if (ad.includeAudio && typeof AudioContext !== "undefined") {
        try {
          const audioCtx = new AudioContext();
          const dest = audioCtx.createMediaStreamDestination();
          audioCtxRef.current = audioCtx;
          audioCleanupRef.current = scheduleLaunchSoundtrack(audioCtx, dest, 0);
          tracks.push(...dest.stream.getAudioTracks());
        } catch {
          // Proceed silently if browser blocks Web Audio
        }
      }

      const mixed = new MediaStream(tracks);
      const mimeCandidates = [
        "video/webm;codecs=vp9,opus",
        "video/webm;codecs=vp8,opus",
        "video/webm;codecs=vp9",
        "video/webm;codecs=vp8",
        "video/webm",
      ];
      const mimeType = mimeCandidates.find((m) => MediaRecorder.isTypeSupported(m)) || "";

      const recorder = new MediaRecorder(
        mixed,
        mimeType ? { mimeType, videoBitsPerSecond: 6_000_000 } : undefined
      );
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
        setRecordPct(0);
        stopAudio();
        onVideoGenerated?.();
      };

      // Reset to t = 0 cleanly before starting capture
      timeRef.current = 0;
      setCurrentSec(0);
      setPlaying(true);
      setRecording(true);
      setRecordPct(0);
      recorderRef.current = recorder;
      recorder.start();

      recordStopTimerRef.current = window.setTimeout(() => {
        if (recorderRef.current && recorderRef.current.state !== "inactive") {
          recorderRef.current.stop();
        }
      }, DURATION_SEC * 1000 + 180);
    } catch (err) {
      stopAudio();
      setRecording(false);
      setError(err instanceof Error ? err.message : "Nu am putut exporta reclama video.");
    }
  }, [ad.includeAudio, onVideoGenerated, stopAudio]);

  const handleDownload = () => {
    if (!recordedUrl) return;
    const a = document.createElement("a");
    a.href = recordedUrl;
    const slug = (ad.brandName || "exydus").toLowerCase().replace(/[^a-z0-9]+/g, "-");
    a.download = `${slug}-reclama-tiktok-9x16.webm`;
    a.click();
  };

  const handleSave = () => {
    const thumb = canvasRef.current?.toDataURL("image/png");
    onAddToCollection({
      id: `tiktok-${Date.now()}`,
      kind: "video",
      title: `Reclamă TikTok — ${ad.brandName || "EXYDUS"}`,
      subtitle: `${ad.hookTop} ${ad.hookBottom}`.trim(),
      prompt: ad.tagline,
      imageUrl: thumb,
      videoBlob: recordedBlob ?? undefined,
      aspectRatio: "9:16",
      tags: ["tiktok", "reclama", "9:16", recordedBlob ? "webm" : "preview"],
      createdAt: Date.now(),
    });
    setSaved(true);
  };

  return (
    <div className="flex flex-col gap-6 lg:flex-row lg:items-start">
      {/* Left Editor Panel */}
      <div className="w-full shrink-0 space-y-4 lg:w-[390px]">
        <div className="space-y-4 rounded-2xl border border-zinc-200 bg-white/85 p-5 dark:border-zinc-800 dark:bg-zinc-950/85">
          <div>
            <h3 className="text-base font-semibold text-zinc-950 dark:text-white">
              Reclamă TikTok 9:16 (1080×1920)
            </h3>
            <p className="mt-1 text-xs leading-relaxed text-zinc-600 dark:text-zinc-400">
              Stil monocrom minimalist de lansare AI, cu numele <strong>{ad.brandName || "EXYDUS"}</strong>, tranziții cinetice și coloană sonoră opțională.
            </p>
          </div>

          <div className="grid grid-cols-2 gap-2.5">
            <div>
              <label className="mb-1 block text-[11px] font-medium text-zinc-500">Nume brand</label>
              <input
                type="text"
                maxLength={18}
                value={ad.brandName}
                onChange={(e) => setAd((p) => ({ ...p, brandName: e.target.value }))}
                className="w-full rounded-xl border border-zinc-200 bg-zinc-50 px-3 py-2 text-sm text-zinc-950 focus:border-zinc-500 focus:outline-none dark:border-zinc-800 dark:bg-zinc-900 dark:text-white"
              />
            </div>
            <div>
              <label className="mb-1 block text-[11px] font-medium text-zinc-500">Temă video</label>
              <div className="flex rounded-xl bg-zinc-100 p-0.5 dark:bg-zinc-900">
                {(["dark", "light"] as const).map((themeOpt) => (
                  <button
                    key={themeOpt}
                    type="button"
                    onClick={() => setAd((p) => ({ ...p, theme: themeOpt }))}
                    className={`flex-1 rounded-lg py-1.5 text-xs font-medium transition-colors ${
                      ad.theme === themeOpt
                        ? "bg-white text-zinc-950 shadow-sm dark:bg-zinc-800 dark:text-white"
                        : "text-zinc-500"
                    }`}
                  >
                    {themeOpt === "dark" ? "Negru" : "Alb"}
                  </button>
                ))}
              </div>
            </div>
          </div>

          <div className="grid grid-cols-2 gap-2.5">
            <div>
              <label className="mb-1 block text-[11px] font-medium text-zinc-500">Hook rând 1</label>
              <input
                type="text"
                maxLength={28}
                value={ad.hookTop}
                onChange={(e) => setAd((p) => ({ ...p, hookTop: e.target.value }))}
                className="w-full rounded-xl border border-zinc-200 bg-zinc-50 px-3 py-2 text-xs text-zinc-950 focus:border-zinc-500 focus:outline-none dark:border-zinc-800 dark:bg-zinc-900 dark:text-white"
              />
            </div>
            <div>
              <label className="mb-1 block text-[11px] font-medium text-zinc-500">Hook rând 2</label>
              <input
                type="text"
                maxLength={18}
                value={ad.hookBottom}
                onChange={(e) => setAd((p) => ({ ...p, hookBottom: e.target.value }))}
                className="w-full rounded-xl border border-zinc-200 bg-zinc-50 px-3 py-2 text-xs text-zinc-950 focus:border-zinc-500 focus:outline-none dark:border-zinc-800 dark:bg-zinc-900 dark:text-white"
              />
            </div>
          </div>

          <div>
            <label className="mb-1 block text-[11px] font-medium text-zinc-500">Subtitlu reveal</label>
            <input
              type="text"
              maxLength={48}
              value={ad.tagline}
              onChange={(e) => setAd((p) => ({ ...p, tagline: e.target.value }))}
              className="w-full rounded-xl border border-zinc-200 bg-zinc-50 px-3 py-2 text-xs text-zinc-950 focus:border-zinc-500 focus:outline-none dark:border-zinc-800 dark:bg-zinc-900 dark:text-white"
            />
          </div>

          <div>
            <label className="mb-1 block text-[11px] font-medium text-zinc-500">Prompt demo tastat</label>
            <input
              type="text"
              maxLength={72}
              value={ad.demoPrompt}
              onChange={(e) => setAd((p) => ({ ...p, demoPrompt: e.target.value }))}
              className="w-full rounded-xl border border-zinc-200 bg-zinc-50 px-3 py-2 text-xs text-zinc-950 focus:border-zinc-500 focus:outline-none dark:border-zinc-800 dark:bg-zinc-900 dark:text-white"
            />
          </div>

          <div className="grid grid-cols-2 gap-2.5">
            <div>
              <label className="mb-1 block text-[11px] font-medium text-zinc-500">CTA final</label>
              <input
                type="text"
                maxLength={32}
                value={ad.ctaTitle}
                onChange={(e) => setAd((p) => ({ ...p, ctaTitle: e.target.value }))}
                className="w-full rounded-xl border border-zinc-200 bg-zinc-50 px-3 py-2 text-xs text-zinc-950 focus:border-zinc-500 focus:outline-none dark:border-zinc-800 dark:bg-zinc-900 dark:text-white"
              />
            </div>
            <div>
              <label className="mb-1 block text-[11px] font-medium text-zinc-500">Link / @handle</label>
              <input
                type="text"
                maxLength={28}
                value={ad.handle}
                onChange={(e) => setAd((p) => ({ ...p, handle: e.target.value }))}
                className="w-full rounded-xl border border-zinc-200 bg-zinc-50 px-3 py-2 font-mono text-xs text-zinc-950 focus:border-zinc-500 focus:outline-none dark:border-zinc-800 dark:bg-zinc-900 dark:text-white"
              />
            </div>
          </div>

          <button
            type="button"
            onClick={() => setAd((p) => ({ ...p, christmasEdition: !p.christmasEdition }))}
            className={`flex w-full items-center justify-between rounded-xl border px-3.5 py-2.5 text-xs font-medium transition-colors ${
              ad.christmasEdition
                ? "border-red-500/40 bg-red-500/10 text-red-600 dark:border-red-400/35 dark:bg-red-500/15 dark:text-red-300"
                : "border-zinc-200 bg-zinc-50 text-zinc-700 hover:border-zinc-400 dark:border-zinc-800 dark:bg-zinc-900 dark:text-zinc-300"
            }`}
          >
            <span className="flex items-center gap-2">
              <Snowflake className="h-4 w-4" />
              Ediție de Crăciun (ninsoare)
            </span>
            <span className="font-mono text-[11px]">
              {ad.christmasEdition ? "ON" : "OFF"}
            </span>
          </button>

          <button
            type="button"
            onClick={() => setAd((p) => ({ ...p, includeAudio: !p.includeAudio }))}
            className="flex w-full items-center justify-between rounded-xl border border-zinc-200 bg-zinc-50 px-3.5 py-2.5 text-xs font-medium text-zinc-800 transition-colors hover:border-zinc-400 dark:border-zinc-800 dark:bg-zinc-900 dark:text-zinc-200"
          >
            <span className="flex items-center gap-2">
              {ad.includeAudio ? <Volume2 className="h-4 w-4" /> : <VolumeX className="h-4 w-4 text-zinc-400" />}
              Audio sintetizat în export
            </span>
            <span className="font-mono text-[11px] text-zinc-500">
              {ad.includeAudio ? "ON" : "OFF"}
            </span>
          </button>

          <button
            type="button"
            onClick={startRecording}
            disabled={recording}
            className="flex w-full items-center justify-center gap-2 rounded-xl bg-zinc-900 px-4 py-3 text-sm font-medium text-white transition-opacity hover:opacity-90 disabled:opacity-50 dark:bg-white dark:text-black"
          >
            <Circle className={`h-3.5 w-3.5 ${recording ? "animate-pulse fill-red-500 text-red-500" : "fill-current"}`} />
            {recording
              ? `Se exportă… ${Math.round(recordPct)}%`
              : `Exportă reclama (${DURATION_SEC}s WebM)`}
          </button>

          {recording && (
            <div className="h-1.5 w-full overflow-hidden rounded-full bg-zinc-200 dark:bg-zinc-800">
              <div
                className="h-full bg-zinc-900 transition-all duration-100 dark:bg-white"
                style={{ width: `${recordPct}%` }}
              />
            </div>
          )}

          {error && (
            <div className="rounded-xl border border-zinc-300 bg-zinc-100 px-3 py-2 text-xs text-zinc-900 dark:border-zinc-700 dark:bg-zinc-900 dark:text-zinc-100">
              {error}
            </div>
          )}

          <div className="grid grid-cols-2 gap-2">
            <button
              type="button"
              onClick={handleDownload}
              disabled={!recordedUrl}
              className="flex items-center justify-center gap-1.5 rounded-xl border border-zinc-300 bg-zinc-50 px-3 py-2 text-xs font-medium text-zinc-900 transition-colors hover:bg-zinc-100 disabled:opacity-40 dark:border-zinc-700 dark:bg-zinc-900 dark:text-white dark:hover:bg-zinc-800"
            >
              <Download className="h-3.5 w-3.5" />
              Descarcă
            </button>
            <button
              type="button"
              onClick={handleSave}
              className="flex items-center justify-center gap-1.5 rounded-xl border border-zinc-300 bg-zinc-50 px-3 py-2 text-xs font-medium text-zinc-900 transition-colors hover:bg-zinc-100 dark:border-zinc-700 dark:bg-zinc-900 dark:text-white dark:hover:bg-zinc-800"
            >
              {saved ? <Check className="h-3.5 w-3.5" /> : <BookmarkPlus className="h-3.5 w-3.5" />}
              {saved ? "Salvat" : "În Colecție"}
            </button>
          </div>
        </div>
      </div>

      {/* Right Vertical 9:16 Stage */}
      <div className="flex flex-1 flex-col items-center gap-4">
        <div className="relative aspect-[9/16] w-full max-w-[360px] overflow-hidden rounded-[28px] border border-zinc-300 bg-black shadow-2xl dark:border-zinc-800">
          <canvas
            ref={canvasRef}
            width={WIDTH}
            height={HEIGHT}
            className="h-full w-full object-contain"
          />
          {recording && (
            <div className="pointer-events-none absolute left-3 top-3 flex items-center gap-1.5 rounded-full bg-black/75 px-2.5 py-1 font-mono text-[11px] text-white backdrop-blur-sm">
              <span className="h-2 w-2 animate-pulse rounded-full bg-red-500" />
              REC {Math.round(recordPct)}%
            </div>
          )}
        </div>

        {/* Minimal playback scrubber */}
        <div className="flex w-full max-w-[360px] items-center gap-2.5 rounded-2xl border border-zinc-200 bg-white/85 px-3 py-2 dark:border-zinc-800 dark:bg-zinc-950/85">
          <button
            type="button"
            onClick={() => setPlaying((p) => !p)}
            disabled={recording}
            aria-label={playing ? "Pauză" : "Pornește"}
            className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full bg-zinc-900 text-white hover:opacity-90 disabled:opacity-40 dark:bg-white dark:text-black"
          >
            {playing ? <Pause className="h-3.5 w-3.5" /> : <Play className="h-3.5 w-3.5 translate-x-[1px]" />}
          </button>
          <button
            type="button"
            onClick={restartPreview}
            disabled={recording}
            aria-label="Reia de la început"
            className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full border border-zinc-200 text-zinc-700 hover:bg-zinc-100 disabled:opacity-40 dark:border-zinc-800 dark:text-zinc-300 dark:hover:bg-zinc-900"
          >
            <RotateCcw className="h-3.5 w-3.5" />
          </button>
          <input
            type="range"
            min={0}
            max={DURATION_SEC}
            step={0.05}
            disabled={recording}
            value={Math.min(DURATION_SEC, currentSec)}
            onChange={(e) => {
              const v = Number(e.target.value);
              timeRef.current = v;
              setCurrentSec(v);
              setPlaying(false);
            }}
            className="w-full accent-zinc-900 dark:accent-white"
          />
          <span className="shrink-0 font-mono text-[11px] tabular-nums text-zinc-500">
            {currentSec.toFixed(1)}s
          </span>
        </div>

        {/* Ready-to-post exported clip preview */}
        {recordedUrl && (
          <div className="w-full max-w-[360px] space-y-2 rounded-2xl border border-zinc-200 bg-white/90 p-3 dark:border-zinc-800 dark:bg-zinc-950/90">
            <div className="flex items-center justify-between text-xs text-zinc-600 dark:text-zinc-400">
              <span className="font-medium text-zinc-950 dark:text-white">Clip gata pentru TikTok</span>
              <span className="font-mono text-[11px] tabular-nums">1080×1920</span>
            </div>
            <video
              src={recordedUrl}
              controls
              playsInline
              loop
              className="aspect-[9/16] max-h-[260px] w-full rounded-xl bg-black object-contain"
            />
          </div>
        )}
      </div>
    </div>
  );
}

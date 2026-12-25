import { useEffect, useRef, type RefObject } from "react";
import type { VideoConfig } from "../types";

interface VideoEngineCanvasProps {
  config: VideoConfig;
  playing: boolean;
  canvasRef?: RefObject<HTMLCanvasElement | null>;
}

function getDimensions(ratio: VideoConfig["aspectRatio"]): { w: number; h: number } {
  if (ratio === "9:16") return { w: 720, h: 1280 };
  if (ratio === "1:1") return { w: 960, h: 960 };
  return { w: 1280, h: 720 };
}

export function VideoEngineCanvas({ config, playing, canvasRef }: VideoEngineCanvasProps) {
  const internalRef = useRef<HTMLCanvasElement | null>(null);
  const targetRef = canvasRef ?? internalRef;

  useEffect(() => {
    const canvas = targetRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext("2d");
    if (!ctx) return;

    const { w, h } = getDimensions(config.aspectRatio);
    canvas.width = w;
    canvas.height = h;

    const cx = w / 2;
    const cy = h / 2;
    const minDim = Math.min(w, h);

    // Deterministic seeded particles
    const count = Math.floor(240 * config.density);
    const stars = Array.from({ length: count }, (_, i) => {
      const s = Math.sin(i * 12.9898) * 43758.5453;
      const r1 = s - Math.floor(s);
      const s2 = Math.sin(i * 78.233) * 19341.123;
      const r2 = s2 - Math.floor(s2);
      const s3 = Math.sin(i * 41.11) * 91823.77;
      const r3 = s3 - Math.floor(s3);
      return {
        angle: r1 * Math.PI * 2,
        dist: r2 * 0.9 + 0.08,
        z: r3 * 0.98 + 0.02,
        size: 0.7 + r3 * 2.1,
        speed: 0.35 + r2 * 0.9,
      };
    });

    let rafId = 0;
    let t = 0;

    const bg = config.inverted ? "#f6f6f7" : "#050506";
    const fgRGB = config.inverted ? "9,9,11" : "245,245,247";
    const midRGB = config.inverted ? "63,63,70" : "161,161,170";

    const drawFrame = () => {
      ctx.fillStyle = config.engine === "warp" ? (config.inverted ? "rgba(246,246,247,0.3)" : "rgba(5,5,6,0.28)") : bg;
      ctx.fillRect(0, 0, w, h);

      const glow = ctx.createRadialGradient(cx, cy, minDim * 0.02, cx, cy, minDim * 0.62);
      glow.addColorStop(0, `rgba(${fgRGB},${(0.11 * config.contrast).toFixed(3)})`);
      glow.addColorStop(0.5, `rgba(${midRGB},${(0.03 * config.contrast).toFixed(3)})`);
      glow.addColorStop(1, "rgba(0,0,0,0)");
      ctx.fillStyle = glow;
      ctx.fillRect(0, 0, w, h);

      if (config.engine === "warp") {
        const len = Math.min(w, h) * 0.95;
        for (const s of stars) {
          const z = ((s.z - t * 0.35 * s.speed) % 1 + 1) % 1;
          const zPrev = Math.min(1, z + 0.08 * config.speed);
          const x1 = cx + Math.cos(s.angle) * (1 / Math.max(0.08, z)) * (len * 0.08);
          const y1 = cy + Math.sin(s.angle) * (1 / Math.max(0.08, z)) * (len * 0.08);
          const x2 = cx + Math.cos(s.angle) * (1 / Math.max(0.08, zPrev)) * (len * 0.08);
          const y2 = cy + Math.sin(s.angle) * (1 / Math.max(0.08, zPrev)) * (len * 0.08);
          const alpha = Math.min(1, (1 - z) * config.contrast);
          ctx.strokeStyle = `rgba(${fgRGB},${alpha.toFixed(3)})`;
          ctx.lineWidth = Math.max(0.5, (1 - z) * s.size * 1.4);
          ctx.beginPath();
          ctx.moveTo(x2, y2);
          ctx.lineTo(x1, y1);
          ctx.stroke();
        }
      } else if (config.engine === "blackhole") {
        const horizonR = minDim * 0.145;
        // Distant background stars
        for (const s of stars.slice(0, 120)) {
          const sx = cx + Math.cos(s.angle + t * 0.02) * s.dist * w * 0.56;
          const sy = cy + Math.sin(s.angle + t * 0.02) * s.dist * h * 0.56;
          ctx.fillStyle = `rgba(${fgRGB},${(0.25 + s.size * 0.15).toFixed(2)})`;
          ctx.fillRect(sx, sy, s.size, s.size);
        }
        // Gravitational lensing arcs
        const ringCount = Math.floor(14 * config.density);
        for (let i = 0; i < ringCount; i++) {
          const ratio = i / ringCount;
          const rx = horizonR * (1.28 + ratio * 1.65);
          const ry = horizonR * (0.34 + ratio * 0.18);
          const alpha = (1 - ratio * 0.72) * 0.65 * config.contrast;
          ctx.strokeStyle = `rgba(${fgRGB},${alpha.toFixed(3)})`;
          ctx.lineWidth = 1.2 + (1 - ratio) * 1.6;
          ctx.beginPath();
          ctx.ellipse(cx, cy, rx, ry, Math.sin(t * 0.4 + i * 0.2) * 0.05, 0, Math.PI * 2);
          ctx.stroke();

          // Upper/lower Einstein arcs
          ctx.strokeStyle = `rgba(${fgRGB},${(alpha * 0.6).toFixed(3)})`;
          ctx.beginPath();
          ctx.arc(cx, cy, horizonR * (1.06 + ratio * 0.5), Math.PI * 1.05, Math.PI * 1.95);
          ctx.stroke();
          ctx.beginPath();
          ctx.arc(cx, cy, horizonR * (1.06 + ratio * 0.4), Math.PI * 0.06, Math.PI * 0.94);
          ctx.stroke();
        }
        // Orbiting bright dust streaks
        for (let i = 0; i < 42; i++) {
          const a = t * (0.7 + (i % 5) * 0.15) + i * 0.65;
          const r = horizonR * (1.35 + ((i * 19) % 100) / 65);
          const px = cx + Math.cos(a) * r;
          const py = cy + Math.sin(a) * r * 0.28;
          ctx.fillStyle = `rgba(${fgRGB},0.85)`;
          ctx.beginPath();
          ctx.arc(px, py, 1.3 + (i % 3) * 0.6, 0, Math.PI * 2);
          ctx.fill();
        }
        // Event horizon core
        ctx.fillStyle = bg;
        ctx.beginPath();
        ctx.arc(cx, cy, horizonR, 0, Math.PI * 2);
        ctx.fill();
        ctx.strokeStyle = `rgba(${fgRGB},0.9)`;
        ctx.lineWidth = 2;
        ctx.beginPath();
        ctx.arc(cx, cy, horizonR + 1, 0, Math.PI * 2);
        ctx.stroke();
      } else if (config.engine === "galaxy") {
        const arms = Math.max(2, Math.min(8, Math.round(config.symmetry / 2)));
        for (const s of stars) {
          const arm = Math.floor(s.angle * arms) % arms;
          const r = s.dist * minDim * 0.46;
          const swirl = r * 0.011 + t * (0.45 / Math.max(0.25, s.dist * 1.4));
          const ang = (arm * Math.PI * 2) / arms + swirl + (s.z - 0.5) * 0.55;
          const x = cx + Math.cos(ang) * r;
          const y = cy + Math.sin(ang) * r * 0.58;
          const alpha = Math.min(1, (1 - s.dist * 0.55) * 0.85 * config.contrast);
          ctx.fillStyle = `rgba(${fgRGB},${alpha.toFixed(3)})`;
          ctx.beginPath();
          ctx.arc(x, y, s.size * (0.7 + (1 - s.dist) * 0.6), 0, Math.PI * 2);
          ctx.fill();
        }
        const core = ctx.createRadialGradient(cx, cy, 0, cx, cy, minDim * 0.14);
        core.addColorStop(0, `rgba(${fgRGB},0.95)`);
        core.addColorStop(0.35, `rgba(${fgRGB},0.35)`);
        core.addColorStop(1, "rgba(0,0,0,0)");
        ctx.fillStyle = core;
        ctx.beginPath();
        ctx.arc(cx, cy, minDim * 0.14, 0, Math.PI * 2);
        ctx.fill();
      } else if (config.engine === "waves") {
        const lines = Math.floor(24 * config.density);
        for (let l = 0; l < lines; l++) {
          const ratio = l / lines;
          const yBase = h * 0.22 + ratio * h * 0.56;
          const alpha = (0.18 + Math.sin(ratio * Math.PI) * 0.68) * config.contrast;
          ctx.strokeStyle = `rgba(${fgRGB},${alpha.toFixed(3)})`;
          ctx.lineWidth = 1.25;
          ctx.beginPath();
          for (let x = 0; x <= w; x += 12) {
            const nx = x / w;
            const env = Math.sin(nx * Math.PI);
            const wave =
              Math.sin(nx * config.symmetry * Math.PI + t * 1.4 + l * 0.35) * 32 * env +
              Math.cos(nx * (config.symmetry + 2) * Math.PI - t * 0.9 + l * 0.2) * 16 * env;
            if (x === 0) ctx.moveTo(x, yBase + wave);
            else ctx.lineTo(x, yBase + wave);
          }
          ctx.stroke();
        }
      } else if (config.engine === "orbit") {
        const rings = Math.max(3, Math.min(10, Math.round(config.symmetry * 0.9)));
        ctx.strokeStyle = `rgba(${midRGB},0.35)`;
        for (let i = 1; i <= rings; i++) {
          const r = (minDim * 0.42 * i) / rings;
          ctx.lineWidth = 1;
          ctx.beginPath();
          ctx.ellipse(cx, cy, r, r * 0.52, -0.22, 0, Math.PI * 2);
          ctx.stroke();

          // Planet node on ring
          const ang = t * (0.35 + (rings - i) * 0.14) + i * 1.4;
          const x = cx + Math.cos(ang) * r * Math.cos(-0.22) - Math.sin(ang) * r * 0.52 * Math.sin(-0.22);
          const y = cy + Math.cos(ang) * r * Math.sin(-0.22) + Math.sin(ang) * r * 0.52 * Math.cos(-0.22);
          ctx.fillStyle = `rgba(${fgRGB},0.95)`;
          ctx.beginPath();
          ctx.arc(x, y, 2.5 + (i % 3) * 1.5, 0, Math.PI * 2);
          ctx.fill();
        }
        ctx.fillStyle = `rgba(${fgRGB},0.95)`;
        ctx.beginPath();
        ctx.arc(cx, cy, minDim * 0.045, 0, Math.PI * 2);
        ctx.fill();
      } else {
        // aurora / luminous ribbon curtains
        const bands = Math.max(3, Math.round(config.symmetry));
        for (let b = 0; b < bands; b++) {
          const offset = b / bands;
          ctx.beginPath();
          for (let x = 0; x <= w; x += 14) {
            const nx = x / w;
            const y =
              cy +
              Math.sin(nx * 4 + t * 0.8 + b * 0.7) * minDim * 0.16 +
              Math.cos(nx * 7 - t * 0.6 + b * 1.3) * minDim * 0.06;
            if (x === 0) ctx.moveTo(x, y);
            else ctx.lineTo(x, y);
          }
          ctx.lineTo(w, h);
          ctx.lineTo(0, h);
          ctx.closePath();
          const grad = ctx.createLinearGradient(0, cy - minDim * 0.25, 0, h);
          const alpha = (0.08 + offset * 0.12) * config.contrast;
          grad.addColorStop(0, `rgba(${fgRGB},${alpha.toFixed(3)})`);
          grad.addColorStop(0.55, `rgba(${midRGB},${(alpha * 0.35).toFixed(3)})`);
          grad.addColorStop(1, "rgba(0,0,0,0)");
          ctx.fillStyle = grad;
          ctx.fill();

          ctx.strokeStyle = `rgba(${fgRGB},${(0.32 * config.contrast).toFixed(3)})`;
          ctx.lineWidth = 1.1;
          ctx.beginPath();
          for (let x = 0; x <= w; x += 14) {
            const nx = x / w;
            const y =
              cy +
              Math.sin(nx * 4 + t * 0.8 + b * 0.7) * minDim * 0.16 +
              Math.cos(nx * 7 - t * 0.6 + b * 1.3) * minDim * 0.06;
            if (x === 0) ctx.moveTo(x, y);
            else ctx.lineTo(x, y);
          }
          ctx.stroke();
        }
      }

      // Subtle cinema framing & optional editorial typography
      if (config.showOverlayText && (config.title || config.subtitle)) {
        const scrim = ctx.createLinearGradient(0, h * 0.68, 0, h);
        scrim.addColorStop(0, "rgba(0,0,0,0)");
        scrim.addColorStop(1, config.inverted ? "rgba(246,246,247,0.88)" : "rgba(5,5,6,0.86)");
        ctx.fillStyle = scrim;
        ctx.fillRect(0, h * 0.68, w, h * 0.32);

        ctx.textAlign = "left";
        const pad = Math.round(w * 0.055);
        ctx.fillStyle = `rgba(${fgRGB},0.96)`;
        ctx.font = `600 ${Math.round(minDim * 0.048)}px "Plus Jakarta Sans", system-ui, sans-serif`;
        ctx.fillText(config.title, pad, h - pad - Math.round(minDim * 0.036));

        ctx.fillStyle = `rgba(${midRGB},0.9)`;
        ctx.font = `400 ${Math.round(minDim * 0.023)}px "Plus Jakarta Sans", system-ui, sans-serif`;
        ctx.fillText(config.subtitle, pad, h - pad);
      }

      // Tiny corner mark
      ctx.textAlign = "right";
      ctx.fillStyle = `rgba(${fgRGB},0.55)`;
      ctx.font = `500 ${Math.round(minDim * 0.017)}px "JetBrains Mono", monospace`;
      ctx.fillText("EXYDUS", w - Math.round(w * 0.055), Math.round(minDim * 0.06));
    };

    const loop = () => {
      drawFrame();
      if (playing) {
        t += 0.016 * config.speed;
        rafId = requestAnimationFrame(loop);
      }
    };

    loop();

    return () => cancelAnimationFrame(rafId);
  }, [config, playing, targetRef]);

  return (
    <canvas
      ref={targetRef}
      className="h-full w-full object-contain"
    />
  );
}

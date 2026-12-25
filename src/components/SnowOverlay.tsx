import { useEffect, useRef } from "react";
import type { ThemeMode } from "../types";

interface SnowOverlayProps {
  theme: ThemeMode;
}

interface Flake {
  x: number;
  y: number;
  r: number;
  speedY: number;
  driftX: number;
  swayAmp: number;
  swayFreq: number;
  phase: number;
  alpha: number;
  crystal: boolean;
  rot: number;
  rotSpeed: number;
}

function drawCrystal(ctx: CanvasRenderingContext2D, r: number) {
  ctx.beginPath();
  for (let i = 0; i < 6; i++) {
    const angle = (i * Math.PI) / 3;
    ctx.moveTo(0, 0);
    ctx.lineTo(Math.cos(angle) * r, Math.sin(angle) * r);
  }
  ctx.stroke();
}

export function SnowOverlay({ theme }: SnowOverlayProps) {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext("2d");
    if (!ctx) return;

    const reducedMotion = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    let rafId = 0;
    let width = window.innerWidth;
    let height = window.innerHeight;
    let flakes: Flake[] = [];

    const seedFlakes = () => {
      const count = Math.min(92, Math.max(38, Math.floor((width * height) / 17000)));
      flakes = Array.from({ length: count }, () => {
        const isBig = Math.random() < 0.24;
        return {
          x: Math.random() * width,
          y: Math.random() * height,
          r: isBig ? Math.random() * 2.6 + 2.0 : Math.random() * 1.4 + 0.7,
          speedY: isBig ? Math.random() * 0.65 + 0.45 : Math.random() * 0.45 + 0.22,
          driftX: (Math.random() - 0.5) * 0.2,
          swayAmp: Math.random() * 0.45 + 0.15,
          swayFreq: Math.random() * 0.8 + 0.45,
          phase: Math.random() * Math.PI * 2,
          alpha: isBig ? Math.random() * 0.35 + 0.42 : Math.random() * 0.32 + 0.2,
          crystal: isBig && Math.random() < 0.45,
          rot: Math.random() * Math.PI * 2,
          rotSpeed: (Math.random() - 0.5) * 0.012,
        };
      });
    };

    const resize = () => {
      const dpr = Math.min(window.devicePixelRatio || 1, 2);
      width = window.innerWidth;
      height = window.innerHeight;
      canvas.width = Math.floor(width * dpr);
      canvas.height = Math.floor(height * dpr);
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      seedFlakes();
    };

    resize();
    window.addEventListener("resize", resize);

    let tick = 0;
    const render = () => {
      tick += 0.016;
      ctx.clearRect(0, 0, width, height);

      const isDark = theme === "dark";
      const rgb = isDark ? "255,255,255" : "71,85,105";

      for (const f of flakes) {
        if (!reducedMotion) {
          f.y += f.speedY;
          f.x += f.driftX + Math.sin(tick * f.swayFreq + f.phase) * f.swayAmp;
          f.rot += f.rotSpeed;

          if (f.y > height + 10) {
            f.y = -10;
            f.x = Math.random() * width;
          }
          if (f.x < -12) f.x = width + 12;
          if (f.x > width + 12) f.x = -12;
        }

        const alpha = isDark ? f.alpha : f.alpha * 0.58;
        if (f.crystal) {
          ctx.save();
          ctx.translate(f.x, f.y);
          ctx.rotate(f.rot);
          ctx.strokeStyle = `rgba(${rgb},${alpha.toFixed(3)})`;
          ctx.lineWidth = 1;
          ctx.lineCap = "round";
          drawCrystal(ctx, f.r * 1.45);
          ctx.restore();
        } else {
          ctx.fillStyle = `rgba(${rgb},${alpha.toFixed(3)})`;
          ctx.beginPath();
          ctx.arc(f.x, f.y, f.r, 0, Math.PI * 2);
          ctx.fill();
        }
      }

      if (!reducedMotion) {
        rafId = requestAnimationFrame(render);
      }
    };

    render();

    return () => {
      cancelAnimationFrame(rafId);
      window.removeEventListener("resize", resize);
    };
  }, [theme]);

  // Delicate luxury winter fairy lights along the very top edge under the header
  const bulbCount = 15;
  const bulbs = Array.from({ length: bulbCount }, (_, i) => {
    const pct = ((i + 0.5) / bulbCount) * 100;
    const isWarm = i % 3 === 0;
    const isCrimson = i % 5 === 2;
    const delay = (i * 0.37) % 2.4;
    const colorClass = isCrimson
      ? "bg-red-400 shadow-[0_0_9px_2px_rgba(248,113,113,0.65)]"
      : isWarm
        ? "bg-amber-200 shadow-[0_0_9px_2px_rgba(253,230,138,0.65)]"
        : "bg-white shadow-[0_0_8px_2px_rgba(255,255,255,0.6)] dark:bg-white";
    const drop = Math.round(Math.sin((i / (bulbCount - 1)) * Math.PI * 3) * 2.5 + 3.5);
    return { pct, colorClass, delay, drop };
  });

  return (
    <>
      {/* Subtle falling snow canvas floating behind modals, over starfield */}
      <canvas
        ref={canvasRef}
        aria-hidden="true"
        className="pointer-events-none fixed inset-0 z-[5] h-full w-full"
      />

      {/* Minimal twinkling holiday string lights along top bar edge */}
      <div
        aria-hidden="true"
        className="pointer-events-none fixed inset-x-0 top-16 z-[25] h-4 overflow-hidden"
      >
        <div className="absolute inset-x-0 top-0 h-px bg-gradient-to-r from-transparent via-zinc-400/35 to-transparent dark:via-white/20" />
        {bulbs.map((b, i) => (
          <span
            key={i}
            style={{
              left: `${b.pct}%`,
              top: `${b.drop}px`,
              animationDelay: `${b.delay}s`,
            }}
            className={`absolute h-1.5 w-1.5 -translate-x-1/2 rounded-full opacity-80 animate-pulse ${b.colorClass}`}
          />
        ))}
      </div>
    </>
  );
}

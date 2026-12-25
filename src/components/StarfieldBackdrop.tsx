import { useEffect, useRef } from "react";
import type { ThemeMode } from "../types";

interface StarfieldBackdropProps {
  theme: ThemeMode;
}

interface Star {
  x: number;
  y: number;
  r: number;
  alpha: number;
  drift: number;
  phase: number;
}

export function StarfieldBackdrop({ theme }: StarfieldBackdropProps) {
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
    let stars: Star[] = [];

    const seedStars = () => {
      const count = Math.min(180, Math.floor((width * height) / 9500));
      stars = Array.from({ length: count }, () => ({
        x: Math.random() * width,
        y: Math.random() * height,
        r: Math.random() < 0.85 ? Math.random() * 1.1 + 0.35 : Math.random() * 1.7 + 0.8,
        alpha: Math.random() * 0.55 + 0.15,
        drift: (Math.random() - 0.5) * 0.06,
        phase: Math.random() * Math.PI * 2,
      }));
    };

    const resize = () => {
      const dpr = Math.min(window.devicePixelRatio || 1, 2);
      width = window.innerWidth;
      height = window.innerHeight;
      canvas.width = Math.floor(width * dpr);
      canvas.height = Math.floor(height * dpr);
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      seedStars();
    };

    resize();
    window.addEventListener("resize", resize);

    let tick = 0;
    const render = () => {
      tick += 0.01;
      ctx.clearRect(0, 0, width, height);

      if (theme === "dark") {
        // Subtle radial zenith light for depth without any neon color
        const grad = ctx.createRadialGradient(
          width * 0.5,
          height * 0.15,
          20,
          width * 0.5,
          height * 0.4,
          Math.max(width, height) * 0.72
        );
        grad.addColorStop(0, "rgba(255,255,255,0.045)");
        grad.addColorStop(0.45, "rgba(255,255,255,0.012)");
        grad.addColorStop(1, "rgba(0,0,0,0)");
        ctx.fillStyle = grad;
        ctx.fillRect(0, 0, width, height);

        for (const s of stars) {
          if (!reducedMotion) {
            s.x += s.drift;
            if (s.x < 0) s.x = width;
            if (s.x > width) s.x = 0;
          }
          const twinkle = reducedMotion ? 1 : 0.72 + Math.sin(tick * 1.4 + s.phase) * 0.28;
          ctx.fillStyle = `rgba(244,244,246,${(s.alpha * twinkle).toFixed(3)})`;
          ctx.beginPath();
          ctx.arc(s.x, s.y, s.r, 0, Math.PI * 2);
          ctx.fill();
        }

        // Ultra-subtle single orbital arc
        ctx.strokeStyle = "rgba(255,255,255,0.035)";
        ctx.lineWidth = 1;
        ctx.beginPath();
        ctx.ellipse(width * 0.5, height * 1.08, width * 0.62, height * 0.58, 0, Math.PI, Math.PI * 2);
        ctx.stroke();
      } else {
        // Light mode: quiet architectural monochrome celestial grid
        const spacing = 44;
        ctx.fillStyle = "rgba(9,9,11,0.065)";
        for (let y = spacing / 2; y < height; y += spacing) {
          for (let x = spacing / 2; x < width; x += spacing) {
            ctx.beginPath();
            ctx.arc(x, y, 0.9, 0, Math.PI * 2);
            ctx.fill();
          }
        }
        ctx.strokeStyle = "rgba(9,9,11,0.045)";
        ctx.lineWidth = 1;
        ctx.beginPath();
        ctx.ellipse(width * 0.5, height * 1.08, width * 0.62, height * 0.58, 0, Math.PI, Math.PI * 2);
        ctx.stroke();
      }

      if (!reducedMotion && theme === "dark") {
        rafId = requestAnimationFrame(render);
      }
    };

    render();

    return () => {
      cancelAnimationFrame(rafId);
      window.removeEventListener("resize", resize);
    };
  }, [theme]);

  return (
    <canvas
      ref={canvasRef}
      aria-hidden="true"
      className="pointer-events-none fixed inset-0 z-0 h-full w-full"
    />
  );
}

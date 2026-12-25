import { useEffect, useMemo, useRef, useState } from "react";
import { ArrowRight, Check, MessageSquarePlus, X } from "lucide-react";
import { submitFeedback, type CloudUserProfile } from "../lib/cloudSync";

interface SatisfactionModalProps {
  profile: CloudUserProfile | null;
  onDismiss: () => void;
  onSubmitted: (label: string, rating: number) => void;
}

function lerp(a: number, b: number, t: number): number {
  return a + (b - a) * t;
}

function lerpRgb(
  c1: [number, number, number],
  c2: [number, number, number],
  t: number
): string {
  const r = Math.round(lerp(c1[0], c2[0], t));
  const g = Math.round(lerp(c1[1], c2[1], t));
  const b = Math.round(lerp(c1[2], c2[2], t));
  return `rgb(${r}, ${g}, ${b})`;
}

export function SatisfactionModal({
  profile,
  onDismiss,
  onSubmitted,
}: SatisfactionModalProps) {
  // Continuous slider value: 0 = Slabă, 1 = Ok, 2 = Bună
  const [value, setValue] = useState(1);
  const [target, setTarget] = useState<number | null>(null);
  const [showNote, setShowNote] = useState(false);
  const [note, setNote] = useState("");
  const [submitting, setSubmitting] = useState(false);
  const [submitted, setSubmitted] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [closing, setClosing] = useState(false);
  const rafRef = useRef<number | null>(null);

  const [isDark, setIsDark] = useState<boolean>(() =>
    typeof document !== "undefined"
      ? document.documentElement.classList.contains("dark")
      : true
  );

  useEffect(() => {
    const obs = new MutationObserver(() => {
      setIsDark(document.documentElement.classList.contains("dark"));
    });
    obs.observe(document.documentElement, { attributes: true, attributeFilter: ["class"] });
    return () => obs.disconnect();
  }, []);

  // Smooth spring glide when clicking snap stops ("Slabă" / "Ok" / "Bună")
  useEffect(() => {
    if (target === null) return;
    let current = value;
    const step = () => {
      const diff = target - current;
      if (Math.abs(diff) < 0.006) {
        setValue(target);
        setTarget(null);
        return;
      }
      current += diff * 0.22;
      setValue(current);
      rafRef.current = window.requestAnimationFrame(step);
    };
    rafRef.current = window.requestAnimationFrame(step);
    return () => {
      if (rafRef.current !== null) window.cancelAnimationFrame(rafRef.current);
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [target]);

  useEffect(() => {
    const onKey = (e: globalThis.KeyboardEvent) => {
      if (e.key === "Escape") handleClose();
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const mood = useMemo(() => {
    const rounded = value < 0.5 ? 0 : value < 1.5 ? 1 : 2;
    const label = rounded === 0 ? "SLABĂ" : rounded === 1 ? "OK" : "BUNĂ";
    const rating = rounded === 0 ? 1 : rounded === 1 ? 3 : 5;
    const name = rounded === 0 ? "Slabă" : rounded === 1 ? "Ok" : "Bună";

    // Smooth background tint transition (tasteful muted tones matching Exydus light/dark)
    const palette: Array<[number, number, number]> = isDark
      ? [
          [46, 26, 26], // Slabă — smoked umber
          [40, 36, 24], // Ok — warm charcoal
          [22, 42, 30], // Bună — muted cosmic sage
        ]
      : [
          [238, 214, 209], // Slabă — soft clay
          [236, 229, 198], // Ok — soft sand
          [214, 232, 217], // Bună — soft sage
        ];

    const bg =
      value <= 1
        ? lerpRgb(palette[0], palette[1], value)
        : lerpRgb(palette[1], palette[2], value - 1);

    // Subtle organic face tilt as you drag across stops
    const tilt =
      value <= 1 ? lerp(-8, 0, value) : lerp(0, 7, value - 1);

    // Mouth quadratic Bezier curve control point (0 = deep frown, 1 = flat, 2 = big grin)
    const mouthEndY = value <= 1 ? lerp(112, 102, value) : lerp(102, 96, value - 1);
    const mouthCtrlY = value <= 1 ? lerp(76, 102, value) : lerp(102, 140, value - 1);
    const mouthSpread = value <= 1 ? lerp(32, 28, value) : lerp(28, 36, value - 1);

    // Eye morphing: 0 = heavy drooping sad semicircles, 1 = calm flat bars, 2 = bright rounded joyful eyes
    const eyeRadiusY = value <= 1 ? lerp(16, 4.5, value) : lerp(4.5, 16, value - 1);
    const eyeRadiusX = value <= 1 ? lerp(16, 19, value) : lerp(19, 15.5, value - 1);
    const eyeY = value <= 1 ? lerp(52, 56, value) : lerp(56, 50, value - 1);
    const leftEyeTilt = value <= 1 ? lerp(16, 0, value) : lerp(0, -4, value - 1);
    const rightEyeTilt = value <= 1 ? lerp(-16, 0, value) : lerp(0, 4, value - 1);
    const browDrop = value <= 1 ? lerp(1, 0, value) : 0; // sad angled lid cut
    const smileHighlight = Math.max(0, value - 1.15) / 0.85;

    return {
      rounded,
      label,
      rating,
      name,
      bg,
      tilt,
      mouthPath: `M ${80 - mouthSpread} ${mouthEndY} Q 80 ${mouthCtrlY} ${80 + mouthSpread} ${mouthEndY}`,
      eyeRadiusX,
      eyeRadiusY,
      eyeY,
      leftEyeTilt,
      rightEyeTilt,
      browDrop,
      smileHighlight,
    };
  }, [value, isDark]);

  const handleClose = () => {
    if (closing) return;
    setClosing(true);
    window.setTimeout(onDismiss, 280);
  };

  const handleSnap = (stop: 0 | 1 | 2) => {
    setTarget(stop);
  };

  const handleRangeChange = (next: number) => {
    setTarget(null);
    if (rafRef.current !== null) {
      window.cancelAnimationFrame(rafRef.current);
      rafRef.current = null;
    }
    setValue(next);
  };

  const handleSubmit = async () => {
    if (submitting || submitted) return;
    setSubmitting(true);
    setError(null);
    const trimmed = note.trim();
    const message =
      trimmed.length >= 3
        ? trimmed
        : `Evaluare rapidă EXYDUS: ${mood.name}`;

    try {
      await submitFeedback({
        category: "design",
        rating: mood.rating,
        message,
        userEmail: profile?.email,
        userId: profile?.uid,
      });
      setSubmitted(true);
      window.setTimeout(() => {
        setClosing(true);
        window.setTimeout(() => onSubmitted(mood.name, mood.rating), 260);
      }, 900);
    } catch (err) {
      setError(
        err instanceof Error
          ? err.message
          : "Nu am putut trimite evaluarea acum."
      );
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4">
      <div
        className={`fixed inset-0 bg-black/55 backdrop-blur-sm transition-opacity duration-250 ${
          closing ? "opacity-0" : "opacity-100"
        }`}
        onClick={handleClose}
      />

      <div
        role="dialog"
        aria-modal="true"
        aria-label="Evaluare experiență EXYDUS"
        style={{ backgroundColor: mood.bg }}
        className={`relative z-10 w-full max-w-[380px] overflow-hidden rounded-[30px] border border-zinc-900/12 px-7 pb-6 pt-6 text-zinc-950 shadow-[0_32px_90px_-16px_rgba(0,0,0,0.48)] transition-[opacity,transform] duration-250 dark:border-white/14 dark:text-zinc-50 ${
          closing
            ? "scale-95 translate-y-4 opacity-0"
            : "exydus-rules-enter"
        }`}
      >
        <button
          type="button"
          onClick={handleClose}
          aria-label="Închide evaluarea"
          className="absolute right-4 top-4 inline-flex h-8 w-8 items-center justify-center rounded-full text-zinc-900/60 transition-colors hover:bg-zinc-900/10 hover:text-zinc-950 dark:text-white/60 dark:hover:bg-white/12 dark:hover:text-white"
        >
          <X className="h-4 w-4" />
        </button>

        {!submitted ? (
          <>
            <h2 className="mx-auto max-w-[260px] text-center text-lg font-medium leading-snug tracking-tight">
              Cum ți se pare experiența EXYDUS?
            </h2>

            {/* Morphing Expressive Face */}
            <div className="mt-5 flex flex-col items-center justify-center">
              <div
                style={{ transform: `rotate(${mood.tilt.toFixed(2)}deg)` }}
                className="transition-transform duration-75"
              >
                <svg
                  viewBox="0 0 160 150"
                  className="h-36 w-40 overflow-visible"
                  aria-hidden="true"
                >
                  {/* Left Eye */}
                  <g
                    transform={`translate(48 ${mood.eyeY.toFixed(1)}) rotate(${mood.leftEyeTilt.toFixed(1)})`}
                  >
                    <ellipse
                      cx="0"
                      cy="0"
                      rx={mood.eyeRadiusX.toFixed(1)}
                      ry={mood.eyeRadiusY.toFixed(1)}
                      className="fill-zinc-950 dark:fill-zinc-100"
                    />
                    {/* Sad angled top mask creating iconic semicircle frown eyes */}
                    {mood.browDrop > 0.08 && (
                      <rect
                        x="-22"
                        y={lerp(-34, -20, mood.browDrop).toFixed(1)}
                        width="44"
                        height="22"
                        fill={mood.bg}
                      />
                    )}
                    {/* Playful sparkle highlight when happy */}
                    {mood.smileHighlight > 0.1 && (
                      <circle
                        cx="-5"
                        cy="-5"
                        r={(3.2 * mood.smileHighlight).toFixed(1)}
                        fill={mood.bg}
                        opacity={mood.smileHighlight.toFixed(2)}
                      />
                    )}
                  </g>

                  {/* Right Eye */}
                  <g
                    transform={`translate(112 ${mood.eyeY.toFixed(1)}) rotate(${mood.rightEyeTilt.toFixed(1)})`}
                  >
                    <ellipse
                      cx="0"
                      cy="0"
                      rx={mood.eyeRadiusX.toFixed(1)}
                      ry={mood.eyeRadiusY.toFixed(1)}
                      className="fill-zinc-950 dark:fill-zinc-100"
                    />
                    {mood.browDrop > 0.08 && (
                      <rect
                        x="-22"
                        y={lerp(-34, -20, mood.browDrop).toFixed(1)}
                        width="44"
                        height="22"
                        fill={mood.bg}
                      />
                    )}
                    {mood.smileHighlight > 0.1 && (
                      <circle
                        cx="-5"
                        cy="-5"
                        r={(3.2 * mood.smileHighlight).toFixed(1)}
                        fill={mood.bg}
                        opacity={mood.smileHighlight.toFixed(2)}
                      />
                    )}
                  </g>

                  {/* Continuous Morphing Mouth */}
                  <path
                    d={mood.mouthPath}
                    fill="none"
                    stroke="currentColor"
                    strokeWidth="9.5"
                    strokeLinecap="round"
                    className="text-zinc-950 dark:text-zinc-100"
                  />
                </svg>
              </div>

              {/* Giant Subtle Mood Word */}
              <div
                key={mood.label}
                className="exydus-mood-word -mt-1 select-none text-center text-[38px] font-bold tracking-[0.06em] text-zinc-950/18 dark:text-white/22"
              >
                {mood.label}
              </div>
            </div>

            {/* Interactive 3-Stop Morph Slider */}
            <div className="mt-4 px-1">
              <div className="relative flex h-8 items-center">
                {/* Base Track */}
                <div className="h-[2px] w-full rounded-full bg-zinc-950/20 dark:bg-white/22" />

                {/* Snap Dots */}
                <div className="pointer-events-none absolute inset-x-0 flex items-center justify-between">
                  {[0, 1, 2].map((stop) => (
                    <span
                      key={stop}
                      className="h-2 w-2 rounded-full bg-zinc-950/45 dark:bg-white/45"
                    />
                  ))}
                </div>

                {/* Custom Thumb Visual */}
                <div
                  style={{ left: `${(value / 2) * 100}%` }}
                  className="pointer-events-none absolute top-1/2 -translate-x-1/2 -translate-y-1/2"
                >
                  <div className="flex h-7 w-7 items-center justify-center rounded-full bg-zinc-950 shadow-md dark:bg-white">
                    <span className="h-2 w-2 rounded-full bg-white/85 dark:bg-zinc-950/85" />
                  </div>
                </div>

                {/* Native Accessible Range Input */}
                <input
                  type="range"
                  min={0}
                  max={2}
                  step={0.01}
                  value={value}
                  aria-label="Nivel satisfacție"
                  onChange={(e) => handleRangeChange(parseFloat(e.target.value))}
                  className="absolute inset-0 h-full w-full cursor-pointer opacity-0"
                />
              </div>

              <div className="mt-1 flex items-center justify-between text-xs font-medium text-zinc-950/75 dark:text-white/75">
                <button
                  type="button"
                  onClick={() => handleSnap(0)}
                  className={`transition-opacity ${
                    mood.rounded === 0 ? "font-semibold opacity-100" : "opacity-60 hover:opacity-90"
                  }`}
                >
                  Slabă
                </button>
                <button
                  type="button"
                  onClick={() => handleSnap(1)}
                  className={`transition-opacity ${
                    mood.rounded === 1 ? "font-semibold opacity-100" : "opacity-60 hover:opacity-90"
                  }`}
                >
                  Ok
                </button>
                <button
                  type="button"
                  onClick={() => handleSnap(2)}
                  className={`transition-opacity ${
                    mood.rounded === 2 ? "font-semibold opacity-100" : "opacity-60 hover:opacity-90"
                  }`}
                >
                  Bună
                </button>
              </div>
            </div>

            {/* Optional Note Field */}
            {showNote && (
              <div className="exydus-step-in mt-4">
                <textarea
                  value={note}
                  onChange={(e) => setNote(e.target.value)}
                  rows={2}
                  maxLength={500}
                  placeholder="Spune-ne ce ți-a plăcut sau ce putem îmbunătăți..."
                  className="w-full resize-none rounded-2xl border border-zinc-950/15 bg-white/55 px-3.5 py-2.5 text-xs text-zinc-950 placeholder:text-zinc-600 focus:border-zinc-950/40 focus:outline-none dark:border-white/15 dark:bg-black/35 dark:text-white dark:placeholder:text-zinc-400 dark:focus:border-white/40"
                />
              </div>
            )}

            {error && (
              <p className="mt-2.5 text-center text-[11px] font-medium text-zinc-900 dark:text-zinc-100">
                {error}
              </p>
            )}

            {/* Action Buttons (matching video bottom pills) */}
            <div className="mt-6 flex items-center gap-2.5">
              <button
                type="button"
                onClick={() => setShowNote((v) => !v)}
                className="inline-flex h-11 flex-1 items-center justify-center gap-1.5 rounded-full border border-zinc-950/14 bg-white/45 px-4 text-xs font-semibold text-zinc-950 transition-colors hover:bg-white/70 whitespace-nowrap dark:border-white/14 dark:bg-white/10 dark:text-white dark:hover:bg-white/18"
              >
                <MessageSquarePlus className="h-3.5 w-3.5" />
                <span>{showNote ? "Ascunde nota" : "Adaugă notă"}</span>
              </button>

              <button
                type="button"
                onClick={handleSubmit}
                disabled={submitting}
                className="inline-flex h-11 flex-1 items-center justify-center gap-1.5 rounded-full bg-zinc-950 px-4 text-xs font-semibold text-white shadow-md transition-all hover:opacity-90 active:scale-[0.98] disabled:opacity-50 whitespace-nowrap dark:bg-white dark:text-zinc-950"
              >
                <span>{submitting ? "Se trimite…" : "Trimite"}</span>
                <ArrowRight className="h-3.5 w-3.5" />
              </button>
            </div>
          </>
        ) : (
          <div className="exydus-step-in flex min-h-[290px] flex-col items-center justify-center text-center">
            <div className="exydus-badge-pop flex h-20 w-20 items-center justify-center rounded-full bg-zinc-950 text-white shadow-lg dark:bg-white dark:text-zinc-950">
              <Check className="h-9 w-9" strokeWidth={2.5} />
            </div>
            <h3 className="mt-5 text-xl font-semibold tracking-tight">
              Mulțumim!
            </h3>
            <p className="mt-1.5 max-w-[230px] text-xs leading-relaxed opacity-75">
              Evaluarea ta ({mood.name}) a fost salvată real și ne ajută să facem EXYDUS mai bun.
            </p>
          </div>
        )}
      </div>
    </div>
  );
}

import { useEffect, useRef, useState } from "react";
import {
  Activity,
  Bookmark,
  CreditCard,
  Film,
  Image as ImageIcon,
  Layers,
  MessageSquare,
  ShieldCheck,
  User as UserIcon,
} from "lucide-react";
import type { AppView } from "../types";

interface GlassDockProps {
  activeView: AppView;
  onSelect: (view: AppView) => void;
  isFounder: boolean;
  panelLabel?: string;
  assembleKey?: number;
}

const SCATTER_ORIGINS = [
  { sx: "-120px", sy: "-56px", sr: "-24deg" },
  { sx: "-84px", sy: "52px", sr: "18deg" },
  { sx: "-48px", sy: "-48px", sr: "-14deg" },
  { sx: "-16px", sy: "60px", sr: "20deg" },
  { sx: "24px", sy: "-54px", sr: "-18deg" },
  { sx: "64px", sy: "48px", sr: "16deg" },
  { sx: "96px", sy: "-46px", sr: "-22deg" },
  { sx: "130px", sy: "54px", sr: "26deg" },
];

interface DockEntry {
  id: AppView;
  label: string;
  Icon: typeof MessageSquare;
  dividerBefore?: boolean;
}

const DOCK_BASE_ITEMS: DockEntry[] = [
  { id: "chat", label: "Chat", Icon: MessageSquare },
  { id: "images", label: "Imagini", Icon: ImageIcon },
  { id: "video", label: "Video", Icon: Film },
  { id: "prompts", label: "Pachete", Icon: Layers },
  { id: "collection", label: "Colecție", Icon: Bookmark },
  { id: "plans", label: "Abonamente", Icon: CreditCard },
  { id: "status", label: "Status", Icon: Activity, dividerBefore: true },
];

export function GlassDock({
  activeView,
  onSelect,
  isFounder,
  panelLabel,
  assembleKey = 0,
}: GlassDockProps) {
  const dockRef = useRef<HTMLDivElement | null>(null);
  const sheenRef = useRef<HTMLDivElement | null>(null);
  const itemRefs = useRef<Array<HTMLButtonElement | null>>([]);
  const [hoveredId, setHoveredId] = useState<AppView | null>(null);
  const [motionAllowed, setMotionAllowed] = useState(true);

  const items: DockEntry[] = [
    ...DOCK_BASE_ITEMS,
    isFounder
      ? { id: "founder", label: panelLabel || "Fondator", Icon: ShieldCheck }
      : { id: "account", label: "Cont", Icon: UserIcon },
  ];

  useEffect(() => {
    const mqMotion = window.matchMedia("(prefers-reduced-motion: reduce)");
    const mqPointer = window.matchMedia("(pointer: fine)");
    const sync = () => setMotionAllowed(!mqMotion.matches && mqPointer.matches);
    sync();
    mqMotion.addEventListener("change", sync);
    mqPointer.addEventListener("change", sync);
    return () => {
      mqMotion.removeEventListener("change", sync);
      mqPointer.removeEventListener("change", sync);
    };
  }, []);

  const resetTransforms = () => {
    const dock = dockRef.current;
    const sheen = sheenRef.current;
    if (dock) {
      dock.style.transition = "transform 320ms cubic-bezier(0.22, 1, 0.36, 1)";
      dock.style.transform = "perspective(900px) rotateX(0deg) rotateY(0deg)";
    }
    if (sheen) {
      sheen.style.opacity = "0";
    }
    for (const el of itemRefs.current) {
      if (!el) continue;
      el.style.transition = "transform 260ms cubic-bezier(0.22, 1, 0.36, 1)";
      el.style.transform = "translateY(0px) scale(1)";
    }
    setHoveredId(null);
  };

  const handleMouseMove = (e: React.MouseEvent<HTMLDivElement>) => {
    if (!motionAllowed) return;
    const dock = dockRef.current;
    const sheen = sheenRef.current;
    if (!dock) return;

    const rect = dock.getBoundingClientRect();
    const x = e.clientX - rect.left;
    const y = e.clientY - rect.top;

    // 3D perspective tilt matching the glassmorphic dock physics
    const normX = (x / rect.width) - 0.5;
    const normY = (y / rect.height) - 0.5;
    const rotateY = normX * 7;
    const rotateX = normY * -9;
    dock.style.transition = "transform 90ms ease-out";
    dock.style.transform = `perspective(900px) rotateX(${rotateX.toFixed(2)}deg) rotateY(${rotateY.toFixed(2)}deg)`;

    // Specular reflection sheen tracking pointer inside glass pill
    if (sheen) {
      sheen.style.opacity = "1";
      sheen.style.background = `radial-gradient(circle 130px at ${x.toFixed(1)}px ${y.toFixed(1)}px, rgba(255,255,255,0.28), transparent 68%)`;
    }

    // Magnetic proximity scaling from bottom center
    for (const el of itemRefs.current) {
      if (!el) continue;
      const itemRect = el.getBoundingClientRect();
      const centerX = itemRect.left + itemRect.width / 2;
      const dist = Math.abs(e.clientX - centerX);
      const scale = Math.max(1, 1.44 - dist / 128);
      const lift = (scale - 1) * -14;
      el.style.transition = "transform 70ms cubic-bezier(0.22, 1, 0.36, 1)";
      el.style.transform = `translateY(${lift.toFixed(1)}px) scale(${scale.toFixed(3)})`;
    }
  };

  return (
    <div className="pointer-events-none fixed inset-x-0 bottom-2.5 z-30 flex justify-center px-2 sm:bottom-3.5 sm:px-4">
      <nav
        ref={dockRef}
        aria-label="Navigare principală EXYDUS"
        onMouseMove={handleMouseMove}
        onMouseLeave={resetTransforms}
        style={{ willChange: "transform" }}
        className="exydus-dock-in pointer-events-auto relative flex max-w-full items-end gap-0.5 rounded-[22px] border border-zinc-900/12 bg-white/62 px-1.5 py-1.5 shadow-[0_18px_42px_-12px_rgba(0,0,0,0.22),0_2px_10px_rgba(0,0,0,0.06),inset_0_1px_0_rgba(255,255,255,0.92)] backdrop-blur-2xl sm:gap-1 sm:rounded-[24px] sm:px-2.5 sm:py-2 dark:border-white/14 dark:bg-zinc-900/58 dark:shadow-[0_22px_52px_-14px_rgba(0,0,0,0.85),0_4px_14px_rgba(0,0,0,0.4),inset_0_1px_0_rgba(255,255,255,0.16)]"
      >
        {/* Dynamic specular reflection sheen layer */}
        <div
          ref={sheenRef}
          aria-hidden="true"
          className="pointer-events-none absolute inset-0 rounded-[22px] opacity-0 transition-opacity duration-300 sm:rounded-[24px]"
        />

        {items.map((item, idx) => {
          const { Icon } = item;
          const isActive =
            activeView === item.id ||
            (item.id === "founder" && activeView === "account");
          const isHovered = hoveredId === item.id;

          const scatter = SCATTER_ORIGINS[idx % SCATTER_ORIGINS.length];

          return (
            <div
              key={`${item.id}-${assembleKey}`}
              style={
                assembleKey > 0
                  ? ({
                      "--sx": scatter.sx,
                      "--sy": scatter.sy,
                      "--sr": scatter.sr,
                      animationDelay: `${360 + idx * 55}ms`,
                    } as React.CSSProperties)
                  : undefined
              }
              className={`relative flex items-center ${
                assembleKey > 0 ? "exydus-dock-tile-land" : ""
              }`}
            >
              {item.dividerBefore && (
                <span
                  aria-hidden="true"
                  className="mx-0.5 h-6 w-px shrink-0 bg-zinc-900/12 sm:mx-1.5 sm:h-7 dark:bg-white/16"
                />
              )}

              <button
                ref={(el) => {
                  itemRefs.current[idx] = el;
                }}
                type="button"
                aria-label={item.label}
                aria-current={isActive ? "page" : undefined}
                onClick={() => onSelect(item.id)}
                onMouseEnter={() => setHoveredId(item.id)}
                onMouseLeave={() => setHoveredId((prev) => (prev === item.id ? null : prev))}
                onFocus={() => setHoveredId(item.id)}
                onBlur={() => setHoveredId((prev) => (prev === item.id ? null : prev))}
                style={{ transformOrigin: "bottom center", willChange: "transform" }}
                className={`group relative z-10 flex h-9 w-9 shrink-0 flex-col items-center justify-center rounded-[14px] transition-colors focus-visible:outline-2 focus-visible:outline-offset-2 sm:h-10 sm:w-10 sm:rounded-[15px] ${
                  isActive
                    ? "bg-zinc-950/10 text-zinc-950 shadow-[inset_0_1px_0_rgba(255,255,255,0.65)] dark:bg-white/15 dark:text-white dark:shadow-[inset_0_1px_0_rgba(255,255,255,0.22)]"
                    : "text-zinc-600 hover:bg-zinc-950/6 hover:text-zinc-950 dark:text-zinc-300 dark:hover:bg-white/10 dark:hover:text-white"
                }`}
              >
                {/* Floating tooltip pill centered above hovered icon */}
                <span
                  role="tooltip"
                  className={`pointer-events-none absolute -top-9 left-1/2 -translate-x-1/2 whitespace-nowrap rounded-lg border border-zinc-900/10 bg-zinc-950/92 px-2 py-0.5 text-[10px] font-medium tracking-wide text-white shadow-lg transition-all duration-150 sm:-top-10 sm:px-2.5 sm:py-1 sm:text-[11px] dark:border-white/20 dark:bg-white/95 dark:text-zinc-950 ${
                    isHovered
                      ? "translate-y-0 opacity-100"
                      : "translate-y-1.5 opacity-0"
                  }`}
                >
                  {item.label}
                </span>

                <Icon
                  className="h-[18px] w-[18px] sm:h-[19px] sm:w-[19px]"
                  strokeWidth={isActive ? 2.15 : 1.75}
                />

                {/* Active indicator dot */}
                <span
                  aria-hidden="true"
                  className={`absolute -bottom-1 h-1 w-1 rounded-full bg-zinc-950 transition-all duration-200 dark:bg-white ${
                    isActive ? "scale-100 opacity-100" : "scale-0 opacity-0"
                  }`}
                />
              </button>
            </div>
          );
        })}
      </nav>
    </div>
  );
}

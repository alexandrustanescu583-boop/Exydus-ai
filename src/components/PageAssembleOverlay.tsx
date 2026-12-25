import { useEffect } from "react";
import {
  Activity,
  Bookmark,
  CreditCard,
  Film,
  Image as ImageIcon,
  Layers,
  MessageSquare,
  Send,
  ShieldCheck,
  Sun,
  User as UserIcon,
} from "lucide-react";
import { ExydusMark } from "./ExydusMark";

interface PageAssembleOverlayProps {
  onComplete: () => void;
}

interface ShardDef {
  id: string;
  label: string;
  Icon: typeof MessageSquare;
  /** Scatter offset during explosion (vw/vh or px strings) */
  bx: string;
  by: string;
  br: string;
  /** Final settling offset matching real page layout */
  tx: string;
  ty: string;
  delay: number;
  size: string;
}

const SHARDS: ShardDef[] = [
  {
    id: "chat",
    label: "Chat",
    Icon: MessageSquare,
    bx: "-36vw",
    by: "-24vh",
    br: "-18deg",
    tx: "-34vw",
    ty: "-16vh",
    delay: 0,
    size: "w-32 h-14",
  },
  {
    id: "images",
    label: "Imagini",
    Icon: ImageIcon,
    bx: "32vw",
    by: "-28vh",
    br: "22deg",
    tx: "24vw",
    ty: "-14vh",
    delay: 35,
    size: "w-32 h-14",
  },
  {
    id: "video",
    label: "Video",
    Icon: Film,
    bx: "-40vw",
    by: "10vh",
    br: "-24deg",
    tx: "-22vw",
    ty: "4vh",
    delay: 70,
    size: "w-28 h-13",
  },
  {
    id: "prompts",
    label: "Pachete",
    Icon: Layers,
    bx: "38vw",
    by: "12vh",
    br: "19deg",
    tx: "28vw",
    ty: "6vh",
    delay: 55,
    size: "w-32 h-13",
  },
  {
    id: "collection",
    label: "Colecție",
    Icon: Bookmark,
    bx: "-26vw",
    by: "30vh",
    br: "14deg",
    tx: "-14vw",
    ty: "36vh",
    delay: 90,
    size: "w-28 h-12",
  },
  {
    id: "plans",
    label: "Abonamente",
    Icon: CreditCard,
    bx: "26vw",
    by: "32vh",
    br: "-16deg",
    tx: "14vw",
    ty: "36vh",
    delay: 110,
    size: "w-36 h-12",
  },
  {
    id: "composer",
    label: "Mesaj",
    Icon: Send,
    bx: "0vw",
    by: "34vh",
    br: "8deg",
    tx: "0vw",
    ty: "24vh",
    delay: 25,
    size: "w-48 h-12",
  },
  {
    id: "theme",
    label: "Mod",
    Icon: Sun,
    bx: "42vw",
    by: "-36vh",
    br: "-30deg",
    tx: "38vw",
    ty: "-42vh",
    delay: 45,
    size: "w-24 h-11",
  },
  {
    id: "status",
    label: "Status",
    Icon: Activity,
    bx: "-14vw",
    by: "-36vh",
    br: "26deg",
    tx: "-6vw",
    ty: "-42vh",
    delay: 80,
    size: "w-28 h-11",
  },
  {
    id: "account",
    label: "Cont",
    Icon: UserIcon,
    bx: "18vw",
    by: "-36vh",
    br: "-20deg",
    tx: "12vw",
    ty: "36vh",
    delay: 100,
    size: "w-24 h-11",
  },
  {
    id: "shield",
    label: "Exydus",
    Icon: ShieldCheck,
    bx: "-38vw",
    by: "28vh",
    br: "-22deg",
    tx: "-2vw",
    ty: "36vh",
    delay: 65,
    size: "w-28 h-11",
  },
];

export function PageAssembleOverlay({ onComplete }: PageAssembleOverlayProps) {
  useEffect(() => {
    const prefersReduced = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    const ms = prefersReduced ? 120 : 1650;
    const timer = window.setTimeout(onComplete, ms);
    return () => window.clearTimeout(timer);
  }, [onComplete]);

  return (
    <div
      aria-hidden="true"
      className="exydus-assemble-backdrop pointer-events-none fixed inset-0 z-50 flex items-center justify-center overflow-hidden"
    >
      {/* Subtle monochrome cosmic pulse ring */}
      <div className="exydus-assemble-ring absolute h-24 w-24 rounded-full border border-zinc-950/25 dark:border-white/30" />
      <div
        style={{ animationDelay: "120ms" }}
        className="exydus-assemble-ring absolute h-24 w-24 rounded-full border border-zinc-950/15 dark:border-white/20"
      />

      {/* Central Exydus Mark during ignition */}
      <div className="exydus-assemble-core relative z-10 flex h-16 w-16 items-center justify-center rounded-2xl border border-zinc-900/15 bg-white/85 text-zinc-950 shadow-2xl backdrop-blur-xl dark:border-white/20 dark:bg-zinc-950/85 dark:text-white">
        <ExydusMark className="h-8 w-8" />
      </div>

      {/* Scattering & Reassembling UI Glass Shards */}
      {SHARDS.map((s) => {
        const { Icon } = s;
        return (
          <div
            key={s.id}
            style={
              {
                "--bx": s.bx,
                "--by": s.by,
                "--br": s.br,
                "--tx": s.tx,
                "--ty": s.ty,
                animationDelay: `${s.delay}ms`,
              } as React.CSSProperties
            }
            className={`exydus-shard absolute flex items-center justify-center gap-2 rounded-2xl border border-zinc-900/12 bg-white/75 px-3 text-xs font-medium text-zinc-900 shadow-[0_14px_34px_-10px_rgba(0,0,0,0.25)] backdrop-blur-xl dark:border-white/16 dark:bg-zinc-900/75 dark:text-white dark:shadow-[0_18px_40px_-10px_rgba(0,0,0,0.8)] ${s.size}`}
          >
            <Icon className="h-4 w-4 shrink-0" strokeWidth={1.85} />
            <span className="truncate">{s.label}</span>
          </div>
        );
      })}
    </div>
  );
}

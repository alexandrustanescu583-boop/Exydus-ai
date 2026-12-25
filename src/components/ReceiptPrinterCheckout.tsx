import { useMemo, useState } from "react";
import {
  ArrowLeft,
  Check,
  Copy,
  CreditCard,
  Download,
  ExternalLink,
  Printer,
  ShieldCheck,
  Smartphone,
  Wallet,
} from "lucide-react";
import type { PlanConfig } from "../types";

export type WalletMethodId = "google_wallet" | "apple_wallet" | "card" | "link";

interface ReceiptPrinterCheckoutProps {
  plan: PlanConfig;
  finalPriceRon: number;
  discountPercent: number;
  promoCode?: string;
  customerEmail?: string;
  stripeConfigured: boolean;
  sessionId?: string | null;
  checkoutUrl?: string | null;
  checkoutError?: string | null;
  printing: boolean;
  onGenerateSession: (method: WalletMethodId) => void;
  onBack: () => void;
}

const PAYMENT_METHODS: Array<{
  id: WalletMethodId;
  label: string;
  sub: string;
}> = [
  { id: "google_wallet", label: "Google Wallet", sub: "Google Pay" },
  { id: "apple_wallet", label: "Apple Wallet", sub: "Apple Pay" },
  { id: "card", label: "Card bancar", sub: "Visa / Mastercard" },
  { id: "link", label: "Link Wallet", sub: "Checkout rapid" },
];

function ReceiptBarcode({ seed }: { seed: string }) {
  const bars = useMemo(() => {
    const out: Array<{ w: number; gap: number }> = [];
    let hash = 2166136261;
    for (let i = 0; i < seed.length; i++) {
      hash ^= seed.charCodeAt(i);
      hash = Math.imul(hash, 16777619);
    }
    for (let i = 0; i < 34; i++) {
      hash ^= i * 17;
      hash = Math.imul(hash, 16777619);
      const val = Math.abs(hash);
      out.push({ w: (val % 3) + 1.4, gap: (val % 2) + 1.2 });
    }
    return out;
  }, [seed]);

  let cursor = 0;
  return (
    <svg viewBox="0 0 180 34" className="mx-auto h-8 w-full max-w-[200px]" aria-hidden="true">
      {bars.map((b, i) => {
        const x = cursor;
        cursor += b.w + b.gap;
        if (x > 178) return null;
        return <rect key={i} x={x} y={0} width={b.w} height={34} fill="#18181b" rx={0.4} />;
      })}
    </svg>
  );
}

export function ReceiptPrinterCheckout({
  plan,
  finalPriceRon,
  discountPercent,
  promoCode,
  customerEmail,
  stripeConfigured,
  sessionId,
  checkoutUrl,
  checkoutError,
  printing,
  onGenerateSession,
  onBack,
}: ReceiptPrinterCheckoutProps) {
  const [selectedMethod, setSelectedMethod] = useState<WalletMethodId>("google_wallet");
  const [printCount, setPrintCount] = useState(0);
  const [copiedUrl, setCopiedUrl] = useState(false);

  const methodMeta = PAYMENT_METHODS.find((m) => m.id === selectedMethod) || PAYMENT_METHODS[0];
  const hasPrinted = printCount > 0 || Boolean(checkoutUrl);

  const receiptRef = useMemo(() => {
    if (sessionId) return sessionId.slice(-10).toUpperCase();
    return `EXY-${plan.id.toUpperCase()}-TEST`;
  }, [sessionId, plan.id]);

  const formattedNow = useMemo(() => {
    return new Date().toLocaleString("ro-RO", {
      day: "2-digit",
      month: "2-digit",
      year: "numeric",
      hour: "2-digit",
      minute: "2-digit",
    });
  }, [printCount, sessionId]);

  const handleTriggerPrint = (method: WalletMethodId) => {
    setSelectedMethod(method);
    setPrintCount((c) => c + 1);
    onGenerateSession(method);
  };

  const handleCopyCheckout = async () => {
    if (!checkoutUrl) return;
    try {
      await navigator.clipboard.writeText(checkoutUrl);
      setCopiedUrl(true);
      window.setTimeout(() => setCopiedUrl(false), 1800);
    } catch {
      // Fallback ignored inside restricted iframe
    }
  };

  const handleDownloadReceipt = () => {
    const lines = [
      "=================================",
      "         EXYDUS STUDIO           ",
      "  BON DE TEST (NEFISCAL / DEMO)  ",
      "=================================",
      `Data:      ${formattedNow}`,
      `Referinta: ${receiptRef}`,
      customerEmail ? `Cont:      ${customerEmail}` : "",
      "---------------------------------",
      `Abonament: ${plan.name} (lunar)`,
      `Pret baza: ${plan.priceRon.toFixed(2)} lei`,
      discountPercent > 0 ? `Reducere:  -${discountPercent}% ${promoCode || ""}`.trim() : "",
      "---------------------------------",
      `TOTAL:     ${finalPriceRon.toFixed(2)} lei`,
      `Metoda:    ${methodMeta.label}`,
      "---------------------------------",
      "Stripe Test Mode - nicio plata",
      "reala nu a fost procesata.",
      "=================================",
    ]
      .filter(Boolean)
      .join("\n");

    const blob = new Blob([lines], { type: "text/plain;charset=utf-8" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = `bon-exydus-${plan.id}.txt`;
    a.click();
    window.setTimeout(() => URL.revokeObjectURL(url), 1000);
  };

  const renderMethodIcon = (id: WalletMethodId) => {
    if (id === "google_wallet" || id === "apple_wallet") {
      return <Wallet className="h-4 w-4 shrink-0" />;
    }
    if (id === "link") return <Smartphone className="h-4 w-4 shrink-0" />;
    return <CreditCard className="h-4 w-4 shrink-0" />;
  };

  return (
    <div className="exydus-plan-confirm-enter space-y-4">
      <div className="flex items-center justify-between">
        <button
          type="button"
          onClick={onBack}
          className="inline-flex items-center gap-1 rounded-full border border-zinc-200 bg-zinc-50 px-3 py-1 text-xs font-medium text-zinc-700 transition-colors hover:bg-zinc-100 dark:border-white/15 dark:bg-white/5 dark:text-zinc-300 dark:hover:bg-white/10"
        >
          <ArrowLeft className="h-3.5 w-3.5" />
          Înapoi
        </button>
        <span className="inline-flex items-center gap-1.5 font-mono text-[10px] uppercase tracking-widest text-zinc-500">
          <span
            className={`h-1.5 w-1.5 rounded-full ${
              printing
                ? "animate-pulse bg-zinc-400"
                : checkoutUrl
                  ? "bg-emerald-500"
                  : "bg-zinc-500"
            }`}
          />
          Terminal EXYDUS
        </span>
      </div>

      {/* Wallet Selector Grid on the POS terminal */}
      <div>
        <div className="mb-2 flex items-center justify-between px-0.5">
          <span className="text-[11px] font-medium text-zinc-500 dark:text-zinc-400">
            Alege metoda de plată (Test Mode)
          </span>
          <span className="font-mono text-[11px] font-semibold tabular-nums text-zinc-950 dark:text-white">
            {finalPriceRon} lei
          </span>
        </div>

        <div className="grid grid-cols-2 gap-2">
          {PAYMENT_METHODS.map((m) => {
            const active = selectedMethod === m.id;
            return (
              <button
                key={m.id}
                type="button"
                onClick={() => setSelectedMethod(m.id)}
                className={`flex items-center gap-2.5 rounded-2xl border px-3 py-2.5 text-left transition-all ${
                  active
                    ? "border-zinc-950 bg-zinc-950 text-white shadow-md dark:border-white dark:bg-white dark:text-black"
                    : "border-zinc-200/80 bg-zinc-50/70 text-zinc-800 hover:border-zinc-400 dark:border-white/12 dark:bg-white/[0.04] dark:text-zinc-200 dark:hover:border-white/25"
                }`}
              >
                {renderMethodIcon(m.id)}
                <div className="min-w-0">
                  <div className="truncate text-xs font-semibold leading-tight">{m.label}</div>
                  <div
                    className={`truncate text-[10px] ${
                      active ? "opacity-75" : "text-zinc-500 dark:text-zinc-400"
                    }`}
                  >
                    {m.sub}
                  </div>
                </div>
              </button>
            );
          })}
        </div>
      </div>

      {/* Monochrome Thermal Receipt Printer Body */}
      <div className="relative rounded-[24px] border border-zinc-300/90 bg-gradient-to-b from-zinc-200 to-zinc-100 p-3.5 shadow-inner dark:border-white/15 dark:from-zinc-800/95 dark:to-zinc-900/95">
        {/* Printer top plate & status LED */}
        <div className="mb-2.5 flex items-center justify-between px-1">
          <div className="flex items-center gap-1.5 text-[10px] font-medium uppercase tracking-[0.14em] text-zinc-600 dark:text-zinc-400">
            <Printer className="h-3.5 w-3.5" />
            Printer bon · {plan.name}
          </div>
          <div className="flex items-center gap-1.5">
            <span className="font-mono text-[9px] uppercase tracking-wider text-zinc-500">
              {printing ? "Printing…" : hasPrinted ? "Ready" : "Standby"}
            </span>
            <span
              className={`h-2 w-2 rounded-full transition-colors ${
                printing
                  ? "animate-pulse bg-amber-400 shadow-[0_0_8px_rgba(251,191,36,0.9)]"
                  : checkoutUrl
                    ? "bg-emerald-400 shadow-[0_0_8px_rgba(52,211,153,0.9)]"
                    : "bg-zinc-400 dark:bg-zinc-600"
              }`}
            />
          </div>
        </div>

        {/* Recessed paper exit slot */}
        <div className="relative z-20 h-3 w-full rounded-full bg-zinc-950 shadow-[inset_0_2px_6px_rgba(0,0,0,0.95)] ring-1 ring-white/10" />

        {/* Clipping chamber where the thermal paper feeds smoothly downward */}
        <div className="relative z-10 -mt-1.5 overflow-hidden px-2.5 pb-1 pt-0.5">
          {!hasPrinted && !printing ? (
            <div className="rounded-b-xl border-x border-b border-dashed border-zinc-400/60 bg-zinc-50/40 px-4 py-6 text-center text-[11px] text-zinc-500 dark:border-white/15 dark:bg-black/25 dark:text-zinc-400">
              Apasă butonul de mai jos pentru a tipări bonul de test și a deschide plata prin{" "}
              <strong className="text-zinc-800 dark:text-zinc-200">{methodMeta.label}</strong>.
            </div>
          ) : (
            <div key={`${printCount}-${selectedMethod}-${sessionId || "demo"}`} className="exydus-receipt-paper mx-auto w-full max-w-[300px] drop-shadow-[0_14px_24px_rgba(0,0,0,0.45)]">
              <div className="bg-[#f5f5f4] px-4 pb-3 pt-4 font-mono text-[11px] text-zinc-900">
                <div className="text-center">
                  <div className="text-sm font-bold tracking-[0.2em]">EXYDUS</div>
                  <div className="mt-0.5 text-[9px] uppercase tracking-wider text-zinc-500">
                    Bon de test · Nefiscal
                  </div>
                </div>

                <div className="my-2.5 border-t border-dashed border-zinc-400" />

                <div className="space-y-1 text-[10px] text-zinc-700">
                  <div className="flex justify-between">
                    <span>DATA</span>
                    <span className="tabular-nums">{formattedNow}</span>
                  </div>
                  <div className="flex justify-between">
                    <span>REF</span>
                    <span className="tabular-nums">{receiptRef}</span>
                  </div>
                  <div className="flex justify-between">
                    <span>METODĂ</span>
                    <span className="font-semibold text-zinc-900">{methodMeta.label}</span>
                  </div>
                </div>

                <div className="my-2.5 border-t border-dashed border-zinc-400" />

                <div className="space-y-1 text-[10.5px]">
                  <div className="flex justify-between font-medium">
                    <span>Abonament {plan.name}</span>
                    <span className="tabular-nums">{plan.priceRon.toFixed(2)} lei</span>
                  </div>
                  <div className="flex justify-between text-[10px] text-zinc-500">
                    <span>Perioadă</span>
                    <span>Lunar</span>
                  </div>
                  {discountPercent > 0 && (
                    <div className="flex justify-between text-[10px] text-zinc-700">
                      <span>Promo {promoCode || ""}</span>
                      <span className="tabular-nums">-{discountPercent}%</span>
                    </div>
                  )}
                </div>

                <div className="my-2.5 border-t border-dashed border-zinc-400" />

                <div className="flex items-baseline justify-between text-xs font-bold">
                  <span>TOTAL TEST</span>
                  <span className="text-sm tabular-nums">{finalPriceRon.toFixed(2)} lei</span>
                </div>

                <div className="mt-3">
                  <ReceiptBarcode seed={`${receiptRef}-${finalPriceRon}`} />
                </div>

                <div className="mt-2 text-center text-[9px] uppercase tracking-wider text-zinc-500">
                  Stripe Test Mode · Nicio taxă reală
                </div>
              </div>
              {/* Zigzag serrated receipt teeth */}
              <div className="exydus-receipt-edge h-2.5 w-full rotate-180" />
            </div>
          )}
        </div>
      </div>

      {checkoutError && (
        <div className="rounded-xl border border-zinc-300 bg-zinc-100 px-3 py-2 text-center text-xs text-zinc-900 dark:border-white/20 dark:bg-white/10 dark:text-zinc-100">
          {checkoutError}
        </div>
      )}

      {/* Primary Printer / Checkout Action */}
      {!checkoutUrl ? (
        <button
          type="button"
          disabled={printing}
          onClick={() => handleTriggerPrint(selectedMethod)}
          className="flex w-full items-center justify-center gap-2 rounded-full bg-zinc-950 py-3.5 text-sm font-semibold text-white shadow-lg transition-all hover:opacity-92 active:scale-[0.99] disabled:opacity-50 dark:bg-white dark:text-black"
        >
          <Printer className="h-4 w-4" />
          {printing
            ? "Se tipărește bonul…"
            : `Tipărește bonul · ${methodMeta.label}`}
        </button>
      ) : (
        <div className="space-y-2">
          <a
            href={checkoutUrl}
            target="_blank"
            rel="noopener noreferrer"
            className="flex w-full items-center justify-center gap-2 rounded-full bg-zinc-950 py-3.5 text-sm font-semibold text-white shadow-lg transition-all hover:opacity-92 active:scale-[0.99] dark:bg-white dark:text-black"
          >
            <ExternalLink className="h-4 w-4" />
            Deschide {methodMeta.label} / Stripe (filă nouă)
          </a>

          <div className="grid grid-cols-2 gap-2">
            <button
              type="button"
              onClick={handleCopyCheckout}
              className="flex items-center justify-center gap-1.5 rounded-xl border border-zinc-300 bg-white px-3 py-2 text-xs font-medium text-zinc-900 hover:bg-zinc-100 dark:border-white/15 dark:bg-white/5 dark:text-white dark:hover:bg-white/10"
            >
              {copiedUrl ? <Check className="h-3.5 w-3.5" /> : <Copy className="h-3.5 w-3.5" />}
              {copiedUrl ? "Link copiat" : "Copiază link"}
            </button>
            <button
              type="button"
              onClick={handleDownloadReceipt}
              className="flex items-center justify-center gap-1.5 rounded-xl border border-zinc-300 bg-white px-3 py-2 text-xs font-medium text-zinc-900 hover:bg-zinc-100 dark:border-white/15 dark:bg-white/5 dark:text-white dark:hover:bg-white/10"
            >
              <Download className="h-3.5 w-3.5" />
              Descarcă bon
            </button>
          </div>
        </div>
      )}

      <p className="flex items-center justify-center gap-1.5 text-center text-[10.5px] leading-snug text-zinc-500 dark:text-zinc-400">
        <ShieldCheck className="h-3.5 w-3.5 shrink-0" />
        {stripeConfigured
          ? "Stripe deschide o filă nouă (fără ecran alb) cu Google Pay, Apple Pay, Link și Card."
          : "Bonul este doar demonstrativ; conectează STRIPE_SECRET_KEY pentru sesiune reală de test."}
      </p>
    </div>
  );
}

import { useEffect, useState } from "react";
import {
  Info,
  ShieldCheck,
  Sparkles,
  Tag,
  X,
} from "lucide-react";
import type { PlanConfig, PlanId, PromoCode } from "../types";
import { lookupPromoCode, type CloudUserProfile } from "../lib/cloudSync";
import { ExydusMark } from "./ExydusMark";
import { ReceiptPrinterCheckout, type WalletMethodId } from "./ReceiptPrinterCheckout";

import plusArtwork from "../assets/images/plan_plus_orb_1797886420933.jpg";
import premiumArtwork from "../assets/images/plan_premium_ring_1797886422172.jpg";
import ultraArtwork from "../assets/images/plan_ultra_horizon_1797886420965.jpg";

interface PlansViewProps {
  plans: Record<PlanId, PlanConfig>;
  profile: CloudUserProfile | null;
  onRequireLogin: () => void;
}

interface StripeStatusResp {
  configured: boolean;
  mode: "test";
  warning?: string;
}

const PAID_TIERS: Array<{
  id: Exclude<PlanId, "free">;
  artwork: string;
  tagline: string;
}> = [
  {
    id: "plus",
    artwork: plusArtwork,
    tagline: "Pentru utilizare zilnică rapidă",
  },
  {
    id: "premium",
    artwork: premiumArtwork,
    tagline: "Recomandat pentru creație constantă",
  },
  {
    id: "ultra",
    artwork: ultraArtwork,
    tagline: "Limite maxime în tot studioul",
  },
];

export function PlansView({ plans, profile, onRequireLogin }: PlansViewProps) {
  const [stripeStatus, setStripeStatus] = useState<StripeStatusResp | null>(null);
  const [selectedTier, setSelectedTier] = useState<Exclude<PlanId, "free">>("premium");
  const [step, setStep] = useState<"choose" | "confirm">("choose");
  const [showAbout, setShowAbout] = useState(false);
  const [entered, setEntered] = useState(false);

  const [promoInput, setPromoInput] = useState("");
  const [appliedPromo, setAppliedPromo] = useState<PromoCode | null>(null);
  const [promoMessage, setPromoMessage] = useState<string | null>(null);
  const [checkingPromo, setCheckingPromo] = useState(false);
  const [loadingPlan, setLoadingPlan] = useState<PlanId | null>(null);
  const [checkoutNotice, setCheckoutNotice] = useState<string | null>(null);
  const [checkoutSessionId, setCheckoutSessionId] = useState<string | null>(null);
  const [checkoutUrl, setCheckoutUrl] = useState<string | null>(null);

  useEffect(() => {
    const raf = window.requestAnimationFrame(() => setEntered(true));
    fetch("/api/stripe/status")
      .then((r) => r.json())
      .then((d) => setStripeStatus(d))
      .catch(() => setStripeStatus({ configured: false, mode: "test" }));
    return () => window.cancelAnimationFrame(raf);
  }, []);

  const activeIdx = Math.max(
    0,
    PAID_TIERS.findIndex((t) => t.id === selectedTier)
  );
  const activeTierMeta = PAID_TIERS[activeIdx];
  const activePlan = plans[selectedTier];
  const freePlan = plans.free;
  const currentPlanId: PlanId = profile?.plan || "free";
  const isAlreadyActive = Boolean(profile && currentPlanId === selectedTier);

  const handleApplyPromo = async () => {
    const code = promoInput.trim().toUpperCase();
    if (!code) return;
    setCheckingPromo(true);
    setPromoMessage(null);
    setAppliedPromo(null);
    try {
      const found = await lookupPromoCode(code);
      if (!found) {
        setPromoMessage("Cod promoțional inexistent.");
      } else if (!found.active) {
        setPromoMessage("Acest cod promoțional este dezactivat.");
      } else if (found.usedCount >= found.maxUses) {
        setPromoMessage("Acest cod a atins numărul maxim de utilizări.");
      } else {
        setAppliedPromo(found);
        setPromoMessage(
          `Cod aplicat: -${found.discountPercent}% (${
            found.planScope === "all"
              ? "toate abonamentele plătite"
              : `doar abonamentul ${found.planScope}`
          }).`
        );
      }
    } catch {
      setPromoMessage("Nu am putut verifica codul promoțional acum.");
    } finally {
      setCheckingPromo(false);
    }
  };

  const computeDiscountedPrice = (plan: PlanConfig): { final: number; percent: number } => {
    if (!appliedPromo || plan.priceRon <= 0) return { final: plan.priceRon, percent: 0 };
    if (appliedPromo.planScope !== "all" && appliedPromo.planScope !== plan.id) {
      return { final: plan.priceRon, percent: 0 };
    }
    const final = Math.max(
      0,
      Number((plan.priceRon * (1 - appliedPromo.discountPercent / 100)).toFixed(2))
    );
    return { final, percent: appliedPromo.discountPercent };
  };

  const handleProceed = () => {
    setCheckoutNotice(null);
    setCheckoutSessionId(null);
    setCheckoutUrl(null);
    if (!profile) {
      onRequireLogin();
      return;
    }
    if (isAlreadyActive) return;
    setStep("confirm");
  };

  const handleConfirmCheckout = async (_method: WalletMethodId) => {
    setCheckoutNotice(null);
    if (!profile) {
      onRequireLogin();
      return;
    }
    const plan = plans[selectedTier];
    setLoadingPlan(plan.id);
    const { percent } = computeDiscountedPrice(plan);
    try {
      const resp = await fetch("/api/stripe/create-checkout-session", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          planId: plan.id,
          customerEmail: profile.email,
          discountPercent: percent,
          promoCode: percent > 0 ? appliedPromo?.code : undefined,
          returnUrl: window.location.origin,
        }),
      });
      const data = await resp.json();
      if (!resp.ok || !data.url) {
        setCheckoutNotice(
          data.error ||
            "Stripe Test Mode nu este configurat încă. Bonul afișat este demonstrativ."
        );
        return;
      }
      // Do NOT navigate the preview iframe directly — Stripe blocks iframes (white screen).
      // ReceiptPrinterCheckout displays a safe new-tab link + copy button + printed receipt.
      setCheckoutSessionId(typeof data.sessionId === "string" ? data.sessionId : null);
      setCheckoutUrl(data.url);
    } catch (err) {
      setCheckoutNotice(
        err instanceof Error ? err.message : "Eroare la inițierea sesiunii Stripe Test Mode."
      );
    } finally {
      setLoadingPlan(null);
    }
  };

  const activePrice = computeDiscountedPrice(activePlan);

  return (
    <div className="relative z-10 flex h-full w-full items-start justify-center overflow-y-auto px-4 pb-28 pt-6 md:items-center md:pt-8">
      {/* Ambient cosmic glow mirroring the currently focused subscription card */}
      <div className="pointer-events-none fixed inset-0 z-0 overflow-hidden">
        <img
          src={activeTierMeta.artwork}
          alt=""
          aria-hidden="true"
          className="h-full w-full scale-125 object-cover opacity-20 blur-[96px] transition-all duration-700 dark:opacity-30"
        />
        <div className="absolute inset-0 bg-gradient-to-b from-white/75 via-white/85 to-white dark:from-black/60 dark:via-black/78 dark:to-black" />
      </div>

      {/* Centered Subscription Experience Shell */}
      <div className="relative z-10 w-full max-w-[460px]">
        {/* Top micro-header matching the reference video */}
        <div className="mb-4 flex items-center justify-between px-2">
          <div className="flex items-center gap-2 text-zinc-900 dark:text-white">
            <ExydusMark className="h-4 w-4" />
            <span className="text-xs font-medium tracking-[0.12em] uppercase opacity-90">
              EXYDUS Studio
            </span>
          </div>
          <button
            type="button"
            onClick={() => setShowAbout(true)}
            className="inline-flex items-center gap-1.5 text-xs font-medium text-zinc-500 transition-colors hover:text-zinc-950 dark:text-zinc-400 dark:hover:text-white"
          >
            <Info className="h-3.5 w-3.5" />
            Despre abonamente
          </button>
        </div>

        {/* 3-Card Fanned Artwork Carousel */}
        <div className="relative z-10 mx-auto -mb-14 flex h-[230px] w-full items-end justify-center sm:h-[252px]">
          {PAID_TIERS.map((tier, idx) => {
            const rel = (idx - activeIdx + 3) % 3;
            // 0 = center front, 1 = right tilted, 2 = left tilted
            const positionStyle = !entered
              ? {
                  transform: "translate3d(0px, 52px, 0) scale(0.84) rotate(0deg)",
                  opacity: rel === 0 ? 0.9 : 0.25,
                  zIndex: rel === 0 ? 30 : 10,
                  filter: rel === 0 ? "blur(0px)" : "blur(5px)",
                }
              : rel === 0
                ? {
                    transform: "translate3d(0px, 0px, 0) scale(1) rotate(0deg)",
                    opacity: 1,
                    zIndex: 30,
                    filter: "blur(0px)",
                  }
                : rel === 1
                  ? {
                      transform: "translate3d(104px, 24px, 0) scale(0.82) rotate(11deg)",
                      opacity: 0.62,
                      zIndex: 20,
                      filter: "blur(2.2px)",
                    }
                  : {
                      transform: "translate3d(-104px, 24px, 0) scale(0.82) rotate(-11deg)",
                      opacity: 0.62,
                      zIndex: 10,
                      filter: "blur(2.2px)",
                    };

            return (
              <button
                key={tier.id}
                type="button"
                onClick={() => {
                  setSelectedTier(tier.id);
                  setStep("choose");
                  setCheckoutUrl(null);
                  setCheckoutSessionId(null);
                  setCheckoutNotice(null);
                }}
                aria-label={`Selectează abonamentul ${plans[tier.id].name}`}
                style={{
                  ...positionStyle,
                  transition:
                    "transform 640ms cubic-bezier(0.22, 1, 0.36, 1), opacity 520ms ease, filter 520ms ease",
                }}
                className="group absolute bottom-0 h-[212px] w-[166px] cursor-pointer overflow-hidden rounded-[26px] border border-white/20 bg-zinc-950 shadow-[0_24px_60px_-14px_rgba(0,0,0,0.68)] focus:outline-none sm:h-[234px] sm:w-[184px]"
              >
                <img
                  src={tier.artwork}
                  alt={plans[tier.id].name}
                  className="h-full w-full object-cover transition-transform duration-700 group-hover:scale-105"
                />
                <div className="absolute inset-0 bg-gradient-to-t from-black/75 via-transparent to-white/10" />
                <div className="absolute left-3 top-3 flex items-center gap-1 rounded-full border border-white/20 bg-black/45 px-2.5 py-0.5 text-[10px] font-medium tracking-wide text-white backdrop-blur-md">
                  <Sparkles className="h-2.5 w-2.5" />
                  {plans[tier.id].name}
                </div>
              </button>
            );
          })}
        </div>

        {/* Floating Frosted Glass Upgrade Sheet */}
        <div className="exydus-plan-sheet-enter relative z-20 rounded-[30px] border border-zinc-200/80 bg-white/85 px-5 pb-6 pt-10 shadow-[0_32px_90px_-24px_rgba(0,0,0,0.35)] backdrop-blur-2xl sm:px-6 dark:border-white/15 dark:bg-zinc-950/78 dark:shadow-[0_36px_110px_-20px_rgba(0,0,0,0.88)]">
          {/* Specular top rim highlight */}
          <div className="pointer-events-none absolute inset-x-8 top-0 h-px bg-gradient-to-r from-transparent via-black/15 to-transparent dark:via-white/35" />

          {/* Floating Segmented Glass Pill Switcher straddling the sheet edge */}
          <div className="absolute -top-5 left-1/2 w-[264px] -translate-x-1/2 rounded-full border border-zinc-300/80 bg-white/85 p-1 shadow-[0_12px_32px_-8px_rgba(0,0,0,0.28)] backdrop-blur-xl dark:border-white/20 dark:bg-zinc-900/85">
            <div className="relative grid grid-cols-3">
              {/* Sliding glass pill thumb */}
              <div
                style={{
                  transform: `translateX(${activeIdx * 100}%)`,
                  transition: "transform 420ms cubic-bezier(0.22, 1, 0.36, 1)",
                }}
                className="pointer-events-none absolute inset-y-0 left-0 w-1/3 rounded-full bg-zinc-950 shadow-md dark:bg-white"
              />
              {PAID_TIERS.map((tier) => {
                const isSelected = tier.id === selectedTier;
                return (
                  <button
                    key={tier.id}
                    type="button"
                    onClick={() => {
                      setSelectedTier(tier.id);
                      setStep("choose");
                      setCheckoutUrl(null);
                      setCheckoutSessionId(null);
                      setCheckoutNotice(null);
                    }}
                    className={`relative z-10 rounded-full py-1.5 text-xs font-semibold transition-colors ${
                      isSelected
                        ? "text-white dark:text-black"
                        : "text-zinc-600 hover:text-zinc-950 dark:text-zinc-400 dark:hover:text-white"
                    }`}
                  >
                    {plans[tier.id].name}
                  </button>
                );
              })}
            </div>
          </div>

          {step === "choose" ? (
            <div key="choose-step" className="exydus-plan-confirm-enter">
              <div className="text-center">
                <h1 className="text-[22px] font-semibold tracking-tight text-zinc-950 dark:text-white">
                  Alege abonamentul tău
                </h1>
                <p className="mt-1 text-xs text-zinc-500 dark:text-zinc-400">
                  Deblochează limite extinse și funcții complete EXYDUS.
                </p>
              </div>

              {/* 3 Selectable Subscription Rows */}
              <div className="mt-5 space-y-2.5">
                {PAID_TIERS.map((tier) => {
                  const plan = plans[tier.id];
                  const isSelected = tier.id === selectedTier;
                  const isCurrent = Boolean(profile && currentPlanId === tier.id);
                  const { final, percent } = computeDiscountedPrice(plan);

                  return (
                    <button
                      key={tier.id}
                      type="button"
                      onClick={() => setSelectedTier(tier.id)}
                      className={`group flex w-full items-center gap-3.5 rounded-2xl border px-3.5 py-3 text-left transition-all duration-300 ${
                        isSelected
                          ? "border-zinc-900 bg-zinc-950/[0.04] shadow-sm dark:border-white/55 dark:bg-white/[0.09]"
                          : "border-zinc-200/80 bg-zinc-50/60 hover:border-zinc-300 dark:border-white/10 dark:bg-white/[0.025] dark:hover:border-white/25"
                      }`}
                    >
                      {/* Animated circular radio indicator */}
                      <span
                        className={`flex h-5 w-5 shrink-0 items-center justify-center rounded-full border transition-all duration-300 ${
                          isSelected
                            ? "border-zinc-950 bg-zinc-950 dark:border-white dark:bg-white"
                            : "border-zinc-400 dark:border-zinc-500"
                        }`}
                      >
                        <span
                          className={`h-2 w-2 rounded-full bg-white transition-transform duration-300 dark:bg-black ${
                            isSelected ? "scale-100" : "scale-0"
                          }`}
                        />
                      </span>

                      {/* Title + Real limits subtitle */}
                      <div className="min-w-0 flex-1">
                        <div className="flex items-center gap-2">
                          <span className="text-sm font-semibold text-zinc-950 dark:text-white">
                            Abonament {plan.name}
                          </span>
                          {isCurrent && (
                            <span className="font-mono text-[10px] font-medium uppercase tracking-wider text-zinc-500 dark:text-zinc-300">
                              Activ
                            </span>
                          )}
                        </div>
                        <div className="mt-0.5 truncate font-mono text-[11px] tabular-nums text-zinc-500 dark:text-zinc-400">
                          {plan.dailyMessages} mesaje · {plan.dailyImages} SVG · {plan.dailyVideos} video / zi
                        </div>
                      </div>

                      {/* Price */}
                      <div className="shrink-0 text-right">
                        <div className="font-mono text-sm font-semibold tabular-nums text-zinc-950 dark:text-white">
                          {final} lei
                        </div>
                        <div className="text-[10px] text-zinc-500">
                          {percent > 0 ? (
                            <span className="line-through">{plan.priceRon} lei</span>
                          ) : (
                            "lunar"
                          )}
                        </div>
                      </div>
                    </button>
                  );
                })}
              </div>

              {/* Continue CTA */}
              <button
                type="button"
                disabled={isAlreadyActive}
                onClick={handleProceed}
                className="mt-5 flex w-full items-center justify-center gap-2 rounded-full bg-zinc-950 py-3.5 text-sm font-semibold text-white shadow-lg transition-all hover:opacity-92 active:scale-[0.99] disabled:cursor-not-allowed disabled:opacity-45 dark:bg-white dark:text-black"
              >
                {isAlreadyActive ? "Abonamentul tău curent" : "Continuă"}
              </button>

              {/* Minimal footer mirroring reference video */}
              <div className="mt-4 flex flex-wrap items-center justify-center gap-x-3 gap-y-1 text-[11px] text-zinc-500 dark:text-zinc-400">
                <span>
                  Gratuit: <strong className="text-zinc-700 dark:text-zinc-200">{freePlan.name}</strong> ({freePlan.dailyMessages} mesaje/zi)
                </span>
                <span>·</span>
                <span className="inline-flex items-center gap-1">
                  <ShieldCheck className="h-3 w-3" />
                  {stripeStatus?.configured ? "Stripe Test activ" : "Stripe Test Mode"}
                </span>
              </div>
            </div>
          ) : (
            /* Thermal Receipt Printer & Wallet Terminal (safe new-tab Stripe checkout) */
            <div key="confirm-step" className="space-y-3.5">
              {/* Compact Promo Code bar right above printer */}
              <div>
                <div className="flex gap-2">
                  <div className="relative flex-1">
                    <Tag className="pointer-events-none absolute left-3 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-zinc-400" />
                    <input
                      type="text"
                      value={promoInput}
                      onChange={(e) => setPromoInput(e.target.value.toUpperCase())}
                      placeholder="Cod promoțional (opțional)"
                      className="w-full rounded-xl border border-zinc-200 bg-zinc-50 py-1.5 pl-9 pr-3 font-mono text-xs uppercase text-zinc-950 focus:border-zinc-500 focus:outline-none dark:border-white/15 dark:bg-white/5 dark:text-white"
                    />
                  </div>
                  <button
                    type="button"
                    onClick={handleApplyPromo}
                    disabled={checkingPromo || !promoInput.trim()}
                    className="rounded-xl border border-zinc-300 bg-white px-3.5 py-1.5 text-xs font-medium text-zinc-900 hover:bg-zinc-100 disabled:opacity-40 dark:border-white/15 dark:bg-white/10 dark:text-white dark:hover:bg-white/15"
                  >
                    {checkingPromo ? "…" : "Aplică"}
                  </button>
                </div>
                {promoMessage && (
                  <p className="mt-1.5 text-center text-[11px] text-zinc-600 dark:text-zinc-400">
                    {promoMessage}
                  </p>
                )}
              </div>

              <ReceiptPrinterCheckout
                plan={activePlan}
                finalPriceRon={activePrice.final}
                discountPercent={activePrice.percent}
                promoCode={activePrice.percent > 0 ? appliedPromo?.code : undefined}
                customerEmail={profile?.email}
                stripeConfigured={Boolean(stripeStatus?.configured)}
                sessionId={checkoutSessionId}
                checkoutUrl={checkoutUrl}
                checkoutError={checkoutNotice}
                printing={loadingPlan === selectedTier}
                onGenerateSession={handleConfirmCheckout}
                onBack={() => {
                  setStep("choose");
                  setCheckoutUrl(null);
                  setCheckoutSessionId(null);
                  setCheckoutNotice(null);
                }}
              />
            </div>
          )}
        </div>
      </div>

      {/* Despre abonamente modal popover */}
      {showAbout && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/65 p-4 backdrop-blur-sm"
          onClick={() => setShowAbout(false)}
        >
          <div
            onClick={(e) => e.stopPropagation()}
            className="exydus-plan-confirm-enter w-full max-w-[460px] rounded-[26px] border border-zinc-200 bg-white/95 p-6 shadow-2xl backdrop-blur-2xl dark:border-white/15 dark:bg-zinc-950/95"
          >
            <div className="flex items-center justify-between">
              <h3 className="text-base font-semibold text-zinc-950 dark:text-white">
                Despre abonamentele EXYDUS
              </h3>
              <button
                type="button"
                onClick={() => setShowAbout(false)}
                aria-label="Închide"
                className="flex h-8 w-8 items-center justify-center rounded-full border border-zinc-200 text-zinc-600 hover:bg-zinc-100 dark:border-white/15 dark:text-zinc-300 dark:hover:bg-white/10"
              >
                <X className="h-4 w-4" />
              </button>
            </div>
            <p className="mt-2 text-xs leading-relaxed text-zinc-600 dark:text-zinc-400">
              Limitele zilnice sunt actualizate în timp real din panoul de administrare. Plățile funcționează exclusiv în <strong>Stripe Test Mode</strong> — cheile live sunt blocate automat.
            </p>
            <div className="mt-4 divide-y divide-zinc-200/80 rounded-2xl border border-zinc-200/80 text-xs dark:divide-white/10 dark:border-white/10">
              {(["free", "plus", "premium", "ultra"] as PlanId[]).map((id) => {
                const p = plans[id];
                return (
                  <div key={id} className="flex items-center justify-between px-3.5 py-2.5">
                    <div>
                      <div className="font-semibold text-zinc-950 dark:text-white">{p.name}</div>
                      <div className="font-mono text-[10px] text-zinc-500">
                        {p.dailyMessages} msg · {p.dailyImages} SVG · {p.dailyVideos} video · {p.maxUploadMb} MB
                      </div>
                    </div>
                    <div className="font-mono font-semibold tabular-nums text-zinc-950 dark:text-white">
                      {p.priceRon} lei
                    </div>
                  </div>
                );
              })}
            </div>
          </div>
        </div>
      )}
    </div>
  );
}

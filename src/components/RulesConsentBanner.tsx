import { useState } from "react";
import { Check, Shield } from "lucide-react";

interface RulesConsentBannerProps {
  onAccept: () => void;
}

export function RulesConsentBanner({ onAccept }: RulesConsentBannerProps) {
  const [checked, setChecked] = useState(false);
  const [closing, setClosing] = useState(false);
  const [nudgeKey, setNudgeKey] = useState(0);

  const handleOk = () => {
    if (!checked) {
      setNudgeKey((k) => k + 1);
      return;
    }
    if (closing) return;
    setClosing(true);
    window.setTimeout(() => {
      onAccept();
    }, 420);
  };

  return (
    <div className="pointer-events-none fixed inset-x-0 bottom-3 z-40 flex justify-center px-3 sm:bottom-4 sm:px-4">
      <div
        role="region"
        aria-label="Regulament de utilizare EXYDUS"
        className={`pointer-events-auto relative w-full max-w-2xl overflow-hidden rounded-[24px] border border-zinc-900/14 bg-white/86 p-4 shadow-[0_24px_60px_-16px_rgba(0,0,0,0.28),inset_0_1px_0_rgba(255,255,255,0.9)] backdrop-blur-2xl sm:p-5 dark:border-white/16 dark:bg-zinc-950/86 dark:shadow-[0_28px_70px_-16px_rgba(0,0,0,0.88),inset_0_1px_0_rgba(255,255,255,0.14)] ${
          closing ? "exydus-rules-exit" : "exydus-rules-enter"
        }`}
      >
        <div className="flex items-start gap-3">
          <div className="mt-0.5 flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-zinc-950 text-white dark:bg-white dark:text-zinc-950">
            <Shield className="h-4 w-4" />
          </div>
          <div className="min-w-0 flex-1">
            <h3 className="text-sm font-semibold tracking-tight text-zinc-950 dark:text-white">
              Regulament EXYDUS
            </h3>
            <ul className="mt-1.5 space-y-1 text-xs leading-relaxed text-zinc-600 dark:text-zinc-400">
              <li>• Folosește platforma cu respect, fără spam, abuzuri sau conținut ilegal.</li>
              <li>• Răspunsurile AI pot greși — verifică informațiile importante înainte de a le folosi.</li>
              <li>• Poți modifica setările de confidențialitate sau șterge definitiv contul oricând din Cont.</li>
            </ul>
          </div>
        </div>

        <div className="mt-4 flex flex-col gap-3 border-t border-zinc-200/80 pt-3.5 sm:flex-row sm:items-center sm:justify-between dark:border-zinc-800/80">
          <label
            key={nudgeKey}
            className={`group inline-flex cursor-pointer select-none items-center gap-2.5 text-xs font-medium text-zinc-800 dark:text-zinc-200 ${
              nudgeKey > 0 && !checked ? "exydus-shake" : ""
            }`}
          >
            <input
              type="checkbox"
              checked={checked}
              onChange={(e) => setChecked(e.target.checked)}
              className="peer sr-only"
            />
            <span
              className={`flex h-5 w-5 shrink-0 items-center justify-center rounded-md border transition-all duration-150 ${
                checked
                  ? "border-zinc-950 bg-zinc-950 text-white scale-100 dark:border-white dark:bg-white dark:text-zinc-950"
                  : nudgeKey > 0
                    ? "border-zinc-950 bg-zinc-100 dark:border-white dark:bg-zinc-900"
                    : "border-zinc-400 bg-white group-hover:border-zinc-900 dark:border-zinc-600 dark:bg-zinc-900 dark:group-hover:border-white"
              }`}
            >
              {checked && <Check className="exydus-check-pop h-3.5 w-3.5" strokeWidth={2.75} />}
            </span>
            <span>Am citit și sunt de acord</span>
          </label>

          <button
            type="button"
            onClick={handleOk}
            className={`inline-flex h-9 items-center justify-center rounded-full px-6 text-xs font-semibold transition-all active:scale-[0.97] whitespace-nowrap shrink-0 ${
              checked
                ? "bg-zinc-950 text-white shadow-md hover:opacity-90 dark:bg-white dark:text-zinc-950"
                : "bg-zinc-200 text-zinc-600 hover:bg-zinc-300 dark:bg-zinc-800 dark:text-zinc-400 dark:hover:bg-zinc-700"
            }`}
          >
            OK
          </button>
        </div>
      </div>
    </div>
  );
}

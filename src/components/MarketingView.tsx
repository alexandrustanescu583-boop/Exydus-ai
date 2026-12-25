import { useEffect, useState, type FormEvent } from "react";
import { Check, MessageSquareHeart, Newspaper, Rocket, Star } from "lucide-react";
import type { FeedbackEntry, NewsArticle } from "../types";
import {
  fetchNews,
  submitFeedback,
  submitWaitlist,
  type CloudUserProfile,
} from "../lib/cloudSync";
import { ExydusMark } from "./ExydusMark";
import { ExydusLoader } from "./ExydusLoader";

interface MarketingViewProps {
  section: "news" | "about" | "waitlist" | "feedback";
  referredBy?: string;
  profile: CloudUserProfile | null;
  onOpenQuickRating?: () => void;
}

function formatDate(ms?: number): string {
  if (!ms) return "";
  try {
    return new Date(ms).toLocaleDateString("ro-RO", {
      day: "2-digit",
      month: "short",
      year: "numeric",
    });
  } catch {
    return "";
  }
}

export function MarketingView({ section, referredBy, profile, onOpenQuickRating }: MarketingViewProps) {
  const [articles, setArticles] = useState<NewsArticle[]>([]);
  const [loadingNews, setLoadingNews] = useState(false);

  // Waitlist form
  const [wlEmail, setWlEmail] = useState(profile?.email || "");
  const [wlName, setWlName] = useState(profile?.displayName || "");
  const [wlInterest, setWlInterest] = useState("");
  const [wlSaving, setWlSaving] = useState(false);
  const [wlDone, setWlDone] = useState(false);
  const [wlError, setWlError] = useState<string | null>(null);

  // Feedback form
  const [fbCategory, setFbCategory] = useState<FeedbackEntry["category"]>("idee");
  const [fbRating, setFbRating] = useState(5);
  const [fbMessage, setFbMessage] = useState("");
  const [fbSaving, setFbSaving] = useState(false);
  const [fbDone, setFbDone] = useState(false);
  const [fbError, setFbError] = useState<string | null>(null);

  useEffect(() => {
    if (section === "news") {
      setLoadingNews(true);
      fetchNews()
        .then(setArticles)
        .finally(() => setLoadingNews(false));
    }
  }, [section]);

  const handleWaitlist = async (e: FormEvent) => {
    e.preventDefault();
    setWlSaving(true);
    setWlError(null);
    setWlDone(false);
    try {
      await submitWaitlist({
        email: wlEmail,
        name: wlName || undefined,
        interest: wlInterest || undefined,
        referredBy,
      });
      setWlDone(true);
      setWlInterest("");
    } catch (err) {
      setWlError(err instanceof Error ? err.message : "Nu am putut salva înscrierea.");
    } finally {
      setWlSaving(false);
    }
  };

  const handleFeedback = async (e: FormEvent) => {
    e.preventDefault();
    if (fbMessage.trim().length < 3) return;
    setFbSaving(true);
    setFbError(null);
    setFbDone(false);
    try {
      await submitFeedback({
        category: fbCategory,
        rating: fbRating,
        message: fbMessage,
        userEmail: profile?.email,
        userId: profile?.uid,
      });
      setFbDone(true);
      setFbMessage("");
    } catch (err) {
      setFbError(err instanceof Error ? err.message : "Nu am putut trimite feedbackul.");
    } finally {
      setFbSaving(false);
    }
  };

  if (section === "news") {
    return (
      <div className="relative z-10 mx-auto h-full w-full max-w-[920px] overflow-y-auto px-4 py-10 md:px-8">
        <div className="flex items-center gap-2 text-xs text-zinc-500">
          <Newspaper className="h-3.5 w-3.5" />
          <span>Publicații oficiale EXYDUS</span>
        </div>
        <h1 className="mt-1 text-3xl font-semibold tracking-tight text-zinc-950 dark:text-white">
          EXYDUS News
        </h1>
        <p className="mt-2 text-sm text-zinc-600 dark:text-zinc-400">
          Anunțuri reale și noutăți publicate direct de Fondator din panoul de administrare.
        </p>

        <div className="mt-8 space-y-5">
          {loadingNews ? (
            <div className="flex flex-col items-center gap-3 py-10 text-zinc-500">
              <ExydusLoader variant="ripple" size="md" />
              <p className="text-xs">Se încarcă articolele…</p>
            </div>
          ) : articles.length === 0 ? (
            <div className="rounded-2xl border border-zinc-200 bg-white/85 p-8 text-center text-sm text-zinc-500 dark:border-zinc-800 dark:bg-zinc-950/85">
              Nu au fost publicate încă articole EXYDUS News. Fondatorul le poate publica din Founder Dashboard → Marketing.
            </div>
          ) : (
            articles.map((art) => (
              <article
                key={art.id}
                className="rounded-2xl border border-zinc-200 bg-white/90 p-6 dark:border-zinc-800 dark:bg-zinc-950/90"
              >
                <div className="text-xs text-zinc-500">
                  {art.authorName}
                  {art.createdAtMs ? ` · ${formatDate(art.createdAtMs)}` : ""}
                </div>
                <h2 className="mt-1.5 text-xl font-semibold text-zinc-950 dark:text-white">
                  {art.title}
                </h2>
                <p className="mt-2 text-sm font-medium text-zinc-700 dark:text-zinc-300">
                  {art.summary}
                </p>
                <div className="mt-4 whitespace-pre-line text-sm leading-relaxed text-zinc-600 dark:text-zinc-400">
                  {art.body}
                </div>
              </article>
            ))
          )}
        </div>
      </div>
    );
  }

  if (section === "about") {
    return (
      <div className="relative z-10 mx-auto h-full w-full max-w-[860px] overflow-y-auto px-4 py-10 md:px-8">
        <div className="flex items-center gap-2.5 text-zinc-950 dark:text-white">
          <ExydusMark className="h-6 w-6" />
          <span className="text-xs uppercase tracking-widest text-zinc-500">Despre platformă</span>
        </div>
        <h1 className="mt-3 text-3xl font-semibold tracking-tight sm:text-4xl text-zinc-950 dark:text-white">
          About EXYDUS
        </h1>
        <div className="mt-6 space-y-5 text-sm leading-relaxed text-zinc-600 dark:text-zinc-400">
          <p>
            EXYDUS este un studio spațial monocrom (negru și alb) care adună într-un singur loc dialog rapid cu inteligență artificială, căutare web, analiză de imagini și documente, creație grafică SVG/PNG, studio video procedural WebM și colecții organizate.
          </p>
          <p>
            Platforma este construită în limba română, cu suport pentru răspunsuri în mai multe limbi, autentificare sigură prin Firebase și sincronizare în cloud pentru conturile conectate.
          </p>
          <div className="grid grid-cols-1 gap-4 pt-2 sm:grid-cols-3">
            {[
              {
                title: "Transparență",
                text: "Statisticile și stările afișate provin din date reale, fără metrici inventate.",
              },
              {
                title: "Securitate",
                text: "Cheile API rămân strict pe server, cu limitare de cereri și reguli de bază de date.",
              },
              {
                title: "Plăți în Test Mode",
                text: "Integrarea Stripe este configurată exclusiv pentru testare; plățile reale nu sunt active.",
              },
            ].map((item) => (
              <div
                key={item.title}
                className="rounded-2xl border border-zinc-200 bg-white/85 p-5 dark:border-zinc-800 dark:bg-zinc-950/85"
              >
                <h2 className="text-sm font-semibold text-zinc-950 dark:text-white">{item.title}</h2>
                <p className="mt-1.5 text-xs leading-relaxed text-zinc-600 dark:text-zinc-400">
                  {item.text}
                </p>
              </div>
            ))}
          </div>
          <p className="border-t border-zinc-200/80 pt-5 text-xs text-zinc-500 dark:border-zinc-800/80">
            Notă: această pagină nu publică date juridice sau corporative comerciale deoarece platforma se află în curs de dezvoltare și testare.
          </p>
        </div>
      </div>
    );
  }

  if (section === "waitlist") {
    return (
      <div className="relative z-10 mx-auto h-full w-full max-w-[600px] overflow-y-auto px-4 py-12 md:px-8">
        <div className="rounded-2xl border border-zinc-200 bg-white/90 p-7 dark:border-zinc-800 dark:bg-zinc-950/90">
          <div className="flex items-center gap-2 text-xs text-zinc-500">
            <Rocket className="h-3.5 w-3.5" />
            <span>Pre-lansare EXYDUS</span>
          </div>
          <h1 className="mt-1 text-2xl font-semibold text-zinc-950 dark:text-white">
            Lista de așteptare
          </h1>
          <p className="mt-2 text-xs leading-relaxed text-zinc-600 dark:text-zinc-400">
            Lasă adresa ta de email pentru a primi acces prioritar când lansăm noile module EXYDUS.
            {referredBy ? " Invitația prin link a fost atașată automat." : ""}
          </p>

          <form onSubmit={handleWaitlist} className="mt-6 space-y-3.5">
            <div>
              <label className="mb-1 block text-xs font-medium text-zinc-600 dark:text-zinc-400">
                Email *
              </label>
              <input
                type="email"
                required
                value={wlEmail}
                onChange={(e) => setWlEmail(e.target.value)}
                placeholder="nume@exemplu.ro"
                className="w-full rounded-xl border border-zinc-200 bg-zinc-50 px-3.5 py-2.5 text-sm dark:border-zinc-800 dark:bg-zinc-900 dark:text-white"
              />
            </div>
            <div>
              <label className="mb-1 block text-xs font-medium text-zinc-600 dark:text-zinc-400">
                Nume (opțional)
              </label>
              <input
                type="text"
                maxLength={80}
                value={wlName}
                onChange={(e) => setWlName(e.target.value)}
                placeholder="Cum să te numim?"
                className="w-full rounded-xl border border-zinc-200 bg-zinc-50 px-3.5 py-2.5 text-sm dark:border-zinc-800 dark:bg-zinc-900 dark:text-white"
              />
            </div>
            <div>
              <label className="mb-1 block text-xs font-medium text-zinc-600 dark:text-zinc-400">
                Ce funcție te interesează cel mai mult? (opțional)
              </label>
              <input
                type="text"
                maxLength={160}
                value={wlInterest}
                onChange={(e) => setWlInterest(e.target.value)}
                placeholder="Ex: generare video, analiză documente, API…"
                className="w-full rounded-xl border border-zinc-200 bg-zinc-50 px-3.5 py-2.5 text-sm dark:border-zinc-800 dark:bg-zinc-900 dark:text-white"
              />
            </div>
            <button
              type="submit"
              disabled={wlSaving}
              className="w-full rounded-xl bg-zinc-900 py-2.5 text-sm font-medium text-white hover:opacity-90 disabled:opacity-50 dark:bg-white dark:text-black"
            >
              {wlSaving ? "Se înscrie…" : "Înscrie-mă pe lista de așteptare"}
            </button>
          </form>

          {wlDone && (
            <div className="mt-4 flex items-center gap-2 rounded-xl border border-zinc-300 bg-zinc-50 px-3.5 py-2.5 text-xs dark:border-zinc-700 dark:bg-zinc-900">
              <Check className="h-4 w-4 shrink-0" />
              Ești pe listă! Înscrierea a fost salvată în baza de date.
            </div>
          )}
          {wlError && (
            <div className="mt-4 rounded-xl border border-zinc-300 bg-zinc-100 px-3.5 py-2.5 text-xs dark:border-zinc-700 dark:bg-zinc-900">
              {wlError}
            </div>
          )}
        </div>
      </div>
    );
  }

  return (
    <div className="relative z-10 mx-auto h-full w-full max-w-[640px] overflow-y-auto px-4 py-12 md:px-8">
      <div className="rounded-2xl border border-zinc-200 bg-white/90 p-7 dark:border-zinc-800 dark:bg-zinc-950/90">
        <div className="flex items-center gap-2 text-xs text-zinc-500">
          <MessageSquareHeart className="h-3.5 w-3.5" />
          <span>Trimite direct către Founder Dashboard</span>
        </div>
        <div className="flex flex-col gap-3 sm:flex-row sm:items-start sm:justify-between">
          <div>
            <h1 className="mt-1 text-2xl font-semibold text-zinc-950 dark:text-white">
              Feedback EXYDUS
            </h1>
            <p className="mt-2 text-xs leading-relaxed text-zinc-600 dark:text-zinc-400">
              Raportează un bug, propune o idee nouă sau spune-ne cum putem face platforma și mai rapidă.
            </p>
          </div>
          {onOpenQuickRating && (
            <button
              type="button"
              onClick={onOpenQuickRating}
              className="inline-flex h-9 shrink-0 items-center justify-center rounded-full border border-zinc-300 bg-zinc-50 px-4 text-xs font-medium text-zinc-900 transition-colors hover:bg-zinc-100 whitespace-nowrap dark:border-zinc-700 dark:bg-zinc-900 dark:text-zinc-100 dark:hover:bg-zinc-800"
            >
              Evaluare rapidă
            </button>
          )}
        </div>

        <form onSubmit={handleFeedback} className="mt-6 space-y-4">
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
            <div>
              <label className="mb-1 block text-xs font-medium text-zinc-600 dark:text-zinc-400">
                Categorie
              </label>
              <select
                value={fbCategory}
                onChange={(e) => setFbCategory(e.target.value as FeedbackEntry["category"])}
                className="w-full rounded-xl border border-zinc-200 bg-zinc-50 px-3 py-2.5 text-sm dark:border-zinc-800 dark:bg-zinc-900 dark:text-white"
              >
                <option value="idee">Idee nouă</option>
                <option value="bug">Bug / Eroare</option>
                <option value="viteza">Viteză</option>
                <option value="design">Design</option>
                <option value="altele">Altele</option>
              </select>
            </div>
            <div>
              <label className="mb-1 block text-xs font-medium text-zinc-600 dark:text-zinc-400">
                Evaluare ({fbRating}/5)
              </label>
              <div className="flex h-[42px] items-center gap-1.5 rounded-xl border border-zinc-200 bg-zinc-50 px-3 dark:border-zinc-800 dark:bg-zinc-900">
                {[1, 2, 3, 4, 5].map((n) => (
                  <button
                    key={n}
                    type="button"
                    onClick={() => setFbRating(n)}
                    aria-label={`Nota ${n}`}
                    className="p-0.5"
                  >
                    <Star
                      className={`h-4 w-4 ${
                        n <= fbRating
                          ? "fill-zinc-900 text-zinc-900 dark:fill-white dark:text-white"
                          : "text-zinc-400"
                      }`}
                    />
                  </button>
                ))}
              </div>
            </div>
          </div>

          <div>
            <label className="mb-1 block text-xs font-medium text-zinc-600 dark:text-zinc-400">
              Mesaj *
            </label>
            <textarea
              required
              minLength={3}
              maxLength={1000}
              rows={4}
              value={fbMessage}
              onChange={(e) => setFbMessage(e.target.value)}
              placeholder="Descrie pe scurt experiența ta sau ideea ta…"
              className="w-full rounded-xl border border-zinc-200 bg-zinc-50 px-3.5 py-2.5 text-sm dark:border-zinc-800 dark:bg-zinc-900 dark:text-white"
            />
          </div>

          <button
            type="submit"
            disabled={fbSaving}
            className="w-full rounded-xl bg-zinc-900 py-2.5 text-sm font-medium text-white hover:opacity-90 disabled:opacity-50 dark:bg-white dark:text-black"
          >
            {fbSaving ? "Se trimite…" : "Trimite feedback"}
          </button>
        </form>

        {fbDone && (
          <div className="mt-4 flex items-center gap-2 rounded-xl border border-zinc-300 bg-zinc-50 px-3.5 py-2.5 text-xs dark:border-zinc-700 dark:bg-zinc-900">
            <Check className="h-4 w-4 shrink-0" />
            Mulțumim! Mesajul tău a fost salvat pentru echipa EXYDUS.
          </div>
        )}
        {fbError && (
          <div className="mt-4 rounded-xl border border-zinc-300 bg-zinc-100 px-3.5 py-2.5 text-xs dark:border-zinc-700 dark:bg-zinc-900">
            {fbError}
          </div>
        )}
      </div>
    </div>
  );
}

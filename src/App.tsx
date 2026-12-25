import { useCallback, useEffect, useRef, useState } from "react";
import { onAuthStateChanged, signOut, type User } from "firebase/auth";
import { ChevronDown, Check, Moon, Snowflake, Sun, User as UserIcon, Wrench } from "lucide-react";
import type {
  AppView,
  ChatMode,
  ChatSession,
  CollectionItem,
  PlanConfig,
  PlanId,
  PlatformSettings,
  ThemeMode,
  VideoConfig,
} from "./types";
import {
  deleteChat,
  deleteCollectionItem,
  loadChats,
  loadCollection,
  saveChat,
  saveCollectionItem,
} from "./lib/db";
import { auth } from "./lib/firebase";
import {
  DEFAULT_PLANS,
  deleteCloudCollectionItem,
  ensureUserProfile,
  fetchAnnouncement,
  fetchCloudCollection,
  fetchPlansConfig,
  fetchPlatformSettings,
  hasStaffAccess,
  recordUserAiUsage,
  recordUserMediaUsage,
  ROLE_LABELS,
  saveCloudCollectionItem,
  toggleCloudFavorite,
  type CloudUserProfile,
} from "./lib/cloudSync";
import { ExydusMark } from "./components/ExydusMark";
import { StarfieldBackdrop } from "./components/StarfieldBackdrop";
import { SnowOverlay } from "./components/SnowOverlay";
import { ChatView } from "./components/ChatView";
import { ImageStudio } from "./components/ImageStudio";
import { VideoStudio } from "./components/VideoStudio";
import { CollectionView } from "./components/CollectionView";
import { PromptPacksView } from "./components/PromptPacksView";
import { CodePreviewModal } from "./components/CodePreviewModal";
import { AuthModal, type SignedInPayload } from "./components/AuthModal";
import { AccountPanel } from "./components/AccountPanel";
import { PlansView } from "./components/PlansView";
import { FounderPanel } from "./components/FounderPanel";
import { MarketingView } from "./components/MarketingView";
import { StatusView } from "./components/StatusView";
import { GlassDock } from "./components/GlassDock";
import { PageAssembleOverlay } from "./components/PageAssembleOverlay";
import { RulesConsentBanner } from "./components/RulesConsentBanner";
import { SatisfactionModal } from "./components/SatisfactionModal";

const PRIMARY_NAV: Array<{ id: AppView; label: string }> = [
  { id: "chat", label: "Chat" },
  { id: "images", label: "Imagini" },
  { id: "video", label: "Video" },
  { id: "plans", label: "Abonamente" },
  { id: "collection", label: "Colecție" },
];

const MORE_NAV: Array<{ id: AppView; label: string; desc: string }> = [
  { id: "prompts", label: "Pachete", desc: "Colecții rapide de idei" },
  { id: "news", label: "EXYDUS News", desc: "Anunțuri oficiale" },
  { id: "about", label: "About EXYDUS", desc: "Despre platformă" },
  { id: "waitlist", label: "Waitlist", desc: "Listă de așteptare" },
  { id: "feedback", label: "Feedback", desc: "Sugestii și bug-uri" },
  { id: "status", label: "Status", desc: "Servicii & actualizări" },
];

export default function App() {
  const [theme, setTheme] = useState<ThemeMode>(() => {
    try {
      const saved = localStorage.getItem("exydus_theme");
      return saved === "light" ? "light" : "dark";
    } catch {
      return "dark";
    }
  });
  const [christmasMode, setChristmasMode] = useState<boolean>(() => {
    try {
      const saved = localStorage.getItem("exydus_christmas_2026");
      return saved === null ? true : saved === "true";
    } catch {
      return true;
    }
  });
  const [view, setView] = useState<AppView>("chat");
  const [showMoreMenu, setShowMoreMenu] = useState(false);
  const moreMenuRef = useRef<HTMLDivElement | null>(null);

  const [chats, setChats] = useState<ChatSession[]>([]);
  const [activeChatId, setActiveChatId] = useState<string | null>(null);
  const [collection, setCollection] = useState<CollectionItem[]>([]);
  const [pendingChatPrompt, setPendingChatPrompt] = useState<string | null>(null);
  const [studioPrompt, setStudioPrompt] = useState<string>("");
  const [videoPreset, setVideoPreset] = useState<VideoConfig | null>(null);
  const [previewCode, setPreviewCode] = useState<{ code: string; title: string } | null>(null);
  const [toast, setToast] = useState<string | null>(null);

  // Firebase Auth, Profile, Platform Settings, Plans & Referral
  const [authUser, setAuthUser] = useState<User | null>(null);
  const [profile, setProfile] = useState<CloudUserProfile | null>(null);
  const [showAuthModal, setShowAuthModal] = useState(false);
  const hasAutoOpenedAuthRef = useRef(false);
  const [assembleRunId, setAssembleRunId] = useState(0);
  const [showAssembleOverlay, setShowAssembleOverlay] = useState(false);
  const [showRulesBanner, setShowRulesBanner] = useState(false);
  const pendingRulesAfterAssembleRef = useRef(false);
  const [showRatingModal, setShowRatingModal] = useState(false);
  const sessionActionsRef = useRef(0);
  const ratingPromptShownRef = useRef(false);
  const [announcement, setAnnouncement] = useState("");
  const [platformSettings, setPlatformSettings] = useState<PlatformSettings>({
    maintenanceMode: false,
    maintenanceMessage: "Exydus primește actualizări importante. Revenim curând pe orbită!",
  });
  const [plans, setPlans] = useState<Record<PlanId, PlanConfig>>(DEFAULT_PLANS);
  const [referredBy, setReferredBy] = useState<string | undefined>(() => {
    try {
      return sessionStorage.getItem("exydus_ref") || undefined;
    } catch {
      return undefined;
    }
  });

  const showToast = useCallback((message: string) => {
    setToast(message);
    window.setTimeout(() => {
      setToast((prev) => (prev === message ? null : prev));
    }, 2800);
  }, []);

  // Capture ?ref= and ?stripe_status= on boot
  useEffect(() => {
    try {
      const params = new URLSearchParams(window.location.search);
      const ref = params.get("ref");
      if (ref && ref.length >= 2 && ref.length <= 128) {
        sessionStorage.setItem("exydus_ref", ref);
        setReferredBy(ref);
      }
      const stripeStatus = params.get("stripe_status");
      if (stripeStatus === "success") {
        const plan = params.get("plan") || "";
        showToast(`Sesiune Stripe Test finalizată (${plan.toUpperCase() || "plan"}). Nicio taxă reală.`);
        setView("plans");
      } else if (stripeStatus === "cancel") {
        showToast("Checkout Stripe Test anulat.");
        setView("plans");
      }
    } catch {
      // ignore URL parsing errors
    }
  }, [showToast]);

  // Close "Mai mult" menu on outside click
  useEffect(() => {
    const onClick = (e: MouseEvent) => {
      if (moreMenuRef.current && !moreMenuRef.current.contains(e.target as Node)) {
        setShowMoreMenu(false);
      }
    };
    window.addEventListener("mousedown", onClick);
    return () => window.removeEventListener("mousedown", onClick);
  }, []);

  useEffect(() => {
    const root = document.documentElement;
    if (theme === "dark") {
      root.classList.add("dark");
    } else {
      root.classList.remove("dark");
    }
    try {
      localStorage.setItem("exydus_theme", theme);
    } catch {
      // ignore
    }
  }, [theme]);

  useEffect(() => {
    (async () => {
      const [loadedChats, loadedItems, loadedNote, loadedPlatform, loadedPlans] =
        await Promise.all([
          loadChats(),
          loadCollection(),
          fetchAnnouncement(),
          fetchPlatformSettings(),
          fetchPlansConfig(),
        ]);
      setChats(loadedChats);
      setCollection(loadedItems);
      setAnnouncement(loadedNote);
      setPlatformSettings(loadedPlatform);
      setPlans(loadedPlans);
      if (loadedChats.length > 0) {
        setActiveChatId(loadedChats[0].id);
      }
    })();
  }, []);

  useEffect(() => {
    const unsub = onAuthStateChanged(auth, async (user) => {
      setAuthUser(user);
      if (!user) {
        setProfile(null);
        if (!hasAutoOpenedAuthRef.current) {
          hasAutoOpenedAuthRef.current = true;
          setShowAuthModal(true);
        }
        return;
      }
      hasAutoOpenedAuthRef.current = true;
      try {
        const userProfile = await ensureUserProfile(user, referredBy);
        setProfile(userProfile);

        if (userProfile.privacyCloudSync !== false) {
          const cloudItems = await fetchCloudCollection(user.uid);
          if (cloudItems.length > 0) {
            setCollection((prev) => {
              const byId = new Map<string, CollectionItem>();
              for (const local of prev) byId.set(local.id, local);
              for (const cloud of cloudItems) {
                const existing = byId.get(cloud.id);
                byId.set(
                  cloud.id,
                  existing?.videoBlob ? { ...cloud, videoBlob: existing.videoBlob } : cloud
                );
              }
              return Array.from(byId.values()).sort((a, b) => b.createdAt - a.createdAt);
            });
          }
        }
      } catch {
        // Keep app usable even if profile sync fails temporarily
      }
    });
    return () => unsub();
  }, [referredBy]);

  const handleSaveSession = useCallback((session: ChatSession, persist = true) => {
    setChats((prev) => {
      const exists = prev.some((s) => s.id === session.id);
      const next = exists
        ? prev.map((s) => (s.id === session.id ? session : s))
        : [session, ...prev];
      next.sort((a, b) => b.updatedAt - a.updatedAt);
      return next;
    });
    setActiveChatId(session.id);
    if (persist) {
      void saveChat(session);
    }
  }, []);

  const handleNewSession = useCallback((mode: ChatMode = "spatial") => {
    const now = Date.now();
    const fresh: ChatSession = {
      id: `chat-${now}`,
      title: "Conversație nouă",
      mode,
      createdAt: now,
      updatedAt: now,
      messages: [],
    };
    setActiveChatId(fresh.id);
    setChats((prev) => [fresh, ...prev]);
    void saveChat(fresh);
  }, []);

  const handleRenameSession = useCallback(
    (id: string, newTitle: string) => {
      setChats((prev) =>
        prev.map((s) => {
          if (s.id !== id) return s;
          const updated = { ...s, title: newTitle, updatedAt: Date.now() };
          void saveChat(updated);
          return updated;
        })
      );
      showToast("Conversație redenumită");
    },
    [showToast]
  );

  const handleDeleteSession = useCallback(
    (id: string) => {
      setChats((prev) => {
        const next = prev.filter((s) => s.id !== id);
        if (activeChatId === id) {
          setActiveChatId(next[0]?.id ?? null);
        }
        return next;
      });
      void deleteChat(id);
    },
    [activeChatId]
  );

  const canAutoPromptRating = useCallback((uid: string) => {
    if (ratingPromptShownRef.current) return false;
    try {
      if (localStorage.getItem(`exydus_rating_submitted_${uid}`) === "1") return false;
      const dismissed = Number(localStorage.getItem(`exydus_rating_dismissed_at_${uid}`) || "0");
      if (dismissed > 0 && Date.now() - dismissed < 3 * 24 * 60 * 60 * 1000) return false;
      return true;
    } catch {
      return false;
    }
  }, []);

  const maybeTriggerRatingAfterAction = useCallback(
    (uid: string) => {
      sessionActionsRef.current += 1;
      if (
        sessionActionsRef.current >= 2 &&
        canAutoPromptRating(uid) &&
        !showAuthModal &&
        !showAssembleOverlay &&
        !showRulesBanner
      ) {
        ratingPromptShownRef.current = true;
        window.setTimeout(() => setShowRatingModal(true), 1200);
      }
    },
    [canAutoPromptRating, showAuthModal, showAssembleOverlay, showRulesBanner]
  );

  useEffect(() => {
    if (!authUser?.uid || !profile || showAuthModal || showAssembleOverlay || showRulesBanner || showRatingModal) {
      return;
    }
    if (!canAutoPromptRating(authUser.uid)) return;
    const timer = window.setTimeout(() => {
      if (canAutoPromptRating(authUser.uid)) {
        ratingPromptShownRef.current = true;
        setShowRatingModal(true);
      }
    }, 90_000);
    return () => window.clearTimeout(timer);
  }, [authUser?.uid, profile, showAuthModal, showAssembleOverlay, showRulesBanner, showRatingModal, canAutoPromptRating]);

  const handleAiUsage = useCallback(
    (tokens: number) => {
      if (!profile) return;
      maybeTriggerRatingAfterAction(profile.uid);
      void recordUserAiUsage(profile, tokens).then((updated) => {
        setProfile((prev) =>
          prev
            ? {
                ...prev,
                aiRequestsToday: updated.aiRequestsToday,
                aiTokensTotal: updated.aiTokensTotal,
                imagesToday: updated.imagesToday,
                videosToday: updated.videosToday,
                usageDay: updated.usageDay,
                lastActiveAtMs: Date.now(),
              }
            : null
        );
      });
    },
    [profile, maybeTriggerRatingAfterAction]
  );

  const handleMediaUsage = useCallback(
    (kind: "image" | "video") => {
      if (!profile) return;
      maybeTriggerRatingAfterAction(profile.uid);
      void recordUserMediaUsage(profile, kind).then((updated) => {
        setProfile((prev) =>
          prev
            ? {
                ...prev,
                aiRequestsToday: updated.aiRequestsToday,
                imagesToday: updated.imagesToday,
                videosToday: updated.videosToday,
                usageDay: updated.usageDay,
                lastActiveAtMs: Date.now(),
              }
            : null
        );
      });
    },
    [profile, maybeTriggerRatingAfterAction]
  );

  const handleAddToCollection = useCallback(
    (item: CollectionItem) => {
      setCollection((prev) => [item, ...prev]);
      void saveCollectionItem(item);
      if (authUser && profile?.privacyCloudSync !== false) {
        void saveCloudCollectionItem(authUser.uid, item).catch(() => {});
      }
      showToast(`Adăugat în Colecție: ${item.title}`);
    },
    [authUser, profile?.privacyCloudSync, showToast]
  );

  const handleToggleFavorite = useCallback(
    (id: string) => {
      setCollection((prev) =>
        prev.map((item) => {
          if (item.id !== id) return item;
          const updated = { ...item, favorite: !item.favorite };
          void saveCollectionItem(updated);
          if (authUser && profile?.privacyCloudSync !== false) {
            void toggleCloudFavorite(authUser.uid, id, Boolean(updated.favorite)).catch(() => {});
          }
          return updated;
        })
      );
    },
    [authUser, profile?.privacyCloudSync]
  );

  const handleDeleteCollectionItem = useCallback(
    (id: string) => {
      setCollection((prev) => prev.filter((it) => it.id !== id));
      void deleteCollectionItem(id);
      if (authUser && profile?.privacyCloudSync !== false) {
        void deleteCloudCollectionItem(authUser.uid, id).catch(() => {});
      }
      showToast("Element eliminat din Colecție");
    },
    [authUser, profile?.privacyCloudSync, showToast]
  );

  const hasAcceptedRules = useCallback((uid: string) => {
    try {
      return localStorage.getItem(`exydus_rules_accepted_${uid}`) === "1";
    } catch {
      return false;
    }
  }, []);

  const handleAuthSignedIn = useCallback(
    (info: SignedInPayload) => {
      if (info.provider === "register" || info.provider === "google") {
        pendingRulesAfterAssembleRef.current =
          info.isNewUser || !hasAcceptedRules(info.uid);
        setShowRulesBanner(false);
        setAssembleRunId((n) => n + 1);
        setShowAssembleOverlay(true);
        showToast(
          info.provider === "google"
            ? "Conectat cu Google — se pregătește Exydus"
            : "Cont creat — bine ai venit pe Exydus"
        );
      } else {
        showToast("Te-ai conectat la Exydus 🚀");
        if (!hasAcceptedRules(info.uid)) {
          setShowRulesBanner(true);
        }
      }
    },
    [hasAcceptedRules, showToast]
  );

  const handleAssembleComplete = useCallback(() => {
    setShowAssembleOverlay(false);
    if (pendingRulesAfterAssembleRef.current) {
      pendingRulesAfterAssembleRef.current = false;
      setShowRulesBanner(true);
    }
  }, []);

  const handleAcceptRules = useCallback(() => {
    if (authUser?.uid) {
      try {
        localStorage.setItem(`exydus_rules_accepted_${authUser.uid}`, "1");
      } catch {
        // ignore storage restrictions
      }
    }
    setShowRulesBanner(false);
    showToast("Regulament acceptat. Spor la creat!");
  }, [authUser?.uid, showToast]);

  const handleLogout = useCallback(async () => {
    await signOut(auth);
    setView("chat");
    setShowRulesBanner(false);
    setShowAssembleOverlay(false);
    pendingRulesAfterAssembleRef.current = false;
    showToast("Te-ai deconectat din cont");
  }, [showToast]);

  const handleAccountDeleted = useCallback(() => {
    setChats([]);
    setActiveChatId(null);
    setCollection([]);
    setProfile(null);
    setShowRulesBanner(false);
    setView("chat");
    showToast("Contul și datele tale au fost șterse definitiv");
  }, [showToast]);

  const activeSession = chats.find((c) => c.id === activeChatId) ?? null;
  const activePlanConfig = plans[profile?.plan || "free"] || DEFAULT_PLANS.free;
  const isStaff = hasStaffAccess(profile?.role);
  const roleLabel = profile ? ROLE_LABELS[profile.role] : "Cont";
  const showDock = Boolean(authUser && profile);
  const moreMenuItems = showDock
    ? MORE_NAV.filter((m) => m.id !== "prompts" && m.id !== "status")
    : MORE_NAV;
  const isMoreActive = moreMenuItems.some((m) => m.id === view);

  // Maintenance gate for non-staff members
  if (platformSettings.maintenanceMode && !isStaff) {
    return (
      <div className="relative flex h-dvh w-full flex-col items-center justify-center overflow-hidden bg-[#fafafa] px-6 text-center text-zinc-950 dark:bg-[#050506] dark:text-zinc-50">
        <StarfieldBackdrop theme={theme} />
        <div className="relative z-10 max-w-md rounded-2xl border border-zinc-200 bg-white/90 p-8 shadow-xl backdrop-blur-md dark:border-zinc-800 dark:bg-zinc-950/90">
          <div className="mx-auto mb-4 flex h-12 w-12 items-center justify-center rounded-2xl bg-zinc-900 text-white dark:bg-white dark:text-black">
            <Wrench className="h-6 w-6" />
          </div>
          <h1 className="text-2xl font-semibold tracking-tight">Mentenanță EXYDUS</h1>
          <p className="mt-3 text-sm leading-relaxed text-zinc-600 dark:text-zinc-400">
            {platformSettings.maintenanceMessage}
          </p>
          <div className="mt-6 flex flex-wrap justify-center gap-2">
            {authUser ? (
              <button
                type="button"
                onClick={handleLogout}
                className="rounded-xl border border-zinc-300 px-4 py-2 text-xs font-medium dark:border-zinc-700"
              >
                Deconectare
              </button>
            ) : (
              <button
                type="button"
                onClick={() => setShowAuthModal(true)}
                className="rounded-xl bg-zinc-900 px-4 py-2 text-xs font-medium text-white dark:bg-white dark:text-black"
              >
                Login Fondator
              </button>
            )}
          </div>
        </div>
        {showAuthModal && (
          <AuthModal
            onClose={() => setShowAuthModal(false)}
            onSignedIn={handleAuthSignedIn}
            referredBy={referredBy}
          />
        )}
      </div>
    );
  }

  return (
    <div className="relative flex h-dvh w-full flex-col overflow-hidden bg-[#fafafa] text-zinc-950 transition-colors duration-200 dark:bg-[#050506] dark:text-zinc-50">
      <StarfieldBackdrop theme={theme} />
      {christmasMode && <SnowOverlay theme={theme} />}

      {/* Clean 3-Zone Top Bar */}
      <header
        key={`hdr-${assembleRunId}`}
        className={`relative z-20 flex h-16 shrink-0 items-center justify-between gap-4 border-b border-zinc-200/80 bg-white/80 px-4 backdrop-blur-md md:gap-8 md:px-6 dark:border-zinc-800/80 dark:bg-black/65 ${
          assembleRunId > 0 ? "exydus-header-assemble" : ""
        }`}
      >
        {/* Zone 1: Brand wordmark */}
        <button
          type="button"
          onClick={() => setView("chat")}
          className="inline-flex items-center gap-2.5 text-lg font-semibold tracking-tight text-zinc-950 whitespace-nowrap shrink-0 dark:text-white"
        >
          <ExydusMark className="h-5 w-5" festive={christmasMode} />
          <span>Exydus</span>
        </button>

        {/* Zone 2: Primary nav (shown pre-login) + "Mai mult" dropdown */}
        <nav className="flex items-center gap-4 overflow-visible sm:gap-6">
          {!showDock &&
            PRIMARY_NAV.map((item) => {
              const active = view === item.id;
              return (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => setView(item.id)}
                  className={`relative hidden py-1 text-sm transition-colors whitespace-nowrap shrink-0 sm:inline-block ${
                    item.id === "chat" || item.id === "collection" ? "!inline-block" : ""
                  } ${
                    active
                      ? "font-semibold text-zinc-950 dark:text-white"
                      : "font-medium text-zinc-500 hover:text-zinc-950 dark:text-zinc-400 dark:hover:text-white"
                  }`}
                >
                  {item.label}
                  {active && (
                    <span
                      aria-hidden="true"
                      className="absolute inset-x-0 -bottom-[19px] h-[2px] bg-zinc-950 dark:bg-white"
                    />
                  )}
                </button>
              );
            })}

          <div ref={moreMenuRef} className="relative">
            <button
              type="button"
              onClick={() => setShowMoreMenu((v) => !v)}
              className={`inline-flex items-center gap-1 py-1 text-sm transition-colors whitespace-nowrap shrink-0 ${
                isMoreActive
                  ? "font-semibold text-zinc-950 dark:text-white"
                  : "font-medium text-zinc-500 hover:text-zinc-950 dark:text-zinc-400 dark:hover:text-white"
              }`}
            >
              <span>Mai mult</span>
              <ChevronDown className="h-3.5 w-3.5" />
            </button>

            {showMoreMenu && (
              <div className="absolute right-0 top-10 z-50 w-56 rounded-2xl border border-zinc-200 bg-white p-1.5 shadow-2xl dark:border-zinc-800 dark:bg-zinc-950">
                {/* Mobile access to primary routes hidden on xs when dock is not visible */}
                {!showDock && (
                  <div className="mb-1.5 border-b border-zinc-200/80 pb-1.5 sm:hidden dark:border-zinc-800/80">
                    {PRIMARY_NAV.filter((i) => i.id !== "chat" && i.id !== "collection").map((i) => (
                      <button
                        key={i.id}
                        type="button"
                        onClick={() => {
                          setView(i.id);
                          setShowMoreMenu(false);
                        }}
                        className="block w-full rounded-xl px-3 py-2 text-left text-xs font-medium text-zinc-900 hover:bg-zinc-100 dark:text-zinc-100 dark:hover:bg-zinc-900"
                      >
                        {i.label}
                      </button>
                    ))}
                  </div>
                )}
                {moreMenuItems.map((item) => (
                  <button
                    key={item.id}
                    type="button"
                    onClick={() => {
                      setView(item.id);
                      setShowMoreMenu(false);
                    }}
                    className={`block w-full rounded-xl px-3 py-2 text-left transition-colors ${
                      view === item.id
                        ? "bg-zinc-100 dark:bg-zinc-900"
                        : "hover:bg-zinc-100 dark:hover:bg-zinc-900"
                    }`}
                  >
                    <div className="text-xs font-medium text-zinc-950 dark:text-white">
                      {item.label}
                    </div>
                    <div className="text-[11px] text-zinc-500">{item.desc}</div>
                  </button>
                ))}
              </div>
            )}
          </div>
        </nav>

        {/* Zone 3: Theme toggle + Login / Account */}
        <div className="flex items-center gap-2 shrink-0">
          <button
            type="button"
            onClick={() =>
              setChristmasMode((prev) => {
                const next = !prev;
                try {
                  localStorage.setItem("exydus_christmas_2026", String(next));
                } catch {
                  // ignore storage errors
                }
                return next;
              })
            }
            aria-label={christmasMode ? "Dezactivează modul de Crăciun" : "Activează modul de Crăciun"}
            title={christmasMode ? "Mod Crăciun: Pornit" : "Mod Crăciun: Oprit"}
            className={`inline-flex h-9 w-9 items-center justify-center rounded-lg border transition-colors shrink-0 ${
              christmasMode
                ? "border-red-500/40 bg-red-500/10 text-red-500 hover:bg-red-500/15 dark:border-red-400/35 dark:bg-red-500/15 dark:text-red-300"
                : "border-zinc-300 bg-white text-zinc-500 hover:bg-zinc-100 dark:border-zinc-700 dark:bg-zinc-900 dark:text-zinc-400 dark:hover:bg-zinc-800"
            }`}
          >
            <Snowflake className="h-4 w-4" />
          </button>

          <button
            type="button"
            onClick={() => setTheme((t) => (t === "dark" ? "light" : "dark"))}
            aria-label={theme === "dark" ? "Comută pe mod alb" : "Comută pe mod negru"}
            className="inline-flex h-9 w-9 items-center justify-center rounded-lg border border-zinc-300 bg-white text-zinc-900 transition-colors hover:bg-zinc-100 shrink-0 dark:border-zinc-700 dark:bg-zinc-900 dark:text-zinc-100 dark:hover:bg-zinc-800"
          >
            {theme === "dark" ? <Sun className="h-4 w-4" /> : <Moon className="h-4 w-4" />}
          </button>

          {authUser && profile ? (
            <button
              type="button"
              onClick={() => setView(isStaff && view === "account" ? "founder" : "account")}
              className="inline-flex h-9 items-center gap-2 rounded-lg bg-zinc-900 px-3 text-xs font-medium text-white transition-opacity hover:opacity-90 whitespace-nowrap shrink-0 dark:bg-white dark:text-black"
            >
              {profile.photoURL ? (
                <img
                  src={profile.photoURL}
                  alt={profile.displayName}
                  referrerPolicy="no-referrer"
                  className="h-4 w-4 rounded-full object-cover"
                />
              ) : (
                <UserIcon className="h-3.5 w-3.5" />
              )}
              <span>{isStaff ? roleLabel : "Cont"}</span>
            </button>
          ) : (
            <button
              type="button"
              onClick={() => setShowAuthModal(true)}
              className="inline-flex h-9 items-center gap-1.5 rounded-lg bg-zinc-900 px-3.5 text-xs font-medium text-white transition-opacity hover:opacity-90 whitespace-nowrap shrink-0 dark:bg-white dark:text-black"
            >
              <span>Login</span>
            </button>
          )}
        </div>
      </header>

      {/* Main Viewport */}
      <main
        key={`main-${assembleRunId}`}
        className={`relative z-10 flex min-h-0 flex-1 overflow-hidden ${
          showDock ? (showRulesBanner ? "pb-[160px] sm:pb-[150px]" : "pb-[68px] sm:pb-[78px]") : ""
        } ${assembleRunId > 0 ? "exydus-main-assemble" : ""}`}
      >
        {view === "chat" && (
          <ChatView
            sessions={chats}
            activeSession={activeSession}
            onSelectSession={setActiveChatId}
            onNewSession={handleNewSession}
            onRenameSession={handleRenameSession}
            onDeleteSession={handleDeleteSession}
            onSaveSession={handleSaveSession}
            onAddToCollection={handleAddToCollection}
            onPreviewCode={(code, title) =>
              setPreviewCode({ code, title: title || "Previzualizare live" })
            }
            onNavigateStudio={(target, p) => {
              if (p) setStudioPrompt(p);
              setView(target);
            }}
            onNavigatePlans={() => setView("plans")}
            pendingPrompt={pendingChatPrompt}
            onClearPendingPrompt={() => setPendingChatPrompt(null)}
            announcement={announcement}
            profile={profile}
            activePlanConfig={activePlanConfig}
            onAiUsage={handleAiUsage}
            christmasMode={christmasMode}
          />
        )}

        {view === "images" && (
          <ImageStudio
            initialPrompt={studioPrompt}
            onAddToCollection={handleAddToCollection}
            profile={profile}
            activePlanConfig={activePlanConfig}
            onImageGenerated={() => handleMediaUsage("image")}
            onNavigatePlans={() => setView("plans")}
          />
        )}

        {view === "video" && (
          <VideoStudio
            initialPrompt={studioPrompt}
            initialConfig={videoPreset}
            onAddToCollection={handleAddToCollection}
            profile={profile}
            activePlanConfig={activePlanConfig}
            onVideoGenerated={() => handleMediaUsage("video")}
            onNavigatePlans={() => setView("plans")}
          />
        )}

        {view === "prompts" && (
          <PromptPacksView
            onAddToCollection={handleAddToCollection}
            onSendToStudio={(kind, p) => {
              if (kind === "chat") {
                setPendingChatPrompt(p);
                setView("chat");
              } else {
                setStudioPrompt(p);
                setView(kind);
              }
            }}
          />
        )}

        {view === "collection" && (
          <CollectionView
            items={collection}
            onToggleFavorite={handleToggleFavorite}
            onDelete={handleDeleteCollectionItem}
            onOpenVideoPreset={(cfg) => {
              setVideoPreset(cfg);
              setView("video");
            }}
            onPreviewCode={(code, title) => setPreviewCode({ code, title })}
            onSendToChat={(p) => {
              setPendingChatPrompt(p);
              setView("chat");
            }}
          />
        )}

        {view === "plans" && (
          <PlansView
            plans={plans}
            profile={profile}
            onRequireLogin={() => setShowAuthModal(true)}
          />
        )}

        {view === "account" && authUser && profile && (
          <AccountPanel
            authUser={authUser}
            profile={profile}
            activePlanConfig={activePlanConfig}
            onProfileUpdated={setProfile}
            onNavigatePlans={() => setView("plans")}
            onNavigateFounder={() => setView("founder")}
            onAccountDeleted={handleAccountDeleted}
            onLogout={handleLogout}
          />
        )}

        {view === "founder" && profile && (
          <FounderPanel
            profile={profile}
            collection={collection}
            chats={chats}
            announcement={announcement}
            onAnnouncementChange={setAnnouncement}
            platformSettings={platformSettings}
            onPlatformSettingsChange={setPlatformSettings}
            plans={plans}
            onPlansChange={setPlans}
          />
        )}

        {(view === "news" || view === "about" || view === "waitlist" || view === "feedback") && (
          <MarketingView
            section={view}
            referredBy={referredBy}
            profile={profile}
            onOpenQuickRating={() => setShowRatingModal(true)}
          />
        )}

        {view === "status" && <StatusView platformSettings={platformSettings} />}
      </main>

      {showAuthModal && (
        <AuthModal
          onClose={() => setShowAuthModal(false)}
          onSignedIn={handleAuthSignedIn}
          referredBy={referredBy}
        />
      )}

      {showAssembleOverlay && (
        <PageAssembleOverlay onComplete={handleAssembleComplete} />
      )}

      {previewCode && (
        <CodePreviewModal
          code={previewCode.code}
          title={previewCode.title}
          onClose={() => setPreviewCode(null)}
        />
      )}

      {showDock && !showRulesBanner && (
        <GlassDock
          activeView={view}
          onSelect={(next) => setView(next)}
          isFounder={isStaff}
          panelLabel={roleLabel}
          assembleKey={assembleRunId}
        />
      )}

      {showDock && showRulesBanner && (
        <RulesConsentBanner onAccept={handleAcceptRules} />
      )}

      {showRatingModal && (
        <SatisfactionModal
          profile={profile}
          onDismiss={() => {
            setShowRatingModal(false);
            if (authUser?.uid) {
              try {
                localStorage.setItem(
                  `exydus_rating_dismissed_at_${authUser.uid}`,
                  String(Date.now())
                );
              } catch {
                // ignore storage errors
              }
            }
          }}
          onSubmitted={(label) => {
            setShowRatingModal(false);
            if (authUser?.uid) {
              try {
                localStorage.setItem(`exydus_rating_submitted_${authUser.uid}`, "1");
              } catch {
                // ignore storage errors
              }
            }
            showToast(`Mulțumim pentru evaluare (${label})!`);
          }}
        />
      )}

      {toast && (
        <div
          role="status"
          className={`fixed right-5 z-50 inline-flex items-center gap-2 rounded-xl border border-zinc-200 bg-white px-4 py-2.5 text-xs font-medium text-zinc-950 shadow-lg dark:border-zinc-800 dark:bg-zinc-900 dark:text-white ${
            showRulesBanner
              ? "bottom-56 sm:bottom-48"
              : showDock
                ? "bottom-20 sm:bottom-24"
                : "bottom-5"
          }`}
        >
          <Check className="h-3.5 w-3.5" />
          <span className="max-w-xs truncate">{toast}</span>
        </div>
      )}
    </div>
  );
}

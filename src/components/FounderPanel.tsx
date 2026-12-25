import { useEffect, useMemo, useState, type FormEvent } from "react";
import {
  Activity,
  BarChart3,
  Check,
  Download,
  Megaphone,
  Plus,
  RefreshCw,
  Search,
  Send,
  ShieldCheck,
  Tag,
  Trash2,
  UserCog,
  Users,
  Wallet,
  Wrench,
} from "lucide-react";
import type {
  ChangelogEntry,
  ChatSession,
  CollectionItem,
  ExpenseEntry,
  FeedbackEntry,
  NewsArticle,
  PlanConfig,
  PlanId,
  PlatformSettings,
  PromoCode,
  ServerStatus,
  StatusIncident,
  UserRole,
  WaitlistEntry,
} from "../types";
import {
  createChangelog,
  createExpense,
  createIncident,
  createNews,
  createPromo,
  deleteChangelog,
  deleteExpense,
  deleteFeedback,
  deleteIncident,
  deleteNews,
  deletePromo,
  deleteWaitlist,
  fetchAllUsersForFounder,
  fetchChangelog,
  fetchExpenses,
  fetchFeedback,
  fetchIncidents,
  fetchNews,
  fetchPromos,
  fetchWaitlist,
  hasAdminAccess,
  hasStaffAccess,
  PLAN_ORDER,
  ROLE_LABELS,
  saveAnnouncement,
  savePlansConfig,
  savePlatformSettings,
  toggleFeedbackResolved,
  togglePromoActive,
  updateIncidentStatus,
  updateUserByFounder,
  type CloudUserProfile,
} from "../lib/cloudSync";
import { ExydusMark } from "./ExydusMark";

type AdminTab = "overview" | "users" | "plans" | "finance" | "marketing" | "status" | "team";

interface FounderPanelProps {
  profile: CloudUserProfile;
  collection: CollectionItem[];
  chats: ChatSession[];
  announcement: string;
  onAnnouncementChange: (text: string) => void;
  platformSettings: PlatformSettings;
  onPlatformSettingsChange: (next: PlatformSettings) => void;
  plans: Record<PlanId, PlanConfig>;
  onPlansChange: (next: Record<PlanId, PlanConfig>) => void;
}

const PLAN_COLORS: Record<PlanId, string> = {
  free: "#71717a",
  plus: "#6366f1",
  premium: "#a855f7",
  ultra: "#f4f4f5",
};

const GLASS_CARD =
  "rounded-[22px] border border-zinc-900/10 bg-white/58 p-5 shadow-[0_14px_40px_-16px_rgba(15,23,42,0.18),inset_0_1px_0_rgba(255,255,255,0.75)] backdrop-blur-2xl dark:border-white/10 dark:bg-white/[0.045] dark:shadow-[0_20px_50px_-20px_rgba(0,0,0,0.85),inset_0_1px_0_rgba(255,255,255,0.1)]";

const GLASS_INPUT =
  "w-full rounded-xl border border-zinc-900/12 bg-white/65 px-3 py-2 text-xs text-zinc-950 placeholder:text-zinc-500 focus:border-zinc-900/35 focus:outline-none dark:border-white/12 dark:bg-black/35 dark:text-zinc-100 dark:placeholder:text-zinc-500 dark:focus:border-white/35";

function GlassSkeletonView({ tab }: { tab: AdminTab }) {
  if (tab === "overview") {
    return (
      <div className="space-y-4">
        <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
          {[0, 1, 2, 3].map((i) => (
            <div
              key={i}
              className="h-28 rounded-[22px] border border-zinc-900/8 dark:border-white/8 exydus-glass-skeleton"
            />
          ))}
        </div>
        <div className="grid grid-cols-1 gap-4 lg:grid-cols-12">
          <div className="h-64 rounded-[22px] border border-zinc-900/8 lg:col-span-8 dark:border-white/8 exydus-glass-skeleton" />
          <div className="h-64 rounded-[22px] border border-zinc-900/8 lg:col-span-4 dark:border-white/8 exydus-glass-skeleton" />
        </div>
        <div className="grid grid-cols-1 gap-4 lg:grid-cols-12">
          <div className="h-52 rounded-[22px] border border-zinc-900/8 lg:col-span-7 dark:border-white/8 exydus-glass-skeleton" />
          <div className="h-52 rounded-[22px] border border-zinc-900/8 lg:col-span-5 dark:border-white/8 exydus-glass-skeleton" />
        </div>
      </div>
    );
  }
  return (
    <div className="space-y-4">
      <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
        {[0, 1, 2].map((i) => (
          <div
            key={i}
            className="h-24 rounded-[22px] border border-zinc-900/8 dark:border-white/8 exydus-glass-skeleton"
          />
        ))}
      </div>
      <div className="h-72 rounded-[22px] border border-zinc-900/8 dark:border-white/8 exydus-glass-skeleton" />
    </div>
  );
}

export function FounderPanel({
  profile,
  collection,
  chats,
  announcement,
  onAnnouncementChange,
  platformSettings,
  onPlatformSettingsChange,
  plans,
  onPlansChange,
}: FounderPanelProps) {
  const isStaff = hasStaffAccess(profile.role);
  const isAdmin = hasAdminAccess(profile.role);
  const isFounder = profile.role === "fondator";

  const [tab, setTab] = useState<AdminTab>("overview");
  const [transitioning, setTransitioning] = useState(true);
  const [initialLoading, setInitialLoading] = useState(true);
  const [searchQuery, setSearchQuery] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [toastMsg, setToastMsg] = useState<string | null>(null);

  // Real datasets from Firestore & Express server
  const [serverStatus, setServerStatus] = useState<ServerStatus | null>(null);
  const [users, setUsers] = useState<CloudUserProfile[]>([]);
  const [promos, setPromos] = useState<PromoCode[]>([]);
  const [expenses, setExpenses] = useState<ExpenseEntry[]>([]);
  const [waitlist, setWaitlist] = useState<WaitlistEntry[]>([]);
  const [feedback, setFeedback] = useState<FeedbackEntry[]>([]);
  const [news, setNews] = useState<NewsArticle[]>([]);
  const [incidents, setIncidents] = useState<StatusIncident[]>([]);
  const [changelog, setChangelog] = useState<ChangelogEntry[]>([]);

  // Form states
  const [noteInput, setNoteInput] = useState(announcement);
  const [maintMode, setMaintMode] = useState(platformSettings.maintenanceMode);
  const [maintMsg, setMaintMsg] = useState(platformSettings.maintenanceMessage);
  const [draftPlans, setDraftPlans] = useState<Record<PlanId, PlanConfig>>(plans);

  const [promoCode, setPromoCode] = useState("");
  const [promoDiscount, setPromoDiscount] = useState(20);
  const [promoMaxUses, setPromoMaxUses] = useState(50);
  const [promoScope, setPromoScope] = useState<PromoCode["planScope"]>("all");

  const [expTitle, setExpTitle] = useState("");
  const [expCategory, setExpCategory] = useState<ExpenseEntry["category"]>("api");
  const [expAmount, setExpAmount] = useState("");
  const [expNote, setExpNote] = useState("");

  const [newsTitle, setNewsTitle] = useState("");
  const [newsSummary, setNewsSummary] = useState("");
  const [newsBody, setNewsBody] = useState("");

  const [incTitle, setIncTitle] = useState("");
  const [incSeverity, setIncSeverity] = useState<StatusIncident["severity"]>("minor");
  const [incStatus, setIncStatus] = useState<StatusIncident["status"]>("investigare");
  const [incDetails, setIncDetails] = useState("");

  const [clVersion, setClVersion] = useState("1.2.0");
  const [clTitle, setClTitle] = useState("");
  const [clNotes, setClNotes] = useState("");

  const flash = (msg: string) => {
    setToastMsg(msg);
    window.setTimeout(() => setToastMsg((prev) => (prev === msg ? null : prev)), 2400);
  };

  useEffect(() => setNoteInput(announcement), [announcement]);
  useEffect(() => {
    setMaintMode(platformSettings.maintenanceMode);
    setMaintMsg(platformSettings.maintenanceMessage);
  }, [platformSettings]);
  useEffect(() => setDraftPlans(plans), [plans]);

  // Smooth glass skeleton transition whenever switching tabs (2027 dashboard feel)
  const switchTab = (next: AdminTab) => {
    if (next === tab) return;
    setTab(next);
    setError(null);
    setTransitioning(true);
    window.setTimeout(() => setTransitioning(false), 260);
  };

  const reloadAll = async () => {
    if (!isStaff) return;
    setError(null);
    setInitialLoading(true);
    try {
      const [st, us, wl, fb, nw, inc, cl, pr, ex] = await Promise.all([
        fetch("/api/status").then((r) => r.json()).catch(() => null),
        fetchAllUsersForFounder().catch(() => []),
        fetchWaitlist().catch(() => []),
        fetchFeedback().catch(() => []),
        fetchNews().catch(() => []),
        fetchIncidents().catch(() => []),
        fetchChangelog().catch(() => []),
        isAdmin ? fetchPromos().catch(() => []) : Promise.resolve([]),
        isAdmin ? fetchExpenses().catch(() => []) : Promise.resolve([]),
      ]);
      if (st) setServerStatus(st);
      setUsers(us);
      setWaitlist(wl);
      setFeedback(fb);
      setNews(nw);
      setIncidents(inc);
      setChangelog(cl);
      setPromos(pr);
      setExpenses(ex);
    } finally {
      setInitialLoading(false);
      window.setTimeout(() => setTransitioning(false), 260);
    }
  };

  useEffect(() => {
    void reloadAll();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [isStaff, isAdmin]);

  // Real computed metrics (zero fake numbers)
  const now = Date.now();
  const active24h = users.filter((u) => u.lastActiveAtMs && now - u.lastActiveAtMs <= 86_400_000).length;
  const active7d = users.filter((u) => u.lastActiveAtMs && now - u.lastActiveAtMs <= 7 * 86_400_000).length;
  const planCounts: Record<PlanId, number> = { free: 0, plus: 0, premium: 0, ultra: 0 };
  for (const u of users) {
    const p: PlanId = u.plan || "free";
    planCounts[p] += 1;
  }
  const staffCount = users.filter((u) => hasStaffAccess(u.role)).length;
  const estimatedMrrRon =
    planCounts.plus * plans.plus.priceRon +
    planCounts.premium * plans.premium.priceRon +
    planCounts.ultra * plans.ultra.priceRon;
  const totalExpensesRon = expenses.reduce((sum, e) => sum + e.amountRon, 0);
  const netBalanceRon = estimatedMrrRon - totalExpensesRon;

  const q = searchQuery.trim().toLowerCase();
  const filteredUsers = useMemo(
    () =>
      q
        ? users.filter(
            (u) =>
              u.displayName.toLowerCase().includes(q) ||
              u.email.toLowerCase().includes(q) ||
              u.role.toLowerCase().includes(q)
          )
        : users,
    [users, q]
  );

  const filteredFeedback = useMemo(
    () =>
      q
        ? feedback.filter(
            (f) =>
              f.message.toLowerCase().includes(q) ||
              f.category.toLowerCase().includes(q) ||
              (f.userEmail || "").toLowerCase().includes(q)
          )
        : feedback,
    [feedback, q]
  );

  if (!isStaff) {
    return (
      <div className="relative z-10 mx-auto flex h-full max-w-lg items-center justify-center px-6 text-center">
        <div className={GLASS_CARD}>
          <ShieldCheck className="mx-auto h-9 w-9 text-zinc-400" />
          <h2 className="mt-3 text-lg font-semibold">Acces restricționat</h2>
          <p className="mt-2 text-xs text-zinc-500">
            Panoul de administrare este disponibil exclusiv pentru rolurile Staff, Admin și Fondator EXYDUS.
          </p>
        </div>
      </div>
    );
  }

  // Real endpoint chart series from server status
  const aiSeries = [
    { label: "Chat", value: serverStatus?.aiUsage.byEndpoint.chat || 0 },
    { label: "SVG Art", value: serverStatus?.aiUsage.byEndpoint.svgArt || 0 },
    { label: "Video", value: serverStatus?.aiUsage.byEndpoint.videoDirector || 0 },
    { label: "Pachete", value: serverStatus?.aiUsage.byEndpoint.promptPack || 0 },
    { label: "Limit", value: serverStatus?.aiUsage.rateLimitBlocked || 0 },
    { label: "Mod", value: serverStatus?.aiUsage.moderationBlocked || 0 },
  ];
  const maxAiVal = Math.max(1, ...aiSeries.map((s) => s.value));

  // Donut arcs for real plan distribution
  const totalUsersForDonut = Math.max(1, users.length);
  const donutRadius = 46;
  const donutCirc = 2 * Math.PI * donutRadius;
  let cumulative = 0;
  const donutSegments = PLAN_ORDER.map((id) => {
    const count = planCounts[id];
    const frac = count / totalUsersForDonut;
    const len = frac * donutCirc;
    const offset = -cumulative;
    cumulative += len;
    return { id, count, pct: Math.round(frac * 100), len, offset, color: PLAN_COLORS[id] };
  });

  // Action handlers
  const handleSaveAnnouncement = async () => {
    if (!isAdmin) return;
    setError(null);
    try {
      const cleaned = noteInput.trim().slice(0, 240);
      await saveAnnouncement(profile.uid, profile.displayName, cleaned);
      onAnnouncementChange(cleaned);
      flash("Anunț oficial publicat");
    } catch (err) {
      setError(err instanceof Error ? err.message : "Nu am putut publica anunțul.");
    }
  };

  const handleSaveMaintenance = async () => {
    if (!isAdmin) return;
    setError(null);
    try {
      const next: PlatformSettings = {
        maintenanceMode: maintMode,
        maintenanceMessage: maintMsg.trim() || "Exydus primește actualizări importante.",
      };
      await savePlatformSettings(profile.uid, next);
      onPlatformSettingsChange(next);
      flash(maintMode ? "Mod mentenanță ACTIVAT" : "Mod mentenanță OPRIT");
    } catch (err) {
      setError(err instanceof Error ? err.message : "Nu am putut salva setările de mentenanță.");
    }
  };

  const handleUserUpdate = async (
    uid: string,
    updates: { plan?: PlanId; suspended?: boolean; role?: UserRole }
  ) => {
    setError(null);
    try {
      await updateUserByFounder(uid, updates);
      setUsers((prev) => prev.map((u) => (u.uid === uid ? { ...u, ...updates } : u)));
      flash("Utilizator actualizat");
    } catch (err) {
      setError(err instanceof Error ? err.message : "Nu am putut actualiza utilizatorul.");
    }
  };

  const handleSavePlans = async () => {
    if (!isAdmin) return;
    setError(null);
    try {
      await savePlansConfig(profile.uid, draftPlans);
      onPlansChange(draftPlans);
      flash("Limitele abonamentelor au fost salvate");
    } catch (err) {
      setError(err instanceof Error ? err.message : "Nu am putut salva limitele.");
    }
  };

  const handleAddPromo = async (e: FormEvent) => {
    e.preventDefault();
    if (!isAdmin) return;
    setError(null);
    try {
      await createPromo(profile.uid, {
        code: promoCode,
        discountPercent: promoDiscount,
        maxUses: promoMaxUses,
        planScope: promoScope,
      });
      setPromoCode("");
      setPromos(await fetchPromos());
      flash("Cod promoțional creat");
    } catch (err) {
      setError(err instanceof Error ? err.message : "Nu am putut crea codul.");
    }
  };

  const handleAddExpense = async (e: FormEvent) => {
    e.preventDefault();
    if (!isAdmin) return;
    const amount = Number(expAmount);
    if (!expTitle.trim() || !Number.isFinite(amount) || amount < 0) return;
    setError(null);
    try {
      await createExpense(profile.uid, {
        title: expTitle,
        category: expCategory,
        amountRon: amount,
        note: expNote || undefined,
      });
      setExpTitle("");
      setExpAmount("");
      setExpNote("");
      setExpenses(await fetchExpenses());
      flash("Cheltuială înregistrată");
    } catch (err) {
      setError(err instanceof Error ? err.message : "Nu am putut adăuga cheltuiala.");
    }
  };

  const handleAddNews = async (e: FormEvent) => {
    e.preventDefault();
    if (!isAdmin || !newsTitle.trim() || !newsSummary.trim() || !newsBody.trim()) return;
    setError(null);
    try {
      await createNews(profile.uid, profile.displayName, {
        title: newsTitle,
        summary: newsSummary,
        body: newsBody,
      });
      setNewsTitle("");
      setNewsSummary("");
      setNewsBody("");
      setNews(await fetchNews());
      flash("Articol EXYDUS News publicat");
    } catch (err) {
      setError(err instanceof Error ? err.message : "Nu am putut publica articolul.");
    }
  };

  const handleAddIncident = async (e: FormEvent) => {
    e.preventDefault();
    if (!incTitle.trim()) return;
    setError(null);
    try {
      await createIncident(profile.uid, {
        title: incTitle,
        severity: incSeverity,
        status: incStatus,
        details: incDetails || undefined,
      });
      setIncTitle("");
      setIncDetails("");
      setIncidents(await fetchIncidents());
      flash("Incident adăugat");
    } catch (err) {
      setError(err instanceof Error ? err.message : "Nu am putut adăuga incidentul.");
    }
  };

  const handleAddChangelog = async (e: FormEvent) => {
    e.preventDefault();
    if (!clVersion.trim() || !clTitle.trim() || !clNotes.trim()) return;
    setError(null);
    try {
      await createChangelog(profile.uid, {
        version: clVersion,
        title: clTitle,
        notes: clNotes,
      });
      setClTitle("");
      setClNotes("");
      setChangelog(await fetchChangelog());
      flash("Actualizare adăugată în istoric");
    } catch (err) {
      setError(err instanceof Error ? err.message : "Nu am putut adăuga actualizarea.");
    }
  };

  const handleExportBackup = () => {
    if (!isAdmin) return;
    const payload = {
      exportedAt: new Date().toISOString(),
      version: serverStatus?.version || "1.2.0",
      metrics: {
        usersCount: users.length,
        staffCount,
        active24h,
        active7d,
        planCounts,
        estimatedMrrRon,
        totalExpensesRon,
      },
      chatsCount: chats.length,
      collectionCount: collection.length,
      expenses,
      promos,
      waitlist,
      feedback,
    };
    const blob = new Blob([JSON.stringify(payload, null, 2)], { type: "application/json" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = "exydus-admin-backup.json";
    a.click();
    URL.revokeObjectURL(url);
  };

  // Sidebar groups matching the sleek 2027 glass dashboard layout
  const navGroups: Array<{
    title: string;
    items: Array<{ id: AdminTab; label: string; icon: typeof BarChart3; badge?: number }>;
  }> = [
    {
      title: "Principal",
      items: [
        { id: "overview", label: "Sumar", icon: BarChart3 },
        { id: "users", label: "Utilizatori", icon: Users, badge: users.length },
        {
          id: "marketing",
          label: "Marketing",
          icon: Megaphone,
          badge: feedback.filter((f) => !f.resolved).length || undefined,
        },
      ],
    },
    {
      title: "Operațiuni",
      items: [
        ...(isAdmin
          ? [
              { id: "finance" as AdminTab, label: "Finanțe", icon: Wallet },
              { id: "plans" as AdminTab, label: "Planuri & Promo", icon: Tag },
            ]
          : []),
        { id: "status", label: "Status & Server", icon: Activity },
      ],
    },
    ...(isFounder
      ? [
          {
            title: "Echipă",
            items: [{ id: "team" as AdminTab, label: "Staff & Roluri", icon: UserCog, badge: staffCount }],
          },
        ]
      : []),
  ];

  const firstName = (profile.displayName || "Admin").split(" ")[0];
  const tabTitle: Record<AdminTab, string> = {
    overview: `Bună, ${firstName}`,
    users: "Utilizatori",
    plans: "Planuri & Promo",
    finance: "Finanțe",
    marketing: "Marketing",
    status: "Status & Server",
    team: "Staff & Roluri",
  };

  return (
    <div className="relative z-10 flex h-full w-full items-stretch justify-center overflow-hidden p-2 sm:p-4 lg:p-5">
      {/* Subtle Ambient Cosmic Aurora Wash behind frosted glass panel */}
      <div
        aria-hidden="true"
        className="pointer-events-none absolute inset-0 overflow-hidden"
      >
        <div className="absolute -left-24 top-10 h-80 w-80 rounded-full bg-indigo-500/16 blur-[110px] dark:bg-indigo-500/18" />
        <div className="absolute right-10 top-1/3 h-96 w-96 rounded-full bg-purple-500/12 blur-[120px] dark:bg-violet-500/15" />
        <div className="absolute bottom-0 left-1/3 h-72 w-96 rounded-full bg-zinc-400/18 blur-[100px] dark:bg-zinc-500/10" />
      </div>

      {/* Frosted Glass Window Shell */}
      <div className="relative z-10 flex h-full w-full max-w-[1380px] flex-col overflow-hidden rounded-[26px] border border-zinc-900/12 bg-white/46 shadow-[0_32px_90px_-24px_rgba(15,23,42,0.28),inset_0_1px_0_rgba(255,255,255,0.85)] backdrop-blur-2xl md:flex-row dark:border-white/12 dark:bg-[#09090d]/62 dark:shadow-[0_36px_96px_-20px_rgba(0,0,0,0.9),inset_0_1px_0_rgba(255,255,255,0.12)]">
        {/* LEFT GLASS SIDEBAR (Desktop) */}
        <aside className="hidden w-[236px] shrink-0 flex-col justify-between border-r border-zinc-900/10 bg-white/35 p-4 md:flex dark:border-white/10 dark:bg-white/[0.025]">
          <div className="space-y-5">
            <div className="flex items-center justify-between px-1">
              <div className="flex items-center gap-2.5">
                <div className="flex h-8 w-8 items-center justify-center rounded-xl bg-zinc-950 text-white shadow-sm dark:bg-white dark:text-zinc-950">
                  <ExydusMark className="h-4 w-4" />
                </div>
                <div className="min-w-0">
                  <div className="truncate text-sm font-semibold tracking-tight text-zinc-950 dark:text-white">
                    Exydus
                  </div>
                  <div className="text-[11px] text-zinc-500">
                    {ROLE_LABELS[profile.role]} Console
                  </div>
                </div>
              </div>
            </div>

            {/* Compact Sidebar Search */}
            <div className="relative">
              <Search className="pointer-events-none absolute left-3 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-zinc-400" />
              <input
                type="search"
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                placeholder="Caută rapid…"
                className="w-full rounded-xl border border-zinc-900/10 bg-white/55 py-2 pl-8 pr-3 text-xs text-zinc-950 placeholder:text-zinc-500 focus:border-zinc-900/30 focus:outline-none dark:border-white/10 dark:bg-white/[0.04] dark:text-white dark:placeholder:text-zinc-500 dark:focus:border-white/30"
              />
            </div>

            {/* Grouped Navigation */}
            <nav className="space-y-4">
              {navGroups.map((group) => (
                <div key={group.title} className="space-y-1">
                  <div className="px-2.5 text-[11px] font-medium text-zinc-500">
                    {group.title}
                  </div>
                  {group.items.map((item) => {
                    const Icon = item.icon;
                    const active = tab === item.id;
                    return (
                      <button
                        key={item.id}
                        type="button"
                        onClick={() => switchTab(item.id)}
                        className={`flex w-full items-center justify-between gap-2 rounded-xl px-2.5 py-2 text-xs font-medium transition-all ${
                          active
                            ? "bg-zinc-950 text-white shadow-sm dark:bg-white/14 dark:text-white dark:shadow-[inset_0_1px_0_rgba(255,255,255,0.18)]"
                            : "text-zinc-600 hover:bg-zinc-950/6 hover:text-zinc-950 dark:text-zinc-400 dark:hover:bg-white/[0.06] dark:hover:text-white"
                        }`}
                      >
                        <span className="flex items-center gap-2.5 truncate">
                          <Icon className="h-3.5 w-3.5 shrink-0" />
                          <span className="truncate">{item.label}</span>
                        </span>
                        {item.badge !== undefined && item.badge > 0 && (
                          <span className="font-mono text-[11px] tabular-nums opacity-70">
                            {item.badge}
                          </span>
                        )}
                      </button>
                    );
                  })}
                </div>
              ))}
            </nav>
          </div>

          {/* Bottom Role Card */}
          <div className="mt-4 flex items-center gap-2.5 rounded-2xl border border-zinc-900/10 bg-white/50 p-2.5 dark:border-white/10 dark:bg-white/[0.04]">
            {profile.photoURL ? (
              <img
                src={profile.photoURL}
                alt={profile.displayName}
                referrerPolicy="no-referrer"
                className="h-8 w-8 shrink-0 rounded-xl object-cover"
              />
            ) : (
              <div className="flex h-8 w-8 shrink-0 items-center justify-center rounded-xl bg-zinc-950 text-[11px] font-semibold text-white dark:bg-white dark:text-zinc-950">
                {firstName.slice(0, 2).toUpperCase()}
              </div>
            )}
            <div className="min-w-0">
              <div className="truncate text-xs font-semibold text-zinc-950 dark:text-white">
                {profile.displayName}
              </div>
              <div className="truncate text-[11px] text-zinc-500">
                Rol: {ROLE_LABELS[profile.role]}
              </div>
            </div>
          </div>
        </aside>

        {/* MAIN VIEWPORT */}
        <div className="flex min-w-0 flex-1 flex-col overflow-hidden">
          {/* Header Bar */}
          <header className="flex shrink-0 flex-col gap-3 border-b border-zinc-900/10 bg-white/25 px-4 py-3.5 sm:flex-row sm:items-center sm:justify-between sm:px-6 dark:border-white/10 dark:bg-white/[0.015]">
            <div className="min-w-0">
              <h1 className="truncate text-xl font-semibold tracking-tight text-zinc-950 sm:text-2xl dark:text-white">
                {tabTitle[tab]}
              </h1>
              <p className="mt-0.5 truncate text-[11px] text-zinc-500">
                EXYDUS v{serverStatus?.version || "1.2.0"} · Acces {ROLE_LABELS[profile.role]} · Date reale din Firestore & server
              </p>
            </div>
            <div className="flex items-center gap-2 shrink-0">
              <button
                type="button"
                onClick={reloadAll}
                className="inline-flex h-9 items-center gap-1.5 rounded-xl border border-zinc-900/12 bg-white/55 px-3 text-xs font-medium text-zinc-900 transition-colors hover:bg-white/85 whitespace-nowrap dark:border-white/12 dark:bg-white/[0.06] dark:text-white dark:hover:bg-white/[0.12]"
              >
                <RefreshCw className={`h-3.5 w-3.5 ${initialLoading ? "exydus-loader-orbit" : ""}`} />
                <span>Reîncarcă</span>
              </button>
              {isAdmin && (
                <button
                  type="button"
                  onClick={handleExportBackup}
                  className="inline-flex h-9 items-center gap-1.5 rounded-xl bg-zinc-950 px-3.5 text-xs font-medium text-white transition-opacity hover:opacity-90 whitespace-nowrap dark:bg-white dark:text-zinc-950"
                >
                  <Download className="h-3.5 w-3.5" />
                  <span>Backup JSON</span>
                </button>
              )}
            </div>
          </header>

          {/* Mobile Horizontal Nav Strip */}
          <div className="flex shrink-0 gap-1 overflow-x-auto border-b border-zinc-900/8 px-3 py-2 md:hidden dark:border-white/8">
            {navGroups.flatMap((g) => g.items).map((item) => {
              const Icon = item.icon;
              const active = tab === item.id;
              return (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => switchTab(item.id)}
                  className={`inline-flex shrink-0 items-center gap-1.5 rounded-xl px-3 py-1.5 text-xs font-medium whitespace-nowrap ${
                    active
                      ? "bg-zinc-950 text-white dark:bg-white/16 dark:text-white"
                      : "text-zinc-600 dark:text-zinc-400"
                  }`}
                >
                  <Icon className="h-3.5 w-3.5" />
                  <span>{item.label}</span>
                </button>
              );
            })}
          </div>

          {/* Scrollable Content Stage */}
          <div className="min-h-0 flex-1 overflow-y-auto px-4 py-4 sm:px-6 sm:py-5">
            {toastMsg && (
              <div className="exydus-step-in mb-4 inline-flex items-center gap-2 rounded-xl border border-zinc-900/12 bg-white/80 px-3.5 py-2 text-xs font-medium text-zinc-950 shadow-sm dark:border-white/15 dark:bg-white/10 dark:text-white">
                <Check className="h-3.5 w-3.5" />
                {toastMsg}
              </div>
            )}
            {error && (
              <div className="mb-4 rounded-xl border border-zinc-400/40 bg-zinc-900/5 px-4 py-2.5 text-xs text-zinc-900 dark:border-white/18 dark:bg-white/[0.06] dark:text-zinc-100">
                {error}
              </div>
            )}

            {/* Shimmer Skeleton Transition on Tab Switch (like 2027 video!) */}
            {transitioning || initialLoading ? (
              <GlassSkeletonView tab={tab} />
            ) : (
              <div key={tab} className="exydus-glass-reveal space-y-5">
                {/* ================= OVERVIEW ================= */}
                {tab === "overview" && (
                  <>
                    {/* 4 Glass Bento KPI Cards */}
                    <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
                      {[
                        {
                          label: "Utilizatori totali",
                          value: String(users.length),
                          sub: `${active24h} activi / 24h · ${active7d} / 7z`,
                        },
                        {
                          label: "MRR estimat (planuri)",
                          value: `${estimatedMrrRon} lei`,
                          sub: "Test Mode · fără plăți reale",
                        },
                        {
                          label: "Cheltuieli reale",
                          value: isAdmin ? `${totalExpensesRon.toFixed(2)} lei` : "Admin+",
                          sub: isAdmin ? `${expenses.length} înregistrări` : "Vizibil pentru Admin",
                        },
                        {
                          label: "Cost API AI (server)",
                          value: `${serverStatus?.aiUsage.estimatedCostRon.toFixed(4) || "0.0000"} lei`,
                          sub: `${serverStatus?.aiUsage.totalRequests || 0} cereri · $${serverStatus?.aiUsage.estimatedCostUsd.toFixed(5) || "0"}`,
                        },
                      ].map((kpi) => (
                        <div key={kpi.label} className={GLASS_CARD}>
                          <div className="text-xs text-zinc-500">{kpi.label}</div>
                          <div className="mt-2 font-mono text-2xl font-semibold tabular-nums text-zinc-950 dark:text-white">
                            {kpi.value}
                          </div>
                          <div className="mt-1.5 text-[11px] text-zinc-500">{kpi.sub}</div>
                        </div>
                      ))}
                    </div>

                    {/* Charts Split (8/4) */}
                    <div className="grid grid-cols-1 gap-4 lg:grid-cols-12">
                      {/* Real AI Endpoint Consumption Graph */}
                      <div className={`${GLASS_CARD} lg:col-span-8`}>
                        <div className="flex flex-wrap items-center justify-between gap-2">
                          <div>
                            <h3 className="text-sm font-semibold text-zinc-950 dark:text-white">
                              Consum API AI pe endpoint
                            </h3>
                            <p className="text-[11px] text-zinc-500">
                              Valori reale persistate pe server (fără serii inventate)
                            </p>
                          </div>
                          <span className="font-mono text-xs tabular-nums text-zinc-600 dark:text-zinc-300">
                            {serverStatus?.aiUsage.totalRequests || 0} cereri total
                          </span>
                        </div>

                        <div className="mt-6 grid h-44 grid-cols-6 items-end gap-2.5 sm:gap-4">
                          {aiSeries.map((pt) => {
                            const hPct = Math.max(8, Math.round((pt.value / maxAiVal) * 100));
                            return (
                              <div key={pt.label} className="flex h-full flex-col items-center justify-end gap-2">
                                <span className="font-mono text-[11px] tabular-nums text-zinc-600 dark:text-zinc-300">
                                  {pt.value}
                                </span>
                                <div className="relative flex w-full flex-1 items-end overflow-hidden rounded-xl bg-zinc-900/5 dark:bg-white/[0.04]">
                                  <div
                                    style={{ height: `${hPct}%` }}
                                    className="w-full rounded-xl bg-gradient-to-t from-indigo-600/80 via-violet-500/70 to-zinc-200/90 transition-all duration-500 dark:from-indigo-500/70 dark:via-violet-400/75 dark:to-white/90"
                                  />
                                </div>
                                <span className="truncate text-[11px] text-zinc-500">
                                  {pt.label}
                                </span>
                              </div>
                            );
                          })}
                        </div>
                      </div>

                      {/* Real Plan Distribution Donut Gauge */}
                      <div className={`${GLASS_CARD} flex flex-col justify-between lg:col-span-4`}>
                        <div>
                          <h3 className="text-sm font-semibold text-zinc-950 dark:text-white">
                            Abonați pe plan
                          </h3>
                          <p className="text-[11px] text-zinc-500">
                            Distribuție reală Firestore
                          </p>
                        </div>

                        <div className="my-4 flex items-center justify-center">
                          <div className="relative h-32 w-32">
                            <svg viewBox="0 0 120 120" className="h-full w-full -rotate-90">
                              <circle
                                cx="60"
                                cy="60"
                                r={donutRadius}
                                fill="none"
                                stroke="currentColor"
                                strokeOpacity="0.12"
                                strokeWidth="12"
                              />
                              {users.length > 0 &&
                                donutSegments.map((seg) =>
                                  seg.count > 0 ? (
                                    <circle
                                      key={seg.id}
                                      cx="60"
                                      cy="60"
                                      r={donutRadius}
                                      fill="none"
                                      stroke={seg.color}
                                      strokeWidth="12"
                                      strokeDasharray={`${seg.len} ${donutCirc}`}
                                      strokeDashoffset={seg.offset}
                                      strokeLinecap="round"
                                    />
                                  ) : null
                                )}
                            </svg>
                            <div className="absolute inset-0 flex flex-col items-center justify-center text-center">
                              <span className="font-mono text-xl font-semibold tabular-nums">
                                {users.length}
                              </span>
                              <span className="text-[10px] text-zinc-500">conturi</span>
                            </div>
                          </div>
                        </div>

                        <div className="grid grid-cols-2 gap-x-3 gap-y-1.5 text-[11px]">
                          {donutSegments.map((seg) => (
                            <div key={seg.id} className="flex items-center justify-between gap-1">
                              <span className="flex items-center gap-1.5 truncate text-zinc-600 dark:text-zinc-300">
                                <span
                                  style={{ backgroundColor: seg.color }}
                                  className="h-2 w-2 shrink-0 rounded-full ring-1 ring-black/15 dark:ring-white/20"
                                />
                                {plans[seg.id].name}
                              </span>
                              <span className="font-mono tabular-nums text-zinc-500">
                                {seg.count}
                              </span>
                            </div>
                          ))}
                        </div>
                      </div>
                    </div>

                    {/* Bottom Split (7/5): Recent Users + Quick Controls */}
                    <div className="grid grid-cols-1 gap-4 lg:grid-cols-12">
                      <div className={`${GLASS_CARD} lg:col-span-7`}>
                        <div className="flex items-center justify-between">
                          <h3 className="text-sm font-semibold">Utilizatori recenți</h3>
                          <button
                            type="button"
                            onClick={() => switchTab("users")}
                            className="text-xs font-medium text-zinc-500 underline underline-offset-4 hover:text-zinc-950 dark:hover:text-white"
                          >
                            Vezi toți
                          </button>
                        </div>
                        <div className="mt-3 overflow-x-auto">
                          <table className="w-full min-w-[440px] text-left text-xs">
                            <thead className="border-b border-zinc-900/10 text-[11px] text-zinc-500 dark:border-white/10">
                              <tr>
                                <th className="py-2 pr-2 font-medium">Utilizator</th>
                                <th className="py-2 pr-2 font-medium">Rol</th>
                                <th className="py-2 pr-2 font-medium">Plan</th>
                                <th className="py-2 text-right font-medium">Cereri azi</th>
                              </tr>
                            </thead>
                            <tbody className="divide-y divide-zinc-900/6 dark:divide-white/6">
                              {users.slice(0, 6).map((u) => (
                                <tr key={u.uid} className="hover:bg-zinc-900/[0.03] dark:hover:bg-white/[0.03]">
                                  <td className="py-2.5 pr-2">
                                    <div className="font-medium text-zinc-950 dark:text-white">
                                      {u.displayName}
                                    </div>
                                    <div className="font-mono text-[10px] text-zinc-500">
                                      {u.email}
                                    </div>
                                  </td>
                                  <td className="py-2.5 pr-2 text-zinc-600 dark:text-zinc-300">
                                    {ROLE_LABELS[u.role]}
                                  </td>
                                  <td className="py-2.5 pr-2">
                                    {plans[u.plan || "free"].name}
                                  </td>
                                  <td className="py-2.5 text-right font-mono tabular-nums">
                                    {u.aiRequestsToday || 0}
                                  </td>
                                </tr>
                              ))}
                              {users.length === 0 && (
                                <tr>
                                  <td colSpan={4} className="py-6 text-center text-zinc-500">
                                    Niciun utilizator încă.
                                  </td>
                                </tr>
                              )}
                            </tbody>
                          </table>
                        </div>
                      </div>

                      <div className="space-y-4 lg:col-span-5">
                        {/* Maintenance ON/OFF */}
                        <div className={GLASS_CARD}>
                          <div className="flex items-center justify-between gap-2">
                            <div className="flex items-center gap-2 text-sm font-semibold">
                              <Wrench className="h-4 w-4" />
                              Mod mentenanță
                            </div>
                            <label className="flex cursor-pointer items-center gap-2 text-xs font-medium">
                              <input
                                type="checkbox"
                                disabled={!isAdmin}
                                checked={maintMode}
                                onChange={(e) => setMaintMode(e.target.checked)}
                                className="h-4 w-4 accent-zinc-900 dark:accent-white"
                              />
                              {maintMode ? "ON" : "OFF"}
                            </label>
                          </div>
                          <input
                            type="text"
                            disabled={!isAdmin}
                            maxLength={240}
                            value={maintMsg}
                            onChange={(e) => setMaintMsg(e.target.value)}
                            className={`${GLASS_INPUT} mt-3 disabled:opacity-60`}
                          />
                          {isAdmin ? (
                            <button
                              type="button"
                              onClick={handleSaveMaintenance}
                              className="mt-3 rounded-xl bg-zinc-950 px-4 py-2 text-xs font-medium text-white hover:opacity-90 dark:bg-white dark:text-zinc-950"
                            >
                              Salvează mentenanța
                            </button>
                          ) : (
                            <p className="mt-2 text-[11px] text-zinc-500">
                              Modificabil doar de Admin / Fondator.
                            </p>
                          )}
                        </div>

                        {/* Official Announcement */}
                        <div className={GLASS_CARD}>
                          <h3 className="text-sm font-semibold">Anunț oficial în Chat</h3>
                          <input
                            type="text"
                            disabled={!isAdmin}
                            maxLength={240}
                            value={noteInput}
                            onChange={(e) => setNoteInput(e.target.value)}
                            placeholder="Ex: Exydus v1.2 live!"
                            className={`${GLASS_INPUT} mt-2.5 disabled:opacity-60`}
                          />
                          {isAdmin ? (
                            <button
                              type="button"
                              onClick={handleSaveAnnouncement}
                              className="mt-3 inline-flex items-center gap-1.5 rounded-xl bg-zinc-950 px-4 py-2 text-xs font-medium text-white hover:opacity-90 dark:bg-white dark:text-zinc-950"
                            >
                              <Send className="h-3.5 w-3.5" />
                              Publică anunțul
                            </button>
                          ) : (
                            <p className="mt-2 text-[11px] text-zinc-500">
                              Publicare disponibilă pentru Admin / Fondator.
                            </p>
                          )}
                        </div>
                      </div>
                    </div>
                  </>
                )}

                {/* ================= USERS ================= */}
                {tab === "users" && (
                  <div className={GLASS_CARD}>
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <h3 className="text-sm font-semibold">
                        Gestionare utilizatori ({filteredUsers.length})
                      </h3>
                      <span className="text-[11px] text-zinc-500">
                        {isFounder
                          ? "Fondator: acces complet la roluri, planuri și suspendare"
                          : isAdmin
                            ? "Admin: planuri și suspendare pentru Membru/Staff"
                            : "Staff: suspendare pentru conturi Membru"}
                      </span>
                    </div>
                    <div className="mt-4 overflow-x-auto">
                      <table className="w-full min-w-[680px] text-left text-xs">
                        <thead className="border-b border-zinc-900/10 text-[11px] text-zinc-500 dark:border-white/10">
                          <tr>
                            <th className="py-2 pr-3 font-medium">Utilizator</th>
                            <th className="py-2 pr-3 font-medium">Rol</th>
                            <th className="py-2 pr-3 font-medium">Plan</th>
                            <th className="py-2 pr-3 text-right font-medium">Cereri azi</th>
                            <th className="py-2 pl-3 font-medium">Status</th>
                          </tr>
                        </thead>
                        <tbody className="divide-y divide-zinc-900/6 dark:divide-white/6">
                          {filteredUsers.map((u) => {
                            const canEditPlan =
                              isFounder ||
                              (isAdmin && u.uid !== profile.uid && (u.role === "member" || u.role === "staff"));
                            const canSuspend =
                              u.uid !== profile.uid &&
                              u.role !== "fondator" &&
                              (isFounder ||
                                (isAdmin && (u.role === "member" || u.role === "staff")) ||
                                (isStaff && u.role === "member"));

                            return (
                              <tr key={u.uid} className="hover:bg-zinc-900/[0.03] dark:hover:bg-white/[0.03]">
                                <td className="py-3 pr-3">
                                  <div className="font-medium text-zinc-950 dark:text-white">
                                    {u.displayName}
                                  </div>
                                  <div className="font-mono text-[11px] text-zinc-500">
                                    {u.email}
                                  </div>
                                </td>
                                <td className="py-3 pr-3 text-zinc-600 dark:text-zinc-300">
                                  {ROLE_LABELS[u.role]}
                                </td>
                                <td className="py-3 pr-3">
                                  {canEditPlan ? (
                                    <select
                                      value={u.plan || "free"}
                                      onChange={(e) =>
                                        handleUserUpdate(u.uid, { plan: e.target.value as PlanId })
                                      }
                                      className="rounded-lg border border-zinc-900/12 bg-white/70 px-2 py-1 text-xs dark:border-white/12 dark:bg-black/40"
                                    >
                                      {PLAN_ORDER.map((pid) => (
                                        <option key={pid} value={pid}>
                                          {plans[pid].name}
                                        </option>
                                      ))}
                                    </select>
                                  ) : (
                                    <span>{plans[u.plan || "free"].name}</span>
                                  )}
                                </td>
                                <td className="py-3 pr-3 text-right font-mono tabular-nums">
                                  {u.aiRequestsToday || 0}
                                </td>
                                <td className="py-3 pl-3">
                                  {!canSuspend ? (
                                    <span className="text-zinc-500">
                                      {u.role === "fondator" ? "Protejat" : u.suspended ? "Suspendat" : "Activ"}
                                    </span>
                                  ) : (
                                    <button
                                      type="button"
                                      onClick={() => handleUserUpdate(u.uid, { suspended: !u.suspended })}
                                      className={`rounded-lg border px-2.5 py-1 text-[11px] font-medium transition-colors ${
                                        u.suspended
                                          ? "border-zinc-950 bg-zinc-950 text-white dark:border-white dark:bg-white dark:text-black"
                                          : "border-zinc-900/15 hover:bg-zinc-900/8 dark:border-white/15 dark:hover:bg-white/10"
                                      }`}
                                    >
                                      {u.suspended ? "Suspendat · Reactivează" : "Activ · Suspendă"}
                                    </button>
                                  )}
                                </td>
                              </tr>
                            );
                          })}
                        </tbody>
                      </table>
                    </div>
                  </div>
                )}

                {/* ================= TEAM (FOUNDER ONLY) ================= */}
                {tab === "team" && isFounder && (
                  <div className={GLASS_CARD}>
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <div>
                        <h3 className="text-sm font-semibold">Administrare Staff & Roluri</h3>
                        <p className="mt-0.5 text-xs text-zinc-500">
                          Promovează sau retrogradează membrii între Membru, Staff și Admin. Doar Fondatorul poate schimba rolurile.
                        </p>
                      </div>
                      <span className="font-mono text-xs tabular-nums text-zinc-500">
                        {staffCount} în echipă
                      </span>
                    </div>

                    <div className="mt-4 overflow-x-auto">
                      <table className="w-full min-w-[600px] text-left text-xs">
                        <thead className="border-b border-zinc-900/10 text-[11px] text-zinc-500 dark:border-white/10">
                          <tr>
                            <th className="py-2 pr-3 font-medium">Utilizator</th>
                            <th className="py-2 pr-3 font-medium">Rol actual</th>
                            <th className="py-2 font-medium">Schimbă rolul</th>
                          </tr>
                        </thead>
                        <tbody className="divide-y divide-zinc-900/6 dark:divide-white/6">
                          {filteredUsers.map((u) => (
                            <tr key={u.uid} className="hover:bg-zinc-900/[0.03] dark:hover:bg-white/[0.03]">
                              <td className="py-3 pr-3">
                                <div className="font-medium text-zinc-950 dark:text-white">
                                  {u.displayName}
                                </div>
                                <div className="font-mono text-[11px] text-zinc-500">{u.email}</div>
                              </td>
                              <td className="py-3 pr-3 font-medium">{ROLE_LABELS[u.role]}</td>
                              <td className="py-3">
                                {u.role === "fondator" ? (
                                  <span className="text-zinc-500">Fondator principal (fix)</span>
                                ) : (
                                  <select
                                    value={u.role}
                                    onChange={(e) =>
                                      handleUserUpdate(u.uid, { role: e.target.value as UserRole })
                                    }
                                    className="rounded-lg border border-zinc-900/12 bg-white/70 px-2.5 py-1.5 text-xs font-medium dark:border-white/12 dark:bg-black/40"
                                  >
                                    <option value="member">Membru</option>
                                    <option value="staff">Staff</option>
                                    <option value="admin">Admin</option>
                                  </select>
                                )}
                              </td>
                            </tr>
                          ))}
                        </tbody>
                      </table>
                    </div>
                  </div>
                )}

                {/* ================= PLANS & PROMOS (ADMIN+) ================= */}
                {tab === "plans" && isAdmin && (
                  <div className="space-y-5">
                    <div className={GLASS_CARD}>
                      <div className="flex items-center justify-between gap-3">
                        <h3 className="text-sm font-semibold">Limite configurabile pe abonament</h3>
                        <button
                          type="button"
                          onClick={handleSavePlans}
                          className="rounded-xl bg-zinc-950 px-4 py-2 text-xs font-medium text-white hover:opacity-90 dark:bg-white dark:text-zinc-950"
                        >
                          Salvează limitele
                        </button>
                      </div>
                      <div className="mt-4 grid grid-cols-1 gap-3 md:grid-cols-2 lg:grid-cols-4">
                        {PLAN_ORDER.map((id) => (
                          <div
                            key={id}
                            className="space-y-2 rounded-2xl border border-zinc-900/10 bg-white/40 p-4 dark:border-white/10 dark:bg-white/[0.03]"
                          >
                            <div className="text-sm font-semibold">
                              {draftPlans[id].name} · {draftPlans[id].priceRon} lei
                            </div>
                            {(
                              [
                                { key: "dailyMessages", label: "Mesaje / zi" },
                                { key: "dailyImages", label: "Imagini / zi" },
                                { key: "dailyVideos", label: "Video / zi" },
                                { key: "maxUploadMb", label: "Upload max (MB)" },
                              ] as const
                            ).map((f) => (
                              <label key={f.key} className="block text-[11px] text-zinc-500">
                                {f.label}
                                <input
                                  type="number"
                                  min={f.key === "maxUploadMb" ? 1 : 0}
                                  max={f.key === "maxUploadMb" ? 20 : 100000}
                                  value={draftPlans[id][f.key]}
                                  onChange={(e) =>
                                    setDraftPlans((prev) => ({
                                      ...prev,
                                      [id]: { ...prev[id], [f.key]: Number(e.target.value) || 0 },
                                    }))
                                  }
                                  className={`${GLASS_INPUT} mt-1 font-mono`}
                                />
                              </label>
                            ))}
                          </div>
                        ))}
                      </div>
                    </div>

                    <div className={GLASS_CARD}>
                      <h3 className="text-sm font-semibold">Coduri promoționale</h3>
                      <form onSubmit={handleAddPromo} className="mt-4 grid grid-cols-1 gap-2 sm:grid-cols-5">
                        <input
                          type="text"
                          required
                          placeholder="EX: LANSARE20"
                          value={promoCode}
                          onChange={(e) => setPromoCode(e.target.value.toUpperCase())}
                          className={`${GLASS_INPUT} font-mono uppercase`}
                        />
                        <input
                          type="number"
                          min={1}
                          max={100}
                          value={promoDiscount}
                          onChange={(e) => setPromoDiscount(Number(e.target.value))}
                          placeholder="% reducere"
                          className={`${GLASS_INPUT} font-mono`}
                        />
                        <input
                          type="number"
                          min={1}
                          max={100000}
                          value={promoMaxUses}
                          onChange={(e) => setPromoMaxUses(Number(e.target.value))}
                          placeholder="Max utilizări"
                          className={`${GLASS_INPUT} font-mono`}
                        />
                        <select
                          value={promoScope}
                          onChange={(e) => setPromoScope(e.target.value as PromoCode["planScope"])}
                          className={GLASS_INPUT}
                        >
                          <option value="all">Toate planurile</option>
                          <option value="plus">Doar Plus</option>
                          <option value="premium">Doar Premium</option>
                          <option value="ultra">Doar Ultra</option>
                        </select>
                        <button
                          type="submit"
                          className="inline-flex items-center justify-center gap-1 rounded-xl bg-zinc-950 px-3 py-2 text-xs font-medium text-white hover:opacity-90 dark:bg-white dark:text-zinc-950"
                        >
                          <Plus className="h-3.5 w-3.5" />
                          Creează
                        </button>
                      </form>
                      <div className="mt-4 divide-y divide-zinc-900/8 dark:divide-white/8">
                        {promos.length === 0 ? (
                          <p className="py-4 text-xs text-zinc-500">Niciun cod promoțional creat încă.</p>
                        ) : (
                          promos.map((p) => (
                            <div key={p.id} className="flex flex-wrap items-center justify-between gap-2 py-2.5 text-xs">
                              <div>
                                <span className="font-mono font-semibold">{p.code}</span>{" "}
                                <span className="text-zinc-500">
                                  -{p.discountPercent}% · {p.usedCount}/{p.maxUses} folosiri · {p.planScope}
                                </span>
                              </div>
                              <div className="flex items-center gap-2">
                                <button
                                  type="button"
                                  onClick={async () => {
                                    await togglePromoActive(p.id, !p.active);
                                    setPromos(await fetchPromos());
                                  }}
                                  className="rounded-lg border border-zinc-900/15 px-2.5 py-1 text-[11px] dark:border-white/15"
                                >
                                  {p.active ? "Activ · Oprește" : "Oprit · Activează"}
                                </button>
                                <button
                                  type="button"
                                  aria-label="Șterge codul"
                                  onClick={async () => {
                                    await deletePromo(p.id);
                                    setPromos(await fetchPromos());
                                  }}
                                  className="rounded p-1 text-zinc-400 hover:text-zinc-950 dark:hover:text-white"
                                >
                                  <Trash2 className="h-3.5 w-3.5" />
                                </button>
                              </div>
                            </div>
                          ))
                        )}
                      </div>
                    </div>
                  </div>
                )}

                {/* ================= FINANCE (ADMIN+) ================= */}
                {tab === "finance" && isAdmin && (
                  <div className="space-y-5">
                    <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
                      <div className={GLASS_CARD}>
                        <div className="text-xs text-zinc-500">Venituri estimate planuri</div>
                        <div className="mt-1.5 font-mono text-2xl font-semibold tabular-nums">
                          {estimatedMrrRon} lei
                        </div>
                      </div>
                      <div className={GLASS_CARD}>
                        <div className="text-xs text-zinc-500">Total cheltuieli</div>
                        <div className="mt-1.5 font-mono text-2xl font-semibold tabular-nums">
                          {totalExpensesRon.toFixed(2)} lei
                        </div>
                      </div>
                      <div className={GLASS_CARD}>
                        <div className="text-xs text-zinc-500">Balanță netă</div>
                        <div className="mt-1.5 font-mono text-2xl font-semibold tabular-nums">
                          {netBalanceRon.toFixed(2)} lei
                        </div>
                      </div>
                    </div>

                    <div className={GLASS_CARD}>
                      <h3 className="text-sm font-semibold">Adaugă cheltuială reală</h3>
                      <form onSubmit={handleAddExpense} className="mt-4 grid grid-cols-1 gap-2 sm:grid-cols-5">
                        <input
                          type="text"
                          required
                          value={expTitle}
                          onChange={(e) => setExpTitle(e.target.value)}
                          placeholder="Ex: Domeniu / Hosting"
                          className={GLASS_INPUT}
                        />
                        <select
                          value={expCategory}
                          onChange={(e) => setExpCategory(e.target.value as ExpenseEntry["category"])}
                          className={GLASS_INPUT}
                        >
                          <option value="api">API AI</option>
                          <option value="hosting">Hosting</option>
                          <option value="marketing">Marketing</option>
                          <option value="altele">Altele</option>
                        </select>
                        <input
                          type="number"
                          required
                          min={0}
                          step="0.01"
                          value={expAmount}
                          onChange={(e) => setExpAmount(e.target.value)}
                          placeholder="Sumă (lei)"
                          className={`${GLASS_INPUT} font-mono`}
                        />
                        <input
                          type="text"
                          value={expNote}
                          onChange={(e) => setExpNote(e.target.value)}
                          placeholder="Notă (opțional)"
                          className={GLASS_INPUT}
                        />
                        <button
                          type="submit"
                          className="rounded-xl bg-zinc-950 px-3 py-2 text-xs font-medium text-white dark:bg-white dark:text-zinc-950"
                        >
                          Adaugă
                        </button>
                      </form>

                      <div className="mt-4 divide-y divide-zinc-900/8 dark:divide-white/8">
                        {expenses.length === 0 ? (
                          <p className="py-4 text-xs text-zinc-500">Nicio cheltuială înregistrată.</p>
                        ) : (
                          expenses.map((ex) => (
                            <div key={ex.id} className="flex items-center justify-between gap-2 py-2.5 text-xs">
                              <div>
                                <span className="font-medium">{ex.title}</span>{" "}
                                <span className="text-zinc-500">
                                  · {ex.category} {ex.note ? `· ${ex.note}` : ""}
                                </span>
                              </div>
                              <div className="flex items-center gap-3">
                                <span className="font-mono font-semibold tabular-nums">
                                  {ex.amountRon.toFixed(2)} lei
                                </span>
                                <button
                                  type="button"
                                  aria-label="Șterge cheltuiala"
                                  onClick={async () => {
                                    await deleteExpense(ex.id);
                                    setExpenses(await fetchExpenses());
                                  }}
                                  className="text-zinc-400 hover:text-zinc-950 dark:hover:text-white"
                                >
                                  <Trash2 className="h-3.5 w-3.5" />
                                </button>
                              </div>
                            </div>
                          ))
                        )}
                      </div>
                    </div>
                  </div>
                )}

                {/* ================= MARKETING ================= */}
                {tab === "marketing" && (
                  <div className="space-y-5">
                    {isAdmin && (
                      <div className={GLASS_CARD}>
                        <h3 className="text-sm font-semibold">Publică în EXYDUS News ({news.length})</h3>
                        <form onSubmit={handleAddNews} className="mt-3 space-y-2.5">
                          <input
                            type="text"
                            required
                            value={newsTitle}
                            onChange={(e) => setNewsTitle(e.target.value)}
                            placeholder="Titlu articol"
                            className={GLASS_INPUT}
                          />
                          <input
                            type="text"
                            required
                            value={newsSummary}
                            onChange={(e) => setNewsSummary(e.target.value)}
                            placeholder="Rezumat scurt"
                            className={GLASS_INPUT}
                          />
                          <textarea
                            required
                            rows={3}
                            value={newsBody}
                            onChange={(e) => setNewsBody(e.target.value)}
                            placeholder="Conținut complet articol…"
                            className={GLASS_INPUT}
                          />
                          <button
                            type="submit"
                            className="rounded-xl bg-zinc-950 px-4 py-2 text-xs font-medium text-white dark:bg-white dark:text-zinc-950"
                          >
                            Publică articolul
                          </button>
                        </form>
                        <div className="mt-4 divide-y divide-zinc-900/8 dark:divide-white/8">
                          {news.map((n) => (
                            <div key={n.id} className="flex items-center justify-between gap-2 py-2.5 text-xs">
                              <div>
                                <div className="font-medium">{n.title}</div>
                                <div className="text-zinc-500">{n.summary}</div>
                              </div>
                              <button
                                type="button"
                                aria-label="Șterge articol"
                                onClick={async () => {
                                  await deleteNews(n.id);
                                  setNews(await fetchNews());
                                }}
                                className="text-zinc-400 hover:text-zinc-950 dark:hover:text-white"
                              >
                                <Trash2 className="h-3.5 w-3.5" />
                              </button>
                            </div>
                          ))}
                        </div>
                      </div>
                    )}

                    <div className="grid grid-cols-1 gap-4 lg:grid-cols-2">
                      <div className={GLASS_CARD}>
                        <h3 className="text-sm font-semibold">Listă de așteptare ({waitlist.length})</h3>
                        <div className="mt-3 divide-y divide-zinc-900/8 dark:divide-white/8">
                          {waitlist.length === 0 ? (
                            <p className="py-4 text-xs text-zinc-500">Nicio înscriere încă.</p>
                          ) : (
                            waitlist.map((w) => (
                              <div key={w.id} className="flex items-center justify-between gap-2 py-2.5 text-xs">
                                <div className="min-w-0">
                                  <div className="truncate font-mono">{w.email}</div>
                                  <div className="text-[11px] text-zinc-500">
                                    {w.name || "Fără nume"} {w.referredBy ? `· ref: ${w.referredBy.slice(0, 8)}` : ""}
                                  </div>
                                </div>
                                {isAdmin && (
                                  <button
                                    type="button"
                                    aria-label="Șterge înscriere"
                                    onClick={async () => {
                                      await deleteWaitlist(w.id);
                                      setWaitlist(await fetchWaitlist());
                                    }}
                                    className="text-zinc-400 hover:text-zinc-950 dark:hover:text-white"
                                  >
                                    <Trash2 className="h-3.5 w-3.5" />
                                  </button>
                                )}
                              </div>
                            ))
                          )}
                        </div>
                      </div>

                      <div className={GLASS_CARD}>
                        <h3 className="text-sm font-semibold">Feedback primit ({filteredFeedback.length})</h3>
                        <div className="mt-3 divide-y divide-zinc-900/8 dark:divide-white/8">
                          {filteredFeedback.length === 0 ? (
                            <p className="py-4 text-xs text-zinc-500">Niciun feedback primit încă.</p>
                          ) : (
                            filteredFeedback.map((f) => (
                              <div key={f.id} className="py-2.5 text-xs">
                                <div className="flex items-center justify-between gap-2">
                                  <span className="font-medium">
                                    {f.category} · {f.rating}/5
                                  </span>
                                  <div className="flex items-center gap-2">
                                    <button
                                      type="button"
                                      onClick={async () => {
                                        await toggleFeedbackResolved(f.id, !f.resolved);
                                        setFeedback(await fetchFeedback());
                                      }}
                                      className="rounded border border-zinc-900/15 px-2 py-0.5 text-[11px] dark:border-white/15"
                                    >
                                      {f.resolved ? "Rezolvat" : "Marchează rezolvat"}
                                    </button>
                                    {isAdmin && (
                                      <button
                                        type="button"
                                        aria-label="Șterge feedback"
                                        onClick={async () => {
                                          await deleteFeedback(f.id);
                                          setFeedback(await fetchFeedback());
                                        }}
                                        className="text-zinc-400 hover:text-zinc-950 dark:hover:text-white"
                                      >
                                        <Trash2 className="h-3.5 w-3.5" />
                                      </button>
                                    )}
                                  </div>
                                </div>
                                <p className="mt-1 text-zinc-600 dark:text-zinc-400">{f.message}</p>
                              </div>
                            ))
                          )}
                        </div>
                      </div>
                    </div>
                  </div>
                )}

                {/* ================= STATUS & SERVER ================= */}
                {tab === "status" && (
                  <div className="grid grid-cols-1 gap-4 lg:grid-cols-2">
                    <div className={GLASS_CARD}>
                      <h3 className="text-sm font-semibold">Incidente tehnice ({incidents.length})</h3>
                      <form onSubmit={handleAddIncident} className="mt-3 space-y-2.5">
                        <input
                          type="text"
                          required
                          value={incTitle}
                          onChange={(e) => setIncTitle(e.target.value)}
                          placeholder="Titlu incident"
                          className={GLASS_INPUT}
                        />
                        <div className="grid grid-cols-2 gap-2">
                          <select
                            value={incSeverity}
                            onChange={(e) => setIncSeverity(e.target.value as StatusIncident["severity"])}
                            className={GLASS_INPUT}
                          >
                            <option value="minor">Minor</option>
                            <option value="major">Major</option>
                            <option value="mentenanta">Mentenanță</option>
                          </select>
                          <select
                            value={incStatus}
                            onChange={(e) => setIncStatus(e.target.value as StatusIncident["status"])}
                            className={GLASS_INPUT}
                          >
                            <option value="investigare">Investigare</option>
                            <option value="monitorizare">Monitorizare</option>
                            <option value="rezolvat">Rezolvat</option>
                          </select>
                        </div>
                        <textarea
                          rows={2}
                          value={incDetails}
                          onChange={(e) => setIncDetails(e.target.value)}
                          placeholder="Detalii opționale…"
                          className={GLASS_INPUT}
                        />
                        <button
                          type="submit"
                          className="rounded-xl bg-zinc-950 px-4 py-2 text-xs font-medium text-white dark:bg-white dark:text-zinc-950"
                        >
                          Adaugă incident
                        </button>
                      </form>
                      <div className="mt-4 divide-y divide-zinc-900/8 dark:divide-white/8">
                        {incidents.map((inc) => (
                          <div key={inc.id} className="flex flex-wrap items-center justify-between gap-2 py-2.5 text-xs">
                            <div>
                              <div className="font-medium">{inc.title}</div>
                              <div className="text-[11px] text-zinc-500">
                                {inc.severity} · {inc.status}
                              </div>
                            </div>
                            <div className="flex items-center gap-2">
                              <select
                                value={inc.status}
                                onChange={async (e) => {
                                  await updateIncidentStatus(inc.id, e.target.value as StatusIncident["status"]);
                                  setIncidents(await fetchIncidents());
                                }}
                                className="rounded border border-zinc-900/15 bg-white/60 px-1.5 py-0.5 text-[11px] dark:border-white/15 dark:bg-black/40"
                              >
                                <option value="investigare">Investigare</option>
                                <option value="monitorizare">Monitorizare</option>
                                <option value="rezolvat">Rezolvat</option>
                              </select>
                              {isAdmin && (
                                <button
                                  type="button"
                                  aria-label="Șterge incident"
                                  onClick={async () => {
                                    await deleteIncident(inc.id);
                                    setIncidents(await fetchIncidents());
                                  }}
                                  className="text-zinc-400 hover:text-zinc-950 dark:hover:text-white"
                                >
                                  <Trash2 className="h-3.5 w-3.5" />
                                </button>
                              )}
                            </div>
                          </div>
                        ))}
                      </div>
                    </div>

                    <div className={GLASS_CARD}>
                      <h3 className="text-sm font-semibold">Istoric actualizări ({changelog.length})</h3>
                      <form onSubmit={handleAddChangelog} className="mt-3 space-y-2.5">
                        <div className="grid grid-cols-3 gap-2">
                          <input
                            type="text"
                            required
                            value={clVersion}
                            onChange={(e) => setClVersion(e.target.value)}
                            placeholder="1.2.0"
                            className={`${GLASS_INPUT} font-mono`}
                          />
                          <input
                            type="text"
                            required
                            value={clTitle}
                            onChange={(e) => setClTitle(e.target.value)}
                            placeholder="Titlu actualizare"
                            className={`${GLASS_INPUT} col-span-2`}
                          />
                        </div>
                        <textarea
                          required
                          rows={2}
                          value={clNotes}
                          onChange={(e) => setClNotes(e.target.value)}
                          placeholder="Ce s-a îmbunătățit…"
                          className={GLASS_INPUT}
                        />
                        <button
                          type="submit"
                          className="rounded-xl bg-zinc-950 px-4 py-2 text-xs font-medium text-white dark:bg-white dark:text-zinc-950"
                        >
                          Adaugă în istoric
                        </button>
                      </form>
                      <div className="mt-4 divide-y divide-zinc-900/8 dark:divide-white/8">
                        {changelog.map((cl) => (
                          <div key={cl.id} className="flex items-start justify-between gap-2 py-2.5 text-xs">
                            <div>
                              <div className="font-medium">
                                v{cl.version} — {cl.title}
                              </div>
                              <div className="mt-0.5 text-[11px] text-zinc-500">{cl.notes}</div>
                            </div>
                            {isAdmin && (
                              <button
                                type="button"
                                aria-label="Șterge actualizare"
                                onClick={async () => {
                                  await deleteChangelog(cl.id);
                                  setChangelog(await fetchChangelog());
                                }}
                                className="text-zinc-400 hover:text-zinc-950 dark:hover:text-white"
                              >
                                <Trash2 className="h-3.5 w-3.5" />
                              </button>
                            )}
                          </div>
                        ))}
                      </div>
                    </div>
                  </div>
                )}
              </div>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}

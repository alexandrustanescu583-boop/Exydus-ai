import { useEffect, useState } from "react";
import { Activity, AlertTriangle, CheckCircle2, History, RefreshCw } from "lucide-react";
import type { ChangelogEntry, PlatformSettings, ServerStatus, StatusIncident } from "../types";
import { fetchChangelog, fetchIncidents } from "../lib/cloudSync";

interface StatusViewProps {
  platformSettings: PlatformSettings;
}

function formatUptime(sec: number): string {
  const h = Math.floor(sec / 3600);
  const m = Math.floor((sec % 3600) / 60);
  const s = sec % 60;
  if (h > 0) return `${h}h ${m}m`;
  if (m > 0) return `${m}m ${s}s`;
  return `${s}s`;
}

function formatDate(ms?: number): string {
  if (!ms) return "";
  try {
    return new Date(ms).toLocaleString("ro-RO", {
      day: "2-digit",
      month: "short",
      year: "numeric",
      hour: "2-digit",
      minute: "2-digit",
    });
  } catch {
    return "";
  }
}

export function StatusView({ platformSettings }: StatusViewProps) {
  const [server, setServer] = useState<ServerStatus | null>(null);
  const [incidents, setIncidents] = useState<StatusIncident[]>([]);
  const [changelog, setChangelog] = useState<ChangelogEntry[]>([]);
  const [loading, setLoading] = useState(true);
  const [apiError, setApiError] = useState(false);

  const load = async () => {
    setLoading(true);
    setApiError(false);
    try {
      const [st, inc, cl] = await Promise.all([
        fetch("/api/status").then((r) => {
          if (!r.ok) throw new Error("API indisponibil");
          return r.json();
        }),
        fetchIncidents(),
        fetchChangelog(),
      ]);
      setServer(st);
      setIncidents(inc);
      setChangelog(cl);
    } catch {
      setApiError(true);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    void load();
  }, []);

  const services = [
    {
      name: "Server API EXYDUS",
      ok: !apiError && Boolean(server?.ok),
      detail: server ? `Activ · uptime ${formatUptime(server.uptimeSec)}` : "Se verifică…",
    },
    {
      name: "Motor AI (server-side)",
      ok: Boolean(server?.geminiConfigured),
      detail: server?.geminiConfigured
        ? `Operațional · ${server.aiUsage.totalRequests} cereri procesate în sesiune`
        : "Cheia API lipsește din server",
    },
    {
      name: "Stripe (Test Mode)",
      ok: Boolean(server?.stripeTestConfigured),
      detail: server?.stripeTestConfigured
        ? "Configurat în Test Mode (plăți reale dezactivate)"
        : server?.stripeWarning || "Necesită STRIPE_SECRET_KEY=sk_test_... în Settings > Secrets",
    },
    {
      name: "Mod Mentenanță",
      ok: !platformSettings.maintenanceMode,
      detail: platformSettings.maintenanceMode
        ? `Activ · ${platformSettings.maintenanceMessage}`
        : "Oprit · platforma este deschisă",
    },
  ];

  const openIncidents = incidents.filter((i) => i.status !== "rezolvat");

  return (
    <div className="relative z-10 mx-auto h-full w-full max-w-[980px] overflow-y-auto px-4 py-10 md:px-8">
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <div className="flex items-center gap-2 text-xs text-zinc-500">
            <Activity className="h-3.5 w-3.5" />
            <span>
              EXYDUS Status · Versiune{" "}
              <span className="font-mono">{server?.version || "1.2.0"}</span>
            </span>
          </div>
          <h1 className="mt-1 text-3xl font-semibold tracking-tight text-zinc-950 dark:text-white">
            Starea serviciilor
          </h1>
        </div>

        <button
          type="button"
          onClick={load}
          disabled={loading}
          className="inline-flex items-center gap-1.5 rounded-xl border border-zinc-300 px-3.5 py-2 text-xs font-medium hover:bg-zinc-100 disabled:opacity-50 dark:border-zinc-700 dark:hover:bg-zinc-900"
        >
          <RefreshCw className={`h-3.5 w-3.5 ${loading ? "animate-spin" : ""}`} />
          Verifică din nou
        </button>
      </div>

      {/* Live Services */}
      <div className="mt-6 divide-y divide-zinc-200/80 overflow-hidden rounded-2xl border border-zinc-200 bg-white/90 dark:divide-zinc-800/80 dark:border-zinc-800 dark:bg-zinc-950/90">
        {services.map((svc) => (
          <div key={svc.name} className="flex flex-wrap items-center justify-between gap-3 px-5 py-4">
            <div>
              <div className="text-sm font-medium text-zinc-950 dark:text-white">{svc.name}</div>
              <div className="mt-0.5 text-xs text-zinc-500">{svc.detail}</div>
            </div>
            <div className="inline-flex items-center gap-1.5 text-xs font-medium">
              {svc.ok ? (
                <>
                  <CheckCircle2 className="h-4 w-4 text-zinc-900 dark:text-white" />
                  <span>Operațional</span>
                </>
              ) : (
                <>
                  <AlertTriangle className="h-4 w-4 text-zinc-500" />
                  <span className="text-zinc-600 dark:text-zinc-400">Necesită atenție</span>
                </>
              )}
            </div>
          </div>
        ))}
      </div>

      {/* Real Security Counters */}
      {server && (
        <div className="mt-5 grid grid-cols-2 gap-4 sm:grid-cols-4">
          {[
            { label: "Versiune platformă", value: `v${server.version}` },
            { label: "Cereri AI procesate", value: String(server.aiUsage.totalRequests) },
            { label: "Limitate (rate limit)", value: String(server.aiUsage.rateLimitBlocked) },
            { label: "Blocate (moderare)", value: String(server.aiUsage.moderationBlocked) },
          ].map((stat) => (
            <div
              key={stat.label}
              className="rounded-2xl border border-zinc-200 bg-white/85 p-4 dark:border-zinc-800 dark:bg-zinc-950/85"
            >
              <div className="text-[11px] text-zinc-500">{stat.label}</div>
              <div className="mt-1 font-mono text-xl font-semibold tabular-nums">{stat.value}</div>
            </div>
          ))}
        </div>
      )}

      {/* Incidents */}
      <div className="mt-6 rounded-2xl border border-zinc-200 bg-white/90 p-6 dark:border-zinc-800 dark:bg-zinc-950/90">
        <div className="flex items-center justify-between">
          <h2 className="text-sm font-semibold">Incidente tehnice</h2>
          <span className="text-xs text-zinc-500">
            {openIncidents.length === 0
              ? "Niciun incident activ"
              : `${openIncidents.length} active`}
          </span>
        </div>
        <div className="mt-4 divide-y divide-zinc-200/70 dark:divide-zinc-800/70">
          {incidents.length === 0 ? (
            <p className="py-3 text-xs text-zinc-500">Nu au fost raportate incidente tehnice.</p>
          ) : (
            incidents.map((inc) => (
              <div key={inc.id} className="py-3 text-xs">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <span className="font-medium text-zinc-950 dark:text-white">{inc.title}</span>
                  <span className="font-mono text-[11px] text-zinc-500">
                    {inc.severity} · {inc.status}
                  </span>
                </div>
                {inc.details && (
                  <p className="mt-1 text-zinc-600 dark:text-zinc-400">{inc.details}</p>
                )}
                {inc.createdAtMs && (
                  <div className="mt-1 text-[11px] text-zinc-400">{formatDate(inc.createdAtMs)}</div>
                )}
              </div>
            ))
          )}
        </div>
      </div>

      {/* Changelog */}
      <div className="mt-6 rounded-2xl border border-zinc-200 bg-white/90 p-6 dark:border-zinc-800 dark:bg-zinc-950/90">
        <div className="flex items-center gap-2 text-sm font-semibold">
          <History className="h-4 w-4" />
          Istoricul actualizărilor
        </div>
        <div className="mt-4 divide-y divide-zinc-200/70 dark:divide-zinc-800/70">
          {changelog.length === 0 ? (
            <div className="py-3 text-xs">
              <div className="font-medium">
                <span className="font-mono">v{server?.version || "1.2.0"}</span> · Platformă EXYDUS extinsă
              </div>
              <p className="mt-1 text-zinc-500">
                Chat multi-limbă cu upload documente, export conversații, conturi Google & email, abonamente Free/Plus/Premium/Ultra (Stripe Test Mode), Founder Dashboard, Marketing, securitate și pagină Status live.
              </p>
            </div>
          ) : (
            changelog.map((c) => (
              <div key={c.id} className="py-3 text-xs">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <span className="font-medium text-zinc-950 dark:text-white">
                    <span className="font-mono">v{c.version}</span> · {c.title}
                  </span>
                  {c.createdAtMs && (
                    <span className="text-[11px] text-zinc-400">{formatDate(c.createdAtMs)}</span>
                  )}
                </div>
                <p className="mt-1 whitespace-pre-line text-zinc-600 dark:text-zinc-400">
                  {c.notes}
                </p>
              </div>
            ))
          )}
        </div>
      </div>
    </div>
  );
}

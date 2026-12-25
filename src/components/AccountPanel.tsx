import { useState } from "react";
import { deleteUser, reload, sendEmailVerification, type User } from "firebase/auth";
import {
  Check,
  Copy,
  Link2,
  LogOut,
  MailCheck,
  RefreshCw,
  Shield,
  ShieldCheck,
  Trash2,
} from "lucide-react";
import type { LanguageCode, PlanConfig } from "../types";
import {
  deleteUserAccountData,
  getUtcDayKey,
  hasStaffAccess,
  ROLE_LABELS,
  updateUserPrivacy,
  type CloudUserProfile,
} from "../lib/cloudSync";
import { clearAllLocalData } from "../lib/db";
import { ExydusMark } from "./ExydusMark";

interface AccountPanelProps {
  authUser: User;
  profile: CloudUserProfile;
  activePlanConfig: PlanConfig;
  onProfileUpdated: (next: CloudUserProfile) => void;
  onNavigatePlans: () => void;
  onNavigateFounder: () => void;
  onAccountDeleted: () => void;
  onLogout: () => void;
}

export function AccountPanel({
  authUser,
  profile,
  activePlanConfig,
  onProfileUpdated,
  onNavigatePlans,
  onNavigateFounder,
  onAccountDeleted,
  onLogout,
}: AccountPanelProps) {
  const isStaff = hasStaffAccess(profile.role);
  const [displayName, setDisplayName] = useState(profile.displayName);
  const [privacySaveHistory, setPrivacySaveHistory] = useState(profile.privacySaveHistory !== false);
  const [privacyCloudSync, setPrivacyCloudSync] = useState(profile.privacyCloudSync !== false);
  const [privacyMarketing, setPrivacyMarketing] = useState(Boolean(profile.privacyMarketing));
  const [privacyProfileVisible, setPrivacyProfileVisible] = useState(Boolean(profile.privacyProfileVisible));
  const [preferredLanguage, setPreferredLanguage] = useState<LanguageCode>(
    profile.preferredLanguage || "auto"
  );

  const [saving, setSaving] = useState(false);
  const [savedOk, setSavedOk] = useState(false);
  const [verifMsg, setVerifMsg] = useState<string | null>(null);
  const [verified, setVerified] = useState(authUser.emailVerified);
  const [copiedRef, setCopiedRef] = useState(false);

  const [deleteConfirm, setDeleteConfirm] = useState("");
  const [deleting, setDeleting] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const referralUrl = `${window.location.origin}/?ref=${profile.uid}`;

  const handleCopyReferral = async () => {
    try {
      await navigator.clipboard.writeText(referralUrl);
      setCopiedRef(true);
      setTimeout(() => setCopiedRef(false), 1800);
    } catch {
      // ignore
    }
  };

  const handleSavePrivacy = async () => {
    setSaving(true);
    setSavedOk(false);
    setError(null);
    try {
      await updateUserPrivacy(profile.uid, {
        displayName,
        privacySaveHistory,
        privacyCloudSync,
        privacyMarketing,
        privacyProfileVisible,
        preferredLanguage,
      });
      onProfileUpdated({
        ...profile,
        displayName: displayName.trim().slice(0, 80) || profile.displayName,
        privacySaveHistory,
        privacyCloudSync,
        privacyMarketing,
        privacyProfileVisible,
        preferredLanguage,
      });
      setSavedOk(true);
      setTimeout(() => setSavedOk(false), 2000);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Nu am putut salva preferințele.");
    } finally {
      setSaving(false);
    }
  };

  const handleResendVerification = async () => {
    setVerifMsg(null);
    setError(null);
    try {
      await sendEmailVerification(authUser);
      setVerifMsg("Emailul de verificare a fost trimis. Verifică inbox-ul (și Spam).");
    } catch (err) {
      setError(err instanceof Error ? err.message : "Nu am putut retrimite emailul.");
    }
  };

  const handleRecheckVerification = async () => {
    setVerifMsg(null);
    setError(null);
    try {
      await reload(authUser);
      setVerified(authUser.emailVerified);
      setVerifMsg(
        authUser.emailVerified
          ? "Adresa de email este verificată."
          : "Adresa încă nu apare verificată. Deschide linkul primit pe email."
      );
    } catch (err) {
      setError(err instanceof Error ? err.message : "Nu am putut reverifica starea.");
    }
  };

  const handleDeleteAccount = async () => {
    if (deleteConfirm.trim().toUpperCase() !== "STERGE") return;
    setDeleting(true);
    setError(null);
    try {
      await deleteUserAccountData(profile.uid);
      await clearAllLocalData();
      await deleteUser(authUser);
      onAccountDeleted();
    } catch (err) {
      const code =
        typeof err === "object" && err && "code" in err
          ? String((err as { code: unknown }).code)
          : "";
      if (code === "auth/requires-recent-login") {
        setError(
          "Pentru securitate, autentifică-te din nou și apoi repetă ștergerea definitivă a contului."
        );
      } else {
        setError(err instanceof Error ? err.message : "Nu am putut șterge contul.");
      }
      setDeleting(false);
    }
  };

  return (
    <div className="relative z-10 mx-auto h-full w-full max-w-[980px] overflow-y-auto px-4 py-8 md:px-8">
      {/* Header Identity Card */}
      <div className="flex flex-col justify-between gap-5 rounded-2xl border border-zinc-200 bg-white/90 p-6 sm:flex-row sm:items-center dark:border-zinc-800 dark:bg-zinc-950/90">
        <div className="flex items-center gap-4">
          {profile.photoURL ? (
            <img
              src={profile.photoURL}
              alt={profile.displayName}
              referrerPolicy="no-referrer"
              className="h-14 w-14 shrink-0 rounded-2xl border border-zinc-200 object-cover dark:border-zinc-800"
            />
          ) : (
            <div className="flex h-14 w-14 shrink-0 items-center justify-center rounded-2xl bg-zinc-900 text-white dark:bg-white dark:text-black">
              <ExydusMark className="h-8 w-8" />
            </div>
          )}
          <div className="min-w-0">
            <div className="flex flex-wrap items-center gap-2 text-xs text-zinc-500">
              <ShieldCheck className="h-3.5 w-3.5 text-zinc-900 dark:text-white" />
              <span className="font-semibold text-zinc-900 dark:text-white">
                {ROLE_LABELS[profile.role]} Exydus
              </span>
              <span>·</span>
              <span>Plan {activePlanConfig.name}</span>
            </div>
            <h2 className="mt-1 truncate text-2xl font-semibold tracking-tight text-zinc-950 dark:text-white">
              {profile.displayName}
            </h2>
            <p className="truncate font-mono text-xs text-zinc-500">{profile.email}</p>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          {isStaff && (
            <button
              type="button"
              onClick={onNavigateFounder}
              className="inline-flex items-center gap-2 rounded-xl bg-zinc-900 px-4 py-2 text-xs font-medium text-white transition-opacity hover:opacity-90 dark:bg-white dark:text-black"
            >
              <Shield className="h-3.5 w-3.5" />
              {profile.role === "fondator"
                ? "Founder Dashboard"
                : profile.role === "admin"
                  ? "Admin Panel"
                  : "Staff Panel"}
            </button>
          )}
          <button
            type="button"
            onClick={onLogout}
            className="inline-flex items-center gap-2 rounded-xl border border-zinc-300 px-4 py-2 text-xs font-medium text-zinc-900 transition-colors hover:bg-zinc-100 dark:border-zinc-700 dark:text-zinc-100 dark:hover:bg-zinc-900"
          >
            <LogOut className="h-3.5 w-3.5" />
            Deconectare
          </button>
        </div>
      </div>

      {/* Verification & Subscription Overview */}
      <div className="mt-5 grid grid-cols-1 gap-4 md:grid-cols-2">
        <div className="rounded-2xl border border-zinc-200 bg-white/85 p-5 dark:border-zinc-800 dark:bg-zinc-950/85">
          <div className="flex items-center gap-2 text-sm font-semibold">
            <MailCheck className="h-4 w-4" />
            Verificare adresă email
          </div>
          <p className="mt-2 text-xs leading-relaxed text-zinc-600 dark:text-zinc-400">
            Status curent:{" "}
            <strong className="text-zinc-950 dark:text-white">
              {verified ? "Verificat" : "Neverificat"}
            </strong>
          </p>
          {!verified && (
            <div className="mt-3 flex flex-wrap gap-2">
              <button
                type="button"
                onClick={handleResendVerification}
                className="rounded-lg bg-zinc-900 px-3 py-1.5 text-xs font-medium text-white hover:opacity-90 dark:bg-white dark:text-black"
              >
                Retrimite email
              </button>
              <button
                type="button"
                onClick={handleRecheckVerification}
                className="inline-flex items-center gap-1 rounded-lg border border-zinc-300 px-3 py-1.5 text-xs font-medium hover:bg-zinc-100 dark:border-zinc-700 dark:hover:bg-zinc-900"
              >
                <RefreshCw className="h-3 w-3" />
                Reverifică
              </button>
            </div>
          )}
          {verifMsg && <p className="mt-2 text-xs text-zinc-700 dark:text-zinc-300">{verifMsg}</p>}
        </div>

        <div className="rounded-2xl border border-zinc-200 bg-white/85 p-5 dark:border-zinc-800 dark:bg-zinc-950/85">
          <div className="flex items-center justify-between">
            <div className="text-sm font-semibold">Abonamentul tău</div>
            <span className="font-mono text-xs text-zinc-500">
              {activePlanConfig.priceRon} lei/lună
            </span>
          </div>
          <p className="mt-2 text-xs leading-relaxed text-zinc-600 dark:text-zinc-400">
            Limită zilnică: <strong>{activePlanConfig.dailyMessages}</strong> mesaje AI ·{" "}
            <strong>{activePlanConfig.dailyImages}</strong> imagini ·{" "}
            <strong>{activePlanConfig.dailyVideos}</strong> video · max{" "}
            <strong>{activePlanConfig.maxUploadMb} MB</strong>/fișier.
          </p>
          {(() => {
            const sameDay = profile.usageDay === getUtcDayKey();
            const m = sameDay ? profile.aiRequestsToday || 0 : 0;
            const im = sameDay ? profile.imagesToday || 0 : 0;
            const vd = sameDay ? profile.videosToday || 0 : 0;
            return (
              <p className="mt-1.5 font-mono text-[11px] text-zinc-500">
                Consum azi: {m} mesaje · {im} imagini · {vd} video
              </p>
            );
          })()}
          <button
            type="button"
            onClick={onNavigatePlans}
            className="mt-3 rounded-lg border border-zinc-300 px-3.5 py-1.5 text-xs font-medium transition-colors hover:bg-zinc-100 dark:border-zinc-700 dark:hover:bg-zinc-900"
          >
            Gestionează abonamentul
          </button>
        </div>
      </div>

      {/* Referral Invite Link */}
      <div className="mt-5 rounded-2xl border border-zinc-200 bg-white/85 p-5 dark:border-zinc-800 dark:bg-zinc-950/85">
        <div className="flex items-center gap-2 text-sm font-semibold">
          <Link2 className="h-4 w-4" />
          Invită prieteni cu linkul tău
        </div>
        <p className="mt-1 text-xs text-zinc-600 dark:text-zinc-400">
          Oricine intră prin acest link are referința ta salvată automat la înscriere sau pe lista de așteptare.
        </p>
        <div className="mt-3 flex flex-col gap-2 sm:flex-row">
          <input
            type="text"
            readOnly
            value={referralUrl}
            className="flex-1 rounded-xl border border-zinc-200 bg-zinc-50 px-3.5 py-2 font-mono text-xs text-zinc-800 dark:border-zinc-800 dark:bg-zinc-900 dark:text-zinc-200"
          />
          <button
            type="button"
            onClick={handleCopyReferral}
            className="inline-flex items-center justify-center gap-1.5 rounded-xl bg-zinc-900 px-4 py-2 text-xs font-medium text-white hover:opacity-90 dark:bg-white dark:text-black"
          >
            {copiedRef ? <Check className="h-3.5 w-3.5" /> : <Copy className="h-3.5 w-3.5" />}
            {copiedRef ? "Copiat" : "Copiază link"}
          </button>
        </div>
      </div>

      {/* Profile & Privacy Settings */}
      <div className="mt-5 rounded-2xl border border-zinc-200 bg-white/85 p-6 dark:border-zinc-800 dark:bg-zinc-950/85">
        <h3 className="text-sm font-semibold">Profil și setări de confidențialitate</h3>
        <div className="mt-4 grid grid-cols-1 gap-4 sm:grid-cols-2">
          <div>
            <label className="mb-1 block text-xs font-medium text-zinc-600 dark:text-zinc-400">
              Nume afișat
            </label>
            <input
              type="text"
              maxLength={80}
              value={displayName}
              onChange={(e) => setDisplayName(e.target.value)}
              className="w-full rounded-xl border border-zinc-200 bg-zinc-50 px-3.5 py-2 text-sm focus:border-zinc-500 focus:outline-none dark:border-zinc-800 dark:bg-zinc-900 dark:text-white"
            />
          </div>
          <div>
            <label className="mb-1 block text-xs font-medium text-zinc-600 dark:text-zinc-400">
              Limbă implicită răspunsuri
            </label>
            <select
              value={preferredLanguage}
              onChange={(e) => setPreferredLanguage(e.target.value as LanguageCode)}
              className="w-full rounded-xl border border-zinc-200 bg-zinc-50 px-3.5 py-2 text-sm focus:border-zinc-500 focus:outline-none dark:border-zinc-800 dark:bg-zinc-900 dark:text-white"
            >
              <option value="auto">Auto (după mesaj)</option>
              <option value="ro">Română</option>
              <option value="en">English</option>
              <option value="fr">Français</option>
              <option value="de">Deutsch</option>
              <option value="es">Español</option>
              <option value="it">Italiano</option>
            </select>
          </div>
        </div>

        <div className="mt-5 space-y-3">
          {[
            {
              checked: privacySaveHistory,
              onChange: setPrivacySaveHistory,
              title: "Salvează istoricul conversațiilor",
              desc: "Dacă dezactivezi, conversațiile noi rămân doar în memoria sesiunii curente.",
            },
            {
              checked: privacyCloudSync,
              onChange: setPrivacyCloudSync,
              title: "Sincronizează colecția în cloud",
              desc: "Permite salvarea și sincronizarea elementelor favorite între dispozitive.",
            },
            {
              checked: privacyMarketing,
              onChange: setPrivacyMarketing,
              title: "Comunicări despre noutăți și lansări",
              desc: "Opțional — dezactivat implicit până îl activezi explicit.",
            },
            {
              checked: privacyProfileVisible,
              onChange: setPrivacyProfileVisible,
              title: "Profil vizibil în statistici comunitate",
              desc: "Controlează dacă numele afișat poate apărea în zonele comunitare viitoare.",
            },
          ].map((opt) => (
            <label
              key={opt.title}
              className="flex cursor-pointer items-start justify-between gap-4 rounded-xl border border-zinc-200/80 p-3.5 dark:border-zinc-800/80"
            >
              <div>
                <div className="text-xs font-medium text-zinc-950 dark:text-white">{opt.title}</div>
                <div className="mt-0.5 text-[11px] text-zinc-500">{opt.desc}</div>
              </div>
              <input
                type="checkbox"
                checked={opt.checked}
                onChange={(e) => opt.onChange(e.target.checked)}
                className="mt-1 h-4 w-4 accent-zinc-900 dark:accent-white"
              />
            </label>
          ))}
        </div>

        <div className="mt-4 flex items-center gap-3">
          <button
            type="button"
            onClick={handleSavePrivacy}
            disabled={saving}
            className="inline-flex items-center gap-2 rounded-xl bg-zinc-900 px-4 py-2 text-xs font-medium text-white hover:opacity-90 disabled:opacity-50 dark:bg-white dark:text-black"
          >
            {savedOk && <Check className="h-3.5 w-3.5" />}
            {savedOk ? "Preferințe salvate" : saving ? "Se salvează…" : "Salvează setările"}
          </button>
        </div>
      </div>

      {/* Danger Zone: Permanent Account Deletion */}
      <div className="mt-5 rounded-2xl border border-zinc-300 bg-zinc-50/90 p-6 dark:border-zinc-800 dark:bg-zinc-950/90">
        <div className="flex items-center gap-2 text-sm font-semibold text-zinc-950 dark:text-white">
          <Trash2 className="h-4 w-4" />
          Ștergerea definitivă a contului
        </div>
        <p className="mt-1.5 text-xs leading-relaxed text-zinc-600 dark:text-zinc-400">
          Această acțiune șterge definitiv profilul din cloud, colecția sincronizată, istoricul local și contul de autentificare. Nu poate fi anulată. Scrie <strong>STERGE</strong> pentru confirmare.
        </p>
        <div className="mt-3 flex flex-col gap-2 sm:flex-row">
          <input
            type="text"
            value={deleteConfirm}
            onChange={(e) => setDeleteConfirm(e.target.value)}
            placeholder="Scrie STERGE"
            className="flex-1 rounded-xl border border-zinc-300 bg-white px-3.5 py-2 text-xs font-mono uppercase dark:border-zinc-700 dark:bg-zinc-900 dark:text-white"
          />
          <button
            type="button"
            disabled={deleteConfirm.trim().toUpperCase() !== "STERGE" || deleting}
            onClick={handleDeleteAccount}
            className="rounded-xl bg-zinc-900 px-4 py-2 text-xs font-medium text-white transition-opacity hover:opacity-90 disabled:cursor-not-allowed disabled:opacity-35 dark:bg-white dark:text-black"
          >
            {deleting ? "Se șterge…" : "Șterge contul definitiv"}
          </button>
        </div>
      </div>

      {error && (
        <div className="mt-4 rounded-xl border border-zinc-300 bg-zinc-100 px-4 py-3 text-xs text-zinc-900 dark:border-zinc-700 dark:bg-zinc-900 dark:text-zinc-100">
          {error}
        </div>
      )}
    </div>
  );
}

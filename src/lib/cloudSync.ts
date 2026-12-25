import {
  addDoc,
  collection,
  deleteDoc,
  doc,
  getDoc,
  getDocs,
  limit,
  orderBy,
  query,
  serverTimestamp,
  setDoc,
  updateDoc,
  where,
} from "firebase/firestore";
import type { User } from "firebase/auth";
import type {
  ChangelogEntry,
  CollectionItem,
  CollectionKind,
  ExpenseEntry,
  FeedbackEntry,
  LanguageCode,
  NewsArticle,
  PlanConfig,
  PlanId,
  PlatformSettings,
  PromoCode,
  StatusIncident,
  UserRole,
  WaitlistEntry,
} from "../types";
import { db, FOUNDER_EMAIL, handleFirestoreError, OperationType } from "./firebase";

export const ROLE_LABELS: Record<UserRole, string> = {
  member: "Membru",
  staff: "Staff",
  admin: "Admin",
  fondator: "Fondator",
};

export function hasStaffAccess(role?: UserRole): boolean {
  return role === "staff" || role === "admin" || role === "fondator";
}

export function hasAdminAccess(role?: UserRole): boolean {
  return role === "admin" || role === "fondator";
}

export function parseUserRole(raw: unknown): UserRole {
  if (raw === "fondator" || raw === "admin" || raw === "staff") return raw;
  return "member";
}

export interface CloudUserProfile {
  uid: string;
  email: string;
  displayName: string;
  photoURL?: string;
  role: UserRole;
  plan?: PlanId;
  suspended?: boolean;
  referredBy?: string;
  privacySaveHistory?: boolean;
  privacyCloudSync?: boolean;
  privacyMarketing?: boolean;
  privacyProfileVisible?: boolean;
  preferredLanguage?: LanguageCode;
  aiRequestsToday?: number;
  aiTokensTotal?: number;
  imagesToday?: number;
  videosToday?: number;
  usageDay?: string;
  lastActiveAtMs?: number;
  lastActiveAt?: unknown;
  createdAt?: unknown;
  updatedAt?: unknown;
}

export function getUtcDayKey(): string {
  const now = new Date();
  return `${now.getUTCFullYear()}-${String(now.getUTCMonth() + 1).padStart(2, "0")}-${String(
    now.getUTCDate()
  ).padStart(2, "0")}`;
}

export const DEFAULT_PLANS: Record<PlanId, PlanConfig> = {
  free: {
    id: "free",
    name: "Free",
    priceRon: 0,
    dailyMessages: 25,
    dailyImages: 3,
    dailyVideos: 2,
    maxUploadMb: 4,
    description: "Acces rapid la chatul cosmic Exydus, studio de bază și colecție.",
    features: [
      "Chat Turbo cu umor și emoji",
      "Istoric local, căutare și export conversații",
      "Încărcare imagini și documente de până la 4 MB",
      "Sincronizare colecție în cloud",
    ],
  },
  plus: {
    id: "plus",
    name: "Plus",
    priceRon: 20,
    dailyMessages: 120,
    dailyImages: 15,
    dailyVideos: 8,
    maxUploadMb: 8,
    description: "Mai multă viteză și limite generoase pentru creatori zilnici.",
    features: [
      "120 mesaje AI pe zi + căutare web",
      "15 creații SVG/PNG și 8 exporturi video pe zi",
      "Documente PDF & text până la 8 MB",
      "Suport pentru toate limbile disponibile",
    ],
  },
  premium: {
    id: "premium",
    name: "Premium",
    priceRon: 50,
    dailyMessages: 400,
    dailyImages: 45,
    dailyVideos: 25,
    maxUploadMb: 12,
    description: "Putere extinsă pentru echipe mici, scenarii, cod și conținut vizual.",
    features: [
      "400 mesaje AI pe zi + analiză avansată",
      "45 creații SVG/PNG și 25 exporturi video pe zi",
      "Pachete rapide de idei nelimitate",
      "Coduri promoționale și prioritate la funcții noi",
    ],
  },
  ultra: {
    id: "ultra",
    name: "Ultra",
    priceRon: 132,
    dailyMessages: 1500,
    dailyImages: 150,
    dailyVideos: 80,
    maxUploadMb: 15,
    description: "Capacitate maximă Exydus pentru producție intensă și experimente.",
    features: [
      "1500 mesaje AI pe zi (limită configurabilă)",
      "150 creații grafice și 80 randări video pe zi",
      "Încărcări mari până la 15 MB per fișier",
      "Acces timpuriu la noutăți și module experimentale",
    ],
  },
};

export const PLAN_ORDER: PlanId[] = ["free", "plus", "premium", "ultra"];

function sanitizeId(raw: string): string {
  const cleaned = raw.replace(/[^a-zA-Z0-9_-]/g, "_").slice(0, 120);
  return cleaned || `item_${Date.now()}`;
}

function tsToMs(val: unknown): number | undefined {
  if (val && typeof (val as { toMillis?: () => number }).toMillis === "function") {
    return (val as { toMillis: () => number }).toMillis();
  }
  return undefined;
}

export function isFounderUser(user: User | null): boolean {
  if (!user) return false;
  return user.email === FOUNDER_EMAIL && user.emailVerified;
}

function mapUserDoc(data: Record<string, unknown>): CloudUserProfile {
  return {
    uid: String(data.uid || ""),
    email: String(data.email || ""),
    displayName: String(data.displayName || "Utilizator Exydus"),
    photoURL: typeof data.photoURL === "string" ? data.photoURL : undefined,
    role: parseUserRole(data.role),
    plan: (data.plan === "plus" || data.plan === "premium" || data.plan === "ultra"
      ? data.plan
      : "free") as PlanId,
    suspended: Boolean(data.suspended),
    referredBy: typeof data.referredBy === "string" ? data.referredBy : undefined,
    privacySaveHistory: data.privacySaveHistory !== false,
    privacyCloudSync: data.privacyCloudSync !== false,
    privacyMarketing: Boolean(data.privacyMarketing),
    privacyProfileVisible: Boolean(data.privacyProfileVisible),
    preferredLanguage: (typeof data.preferredLanguage === "string"
      ? data.preferredLanguage
      : "auto") as LanguageCode,
    aiRequestsToday: typeof data.aiRequestsToday === "number" ? data.aiRequestsToday : 0,
    aiTokensTotal: typeof data.aiTokensTotal === "number" ? data.aiTokensTotal : 0,
    imagesToday: typeof data.imagesToday === "number" ? data.imagesToday : 0,
    videosToday: typeof data.videosToday === "number" ? data.videosToday : 0,
    usageDay: typeof data.usageDay === "string" ? data.usageDay : undefined,
    lastActiveAtMs: tsToMs(data.lastActiveAt) ?? tsToMs(data.updatedAt),
    lastActiveAt: data.lastActiveAt,
    createdAt: data.createdAt,
    updatedAt: data.updatedAt,
  };
}

export async function ensureUserProfile(
  user: User,
  referredBy?: string
): Promise<CloudUserProfile> {
  const uid = user.uid;
  const email = user.email || "";
  const isFounder = isFounderUser(user);
  const userPath = `users/${uid}`;
  const userRef = doc(db, "users", uid);

  try {
    const snap = await getDoc(userRef);
    if (snap.exists()) {
      const mapped = mapUserDoc(snap.data() as Record<string, unknown>);
      if (isFounder) {
        const adminRef = doc(db, "admins", uid);
        const adminSnap = await getDoc(adminRef);
        if (!adminSnap.exists()) {
          await setDoc(adminRef, {
            uid,
            email: email.slice(0, 180),
            role: "fondator",
            grantedAt: serverTimestamp(),
          });
        }
      }
      // Best-effort heartbeat for active users metric
      try {
        await updateDoc(userRef, {
          lastActiveAt: serverTimestamp(),
          updatedAt: serverTimestamp(),
        });
      } catch {
        // Non-blocking heartbeat
      }
      return mapped;
    }

    const displayName = (
      user.displayName ||
      email.split("@")[0] ||
      "Utilizator Exydus"
    ).slice(0, 80);

    const payload: Record<string, unknown> = {
      uid,
      email: email.slice(0, 180),
      displayName,
      role: isFounder ? "fondator" : "member",
      plan: isFounder ? "ultra" : "free",
      suspended: false,
      privacySaveHistory: true,
      privacyCloudSync: true,
      privacyMarketing: false,
      privacyProfileVisible: false,
      preferredLanguage: "auto",
      aiRequestsToday: 0,
      aiTokensTotal: 0,
      imagesToday: 0,
      videosToday: 0,
      usageDay: getUtcDayKey(),
      lastActiveAt: serverTimestamp(),
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    };
    if (user.photoURL && user.photoURL.length <= 500) {
      payload.photoURL = user.photoURL;
    }
    if (referredBy && referredBy !== uid && referredBy.length <= 128) {
      payload.referredBy = sanitizeId(referredBy);
    }

    await setDoc(userRef, payload);

    if (isFounder) {
      await setDoc(doc(db, "admins", uid), {
        uid,
        email: email.slice(0, 180),
        role: "fondator",
        grantedAt: serverTimestamp(),
      });
    }

    return {
      uid,
      email,
      displayName,
      photoURL: user.photoURL || undefined,
      role: isFounder ? "fondator" : "member",
      plan: isFounder ? "ultra" : "free",
      suspended: false,
      referredBy: referredBy && referredBy !== uid ? sanitizeId(referredBy) : undefined,
      privacySaveHistory: true,
      privacyCloudSync: true,
      privacyMarketing: false,
      privacyProfileVisible: false,
      preferredLanguage: "auto",
      aiRequestsToday: 0,
      aiTokensTotal: 0,
      imagesToday: 0,
      videosToday: 0,
      usageDay: getUtcDayKey(),
      lastActiveAtMs: Date.now(),
    };
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, userPath);
  }
}

export async function updateUserPrivacy(
  uid: string,
  updates: {
    displayName?: string;
    privacySaveHistory?: boolean;
    privacyCloudSync?: boolean;
    privacyMarketing?: boolean;
    privacyProfileVisible?: boolean;
    preferredLanguage?: LanguageCode;
  }
): Promise<void> {
  const path = `users/${uid}`;
  try {
    const clean: Record<string, unknown> = { updatedAt: serverTimestamp() };
    if (updates.displayName !== undefined) {
      clean.displayName = updates.displayName.trim().slice(0, 80) || "Utilizator Exydus";
    }
    if (updates.privacySaveHistory !== undefined) {
      clean.privacySaveHistory = updates.privacySaveHistory;
    }
    if (updates.privacyCloudSync !== undefined) {
      clean.privacyCloudSync = updates.privacyCloudSync;
    }
    if (updates.privacyMarketing !== undefined) {
      clean.privacyMarketing = updates.privacyMarketing;
    }
    if (updates.privacyProfileVisible !== undefined) {
      clean.privacyProfileVisible = updates.privacyProfileVisible;
    }
    if (updates.preferredLanguage !== undefined) {
      clean.preferredLanguage = updates.preferredLanguage;
    }
    await updateDoc(doc(db, "users", uid), clean);
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

export async function recordUserAiUsage(
  profile: CloudUserProfile,
  addedTokens: number
): Promise<{
  aiRequestsToday: number;
  aiTokensTotal: number;
  imagesToday: number;
  videosToday: number;
  usageDay: string;
}> {
  const today = getUtcDayKey();
  const isSameDay = profile.usageDay === today;
  const nextRequests = (isSameDay ? profile.aiRequestsToday || 0 : 0) + 1;
  const nextImages = isSameDay ? profile.imagesToday || 0 : 0;
  const nextVideos = isSameDay ? profile.videosToday || 0 : 0;
  const nextTokens = Math.min(100_000_000, (profile.aiTokensTotal || 0) + Math.max(0, Math.round(addedTokens)));

  try {
    await updateDoc(doc(db, "users", profile.uid), {
      aiRequestsToday: nextRequests,
      aiTokensTotal: nextTokens,
      imagesToday: nextImages,
      videosToday: nextVideos,
      usageDay: today,
      lastActiveAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });
  } catch {
    // Non-blocking usage write
  }
  return {
    aiRequestsToday: nextRequests,
    aiTokensTotal: nextTokens,
    imagesToday: nextImages,
    videosToday: nextVideos,
    usageDay: today,
  };
}

export async function recordUserMediaUsage(
  profile: CloudUserProfile,
  kind: "image" | "video"
): Promise<{
  aiRequestsToday: number;
  imagesToday: number;
  videosToday: number;
  usageDay: string;
}> {
  const today = getUtcDayKey();
  const isSameDay = profile.usageDay === today;
  const nextRequests = isSameDay ? profile.aiRequestsToday || 0 : 0;
  const nextImages = (isSameDay ? profile.imagesToday || 0 : 0) + (kind === "image" ? 1 : 0);
  const nextVideos = (isSameDay ? profile.videosToday || 0 : 0) + (kind === "video" ? 1 : 0);

  try {
    await updateDoc(doc(db, "users", profile.uid), {
      aiRequestsToday: nextRequests,
      imagesToday: nextImages,
      videosToday: nextVideos,
      usageDay: today,
      lastActiveAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });
  } catch {
    // Non-blocking usage write
  }
  return {
    aiRequestsToday: nextRequests,
    imagesToday: nextImages,
    videosToday: nextVideos,
    usageDay: today,
  };
}

export async function deleteUserAccountData(uid: string): Promise<void> {
  // Delete user's collection entries first (up to 100)
  try {
    const q = query(
      collection(db, "users", uid, "collections"),
      where("ownerId", "==", uid),
      limit(100)
    );
    const snap = await getDocs(q);
    for (const d of snap.docs) {
      await deleteDoc(d.ref);
    }
  } catch {
    // Proceed to remove user profile document
  }
  try {
    await deleteDoc(doc(db, "users", uid));
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, `users/${uid}`);
  }
}

// --- Collections ---
export async function fetchCloudCollection(uid: string): Promise<CollectionItem[]> {
  const path = `users/${uid}/collections`;
  try {
    const q = query(
      collection(db, "users", uid, "collections"),
      where("ownerId", "==", uid),
      limit(60)
    );
    const snap = await getDocs(q);
    return snap.docs.map((d) => {
      const data = d.data();
      const createdAtMs = tsToMs(data.createdAt) ?? Date.now();
      return {
        id: d.id,
        kind: (data.kind || "prompt") as CollectionKind,
        title: String(data.title || "Creație Exydus"),
        subtitle: typeof data.subtitle === "string" ? data.subtitle : undefined,
        prompt: typeof data.prompt === "string" ? data.prompt : undefined,
        imageUrl: typeof data.imageUrl === "string" ? data.imageUrl : undefined,
        textContent: typeof data.textContent === "string" ? data.textContent : undefined,
        codeContent: typeof data.codeContent === "string" ? data.codeContent : undefined,
        svgContent: typeof data.svgContent === "string" ? data.svgContent : undefined,
        aspectRatio: typeof data.aspectRatio === "string" ? data.aspectRatio : undefined,
        favorite: Boolean(data.favorite),
        tags: Array.isArray(data.tags) ? data.tags.slice(0, 8) : undefined,
        createdAt: createdAtMs,
      };
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, path);
  }
}

export async function saveCloudCollectionItem(uid: string, item: CollectionItem): Promise<void> {
  const itemId = sanitizeId(item.id);
  const path = `users/${uid}/collections/${itemId}`;
  const ref = doc(db, "users", uid, "collections", itemId);

  const safeImageUrl =
    item.imageUrl && !item.imageUrl.startsWith("data:") && item.imageUrl.length <= 600
      ? item.imageUrl
      : undefined;

  const safeTags = (item.tags || [])
    .filter((t): t is string => typeof t === "string" && t.trim().length > 0)
    .map((t) => t.trim().slice(0, 40))
    .slice(0, 8);

  const payload: Record<string, unknown> = {
    ownerId: uid,
    kind: item.kind,
    title: (item.title || "Creație Exydus").slice(0, 120),
    favorite: Boolean(item.favorite),
    createdAt: serverTimestamp(),
    updatedAt: serverTimestamp(),
  };

  if (item.subtitle) payload.subtitle = item.subtitle.slice(0, 300);
  if (item.prompt) payload.prompt = item.prompt.slice(0, 1000);
  if (safeImageUrl) payload.imageUrl = safeImageUrl;
  if (item.textContent) payload.textContent = item.textContent.slice(0, 12000);
  if (item.codeContent) payload.codeContent = item.codeContent.slice(0, 25000);
  if (item.svgContent && item.svgContent.length <= 40000) payload.svgContent = item.svgContent;
  if (item.aspectRatio) payload.aspectRatio = item.aspectRatio.slice(0, 12);
  if (safeTags.length > 0) payload.tags = safeTags;

  try {
    const existing = await getDoc(ref);
    if (existing.exists()) {
      const updatePayload: Record<string, unknown> = {
        title: payload.title,
        favorite: payload.favorite,
        updatedAt: serverTimestamp(),
      };
      if (item.subtitle !== undefined) updatePayload.subtitle = (item.subtitle || "").slice(0, 300);
      if (item.textContent !== undefined) updatePayload.textContent = (item.textContent || "").slice(0, 12000);
      if (safeTags.length > 0) updatePayload.tags = safeTags;
      await updateDoc(ref, updatePayload);
    } else {
      await setDoc(ref, payload);
    }
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, path);
  }
}

export async function toggleCloudFavorite(uid: string, itemId: string, favorite: boolean): Promise<void> {
  const safeId = sanitizeId(itemId);
  const path = `users/${uid}/collections/${safeId}`;
  try {
    await updateDoc(doc(db, "users", uid, "collections", safeId), {
      favorite,
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

export async function deleteCloudCollectionItem(uid: string, itemId: string): Promise<void> {
  const safeId = sanitizeId(itemId);
  const path = `users/${uid}/collections/${safeId}`;
  try {
    await deleteDoc(doc(db, "users", uid, "collections", safeId));
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, path);
  }
}

// --- Settings: Announcement, Platform (Maintenance), Plans ---
export async function fetchAnnouncement(): Promise<string> {
  try {
    const snap = await getDoc(doc(db, "settings", "announcement"));
    if (snap.exists()) {
      const data = snap.data();
      return typeof data.text === "string" ? data.text : "";
    }
    return "";
  } catch {
    return "";
  }
}

export async function saveAnnouncement(
  uid: string,
  authorName: string,
  text: string
): Promise<void> {
  const path = "settings/announcement";
  try {
    await setDoc(doc(db, "settings", "announcement"), {
      text: text.trim().slice(0, 240),
      authorName: (authorName || "Fondator Exydus").slice(0, 80),
      updatedBy: uid,
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, path);
  }
}

export async function fetchPlatformSettings(): Promise<PlatformSettings> {
  try {
    const snap = await getDoc(doc(db, "settings", "platform"));
    if (snap.exists()) {
      const data = snap.data();
      return {
        maintenanceMode: Boolean(data.maintenanceMode),
        maintenanceMessage:
          typeof data.maintenanceMessage === "string" && data.maintenanceMessage.trim()
            ? data.maintenanceMessage
            : "Exydus primește actualizări importante. Revenim curând pe orbită!",
      };
    }
  } catch {
    // Ignore and return default
  }
  return {
    maintenanceMode: false,
    maintenanceMessage: "Exydus primește actualizări importante. Revenim curând pe orbită!",
  };
}

export async function savePlatformSettings(
  uid: string,
  settings: PlatformSettings
): Promise<void> {
  const path = "settings/platform";
  try {
    await setDoc(doc(db, "settings", "platform"), {
      maintenanceMode: Boolean(settings.maintenanceMode),
      maintenanceMessage: settings.maintenanceMessage.trim().slice(0, 240),
      updatedBy: uid,
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, path);
  }
}

export async function fetchPlansConfig(): Promise<Record<PlanId, PlanConfig>> {
  try {
    const snap = await getDoc(doc(db, "settings", "plans"));
    if (snap.exists()) {
      const raw = snap.data().plans as Record<string, Partial<PlanConfig>> | undefined;
      if (raw && typeof raw === "object") {
        const merged: Record<PlanId, PlanConfig> = { ...DEFAULT_PLANS };
        for (const id of PLAN_ORDER) {
          const override = raw[id];
          if (override && typeof override === "object") {
            merged[id] = {
              ...DEFAULT_PLANS[id],
              dailyMessages:
                typeof override.dailyMessages === "number" && override.dailyMessages >= 1
                  ? Math.round(override.dailyMessages)
                  : DEFAULT_PLANS[id].dailyMessages,
              dailyImages:
                typeof override.dailyImages === "number" && override.dailyImages >= 0
                  ? Math.round(override.dailyImages)
                  : DEFAULT_PLANS[id].dailyImages,
              dailyVideos:
                typeof override.dailyVideos === "number" && override.dailyVideos >= 0
                  ? Math.round(override.dailyVideos)
                  : DEFAULT_PLANS[id].dailyVideos,
              maxUploadMb:
                typeof override.maxUploadMb === "number" && override.maxUploadMb >= 1
                  ? Math.round(override.maxUploadMb)
                  : DEFAULT_PLANS[id].maxUploadMb,
            };
          }
        }
        return merged;
      }
    }
  } catch {
    // Fallback to defaults
  }
  return { ...DEFAULT_PLANS };
}

export async function savePlansConfig(
  uid: string,
  plans: Record<PlanId, PlanConfig>
): Promise<void> {
  const path = "settings/plans";
  const compact: Record<string, Record<string, number>> = {};
  for (const id of PLAN_ORDER) {
    compact[id] = {
      dailyMessages: Math.max(1, Math.round(plans[id].dailyMessages)),
      dailyImages: Math.max(0, Math.round(plans[id].dailyImages)),
      dailyVideos: Math.max(0, Math.round(plans[id].dailyVideos)),
      maxUploadMb: Math.min(20, Math.max(1, Math.round(plans[id].maxUploadMb))),
    };
  }
  try {
    await setDoc(doc(db, "settings", "plans"), {
      plans: compact,
      updatedBy: uid,
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, path);
  }
}

// --- Founder: Users ---
export async function fetchAllUsersForFounder(): Promise<CloudUserProfile[]> {
  const path = "users";
  try {
    const q = query(collection(db, "users"), limit(100));
    const snap = await getDocs(q);
    return snap.docs.map((d) => mapUserDoc(d.data() as Record<string, unknown>));
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, path);
  }
}

export async function updateUserByFounder(
  uid: string,
  updates: { plan?: PlanId; suspended?: boolean; role?: UserRole }
): Promise<void> {
  const path = `users/${uid}`;
  try {
    const clean: Record<string, unknown> = { updatedAt: serverTimestamp() };
    if (updates.plan) clean.plan = updates.plan;
    if (updates.role) clean.role = updates.role;
    if (updates.suspended !== undefined) clean.suspended = updates.suspended;
    await updateDoc(doc(db, "users", uid), clean);
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

// --- Promo Codes (doc ID = UPPERCASE code for direct get without public list) ---
export async function fetchPromos(): Promise<PromoCode[]> {
  try {
    const q = query(collection(db, "promos"), limit(50));
    const snap = await getDocs(q);
    return snap.docs.map((d) => {
      const data = d.data();
      return {
        id: d.id,
        code: String(data.code || d.id),
        discountPercent: Number(data.discountPercent || 0),
        maxUses: Number(data.maxUses || 1),
        usedCount: Number(data.usedCount || 0),
        active: Boolean(data.active),
        planScope: (data.planScope || "all") as PromoCode["planScope"],
        createdAtMs: tsToMs(data.createdAt),
      };
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, "promos");
  }
}

export async function createPromo(
  uid: string,
  input: {
    code: string;
    discountPercent: number;
    maxUses: number;
    planScope: PromoCode["planScope"];
  }
): Promise<void> {
  const cleanCode = input.code.toUpperCase().replace(/[^A-Z0-9_-]/g, "").slice(0, 32);
  if (cleanCode.length < 2) throw new Error("Codul promoțional trebuie să aibă cel puțin 2 caractere.");
  const path = `promos/${cleanCode}`;
  try {
    await setDoc(doc(db, "promos", cleanCode), {
      code: cleanCode,
      discountPercent: Math.min(100, Math.max(1, Math.round(input.discountPercent))),
      maxUses: Math.min(100_000, Math.max(1, Math.round(input.maxUses))),
      usedCount: 0,
      active: true,
      planScope: input.planScope,
      createdBy: uid,
      createdAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, path);
  }
}

export async function togglePromoActive(codeId: string, active: boolean): Promise<void> {
  const path = `promos/${codeId}`;
  try {
    await updateDoc(doc(db, "promos", codeId), { active });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

export async function deletePromo(codeId: string): Promise<void> {
  const path = `promos/${codeId}`;
  try {
    await deleteDoc(doc(db, "promos", codeId));
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, path);
  }
}

export async function lookupPromoCode(rawCode: string): Promise<PromoCode | null> {
  const cleanCode = rawCode.trim().toUpperCase().replace(/[^A-Z0-9_-]/g, "");
  if (cleanCode.length < 2) return null;
  try {
    const snap = await getDoc(doc(db, "promos", cleanCode));
    if (!snap.exists()) return null;
    const data = snap.data();
    return {
      id: snap.id,
      code: String(data.code || snap.id),
      discountPercent: Number(data.discountPercent || 0),
      maxUses: Number(data.maxUses || 1),
      usedCount: Number(data.usedCount || 0),
      active: Boolean(data.active),
      planScope: (data.planScope || "all") as PromoCode["planScope"],
      createdAtMs: tsToMs(data.createdAt),
    };
  } catch {
    return null;
  }
}

// --- Expenses (Founder only) ---
export async function fetchExpenses(): Promise<ExpenseEntry[]> {
  try {
    const q = query(collection(db, "expenses"), orderBy("createdAt", "desc"), limit(80));
    const snap = await getDocs(q);
    return snap.docs.map((d) => {
      const data = d.data();
      return {
        id: d.id,
        title: String(data.title || ""),
        category: (data.category || "altele") as ExpenseEntry["category"],
        amountRon: Number(data.amountRon || 0),
        note: typeof data.note === "string" ? data.note : undefined,
        createdAtMs: tsToMs(data.createdAt),
      };
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, "expenses");
  }
}

export async function createExpense(
  uid: string,
  input: { title: string; category: ExpenseEntry["category"]; amountRon: number; note?: string }
): Promise<void> {
  const payload: Record<string, unknown> = {
    title: input.title.trim().slice(0, 120),
    category: input.category,
    amountRon: Math.max(0, Number(input.amountRon) || 0),
    createdBy: uid,
    createdAt: serverTimestamp(),
  };
  if (input.note && input.note.trim()) {
    payload.note = input.note.trim().slice(0, 300);
  }
  try {
    await addDoc(collection(db, "expenses"), payload);
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, "expenses");
  }
}

export async function deleteExpense(id: string): Promise<void> {
  try {
    await deleteDoc(doc(db, "expenses", id));
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, `expenses/${id}`);
  }
}

// --- Marketing: Waitlist & Feedback ---
export async function submitWaitlist(input: {
  email: string;
  name?: string;
  interest?: string;
  referredBy?: string;
}): Promise<void> {
  const payload: Record<string, unknown> = {
    email: input.email.trim().slice(0, 180),
    createdAt: serverTimestamp(),
  };
  if (input.name?.trim()) payload.name = input.name.trim().slice(0, 80);
  if (input.interest?.trim()) payload.interest = input.interest.trim().slice(0, 160);
  if (input.referredBy?.trim()) payload.referredBy = sanitizeId(input.referredBy);
  try {
    await addDoc(collection(db, "waitlist"), payload);
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, "waitlist");
  }
}

export async function fetchWaitlist(): Promise<WaitlistEntry[]> {
  try {
    const q = query(collection(db, "waitlist"), orderBy("createdAt", "desc"), limit(100));
    const snap = await getDocs(q);
    return snap.docs.map((d) => {
      const data = d.data();
      return {
        id: d.id,
        email: String(data.email || ""),
        name: typeof data.name === "string" ? data.name : undefined,
        interest: typeof data.interest === "string" ? data.interest : undefined,
        referredBy: typeof data.referredBy === "string" ? data.referredBy : undefined,
        createdAtMs: tsToMs(data.createdAt),
      };
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, "waitlist");
  }
}

export async function deleteWaitlist(id: string): Promise<void> {
  try {
    await deleteDoc(doc(db, "waitlist", id));
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, `waitlist/${id}`);
  }
}

export async function submitFeedback(input: {
  category: FeedbackEntry["category"];
  rating: number;
  message: string;
  userEmail?: string;
  userId?: string;
}): Promise<void> {
  const payload: Record<string, unknown> = {
    category: input.category,
    rating: Math.min(5, Math.max(1, Math.round(input.rating))),
    message: input.message.trim().slice(0, 1000),
    resolved: false,
    createdAt: serverTimestamp(),
  };
  if (input.userEmail?.trim()) payload.userEmail = input.userEmail.trim().slice(0, 180);
  if (input.userId?.trim()) payload.userId = sanitizeId(input.userId);
  try {
    await addDoc(collection(db, "feedback"), payload);
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, "feedback");
  }
}

export async function fetchFeedback(): Promise<FeedbackEntry[]> {
  try {
    const q = query(collection(db, "feedback"), orderBy("createdAt", "desc"), limit(100));
    const snap = await getDocs(q);
    return snap.docs.map((d) => {
      const data = d.data();
      return {
        id: d.id,
        category: (data.category || "altele") as FeedbackEntry["category"],
        rating: Number(data.rating || 5),
        message: String(data.message || ""),
        userEmail: typeof data.userEmail === "string" ? data.userEmail : undefined,
        userId: typeof data.userId === "string" ? data.userId : undefined,
        resolved: Boolean(data.resolved),
        createdAtMs: tsToMs(data.createdAt),
      };
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, "feedback");
  }
}

export async function toggleFeedbackResolved(id: string, resolved: boolean): Promise<void> {
  try {
    await updateDoc(doc(db, "feedback", id), { resolved });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, `feedback/${id}`);
  }
}

export async function deleteFeedback(id: string): Promise<void> {
  try {
    await deleteDoc(doc(db, "feedback", id));
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, `feedback/${id}`);
  }
}

// --- EXYDUS News ---
export async function fetchNews(): Promise<NewsArticle[]> {
  try {
    const q = query(collection(db, "news"), orderBy("createdAt", "desc"), limit(30));
    const snap = await getDocs(q);
    return snap.docs.map((d) => {
      const data = d.data();
      return {
        id: d.id,
        title: String(data.title || ""),
        summary: String(data.summary || ""),
        body: String(data.body || ""),
        authorName: String(data.authorName || "EXYDUS"),
        createdAtMs: tsToMs(data.createdAt),
      };
    });
  } catch {
    return [];
  }
}

export async function createNews(
  uid: string,
  authorName: string,
  input: { title: string; summary: string; body: string }
): Promise<void> {
  try {
    await addDoc(collection(db, "news"), {
      title: input.title.trim().slice(0, 140),
      summary: input.summary.trim().slice(0, 320),
      body: input.body.trim().slice(0, 6000),
      authorName: (authorName || "Fondator Exydus").slice(0, 80),
      createdBy: uid,
      createdAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, "news");
  }
}

export async function deleteNews(id: string): Promise<void> {
  try {
    await deleteDoc(doc(db, "news", id));
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, `news/${id}`);
  }
}

// --- Status: Incidents & Changelog ---
export async function fetchIncidents(): Promise<StatusIncident[]> {
  try {
    const q = query(collection(db, "incidents"), orderBy("createdAt", "desc"), limit(30));
    const snap = await getDocs(q);
    return snap.docs.map((d) => {
      const data = d.data();
      return {
        id: d.id,
        title: String(data.title || ""),
        severity: (data.severity || "minor") as StatusIncident["severity"],
        status: (data.status || "investigare") as StatusIncident["status"],
        details: typeof data.details === "string" ? data.details : undefined,
        createdAtMs: tsToMs(data.createdAt),
      };
    });
  } catch {
    return [];
  }
}

export async function createIncident(
  uid: string,
  input: {
    title: string;
    severity: StatusIncident["severity"];
    status: StatusIncident["status"];
    details?: string;
  }
): Promise<void> {
  const payload: Record<string, unknown> = {
    title: input.title.trim().slice(0, 140),
    severity: input.severity,
    status: input.status,
    createdBy: uid,
    createdAt: serverTimestamp(),
  };
  if (input.details?.trim()) payload.details = input.details.trim().slice(0, 1000);
  try {
    await addDoc(collection(db, "incidents"), payload);
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, "incidents");
  }
}

export async function updateIncidentStatus(
  id: string,
  status: StatusIncident["status"]
): Promise<void> {
  try {
    await updateDoc(doc(db, "incidents", id), { status });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, `incidents/${id}`);
  }
}

export async function deleteIncident(id: string): Promise<void> {
  try {
    await deleteDoc(doc(db, "incidents", id));
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, `incidents/${id}`);
  }
}

export async function fetchChangelog(): Promise<ChangelogEntry[]> {
  try {
    const q = query(collection(db, "changelog"), orderBy("createdAt", "desc"), limit(30));
    const snap = await getDocs(q);
    return snap.docs.map((d) => {
      const data = d.data();
      return {
        id: d.id,
        version: String(data.version || ""),
        title: String(data.title || ""),
        notes: String(data.notes || ""),
        createdAtMs: tsToMs(data.createdAt),
      };
    });
  } catch {
    return [];
  }
}

export async function createChangelog(
  uid: string,
  input: { version: string; title: string; notes: string }
): Promise<void> {
  try {
    await addDoc(collection(db, "changelog"), {
      version: input.version.trim().slice(0, 24),
      title: input.title.trim().slice(0, 120),
      notes: input.notes.trim().slice(0, 1200),
      createdBy: uid,
      createdAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, "changelog");
  }
}

export async function deleteChangelog(id: string): Promise<void> {
  try {
    await deleteDoc(doc(db, "changelog", id));
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, `changelog/${id}`);
  }
}

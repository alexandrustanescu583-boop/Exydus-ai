import { useEffect, useRef, useState, type ClipboardEvent, type FormEvent, type KeyboardEvent } from "react";
import {
  createUserWithEmailAndPassword,
  getAdditionalUserInfo,
  sendEmailVerification,
  sendPasswordResetEmail,
  signInWithEmailAndPassword,
  signInWithPopup,
} from "firebase/auth";
import { ArrowLeft, Check, Eye, EyeOff, Lock, Mail, X } from "lucide-react";
import { auth, googleProvider } from "../lib/firebase";
import { ExydusMark } from "./ExydusMark";

type AuthStep = "login" | "register" | "otp";
type OtpPhase = "input" | "checking" | "error" | "verified";

export interface SignedInPayload {
  provider: "google" | "register" | "login";
  isNewUser: boolean;
  uid: string;
}

interface AuthModalProps {
  onClose: () => void;
  onSignedIn: (info: SignedInPayload) => void;
  referredBy?: string;
}

function mapAuthError(err: unknown): string {
  const code =
    typeof err === "object" && err && "code" in err
      ? String((err as { code: unknown }).code)
      : "";
  const msg = err instanceof Error ? err.message : "Nu am putut finaliza autentificarea.";
  if (code === "auth/popup-closed-by-user") {
    return "Fereastra de conectare Google a fost închisă. Încearcă din nou.";
  }
  if (code === "auth/operation-not-allowed") {
    return "Conectarea cu Email/Parolă nu este activată încă în Firebase Console (Authentication → Sign-in method → Email/Password). Poți folosi Google imediat!";
  }
  if (code === "auth/invalid-credential" || code === "auth/wrong-password" || code === "auth/user-not-found") {
    return "Email sau parolă incorectă.";
  }
  if (code === "auth/email-already-in-use") {
    return "Există deja un cont înregistrat cu această adresă de email.";
  }
  if (code === "auth/weak-password") {
    return "Parola trebuie să aibă cel puțin 6 caractere.";
  }
  if (code === "auth/invalid-email") {
    return "Adresa de email nu are un format valid.";
  }
  if (code === "auth/too-many-requests") {
    return "Prea multe încercări. Așteaptă puțin și încearcă din nou.";
  }
  return msg;
}

const ORBIT_PETALS = [0, 60, 120, 180, 240, 300];

export function AuthModal({ onClose, onSignedIn, referredBy }: AuthModalProps) {
  const [step, setStep] = useState<AuthStep>("login");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [showPassword, setShowPassword] = useState(false);
  const [loading, setLoading] = useState(false);
  const [googlePhase, setGooglePhase] = useState<"idle" | "loading" | "success">("idle");
  const [googleRippleKey, setGoogleRippleKey] = useState(0);
  const [error, setError] = useState<string | null>(null);

  // Kinetic 6-digit OTP verification flow
  const [otpDigits, setOtpDigits] = useState<string[]>(["", "", "", "", "", ""]);
  const [otpPhase, setOtpPhase] = useState<OtpPhase>("input");
  const [otpError, setOtpError] = useState<string | null>(null);
  const [otpNotice, setOtpNotice] = useState<string | null>(null);
  const [testCodeHint, setTestCodeHint] = useState<string | null>(null);
  const [deliveryMode, setDeliveryMode] = useState<"email" | "test" | null>(null);
  const [resendTimer, setResendTimer] = useState(0);
  const [shakeKey, setShakeKey] = useState(0);
  const [boxPopKey, setBoxPopKey] = useState(0);
  const [firebaseLinkSent, setFirebaseLinkSent] = useState(false);

  const digitRefs = useRef<Array<HTMLInputElement | null>>([]);

  useEffect(() => {
    const onKey = (e: globalThis.KeyboardEvent) => {
      if (e.key === "Escape") onClose();
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [onClose]);

  useEffect(() => {
    if (resendTimer <= 0) return;
    const t = window.setTimeout(() => setResendTimer((v) => v - 1), 1000);
    return () => window.clearTimeout(t);
  }, [resendTimer]);

  const focusBox = (idx: number) => {
    window.requestAnimationFrame(() => digitRefs.current[idx]?.focus());
  };

  const handleGoogleLogin = async () => {
    setGoogleRippleKey((k) => k + 1);
    setLoading(true);
    setGooglePhase("loading");
    setError(null);
    try {
      const cred = await signInWithPopup(auth, googleProvider);
      const extra = getAdditionalUserInfo(cred);
      setGooglePhase("success");
      setGoogleRippleKey((k) => k + 1);
      await new Promise((r) => window.setTimeout(r, 520));
      onSignedIn({
        provider: "google",
        isNewUser: Boolean(extra?.isNewUser),
        uid: cred.user.uid,
      });
      onClose();
    } catch (err) {
      setGooglePhase("idle");
      setError(mapAuthError(err));
    } finally {
      setLoading(false);
    }
  };

  const handleAuthSubmit = async (e: FormEvent) => {
    e.preventDefault();
    setLoading(true);
    setError(null);
    try {
      if (step === "register") {
        const cred = await createUserWithEmailAndPassword(auth, email.trim(), password);
        try {
          await sendEmailVerification(cred.user);
        } catch {
          // Non-blocking verification email
        }
        onSignedIn({
          provider: "register",
          isNewUser: true,
          uid: cred.user.uid,
        });
        onClose();
      } else {
        const cred = await signInWithEmailAndPassword(auth, email.trim(), password);
        onSignedIn({
          provider: "login",
          isNewUser: false,
          uid: cred.user.uid,
        });
        onClose();
      }
    } catch (err) {
      setError(mapAuthError(err));
    } finally {
      setLoading(false);
    }
  };

  const requestResetCode = async (targetEmail: string, triggerFirebaseLink = true) => {
    const cleaned = targetEmail.trim();
    if (!cleaned || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(cleaned)) {
      setError("Introdu mai întâi o adresă de email validă pentru verificare.");
      return;
    }

    setLoading(true);
    setError(null);
    setOtpError(null);
    setOtpNotice(null);
    setTestCodeHint(null);
    setFirebaseLinkSent(false);

    try {
      // Request cryptographically random 6-digit code from server
      const res = await fetch("/api/auth/send-code", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ email: cleaned, purpose: "reset" }),
      });
      const data = await res.json();
      if (!res.ok) {
        setError(data.error || "Nu am putut trimite codul de verificare.");
        return;
      }

      setDeliveryMode(data.deliveryMode === "email" ? "email" : "test");
      if (data.deliveryMode === "test" && typeof data.testCode === "string") {
        setTestCodeHint(data.testCode);
      }

      // Also trigger real Firebase password reset link in parallel
      if (triggerFirebaseLink) {
        sendPasswordResetEmail(auth, cleaned)
          .then(() => setFirebaseLinkSent(true))
          .catch(() => {
            // Silently ignore if Email/Password isn't enabled yet in Firebase Console
          });
      }

      setStep("otp");
      setOtpPhase("input");
      setOtpDigits(["", "", "", "", "", ""]);
      setBoxPopKey((k) => k + 1);
      setResendTimer(30);
      setTimeout(() => focusBox(0), 220);
    } catch {
      setError("Nu am putut comunica cu serverul pentru trimiterea codului.");
    } finally {
      setLoading(false);
    }
  };

  const verifyOtp = async (code: string) => {
    setOtpPhase("checking");
    setOtpError(null);
    setOtpNotice(null);

    const minAnimDelay = new Promise((r) => setTimeout(r, 950));
    try {
      const [resp] = await Promise.all([
        fetch("/api/auth/verify-code", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ email: email.trim(), code }),
        }),
        minAnimDelay,
      ]);
      const data = await resp.json();

      if (resp.ok && data.verified) {
        setOtpPhase("verified");
        setOtpNotice(
          firebaseLinkSent
            ? "Am trimis și linkul oficial de resetare parolă pe emailul tău Firebase."
            : null
        );
      } else {
        setOtpPhase("error");
        setOtpError(data.error || "Codul introdus nu este corect.");
        setShakeKey((k) => k + 1);
        setTimeout(() => focusBox(5), 180);
      }
    } catch {
      setOtpPhase("error");
      setOtpError("Eroare la verificarea codului. Încearcă din nou.");
      setShakeKey((k) => k + 1);
    }
  };

  const handleDigitChange = (idx: number, raw: string) => {
    const cleaned = raw.replace(/\D/g, "");
    if (!cleaned) {
      setOtpDigits((prev) => {
        const next = [...prev];
        next[idx] = "";
        return next;
      });
      if (otpPhase === "error") setOtpPhase("input");
      return;
    }

    const digit = cleaned.slice(-1);
    const next = [...otpDigits];
    next[idx] = digit;
    setOtpDigits(next);
    if (otpPhase === "error") {
      setOtpPhase("input");
      setOtpError(null);
    }

    if (idx < 5) {
      focusBox(idx + 1);
    } else if (next.every((d) => d.length === 1)) {
      void verifyOtp(next.join(""));
    }
  };

  const handleDigitKeyDown = (idx: number, e: KeyboardEvent<HTMLInputElement>) => {
    if (e.key === "Backspace" && !otpDigits[idx] && idx > 0) {
      e.preventDefault();
      focusBox(idx - 1);
    }
    if (e.key === "ArrowLeft" && idx > 0) {
      e.preventDefault();
      focusBox(idx - 1);
    }
    if (e.key === "ArrowRight" && idx < 5) {
      e.preventDefault();
      focusBox(idx + 1);
    }
  };

  const handleDigitPaste = (e: ClipboardEvent<HTMLInputElement>) => {
    e.preventDefault();
    const pasted = e.clipboardData.getData("text").replace(/\D/g, "").slice(0, 6);
    if (!pasted) return;
    const next = ["", "", "", "", "", ""];
    for (let i = 0; i < pasted.length; i++) next[i] = pasted[i];
    setOtpDigits(next);
    if (pasted.length === 6) {
      void verifyOtp(pasted);
    } else {
      focusBox(pasted.length);
    }
  };

  const handleFillTestCode = () => {
    if (!testCodeHint || testCodeHint.length !== 6) return;
    const chars = testCodeHint.split("");
    setOtpDigits(chars);
    setOtpPhase("input");
    setOtpError(null);
    void verifyOtp(testCodeHint);
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4">
      <div className="fixed inset-0 bg-black/75 backdrop-blur-sm" onClick={onClose} />

      <div
        role="dialog"
        aria-modal="true"
        aria-label="Autentificare Exydus"
        className="relative z-10 w-full max-w-[400px] overflow-hidden rounded-[28px] border border-zinc-200 bg-white shadow-[0_32px_90px_rgba(0,0,0,0.45)] dark:border-zinc-800 dark:bg-zinc-950"
      >
        <button
          type="button"
          onClick={onClose}
          aria-label="Închide"
          className={`absolute right-4 top-4 z-20 rounded-full p-1.5 transition-colors ${
            step === "otp"
              ? "text-zinc-500 hover:bg-zinc-100 hover:text-zinc-950 dark:hover:bg-zinc-900 dark:hover:text-white"
              : "bg-white/10 text-white/80 hover:bg-white/20 hover:text-white"
          }`}
        >
          <X className="h-4 w-4" />
        </button>

        {/* STEP 1 & 2: Layered Cosmic Wave Login / Register */}
        {step !== "otp" && (
          <div key={step} className="exydus-step-in">
            {/* Layered Monochrome Cosmic Wave Header */}
            <div className="relative overflow-hidden bg-[#050506] px-7 pb-14 pt-8 text-white">
              {/* Subtle Starfield Dots */}
              <svg
                viewBox="0 0 400 180"
                className="pointer-events-none absolute inset-0 h-full w-full opacity-75"
                aria-hidden="true"
              >
                <circle cx="38" cy="24" r="1" fill="#fff" opacity="0.7" />
                <circle cx="112" cy="18" r="1.2" fill="#e4e4e7" opacity="0.6" />
                <circle cx="185" cy="34" r="0.9" fill="#fff" opacity="0.5" />
                <circle cx="242" cy="16" r="1.3" fill="#fff" opacity="0.8" />
                <circle cx="308" cy="28" r="1" fill="#d4d4d8" opacity="0.65" />
                <circle cx="364" cy="48" r="1.1" fill="#fff" opacity="0.7" />
                <circle cx="66" cy="56" r="0.9" fill="#fff" opacity="0.5" />
                <circle cx="290" cy="64" r="1" fill="#a1a1aa" opacity="0.6" />
                <circle cx="340" cy="20" r="0.8" fill="#fff" opacity="0.5" />
                {/* Subtle orbital arc */}
                <ellipse
                  cx="322"
                  cy="68"
                  rx="76"
                  ry="20"
                  fill="none"
                  stroke="#fff"
                  strokeOpacity="0.14"
                  strokeWidth="1"
                  transform="rotate(-14 322 68)"
                />
              </svg>

              {/* Drifting Layered Monochrome Horizon Waves */}
              <svg
                viewBox="0 0 440 80"
                preserveAspectRatio="none"
                className="exydus-wave-drift pointer-events-none absolute -bottom-1 -left-5 h-16 w-[calc(100%+40px)]"
                aria-hidden="true"
              >
                <path
                  d="M0,48 C90,10 175,68 270,34 C340,10 390,32 440,22 L440,80 L0,80 Z"
                  fill="#27272a"
                  opacity="0.7"
                />
                <path
                  d="M0,58 C100,26 190,74 295,44 C355,26 400,48 440,36 L440,80 L0,80 Z"
                  fill="#52525b"
                  opacity="0.55"
                />
                <path
                  d="M0,66 C115,44 210,78 320,54 C370,42 410,58 440,50 L440,80 L0,80 Z"
                  className="fill-white dark:fill-zinc-950"
                />
              </svg>

              <div className="relative z-10 flex items-center gap-2 text-xs font-semibold tracking-tight text-white/95">
                <div className="flex h-7 w-7 items-center justify-center rounded-lg bg-white/12 ring-1 ring-white/20 backdrop-blur-sm">
                  <ExydusMark className="h-4 w-4 text-white" festive={new Date().getMonth() === 11} />
                </div>
                <span>Exydus</span>
              </div>

              <h2 className="relative z-10 mt-5 text-[28px] font-semibold leading-tight tracking-tight text-white">
                {step === "register" ? "Creează cont" : "Bine ai revenit"}
              </h2>
              <p className="relative z-10 mt-1 text-xs text-zinc-300">
                {referredBy
                  ? "Invitație activă detectată — intră pe orbită."
                  : step === "register"
                    ? "Începe experiența spațială Exydus în câteva secunde."
                    : "Continuă exact de unde ai rămas."}
              </p>
            </div>

            {/* Form Body */}
            <div className="px-7 pb-7 pt-3">
              <form onSubmit={handleAuthSubmit} className="space-y-3.5">
                {/* Email */}
                <div>
                  <label className="sr-only" htmlFor="exydus-auth-email">
                    Adresă email
                  </label>
                  <div className="relative flex items-center rounded-2xl border border-zinc-200 bg-zinc-50 px-3.5 transition-colors focus-within:border-zinc-900 focus-within:bg-white dark:border-zinc-800 dark:bg-zinc-900 dark:focus-within:border-white dark:focus-within:bg-zinc-950">
                    <Mail className="h-4 w-4 shrink-0 text-zinc-400" />
                    <div className="min-w-0 flex-1 px-3 py-2.5">
                      <div className="text-[10px] font-medium text-zinc-400">Email</div>
                      <input
                        id="exydus-auth-email"
                        type="email"
                        required
                        value={email}
                        onChange={(e) => setEmail(e.target.value)}
                        placeholder="nume@exemplu.ro"
                        className="w-full bg-transparent text-sm font-medium text-zinc-950 placeholder:font-normal placeholder:text-zinc-400 focus:outline-none dark:text-white"
                      />
                    </div>
                  </div>
                </div>

                {/* Password */}
                <div>
                  <label className="sr-only" htmlFor="exydus-auth-password">
                    Parolă
                  </label>
                  <div className="relative flex items-center rounded-2xl border border-zinc-200 bg-zinc-50 px-3.5 transition-colors focus-within:border-zinc-900 focus-within:bg-white dark:border-zinc-800 dark:bg-zinc-900 dark:focus-within:border-white dark:focus-within:bg-zinc-950">
                    <Lock className="h-4 w-4 shrink-0 text-zinc-400" />
                    <div className="min-w-0 flex-1 px-3 py-2.5">
                      <div className="text-[10px] font-medium text-zinc-400">Parolă</div>
                      <input
                        id="exydus-auth-password"
                        type={showPassword ? "text" : "password"}
                        required
                        minLength={6}
                        value={password}
                        onChange={(e) => setPassword(e.target.value)}
                        placeholder="Minim 6 caractere"
                        className="w-full bg-transparent text-sm font-medium text-zinc-950 placeholder:font-normal placeholder:text-zinc-400 focus:outline-none dark:text-white"
                      />
                    </div>
                    <button
                      type="button"
                      onClick={() => setShowPassword((v) => !v)}
                      aria-label={showPassword ? "Ascunde parola" : "Arată parola"}
                      className="rounded-lg p-1 text-zinc-400 hover:text-zinc-900 dark:hover:text-white"
                    >
                      {showPassword ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
                    </button>
                  </div>
                </div>

                {step === "login" && (
                  <div className="flex justify-end">
                    <button
                      type="button"
                      disabled={loading}
                      onClick={() => requestResetCode(email, true)}
                      className="text-xs font-medium text-zinc-600 transition-colors hover:text-zinc-950 dark:text-zinc-400 dark:hover:text-white"
                    >
                      Ai uitat parola?
                    </button>
                  </div>
                )}

                {error && (
                  <div className="exydus-shake rounded-xl border border-zinc-300 bg-zinc-100 px-3.5 py-2.5 text-xs leading-relaxed text-zinc-900 dark:border-zinc-700 dark:bg-zinc-900 dark:text-zinc-100">
                    {error}
                  </div>
                )}

                <button
                  type="submit"
                  disabled={loading}
                  className="w-full rounded-full bg-zinc-950 py-3.5 text-sm font-semibold text-white shadow-md transition-all hover:opacity-90 active:scale-[0.985] disabled:opacity-50 dark:bg-white dark:text-black"
                >
                  {loading
                    ? "Se conectează…"
                    : step === "register"
                      ? "Creează cont"
                      : "Conectare"}
                </button>
              </form>

              <div className="my-5 flex items-center gap-3 text-[11px] text-zinc-400">
                <div className="h-px flex-1 bg-zinc-200 dark:bg-zinc-800" />
                <span>sau continuă cu</span>
                <div className="h-px flex-1 bg-zinc-200 dark:bg-zinc-800" />
              </div>

              {/* Single Real OAuth Provider (Google) with animated conic border, press shockwave & particle burst */}
              <div className="relative">
                {/* Radiating 4-color particle burst triggered on every tap & on success */}
                {googleRippleKey > 0 && (
                  <div
                    key={`burst-${googleRippleKey}`}
                    aria-hidden="true"
                    className="pointer-events-none absolute inset-0 z-20 flex items-center justify-center overflow-visible"
                  >
                    <span className="exydus-google-wave absolute inset-0 rounded-full border-2 border-[#4285f4]" />
                    {[
                      { gx: "-135px", gy: "-34px", c: "#4285F4", s: "h-2.5 w-2.5" },
                      { gx: "-96px", gy: "-48px", c: "#EA4335", s: "h-2 w-2" },
                      { gx: "-42px", gy: "-56px", c: "#FBBC05", s: "h-2.5 w-2.5" },
                      { gx: "22px", gy: "-58px", c: "#34A853", s: "h-2 w-2" },
                      { gx: "88px", gy: "-46px", c: "#4285F4", s: "h-2.5 w-2.5" },
                      { gx: "138px", gy: "-24px", c: "#EA4335", s: "h-2 w-2" },
                      { gx: "-126px", gy: "32px", c: "#34A853", s: "h-2 w-2" },
                      { gx: "-62px", gy: "48px", c: "#4285F4", s: "h-2.5 w-2.5" },
                      { gx: "18px", gy: "52px", c: "#EA4335", s: "h-2 w-2" },
                      { gx: "78px", gy: "46px", c: "#FBBC05", s: "h-2.5 w-2.5" },
                      { gx: "132px", gy: "28px", c: "#34A853", s: "h-2 w-2" },
                    ].map((p, i) => (
                      <span
                        key={i}
                        style={
                          {
                            "--gx": p.gx,
                            "--gy": p.gy,
                            backgroundColor: p.c,
                          } as React.CSSProperties
                        }
                        className={`exydus-google-particle absolute left-1/2 top-1/2 rounded-full shadow-sm ${p.s}`}
                      />
                    ))}
                  </div>
                )}

                <div
                  className={`exydus-google-enter relative overflow-hidden rounded-full p-[1.8px] transition-transform duration-300 ${
                    googlePhase === "success"
                      ? "exydus-google-pop shadow-[0_0_32px_-2px_rgba(16,185,129,0.8)]"
                      : googlePhase === "loading"
                        ? "exydus-google-pop shadow-[0_0_34px_-4px_rgba(66,133,244,0.8)]"
                        : "hover:-translate-y-0.5 hover:shadow-[0_12px_28px_-10px_rgba(66,133,244,0.45)]"
                  }`}
                >
                  {/* Continuous rotating 4-color Google border aura */}
                  <span
                    aria-hidden="true"
                    className={
                      googlePhase === "success"
                        ? "absolute inset-0 bg-emerald-500"
                        : "exydus-google-ring"
                    }
                  />

                  <button
                    type="button"
                    onClick={handleGoogleLogin}
                    disabled={loading}
                    className={`group relative z-10 flex w-full items-center justify-center gap-2.5 overflow-hidden rounded-full py-3 text-sm font-semibold transition-all duration-200 active:scale-[0.93] disabled:cursor-wait ${
                      googlePhase === "success"
                        ? "bg-emerald-500 text-white"
                        : googlePhase === "loading"
                          ? "bg-zinc-950 text-white"
                          : "bg-white text-zinc-950 dark:bg-zinc-950 dark:text-white"
                    }`}
                  >
                    {/* Specular light sweep gliding continuously across the pill */}
                    {googlePhase === "idle" && (
                      <span
                        aria-hidden="true"
                        className="exydus-google-sheen pointer-events-none absolute inset-y-0 left-0 w-1/3 bg-gradient-to-r from-transparent via-zinc-200/75 to-transparent dark:via-white/25"
                      />
                    )}

                    {/* Flowing 4-color shimmer bar along the bottom edge while connecting */}
                    {googlePhase === "loading" && (
                      <span
                        aria-hidden="true"
                        className="pointer-events-none absolute inset-x-0 bottom-0 h-[3px] overflow-hidden bg-white/10"
                      >
                        <span className="exydus-google-progress block h-full w-2/5 bg-gradient-to-r from-[#4285F4] via-[#EA4335] via-50% to-[#34A853]" />
                      </span>
                    )}

                    {/* Expanding inner ripple burst on tap */}
                    {googleRippleKey > 0 && (
                      <span
                        key={googleRippleKey}
                        aria-hidden="true"
                        className="exydus-google-ripple pointer-events-none absolute h-20 w-20 rounded-full bg-white/40"
                      />
                    )}

                    <span className="relative z-10 flex h-5 w-5 shrink-0 items-center justify-center">
                      {googlePhase === "loading" ? (
                        <span className="exydus-google-orbit block h-4 w-4 rounded-full border-2 border-[#4285f4] border-r-[#ea4335] border-b-[#fbbc05] border-l-[#34a853]" />
                      ) : googlePhase === "success" ? (
                        <svg viewBox="0 0 24 24" className="h-5 w-5" fill="none" aria-hidden="true">
                          <path
                            d="M5 13l4.5 4.5L19 7"
                            stroke="currentColor"
                            strokeWidth="2.8"
                            strokeLinecap="round"
                            strokeLinejoin="round"
                            className="exydus-google-check-draw"
                          />
                        </svg>
                      ) : (
                        <svg
                          viewBox="0 0 24 24"
                          className="exydus-google-g-float h-[18px] w-[18px]"
                          aria-hidden="true"
                        >
                          <path
                            fill="#4285F4"
                            d="M22.56 12.25c0-.78-.07-1.53-.2-2.25H12v4.26h5.92c-.26 1.37-1.04 2.53-2.21 3.31v2.77h3.57c2.08-1.92 3.28-4.74 3.28-8.09z"
                          />
                          <path
                            fill="#34A853"
                            d="M12 23c2.97 0 5.46-.98 7.28-2.66l-3.57-2.77c-.98.66-2.23 1.06-3.71 1.06-2.86 0-5.29-1.93-6.16-4.53H2.18v2.84C3.99 20.53 7.7 23 12 23z"
                          />
                          <path
                            fill="#FBBC05"
                            d="M5.84 14.09c-.22-.66-.35-1.36-.35-2.09s.13-1.43.35-2.09V7.07H2.18C1.43 8.55 1 10.22 1 12s.43 3.45 1.18 4.93l3.66-2.84z"
                          />
                          <path
                            fill="#EA4335"
                            d="M12 5.38c1.62 0 3.06.56 4.21 1.64l3.15-3.15C17.45 2.09 14.97 1 12 1 7.7 1 3.99 3.47 2.18 7.07l3.66 2.84c.87-2.6 3.3-4.53 6.16-4.53z"
                          />
                        </svg>
                      )}
                    </span>

                    <span className="relative z-10">
                      {googlePhase === "loading"
                        ? "Se conectează cu Google…"
                        : googlePhase === "success"
                          ? "Conectat!"
                          : "Continuă cu Google"}
                    </span>
                  </button>
                </div>
              </div>

              <p className="mt-5 text-center text-xs text-zinc-500">
                {step === "register" ? "Ai deja un cont?" : "Nou pe Exydus?"}{" "}
                <button
                  type="button"
                  onClick={() => {
                    setStep(step === "register" ? "login" : "register");
                    setError(null);
                  }}
                  className="font-semibold text-zinc-950 underline decoration-zinc-300 underline-offset-4 hover:decoration-zinc-950 dark:text-white dark:decoration-zinc-700 dark:hover:decoration-white"
                >
                  {step === "register" ? "Conectează-te" : "Creează cont"}
                </button>
              </p>
            </div>
          </div>
        )}

        {/* STEP 3: Kinetic 6-Digit Email Verification & Orbital Morph */}
        {step === "otp" && (
          <div className="exydus-step-in flex min-h-[490px] flex-col justify-between px-7 pb-7 pt-5">
            <div>
              <button
                type="button"
                onClick={() => {
                  setStep("login");
                  setOtpPhase("input");
                  setOtpError(null);
                }}
                className="inline-flex items-center gap-1.5 rounded-full py-1 pr-2 text-xs font-medium text-zinc-600 transition-colors hover:text-zinc-950 dark:text-zinc-400 dark:hover:text-white"
              >
                <ArrowLeft className="h-3.5 w-3.5" />
                <span>Înapoi</span>
              </button>

              {/* Floating Tilted Monochrome Envelope */}
              <div className="mt-7 flex justify-center">
                <div className="exydus-envelope-bob relative flex h-12 w-16 items-center justify-center rounded-xl bg-zinc-950 shadow-lg dark:bg-white">
                  <svg viewBox="0 0 64 48" className="h-full w-full" aria-hidden="true">
                    <path
                      d="M4 8 L32 28 L60 8"
                      fill="none"
                      stroke="currentColor"
                      strokeWidth="3.5"
                      strokeLinecap="round"
                      strokeLinejoin="round"
                      className="text-white dark:text-zinc-950"
                    />
                  </svg>
                  <span
                    aria-hidden="true"
                    className="h-3 w-3 rounded-full bg-white ring-2 ring-zinc-950 absolute -bottom-1 right-2.5 dark:bg-zinc-950 dark:ring-white"
                  />
                </div>
              </div>

              {/* Dynamic Status Headline */}
              <div className="mt-5 text-center">
                <h2 className="text-2xl font-semibold tracking-tight text-zinc-950 dark:text-white">
                  {otpPhase === "checking"
                    ? "Se verifică codul…"
                    : otpPhase === "error"
                      ? "Hai să încercăm din nou"
                      : otpPhase === "verified"
                        ? "Ai fost verificat!"
                        : "Verifică emailul"}
                </h2>
                <p className="mt-1.5 text-xs text-zinc-500 dark:text-zinc-400">
                  {otpPhase === "checking"
                    ? "Confirmăm codul de 6 cifre pe server…"
                    : otpPhase === "error"
                      ? otpError || "Codul introdus nu este corect."
                      : otpPhase === "verified"
                        ? "Emailul tău a fost confirmat."
                        : (
                          <>
                            Introdu codul trimis la{" "}
                            <span className="font-medium text-zinc-800 dark:text-zinc-200">
                              {email.trim()}
                            </span>
                          </>
                        )}
                </p>
              </div>
            </div>

            {/* Central Choreographed Morph Stage */}
            <div className="my-8 flex min-h-[170px] flex-col items-center justify-center">
              {/* STATE A: 6 Floating Digit Boxes (Input & Shake-on-Error) */}
              {(otpPhase === "input" || otpPhase === "error") && (
                <div
                  key={`${boxPopKey}-${shakeKey}`}
                  className={`flex items-center justify-center gap-2 ${
                    otpPhase === "error" ? "exydus-shake" : ""
                  }`}
                >
                  {otpDigits.map((digit, i) => (
                    <input
                      key={i}
                      ref={(el) => {
                        digitRefs.current[i] = el;
                      }}
                      type="text"
                      inputMode="numeric"
                      autoComplete={i === 0 ? "one-time-code" : "off"}
                      maxLength={1}
                      value={digit}
                      onChange={(e) => handleDigitChange(i, e.target.value)}
                      onKeyDown={(e) => handleDigitKeyDown(i, e)}
                      onPaste={handleDigitPaste}
                      aria-label={`Cifra ${i + 1}`}
                      style={{
                        animationDelay: otpPhase === "input" ? `${i * 55}ms` : "0ms",
                      }}
                      className={`${
                        otpPhase === "input" ? "exydus-box-pop" : ""
                      } h-14 w-11 rounded-2xl border-2 text-center font-mono text-xl font-semibold tabular-nums transition-all focus:outline-none ${
                        otpPhase === "error"
                          ? "border-zinc-950 bg-zinc-100 text-zinc-950 dark:border-white dark:bg-zinc-900 dark:text-white"
                          : digit
                            ? "border-zinc-900 bg-white text-zinc-950 shadow-sm dark:border-zinc-200 dark:bg-zinc-900 dark:text-white"
                            : "border-zinc-200 bg-zinc-50 text-zinc-950 focus:border-zinc-950 focus:bg-white dark:border-zinc-800 dark:bg-zinc-900/70 dark:text-white dark:focus:border-white"
                      }`}
                    />
                  ))}
                </div>
              )}

              {/* STATE B: 6-Petal Spinning Orbital Ring (Checking) */}
              {otpPhase === "checking" && (
                <div className="relative flex h-40 w-40 items-center justify-center" aria-live="polite">
                  <div className="exydus-orbit-spin relative h-full w-full">
                    {ORBIT_PETALS.map((deg, idx) => (
                      <div
                        key={deg}
                        style={{ transform: `rotate(${deg}deg)` }}
                        className="absolute inset-0 flex items-start justify-center"
                      >
                        <div
                          style={{ animationDelay: `${idx * 45}ms` }}
                          className="exydus-petal-in h-11 w-4.5 rounded-full bg-zinc-950 shadow-md dark:bg-white"
                        />
                      </div>
                    ))}
                  </div>
                </div>
              )}

              {/* STATE C: Converged Octagonal Badge + Drawn Checkmark (Verified) */}
              {otpPhase === "verified" && (
                <div className="flex flex-col items-center">
                  <div className="exydus-badge-pop relative flex h-28 w-28 items-center justify-center">
                    <svg viewBox="0 0 120 120" className="h-full w-full text-zinc-950 dark:text-white" aria-hidden="true">
                      <path
                        fill="currentColor"
                        d="M46 10 Q60 2 74 10 L95 22 Q109 30 109 46 L109 74 Q109 90 95 98 L74 110 Q60 118 46 110 L25 98 Q11 90 11 74 L11 46 Q11 30 25 22 Z"
                      />
                      <path
                        d="M39 62 L53 76 L83 45"
                        fill="none"
                        stroke="currentColor"
                        strokeWidth="8"
                        strokeLinecap="round"
                        strokeLinejoin="round"
                        className="exydus-check-draw text-white dark:text-zinc-950"
                      />
                    </svg>
                  </div>
                  {otpNotice && (
                    <p className="mt-4 max-w-[260px] text-center text-[11px] leading-relaxed text-zinc-500">
                      {otpNotice}
                    </p>
                  )}
                </div>
              )}
            </div>

            {/* Bottom Controls */}
            <div className="space-y-3">
              {otpPhase === "verified" ? (
                <button
                  type="button"
                  onClick={() => {
                    setStep("login");
                    setOtpPhase("input");
                    setOtpError(null);
                  }}
                  className="w-full rounded-full bg-zinc-950 py-3.5 text-sm font-semibold text-white shadow-md transition-all hover:opacity-90 active:scale-[0.985] dark:bg-white dark:text-black"
                >
                  Înapoi la Login
                </button>
              ) : (
                <>
                  <div className="text-center text-xs text-zinc-500">
                    {resendTimer > 0 ? (
                      <span className="tabular-nums">Retrimite codul în {resendTimer}s</span>
                    ) : (
                      <button
                        type="button"
                        disabled={loading}
                        onClick={() => requestResetCode(email, false)}
                        className="font-semibold text-zinc-950 underline underline-offset-4 hover:opacity-80 disabled:opacity-40 dark:text-white"
                      >
                        Retrimite codul
                      </button>
                    )}
                  </div>

                  {/* Honest Test-Mode Preview Strip (only shown if RESEND_API_KEY is not configured) */}
                  {deliveryMode === "test" && testCodeHint && otpPhase !== "checking" && (
                    <div className="flex items-center justify-between gap-2 rounded-2xl border border-zinc-200 bg-zinc-50 px-3.5 py-2.5 text-[11px] text-zinc-600 dark:border-zinc-800 dark:bg-zinc-900 dark:text-zinc-400">
                      <span>
                        Mod test: <strong className="font-mono tracking-wider text-zinc-950 dark:text-white">{testCodeHint}</strong>
                      </span>
                      <button
                        type="button"
                        onClick={handleFillTestCode}
                        className="font-semibold text-zinc-950 underline underline-offset-2 dark:text-white"
                      >
                        Completează
                      </button>
                    </div>
                  )}
                </>
              )}
            </div>
          </div>
        )}
      </div>
    </div>
  );
}

import { Component, type ErrorInfo, type ReactNode, useEffect, useRef, useState } from "react";
import {
  ArrowRight,
  Calendar,
  CheckCircle2,
  Loader2,
  LogOut,
  Sparkles,
  UserCheck,
} from "lucide-react";
import {
  formatBirthdayAutoSlash,
  parseBirthdayInput,
} from "./ageGuard";
import { OpusStarburst } from "./OpusStarburst";

interface ErrorBoundaryProps {
  children: ReactNode;
}

interface ErrorBoundaryState {
  hasError: boolean;
  message: string;
}

export class FirestoreErrorBoundary extends Component<
  ErrorBoundaryProps,
  ErrorBoundaryState
> {
  state: ErrorBoundaryState = { hasError: false, message: "" };

  static getDerivedStateFromError(error: Error): ErrorBoundaryState {
    return {
      hasError: true,
      message: error.message || "An unexpected workspace error occurred.",
    };
  }

  componentDidCatch(error: Error, info: ErrorInfo): void {
    console.error("Workspace boundary caught:", error, info);
  }

  render() {
    if (this.state.hasError) {
      let parsedMsg = this.state.message;
      try {
        const parsed = JSON.parse(this.state.message) as { error?: string };
        if (parsed?.error) parsedMsg = parsed.error;
      } catch {
        // Keep string message
      }
      return (
        <div className="flex min-h-dvh items-center justify-center bg-(--base) p-6 text-(--ink)">
          <div className="w-full max-w-md rounded-3xl border border-(--hairline) bg-(--surface) p-6 text-center shadow-xl">
            <OpusStarburst size={42} className="mx-auto mb-3" />
            <h1 className="flame-prose text-2xl font-semibold">Workspace Sync Issue</h1>
            <p className="mt-2 text-sm text-(--muted)">{parsedMsg}</p>
            <button
              type="button"
              onClick={() => window.location.reload()}
              className="flame-send mt-5 inline-flex items-center gap-2 rounded-full px-5 py-2.5 text-sm font-semibold"
            >
              Reload opusAi
            </button>
          </div>
        </div>
      );
    }
    return this.props.children;
  }
}

function getTodayIsoDate(): string {
  const now = new Date();
  const y = now.getFullYear();
  const m = String(now.getMonth() + 1).padStart(2, "0");
  const d = String(now.getDate()).padStart(2, "0");
  return `${y}-${m}-${d}`;
}

interface SignInScreenProps {
  preferredName: string;
  onChangePreferredName: (name: string) => void;
  birthday: string;
  onChangeBirthday: (isoDate: string) => void;
  onGoogleSignIn: () => Promise<void>;
  onAppleSignIn: () => Promise<void>;
  onContinueWithName: () => void;
  loading: boolean;
  loadingProvider?: "google" | "apple" | "name" | null;
  error: string | null;
}

export function SignInScreen({
  preferredName,
  onChangePreferredName,
  birthday,
  onChangeBirthday,
  onGoogleSignIn,
  onAppleSignIn,
  onContinueWithName,
  loading,
  loadingProvider = null,
  error,
}: SignInScreenProps) {
  const [birthdayText, setBirthdayText] = useState(() => {
    const parsed = parseBirthdayInput(birthday);
    return parsed.valid && parsed.displayDate ? parsed.displayDate : "";
  });
  const [localError, setLocalError] = useState<string | null>(null);
  const datePickerRef = useRef<HTMLInputElement | null>(null);

  useEffect(() => {
    const parsed = parseBirthdayInput(birthday);
    if (parsed.valid && parsed.displayDate && parsed.isoDate !== parseBirthdayInput(birthdayText).isoDate) {
      setBirthdayText(parsed.displayDate);
    }
  }, [birthday, birthdayText]);

  const parsedBirthday = parseBirthdayInput(birthdayText);
  const pickerValue = parsedBirthday.valid && parsedBirthday.isoDate ? parsedBirthday.isoDate : "";
  const todayIso = getTodayIsoDate();

  const handleTypedBirthdayChange = (rawValue: string) => {
    const prevDigits = birthdayText.replace(/\D/g, "");
    const nextDigits = rawValue.replace(/\D/g, "");
    const formatted =
      rawValue.length < birthdayText.length && prevDigits.length === nextDigits.length
        ? rawValue
        : formatBirthdayAutoSlash(rawValue);

    setBirthdayText(formatted);
    setLocalError(null);

    const check = parseBirthdayInput(formatted);
    if (check.valid && check.isoDate) {
      onChangeBirthday(check.isoDate);
    } else {
      onChangeBirthday("");
    }
  };

  const handleDatePickerChange = (isoValue: string) => {
    setLocalError(null);
    const check = parseBirthdayInput(isoValue);
    if (check.valid && check.isoDate && check.displayDate) {
      setBirthdayText(check.displayDate);
      onChangeBirthday(check.isoDate);
    } else if (!isoValue) {
      setBirthdayText("");
      onChangeBirthday("");
    } else {
      setLocalError(check.error || "Please select a valid birthday.");
      onChangeBirthday("");
    }
  };

  const handleFormSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (loading) return;
    if (birthdayText.trim() && parsedBirthday.valid && parsedBirthday.isoDate) {
      onChangeBirthday(parsedBirthday.isoDate);
    }
    onContinueWithName();
  };

  const handleGoogleClick = () => {
    if (loading) return;
    if (birthdayText.trim() && parsedBirthday.valid && parsedBirthday.isoDate) {
      onChangeBirthday(parsedBirthday.isoDate);
    }
    void onGoogleSignIn();
  };

  const handleAppleClick = () => {
    if (loading) return;
    if (birthdayText.trim() && parsedBirthday.valid && parsedBirthday.isoDate) {
      onChangeBirthday(parsedBirthday.isoDate);
    }
    void onAppleSignIn();
  };

  const displayError = localError || error;

  return (
    <div className="flex min-h-dvh flex-col items-center justify-center bg-(--base) px-4 py-8 text-(--ink)">
      <div className="opus-enter w-full max-w-[430px] rounded-[28px] border border-(--hairline) bg-(--surface) p-7 sm:p-8 shadow-2xl">
        <div className="flex flex-col items-center text-center">
          <OpusStarburst size={48} className="mb-3" />
          <h1 className="flame-prose text-[32px] font-semibold tracking-tight">
            Welcome to opusAi
          </h1>
          <p className="mt-2 text-sm leading-relaxed text-(--muted)">
            Enter your name, or sign in with Google or Apple for cloud sync and AI memory.
          </p>
        </div>

        <form onSubmit={handleFormSubmit} className="mt-6 space-y-4">
          <div>
            <label
              htmlFor="opus-signin-name"
              className="mb-1.5 block text-xs font-semibold text-(--muted)"
            >
              Your Name
            </label>
            <input
              id="opus-signin-name"
              type="text"
              autoFocus
              value={preferredName}
              onChange={(e) => onChangePreferredName(e.target.value)}
              placeholder="Enter your name (optional)…"
              maxLength={80}
              className="w-full rounded-2xl border border-(--hairline) bg-(--field) px-4 py-3 text-sm text-(--ink) outline-none transition focus:border-(--accent) focus:ring-2 focus:ring-(--accent)/25"
            />
          </div>

          <div>
            <div className="mb-1.5 flex items-center justify-between">
              <label
                htmlFor="opus-signin-birthday"
                className="block text-xs font-semibold text-(--muted)"
              >
                Birthday <span className="text-(--muted) font-normal">(optional)</span>
              </label>
              <span className="text-[11px] text-(--muted)">
                MM/DD/YYYY or pick date
              </span>
            </div>

            <div
              className={`flex items-center gap-2 rounded-2xl border bg-(--field) pl-4 pr-2 py-1.5 transition focus-within:ring-2 ${
                localError
                  ? "border-red-500/60 focus-within:border-red-500 focus-within:ring-red-500/20"
                  : parsedBirthday.valid
                  ? "border-emerald-500/45 focus-within:border-emerald-500 focus-within:ring-emerald-500/20"
                  : "border-(--hairline) focus-within:border-(--accent) focus-within:ring-(--accent)/25"
              }`}
            >
              <input
                id="opus-signin-birthday"
                type="text"
                inputMode="numeric"
                autoComplete="bday"
                value={birthdayText}
                onChange={(e) => handleTypedBirthdayChange(e.target.value)}
                placeholder="MM/DD/YYYY"
                maxLength={10}
                aria-label="Birthday (MM/DD/YYYY)"
                className="min-w-0 flex-1 bg-transparent py-1.5 text-sm tabular-nums text-(--ink) outline-none placeholder:text-(--muted)/70"
              />

              <div className="relative flex items-center">
                <input
                  ref={datePickerRef}
                  type="date"
                  min="1900-01-01"
                  max={todayIso}
                  value={pickerValue}
                  onChange={(e) => handleDatePickerChange(e.target.value)}
                  aria-label="Select birthday from calendar"
                  className="absolute inset-0 z-10 h-full w-full cursor-pointer opacity-0"
                />
                <button
                  type="button"
                  tabIndex={-1}
                  onClick={() => {
                    try {
                      datePickerRef.current?.showPicker?.();
                    } catch {
                      datePickerRef.current?.focus();
                    }
                  }}
                  title="Select birthday from calendar"
                  className="inline-flex h-8 items-center gap-1.5 rounded-xl border border-(--hairline) bg-(--surface) px-2.5 text-xs font-medium text-(--ink) hover:bg-(--base)"
                >
                  <Calendar className="h-3.5 w-3.5 text-(--accent)" />
                  <span>Select</span>
                </button>
              </div>
            </div>

            {parsedBirthday.valid && typeof parsedBirthday.age === "number" && (
              <div className="mt-1.5 flex items-center gap-1.5 px-1 text-[11px] font-medium text-emerald-600 dark:text-emerald-400">
                <CheckCircle2 className="h-3.5 w-3.5 shrink-0" />
                <span>Birthday recorded ({parsedBirthday.displayDate})</span>
              </div>
            )}
          </div>

          {displayError && (
            <div
              role="alert"
              className="rounded-2xl border border-red-500/30 bg-red-500/10 px-3.5 py-2.5 text-xs leading-relaxed text-red-600 dark:text-red-300"
            >
              <div>{displayError}</div>
            </div>
          )}

          <div className="space-y-2.5">
            <button
              type="submit"
              disabled={loading}
              className="flex w-full items-center justify-center gap-2 rounded-2xl bg-(--accent) text-white px-4 py-3 text-sm font-semibold transition hover:opacity-90 disabled:opacity-60 shadow-md"
            >
              {loading && loadingProvider === "name" ? (
                <Loader2 className="h-4 w-4 animate-spin" />
              ) : (
                <ArrowRight className="h-4 w-4" />
              )}
              <span>{`Continue as ${preferredName.trim() || "Guest"}`}</span>
            </button>

            <button
              type="button"
              disabled={loading}
              onClick={handleGoogleClick}
              className="flex w-full items-center justify-center gap-2.5 rounded-2xl border border-[#747775]/40 bg-white px-4 py-3 text-sm font-medium text-[#1f1f1f] shadow-sm transition hover:bg-[#f8fafd] disabled:opacity-60"
            >
              {loading && loadingProvider === "google" ? (
                <Loader2 className="h-4 w-4 animate-spin text-[#1f1f1f]" />
              ) : (
                <svg viewBox="0 0 24 24" className="h-[18px] w-[18px] shrink-0" aria-hidden="true">
                  <path
                    fill="#EA4335"
                    d="M12 5.04c1.64 0 3.12.56 4.28 1.66l3.2-3.2C17.54 1.69 15.01.6 12 .6 7.54.6 3.71 3.16 1.85 6.89l3.73 2.9C6.46 7.12 9 5.04 12 5.04Z"
                  />
                  <path
                    fill="#4285F4"
                    d="M23.49 12.27c0-.79-.07-1.54-.19-2.27H12v4.51h6.47c-.29 1.48-1.14 2.73-2.4 3.58l3.72 2.89c2.17-2 3.7-4.95 3.7-8.71Z"
                  />
                  <path
                    fill="#FBBC05"
                    d="M5.58 14.21a6.94 6.94 0 0 1 0-4.42L1.85 6.89a11.41 11.41 0 0 0 0 10.22l3.73-2.9Z"
                  />
                  <path
                    fill="#34A853"
                    d="M12 23.4c3.24 0 5.95-1.07 7.94-2.91l-3.72-2.89c-1.07.72-2.44 1.15-4.22 1.15-3.25 0-6-2.19-6.98-5.14l-3.73 2.9C3.71 20.84 7.54 23.4 12 23.4Z"
                  />
                </svg>
              )}
              <span>
                {loading && loadingProvider === "google"
                  ? "Signing in…"
                  : "Sign in with Google"}
              </span>
            </button>

            <button
              type="button"
              disabled={loading}
              onClick={handleAppleClick}
              className="flex w-full items-center justify-center gap-2.5 rounded-2xl border border-(--hairline) bg-(--ink) px-4 py-3 text-sm font-semibold text-(--base) transition hover:opacity-90 disabled:opacity-60"
            >
              {loading && loadingProvider === "apple" ? (
                <Loader2 className="h-4 w-4 animate-spin" />
              ) : (
                <svg viewBox="0 0 24 24" className="h-4 w-4 shrink-0" aria-hidden="true">
                  <path
                    fill="currentColor"
                    d="M16.365 1.43c0 1.14-.493 2.27-1.177 3.08-.744.9-1.99 1.57-2.987 1.57-.12 0-.23-.02-.3-.03-.01-.06-.04-.22-.04-.39 0-1.15.572-2.27 1.206-2.98.804-.94 2.142-1.64 3.248-1.68.03.13.05.28.05.43Zm4.565 15.71c-.03.07-.463 1.58-1.518 3.12-.945 1.34-1.94 2.71-3.43 2.71-1.517 0-1.9-.88-3.63-.88-1.698 0-2.302.91-3.67.91-1.377 0-2.332-1.26-3.428-2.8-1.287-1.82-2.323-4.63-2.323-7.28 0-4.28 2.797-6.55 5.552-6.55 1.448 0 2.675.95 3.6.95.865 0 2.222-1.01 3.902-1.01.613 0 2.886.06 4.374 2.19-.13.09-2.383 1.37-2.383 4.19 0 3.26 2.854 4.42 2.955 4.45Z"
                  />
                </svg>
              )}
              <span>
                {loading && loadingProvider === "apple"
                  ? "Signing in…"
                  : "Continue with Apple"}
              </span>
            </button>
          </div>
        </form>

        <div className="mt-5 flex items-center justify-center gap-2 text-[11px] text-(--muted)">
          <Sparkles className="h-3.5 w-3.5 text-(--accent)" />
          <span>opusAi · Cloud Memory, Mail, Apps &amp; Code Sync</span>
        </div>
      </div>
    </div>
  );
}

interface NameOnboardingScreenProps {
  email: string;
  initialFullName: string;
  initialBirthday?: string;
  onComplete: (data: {
    fullName: string;
    email: string;
    birthday: string;
    instructions: string;
  }) => Promise<void>;
  onSignOut: () => Promise<void>;
}

export function NameOnboardingScreen({
  email,
  initialFullName,
  initialBirthday = "",
  onComplete,
  onSignOut,
}: NameOnboardingScreenProps) {
  const [fullName, setFullName] = useState(initialFullName);
  const [birthdayText, setBirthdayText] = useState(() => {
    const p = parseBirthdayInput(initialBirthday);
    return p.valid && p.displayDate ? p.displayDate : "";
  });
  const [instructions, setInstructions] = useState("");
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const datePickerRef = useRef<HTMLInputElement | null>(null);

  const parsedBirthday = parseBirthdayInput(birthdayText);
  const pickerValue = parsedBirthday.valid && parsedBirthday.isoDate ? parsedBirthday.isoDate : "";
  const todayIso = getTodayIsoDate();

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    const cleanFull = fullName.trim() || "User";
    const validIso = parsedBirthday.valid && parsedBirthday.isoDate ? parsedBirthday.isoDate : "";
    setSaving(true);
    setError(null);
    try {
      await onComplete({
        fullName: cleanFull,
        email,
        birthday: validIso,
        instructions: instructions.trim(),
      });
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not save your profile.");
      setSaving(false);
    }
  };

  return (
    <div className="flex min-h-dvh flex-col items-center justify-center bg-(--base) px-4 py-8 text-(--ink)">
      <div className="opus-enter w-full max-w-[460px] rounded-[28px] border border-(--hairline) bg-(--surface) p-7 sm:p-8 shadow-2xl">
        <div className="flex items-center justify-between gap-2 mb-4">
          <span className="truncate text-xs text-(--muted)">
            {email || "Signed-in account"}
          </span>
          <button
            type="button"
            onClick={() => void onSignOut()}
            className="inline-flex items-center gap-1 rounded-full px-2.5 py-1 text-xs font-medium text-(--muted) hover:bg-(--field) hover:text-(--ink)"
          >
            <LogOut className="h-3 w-3" />
            <span>Sign out</span>
          </button>
        </div>

        <div className="flex flex-col items-center text-center">
          <OpusStarburst size={42} className="mb-3" />
          <h1 className="flame-prose text-[28px] font-semibold tracking-tight">
            Complete your setup
          </h1>
          <p className="mt-1.5 text-sm text-(--muted)">
            Confirm your name and optional birthday for your opusAi profile.
          </p>
        </div>

        <form onSubmit={(e) => void handleSubmit(e)} className="mt-6 space-y-4">
          <div className="rounded-2xl border border-(--hairline) bg-(--field) divide-y divide-(--hairline)">
            <label className="flex items-center gap-3 px-4 py-3">
              <span className="w-24 shrink-0 text-xs font-medium text-(--muted)">
                Full name
              </span>
              <input
                type="text"
                autoFocus
                value={fullName}
                onChange={(e) => setFullName(e.target.value)}
                placeholder="Your full name"
                maxLength={80}
                className="min-w-0 flex-1 bg-transparent text-sm text-(--ink) outline-none"
              />
            </label>
            <div className="flex items-center gap-3 px-4 py-2.5">
              <span className="w-24 shrink-0 text-xs font-medium text-(--muted)">
                Birthday
              </span>
              <input
                type="text"
                inputMode="numeric"
                value={birthdayText}
                onChange={(e) => setBirthdayText(formatBirthdayAutoSlash(e.target.value))}
                placeholder="MM/DD/YYYY"
                maxLength={10}
                aria-label="Birthday (MM/DD/YYYY)"
                className="min-w-0 flex-1 bg-transparent text-sm tabular-nums text-(--ink) outline-none"
              />
              <div className="relative flex items-center">
                <input
                  ref={datePickerRef}
                  type="date"
                  min="1900-01-01"
                  max={todayIso}
                  value={pickerValue}
                  onChange={(e) => {
                    const p = parseBirthdayInput(e.target.value);
                    if (p.valid && p.displayDate) setBirthdayText(p.displayDate);
                  }}
                  aria-label="Select birthday from calendar"
                  className="absolute inset-0 z-10 h-full w-full cursor-pointer opacity-0"
                />
                <button
                  type="button"
                  tabIndex={-1}
                  onClick={() => datePickerRef.current?.showPicker?.()}
                  className="inline-flex h-7 items-center gap-1 rounded-lg border border-(--hairline) bg-(--surface) px-2 text-[11px] font-medium text-(--ink)"
                >
                  <Calendar className="h-3 w-3 text-(--accent)" />
                  <span>Select</span>
                </button>
              </div>
            </div>
          </div>

          <div>
            <label
              htmlFor="opus-onboard-inst"
              className="mb-1.5 block text-xs font-medium text-(--muted)"
            >
              Instructions (optional)
            </label>
            <textarea
              id="opus-onboard-inst"
              rows={2}
              value={instructions}
              onChange={(e) => setInstructions(e.target.value)}
              placeholder="How you'd like opusAi to respond (e.g. concise TypeScript, direct feedback)"
              maxLength={2000}
              className="w-full resize-none rounded-2xl border border-(--hairline) bg-(--field) px-4 py-2.5 text-sm text-(--ink) outline-none focus:border-(--accent)"
            />
          </div>

          {error && (
            <div className="rounded-2xl border border-red-500/30 bg-red-500/10 px-3.5 py-2 text-xs text-red-600 dark:text-red-300">
              {error}
            </div>
          )}

          <button
            type="submit"
            disabled={saving}
            className="flame-send flex w-full items-center justify-center gap-2 rounded-2xl px-4 py-3 text-sm font-semibold disabled:opacity-60"
          >
            {saving ? (
              <Loader2 className="h-4 w-4 animate-spin" />
            ) : (
              <UserCheck className="h-4 w-4" />
            )}
            <span>{saving ? "Saving…" : "Continue to opusAi"}</span>
            {!saving && <ArrowRight className="h-4 w-4" />}
          </button>
        </form>
      </div>
    </div>
  );
}

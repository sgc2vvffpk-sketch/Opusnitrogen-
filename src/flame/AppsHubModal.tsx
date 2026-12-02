import { useEffect, useRef, useState } from "react";
import {
  CheckCircle2,
  FileUp,
  Grid2x2,
  Loader2,
  LogOut,
  Mail,
  MessageSquare,
  ShieldCheck,
  Sparkles,
  Upload,
  X,
} from "lucide-react";
import {
  addImportedAppleMessages,
  clearImportedAppleMessages,
  connectAppleMailAccount,
  connectMicrosoftAccount,
  disconnectAppleMailAccount,
  disconnectMicrosoftAccount,
  getExternalAppsStatus,
  refreshMicrosoftConfigStatus,
  subscribeExternalApps,
  type ExternalAppsStatus,
} from "./externalApps";

interface AppsHubModalProps {
  open: boolean;
  googleConnected: boolean;
  googleAppsAlwaysOn: boolean;
  onConnectGoogle: () => Promise<void>;
  onToggleGoogleAlwaysOn: (enabled: boolean) => void;
  onClose: () => void;
}

export function AppsHubModal({
  open,
  googleConnected,
  googleAppsAlwaysOn,
  onConnectGoogle,
  onToggleGoogleAlwaysOn,
  onClose,
}: AppsHubModalProps) {
  const [status, setStatus] = useState<ExternalAppsStatus>(() =>
    getExternalAppsStatus()
  );
  const [googleLoading, setGoogleLoading] = useState(false);
  const [msLoading, setMsLoading] = useState(false);
  const [appleLoading, setAppleLoading] = useState(false);
  const [appleEmail, setAppleEmail] = useState("");
  const [appleAppPw, setAppleAppPw] = useState("");
  const [pasteText, setPasteText] = useState("");
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [successMsg, setSuccessMsg] = useState<string | null>(null);
  const fileRef = useRef<HTMLInputElement | null>(null);

  useEffect(() => {
    const unsub = subscribeExternalApps(setStatus);
    if (open) {
      void refreshMicrosoftConfigStatus();
      setErrorMsg(null);
      setSuccessMsg(null);
    }
    return unsub;
  }, [open]);

  if (!open) return null;

  const handleGoogleConnect = async () => {
    setGoogleLoading(true);
    setErrorMsg(null);
    setSuccessMsg(null);
    try {
      await onConnectGoogle();
      setSuccessMsg(
        "Google Workspace connected (Gmail, Drive, Calendar, Docs, Sheets, Slides, Tasks, Contacts, Forms, Meet & Classroom)."
      );
    } catch (err) {
      setErrorMsg(
        err instanceof Error ? err.message : "Could not connect Google Workspace."
      );
    } finally {
      setGoogleLoading(false);
    }
  };

  const handleMicrosoftConnect = async () => {
    setMsLoading(true);
    setErrorMsg(null);
    setSuccessMsg(null);
    try {
      const account = await connectMicrosoftAccount();
      setSuccessMsg(`Connected Microsoft 365 (${account}).`);
    } catch (err) {
      setErrorMsg(
        err instanceof Error ? err.message : "Could not connect Microsoft 365."
      );
    } finally {
      setMsLoading(false);
    }
  };

  const handleAppleMailConnect = async (e: React.FormEvent) => {
    e.preventDefault();
    setAppleLoading(true);
    setErrorMsg(null);
    setSuccessMsg(null);
    try {
      const account = await connectAppleMailAccount(appleEmail, appleAppPw);
      setAppleAppPw("");
      setSuccessMsg(`Connected Apple / iCloud Mail (${account}).`);
    } catch (err) {
      setErrorMsg(
        err instanceof Error ? err.message : "Could not connect iCloud Mail."
      );
    } finally {
      setAppleLoading(false);
    }
  };

  const handleImportFiles = async (files: FileList | null) => {
    if (!files || files.length === 0) return;
    setErrorMsg(null);
    setSuccessMsg(null);
    const items = [];
    for (const file of Array.from(files).slice(0, 6)) {
      try {
        const text = (await file.text()).slice(0, 20000);
        if (!text.trim()) continue;
        const isEmailFile = /\.(eml|mbox)$/i.test(file.name);
        items.push({
          id: `${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
          source: (isEmailFile ? "Apple Mail Export" : "Apple Messages") as
            | "Apple Messages"
            | "Apple Mail Export",
          title: file.name,
          date: new Date(file.lastModified || Date.now()).toLocaleDateString(),
          content: text,
        });
      } catch {
        // Ignore unreadable binary
      }
    }
    if (items.length > 0) {
      addImportedAppleMessages(items);
      setSuccessMsg(
        `Loaded ${items.length} message/mail export file${
          items.length === 1 ? "" : "s"
        } into opusAi memory for this session.`
      );
    } else {
      setErrorMsg("Could not read text from the selected export file.");
    }
  };

  const handleAddPastedMessages = () => {
    const clean = pasteText.trim();
    if (!clean) return;
    addImportedAppleMessages([
      {
        id: `${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
        source: "Apple Messages",
        title: `Pasted Messages (${new Date().toLocaleTimeString()})`,
        date: new Date().toLocaleDateString(),
        content: clean.slice(0, 20000),
      },
    ]);
    setPasteText("");
    setSuccessMsg("Added pasted Apple Messages / Mail thread to opusAi context.");
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/55 p-3 sm:p-5 backdrop-blur-sm"
      role="dialog"
      aria-modal="true"
      aria-label="Connected Apps & Mail"
    >
      <div className="opus-enter flex max-h-[90dvh] w-full max-w-2xl flex-col overflow-hidden rounded-[26px] border border-(--hairline) bg-(--surface) text-(--ink) shadow-2xl">
        {/* Header */}
        <div className="flex items-center justify-between border-b border-(--hairline) px-5 py-4">
          <div className="flex items-center gap-2.5">
            <div className="grid h-9 w-9 place-items-center rounded-xl bg-(--accent)/15 text-(--accent)">
              <Grid2x2 className="h-4 w-4" />
            </div>
            <div>
              <h2 className="text-[15px] font-semibold">
                Connected Apps, Mail &amp; Messages
              </h2>
              <p className="text-xs text-(--muted)">
                Tokens stay in memory only and clear automatically when you sign out.
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close Connected Apps"
            className="grid h-8 w-8 place-items-center rounded-xl text-(--muted) hover:bg-(--field) hover:text-(--ink)"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        <div className="flex-1 space-y-4 overflow-y-auto p-5">
          {errorMsg && (
            <div className="rounded-2xl border border-red-500/30 bg-red-500/10 px-4 py-2.5 text-xs text-red-600 dark:text-red-300">
              {errorMsg}
            </div>
          )}
          {successMsg && (
            <div className="rounded-2xl border border-emerald-500/30 bg-emerald-500/10 px-4 py-2.5 text-xs text-emerald-700 dark:text-emerald-300">
              {successMsg}
            </div>
          )}

          {/* 1. Google Workspace */}
          <section className="rounded-2xl border border-(--hairline) bg-(--field) p-4 space-y-3">
            <div className="flex flex-wrap items-start justify-between gap-3">
              <div>
                <div className="flex items-center gap-2">
                  <h3 className="text-sm font-semibold">Google Workspace</h3>
                  {googleConnected && (
                    <span className="inline-flex items-center gap-1 rounded-full bg-emerald-500/15 px-2 py-0.5 text-[11px] font-medium text-emerald-600 dark:text-emerald-300">
                      <CheckCircle2 className="h-3 w-3" /> Connected
                    </span>
                  )}
                </div>
                <p className="mt-1 text-xs text-(--muted)">
                  Gmail, Google Drive, Calendar, Docs, Sheets, Slides, Tasks, Contacts, Forms, Meet &amp; Classroom.
                </p>
              </div>
              <button
                type="button"
                disabled={googleLoading}
                onClick={() => void handleGoogleConnect()}
                className="inline-flex items-center gap-2 rounded-xl border border-[#747775]/40 bg-white px-3.5 py-2 text-xs font-medium text-[#1f1f1f] shadow-sm transition hover:bg-[#f8fafd] disabled:opacity-60"
              >
                {googleLoading ? (
                  <Loader2 className="h-3.5 w-3.5 animate-spin text-[#1f1f1f]" />
                ) : (
                  <svg viewBox="0 0 24 24" className="h-3.5 w-3.5 shrink-0" aria-hidden="true">
                    <path fill="#EA4335" d="M12 5.04c1.64 0 3.12.56 4.28 1.66l3.2-3.2C17.54 1.69 15.01.6 12 .6 7.54.6 3.71 3.16 1.85 6.89l3.73 2.9C6.46 7.12 9 5.04 12 5.04Z" />
                    <path fill="#4285F4" d="M23.49 12.27c0-.79-.07-1.54-.19-2.27H12v4.51h6.47c-.29 1.48-1.14 2.73-2.4 3.58l3.72 2.89c2.17-2 3.7-4.95 3.7-8.71Z" />
                    <path fill="#FBBC05" d="M5.58 14.21a6.94 6.94 0 0 1 0-4.42L1.85 6.89a11.41 11.41 0 0 0 0 10.22l3.73-2.9Z" />
                    <path fill="#34A853" d="M12 23.4c3.24 0 5.95-1.07 7.94-2.91l-3.72-2.89c-1.07.72-2.44 1.15-4.22 1.15-3.25 0-6-2.19-6.98-5.14l-3.73 2.9C3.71 20.84 7.54 23.4 12 23.4Z" />
                  </svg>
                )}
                <span>
                  {googleLoading
                    ? "Connecting…"
                    : googleConnected
                    ? "Refresh Google Permissions"
                    : "Sign in with Google"}
                </span>
              </button>
            </div>

            {googleConnected && (
              <label className="flex items-center justify-between gap-3 rounded-xl border border-(--hairline) bg-(--surface) px-3 py-2 text-xs">
                <span className="text-(--muted)">
                  Always attach Google Workspace context even without keywords
                </span>
                <input
                  type="checkbox"
                  checked={googleAppsAlwaysOn}
                  onChange={(e) => onToggleGoogleAlwaysOn(e.target.checked)}
                  className="h-4 w-4 accent-(--accent)"
                />
              </label>
            )}
            <p className="text-[11px] text-(--muted)">
              Note: Google Keep and Google Chat APIs are restricted by Google to enterprise Workspace organization accounts.
            </p>
          </section>

          {/* 2. Microsoft 365 */}
          <section className="rounded-2xl border border-(--hairline) bg-(--field) p-4 space-y-3">
            <div className="flex flex-wrap items-start justify-between gap-3">
              <div>
                <div className="flex items-center gap-2">
                  <h3 className="text-sm font-semibold">Microsoft 365</h3>
                  {status.microsoftConnected && (
                    <span className="inline-flex items-center gap-1 rounded-full bg-emerald-500/15 px-2 py-0.5 text-[11px] font-medium text-emerald-600 dark:text-emerald-300">
                      <CheckCircle2 className="h-3 w-3" /> {status.microsoftAccount}
                    </span>
                  )}
                </div>
                <p className="mt-1 text-xs text-(--muted)">
                  Outlook Mail, Outlook Calendar, OneDrive files, and Microsoft Teams messages &amp; chats.
                </p>
              </div>
              <div className="flex items-center gap-2">
                {status.microsoftConnected ? (
                  <button
                    type="button"
                    onClick={() => disconnectMicrosoftAccount()}
                    className="inline-flex items-center gap-1.5 rounded-xl border border-(--hairline) bg-(--surface) px-3 py-2 text-xs font-medium text-(--ink) hover:bg-(--base)"
                  >
                    <LogOut className="h-3.5 w-3.5" />
                    <span>Disconnect</span>
                  </button>
                ) : (
                  <button
                    type="button"
                    disabled={msLoading}
                    onClick={() => void handleMicrosoftConnect()}
                    className="inline-flex items-center gap-2 rounded-xl border border-(--hairline) bg-(--surface) px-3.5 py-2 text-xs font-semibold text-(--ink) shadow-sm transition hover:border-(--accent)/50 disabled:opacity-60"
                  >
                    {msLoading ? (
                      <Loader2 className="h-3.5 w-3.5 animate-spin" />
                    ) : (
                      <svg viewBox="0 0 21 21" className="h-3.5 w-3.5 shrink-0" aria-hidden="true">
                        <rect x="1" y="1" width="9" height="9" fill="#f25022" />
                        <rect x="11" y="1" width="9" height="9" fill="#7fba00" />
                        <rect x="1" y="11" width="9" height="9" fill="#00a4ef" />
                        <rect x="11" y="11" width="9" height="9" fill="#ffb900" />
                      </svg>
                    )}
                    <span>{msLoading ? "Connecting…" : "Connect Microsoft"}</span>
                  </button>
                )}
              </div>
            </div>

            {!status.microsoftConfigured && (
              <div className="rounded-xl border border-amber-500/30 bg-amber-500/10 p-3 text-[11px] leading-relaxed text-(--ink)">
                <div className="font-semibold">Microsoft Entra ID Setup Needed</div>
                <p className="mt-1 text-(--muted)">
                  Add <code className="font-mono">MICROSOFT_CLIENT_ID</code> (and{" "}
                  <code className="font-mono">MICROSOFT_CLIENT_SECRET</code> if confidential) in AI Studio{" "}
                  <strong>Settings → Secrets</strong>, and register this Redirect URI in Azure Portal:
                </p>
                {status.microsoftRedirectUris[0] && (
                  <code className="mt-1.5 block select-all break-all rounded-lg bg-(--surface) px-2.5 py-1.5 font-mono text-[10px]">
                    {status.microsoftRedirectUris[0]}
                  </code>
                )}
              </div>
            )}
          </section>

          {/* 3. Apple Mail (iCloud) & Apple Messages */}
          <section className="rounded-2xl border border-(--hairline) bg-(--field) p-4 space-y-3">
            <div className="flex flex-wrap items-start justify-between gap-2">
              <div>
                <div className="flex items-center gap-2">
                  <h3 className="text-sm font-semibold">Apple Mail &amp; Apple Messages</h3>
                  {status.appleMailConnected && (
                    <span className="inline-flex items-center gap-1 rounded-full bg-emerald-500/15 px-2 py-0.5 text-[11px] font-medium text-emerald-600 dark:text-emerald-300">
                      <CheckCircle2 className="h-3 w-3" /> {status.appleMailAccount}
                    </span>
                  )}
                </div>
                <p className="mt-1 text-xs text-(--muted)">
                  Read live iCloud / Apple Mail via <code className="font-mono">imap.mail.me.com</code> using an Apple App-Specific Password, or import Apple Messages &amp; Mail exports.
                </p>
              </div>
              {status.appleMailConnected && (
                <button
                  type="button"
                  onClick={() => disconnectAppleMailAccount()}
                  className="inline-flex items-center gap-1.5 rounded-xl border border-(--hairline) bg-(--surface) px-3 py-1.5 text-xs font-medium hover:bg-(--base)"
                >
                  <LogOut className="h-3.5 w-3.5" />
                  <span>Disconnect Mail</span>
                </button>
              )}
            </div>

            {!status.appleMailConnected && (
              <form
                onSubmit={(e) => void handleAppleMailConnect(e)}
                className="grid gap-2 sm:grid-cols-[1fr_1fr_auto]"
              >
                <input
                  type="email"
                  required
                  value={appleEmail}
                  onChange={(e) => setAppleEmail(e.target.value)}
                  placeholder="name@icloud.com"
                  className="rounded-xl border border-(--hairline) bg-(--surface) px-3 py-2 text-xs outline-none focus:border-(--accent)"
                />
                <input
                  type="password"
                  required
                  value={appleAppPw}
                  onChange={(e) => setAppleAppPw(e.target.value)}
                  placeholder="Apple App-Specific Password"
                  className="rounded-xl border border-(--hairline) bg-(--surface) px-3 py-2 text-xs outline-none focus:border-(--accent)"
                />
                <button
                  type="submit"
                  disabled={appleLoading}
                  className="flame-send inline-flex items-center justify-center gap-1.5 rounded-xl px-3.5 py-2 text-xs font-semibold disabled:opacity-60"
                >
                  {appleLoading ? (
                    <Loader2 className="h-3.5 w-3.5 animate-spin" />
                  ) : (
                    <Mail className="h-3.5 w-3.5" />
                  )}
                  <span>Connect iCloud</span>
                </button>
              </form>
            )}

            <div className="rounded-xl border border-(--hairline) bg-(--surface) p-3 space-y-2.5">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="flex items-center gap-1.5 text-xs font-medium">
                  <MessageSquare className="h-3.5 w-3.5 text-(--accent)" />
                  <span>Apple Messages / Mail Exports</span>
                  {status.importedAppleNotesCount > 0 && (
                    <span className="rounded-full bg-(--accent)/15 px-2 py-0.5 text-[10px] font-semibold text-(--accent)">
                      {status.importedAppleNotesCount} loaded
                    </span>
                  )}
                </div>
                <div className="flex items-center gap-2">
                  <input
                    ref={fileRef}
                    type="file"
                    multiple
                    accept=".eml,.mbox,.txt,.csv,.json,.md"
                    className="hidden"
                    onChange={(e) => {
                      void handleImportFiles(e.target.files);
                      e.target.value = "";
                    }}
                  />
                  <button
                    type="button"
                    onClick={() => fileRef.current?.click()}
                    className="inline-flex items-center gap-1.5 rounded-lg border border-(--hairline) bg-(--field) px-2.5 py-1 text-[11px] font-medium hover:border-(--accent)/50"
                  >
                    <Upload className="h-3 w-3" />
                    <span>Upload .eml / .mbox / .txt</span>
                  </button>
                  {status.importedAppleNotesCount > 0 && (
                    <button
                      type="button"
                      onClick={() => clearImportedAppleMessages()}
                      className="text-[11px] text-(--muted) hover:text-red-500"
                    >
                      Clear
                    </button>
                  )}
                </div>
              </div>

              <div className="flex gap-2">
                <textarea
                  rows={2}
                  value={pasteText}
                  onChange={(e) => setPasteText(e.target.value)}
                  placeholder="Paste an Apple Messages / iMessage conversation or email snippet so opusAi can read and search it…"
                  className="min-w-0 flex-1 resize-none rounded-xl border border-(--hairline) bg-(--field) px-3 py-1.5 text-xs outline-none focus:border-(--accent)"
                />
                <button
                  type="button"
                  disabled={!pasteText.trim()}
                  onClick={handleAddPastedMessages}
                  className="inline-flex shrink-0 items-center gap-1 rounded-xl border border-(--hairline) bg-(--field) px-3 text-xs font-medium hover:border-(--accent)/50 disabled:opacity-50"
                >
                  <FileUp className="h-3.5 w-3.5" />
                  <span>Add</span>
                </button>
              </div>
              <p className="text-[11px] text-(--muted)">
                Apple does not offer a public web API for iMessage/SMS; importing or pasting conversations lets opusAi analyze them locally in session memory.
              </p>
            </div>
          </section>

          <div className="flex items-center justify-between gap-2 px-1 text-[11px] text-(--muted)">
            <span className="inline-flex items-center gap-1.5">
              <ShieldCheck className="h-3.5 w-3.5 text-(--accent)" />
              All app access is read-only and scoped to your active session.
            </span>
            <span className="inline-flex items-center gap-1">
              <Sparkles className="h-3 w-3 text-(--accent)" /> opusAi
            </span>
          </div>
        </div>
      </div>
    </div>
  );
}

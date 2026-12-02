// Strictly in-memory session storage for Microsoft 365 & Apple Mail/Messages connections.
// Never persisted to localStorage or sessionStorage.

export interface ExternalAppsStatus {
  microsoftConnected: boolean;
  microsoftAccount: string | null;
  microsoftConfigured: boolean;
  microsoftRedirectUris: string[];
  appleMailConnected: boolean;
  appleMailAccount: string | null;
  importedAppleNotesCount: number;
}

export interface ImportedAppleMessageItem {
  id: string;
  source: "Apple Messages" | "Apple Mail Export";
  title: string;
  sender?: string;
  date?: string;
  content: string;
}

let microsoftSessionToken: string | null = null;
let microsoftAccountLabel: string | null = null;
let microsoftConfiguredCache: boolean | null = null;
let microsoftRedirectUrisCache: string[] = [];

let appleMailSessionToken: string | null = null;
let appleMailAccountLabel: string | null = null;
let importedAppleMessages: ImportedAppleMessageItem[] = [];

const statusListeners = new Set<(status: ExternalAppsStatus) => void>();

export function getExternalAppsStatus(): ExternalAppsStatus {
  return {
    microsoftConnected: Boolean(microsoftSessionToken),
    microsoftAccount: microsoftAccountLabel,
    microsoftConfigured: microsoftConfiguredCache ?? true,
    microsoftRedirectUris: microsoftRedirectUrisCache,
    appleMailConnected: Boolean(appleMailSessionToken),
    appleMailAccount: appleMailAccountLabel,
    importedAppleNotesCount: importedAppleMessages.length,
  };
}

function notifyExternalApps(): void {
  const snap = getExternalAppsStatus();
  statusListeners.forEach((fn) => fn(snap));
}

export function subscribeExternalApps(
  listener: (status: ExternalAppsStatus) => void
): () => void {
  statusListeners.add(listener);
  listener(getExternalAppsStatus());
  return () => {
    statusListeners.delete(listener);
  };
}

export function clearExternalAppSessions(): void {
  if (microsoftSessionToken) {
    const tok = microsoftSessionToken;
    void fetch("/api/microsoft/disconnect", {
      method: "POST",
      headers: { Authorization: `Bearer ${tok}` },
    }).catch(() => {});
  }
  if (appleMailSessionToken) {
    const tok = appleMailSessionToken;
    void fetch("/api/apple-mail/disconnect", {
      method: "POST",
      headers: { Authorization: `Bearer ${tok}` },
    }).catch(() => {});
  }
  microsoftSessionToken = null;
  microsoftAccountLabel = null;
  appleMailSessionToken = null;
  appleMailAccountLabel = null;
  importedAppleMessages = [];
  notifyExternalApps();
}

export async function refreshMicrosoftConfigStatus(): Promise<{
  configured: boolean;
  redirectUris: string[];
}> {
  try {
    const res = await fetch("/api/auth/microsoft/config");
    if (res.ok) {
      const data = (await res.json()) as {
        configured?: boolean;
        redirectUris?: string[];
      };
      microsoftConfiguredCache = Boolean(data.configured);
      microsoftRedirectUrisCache = Array.isArray(data.redirectUris)
        ? data.redirectUris
        : [];
      notifyExternalApps();
      return {
        configured: microsoftConfiguredCache,
        redirectUris: microsoftRedirectUrisCache,
      };
    }
  } catch {
    // Ignore transient errors
  }
  return {
    configured: microsoftConfiguredCache ?? false,
    redirectUris: microsoftRedirectUrisCache,
  };
}

export async function connectMicrosoftAccount(): Promise<string> {
  const res = await fetch("/api/auth/microsoft/url");
  const data = (await res.json().catch(() => ({}))) as {
    url?: string;
    configured?: boolean;
    redirectUris?: string[];
    error?: string;
  };
  if (typeof data.configured === "boolean") {
    microsoftConfiguredCache = data.configured;
  }
  if (Array.isArray(data.redirectUris)) {
    microsoftRedirectUrisCache = data.redirectUris;
  }
  notifyExternalApps();

  if (!res.ok || !data.url) {
    throw new Error(
      data.error ||
        "Microsoft 365 OAuth requires MICROSOFT_CLIENT_ID in AI Studio Settings → Secrets."
    );
  }

  const popup = window.open(data.url, "microsoft_oauth_popup", "width=580,height=700");
  if (!popup) {
    throw new Error(
      "Popup was blocked. Please allow popups for this preview window to connect Microsoft 365."
    );
  }

  return new Promise<string>((resolve, reject) => {
    let settled = false;
    const timeout = window.setTimeout(() => {
      if (settled) return;
      settled = true;
      cleanup();
      reject(new Error("Microsoft sign-in timed out. Please try again."));
    }, 120000);

    const closedPoll = window.setInterval(() => {
      if (popup.closed && !settled) {
        settled = true;
        cleanup();
        reject(new Error("Microsoft sign-in popup was closed before completing."));
      }
    }, 500);

    const onMessage = async (event: MessageEvent) => {
      const origin = event.origin || "";
      if (
        !origin.endsWith(".run.app") &&
        !origin.includes("localhost") &&
        origin !== window.location.origin
      ) {
        return;
      }
      if (event.data?.type === "MICROSOFT_OAUTH_ERROR") {
        if (settled) return;
        settled = true;
        cleanup();
        reject(
          new Error(
            String(event.data?.error || "Microsoft authorization was denied.")
          )
        );
        return;
      }
      if (event.data?.type === "MICROSOFT_OAUTH_SUCCESS" && event.data?.exchangeCode) {
        if (settled) return;
        settled = true;
        cleanup();
        try {
          const exRes = await fetch("/api/auth/microsoft/exchange", {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({ exchangeCode: String(event.data.exchangeCode) }),
          });
          const exJson = (await exRes.json().catch(() => ({}))) as {
            sessionToken?: string;
            account?: string;
            error?: string;
          };
          if (!exRes.ok || !exJson.sessionToken) {
            throw new Error(
              exJson.error || "Could not finalize Microsoft session."
            );
          }
          microsoftSessionToken = exJson.sessionToken;
          microsoftAccountLabel = exJson.account || "Microsoft 365";
          notifyExternalApps();
          resolve(microsoftAccountLabel);
        } catch (err) {
          reject(err instanceof Error ? err : new Error("Microsoft connection failed."));
        }
      }
    };

    const cleanup = () => {
      window.clearTimeout(timeout);
      window.clearInterval(closedPoll);
      window.removeEventListener("message", onMessage);
    };

    window.addEventListener("message", onMessage);
  });
}

export function disconnectMicrosoftAccount(): void {
  if (microsoftSessionToken) {
    const tok = microsoftSessionToken;
    void fetch("/api/microsoft/disconnect", {
      method: "POST",
      headers: { Authorization: `Bearer ${tok}` },
    }).catch(() => {});
  }
  microsoftSessionToken = null;
  microsoftAccountLabel = null;
  notifyExternalApps();
}

export async function connectAppleMailAccount(
  email: string,
  appSpecificPassword: string
): Promise<string> {
  const res = await fetch("/api/apple-mail/connect", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({
      email: email.trim(),
      appPassword: appSpecificPassword.trim(),
    }),
  });
  const data = (await res.json().catch(() => ({}))) as {
    sessionToken?: string;
    account?: string;
    error?: string;
  };
  if (!res.ok || !data.sessionToken) {
    throw new Error(data.error || "Could not sign in to iCloud Mail (IMAP).");
  }
  appleMailSessionToken = data.sessionToken;
  appleMailAccountLabel = data.account || email.trim();
  notifyExternalApps();
  return appleMailAccountLabel;
}

export function disconnectAppleMailAccount(): void {
  if (appleMailSessionToken) {
    const tok = appleMailSessionToken;
    void fetch("/api/apple-mail/disconnect", {
      method: "POST",
      headers: { Authorization: `Bearer ${tok}` },
    }).catch(() => {});
  }
  appleMailSessionToken = null;
  appleMailAccountLabel = null;
  notifyExternalApps();
}

export function addImportedAppleMessages(items: ImportedAppleMessageItem[]): void {
  if (!items.length) return;
  importedAppleMessages = [...items, ...importedAppleMessages].slice(0, 40);
  notifyExternalApps();
}

export function getImportedAppleMessages(): ImportedAppleMessageItem[] {
  return importedAppleMessages;
}

export function clearImportedAppleMessages(): void {
  importedAppleMessages = [];
  notifyExternalApps();
}

export function detectMicrosoftIntent(prompt: string): boolean {
  return /\b(microsoft|outlook|hotmail|live\.com|office\s*365|m365|onedrive|teams\s+(?:messages?|chats?|channels?)|microsoft\s+teams|microsoft\s+mail|microsoft\s+calendar)\b/i.test(
    prompt
  );
}

export function detectAppleMailOrMessagesIntent(prompt: string): boolean {
  return /\b(apple\s+mail|icloud\s+mail|@icloud\.com|@me\.com|@mac\.com|imessage|apple\s+messages|text\s+messages|sms|my\s+messages)\b/i.test(
    prompt
  );
}

export async function fetchMicrosoftContextForPrompt(
  prompt: string
): Promise<string | null> {
  if (!microsoftSessionToken) return null;
  const res = await fetch("/api/microsoft/context", {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      Authorization: `Bearer ${microsoftSessionToken}`,
    },
    body: JSON.stringify({ prompt }),
  });
  if (res.status === 401) {
    microsoftSessionToken = null;
    microsoftAccountLabel = null;
    notifyExternalApps();
    throw new Error("Microsoft session expired. Please reconnect Microsoft 365.");
  }
  const data = (await res.json().catch(() => ({}))) as {
    formattedContext?: string;
    error?: string;
  };
  if (!res.ok) {
    throw new Error(data.error || "Could not read Microsoft 365 context.");
  }
  return data.formattedContext || null;
}

export async function fetchAppleContextForPrompt(
  prompt: string
): Promise<string | null> {
  const parts: string[] = [];

  if (appleMailSessionToken) {
    const res = await fetch("/api/apple-mail/context", {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        Authorization: `Bearer ${appleMailSessionToken}`,
      },
      body: JSON.stringify({ prompt }),
    });
    if (res.status === 401) {
      appleMailSessionToken = null;
      appleMailAccountLabel = null;
      notifyExternalApps();
      throw new Error("iCloud Mail session expired. Please reconnect Apple Mail.");
    }
    const data = (await res.json().catch(() => ({}))) as {
      formattedContext?: string;
      error?: string;
    };
    if (!res.ok) {
      throw new Error(data.error || "Could not read iCloud Mail.");
    }
    if (data.formattedContext) parts.push(data.formattedContext);
  }

  if (importedAppleMessages.length > 0) {
    const terms = prompt
      .toLowerCase()
      .split(/\s+/)
      .filter((w) => w.length >= 3);
    const scored = importedAppleMessages
      .map((item) => {
        const hay = `${item.title} ${item.sender || ""} ${item.content}`.toLowerCase();
        const hits = terms.filter((t) => hay.includes(t)).length;
        return { item, hits };
      })
      .sort((a, b) => b.hits - a.hits)
      .slice(0, 8)
      .map(
        ({ item }, i) =>
          `--- ${item.source} #${i + 1} ---\nTitle: ${item.title}${
            item.sender ? `\nFrom: ${item.sender}` : ""
          }${item.date ? `\nDate: ${item.date}` : ""}\nContent:\n${item.content.slice(
            0,
            1200
          )}`
      );
    parts.push(`IMPORTED APPLE MESSAGES / MAIL EXPORTS:\n${scored.join("\n\n")}`);
  }

  return parts.length > 0 ? parts.join("\n\n") : null;
}

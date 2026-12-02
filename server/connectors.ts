import crypto from "crypto";
import tls from "tls";
import type { Express, Request, Response } from "express";

const MS_SCOPES = [
  "offline_access",
  "openid",
  "profile",
  "email",
  "User.Read",
  "Mail.Read",
  "Calendars.Read",
  "Files.Read",
  "Chat.Read",
  "Contacts.Read",
].join(" ");

interface PendingMsAuth {
  codeVerifier: string;
  redirectUri: string;
  expiresAt: number;
}

interface PendingMsExchange {
  accessToken: string;
  refreshToken?: string;
  account: string;
  expiresAt: number;
  ttlAt: number;
}

interface MsSession {
  accessToken: string;
  refreshToken?: string;
  account: string;
  expiresAt: number;
}

interface AppleMailSession {
  email: string;
  appPassword: string;
  expiresAt: number;
}

const pendingMsOAuth = new Map<string, PendingMsAuth>();
const pendingMsExchange = new Map<string, PendingMsExchange>();
const msSessions = new Map<string, MsSession>();
const appleMailSessions = new Map<string, AppleMailSession>();

function pruneExpiredMaps(): void {
  const now = Date.now();
  for (const [k, v] of pendingMsOAuth) {
    if (now > v.expiresAt) pendingMsOAuth.delete(k);
  }
  for (const [k, v] of pendingMsExchange) {
    if (now > v.ttlAt) pendingMsExchange.delete(k);
  }
  for (const [k, v] of msSessions) {
    if (now > v.expiresAt) msSessions.delete(k);
  }
  for (const [k, v] of appleMailSessions) {
    if (now > v.expiresAt) appleMailSessions.delete(k);
  }
}

function getAppBaseUrl(): string {
  const raw = (process.env.APP_URL || "").trim().replace(/\/+$/, "");
  if (raw && /^https?:\/\//i.test(raw)) return raw;
  const port = Number(process.env.PORT) || 3000;
  return `http://localhost:${port}`;
}

function getMicrosoftRedirectUri(): string {
  return `${getAppBaseUrl()}/auth/microsoft/callback`;
}

function extractBearer(req: Request): string | null {
  const header = req.headers.authorization || "";
  const match = header.match(/^Bearer\s+(.+)$/i);
  return match?.[1]?.trim() || null;
}

function escapeImapQuoted(value: string): string {
  if (/[\r\n\0]/.test(value)) {
    throw new Error("Invalid characters in credentials.");
  }
  return `"${value.replace(/\\/g, "\\\\").replace(/"/g, '\\"')}"`;
}

class ImapTlsClient {
  private socket: tls.TLSSocket | null = null;
  private buffer = Buffer.alloc(0);
  private tagCounter = 0;

  async connect(): Promise<void> {
    await new Promise<void>((resolve, reject) => {
      const sock = tls.connect(
        {
          host: "imap.mail.me.com",
          port: 993,
          servername: "imap.mail.me.com",
          rejectUnauthorized: true,
        },
        () => resolve()
      );
      sock.setTimeout(15000);
      sock.on("timeout", () => {
        sock.destroy(new Error("iCloud Mail IMAP connection timed out."));
      });
      sock.on("error", (err) => reject(err));
      sock.on("data", (chunk: Buffer) => {
        this.buffer = Buffer.concat([this.buffer, chunk]);
      });
      this.socket = sock;
    });
    // Wait for initial * OK greeting line
    await this.waitForLine((line) => line.startsWith("* "));
  }

  private async waitForLine(
    predicate: (line: string) => boolean
  ): Promise<string> {
    const start = Date.now();
    while (Date.now() - start < 15000) {
      const idx = this.buffer.indexOf("\r\n");
      if (idx !== -1) {
        const line = this.buffer.subarray(0, idx).toString("utf8");
        this.buffer = this.buffer.subarray(idx + 2);
        if (predicate(line)) return line;
      } else {
        await new Promise((r) => setTimeout(r, 25));
      }
    }
    throw new Error("Timed out waiting for iCloud Mail IMAP server response.");
  }

  async command(cmd: string): Promise<string> {
    if (!this.socket || this.socket.destroyed) {
      throw new Error("IMAP socket is not connected.");
    }
    const tag = `A${++this.tagCounter}`;
    this.socket.write(`${tag} ${cmd}\r\n`);

    const chunks: string[] = [];
    const start = Date.now();
    while (Date.now() - start < 18000) {
      const str = this.buffer.toString("latin1");
      const tagRegex = new RegExp(`(?:^|\\r\\n)${tag} (OK|NO|BAD)[^\\r\\n]*\\r\\n`);
      const match = tagRegex.exec(str);
      if (match) {
        const endPos = match.index + match[0].length;
        const consumed = this.buffer.subarray(0, endPos).toString("utf8");
        this.buffer = this.buffer.subarray(endPos);
        chunks.push(consumed);
        if (match[1] !== "OK") {
          throw new Error(
            match[1] === "NO"
              ? "iCloud Mail rejected the email or App-Specific Password."
              : "iCloud Mail returned an invalid command error."
          );
        }
        return chunks.join("");
      }
      await new Promise((r) => setTimeout(r, 30));
    }
    throw new Error("Timed out reading response from iCloud Mail.");
  }

  close(): void {
    try {
      if (this.socket && !this.socket.destroyed) {
        this.socket.write(`A${++this.tagCounter} LOGOUT\r\n`);
        this.socket.end();
      }
    } catch {
      // Ignore close errors
    }
  }
}

function decodeMimeWords(input: string): string {
  return input.replace(/=\?([^?]+)\?([BQ])\?([^?]+)\?=/gi, (_, charset, enc, data) => {
    try {
      if (enc.toUpperCase() === "B") {
        return Buffer.from(data, "base64").toString("utf8");
      }
      const qp = data
        .replace(/_/g, " ")
        .replace(/=([0-9A-Fa-f]{2})/g, (_m: string, hex: string) =>
          String.fromCharCode(parseInt(hex, 16))
        );
      return Buffer.from(qp, "latin1").toString(
        /utf-?8/i.test(charset) ? "utf8" : "latin1"
      );
    } catch {
      return data;
    }
  });
}

function cleanEmailText(raw: string): string {
  return raw
    .replace(/=\r?\n/g, "")
    .replace(/=([0-9A-Fa-f]{2})/g, (_, hex) => {
      const code = parseInt(hex, 16);
      return Number.isFinite(code) ? String.fromCharCode(code) : "";
    })
    .replace(/<style[\s\S]*?<\/style>/gi, " ")
    .replace(/<script[\s\S]*?<\/script>/gi, " ")
    .replace(/<[^>]+>/g, " ")
    .replace(/\s+/g, " ")
    .trim()
    .slice(0, 700);
}

export function registerExternalAppRoutes(app: Express): void {
  // 1. Microsoft OAuth config check
  app.get("/api/auth/microsoft/config", (_req: Request, res: Response) => {
    const clientId = (process.env.MICROSOFT_CLIENT_ID || "").trim();
    res.json({
      configured: Boolean(clientId),
      redirectUris: [getMicrosoftRedirectUri()],
    });
  });

  // 2. Microsoft OAuth URL builder (PKCE + CSRF state)
  app.get("/api/auth/microsoft/url", (_req: Request, res: Response) => {
    pruneExpiredMaps();
    const clientId = (process.env.MICROSOFT_CLIENT_ID || "").trim();
    const redirectUri = getMicrosoftRedirectUri();

    if (!clientId) {
      res.status(400).json({
        configured: false,
        redirectUris: [redirectUri],
        error:
          "Microsoft 365 requires MICROSOFT_CLIENT_ID in AI Studio Settings → Secrets (Entra ID / Azure App Registration).",
      });
      return;
    }

    const state = crypto.randomBytes(24).toString("hex");
    const codeVerifier = crypto.randomBytes(32).toString("base64url");
    const codeChallenge = crypto
      .createHash("sha256")
      .update(codeVerifier)
      .digest("base64url");

    pendingMsOAuth.set(state, {
      codeVerifier,
      redirectUri,
      expiresAt: Date.now() + 5 * 60 * 1000,
    });

    const params = new URLSearchParams({
      client_id: clientId,
      response_type: "code",
      redirect_uri: redirectUri,
      response_mode: "query",
      scope: MS_SCOPES,
      state,
      code_challenge: codeChallenge,
      code_challenge_method: "S256",
      prompt: "select_account",
    });

    res.json({
      configured: true,
      redirectUris: [redirectUri],
      url: `https://login.microsoftonline.com/common/oauth2/v2.0/authorize?${params.toString()}`,
    });
  });

  // 3. Microsoft OAuth callback (supports with/without trailing slash)
  const handleMicrosoftCallback = async (req: Request, res: Response) => {
    pruneExpiredMaps();
    const code = typeof req.query.code === "string" ? req.query.code : "";
    const state = typeof req.query.state === "string" ? req.query.state : "";
    const errParam =
      typeof req.query.error_description === "string"
        ? req.query.error_description
        : typeof req.query.error === "string"
        ? req.query.error
        : "";

    const sendPopupResult = (payload: Record<string, unknown>, message: string) => {
      res.setHeader("Content-Type", "text/html; charset=utf-8");
      res.send(`<!doctype html><html><body style="font-family:system-ui;padding:24px;background:#0c101b;color:#f1f5f9">
        <script>
          (function() {
            var data = ${JSON.stringify(payload)};
            if (window.opener) {
              window.opener.postMessage(data, "*");
              window.close();
            }
          })();
        </script>
        <p>${message}</p>
      </body></html>`);
    };

    if (errParam) {
      sendPopupResult(
        { type: "MICROSOFT_OAUTH_ERROR", error: errParam.slice(0, 240) },
        "Microsoft sign-in did not complete. You may close this window."
      );
      return;
    }

    const pending = state ? pendingMsOAuth.get(state) : undefined;
    if (state) pendingMsOAuth.delete(state);

    if (!code || !pending || Date.now() > pending.expiresAt) {
      sendPopupResult(
        {
          type: "MICROSOFT_OAUTH_ERROR",
          error: "Invalid or expired Microsoft OAuth state. Please try again.",
        },
        "Authorization expired. Please close this window and retry."
      );
      return;
    }

    try {
      const clientId = (process.env.MICROSOFT_CLIENT_ID || "").trim();
      const clientSecret = (process.env.MICROSOFT_CLIENT_SECRET || "").trim();
      const form = new URLSearchParams({
        client_id: clientId,
        grant_type: "authorization_code",
        code,
        redirect_uri: pending.redirectUri,
        code_verifier: pending.codeVerifier,
        scope: MS_SCOPES,
      });
      if (clientSecret) {
        form.set("client_secret", clientSecret);
      }

      const tokenRes = await fetch(
        "https://login.microsoftonline.com/common/oauth2/v2.0/token",
        {
          method: "POST",
          headers: { "Content-Type": "application/x-www-form-urlencoded" },
          body: form.toString(),
        }
      );
      const tokenJson = (await tokenRes.json().catch(() => ({}))) as {
        access_token?: string;
        refresh_token?: string;
        expires_in?: number;
        error_description?: string;
      };
      if (!tokenRes.ok || !tokenJson.access_token) {
        throw new Error(
          tokenJson.error_description || "Token exchange failed with Microsoft."
        );
      }

      let account = "Microsoft 365";
      try {
        const meRes = await fetch(
          "https://graph.microsoft.com/v1.0/me?$select=displayName,mail,userPrincipalName",
          { headers: { Authorization: `Bearer ${tokenJson.access_token}` } }
        );
        if (meRes.ok) {
          const me = (await meRes.json()) as {
            displayName?: string;
            mail?: string;
            userPrincipalName?: string;
          };
          account = me.mail || me.userPrincipalName || me.displayName || account;
        }
      } catch {
        // Ignore profile lookup error
      }

      const exchangeCode = crypto.randomBytes(24).toString("hex");
      pendingMsExchange.set(exchangeCode, {
        accessToken: tokenJson.access_token,
        refreshToken: tokenJson.refresh_token,
        account,
        expiresAt:
          Date.now() + Math.max(300, (tokenJson.expires_in || 3600) - 60) * 1000,
        ttlAt: Date.now() + 60 * 1000,
      });

      sendPopupResult(
        { type: "MICROSOFT_OAUTH_SUCCESS", exchangeCode },
        "Microsoft 365 connected! Closing window…"
      );
    } catch (err) {
      const msg =
        err instanceof Error ? err.message : "Could not complete Microsoft sign-in.";
      sendPopupResult(
        { type: "MICROSOFT_OAUTH_ERROR", error: msg.slice(0, 240) },
        "Could not complete Microsoft sign-in. You may close this window."
      );
    }
  };

  app.get(
    ["/auth/microsoft/callback", "/auth/microsoft/callback/"],
    (req, res) => {
      void handleMicrosoftCallback(req, res);
    }
  );

  // 4. Exchange one-time code for opaque in-memory session token
  app.post("/api/auth/microsoft/exchange", (req: Request, res: Response) => {
    pruneExpiredMaps();
    const exchangeCode =
      typeof req.body?.exchangeCode === "string"
        ? req.body.exchangeCode.trim()
        : "";
    const entry = exchangeCode ? pendingMsExchange.get(exchangeCode) : undefined;
    if (exchangeCode) pendingMsExchange.delete(exchangeCode);

    if (!entry || Date.now() > entry.ttlAt) {
      res.status(400).json({ error: "Invalid or expired exchange code." });
      return;
    }

    const sessionToken = crypto.randomBytes(32).toString("hex");
    msSessions.set(sessionToken, {
      accessToken: entry.accessToken,
      refreshToken: entry.refreshToken,
      account: entry.account,
      expiresAt: entry.expiresAt,
    });
    res.json({ sessionToken, account: entry.account });
  });

  app.post("/api/microsoft/disconnect", (req: Request, res: Response) => {
    const token = extractBearer(req);
    if (token) msSessions.delete(token);
    res.json({ ok: true });
  });

  // 5. Microsoft Graph live context endpoint (Mail, Calendar, OneDrive, Teams)
  app.post("/api/microsoft/context", async (req: Request, res: Response) => {
    pruneExpiredMaps();
    const token = extractBearer(req);
    const session = token ? msSessions.get(token) : undefined;
    if (!session) {
      res.status(401).json({ error: "Microsoft session is missing or expired." });
      return;
    }

    const prompt = typeof req.body?.prompt === "string" ? req.body.prompt : "";
    const lower = prompt.toLowerCase();
    const blocks: string[] = [`LIVE MICROSOFT 365 CONTEXT (${session.account})`];

    const graphGet = async <T>(url: string): Promise<T | null> => {
      try {
        const gRes = await fetch(url, {
          headers: { Authorization: `Bearer ${session.accessToken}` },
        });
        if (gRes.status === 401) {
          msSessions.delete(token!);
          throw new Error("UNAUTHORIZED");
        }
        if (!gRes.ok) return null;
        return (await gRes.json()) as T;
      } catch (err) {
        if (err instanceof Error && err.message === "UNAUTHORIZED") throw err;
        return null;
      }
    };

    try {
      const wantMail =
        /\b(mail|outlook|email|inbox|messages?|unread|from)\b/i.test(lower) ||
        !/\b(onedrive|file|calendar|meeting|teams)\b/i.test(lower);
      const wantCal = /\b(calendar|meeting|schedule|event|agenda|today|tomorrow)\b/i.test(
        lower
      );
      const wantFiles = /\b(onedrive|file|doc|sheet|slide|powerpoint|word|excel)\b/i.test(
        lower
      );
      const wantTeams = /\b(teams|chat|messages?)\b/i.test(lower);

      if (wantMail) {
        const mail = await graphGet<{
          value?: Array<{
            subject?: string;
            receivedDateTime?: string;
            isRead?: boolean;
            bodyPreview?: string;
            from?: { emailAddress?: { name?: string; address?: string } };
          }>;
        }>(
          "https://graph.microsoft.com/v1.0/me/messages?$top=8&$orderby=receivedDateTime desc&$select=subject,from,receivedDateTime,isRead,bodyPreview"
        );
        if (mail?.value?.length) {
          const lines = mail.value.map(
            (m, i) =>
              `${i + 1}. [${m.isRead ? "READ" : "UNREAD"}] ${m.subject || "(No subject)"} — From: ${
                m.from?.emailAddress?.name || m.from?.emailAddress?.address || "Unknown"
              } (${m.receivedDateTime || ""})\n   ${(m.bodyPreview || "").slice(0, 260)}`
          );
          blocks.push(`OUTLOOK MAIL:\n${lines.join("\n")}`);
        }
      }

      if (wantCal) {
        const startIso = new Date().toISOString();
        const endIso = new Date(Date.now() + 14 * 24 * 60 * 60 * 1000).toISOString();
        const cal = await graphGet<{
          value?: Array<{
            subject?: string;
            start?: { dateTime?: string };
            end?: { dateTime?: string };
            location?: { displayName?: string };
          }>;
        }>(
          `https://graph.microsoft.com/v1.0/me/calendarview?startDateTime=${encodeURIComponent(
            startIso
          )}&endDateTime=${encodeURIComponent(
            endIso
          )}&$top=10&$select=subject,start,end,location`
        );
        if (cal?.value?.length) {
          const lines = cal.value.map(
            (ev, i) =>
              `${i + 1}. ${ev.subject || "(Untitled)"} — ${ev.start?.dateTime || ""} to ${
                ev.end?.dateTime || ""
              }${ev.location?.displayName ? ` @ ${ev.location.displayName}` : ""}`
          );
          blocks.push(`OUTLOOK CALENDAR:\n${lines.join("\n")}`);
        }
      }

      if (wantFiles) {
        const files = await graphGet<{
          value?: Array<{ name?: string; lastModifiedDateTime?: string; webUrl?: string }>;
        }>("https://graph.microsoft.com/v1.0/me/drive/recent?$top=8");
        if (files?.value?.length) {
          const lines = files.value.map(
            (f, i) => `${i + 1}. ${f.name || "Untitled"} (Modified: ${f.lastModifiedDateTime || ""})`
          );
          blocks.push(`ONEDRIVE FILES:\n${lines.join("\n")}`);
        }
      }

      if (wantTeams) {
        const chats = await graphGet<{
          value?: Array<{ id: string; topic?: string; chatType?: string }>;
        }>("https://graph.microsoft.com/v1.0/me/chats?$top=5");
        if (chats?.value?.length) {
          const chatLines: string[] = [];
          for (const chat of chats.value.slice(0, 3)) {
            const msgs = await graphGet<{
              value?: Array<{
                from?: { user?: { displayName?: string } };
                body?: { content?: string };
                createdDateTime?: string;
              }>;
            }>(
              `https://graph.microsoft.com/v1.0/me/chats/${encodeURIComponent(
                chat.id
              )}/messages?$top=3`
            );
            const snippets = (msgs?.value || []).map(
              (m) =>
                `  - ${m.from?.user?.displayName || "Member"}: ${cleanEmailText(
                  m.body?.content || ""
                ).slice(0, 180)}`
            );
            chatLines.push(
              `• Chat ${chat.topic || chat.chatType || chat.id}:\n${snippets.join("\n")}`
            );
          }
          blocks.push(`MICROSOFT TEAMS CHATS:\n${chatLines.join("\n")}`);
        }
      }

      res.json({ formattedContext: blocks.join("\n\n") });
    } catch (err) {
      if (err instanceof Error && err.message === "UNAUTHORIZED") {
        res.status(401).json({ error: "Microsoft session expired." });
        return;
      }
      res.status(502).json({
        error:
          err instanceof Error ? err.message : "Failed to query Microsoft Graph.",
      });
    }
  });

  // 6. Apple Mail (iCloud IMAP) live connector (strictly imap.mail.me.com:993)
  app.post("/api/apple-mail/connect", async (req: Request, res: Response) => {
    pruneExpiredMaps();
    const email =
      typeof req.body?.email === "string" ? req.body.email.trim() : "";
    const appPassword =
      typeof req.body?.appPassword === "string" ? req.body.appPassword.trim() : "";

    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email) || email.length > 160) {
      res.status(400).json({ error: "Please enter a valid iCloud / Apple Mail email address." });
      return;
    }
    if (!appPassword || appPassword.length < 4 || appPassword.length > 120) {
      res.status(400).json({
        error:
          "Please enter an Apple App-Specific Password from appleid.apple.com.",
      });
      return;
    }

    const client = new ImapTlsClient();
    try {
      await client.connect();
      await client.command(
        `LOGIN ${escapeImapQuoted(email)} ${escapeImapQuoted(appPassword)}`
      );
      await client.command("EXAMINE INBOX");
    } catch (err) {
      res.status(401).json({
        error:
          err instanceof Error
            ? err.message
            : "Could not verify iCloud Mail credentials.",
      });
      return;
    } finally {
      client.close();
    }

    const sessionToken = crypto.randomBytes(32).toString("hex");
    appleMailSessions.set(sessionToken, {
      email,
      appPassword,
      expiresAt: Date.now() + 60 * 60 * 1000,
    });
    res.json({ sessionToken, account: email });
  });

  app.post("/api/apple-mail/disconnect", (req: Request, res: Response) => {
    const token = extractBearer(req);
    if (token) appleMailSessions.delete(token);
    res.json({ ok: true });
  });

  app.post("/api/apple-mail/context", async (req: Request, res: Response) => {
    pruneExpiredMaps();
    const token = extractBearer(req);
    const session = token ? appleMailSessions.get(token) : undefined;
    if (!session) {
      res.status(401).json({ error: "Apple Mail session is missing or expired." });
      return;
    }

    const client = new ImapTlsClient();
    try {
      await client.connect();
      await client.command(
        `LOGIN ${escapeImapQuoted(session.email)} ${escapeImapQuoted(
          session.appPassword
        )}`
      );
      const examineOut = await client.command("EXAMINE INBOX");
      const existsMatch = examineOut.match(/\*\s+(\d+)\s+EXISTS/i);
      const total = existsMatch ? Number(existsMatch[1]) : 0;

      if (!total || total <= 0) {
        res.json({
          formattedContext: `LIVE APPLE / iCLOUD MAIL (${session.email}):\nInbox is empty.`,
        });
        return;
      }

      const startSeq = Math.max(1, total - 7);
      const fetchOut = await client.command(
        `FETCH ${startSeq}:${total} (FLAGS BODY.PEEK[HEADER.FIELDS (FROM SUBJECT DATE)] BODY.PEEK[1]<0.900>)`
      );

      const blocks = fetchOut.split(/\*\s+\d+\s+FETCH\s+/i).slice(1);
      const parsed = blocks.reverse().map((blk, i) => {
        const from = decodeMimeWords(
          (blk.match(/^From:\s*(.+)$/im)?.[1] || "Unknown sender").trim()
        );
        const subject = decodeMimeWords(
          (blk.match(/^Subject:\s*(.+)$/im)?.[1] || "(No subject)").trim()
        );
        const date = (blk.match(/^Date:\s*(.+)$/im)?.[1] || "").trim();
        const unread = !/\\Seen/i.test(blk);
        const bodyParts = blk.split(/\r?\n\r?\n/);
        const snippet = cleanEmailText(bodyParts.slice(1).join("\n"));
        return `--- iCloud Email ${i + 1} ---\nStatus: ${
          unread ? "UNREAD" : "READ"
        }\nFrom: ${from}\nSubject: ${subject}\nDate: ${date}\nPreview: ${snippet}`;
      });

      res.json({
        formattedContext: `LIVE APPLE / iCLOUD MAIL (${session.email}):\n${parsed.join(
          "\n\n"
        )}`,
      });
    } catch (err) {
      res.status(502).json({
        error: err instanceof Error ? err.message : "Failed to read iCloud Mail.",
      });
    } finally {
      client.close();
    }
  });
}

export class GmailAuthError extends Error {
  status: number;
  constructor(message: string, status = 401) {
    super(message);
    this.name = "GmailAuthError";
    this.status = status;
  }
}

export interface GmailEmailSummary {
  id: string;
  threadId: string;
  from: string;
  to: string;
  subject: string;
  date: string;
  unread: boolean;
  labels: string[];
  snippet: string;
  body: string;
}

export interface GmailContextResult {
  mailboxEmail: string;
  totalEstimated: number;
  queryUsed: string;
  emails: GmailEmailSummary[];
  formattedContext: string;
}

export function isMailIntent(text: string): boolean {
  const clean = text.trim();
  if (!clean) return false;

  const explicitReadOrSearch =
    /\b(gmail|inbox|unread|my\s+e-?mails?|my\s+mail|check\s+(?:my\s+)?(?:e-?mail|mail|gmail|inbox)|read\s+(?:my\s+)?(?:e-?mail|mail|gmail|inbox)|search\s+(?:my\s+)?(?:e-?mail|mail|gmail|inbox)|summarize\s+(?:my\s+)?(?:e-?mail|mail|gmail|inbox)|summary\s+of\s+(?:my\s+)?(?:e-?mail|mail|inbox)|recent\s+(?:e-?mails?|mail|messages)|latest\s+(?:e-?mails?|mail)|last\s+\d*\s*(?:e-?mails?|mail)|who\s+(?:e-?mailed|mailed)\s+me|did\s+[\w\s.'-]{1,40}\s+e-?mail\s+me|any\s+(?:new\s+)?(?:e-?mails?|mail)|(?:e-?mails?|mail)\s+from|from\s+my\s+(?:e-?mail|mail|inbox)|in\s+my\s+(?:e-?mail|mail|gmail|inbox)|access\s+(?:my\s+)?(?:e-?mail|mail|gmail))\b/i.test(
      clean
    );

  if (explicitReadOrSearch) return true;

  // Catch queries asking for personal info from mail ("check if I got a confirmation", "give me the info from mail")
  if (
    /\b(e-?mail|mail|gmail)\b/i.test(clean) &&
    /\b(info|information|details|find|look\s*up|get|show|tell|what|when|where|who|flight|booking|order|receipt|invoice|tracking|password|code|otp|verification)\b/i.test(
      clean
    ) &&
    !/^\s*(write|draft|compose|craft|rewrite|proofread|edit)\s+(?:a|an|the|this)?\s*(?:professional|cold|follow[- ]?up|thank[- ]?you|cover)?\s*e-?mail\b/i.test(
      clean
    )
  ) {
    return true;
  }

  return false;
}

export function buildGmailSearchQuery(userPrompt: string): string {
  const lower = userPrompt.toLowerCase();
  const clauses: string[] = [];

  if (/\bunread\b/.test(lower)) {
    clauses.push("is:unread");
  }
  if (/\bstarred|important\b/.test(lower)) {
    clauses.push("is:starred");
  }

  const fromMatch = userPrompt.match(
    /\bfrom\s+(?!my\s+(?:e-?mail|mail|inbox|gmail))([a-zA-Z0-9._@+-]+(?:\s+[a-zA-Z0-9._@+-]+)?)/i
  );
  if (fromMatch?.[1]) {
    const candidate = fromMatch[1]
      .replace(/\b(today|yesterday|this week|last week|about|in|on|regarding)\b[\s\S]*/i, "")
      .trim();
    if (candidate && candidate.length >= 2) {
      clauses.push(candidate.includes(" ") ? `from:("${candidate}")` : `from:${candidate}`);
    }
  }

  // Extract meaningful search terms if the user asks for something specific
  const stopWords = new Set([
    "a", "an", "the", "and", "or", "but", "in", "on", "at", "to", "for", "of", "with", "by",
    "from", "my", "me", "i", "you", "your", "he", "she", "it", "we", "they", "is", "are",
    "was", "were", "be", "been", "do", "did", "does", "have", "has", "had", "can", "could",
    "will", "would", "should", "check", "read", "show", "give", "tell", "find", "search",
    "look", "get", "see", "list", "summarize", "summary", "email", "emails", "e-mail",
    "e-mails", "mail", "gmail", "inbox", "message", "messages", "unread", "recent", "latest",
    "last", "new", "any", "all", "info", "information", "details", "about", "what", "who",
    "when", "where", "which", "please", "today", "yesterday", "week", "month", "sent",
    "received", "got", "there", "that", "this", "these", "those", "if", "into", "up",
  ]);

  const keywords = userPrompt
    .replace(/[^\w.@+-]+/g, " ")
    .split(/\s+/)
    .map((w) => w.trim())
    .filter((w) => w.length >= 3 && !stopWords.has(w.toLowerCase()) && !/^\d+$/.test(w));

  if (keywords.length > 0 && keywords.length <= 4 && !fromMatch) {
    clauses.push(...keywords.slice(0, 3));
  }

  return clauses.join(" ").trim();
}

function decodeBase64Url(encoded: string): string {
  try {
    const normalized = encoded.replace(/-/g, "+").replace(/_/g, "/");
    const pad = normalized.length % 4 ? "=".repeat(4 - (normalized.length % 4)) : "";
    const bin = atob(normalized + pad);
    const bytes = new Uint8Array(bin.length);
    for (let i = 0; i < bin.length; i++) {
      bytes[i] = bin.charCodeAt(i);
    }
    return new TextDecoder("utf-8", { fatal: false }).decode(bytes);
  } catch {
    return "";
  }
}

function stripHtmlTags(html: string): string {
  return html
    .replace(/<style[\s\S]*?<\/style>/gi, " ")
    .replace(/<script[\s\S]*?<\/script>/gi, " ")
    .replace(/<br\s*\/?>/gi, "\n")
    .replace(/<\/(?:p|div|li|tr|h[1-6])>/gi, "\n")
    .replace(/<[^>]+>/g, " ")
    .replace(/&nbsp;/gi, " ")
    .replace(/&amp;/gi, "&")
    .replace(/&lt;/gi, "<")
    .replace(/&gt;/gi, ">")
    .replace(/&quot;/gi, '"')
    .replace(/&#39;/gi, "'")
    .replace(/[ \t]+\n/g, "\n")
    .replace(/\n{3,}/g, "\n\n")
    .replace(/[ \t]{2,}/g, " ")
    .trim();
}

interface GmailPart {
  mimeType?: string;
  body?: { data?: string };
  parts?: GmailPart[];
}

function extractBodyText(payload?: GmailPart): string {
  if (!payload) return "";
  const plainChunks: string[] = [];
  const htmlChunks: string[] = [];

  const walk = (part: GmailPart) => {
    const mime = (part.mimeType || "").toLowerCase();
    if (part.body?.data) {
      const decoded = decodeBase64Url(part.body.data);
      if (decoded.trim()) {
        if (mime === "text/plain") {
          plainChunks.push(decoded.trim());
        } else if (mime === "text/html") {
          htmlChunks.push(stripHtmlTags(decoded));
        } else if (!mime || mime.startsWith("text/")) {
          plainChunks.push(decoded.trim());
        }
      }
    }
    if (Array.isArray(part.parts)) {
      for (const child of part.parts) {
        walk(child);
      }
    }
  };

  walk(payload);
  const raw = (plainChunks.join("\n\n") || htmlChunks.join("\n\n")).trim();
  return raw.replace(/\r\n/g, "\n").slice(0, 1400);
}

function getHeader(
  headers: Array<{ name?: string; value?: string }> | undefined,
  name: string
): string {
  if (!Array.isArray(headers)) return "";
  const target = name.toLowerCase();
  return headers.find((h) => (h.name || "").toLowerCase() === target)?.value || "";
}

async function gmailFetchJson<T>(url: string, accessToken: string): Promise<T> {
  const res = await fetch(url, {
    headers: {
      Authorization: `Bearer ${accessToken}`,
    },
  });
  if (res.status === 401 || res.status === 403) {
    throw new GmailAuthError(
      "Gmail access token is missing, expired, or lacks read permission.",
      res.status
    );
  }
  if (!res.ok) {
    const errText = await res.text().catch(() => "");
    throw new Error(`Gmail API error (${res.status}): ${errText.slice(0, 180)}`);
  }
  return (await res.json()) as T;
}

export async function fetchGmailContextForPrompt(
  accessToken: string,
  userPrompt: string
): Promise<GmailContextResult> {
  const profile = await gmailFetchJson<{
    emailAddress?: string;
    messagesTotal?: number;
  }>("https://gmail.googleapis.com/gmail/v1/users/me/profile", accessToken);

  const initialQuery = buildGmailSearchQuery(userPrompt);
  let activeQuery = initialQuery;

  const listMessages = (q: string) => {
    const params = new URLSearchParams({ maxResults: "10" });
    if (q) params.set("q", q);
    return gmailFetchJson<{
      messages?: Array<{ id: string; threadId: string }>;
      resultSizeEstimate?: number;
    }>(
      `https://gmail.googleapis.com/gmail/v1/users/me/messages?${params.toString()}`,
      accessToken
    );
  };

  let listRes = await listMessages(activeQuery);
  if ((!listRes.messages || listRes.messages.length === 0) && activeQuery) {
    activeQuery = "";
    listRes = await listMessages("");
  }

  const refs = (listRes.messages || []).slice(0, 8);
  const emails: GmailEmailSummary[] = await Promise.all(
    refs.map(async (ref) => {
      const msg = await gmailFetchJson<{
        id: string;
        threadId: string;
        labelIds?: string[];
        snippet?: string;
        payload?: GmailPart & {
          headers?: Array<{ name?: string; value?: string }>;
        };
      }>(
        `https://gmail.googleapis.com/gmail/v1/users/me/messages/${encodeURIComponent(
          ref.id
        )}?format=full`,
        accessToken
      );
      const headers = msg.payload?.headers;
      const labels = Array.isArray(msg.labelIds) ? msg.labelIds : [];
      const body = extractBodyText(msg.payload) || msg.snippet || "";
      return {
        id: msg.id,
        threadId: msg.threadId,
        from: getHeader(headers, "From") || "Unknown sender",
        to: getHeader(headers, "To"),
        subject: getHeader(headers, "Subject") || "(No subject)",
        date: getHeader(headers, "Date") || "",
        unread: labels.includes("UNREAD"),
        labels,
        snippet: msg.snippet || "",
        body,
      };
    })
  );

  const lines: string[] = [
    `LIVE GMAIL INBOX CONTEXT`,
    `Mailbox: ${profile.emailAddress || "Connected Gmail account"}`,
    `Search query used: ${activeQuery || "(most recent messages)"}`,
    `Matching emails returned: ${emails.length} (estimated total matches: ${listRes.resultSizeEstimate ?? emails.length})`,
  ];

  if (emails.length === 0) {
    lines.push("No emails matched in this mailbox.");
  } else {
    emails.forEach((em, idx) => {
      lines.push(
        `\n--- Email ${idx + 1} ---\nStatus: ${em.unread ? "UNREAD" : "READ"}\nFrom: ${em.from}\nSubject: ${em.subject}\nDate: ${em.date}\nContent:\n${em.body}`
      );
    });
  }

  return {
    mailboxEmail: profile.emailAddress || "",
    totalEstimated: listRes.resultSizeEstimate ?? emails.length,
    queryUsed: activeQuery,
    emails,
    formattedContext: lines.join("\n"),
  };
}

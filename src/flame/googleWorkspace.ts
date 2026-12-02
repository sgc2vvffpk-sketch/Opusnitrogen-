import { fetchGmailContextForPrompt, GmailAuthError, isMailIntent } from "./gmail";

export type GoogleAppKey =
  | "gmail"
  | "drive"
  | "calendar"
  | "docs"
  | "sheets"
  | "slides"
  | "tasks"
  | "contacts"
  | "forms"
  | "meet"
  | "classroom";

export interface GoogleWorkspaceContextResult {
  appsChecked: GoogleAppKey[];
  summaryLabel: string;
  formattedContext: string;
  anyAuthError: boolean;
}

const STOP_WORDS = new Set([
  "a", "an", "the", "and", "or", "but", "in", "on", "at", "to", "for", "of", "with", "by",
  "from", "my", "me", "i", "you", "your", "is", "are", "was", "were", "be", "been", "do",
  "did", "does", "have", "has", "had", "can", "could", "will", "would", "should", "check",
  "read", "show", "give", "tell", "find", "search", "look", "get", "see", "list",
  "summarize", "summary", "google", "drive", "docs", "doc", "sheets", "sheet", "slides",
  "slide", "calendar", "events", "event", "schedule", "tasks", "task", "todo", "contacts",
  "contact", "forms", "form", "meet", "classroom", "course", "courses", "file", "files",
  "document", "documents", "spreadsheet", "presentation", "please", "info", "details",
  "about", "what", "who", "when", "where", "which", "all", "recent", "latest", "today",
  "tomorrow", "yesterday", "week", "month", "apps", "app", "workspace",
]);

function extractSearchTerms(prompt: string): string[] {
  return prompt
    .replace(/[^\w.@+-]+/g, " ")
    .split(/\s+/)
    .map((w) => w.trim())
    .filter((w) => w.length >= 3 && !STOP_WORDS.has(w.toLowerCase()) && !/^\d+$/.test(w))
    .slice(0, 4);
}

async function googleApiJson<T>(url: string, accessToken: string): Promise<T> {
  const res = await fetch(url, {
    headers: { Authorization: `Bearer ${accessToken}` },
  });
  if (res.status === 401 || res.status === 403) {
    throw new GmailAuthError(
      `Google Workspace permission error (${res.status})`,
      res.status
    );
  }
  if (!res.ok) {
    const errText = await res.text().catch(() => "");
    throw new Error(`Google API error (${res.status}): ${errText.slice(0, 180)}`);
  }
  return (await res.json()) as T;
}

export function detectGoogleWorkspaceApps(
  prompt: string,
  alwaysIncludeAll = false
): GoogleAppKey[] {
  const lower = prompt.toLowerCase();
  const matched = new Set<GoogleAppKey>();

  if (alwaysIncludeAll) {
    matched.add("gmail");
    matched.add("drive");
    matched.add("calendar");
    matched.add("tasks");
    matched.add("contacts");
    return Array.from(matched);
  }

  const mentionsAllGoogle =
    /\b(all\s+(?:my\s+)?google|google\s+(?:apps|workspace)|check\s+my\s+google)\b/i.test(lower);

  if (
    mentionsAllGoogle ||
    isMailIntent(prompt) ||
    /\b(gmail|inbox|e-?mails?|messages?\s+in\s+gmail)\b/i.test(lower)
  ) {
    matched.add("gmail");
  }
  if (
    mentionsAllGoogle ||
    /\b(google\s*drive|my\s+drive|drive\s+files?|google\s+files?|shared\s+with\s+me|folders?|pdfs?\s+in\s+drive)\b/i.test(
      lower
    )
  ) {
    matched.add("drive");
  }
  if (
    mentionsAllGoogle ||
    /\b(google\s*docs?|my\s+docs?|document\s+in\s+drive)\b/i.test(lower)
  ) {
    matched.add("docs");
    matched.add("drive");
  }
  if (
    mentionsAllGoogle ||
    /\b(google\s*sheets?|spreadsheets?|excel\s+in\s+drive)\b/i.test(lower)
  ) {
    matched.add("sheets");
    matched.add("drive");
  }
  if (
    mentionsAllGoogle ||
    /\b(google\s*slides?|slide\s+deck|presentations?\s+in\s+drive)\b/i.test(lower)
  ) {
    matched.add("slides");
    matched.add("drive");
  }
  if (
    mentionsAllGoogle ||
    /\b(google\s*calendar|my\s+calendar|calendar|meetings?|schedule|appointments?|events?\s+(?:today|tomorrow|this\s+week|next\s+week)|what'?s\s+on\s+my\s+(?:calendar|schedule)|agenda|am\s+i\s+free|busy)\b/i.test(
      lower
    )
  ) {
    matched.add("calendar");
  }
  if (
    mentionsAllGoogle ||
    /\b(google\s*tasks?|my\s+tasks?|to-?do\s+list|reminders?\s+in\s+google)\b/i.test(lower)
  ) {
    matched.add("tasks");
  }
  if (
    mentionsAllGoogle ||
    /\b(google\s*contacts?|my\s+contacts?|phone\s+number\s+for|e-?mail\s+address\s+(?:for|of)|who\s+is\s+in\s+my\s+contacts)\b/i.test(
      lower
    )
  ) {
    matched.add("contacts");
  }
  if (/\b(google\s*forms?|form\s+responses?|my\s+forms?|survey\s+responses?)\b/i.test(lower)) {
    matched.add("forms");
    matched.add("drive");
  }
  if (/\b(google\s*meet|meet\.google\.com|meet\s+link|meet\s+space)\b/i.test(lower)) {
    matched.add("meet");
  }
  if (
    /\b(google\s*classroom|classroom|assignments?|homework|coursework|my\s+classes?)\b/i.test(
      lower
    )
  ) {
    matched.add("classroom");
  }

  return Array.from(matched);
}

function extractDocsText(docJson: {
  title?: string;
  body?: {
    content?: Array<{
      paragraph?: {
        elements?: Array<{ textRun?: { content?: string } }>;
      };
      table?: {
        tableRows?: Array<{
          tableCells?: Array<{
            content?: Array<{
              paragraph?: {
                elements?: Array<{ textRun?: { content?: string } }>;
              };
            }>;
          }>;
        }>;
      };
    }>;
  };
}): string {
  const parts: string[] = [];
  for (const el of docJson.body?.content || []) {
    if (el.paragraph?.elements) {
      const line = el.paragraph.elements
        .map((e) => e.textRun?.content || "")
        .join("")
        .trim();
      if (line) parts.push(line);
    }
    if (el.table?.tableRows) {
      for (const row of el.table.tableRows) {
        const rowCells = (row.tableCells || []).map((cell) =>
          (cell.content || [])
            .map((c) =>
              (c.paragraph?.elements || []).map((e) => e.textRun?.content || "").join("").trim()
            )
            .join(" ")
            .trim()
        );
        if (rowCells.some(Boolean)) parts.push(rowCells.join(" | "));
      }
    }
  }
  return parts.join("\n").slice(0, 1800);
}

function extractSlidesText(presJson: {
  title?: string;
  slides?: Array<{
    pageElements?: Array<{
      shape?: {
        text?: {
          textElements?: Array<{ textRun?: { content?: string } }>;
        };
      };
    }>;
  }>;
}): string {
  const lines: string[] = [];
  (presJson.slides || []).slice(0, 12).forEach((slide, idx) => {
    const texts: string[] = [];
    for (const pe of slide.pageElements || []) {
      const t = (pe.shape?.text?.textElements || [])
        .map((te) => te.textRun?.content || "")
        .join("")
        .trim();
      if (t) texts.push(t);
    }
    if (texts.length > 0) {
      lines.push(`Slide ${idx + 1}: ${texts.join(" / ").slice(0, 280)}`);
    }
  });
  return lines.join("\n").slice(0, 1800);
}

async function fetchDriveAndFilesContext(
  accessToken: string,
  prompt: string,
  apps: GoogleAppKey[]
): Promise<string> {
  const terms = extractSearchTerms(prompt);
  const mimeFilters: string[] = [];
  if (apps.includes("docs") && !apps.includes("sheets") && !apps.includes("slides")) {
    mimeFilters.push("mimeType='application/vnd.google-apps.document'");
  } else if (apps.includes("sheets") && !apps.includes("docs") && !apps.includes("slides")) {
    mimeFilters.push("mimeType='application/vnd.google-apps.spreadsheet'");
  } else if (apps.includes("slides") && !apps.includes("docs") && !apps.includes("sheets")) {
    mimeFilters.push("mimeType='application/vnd.google-apps.presentation'");
  } else if (apps.includes("forms") && !apps.includes("docs")) {
    mimeFilters.push("mimeType='application/vnd.google-apps.form'");
  }

  const queryParts = ["trashed = false"];
  if (mimeFilters.length > 0) {
    queryParts.push(`(${mimeFilters.join(" or ")})`);
  }
  if (terms.length > 0) {
    const safeTerms = terms
      .map((t) => t.replace(/['\\]/g, ""))
      .filter(Boolean)
      .slice(0, 2);
    if (safeTerms.length > 0) {
      queryParts.push(`name contains '${safeTerms[0]}'`);
    }
  }

  const runList = async (q: string) => {
    const params = new URLSearchParams({
      pageSize: "8",
      orderBy: "modifiedTime desc",
      q,
      fields: "files(id,name,mimeType,modifiedTime,webViewLink)",
    });
    return googleApiJson<{
      files?: Array<{
        id: string;
        name: string;
        mimeType: string;
        modifiedTime?: string;
        webViewLink?: string;
      }>;
    }>(`https://www.googleapis.com/drive/v3/files?${params.toString()}`, accessToken);
  };

  let res = await runList(queryParts.join(" and "));
  if ((!res.files || res.files.length === 0) && terms.length > 0) {
    res = await runList(mimeFilters.length ? `trashed = false and (${mimeFilters.join(" or ")})` : "trashed = false");
  }

  const files = res.files || [];
  if (files.length === 0) {
    return "GOOGLE DRIVE / DOCS / SHEETS / SLIDES:\nNo matching files found in Google Drive.";
  }

  const blocks: string[] = [`GOOGLE DRIVE FILES (${files.length} recent/matching):`];
  for (const f of files.slice(0, 6)) {
    blocks.push(`• ${f.name} [${f.mimeType}] (Modified: ${f.modifiedTime || "unknown"})`);
  }

  // Enrich top matching Docs / Sheets / Slides / Forms with live content
  const enriched = await Promise.all(
    files.slice(0, 3).map(async (f) => {
      try {
        if (f.mimeType === "application/vnd.google-apps.document") {
          const docData = await googleApiJson<{
            title?: string;
            body?: Parameters<typeof extractDocsText>[0]["body"];
          }>(
            `https://docs.googleapis.com/v1/documents/${encodeURIComponent(f.id)}`,
            accessToken
          );
          const content = extractDocsText(docData);
          if (content) return `Google Doc "${f.name}":\n${content}`;
        } else if (f.mimeType === "application/vnd.google-apps.spreadsheet") {
          const meta = await googleApiJson<{
            properties?: { title?: string };
            sheets?: Array<{ properties?: { title?: string } }>;
          }>(
            `https://sheets.googleapis.com/v4/spreadsheets/${encodeURIComponent(
              f.id
            )}?fields=properties.title,sheets.properties.title`,
            accessToken
          );
          const firstTab = meta.sheets?.[0]?.properties?.title;
          if (firstTab) {
            const range = `${firstTab}!A1:M25`;
            const vals = await googleApiJson<{ values?: string[][] }>(
              `https://sheets.googleapis.com/v4/spreadsheets/${encodeURIComponent(
                f.id
              )}/values/${encodeURIComponent(range)}`,
              accessToken
            );
            const rows = (vals.values || [])
              .slice(0, 20)
              .map((r) => r.join(" | "))
              .join("\n");
            if (rows) return `Google Sheet "${f.name}" (${firstTab}):\n${rows.slice(0, 1600)}`;
          }
        } else if (f.mimeType === "application/vnd.google-apps.presentation") {
          const pres = await googleApiJson<Parameters<typeof extractSlidesText>[0]>(
            `https://slides.googleapis.com/v1/presentations/${encodeURIComponent(f.id)}`,
            accessToken
          );
          const text = extractSlidesText(pres);
          if (text) return `Google Slides "${f.name}":\n${text}`;
        } else if (f.mimeType === "application/vnd.google-apps.form") {
          const form = await googleApiJson<{
            info?: { title?: string; description?: string };
            items?: Array<{ title?: string }>;
          }>(
            `https://forms.googleapis.com/v1/forms/${encodeURIComponent(f.id)}`,
            accessToken
          );
          const qs = (form.items || [])
            .map((it, idx) => `${idx + 1}. ${it.title || "(Item)"}`)
            .slice(0, 12)
            .join("\n");
          return `Google Form "${form.info?.title || f.name}":\n${qs || "(No questions)"}`;
        }
      } catch {
        return "";
      }
      return "";
    })
  );

  enriched.filter(Boolean).forEach((b) => blocks.push(`\n${b}`));
  return blocks.join("\n");
}

async function fetchCalendarContext(accessToken: string): Promise<string> {
  const now = new Date();
  const timeMin = new Date(now.getTime() - 24 * 60 * 60 * 1000).toISOString();
  const timeMax = new Date(now.getTime() + 14 * 24 * 60 * 60 * 1000).toISOString();
  const params = new URLSearchParams({
    singleEvents: "true",
    orderBy: "startTime",
    maxResults: "15",
    timeMin,
    timeMax,
  });
  const data = await googleApiJson<{
    items?: Array<{
      summary?: string;
      location?: string;
      hangoutLink?: string;
      start?: { dateTime?: string; date?: string };
      end?: { dateTime?: string; date?: string };
      attendees?: Array<{ email?: string; displayName?: string }>;
    }>;
  }>(
    `https://www.googleapis.com/calendar/v3/calendars/primary/events?${params.toString()}`,
    accessToken
  );

  const items = data.items || [];
  if (items.length === 0) {
    return "GOOGLE CALENDAR:\nNo upcoming events found over the next 14 days.";
  }

  const lines = items.map((ev, idx) => {
    const start = ev.start?.dateTime || ev.start?.date || "TBD";
    const end = ev.end?.dateTime || ev.end?.date || "";
    const where = ev.location ? ` @ ${ev.location}` : "";
    const meet = ev.hangoutLink ? ` (Meet: ${ev.hangoutLink})` : "";
    const people = ev.attendees?.length
      ? ` · Attendees: ${ev.attendees
          .slice(0, 4)
          .map((a) => a.displayName || a.email)
          .join(", ")}`
      : "";
    return `${idx + 1}. ${ev.summary || "(Untitled event)"} — ${start}${end ? ` to ${end}` : ""}${where}${meet}${people}`;
  });
  return `GOOGLE CALENDAR (Next 14 days):\n${lines.join("\n")}`;
}

async function fetchTasksContext(accessToken: string): Promise<string> {
  const listsRes = await googleApiJson<{
    items?: Array<{ id: string; title?: string }>;
  }>("https://tasks.googleapis.com/tasks/v1/users/@me/lists?maxResults=5", accessToken);
  const lists = listsRes.items || [];
  if (lists.length === 0) {
    return "GOOGLE TASKS:\nNo Google Task lists found.";
  }
  const sections = await Promise.all(
    lists.slice(0, 3).map(async (list) => {
      const tasksRes = await googleApiJson<{
        items?: Array<{
          title?: string;
          status?: string;
          due?: string;
          notes?: string;
        }>;
      }>(
        `https://tasks.googleapis.com/tasks/v1/lists/${encodeURIComponent(
          list.id
        )}/tasks?maxResults=15&showCompleted=true`,
        accessToken
      );
      const items = tasksRes.items || [];
      if (items.length === 0) return `List "${list.title || "Tasks"}": (empty)`;
      const lines = items.map(
        (t) =>
          `- [${t.status === "completed" ? "x" : " "}] ${t.title || "(Untitled)"}${
            t.due ? ` (Due: ${t.due.slice(0, 10)})` : ""
          }`
      );
      return `List "${list.title || "Tasks"}":\n${lines.join("\n")}`;
    })
  );
  return `GOOGLE TASKS:\n${sections.join("\n\n")}`;
}

async function fetchContactsContext(
  accessToken: string,
  prompt: string
): Promise<string> {
  const terms = extractSearchTerms(prompt);
  if (terms.length > 0) {
    const res = await googleApiJson<{
      results?: Array<{
        person?: {
          names?: Array<{ displayName?: string }>;
          emailAddresses?: Array<{ value?: string }>;
          phoneNumbers?: Array<{ value?: string }>;
        };
      }>;
    }>(
      `https://people.googleapis.com/v1/people:searchContacts?query=${encodeURIComponent(
        terms[0]
      )}&readMask=names,emailAddresses,phoneNumbers&pageSize=10`,
      accessToken
    );
    const people = (res.results || []).map((r) => r.person).filter(Boolean);
    if (people.length > 0) {
      const lines = people.map((p) => {
        const name = p?.names?.[0]?.displayName || "Unnamed";
        const email = p?.emailAddresses?.[0]?.value || "";
        const phone = p?.phoneNumbers?.[0]?.value || "";
        return `• ${name}${email ? ` · ${email}` : ""}${phone ? ` · ${phone}` : ""}`;
      });
      return `GOOGLE CONTACTS (Matches):\n${lines.join("\n")}`;
    }
  }

  const listRes = await googleApiJson<{
    connections?: Array<{
      names?: Array<{ displayName?: string }>;
      emailAddresses?: Array<{ value?: string }>;
      phoneNumbers?: Array<{ value?: string }>;
    }>;
  }>(
    "https://people.googleapis.com/v1/people/me/connections?personFields=names,emailAddresses,phoneNumbers&pageSize=12",
    accessToken
  );
  const connections = listRes.connections || [];
  if (connections.length === 0) {
    return "GOOGLE CONTACTS:\nNo contacts found.";
  }
  const lines = connections.map((p) => {
    const name = p.names?.[0]?.displayName || "Unnamed";
    const email = p.emailAddresses?.[0]?.value || "";
    const phone = p.phoneNumbers?.[0]?.value || "";
    return `• ${name}${email ? ` · ${email}` : ""}${phone ? ` · ${phone}` : ""}`;
  });
  return `GOOGLE CONTACTS:\n${lines.join("\n")}`;
}

async function fetchClassroomContext(accessToken: string): Promise<string> {
  const coursesRes = await googleApiJson<{
    courses?: Array<{ id: string; name?: string; section?: string; courseState?: string }>;
  }>("https://classroom.googleapis.com/v1/courses?pageSize=8&courseStates=ACTIVE", accessToken);
  const courses = coursesRes.courses || [];
  if (courses.length === 0) {
    return "GOOGLE CLASSROOM:\nNo active Classroom courses found.";
  }
  const lines = await Promise.all(
    courses.slice(0, 4).map(async (c) => {
      try {
        const cw = await googleApiJson<{
          courseWork?: Array<{ title?: string; state?: string }>;
        }>(
          `https://classroom.googleapis.com/v1/courses/${encodeURIComponent(
            c.id
          )}/courseWork?pageSize=5`,
          accessToken
        );
        const items = (cw.courseWork || []).map((w) => w.title).filter(Boolean);
        return `• ${c.name || c.id}${c.section ? ` (${c.section})` : ""}${
          items.length ? ` — Recent work: ${items.join(", ")}` : ""
        }`;
      } catch {
        return `• ${c.name || c.id}`;
      }
    })
  );
  return `GOOGLE CLASSROOM:\n${lines.join("\n")}`;
}

async function fetchMeetContext(
  accessToken: string,
  prompt: string
): Promise<string> {
  const codeMatch = prompt.match(/meet\.google\.com\/([a-z]{3}-[a-z]{4}-[a-z]{3})/i);
  if (!codeMatch?.[1]) {
    return "GOOGLE MEET:\nShare a Google Meet code (e.g. abc-defg-hij) to look up its live space details, or check Google Calendar for upcoming Meet links.";
  }
  const code = codeMatch[1].toLowerCase();
  const space = await googleApiJson<{
    name?: string;
    meetingUri?: string;
    meetingCode?: string;
  }>(`https://meet.googleapis.com/v2/spaces/${encodeURIComponent(code)}`, accessToken);
  return `GOOGLE MEET SPACE:\nCode: ${space.meetingCode || code}\nURI: ${
    space.meetingUri || `https://meet.google.com/${code}`
  }\nResource: ${space.name || "active"}`;
}

export async function fetchGoogleWorkspaceContextForPrompt(
  accessToken: string,
  prompt: string,
  alwaysIncludeAll = false
): Promise<GoogleWorkspaceContextResult> {
  const apps = detectGoogleWorkspaceApps(prompt, alwaysIncludeAll);
  if (apps.length === 0) {
    return {
      appsChecked: [],
      summaryLabel: "",
      formattedContext: "",
      anyAuthError: false,
    };
  }

  let anyAuthError = false;
  const blocks: string[] = [];
  const tasks: Array<Promise<void>> = [];

  if (apps.includes("gmail")) {
    tasks.push(
      fetchGmailContextForPrompt(accessToken, prompt)
        .then((res) => {
          blocks.push(res.formattedContext);
        })
        .catch((err) => {
          if (err instanceof GmailAuthError) anyAuthError = true;
          else blocks.push(`GMAIL ERROR: ${err instanceof Error ? err.message : "Failed"}`);
        })
    );
  }

  if (
    apps.includes("drive") ||
    apps.includes("docs") ||
    apps.includes("sheets") ||
    apps.includes("slides") ||
    apps.includes("forms")
  ) {
    tasks.push(
      fetchDriveAndFilesContext(accessToken, prompt, apps)
        .then((txt) => {
          blocks.push(txt);
        })
        .catch((err) => {
          if (err instanceof GmailAuthError) anyAuthError = true;
          else blocks.push(`GOOGLE DRIVE ERROR: ${err instanceof Error ? err.message : "Failed"}`);
        })
    );
  }

  if (apps.includes("calendar")) {
    tasks.push(
      fetchCalendarContext(accessToken)
        .then((txt) => {
          blocks.push(txt);
        })
        .catch((err) => {
          if (err instanceof GmailAuthError) anyAuthError = true;
          else blocks.push(`GOOGLE CALENDAR ERROR: ${err instanceof Error ? err.message : "Failed"}`);
        })
    );
  }

  if (apps.includes("tasks")) {
    tasks.push(
      fetchTasksContext(accessToken)
        .then((txt) => {
          blocks.push(txt);
        })
        .catch((err) => {
          if (err instanceof GmailAuthError) anyAuthError = true;
          else blocks.push(`GOOGLE TASKS ERROR: ${err instanceof Error ? err.message : "Failed"}`);
        })
    );
  }

  if (apps.includes("contacts")) {
    tasks.push(
      fetchContactsContext(accessToken, prompt)
        .then((txt) => {
          blocks.push(txt);
        })
        .catch((err) => {
          if (err instanceof GmailAuthError) anyAuthError = true;
          else blocks.push(`GOOGLE CONTACTS ERROR: ${err instanceof Error ? err.message : "Failed"}`);
        })
    );
  }

  if (apps.includes("classroom")) {
    tasks.push(
      fetchClassroomContext(accessToken)
        .then((txt) => {
          blocks.push(txt);
        })
        .catch((err) => {
          if (err instanceof GmailAuthError) anyAuthError = true;
          else blocks.push(`GOOGLE CLASSROOM ERROR: ${err instanceof Error ? err.message : "Failed"}`);
        })
    );
  }

  if (apps.includes("meet")) {
    tasks.push(
      fetchMeetContext(accessToken, prompt)
        .then((txt) => {
          blocks.push(txt);
        })
        .catch((err) => {
          if (err instanceof GmailAuthError) anyAuthError = true;
          else blocks.push(`GOOGLE MEET ERROR: ${err instanceof Error ? err.message : "Failed"}`);
        })
    );
  }

  await Promise.all(tasks);

  if (anyAuthError && blocks.length === 0) {
    throw new GmailAuthError(
      "Google Workspace permission is missing or expired for these Google apps.",
      403
    );
  }

  const labelNames: Record<GoogleAppKey, string> = {
    gmail: "Gmail",
    drive: "Drive",
    calendar: "Calendar",
    docs: "Docs",
    sheets: "Sheets",
    slides: "Slides",
    tasks: "Tasks",
    contacts: "Contacts",
    forms: "Forms",
    meet: "Meet",
    classroom: "Classroom",
  };
  const summaryLabel = apps.map((a) => labelNames[a]).join(", ");

  return {
    appsChecked: apps,
    summaryLabel,
    formattedContext: blocks.join("\n\n====================================\n\n"),
    anyAuthError,
  };
}

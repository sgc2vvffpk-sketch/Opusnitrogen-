import { fixSvg } from "./utils";

export type ArtifactKind = "html" | "svg" | "markdown" | "code";

export interface ArtifactItem {
  id: string;
  title: string;
  kind: ArtifactKind;
  language: string;
  content: string;
  closed: boolean;
}

export type MessageSegment =
  | { type: "prose"; content: string }
  | { type: "artifact"; artifact: ArtifactItem }
  | { type: "svg"; content: string; title: string; artifact: ArtifactItem }
  | { type: "image-edit"; patch: Record<string, unknown>; closed: boolean }
  | { type: "code"; lang: string; content: string; closed: boolean };

function parseAttr(attrString: string, name: string): string {
  const match = attrString.match(
    new RegExp(`${name}\\s*=\\s*(?:"([^"]*)"|'([^']*)'|([^\\s>]+))`, "i")
  );
  return (match?.[1] ?? match?.[2] ?? match?.[3] ?? "").trim();
}

export function extractHtmlTitle(html: string): string {
  const titleMatch = html.match(/<title[^>]*>([^<]+)<\/title>/i);
  if (titleMatch?.[1]?.trim()) {
    return titleMatch[1].trim().slice(0, 64);
  }
  const h1Match = html.match(/<h1[^>]*>([^<]+)<\/h1>/i);
  if (h1Match?.[1]?.trim()) {
    return h1Match[1].trim().slice(0, 64);
  }
  return "Interactive App";
}

function extractMarkdownTitle(md: string): string {
  const h1 = md.match(/^#\s+(.+)$/m);
  if (h1?.[1]?.trim()) {
    return h1[1].trim().slice(0, 64);
  }
  return "Document";
}

function normalizeArtifactKind(rawType: string, content: string): ArtifactKind {
  const t = rawType.toLowerCase();
  if (t.includes("svg") || /^\s*<svg[\s>]/i.test(content)) return "svg";
  if (
    t.includes("html") ||
    t.includes("app") ||
    t.includes("web") ||
    /<!doctype html|<html[\s>]/i.test(content)
  ) {
    return "html";
  }
  if (t.includes("md") || t.includes("markdown") || t.includes("doc")) {
    return "markdown";
  }
  return "code";
}

function parseCodeAndProse(
  chunk: string,
  keyPrefix: string,
  segments: MessageSegment[],
  startIdx: { n: number }
): void {
  const re = /```([\w+#.-]*)\n?([\s\S]*?)(```|$)/g;
  let last = 0;
  let match: RegExpExecArray | null = null;

  while ((match = re.exec(chunk)) !== null) {
    if (match.index > last) {
      const prose = chunk.slice(last, match.index).trim();
      if (prose) {
        segments.push({ type: "prose", content: prose });
      }
    }

    const lang = (match[1] || "").toLowerCase();
    const rawCode = match[2].replace(/\n$/, "");
    const closed = match[3] === "```";
    const looksLikeHtmlApp =
      /^(html?|)$/.test(lang) && /<!doctype html|<html[\s>]/i.test(rawCode);

    if (closed && lang === "svg") {
      const fixed = fixSvg(rawCode);
      const id = `${keyPrefix}-svg-${startIdx.n++}`;
      const title = "Vector Illustration";
      segments.push({
        type: "svg",
        content: fixed,
        title,
        artifact: {
          id,
          title,
          kind: "svg",
          language: "svg",
          content: fixed,
          closed: true,
        },
      });
    } else if (looksLikeHtmlApp) {
      const id = `${keyPrefix}-html-${startIdx.n++}`;
      segments.push({
        type: "artifact",
        artifact: {
          id,
          title: extractHtmlTitle(rawCode),
          kind: "html",
          language: "html",
          content: rawCode,
          closed,
        },
      });
    } else {
      segments.push({
        type: "code",
        lang,
        content: rawCode,
        closed,
      });
    }

    last = re.lastIndex;
    if (!closed) break;
  }

  if (last < chunk.length) {
    const tail = chunk.slice(last).trim();
    if (tail) {
      segments.push({ type: "prose", content: tail });
    }
  }
}

function parseEditAndCodeAndProse(
  chunk: string,
  keyPrefix: string,
  segments: MessageSegment[],
  startIdx: { n: number }
): void {
  const editRe =
    /<(opus|flame)_image_edit>([\s\S]*?)(<\/(?:opus|flame)_image_edit>|$)/gi;
  let last = 0;
  let match: RegExpExecArray | null = null;

  while ((match = editRe.exec(chunk)) !== null) {
    if (match.index > last) {
      parseCodeAndProse(chunk.slice(last, match.index), keyPrefix, segments, startIdx);
    }
    const rawBody = match[2].trim();
    const closed = /^<\/(?:opus|flame)_image_edit>$/i.test(match[3] || "");
    let patch: Record<string, unknown> = {};
    if (closed && rawBody) {
      try {
        const cleaned = rawBody
          .replace(/^```(?:json)?\n?/i, "")
          .replace(/\n?```$/i, "")
          .trim();
        const parsed = JSON.parse(cleaned);
        if (parsed && typeof parsed === "object" && !Array.isArray(parsed)) {
          patch = parsed as Record<string, unknown>;
        }
      } catch {
        patch = {};
      }
    }
    segments.push({ type: "image-edit", patch, closed });
    last = editRe.lastIndex;
    if (!closed) break;
  }

  if (last < chunk.length) {
    parseCodeAndProse(chunk.slice(last), keyPrefix, segments, startIdx);
  }
}

export function parseMessageSegments(
  text: string,
  msgId = "msg"
): MessageSegment[] {
  const segments: MessageSegment[] = [];
  const artifactRe =
    /<(?:(?:opus|flame)_)?artifact\b([^>]*)>([\s\S]*?)(<\/(?:(?:opus|flame)_)?artifact>|$)/gi;
  let last = 0;
  let match: RegExpExecArray | null = null;
  const counter = { n: 0 };

  while ((match = artifactRe.exec(text)) !== null) {
    if (match.index > last) {
      const before = text.slice(last, match.index);
      parseEditAndCodeAndProse(before, msgId, segments, counter);
    }

    const attrs = match[1] || "";
    let body = match[2].trim();
    const closed = /^<\/(?:(?:opus|flame)_)?artifact>$/i.test(match[3] || "");

    // Strip accidental outer markdown fence if the model wrapped artifact content
    body = body
      .replace(/^```[\w+#.-]*\s*\n?/, "")
      .replace(/\n?```\s*$/, "")
      .trim();

    const rawType = parseAttr(attrs, "type") || parseAttr(attrs, "language");
    const kind = normalizeArtifactKind(rawType, body);
    const content = kind === "svg" && closed ? fixSvg(body) : body;
    const explicitTitle = parseAttr(attrs, "title");
    const title =
      explicitTitle ||
      (kind === "html"
        ? extractHtmlTitle(content)
        : kind === "markdown"
        ? extractMarkdownTitle(content)
        : kind === "svg"
        ? "Vector Illustration"
        : "Artifact");

    const explicitId = parseAttr(attrs, "id") || parseAttr(attrs, "identifier");
    const id = explicitId || `${msgId}-art-${counter.n++}`;
    const artifact: ArtifactItem = {
      id,
      title,
      kind,
      language: rawType || kind,
      content,
      closed,
    };

    if (kind === "svg" && closed) {
      segments.push({
        type: "svg",
        content,
        title,
        artifact,
      });
    } else {
      segments.push({
        type: "artifact",
        artifact,
      });
    }

    last = artifactRe.lastIndex;
    if (!closed) break;
  }

  if (last < text.length) {
    parseEditAndCodeAndProse(text.slice(last), msgId, segments, counter);
  }

  return segments;
}

export function getFirstPrimaryArtifact(
  text: string,
  msgId: string
): ArtifactItem | null {
  const segments = parseMessageSegments(text, msgId);
  let lastClosed: ArtifactItem | null = null;
  for (const seg of segments) {
    if (seg.type === "artifact" && seg.artifact.closed) {
      lastClosed = seg.artifact;
    }
  }
  return lastClosed;
}

export function getStreamingArtifact(
  text: string,
  msgId: string
): ArtifactItem | null {
  const segments = parseMessageSegments(text, msgId);
  let latest: ArtifactItem | null = null;
  for (const seg of segments) {
    if (seg.type === "artifact") {
      latest = seg.artifact;
    }
  }
  return latest;
}

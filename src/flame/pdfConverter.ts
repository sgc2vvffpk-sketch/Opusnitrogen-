import { jsPDF } from "jspdf";
import { marked } from "marked";
import { downloadBlob, downloadText } from "./utils";

export type PdfPageSize = "a4" | "letter";
export type SourceFormat = "txt" | "md" | "html" | "csv" | "json" | "yaml" | "xml";
export type ConvertibleFormat =
  | "pdf"
  | "html"
  | "md"
  | "txt"
  | "json"
  | "csv"
  | "yaml"
  | "xml";

function sanitizePdfText(text: string): string {
  return text
    .replace(/[\u2018\u2019]/g, "'")
    .replace(/[\u201C\u201D]/g, '"')
    .replace(/\u2014/g, "--")
    .replace(/\u2013/g, "-")
    .replace(/\u2026/g, "...")
    .replace(/\u2022/g, "-")
    .replace(/\u00A0/g, " ");
}

function stripInlineMarkdown(line: string): string {
  return sanitizePdfText(
    line
      .replace(/!\[([^\]]*)\]\([^)]+\)/g, "$1")
      .replace(/\[([^\]]+)\]\(([^)]+)\)/g, "$1 ($2)")
      .replace(/\*\*([^*]+)\*\*/g, "$1")
      .replace(/__([^_]+)__/g, "$1")
      .replace(/\*([^*]+)\*/g, "$1")
      .replace(/_([^_]+)_/g, "$1")
      .replace(/~~([^~]+)~~/g, "$1")
      .replace(/`([^`]+)`/g, "$1")
  );
}

export function htmlToPlainText(html: string): string {
  const doc = new DOMParser().parseFromString(html, "text/html");
  doc.querySelectorAll("script, style").forEach((el) => el.remove());
  return (doc.body?.innerText || doc.body?.textContent || "").trim();
}

export interface PdfExportOptions {
  title?: string;
  content: string;
  isHtml?: boolean;
  pageSize?: PdfPageSize;
  fontSize?: number;
  marginMm?: number;
  includeHeader?: boolean;
  filename?: string;
}

export function createDocumentPdfBlob(options: PdfExportOptions): Blob {
  const pageSize = options.pageSize || "a4";
  const baseFont = options.fontSize || 11;
  const margin = options.marginMm || 18;
  const includeHeader = options.includeHeader ?? true;

  const doc = new jsPDF({
    orientation: "portrait",
    unit: "mm",
    format: pageSize,
  });

  const pageWidth = doc.internal.pageSize.getWidth();
  const pageHeight = doc.internal.pageSize.getHeight();
  const contentWidth = pageWidth - margin * 2;
  const bottomLimit = pageHeight - 16;

  let y = margin;

  const ensureSpace = (neededMm: number) => {
    if (y + neededMm > bottomLimit) {
      doc.addPage();
      y = margin;
    }
  };

  if (includeHeader && options.title?.trim()) {
    doc.setFont("helvetica", "bold");
    doc.setFontSize(baseFont + 7);
    doc.setTextColor(15, 23, 42);
    const titleLines = doc.splitTextToSize(
      sanitizePdfText(options.title.trim()),
      contentWidth
    ) as string[];
    for (const tl of titleLines) {
      ensureSpace(9);
      doc.text(tl, margin, y);
      y += 8;
    }
    doc.setDrawColor(37, 99, 235);
    doc.setLineWidth(0.5);
    doc.line(margin, y, pageWidth - margin, y);
    y += 6;
  }

  const rawText = options.isHtml ? htmlToPlainText(options.content) : options.content;
  const lines = rawText.replace(/\r\n/g, "\n").split("\n");

  let inCode = false;
  let codeBuffer: string[] = [];

  const flushCode = () => {
    if (codeBuffer.length === 0) return;
    doc.setFont("courier", "normal");
    doc.setFontSize(Math.max(8.5, baseFont - 1.5));
    const lineH = 4.6;
    const wrapped: string[] = [];
    for (const cl of codeBuffer) {
      const parts = doc.splitTextToSize(
        sanitizePdfText(cl || " "),
        contentWidth - 8
      ) as string[];
      wrapped.push(...parts);
    }

    let idx = 0;
    while (idx < wrapped.length) {
      const availLines = Math.max(1, Math.floor((bottomLimit - y - 6) / lineH));
      if (availLines < 2 && y > margin + 20) {
        doc.addPage();
        y = margin;
        continue;
      }
      const chunk = wrapped.slice(idx, idx + availLines);
      const boxH = chunk.length * lineH + 5;
      doc.setFillColor(243, 246, 252);
      doc.setDrawColor(214, 222, 236);
      doc.roundedRect(margin, y - 3, contentWidth, boxH, 1.5, 1.5, "FD");
      doc.setTextColor(15, 23, 42);
      for (const c of chunk) {
        doc.text(c, margin + 4, y + 1);
        y += lineH;
      }
      y += 5;
      idx += chunk.length;
    }
    codeBuffer = [];
  };

  for (let i = 0; i < lines.length; i++) {
    const rawLine = lines[i];
    const trimmed = rawLine.trim();

    if (trimmed.startsWith("```")) {
      if (inCode) {
        flushCode();
        inCode = false;
      } else {
        inCode = true;
      }
      continue;
    }

    if (inCode) {
      codeBuffer.push(rawLine);
      continue;
    }

    if (!trimmed) {
      y += 3.2;
      continue;
    }

    if (/^[-*_]{3,}$/.test(trimmed)) {
      ensureSpace(6);
      doc.setDrawColor(215, 208, 198);
      doc.setLineWidth(0.25);
      doc.line(margin, y, pageWidth - margin, y);
      y += 5;
      continue;
    }

    const h1 = trimmed.match(/^#\s+(.+)$/);
    const h2 = trimmed.match(/^##\s+(.+)$/);
    const h3 = trimmed.match(/^###+\s+(.+)$/);
    if (h1 || h2 || h3) {
      const headingText = stripInlineMarkdown((h1 || h2 || h3)![1]);
      const hSize = h1 ? baseFont + 5 : h2 ? baseFont + 3 : baseFont + 1.5;
      const lineH = h1 ? 7.2 : h2 ? 6.2 : 5.6;
      y += 2;
      doc.setFont("helvetica", "bold");
      doc.setFontSize(hSize);
      doc.setTextColor(29, 26, 23);
      const wrapped = doc.splitTextToSize(headingText, contentWidth) as string[];
      for (const wl of wrapped) {
        ensureSpace(lineH + 2);
        doc.text(wl, margin, y);
        y += lineH;
      }
      y += 1.5;
      continue;
    }

    if (trimmed.startsWith(">")) {
      const quoteText = stripInlineMarkdown(trimmed.replace(/^>\s*/, ""));
      doc.setFont("helvetica", "italic");
      doc.setFontSize(baseFont);
      doc.setTextColor(92, 85, 76);
      const wrapped = doc.splitTextToSize(quoteText, contentWidth - 8) as string[];
      const lineH = baseFont * 0.48;
      ensureSpace(wrapped.length * lineH + 2);
      doc.setDrawColor(217, 98, 58);
      doc.setLineWidth(0.8);
      doc.line(margin + 2, y - 3, margin + 2, y - 3 + wrapped.length * lineH + 1);
      for (const wl of wrapped) {
        doc.text(wl, margin + 6, y);
        y += lineH;
      }
      y += 1.5;
      continue;
    }

    const bullet = trimmed.match(/^[-*+]\s+(.+)$/);
    const numbered = trimmed.match(/^(\d+\.)\s+(.+)$/);
    if (bullet || numbered) {
      const marker = bullet ? "-" : numbered![1];
      const itemText = stripInlineMarkdown(bullet ? bullet[1] : numbered![2]);
      const indent = 6;
      doc.setFont("helvetica", "normal");
      doc.setFontSize(baseFont);
      doc.setTextColor(29, 26, 23);
      const lineH = baseFont * 0.48;
      const wrapped = doc.splitTextToSize(itemText, contentWidth - indent) as string[];
      for (let wi = 0; wi < wrapped.length; wi++) {
        ensureSpace(lineH + 1);
        if (wi === 0) {
          doc.text(sanitizePdfText(marker), margin + 1.5, y);
        }
        doc.text(wrapped[wi], margin + indent, y);
        y += lineH;
      }
      y += 0.8;
      continue;
    }

    if (trimmed.startsWith("|") && trimmed.endsWith("|")) {
      if (/^\|[\s:|-]+\|$/.test(trimmed)) {
        continue;
      }
      const cells = trimmed
        .slice(1, -1)
        .split("|")
        .map((c) => stripInlineMarkdown(c.trim()));
      const rowText = cells.join("   |   ");
      doc.setFont("helvetica", "normal");
      doc.setFontSize(Math.max(9, baseFont - 1));
      doc.setTextColor(40, 36, 33);
      const lineH = baseFont * 0.46;
      const wrapped = doc.splitTextToSize(rowText, contentWidth - 4) as string[];
      ensureSpace(wrapped.length * lineH + 2);
      doc.setFillColor(248, 245, 240);
      doc.rect(margin, y - 3.3, contentWidth, wrapped.length * lineH + 1.5, "F");
      for (const wl of wrapped) {
        doc.text(wl, margin + 2, y);
        y += lineH;
      }
      y += 1;
      continue;
    }

    const clean = stripInlineMarkdown(trimmed);
    doc.setFont("helvetica", "normal");
    doc.setFontSize(baseFont);
    doc.setTextColor(29, 26, 23);
    const lineH = baseFont * 0.48;
    const wrapped = doc.splitTextToSize(clean, contentWidth) as string[];
    for (const wl of wrapped) {
      ensureSpace(lineH + 1);
      doc.text(wl, margin, y);
      y += lineH;
    }
    y += 1.2;
  }

  flushCode();

  const totalPages = doc.getNumberOfPages();
  for (let p = 1; p <= totalPages; p++) {
    doc.setPage(p);
    doc.setFont("helvetica", "normal");
    doc.setFontSize(8.5);
    doc.setTextColor(125, 118, 108);
    doc.text(`Page ${p} of ${totalPages}`, pageWidth - margin, pageHeight - 8, {
      align: "right",
    });
  }

  return doc.output("blob");
}

export function exportDocumentToPdf(options: PdfExportOptions): void {
  const blob = createDocumentPdfBlob(options);
  const slug =
    (options.filename || options.title || "opus-document")
      .toLowerCase()
      .replace(/\.pdf$/i, "")
      .replace(/[^a-z0-9._-]+/g, "-")
      .replace(/^-|-$/g, "") || "opus-document";
  downloadBlob(`${slug}.pdf`, blob);
}

export function createImagesPdfBlob(
  images: Array<{ dataUrl: string; width: number; height: number }>,
  pageSize: PdfPageSize = "a4"
): Blob {
  const margin = 12;
  const firstLandscape =
    images.length > 0 && images[0].width > images[0].height * 1.15;
  const pdf = new jsPDF({
    orientation: firstLandscape ? "landscape" : "portrait",
    unit: "mm",
    format: pageSize,
  });

  images.forEach((img, idx) => {
    const landscape = img.width > img.height * 1.15;
    if (idx > 0) {
      pdf.addPage(pageSize, landscape ? "landscape" : "portrait");
    }
    const pw = pdf.internal.pageSize.getWidth();
    const ph = pdf.internal.pageSize.getHeight();
    const maxW = pw - margin * 2;
    const maxH = ph - margin * 2;
    const ratio = Math.min(maxW / Math.max(1, img.width), maxH / Math.max(1, img.height));
    const dw = img.width * ratio;
    const dh = img.height * ratio;
    const x = (pw - dw) / 2;
    const y = (ph - dh) / 2;
    const format = img.dataUrl.startsWith("data:image/jpeg") ? "JPEG" : "PNG";
    pdf.addImage(img.dataUrl, format, x, y, dw, dh);
  });

  return pdf.output("blob");
}

export function exportImagesToPdf(
  images: Array<{ dataUrl: string; width: number; height: number }>,
  options?: { pageSize?: PdfPageSize; filename?: string }
): void {
  if (images.length === 0) return;
  const blob = createImagesPdfBlob(images, options?.pageSize || "a4");
  const slug =
    (options?.filename || "opus-images")
      .toLowerCase()
      .replace(/\.pdf$/i, "")
      .replace(/[^a-z0-9._-]+/g, "-")
      .replace(/^-|-$/g, "") || "opus-images";
  downloadBlob(`${slug}.pdf`, blob);
}

function parseCsvRows(csvText: string): string[][] {
  const rows: string[][] = [];
  let row: string[] = [];
  let cell = "";
  let inQuotes = false;

  for (let i = 0; i < csvText.length; i++) {
    const ch = csvText[i];
    const next = csvText[i + 1];

    if (inQuotes) {
      if (ch === '"' && next === '"') {
        cell += '"';
        i++;
      } else if (ch === '"') {
        inQuotes = false;
      } else {
        cell += ch;
      }
    } else if (ch === '"') {
      inQuotes = true;
    } else if (ch === ",") {
      row.push(cell);
      cell = "";
    } else if (ch === "\r" && next === "\n") {
      row.push(cell);
      rows.push(row);
      row = [];
      cell = "";
      i++;
    } else if (ch === "\n" || ch === "\r") {
      row.push(cell);
      rows.push(row);
      row = [];
      cell = "";
    } else {
      cell += ch;
    }
  }
  if (cell.length > 0 || row.length > 0) {
    row.push(cell);
    rows.push(row);
  }
  return rows.filter((r) => r.some((c) => c.trim() !== ""));
}

function escapeCsvCell(val: unknown): string {
  const s =
    val == null ? "" : typeof val === "object" ? JSON.stringify(val) : String(val);
  return /[",\n\r]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s;
}

function flattenObject(
  obj: Record<string, unknown>,
  prefix = ""
): Record<string, unknown> {
  const out: Record<string, unknown> = {};
  for (const [key, val] of Object.entries(obj)) {
    const path = prefix ? `${prefix}.${key}` : key;
    if (val && typeof val === "object" && !Array.isArray(val)) {
      Object.assign(out, flattenObject(val as Record<string, unknown>, path));
    } else {
      out[path] = val;
    }
  }
  return out;
}

function parseMarkdownTableRows(md: string): string[][] {
  const tableLines = md
    .split(/\r?\n/)
    .map((l) => l.trim())
    .filter((l) => l.startsWith("|") && l.endsWith("|"));
  return tableLines
    .filter((l) => !/^\|[\s:|-]+\|$/.test(l))
    .map((l) =>
      l
        .slice(1, -1)
        .split("|")
        .map((c) => c.trim())
    );
}

function parseYamlSimple(yaml: string): unknown {
  const lines = yaml.replace(/\r\n/g, "\n").split("\n");
  const root: Record<string, unknown> = {};
  const stack: Array<{ indent: number; obj: Record<string, unknown> | unknown[]; parentKey?: string }> = [
    { indent: -1, obj: root },
  ];

  const parseScalar = (val: string): unknown => {
    const t = val.trim();
    if (!t || t === "null" || t === "~") return null;
    if (t === "true") return true;
    if (t === "false") return false;
    if (/^-?\d+(\.\d+)?$/.test(t)) return Number(t);
    if ((t.startsWith('"') && t.endsWith('"')) || (t.startsWith("'") && t.endsWith("'"))) {
      return t.slice(1, -1);
    }
    return t;
  };

  for (let i = 0; i < lines.length; i++) {
    const raw = lines[i];
    if (!raw.trim() || raw.trim().startsWith("#") || raw.trim() === "---") continue;
    const indent = raw.search(/\S/);
    const trimmed = raw.trim();

    while (stack.length > 1 && indent <= stack[stack.length - 1].indent) {
      stack.pop();
    }
    const current = stack[stack.length - 1].obj;

    if (trimmed.startsWith("- ")) {
      const rest = trimmed.slice(2).trim();
      if (Array.isArray(current)) {
        const kv = rest.match(/^([^:]+):\s*(.*)$/);
        if (kv) {
          const item: Record<string, unknown> = { [kv[1].trim()]: parseScalar(kv[2]) };
          current.push(item);
          stack.push({ indent, obj: item });
        } else {
          current.push(parseScalar(rest));
        }
      }
      continue;
    }

    const kv = trimmed.match(/^([^:]+):\s*(.*)$/);
    if (kv && !Array.isArray(current)) {
      const key = kv[1].trim().replace(/^["']|["']$/g, "");
      const valStr = kv[2].trim();
      if (!valStr) {
        const nextLine = lines.slice(i + 1).find((l) => l.trim() && !l.trim().startsWith("#"));
        const nextIsArray = nextLine?.trim().startsWith("- ");
        const child: Record<string, unknown> | unknown[] = nextIsArray ? [] : {};
        current[key] = child;
        stack.push({ indent, obj: child, parentKey: key });
      } else {
        current[key] = parseScalar(valStr);
      }
    }
  }
  return root;
}

function toYaml(value: unknown, indent = 0): string {
  const pad = "  ".repeat(indent);
  if (value === null || value === undefined) return "null";
  if (typeof value === "boolean" || typeof value === "number") return String(value);
  if (typeof value === "string") {
    return /[:#\n"']/.test(value) || value === ""
      ? JSON.stringify(value)
      : value;
  }
  if (Array.isArray(value)) {
    if (value.length === 0) return "[]";
    return value
      .map((item) => {
        if (item && typeof item === "object" && !Array.isArray(item)) {
          const entries = Object.entries(item as Record<string, unknown>);
          if (entries.length === 0) return `${pad}- {}`;
          return entries
            .map(([k, v], idx) => {
              const rendered = toYaml(v, indent + 2);
              const prefix = idx === 0 ? `${pad}- ` : `${pad}  `;
              if (v && typeof v === "object") {
                return `${prefix}${k}:\n${rendered}`;
              }
              return `${prefix}${k}: ${rendered}`;
            })
            .join("\n");
        }
        return `${pad}- ${toYaml(item, indent + 1)}`;
      })
      .join("\n");
  }
  const entries = Object.entries(value as Record<string, unknown>);
  if (entries.length === 0) return "{}";
  return entries
    .map(([k, v]) => {
      if (v && typeof v === "object") {
        const child = toYaml(v, indent + 1);
        if (child === "[]" || child === "{}") return `${pad}${k}: ${child}`;
        return `${pad}${k}:\n${child}`;
      }
      return `${pad}${k}: ${toYaml(v, indent + 1)}`;
    })
    .join("\n");
}

function escapeXml(str: string): string {
  return str
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;");
}

function toXml(value: unknown, tag = "root", indent = 0): string {
  const pad = "  ".repeat(indent);
  const safeTag = tag.replace(/[^a-zA-Z0-9_-]/g, "_") || "item";
  if (value === null || value === undefined) {
    return `${pad}<${safeTag} />`;
  }
  if (typeof value !== "object") {
    return `${pad}<${safeTag}>${escapeXml(String(value))}</${safeTag}>`;
  }
  if (Array.isArray(value)) {
    const inner = value.map((item) => toXml(item, "item", indent + 1)).join("\n");
    return `${pad}<${safeTag}>\n${inner}\n${pad}</${safeTag}>`;
  }
  const entries = Object.entries(value as Record<string, unknown>);
  if (entries.length === 0) return `${pad}<${safeTag} />`;
  const inner = entries.map(([k, v]) => toXml(v, k, indent + 1)).join("\n");
  return `${pad}<${safeTag}>\n${inner}\n${pad}</${safeTag}>`;
}

function parseXmlToObject(xml: string): unknown {
  const parser = new DOMParser();
  const doc = parser.parseFromString(xml, "application/xml");
  if (doc.querySelector("parsererror")) {
    throw new Error("Invalid XML syntax.");
  }
  const walk = (el: Element): unknown => {
    const children = Array.from(el.children);
    if (children.length === 0) {
      return (el.textContent || "").trim();
    }
    const obj: Record<string, unknown> = {};
    for (const child of children) {
      const val = walk(child);
      if (child.tagName in obj) {
        const existing = obj[child.tagName];
        obj[child.tagName] = Array.isArray(existing) ? [...existing, val] : [existing, val];
      } else {
        obj[child.tagName] = val;
      }
    }
    return obj;
  };
  return { [doc.documentElement.tagName]: walk(doc.documentElement) };
}

function toStructuredData(input: string, fromFormat: SourceFormat, title: string): unknown {
  if (fromFormat === "json") return JSON.parse(input);
  if (fromFormat === "yaml") return parseYamlSimple(input);
  if (fromFormat === "xml") return parseXmlToObject(input);
  if (fromFormat === "csv") {
    const rows = parseCsvRows(input);
    if (rows.length === 0) return [];
    const headers = rows[0];
    return rows.slice(1).map((r) => {
      const obj: Record<string, string> = {};
      headers.forEach((h, idx) => {
        obj[h || `column_${idx + 1}`] = r[idx] ?? "";
      });
      return obj;
    });
  }
  if (fromFormat === "md") {
    const tableRows = parseMarkdownTableRows(input);
    if (tableRows.length >= 2) {
      const headers = tableRows[0];
      return tableRows.slice(1).map((r) => {
        const obj: Record<string, string> = {};
        headers.forEach((h, idx) => {
          obj[h || `column_${idx + 1}`] = r[idx] ?? "";
        });
        return obj;
      });
    }
  }
  const lines = input
    .split(/\r?\n/)
    .map((l) => l.trim())
    .filter(Boolean);
  return { title, lines };
}

export function convertTextFormat(
  input: string,
  fromFormat: SourceFormat,
  toFormat: Exclude<ConvertibleFormat, "pdf">,
  title = "Converted Document"
): { output: string; mime: string; ext: string } {
  if (toFormat === "html") {
    const bodyHtml =
      fromFormat === "html"
        ? input
        : fromFormat === "json" || fromFormat === "yaml" || fromFormat === "xml"
        ? `<pre><code>${escapeXml(input)}</code></pre>`
        : fromFormat === "csv"
        ? (() => {
            const rows = parseCsvRows(input);
            if (!rows.length) return "<p>(empty)</p>";
            const [head, ...body] = rows;
            return `<table><thead><tr>${head.map((c) => `<th>${escapeXml(c)}</th>`).join("")}</tr></thead><tbody>${body
              .map((r) => `<tr>${r.map((c) => `<td>${escapeXml(c)}</td>`).join("")}</tr>`)
              .join("")}</tbody></table>`;
          })()
        : (marked.parse(input, { async: false }) as string);

    const fullHtml = `<!DOCTYPE html>
<html lang="en">
<head>
<meta charset="UTF-8" />
<meta name="viewport" content="width=device-width, initial-scale=1.0" />
<title>${escapeXml(title)}</title>
<style>
  body { font-family: -apple-system, BlinkMacSystemFont, "Segoe UI", sans-serif; max-width: 820px; margin: 40px auto; padding: 0 24px; color: #1d1a17; line-height: 1.65; background: #faf8f5; }
  h1, h2, h3 { line-height: 1.25; }
  pre, code { font-family: ui-monospace, Menlo, monospace; background: #f0ebe3; border-radius: 6px; }
  pre { padding: 14px; overflow-x: auto; }
  code { padding: 2px 5px; }
  table { border-collapse: collapse; width: 100%; margin: 16px 0; background: #fff; }
  th, td { border: 1px solid #ddd6cc; padding: 8px 12px; text-align: left; }
  th { background: #f4f0ea; font-weight: 600; }
  blockquote { border-left: 3px solid #d9623a; margin: 12px 0; padding-left: 14px; color: #5c554c; }
</style>
</head>
<body>
${bodyHtml}
</body>
</html>`;
    return { output: fullHtml, mime: "text/html;charset=utf-8", ext: "html" };
  }

  if (toFormat === "txt") {
    const plain =
      fromFormat === "html"
        ? htmlToPlainText(input)
        : input
            .replace(/^#{1,6}\s+/gm, "")
            .replace(/\*\*([^*]+)\*\*/g, "$1")
            .replace(/`([^`]+)`/g, "$1");
    return { output: plain, mime: "text/plain;charset=utf-8", ext: "txt" };
  }

  if (toFormat === "md") {
    if (fromFormat === "html") {
      return {
        output: htmlToPlainText(input),
        mime: "text/markdown;charset=utf-8",
        ext: "md",
      };
    }
    if (fromFormat === "csv" || fromFormat === "json") {
      const data = toStructuredData(input, fromFormat, title);
      if (Array.isArray(data) && data.length > 0 && typeof data[0] === "object") {
        const flat = data.map((row) => flattenObject((row || {}) as Record<string, unknown>));
        const headers = Array.from(new Set(flat.flatMap((r) => Object.keys(r))));
        const headerLine = `| ${headers.join(" | ")} |`;
        const sepLine = `| ${headers.map(() => "---").join(" | ")} |`;
        const bodyLines = flat.map(
          (r) => `| ${headers.map((h) => String(r[h] ?? "").replace(/\|/g, "\\|")).join(" | ")} |`
        );
        return {
          output: [headerLine, sepLine, ...bodyLines].join("\n"),
          mime: "text/markdown;charset=utf-8",
          ext: "md",
        };
      }
    }
    return { output: input, mime: "text/markdown;charset=utf-8", ext: "md" };
  }

  if (toFormat === "json") {
    const data = toStructuredData(input, fromFormat, title);
    return {
      output: JSON.stringify(data, null, 2),
      mime: "application/json;charset=utf-8",
      ext: "json",
    };
  }

  if (toFormat === "yaml") {
    const data = toStructuredData(input, fromFormat, title);
    return {
      output: toYaml(data),
      mime: "text/yaml;charset=utf-8",
      ext: "yaml",
    };
  }

  if (toFormat === "xml") {
    const data = toStructuredData(input, fromFormat, title);
    return {
      output: `<?xml version="1.0" encoding="UTF-8"?>\n${toXml(data, "document")}`,
      mime: "application/xml;charset=utf-8",
      ext: "xml",
    };
  }

  // toFormat === "csv"
  const structured = toStructuredData(input, fromFormat, title);
  const arr = Array.isArray(structured) ? structured : [structured];
  const flatArr: Record<string, unknown>[] = arr.map((item) =>
    item && typeof item === "object" && !Array.isArray(item)
      ? flattenObject(item as Record<string, unknown>)
      : ({ value: item } as Record<string, unknown>)
  );
  const keys = Array.from(new Set(flatArr.flatMap((item) => Object.keys(item))));
  const headerRow = keys.map(escapeCsvCell).join(",");
  const bodyRows = flatArr.map((item) =>
    keys.map((k) => escapeCsvCell(item[k])).join(",")
  );
  return {
    output: [headerRow, ...bodyRows].join("\n"),
    mime: "text/csv;charset=utf-8",
    ext: "csv",
  };
}

export function downloadConvertedText(
  output: string,
  title: string,
  ext: string,
  mime: string
): void {
  const slug =
    title
      .toLowerCase()
      .replace(/\.[^.]+$/, "")
      .replace(/[^a-z0-9._-]+/g, "-")
      .replace(/^-|-$/g, "") || "opus-converted";
  downloadText(`${slug}.${ext}`, output, mime);
}

export function exportChatToPdf(
  title: string,
  messages: Array<{ role: "user" | "assistant"; text: string }>
): void {
  const md = messages
    .filter((m) => m.text && m.text.trim())
    .map(
      (m) =>
        `## ${m.role === "user" ? "You" : "opusAi"}\n\n${m.text.trim()}`
    )
    .join("\n\n---\n\n");

  exportDocumentToPdf({
    title: title === "New chat" ? "opusAi Conversation" : title,
    content: md || "(empty conversation)",
    filename: title === "New chat" ? "opus-chat" : title,
  });
}

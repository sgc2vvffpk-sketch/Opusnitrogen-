import { memo, type ReactNode, useEffect, useMemo, useRef, useState } from "react";
import ReactMarkdown from "react-markdown";
import remarkGfm from "remark-gfm";
import {
  AlertTriangle,
  Bug,
  Check,
  CheckCircle2,
  ChevronDown,
  ChevronRight,
  ChevronUp,
  Copy,
  Download,
  ExternalLink,
  Eye,
  FileCode,
  FileDown,
  Film,
  FlaskConical,
  HelpCircle,
  Layers,
  Loader2,
  Mail,
  Maximize2,
  Moon,
  Pencil,
  Play,
  RotateCcw,
  Sparkles,
  Sun,
  Terminal,
  Wrench,
} from "lucide-react";
import { type ArtifactItem, parseMessageSegments } from "./artifacts";
import { DEFAULT_FILTERS } from "./constants";
import {
  createDefaultEditState,
  mergePartialEditConfig,
  renderImageEditToCanvas,
} from "./imageEngine";
import { exportDocumentToPdf, exportImagesToPdf } from "./pdfConverter";
import type {
  CodeExecutionBlock,
  CollaborationPerspective,
  ExecutionStep,
  FlameMode,
  GeneratedVideoData,
  GroundingSource,
} from "./types";
import {
  blobToImage,
  canvasToResizedImage,
  copyText,
  dataUrlToBlob,
  downloadBlob,
  downloadText,
  svgToDataUrl,
  svgToPngBlob,
  svgToRasterBlob,
} from "./utils";

interface MessageBodyProps {
  msgId: string;
  msgIndex?: number;
  text: string;
  sources?: GroundingSource[];
  steps?: ExecutionStep[];
  thoughts?: string;
  codeExecutions?: CodeExecutionBlock[];
  generatedVideo?: GeneratedVideoData;
  elapsedMs?: number;
  streaming?: boolean;
  liveElapsedMs?: number;
  collaboration?: {
    perspectives: CollaborationPerspective[];
  };
  referenceImgUrl?: string;
  activeArtifactId?: string | null;
  needsGmailConnect?: { originalPrompt: string; reason?: string };
  onConnectGmail?: (originalPrompt: string) => Promise<void>;
  needsAppConnect?: {
    provider: "google" | "microsoft" | "apple";
    originalPrompt: string;
    reason?: string;
    appsLabel?: string;
  };
  onConnectApp?: (
    provider: "google" | "microsoft" | "apple",
    originalPrompt: string
  ) => Promise<void>;
  onOpenArtifact: (artifact: ArtifactItem) => void;
  onOpenEditor: (blob: Blob) => void;
  onPromptAction?: (prompt: string, overrideMode?: FlameMode) => void;
  onRetryVideo?: () => void;
  onStreamReveal?: () => void;
}

const EXT_MAP: Record<string, string> = {
  ts: "ts",
  typescript: "ts",
  tsx: "tsx",
  js: "js",
  javascript: "js",
  jsx: "jsx",
  py: "py",
  python: "py",
  html: "html",
  htm: "html",
  css: "css",
  json: "json",
  sql: "sql",
  sh: "sh",
  bash: "sh",
  zsh: "sh",
  md: "md",
  markdown: "md",
  yaml: "yml",
  yml: "yml",
  xml: "xml",
  rs: "rs",
  rust: "rs",
  go: "go",
  java: "java",
  cpp: "cpp",
  c: "c",
  cs: "cs",
  rb: "rb",
  php: "php",
  csv: "csv",
  txt: "txt",
};

function ThinkingSteps({
  steps,
  thoughts,
  streaming,
}: {
  steps?: ExecutionStep[];
  thoughts?: string;
  elapsedMs?: number;
  streaming?: boolean;
  liveElapsedMs?: number;
}) {
  const [open, setOpen] = useState(false);
  const [copiedTrace, setCopiedTrace] = useState(false);

  if ((!steps || steps.length === 0) && !thoughts) {
    return null;
  }

  const runningStep = steps?.find((s) => s.status === "running");
  const doneCount = steps?.filter((s) => s.status === "done").length || 0;

  const summaryLabel = streaming
    ? runningStep?.label || "Reasoning step-by-step"
    : thoughts
    ? `Thought · ${doneCount || steps?.length || 1} steps`
    : `Completed ${doneCount || steps?.length || 1} steps`;

  const handleCopyTrace = () => {
    if (!thoughts) return;
    void copyText(thoughts).then((ok) => {
      if (!ok) return;
      setCopiedTrace(true);
      setTimeout(() => setCopiedTrace(false), 1200);
    });
  };

  return (
    <div className="mb-2.5">
      <button
        type="button"
        onClick={() => setOpen((o) => !o)}
        aria-expanded={open}
        className="opus-press group inline-flex items-center gap-2 rounded-xl px-2.5 py-1 -ml-2 text-xs font-medium text-(--muted) hover:bg-(--field) hover:text-(--ink)"
      >
        <ChevronRight
          className={`h-3.5 w-3.5 shrink-0 transition-transform duration-200 ${
            open ? "rotate-90 text-(--ink)" : "text-(--muted) group-hover:text-(--ink)"
          }`}
        />
        {streaming ? (
          <span className="opus-thinking-dots shrink-0" aria-hidden="true">
            <span />
            <span />
            <span />
          </span>
        ) : (
          <Sparkles className="h-3 w-3 text-(--accent) shrink-0" />
        )}
        <span className="font-medium">{summaryLabel}</span>
      </button>

      {open && (
        <div className="flame-glass opus-panel-in mt-1.5 rounded-2xl px-3.5 py-2.5 text-xs space-y-2.5 border border-(--hairline)">
          {steps && steps.length > 0 && (
            <div className="space-y-1.5">
              {steps.map((step) => (
                <div key={step.id} className="flex items-start gap-2">
                  {step.status === "running" ? (
                    <Loader2 className="mt-0.5 h-3.5 w-3.5 animate-spin text-(--accent) shrink-0" />
                  ) : (
                    <CheckCircle2 className="mt-0.5 h-3.5 w-3.5 text-emerald-600 dark:text-emerald-400 shrink-0" />
                  )}
                  <div className="min-w-0 flex-1">
                    <span className="font-medium text-(--ink)">{step.label}</span>
                    {step.detail && (
                      <span className="text-(--muted) ml-1.5 font-normal">
                        — {step.detail}
                      </span>
                    )}
                  </div>
                </div>
              ))}
            </div>
          )}

          {thoughts && thoughts.trim() && (
            <div className="border-t border-(--hairline) pt-2">
              <div className="mb-1 flex items-center justify-between gap-2 text-[11px] font-semibold uppercase tracking-wide text-(--muted)">
                <span>opusAi Reasoning Trace</span>
                <button
                  type="button"
                  onClick={handleCopyTrace}
                  className="inline-flex items-center gap-1 rounded px-1.5 py-0.5 text-[10px] text-(--muted) hover:text-(--ink) hover:bg-(--field)"
                >
                  {copiedTrace ? (
                    <Check className="h-2.5 w-2.5 text-emerald-500" />
                  ) : (
                    <Copy className="h-2.5 w-2.5" />
                  )}
                  <span>{copiedTrace ? "Copied" : "Copy"}</span>
                </button>
              </div>
              <div className="max-h-60 overflow-y-auto whitespace-pre-wrap text-[12px] leading-relaxed text-(--muted) font-mono bg-(--field)/40 rounded-xl p-2.5">
                {thoughts.trim()}
              </div>
            </div>
          )}
        </div>
      )}
    </div>
  );
}

function CollaborationPanel({
  perspectives,
}: {
  perspectives?: CollaborationPerspective[];
}) {
  const [activeId, setActiveId] = useState<string | null>(null);
  const [copiedId, setCopiedId] = useState<string | null>(null);

  if (!perspectives || perspectives.length === 0) return null;

  const selected = perspectives.find((p) => p.id === activeId) || null;

  return (
    <div className="mb-3 space-y-2">
      <div className="flex flex-wrap items-center gap-1.5">
        <span className="text-[11px] font-medium text-(--muted) mr-1">
          Council drafts:
        </span>
        <button
          type="button"
          onClick={() => setActiveId(null)}
          className={`rounded-lg px-2.5 py-1 text-xs font-medium whitespace-nowrap shrink-0 transition-colors ${
            activeId === null
              ? "bg-(--accent) text-(--accent-ink)"
              : "border border-(--hairline) bg-(--field) text-(--muted) hover:text-(--ink)"
          }`}
        >
          Synthesized Best
        </button>
        {perspectives.map((p) => (
          <button
            key={p.id}
            type="button"
            onClick={() => setActiveId((cur) => (cur === p.id ? null : p.id))}
            className={`inline-flex items-center gap-1.5 rounded-lg px-2.5 py-1 text-xs font-medium whitespace-nowrap shrink-0 transition-colors ${
              activeId === p.id
                ? "bg-(--accent) text-(--accent-ink)"
                : "border border-(--hairline) bg-(--field) text-(--muted) hover:text-(--ink)"
            }`}
          >
            <span>{p.role}</span>
            {p.elapsedMs ? (
              <span className="text-[10px] opacity-80 tabular-nums">
                {(p.elapsedMs / 1000).toFixed(1)}s
              </span>
            ) : null}
          </button>
        ))}
      </div>

      {selected && (
        <div className="flame-glass rounded-2xl p-3.5 text-xs space-y-2 border border-(--hairline)">
          <div className="flex items-center justify-between gap-2 border-b border-(--hairline) pb-2">
            <div className="text-(--muted)">
              <span className="font-semibold text-(--ink)">{selected.role}</span>
              <span aria-hidden="true"> · </span>
              <span>{selected.modelLabel}</span>
              <span aria-hidden="true"> · </span>
              <span className="tabular-nums">{selected.thinkingLevel}</span>
            </div>
            <button
              type="button"
              onClick={() => {
                void copyText(selected.content).then((ok) => {
                  if (!ok) return;
                  setCopiedId(selected.id);
                  setTimeout(() => setCopiedId(null), 1200);
                });
              }}
              className="inline-flex items-center gap-1 rounded-lg px-2 py-1 text-[11px] font-medium text-(--muted) hover:bg-(--field) hover:text-(--ink)"
            >
              {copiedId === selected.id ? (
                <Check className="h-3 w-3" />
              ) : (
                <Copy className="h-3 w-3" />
              )}
              <span>{copiedId === selected.id ? "Copied" : "Copy"}</span>
            </button>
          </div>
          <div className="max-h-72 overflow-y-auto prose-sm text-[13px] leading-relaxed text-(--ink)">
            <ReactMarkdown remarkPlugins={[remarkGfm]}>
              {selected.content}
            </ReactMarkdown>
          </div>
        </div>
      )}
    </div>
  );
}

function ArtifactCard({
  artifact,
  isActive,
  onOpen,
}: {
  artifact: ArtifactItem;
  isActive: boolean;
  onOpen: () => void;
}) {
  const lineCount = artifact.content ? artifact.content.split("\n").length : 0;
  const kindLabel =
    artifact.kind === "html"
      ? "Interactive App"
      : artifact.kind === "svg"
      ? "Vector Art"
      : artifact.kind === "markdown"
      ? "Document"
      : "Code";

  return (
    <div
      role="button"
      tabIndex={0}
      onClick={onOpen}
      onKeyDown={(e) => {
        if (e.key === "Enter" || e.key === " ") {
          e.preventDefault();
          onOpen();
        }
      }}
      className={`group my-3 flex w-full cursor-pointer items-center gap-3.5 rounded-2xl border px-3.5 py-3 text-left transition-all ${
        isActive
          ? "border-(--accent) bg-(--artifact-card) shadow-md"
          : "border-(--hairline) bg-(--artifact-card) hover:border-(--gl) hover:shadow-sm"
      }`}
    >
      <div className="grid h-11 w-11 shrink-0 place-items-center rounded-xl bg-(--artifact-badge) text-(--artifact-badge-ink)">
        <svg
          viewBox="0 0 24 24"
          className="h-5 w-5"
          fill="none"
          stroke="currentColor"
          strokeWidth="1.8"
          strokeLinecap="round"
          strokeLinejoin="round"
          aria-hidden="true"
        >
          <rect x="7" y="4" width="12" height="14" rx="2.6" />
          <path d="M5 8v10a2.6 2.6 0 0 0 2.6 2.6H16" />
        </svg>
      </div>

      <div className="min-w-0 flex-1">
        <div className="truncate text-[15px] font-semibold text-(--ink)">
          {artifact.title}
        </div>
        <div className="mt-0.5 text-xs text-(--muted)">
          {artifact.closed
            ? `${kindLabel} · ${lineCount} lines`
            : `Building ${kindLabel.toLowerCase()}… · ${lineCount} lines`}
        </div>
      </div>

      <div className="flex items-center gap-1.5 shrink-0">
        {artifact.closed && (
          <span
            className={`hidden sm:inline-flex items-center gap-1 rounded-full px-2.5 py-1 text-xs font-medium whitespace-nowrap ${
              isActive
                ? "bg-(--accent)/15 text-(--accent)"
                : "text-(--muted) group-hover:text-(--ink)"
            }`}
          >
            <Eye className="h-3.5 w-3.5" />
            {isActive ? "Viewing" : "Open"}
          </span>
        )}
        {artifact.closed && (
          <button
            type="button"
            title="Download artifact"
            onClick={(e) => {
              e.stopPropagation();
              const slug =
                artifact.title
                  .toLowerCase()
                  .replace(/[^a-z0-9]+/g, "-")
                  .replace(/^-|-$/g, "") || "opus-artifact";
              const ext =
                artifact.kind === "html"
                  ? "html"
                  : artifact.kind === "svg"
                  ? "svg"
                  : artifact.kind === "markdown"
                  ? "md"
                  : "txt";
              downloadText(`${slug}.${ext}`, artifact.content);
            }}
            className="grid h-8 w-8 place-items-center rounded-lg text-(--muted) opacity-70 hover:bg-(--field) hover:text-(--ink) hover:opacity-100 transition-all"
          >
            <Download className="h-4 w-4" />
          </button>
        )}
      </div>
    </div>
  );
}

interface RunLog {
  level: "log" | "info" | "warn" | "error" | "return";
  text: string;
}

interface SandboxRunResult {
  logs: RunLog[];
  durationMs: number;
  error: string | null;
  assertionsPassed: number;
  assertionsFailed: number;
  compiledOk?: boolean;
}

function cleanTsForEval(src: string): string {
  let s = src;
  s = s.replace(/^\s*import\s+[\s\S]*?from\s+['"][^'"]+['"];?/gm, "");
  s = s.replace(/^\s*import\s+['"][^'"]+['"];?/gm, "");
  s = s.replace(/^\s*(?:export\s+)?declare\s+[\s\S]*?;$/gm, "");
  s = s.replace(/^\s*(?:export\s+)?interface\s+\w+(?:<[^>]+>)?(?:\s+extends\s+[^{]+)?\s*\{[\s\S]*?\}/gm, "");
  s = s.replace(/^\s*(?:export\s+)?type\s+\w+(?:<[^>]+>)?\s*=\s*(?:\{[\s\S]*?\}|[^;\n]+);/gm, "");
  s = s.replace(
    /^\s*(?:export\s+)?(?:const\s+)?enum\s+(\w+)\s*\{([\s\S]*?)\}/gm,
    (_m, name, body: string) => {
      let idx = 0;
      const entries = body
        .split(",")
        .map((line) => line.trim())
        .filter(Boolean)
        .map((line) => {
          const [k, v] = line.split("=").map((p) => p.trim());
          if (v !== undefined) {
            if (/^-?\d+$/.test(v)) idx = Number(v) + 1;
            return `${k}: ${v}`;
          }
          return `${k}: ${idx++}`;
        });
      return `const ${name} = { ${entries.join(", ")} };`;
    }
  );
  s = s.replace(/^\s*export\s+(?:default\s+)?/gm, "");
  s = s.replace(/\bimplements\s+[A-Za-z0-9_,\s<>]+(?=\s*\{)/g, "");
  s = s.replace(/\b(public|private|protected|readonly|abstract|override)\s+/g, "");
  s = s.replace(/(<[A-Za-z0-9_, \t[\]|&]+>)(?=\s*[({=])/g, "");
  s = s.replace(/(class\s+\w+)<[^>]+>/g, "$1");
  s = s.replace(/(new\s+\w+(?:\.\w+)?)<[^>]+>/g, "$1");
  s = s.replace(/\bas\s+const\b/g, "");
  s = s.replace(/\bas\s+[A-Za-z0-9_<>|[\].&\s]+(?=[,;)\]\n}])/g, "");
  s = s.replace(/\)\s*:\s*[^=>{}\n]+(?=\s*(?:=>|\{))/g, ")");
  s = s.replace(
    /(\b[a-zA-Z_$][a-zA-Z0-9_$]*)\??\s*:\s*(?:string|number|boolean|any|unknown|void|never|object|null|undefined|symbol|bigint|Record|Partial|Required|Readonly|Pick|Omit|Promise|Map|Set|Array|[A-Z][a-zA-Z0-9_]*)(?:<[^>\n]+>)?(?:\[\])*(?:\s*\|\s*[A-Za-z0-9_<>[\]'"]+)*(?=\s*[=,);])/g,
    "$1"
  );
  s = s.replace(/^\s*([a-zA-Z_$][a-zA-Z0-9_$]*)\??\s*:\s*[^=;\n]+;/gm, "$1 = undefined;");
  s = s.replace(/([a-zA-Z0-9_$)\]])!(?=\.|\[|\s*[;,)\n])/g, "$1");
  return s;
}

const AsyncFunctionCtor = Object.getPrototypeOf(async function () {}).constructor as new (
  ...args: string[]
) => (...fnArgs: unknown[]) => Promise<unknown>;

function runJsInIsolatedWorker(jsCode: string, timeoutMs = 4500): Promise<SandboxRunResult> {
  return new Promise((resolve) => {
    const start = performance.now();
    const workerSrc = `
      "use strict";
      const logs = [];
      let assertionsPassed = 0;
      let assertionsFailed = 0;
      const fmt = (a) => {
        if (a === null) return "null";
        if (a === undefined) return "undefined";
        if (typeof a === "object") {
          try { return JSON.stringify(a, null, 2); } catch { return String(a); }
        }
        return String(a);
      };
      const push = (level, args) => {
        if (logs.length < 250) {
          logs.push({ level, text: args.map(fmt).join(" ") });
        }
      };
      const mockConsole = {
        log: (...args) => push("log", args),
        info: (...args) => push("info", args),
        warn: (...args) => push("warn", args),
        error: (...args) => push("error", args),
        assert: (cond, ...args) => {
          if (!cond) {
            assertionsFailed++;
            push("error", ["Assertion failed:", ...(args.length ? args : ["assertion failed"])]);
          } else {
            assertionsPassed++;
            push("info", ["✓ Assertion passed:", ...args]);
          }
        },
      };
      const exports = {};
      const module = { exports };
      const require = (id) => {
        if (id === "assert" || id === "node:assert") {
          const a = (cond, msg) => mockConsole.assert(Boolean(cond), msg || "assert");
          a.strictEqual = (actual, expected, msg) => mockConsole.assert(Object.is(actual, expected), msg || (fmt(actual) + " === " + fmt(expected)));
          a.deepStrictEqual = (actual, expected, msg) => mockConsole.assert(JSON.stringify(actual) === JSON.stringify(expected), msg || "deepStrictEqual");
          a.ok = (cond, msg) => mockConsole.assert(Boolean(cond), msg || "ok");
          return a;
        }
        return {};
      };
      self.onmessage = async (ev) => {
        const AsyncFn = Object.getPrototypeOf(async function () {}).constructor;
        try {
          const fn = new AsyncFn("console", "exports", "module", "require", ev.data.code);
          const ret = await fn(mockConsole, exports, module, require);
          if (ret !== undefined) {
            logs.push({ level: "return", text: "↪ " + fmt(ret) });
          }
          self.postMessage({ ok: true, logs, assertionsPassed, assertionsFailed, error: null });
        } catch (err) {
          const message = err && err.message ? ((err.name || "Error") + ": " + err.message) : String(err);
          self.postMessage({ ok: false, logs, assertionsPassed, assertionsFailed, error: message });
        }
      };
    `;

    let worker: Worker | null = null;
    let blobUrl = "";
    let settled = false;

    const finish = (res: SandboxRunResult) => {
      if (settled) return;
      settled = true;
      clearTimeout(timer);
      try {
        worker?.terminate();
      } catch {
        // Ignore terminate errors
      }
      if (blobUrl) {
        try {
          URL.revokeObjectURL(blobUrl);
        } catch {
          // Ignore
        }
      }
      resolve(res);
    };

    const timer = setTimeout(() => {
      finish({
        logs: [],
        durationMs: Math.round((performance.now() - start) * 10) / 10,
        error: "Execution timed out (4.5s worker guard — possible infinite loop)",
        assertionsPassed: 0,
        assertionsFailed: 0,
        compiledOk: true,
      });
    }, timeoutMs);

    try {
      blobUrl = URL.createObjectURL(new Blob([workerSrc], { type: "application/javascript" }));
      worker = new Worker(blobUrl);
      worker.onmessage = (ev: MessageEvent<{
        logs?: RunLog[];
        error?: string | null;
        assertionsPassed?: number;
        assertionsFailed?: number;
      }>) => {
        finish({
          logs: ev.data?.logs || [],
          durationMs: Math.round((performance.now() - start) * 10) / 10,
          error: ev.data?.error ?? null,
          assertionsPassed: ev.data?.assertionsPassed ?? 0,
          assertionsFailed: ev.data?.assertionsFailed ?? 0,
          compiledOk: true,
        });
      };
      worker.onerror = (errEv) => {
        finish({
          logs: [],
          durationMs: Math.round((performance.now() - start) * 10) / 10,
          error: errEv.message || "Worker runtime error",
          assertionsPassed: 0,
          assertionsFailed: 0,
          compiledOk: true,
        });
      };
      worker.postMessage({ code: jsCode });
    } catch {
      clearTimeout(timer);
      if (blobUrl) URL.revokeObjectURL(blobUrl);
      // Main-thread fallback only if Worker construction is blocked
      void (async () => {
        const logs: RunLog[] = [];
        let error: string | null = null;
        let assertionsPassed = 0;
        let assertionsFailed = 0;
        const formatArg = (a: unknown): string => {
          if (a === null) return "null";
          if (a === undefined) return "undefined";
          if (typeof a === "object") {
            try { return JSON.stringify(a, null, 2); } catch { return String(a); }
          }
          return String(a);
        };
        const pushLog = (level: RunLog["level"], args: unknown[]) =>
          logs.push({ level, text: args.map(formatArg).join(" ") });
        const mockConsole = {
          log: (...args: unknown[]) => pushLog("log", args),
          info: (...args: unknown[]) => pushLog("info", args),
          warn: (...args: unknown[]) => pushLog("warn", args),
          error: (...args: unknown[]) => pushLog("error", args),
          assert: (condition: boolean, ...args: unknown[]) => {
            if (!condition) {
              assertionsFailed++;
              pushLog("error", ["Assertion failed:", ...(args.length ? args : ["assertion failed"])]);
            } else {
              assertionsPassed++;
              pushLog("info", ["✓ Assertion passed:", ...args]);
            }
          },
        };
        try {
          const runner = new AsyncFunctionCtor("console", `"use strict";\n${jsCode}`);
          const returned = await runner(mockConsole);
          if (returned !== undefined) {
            logs.push({ level: "return", text: `↪ ${formatArg(returned)}` });
          }
        } catch (err) {
          error = err instanceof Error ? `${err.name}: ${err.message}` : String(err);
        }
        resolve({
          logs,
          durationMs: Math.round((performance.now() - start) * 10) / 10,
          error,
          assertionsPassed,
          assertionsFailed,
          compiledOk: true,
        });
      })();
    }
  });
}

async function runCodeInSandbox(
  code: string,
  lang = "ts"
): Promise<SandboxRunResult> {
  const start = performance.now();
  let transpiledJs: string | null = null;

  try {
    const checkRes = await fetch("/api/opus/check-code", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ code, lang }),
    });
    if (checkRes.ok) {
      const checkJson = (await checkRes.json()) as {
        ok?: boolean;
        js?: string;
        error?: string;
      };
      if (checkJson.ok === false) {
        return {
          logs: [],
          durationMs: Math.round((performance.now() - start) * 10) / 10,
          error: checkJson.error || "TypeScript/JavaScript syntax error.",
          assertionsPassed: 0,
          assertionsFailed: 0,
          compiledOk: false,
        };
      }
      if (checkJson.js) {
        transpiledJs = checkJson.js;
      }
    }
  } catch {
    // Offline fallback below
  }

  const executableJs = transpiledJs ?? cleanTsForEval(code);
  return await runJsInIsolatedWorker(executableJs);
}

async function runPythonInSandbox(code: string): Promise<SandboxRunResult> {
  const start = performance.now();
  try {
    const res = await fetch("/api/opus/run-python", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ code }),
    });
    const json = (await res.json().catch(() => ({}))) as {
      ok?: boolean;
      output?: string;
      summary?: string;
      error?: string;
      durationMs?: number;
    };
    if (!res.ok) {
      return {
        logs: [],
        durationMs: json.durationMs ?? Math.round(performance.now() - start),
        error: json.error || `Python execution failed (${res.status})`,
        assertionsPassed: 0,
        assertionsFailed: 0,
      };
    }
    const outputText = (json.output || "").trim();
    const logs: RunLog[] = outputText
      ? [{ level: json.ok ? "log" : "error", text: outputText }]
      : [];
    return {
      logs,
      durationMs: json.durationMs ?? Math.round(performance.now() - start),
      error: json.ok ? null : json.error || outputText || "Python execution error",
      assertionsPassed: 0,
      assertionsFailed: json.ok ? 0 : 1,
      compiledOk: json.ok,
    };
  } catch (err) {
    return {
      logs: [],
      durationMs: Math.round(performance.now() - start),
      error: err instanceof Error ? err.message : "Failed to run Python sandbox.",
      assertionsPassed: 0,
      assertionsFailed: 0,
    };
  }
}

type TokenKind = "plain" | "comment" | "string" | "keyword" | "type" | "number" | "fn";

const CODE_KEYWORDS = new Set([
  "import", "from", "export", "default", "as", "type", "interface", "enum", "class", "extends",
  "implements", "function", "const", "let", "var", "return", "if", "else", "for", "while", "do",
  "switch", "case", "break", "continue", "try", "catch", "finally", "throw", "new", "async",
  "await", "yield", "in", "of", "typeof", "keyof", "instanceof", "void", "delete", "public",
  "private", "protected", "readonly", "override", "abstract", "static",
  // Python / Go / Rust / SQL
  "def", "lambda", "with", "pass", "raise", "except", "elif", "and", "or", "not", "is", "global",
  "nonlocal", "assert", "fn", "pub", "mut", "struct", "impl", "trait", "match", "use", "mod",
  "func", "package", "go", "defer", "chan", "select", "SELECT", "FROM", "WHERE", "JOIN", "LEFT",
  "RIGHT", "INNER", "ON", "GROUP", "BY", "ORDER", "LIMIT", "INSERT", "INTO", "VALUES", "UPDATE",
  "SET", "DELETE", "CREATE", "TABLE", "INDEX", "PRIMARY", "KEY", "REFERENCES", "NOT", "NULL",
  "AND", "OR", "AS", "DISTINCT", "COUNT", "RETURNING",
]);

const CODE_LITERALS = new Set([
  "true", "false", "null", "undefined", "NaN", "Infinity", "True", "False", "None", "self", "this", "super",
]);

const CODE_BUILTINS = new Set([
  "string", "number", "boolean", "unknown", "never", "any", "object", "symbol", "bigint",
  "Promise", "Record", "Partial", "Required", "Readonly", "Pick", "Omit", "Array", "Map", "Set",
  "Error", "TypeError", "AbortController", "Response", "Request", "URL", "Date", "JSON", "Math",
  "console", "React", "useState", "useEffect", "useMemo", "useCallback", "useRef",
  "str", "int", "float", "bool", "list", "dict", "tuple", "set", "Optional", "Union", "Any", "Callable",
]);

const TOKEN_COLORS: Record<TokenKind, string> = {
  plain: "text-[#e6edf3]",
  comment: "text-[#7d8590] italic",
  string: "text-[#a5d6ff]",
  keyword: "text-[#ff7b72]",
  type: "text-[#79c0ff]",
  number: "text-[#ffa657]",
  fn: "text-[#d2a8ff]",
};

function renderHighlightedLine(line: string, lang: string): ReactNode {
  if (!line) return "\n";
  const isHashCommentLang = /^(py|python|sh|bash|zsh|yml|yaml|rb|ruby|toml|dockerfile)$/i.test(lang);
  const isSql = /^sql$/i.test(lang);

  const tokens: Array<{ kind: TokenKind; text: string }> = [];
  let i = 0;
  const n = line.length;

  while (i < n) {
    const ch = line[i];
    const two = line.slice(i, i + 2);

    if ((two === "//" && !isHashCommentLang) || (ch === "#" && isHashCommentLang) || (two === "--" && isSql)) {
      tokens.push({ kind: "comment", text: line.slice(i) });
      break;
    }

    if (two === "/*") {
      const end = line.indexOf("*/", i + 2);
      const sliceEnd = end === -1 ? n : end + 2;
      tokens.push({ kind: "comment", text: line.slice(i, sliceEnd) });
      i = sliceEnd;
      continue;
    }

    if (ch === '"' || ch === "'" || ch === "`") {
      let j = i + 1;
      while (j < n) {
        if (line[j] === "\\" && j + 1 < n) {
          j += 2;
          continue;
        }
        if (line[j] === ch) {
          j++;
          break;
        }
        j++;
      }
      tokens.push({ kind: "string", text: line.slice(i, j) });
      i = j;
      continue;
    }

    if (/[0-9]/.test(ch) && (i === 0 || !/[A-Za-z0-9_$]/.test(line[i - 1]))) {
      let j = i + 1;
      while (j < n && /[0-9a-fA-FxXbBoO_.]/.test(line[j])) j++;
      tokens.push({ kind: "number", text: line.slice(i, j) });
      i = j;
      continue;
    }

    if (/[A-Za-z_$]/.test(ch)) {
      let j = i + 1;
      while (j < n && /[A-Za-z0-9_$]/.test(line[j])) j++;
      const word = line.slice(i, j);
      const nextCh = line[j];
      if (CODE_KEYWORDS.has(word)) {
        tokens.push({ kind: "keyword", text: word });
      } else if (CODE_LITERALS.has(word)) {
        tokens.push({ kind: "number", text: word });
      } else if (CODE_BUILTINS.has(word) || (/^[A-Z][A-Za-z0-9_]*$/.test(word) && nextCh !== "(")) {
        tokens.push({ kind: "type", text: word });
      } else if (nextCh === "(") {
        tokens.push({ kind: "fn", text: word });
      } else {
        tokens.push({ kind: "plain", text: word });
      }
      i = j;
      continue;
    }

    let j = i + 1;
    while (
      j < n &&
      !/[A-Za-z0-9_$"'`#/]/.test(line[j]) &&
      !(isSql && line[j] === "-")
    ) {
      j++;
    }
    tokens.push({ kind: "plain", text: line.slice(i, j) });
    i = j;
  }

  return tokens.map((tok, idx) =>
    tok.kind === "plain" ? (
      tok.text
    ) : (
      <span key={idx} className={TOKEN_COLORS[tok.kind]}>
        {tok.text}
      </span>
    )
  );
}

function buildSandboxedWebPreviewHtml(
  lang: string,
  code: string,
  bundle?: { htmlParts: string[]; cssParts: string[]; jsParts: string[] }
): string {
  const cleanLang = lang.toLowerCase();
  const cssBlock =
    bundle?.cssParts.length
      ? `<style>\n${bundle.cssParts.join("\n\n")}\n</style>`
      : cleanLang === "css"
      ? `<style>\n${code}\n</style>`
      : "";
  const jsBlock =
    bundle?.jsParts.length
      ? `<script>\n${bundle.jsParts.join("\n\n")}\n<\/script>`
      : /^(js|javascript)$/.test(cleanLang)
      ? `<script>\n${code}\n<\/script>`
      : "";

  const htmlSource =
    /^(html|htm)$/.test(cleanLang)
      ? code
      : bundle?.htmlParts.length
      ? bundle.htmlParts.join("\n")
      : `<div id="app" style="font-family: system-ui, -apple-system, sans-serif; padding: 24px;">\n  <h3>Live Sandbox Output</h3>\n  <p style="color:#64748b;font-size:14px;">Running ${cleanLang.toUpperCase()} preview.</p>\n</div>`;

  if (/<!doctype html|<html[\s>]/i.test(htmlSource)) {
    let doc = htmlSource;
    if (cssBlock && !htmlSource.includes(bundle?.cssParts[0] || "__none__")) {
      doc = /<\/head>/i.test(doc)
        ? doc.replace(/<\/head>/i, `${cssBlock}\n</head>`)
        : `${cssBlock}\n${doc}`;
    }
    if (jsBlock && !htmlSource.includes(bundle?.jsParts[0] || "__none__")) {
      doc = /<\/body>/i.test(doc)
        ? doc.replace(/<\/body>/i, `${jsBlock}\n</body>`)
        : `${doc}\n${jsBlock}`;
    }
    return doc;
  }

  return `<!DOCTYPE html>
<html lang="en">
<head>
<meta charset="UTF-8" />
<meta name="viewport" content="width=device-width, initial-scale=1.0" />
<title>Opus Live Preview</title>
<style>
  *, *::before, *::after { box-sizing: border-box; }
  body { margin: 0; font-family: -apple-system, BlinkMacSystemFont, "Segoe UI", sans-serif; background: #ffffff; color: #0f172a; }
</style>
${cssBlock}
</head>
<body>
${htmlSource}
${jsBlock}
</body>
</html>`;
}

function detectBlockFilename(code: string, lang = ""): string {
  const cleanLang = lang.toLowerCase();
  const ext = EXT_MAP[cleanLang] || "txt";
  const mComment = code.match(
    /^\s*(?:\/\/|\/\*|#|<!--|--)\s*(?:filename|file|path):\s*([a-zA-Z0-9_\-./]+)/i
  );
  if (mComment) return mComment[1].trim();
  const mClass = code.match(/\bclass\s+([A-Z][a-zA-Z0-9_]*)/);
  if (mClass) return `${mClass[1]}.${ext}`;
  const mFn = code.match(/\b(?:function|const|def)\s+([a-zA-Z0-9_]+)/);
  if (mFn) return `${mFn[1]}.${ext}`;
  return `opus-code.${ext}`;
}

function CodeBlock({
  domId,
  lang,
  code,
  closed,
  webBundle,
  onPromptAction,
  onOpenArtifact,
}: {
  domId?: string;
  lang?: string;
  code: string;
  closed?: boolean;
  webBundle?: { htmlParts: string[]; cssParts: string[]; jsParts: string[] };
  onPromptAction?: (prompt: string, overrideMode?: FlameMode) => void;
  onOpenArtifact?: (artifact: ArtifactItem) => void;
}) {
  const [copied, setCopied] = useState(false);
  const [wrapped, setWrapped] = useState(false);
  const [showLines, setShowLines] = useState(true);
  const [inlinePreviewOpen, setInlinePreviewOpen] = useState(false);
  const [runOutput, setRunOutput] = useState<SandboxRunResult | null>(null);
  const [running, setRunning] = useState(false);
  const [consoleOpen, setConsoleOpen] = useState(false);

  const cleanLang = (lang || "").toLowerCase();
  const isDiff = cleanLang === "diff" || cleanLang === "patch";
  const isDocLike =
    Boolean(closed) && /^(md|markdown|txt|text|html?|csv|)$/i.test(cleanLang);
  const isRunnableJsTs =
    Boolean(closed) && /^(js|javascript|ts|typescript|tsx|jsx|mjs|cjs)$/i.test(cleanLang);
  const isRunnablePy =
    Boolean(closed) && /^(py|python)$/i.test(cleanLang);
  const isWebPreviewable =
    Boolean(closed) &&
    (/^(html|htm|css|js|javascript|svg|jsx|tsx)$/i.test(cleanLang) ||
      Boolean(webBundle && webBundle.htmlParts.length > 0 && /^(css|js|javascript)$/i.test(cleanLang)));
  const lines = useMemo(() => (code ? code.split("\n") : []), [code]);
  const lineCount = lines.length;

  const detectedFilename = useMemo(
    () => detectBlockFilename(code, cleanLang),
    [code, cleanLang]
  );

  const handleCopy = () => {
    void copyText(code).then((ok) => {
      if (!ok) return;
      setCopied(true);
      setTimeout(() => setCopied(false), 1200);
    });
  };

  const handleRun = async () => {
    setRunning(true);
    setConsoleOpen(true);
    const res = isRunnablePy
      ? await runPythonInSandbox(code)
      : await runCodeInSandbox(code, cleanLang);
    setRunOutput(res);
    setRunning(false);
  };

  return (
    <div
      id={domId}
      className="opus-code-glass my-3 overflow-hidden rounded-2xl"
    >
      <div className="opus-code-header-glass flex items-center justify-between gap-4 px-3.5 py-2 text-xs text-[#c5cedf]">
        <div className="flex items-center gap-2 truncate">
          <span className="flame-mono uppercase tracking-wide font-semibold text-white/95">
            {cleanLang || "code"}
          </span>
          <span aria-hidden="true" className="text-white/30">·</span>
          <span className="inline-flex items-center gap-1 font-mono text-[#d8e0ef] truncate">
            <FileCode className="h-3.5 w-3.5 text-sky-400 shrink-0" />
            <span className="truncate">{detectedFilename}</span>
          </span>
          <span aria-hidden="true" className="text-white/30">·</span>
          <span className="flame-mono text-[#9ba7bd] shrink-0">
            {closed ? `${lineCount} lines` : `Writing… ${lineCount} lines`}
          </span>
        </div>
        <div className="flex items-center gap-2 shrink-0">
          <button
            type="button"
            onClick={() => setShowLines((s) => !s)}
            className="hidden sm:inline-flex items-center whitespace-nowrap text-[#9d978d] hover:text-white transition-colors"
            title="Toggle line numbers"
          >
            {showLines ? "# On" : "# Off"}
          </button>
          <button
            type="button"
            onClick={() => setWrapped((w) => !w)}
            className="hidden sm:inline-flex items-center whitespace-nowrap text-[#d8d2c8] hover:text-white transition-colors"
          >
            {wrapped ? "No wrap" : "Wrap"}
          </button>
          {isDocLike && (
            <button
              type="button"
              onClick={() =>
                exportDocumentToPdf({
                  title: "opusAi Document",
                  content: code,
                  isHtml: cleanLang === "html" || cleanLang === "htm",
                  includeHeader: false,
                  filename: detectedFilename.replace(/\.[^.]+$/, "") || "opus-document",
                })
              }
              className="inline-flex items-center gap-1 whitespace-nowrap text-[#d8d2c8] hover:text-white transition-colors"
            >
              <FileDown className="h-3.5 w-3.5" />
              PDF
            </button>
          )}
          {code.length > 0 && (
            <button
              type="button"
              title={`Download ${detectedFilename}`}
              onClick={() =>
                downloadText(detectedFilename, code, "text/plain;charset=utf-8")
              }
              className="inline-flex items-center gap-1.5 whitespace-nowrap text-[#d8d2c8] hover:text-white transition-colors"
            >
              <Download className="h-3.5 w-3.5" />
              Download
            </button>
          )}
          <button
            type="button"
            onClick={handleCopy}
            className="inline-flex items-center gap-1.5 whitespace-nowrap text-[#d8d2c8] hover:text-white transition-colors"
          >
            {copied ? <Check className="h-3.5 w-3.5" /> : <Copy className="h-3.5 w-3.5" />}
            {copied ? "Copied" : "Copy"}
          </button>
        </div>
      </div>

      <div className="flame-mono m-0 overflow-x-auto py-3 text-[13px] leading-[1.6]">
        {lines.map((lineText, lineIdx) => {
          let rowClass = "flex px-3.5";
          if (isDiff) {
            if (lineText.startsWith("+") && !lineText.startsWith("+++")) {
              rowClass = "flex px-3.5 bg-emerald-500/15 text-emerald-300";
            } else if (lineText.startsWith("-") && !lineText.startsWith("---")) {
              rowClass = "flex px-3.5 bg-rose-500/15 text-rose-300";
            } else if (lineText.startsWith("@@")) {
              rowClass = "flex px-3.5 bg-sky-500/12 text-sky-300";
            } else if (
              lineText.startsWith("diff ") ||
              lineText.startsWith("---") ||
              lineText.startsWith("+++")
            ) {
              rowClass = "flex px-3.5 text-[#9d978d] font-semibold";
            }
          }
          return (
            <div key={lineIdx} className={rowClass}>
              {showLines && (
                <span
                  aria-hidden="true"
                  className="select-none w-9 pr-3 text-right text-[11px] leading-[1.75] text-[#606775] tabular-nums shrink-0"
                >
                  {lineIdx + 1}
                </span>
              )}
              <span
                className={`min-w-0 flex-1 ${
                  wrapped ? "whitespace-pre-wrap break-words" : "whitespace-pre"
                }`}
              >
                {isDiff ? lineText || " " : renderHighlightedLine(lineText, cleanLang)}
              </span>
            </div>
          );
        })}
      </div>

      {closed && (
        <div className="opus-code-footer-glass flex flex-wrap items-center gap-1.5 px-3 py-2 text-xs">
          {(isRunnableJsTs || isRunnablePy) && (
            <button
              type="button"
              onClick={() => void handleRun()}
              disabled={running}
              className="inline-flex items-center gap-1.5 rounded-lg border border-emerald-500/35 bg-emerald-500/15 px-2.5 py-1 font-semibold text-emerald-300 hover:bg-emerald-500/25 transition-colors whitespace-nowrap"
            >
              {running ? (
                <Loader2 className="h-3 w-3 animate-spin" />
              ) : (
                <Play className="h-3 w-3 fill-current" />
              )}
              <span>
                {running
                  ? isRunnablePy
                    ? "Running Python…"
                    : "Running…"
                  : isRunnablePy
                  ? "Run Python"
                  : "Run Code"}
              </span>
            </button>
          )}

          {isWebPreviewable && (
            <>
              <button
                type="button"
                onClick={() => setInlinePreviewOpen((o) => !o)}
                className="inline-flex items-center gap-1.5 rounded-lg border border-sky-400/35 bg-sky-500/15 px-2.5 py-1 font-medium text-sky-200 hover:bg-sky-500/25 transition-colors whitespace-nowrap"
              >
                <Eye className="h-3 w-3" />
                <span>{inlinePreviewOpen ? "Hide Preview" : "Sandboxed Preview"}</span>
              </button>
              {onOpenArtifact && (
                <button
                  type="button"
                  onClick={() => {
                    const bundled =
                      cleanLang === "svg"
                        ? code
                        : buildSandboxedWebPreviewHtml(cleanLang, code, webBundle);
                    onOpenArtifact({
                      id: `code-art-${Date.now()}`,
                      kind: cleanLang === "svg" ? "svg" : "html",
                      title: detectedFilename,
                      content: bundled,
                      language: cleanLang === "svg" ? "svg" : "html",
                      closed: true,
                    });
                  }}
                  className="inline-flex items-center gap-1.5 rounded-lg border border-(--accent)/35 bg-(--accent)/15 px-2.5 py-1 font-medium text-(--accent) hover:bg-(--accent)/25 transition-colors whitespace-nowrap"
                >
                  <Layers className="h-3 w-3" />
                  <span>Open Workspace</span>
                </button>
              )}
            </>
          )}

          {onPromptAction && (
            <>
              <button
                type="button"
                onClick={() =>
                  onPromptAction(
                    `Audit this code thoroughly as a principal engineer. List every bug, race condition, memory leak, unhandled rejection, null trap, or security flaw in a severity table, then provide complete corrected drop-in code + a regression test:\n\n\`\`\`${cleanLang}\n${code}\n\`\`\``,
                    "review"
                  )
                }
                title="Find hidden bugs and race conditions"
                className="inline-flex items-center gap-1.5 rounded-lg border border-white/10 bg-white/5 px-2.5 py-1 text-[#d8d2c8] hover:bg-white/10 hover:text-white transition-colors whitespace-nowrap"
              >
                <Bug className="h-3 w-3 text-amber-400" />
                <span>Find Bugs</span>
              </button>

              <button
                type="button"
                onClick={() =>
                  onPromptAction(
                    `Generate a complete, executable unit test suite with boundary and edge-case assertions for this code:\n\n\`\`\`${cleanLang}\n${code}\n\`\`\``,
                    "code"
                  )
                }
                title="Generate runnable unit test suite"
                className="inline-flex items-center gap-1.5 rounded-lg border border-white/10 bg-white/5 px-2.5 py-1 text-[#d8d2c8] hover:bg-white/10 hover:text-white transition-colors whitespace-nowrap"
              >
                <FlaskConical className="h-3 w-3 text-cyan-400" />
                <span>Unit Tests</span>
              </button>

              <button
                type="button"
                onClick={() =>
                  onPromptAction(
                    `Optimize this code for execution speed and memory efficiency while strictly preserving behavior. Provide Big-O complexity analysis:\n\n\`\`\`${cleanLang}\n${code}\n\`\`\``,
                    "code"
                  )
                }
                title="Optimize performance and Big-O complexity"
                className="inline-flex items-center gap-1.5 rounded-lg border border-white/10 bg-white/5 px-2.5 py-1 text-[#d8d2c8] hover:bg-white/10 hover:text-white transition-colors whitespace-nowrap"
              >
                <Sparkles className="h-3 w-3 text-yellow-300" />
                <span>Optimize</span>
              </button>

              <button
                type="button"
                onClick={() =>
                  onPromptAction(
                    `Explain this code step-by-step with architectural rationale, invariants, and Big-O complexity:\n\n\`\`\`${cleanLang}\n${code}\n\`\`\``,
                    "code"
                  )
                }
                title="Explain code logic and complexity"
                className="inline-flex items-center gap-1.5 rounded-lg border border-white/10 bg-white/5 px-2.5 py-1 text-[#d8d2c8] hover:bg-white/10 hover:text-white transition-colors whitespace-nowrap"
              >
                <HelpCircle className="h-3 w-3 text-violet-400" />
                <span>Explain</span>
              </button>
            </>
          )}

          {runOutput && (
            <button
              type="button"
              onClick={() => setConsoleOpen((o) => !o)}
              className="ml-auto inline-flex items-center gap-1 text-[11px] text-[#9d978d] hover:text-white transition-colors"
            >
              <Terminal className="h-3 w-3" />
              <span>Console</span>
              {consoleOpen ? <ChevronUp className="h-3 w-3" /> : <ChevronDown className="h-3 w-3" />}
            </button>
          )}
        </div>
      )}

      {runOutput && consoleOpen && (
        <div className="border-t border-white/12 bg-black/35 backdrop-blur-md p-3 text-xs font-mono">
          <div className="mb-2 flex items-center justify-between border-b border-white/10 pb-1.5 text-[11px]">
            <div className="flex flex-wrap items-center gap-2">
              <Terminal className="h-3.5 w-3.5 text-[#8e887e]" />
              <span className="font-semibold text-[#ece8e1]">Console Output</span>
              <span className="text-[#8e887e]">· {runOutput.durationMs}ms</span>
              {runOutput.assertionsPassed + runOutput.assertionsFailed > 0 && (
                <span className="text-emerald-300">
                  · {runOutput.assertionsPassed}/{runOutput.assertionsPassed + runOutput.assertionsFailed} checks passed
                </span>
              )}
              {runOutput.error || runOutput.assertionsFailed > 0 ? (
                <span className="text-rose-300 font-sans font-medium">
                  · Failed
                </span>
              ) : (
                <span className="text-emerald-300 font-sans font-medium">
                  · Passed
                </span>
              )}
            </div>
            <button
              type="button"
              onClick={() => setRunOutput(null)}
              className="text-[#8e887e] hover:text-white transition-colors"
            >
              Clear
            </button>
          </div>

          {runOutput.logs.length === 0 && !runOutput.error && (
            <div className="py-1 text-[#8e887e] italic">
              (Code executed with 0 console logs and no return value)
            </div>
          )}

          {runOutput.logs.map((log, lIdx) => (
            <div key={lIdx} className="flex items-start gap-2 py-0.5 whitespace-pre-wrap break-words">
              <span
                className={`rounded px-1 text-[9px] font-bold uppercase shrink-0 font-sans ${
                  log.level === "error"
                    ? "bg-rose-500/25 text-rose-300"
                    : log.level === "warn"
                    ? "bg-amber-500/25 text-amber-300"
                    : log.level === "return"
                    ? "bg-indigo-500/25 text-indigo-300"
                    : "bg-white/10 text-slate-300"
                }`}
              >
                {log.level}
              </span>
              <span
                className={
                  log.level === "error"
                    ? "text-rose-300"
                    : log.level === "return"
                    ? "text-indigo-200"
                    : "text-[#d8d2c8]"
                }
              >
                {log.text}
              </span>
            </div>
          ))}

          {runOutput.error && (
            <div className="mt-2 rounded-lg border border-rose-500/30 bg-rose-500/10 p-2.5 text-rose-300">
              <div className="font-semibold flex items-center gap-1.5 font-sans">
                <Bug className="h-3.5 w-3.5" />
                <span>
                  {runOutput.compiledOk === false
                    ? "Syntax / Compiler Diagnostic"
                    : isRunnablePy
                    ? "Python Execution Error"
                    : "Runtime Exception"}
                </span>
              </div>
              <div className="mt-1 text-[11px] whitespace-pre-wrap font-mono">
                {runOutput.error}
              </div>
              {onPromptAction && (
                <button
                  type="button"
                  onClick={() =>
                    onPromptAction(
                      `Fix this runtime error in the code and add a regression check:\n\nError: ${runOutput.error}\n\n\`\`\`${cleanLang}\n${code}\n\`\`\``,
                      "code"
                    )
                  }
                  className="mt-2 inline-flex items-center gap-1.5 rounded-md bg-rose-500 px-2.5 py-1 text-xs font-semibold text-white hover:bg-rose-600 transition-colors font-sans"
                >
                  <Wrench className="h-3 w-3" />
                  <span>Fix with Opus</span>
                </button>
              )}
            </div>
          )}
        </div>
      )}

      {inlinePreviewOpen && isWebPreviewable && (
        <div className="border-t border-white/10 bg-white">
          <iframe
            title={`Sandboxed preview: ${detectedFilename}`}
            sandbox="allow-scripts allow-forms allow-modals allow-popups allow-downloads"
            srcDoc={buildSandboxedWebPreviewHtml(cleanLang, code, webBundle)}
            className="block h-[360px] w-full border-0 bg-white"
          />
        </div>
      )}
    </div>
  );
}

function CodeExecutionPanel({
  blocks,
}: {
  blocks?: CodeExecutionBlock[];
}) {
  const [copiedId, setCopiedId] = useState<string | null>(null);
  if (!blocks || blocks.length === 0) return null;

  return (
    <div className="my-3 space-y-2.5">
      {blocks.map((block, idx) => {
        const ext = block.language === "python" ? "py" : EXT_MAP[block.language] || "py";
        const filename = `opus-exec-${idx + 1}.${ext}`;
        const ok = !block.outcome || block.outcome === "OUTCOME_OK";
        return (
          <div
            key={block.id || idx}
            className="opus-code-glass overflow-hidden rounded-2xl"
          >
            <div className="opus-code-header-glass flex items-center justify-between gap-3 px-3.5 py-2 text-xs text-[#c5cedf]">
              <div className="flex items-center gap-2 min-w-0">
                <Terminal className="h-3.5 w-3.5 text-emerald-400 shrink-0" />
                <span className="font-semibold text-white/90 truncate">
                  Gemini Python Sandbox
                </span>
                {block.outcome && (
                  <span
                    className={`font-medium ${
                      ok ? "text-emerald-300" : "text-rose-300"
                    }`}
                  >
                    · {ok ? "Executed OK" : block.outcome}
                  </span>
                )}
              </div>
              <div className="flex items-center gap-2.5 shrink-0">
                <button
                  type="button"
                  onClick={() => downloadText(filename, block.code, "text/plain;charset=utf-8")}
                  className="inline-flex items-center gap-1 text-[#d8d2c8] hover:text-white transition-colors"
                >
                  <Download className="h-3.5 w-3.5" />
                  Download
                </button>
                <button
                  type="button"
                  onClick={() => {
                    void copyText(block.code).then((copied) => {
                      if (!copied) return;
                      setCopiedId(block.id);
                      setTimeout(() => setCopiedId(null), 1200);
                    });
                  }}
                  className="inline-flex items-center gap-1 text-[#d8d2c8] hover:text-white transition-colors"
                >
                  {copiedId === block.id ? <Check className="h-3.5 w-3.5" /> : <Copy className="h-3.5 w-3.5" />}
                  {copiedId === block.id ? "Copied" : "Copy"}
                </button>
              </div>
            </div>
            <pre className="flame-mono m-0 overflow-x-auto p-3.5 text-[13px] leading-relaxed">
              <code>{block.code}</code>
            </pre>
            {block.output !== undefined && block.output !== "" && (
              <div className="opus-code-footer-glass px-3.5 py-2.5 text-xs">
                <div className="mb-1 text-[11px] font-semibold uppercase tracking-wide text-[#8e887e]">
                  Execution Output
                </div>
                <pre className="flame-mono m-0 overflow-x-auto whitespace-pre-wrap break-words text-[12px] text-emerald-200">
                  {block.output}
                </pre>
              </div>
            )}
          </div>
        );
      })}
    </div>
  );
}

function GeneratedVideoCard({
  video,
  onRetry,
}: {
  video?: GeneratedVideoData;
  onRetry?: () => void;
}) {
  if (!video) return null;

  if (video.status === "generating") {
    return (
      <div className="flame-glass my-3 rounded-[22px] border border-(--hairline) p-4 space-y-2.5">
        <div className="flex items-center gap-2.5">
          <Loader2 className="h-4 w-4 animate-spin text-(--accent) shrink-0" />
          <div className="min-w-0 flex-1">
            <div className="text-sm font-semibold text-(--ink)">
              Generating MP4 video with Veo (Omni Flash)…
            </div>
            <div className="text-xs text-(--muted)">
              {video.statusMessage || "Rendering frames and encoding 720p MP4"} · {video.aspectRatio || "16:9"} · {video.duration || "8s"}
            </div>
          </div>
        </div>
        <div className="h-1.5 w-full overflow-hidden rounded-full bg-(--field)">
          <div className="h-full w-2/3 animate-pulse rounded-full bg-(--accent)" />
        </div>
        <div className="text-xs text-(--muted) truncate">
          Prompt: {video.prompt}
        </div>
      </div>
    );
  }

  if (video.status === "failed") {
    const label =
      video.errorType === "quota"
        ? "Quota / Rate Limit"
        : video.errorType === "auth"
        ? "Paid API Key Required"
        : video.errorType === "safety"
        ? "Safety Filter Block"
        : video.errorType === "timeout"
        ? "Generation Timed Out"
        : "Video Generation Error";

    return (
      <div className="flame-glass my-3 rounded-[22px] border border-rose-500/35 bg-rose-500/5 p-4 space-y-2.5">
        <div className="flex items-start gap-2.5">
          <AlertTriangle className="mt-0.5 h-4 w-4 text-rose-500 shrink-0" />
          <div className="min-w-0 flex-1 space-y-1">
            <div className="text-sm font-semibold text-(--ink)">{label}</div>
            <p className="text-xs leading-relaxed text-(--muted)">
              {video.error || "Unable to generate video."}
            </p>
          </div>
        </div>
        {onRetry && (
          <div className="flex items-center gap-2 pt-0.5">
            <button
              type="button"
              onClick={onRetry}
              className="inline-flex items-center gap-1.5 rounded-full bg-(--accent) px-3.5 py-1.5 text-xs font-semibold text-(--accent-ink) hover:opacity-90 transition-opacity"
            >
              <RotateCcw className="h-3.5 w-3.5" />
              Retry Video
            </button>
          </div>
        )}
      </div>
    );
  }

  return (
    <div className="flame-glass my-3 rounded-[22px] border border-(--hairline) p-3 space-y-2.5">
      <div className="overflow-hidden rounded-[16px] bg-black">
        <video
          src={video.videoUrl}
          controls
          playsInline
          preload="metadata"
          className="block max-h-[440px] w-full object-contain mx-auto"
        />
      </div>
      <div className="flex flex-wrap items-center justify-between gap-2 px-1">
        <div className="flex items-center gap-2 min-w-0 text-xs text-(--muted)">
          <Film className="h-3.5 w-3.5 text-(--accent) shrink-0" />
          <span className="truncate">{video.prompt}</span>
        </div>
        {video.videoUrl && (
          <a
            href={`${video.videoUrl}?download=1`}
            download="opus-video.mp4"
            className="inline-flex items-center gap-1.5 rounded-full bg-(--accent) px-3.5 py-1.5 text-xs font-semibold text-(--accent-ink) hover:opacity-90 transition-opacity whitespace-nowrap shrink-0"
          >
            <Download className="h-3.5 w-3.5" />
            Download MP4
          </a>
        )}
      </div>
    </div>
  );
}

function EditedImageCard({
  patch,
  closed,
  referenceImgUrl,
  onOpenEditor,
}: {
  patch: Record<string, unknown>;
  closed: boolean;
  referenceImgUrl?: string;
  onOpenEditor: (blob: Blob) => void;
}) {
  const [editedUrl, setEditedUrl] = useState<string | null>(null);
  const [editedBlob, setEditedBlob] = useState<Blob | null>(null);
  const [compareOriginal, setCompareOriginal] = useState(false);
  const [info, setInfo] = useState<string>("");

  useEffect(() => {
    if (!closed || !referenceImgUrl) {
      setEditedUrl(null);
      setEditedBlob(null);
      return;
    }
    let active = true;
    const im = new Image();
    im.onload = () => {
      if (!active) return;
      const base = createDefaultEditState(DEFAULT_FILTERS);
      const merged = mergePartialEditConfig(base, patch, DEFAULT_FILTERS);
      const cv = document.createElement("canvas");
      renderImageEditToCanvas(im, cv, merged, 1600);
      void canvasToResizedImage(cv, merged.maxSide, "image/png", 0.94).then((res) => {
        if (!active) return;
        setEditedUrl(res.url);
        setEditedBlob(res.blob);
        setInfo(`${res.width}×${res.height}`);
      });
    };
    im.src = referenceImgUrl;
    return () => {
      active = false;
    };
  }, [closed, referenceImgUrl, patch]);

  if (!closed) {
    return (
      <div className="flame-glass my-2.5 inline-flex items-center gap-2 rounded-2xl px-3.5 py-2 text-xs text-(--muted)">
        Applying image edits…
      </div>
    );
  }

  if (!referenceImgUrl) {
    return (
      <div className="flame-glass my-2.5 rounded-2xl px-3.5 py-2.5 text-xs text-(--muted)">
        Image edit recipe ready. Re-attach the photo to preview or export this edit.
      </div>
    );
  }

  return (
    <div className="flame-glass my-3 rounded-[20px] p-2.5">
      {editedUrl ? (
        <div
          className="overflow-hidden rounded-[14px]"
          style={{
            background:
              "repeating-conic-gradient(rgba(128,128,128,0.12) 0% 25%, transparent 0% 50%) 50%/14px 14px",
          }}
        >
          <img
            src={compareOriginal ? referenceImgUrl : editedUrl}
            alt="Edited image by opusAi"
            referrerPolicy="no-referrer"
            className="block max-h-[420px] w-full object-contain mx-auto"
          />
        </div>
      ) : (
        <div className="grid h-44 place-items-center rounded-[14px] bg-(--field) text-xs text-(--muted)">
          Rendering edit…
        </div>
      )}
      <div className="flex flex-wrap items-center gap-2 px-1 pt-2.5 pb-0.5">
        <button
          type="button"
          onClick={() => setCompareOriginal((c) => !c)}
          className={`inline-flex items-center gap-1.5 rounded-full border px-3.5 py-1.5 text-xs font-medium whitespace-nowrap shrink-0 transition-colors ${
            compareOriginal
              ? "border-(--accent) bg-(--accent)/15 text-(--accent)"
              : "border-(--gl) bg-(--field) hover:opacity-85"
          }`}
        >
          <Eye className="h-3.5 w-3.5" />
          {compareOriginal ? "Showing Original" : "Compare Original"}
        </button>
        {editedBlob && (
          <>
            <button
              type="button"
              onClick={() => onOpenEditor(editedBlob)}
              className="inline-flex items-center gap-1.5 rounded-full border border-(--gl) bg-(--field) px-3.5 py-1.5 text-xs font-medium whitespace-nowrap shrink-0 hover:opacity-85 transition-opacity"
            >
              <Pencil className="h-3.5 w-3.5" />
              Open in Studio
            </button>
            <button
              type="button"
              onClick={() => downloadBlob("opus-edited.png", editedBlob)}
              className="inline-flex items-center gap-1.5 rounded-full bg-(--accent) px-3.5 py-1.5 text-xs font-semibold text-(--accent-ink) whitespace-nowrap shrink-0 hover:opacity-90 transition-opacity"
            >
              <Download className="h-3.5 w-3.5" />
              PNG
            </button>
            <button
              type="button"
              onClick={() => {
                const im = new Image();
                im.onload = () => {
                  const cv = document.createElement("canvas");
                  cv.width = im.naturalWidth;
                  cv.height = im.naturalHeight;
                  const ctx = cv.getContext("2d");
                  if (!ctx) return;
                  ctx.fillStyle = "#ffffff";
                  ctx.fillRect(0, 0, cv.width, cv.height);
                  ctx.drawImage(im, 0, 0);
                  void canvasToResizedImage(cv, 0, "image/jpeg", 0.92).then((res) =>
                    downloadBlob("opus-edited.jpg", res.blob)
                  );
                };
                if (editedUrl) im.src = editedUrl;
              }}
              className="inline-flex items-center gap-1.5 rounded-full border border-(--gl) bg-(--field) px-3.5 py-1.5 text-xs font-medium whitespace-nowrap shrink-0 hover:opacity-85 transition-opacity"
            >
              <Download className="h-3.5 w-3.5" />
              JPG
            </button>
          </>
        )}
        <button
          type="button"
          onClick={() => onOpenEditor(dataUrlToBlob(referenceImgUrl))}
          className="inline-flex items-center gap-1 rounded-full border border-(--gl) bg-(--field) px-3 py-1.5 text-xs font-medium text-(--muted) hover:text-(--ink) whitespace-nowrap shrink-0"
        >
          Edit Original
        </button>
        {info && <span className="ml-auto text-[11px] text-(--muted) tabular-nums">{info}</span>}
      </div>
    </div>
  );
}

function SvgCard({
  code,
  artifact,
  onOpenArtifact,
  onOpenEditor,
}: {
  code: string;
  artifact: ArtifactItem;
  onOpenArtifact: (artifact: ArtifactItem) => void;
  onOpenEditor: (blob: Blob) => void;
}) {
  const [copied, setCopied] = useState(false);
  const [statusError, setStatusError] = useState<string | null>(null);
  const [stageBg, setStageBg] = useState<"light" | "dark">("light");

  const handleEdit = async () => {
    try {
      setStatusError(null);
      const blob = await svgToPngBlob(code);
      onOpenEditor(blob);
    } catch {
      setStatusError("Unable to open image in studio.");
    }
  };

  const handleDownloadRaster = async (fmt: "image/png" | "image/jpeg" | "image/webp") => {
    try {
      setStatusError(null);
      const blob = await svgToRasterBlob(code, 2048, fmt, 0.94);
      const ext = fmt === "image/jpeg" ? "jpg" : fmt === "image/webp" ? "webp" : "png";
      downloadBlob(`opus-picture.${ext}`, blob);
    } catch {
      setStatusError("Unable to export image.");
    }
  };

  const handleDownloadPdf = async () => {
    try {
      setStatusError(null);
      const blob = await svgToPngBlob(code);
      const { im, url } = await blobToImage(blob);
      exportImagesToPdf(
        [{ dataUrl: url, width: im.naturalWidth || 2048, height: im.naturalHeight || 2048 }],
        { filename: "opus-picture" }
      );
    } catch {
      setStatusError("Unable to export PDF.");
    }
  };

  return (
    <div className="flame-glass my-3 rounded-[20px] p-2.5">
      <div
        className={`relative overflow-hidden rounded-[14px] ${
          stageBg === "dark" ? "bg-[#0d0f17]" : "bg-white"
        }`}
      >
        <img
          src={svgToDataUrl(code)}
          alt="Illustration generated by opusAi"
          referrerPolicy="no-referrer"
          className="block w-full"
        />
        <button
          type="button"
          title={stageBg === "dark" ? "Light preview stage" : "Dark preview stage"}
          onClick={() => setStageBg((s) => (s === "light" ? "dark" : "light"))}
          className="absolute top-2.5 right-2.5 grid h-7 w-7 place-items-center rounded-full bg-black/45 text-white backdrop-blur-xs hover:bg-black/65 transition-colors"
        >
          {stageBg === "dark" ? <Sun className="h-3.5 w-3.5" /> : <Moon className="h-3.5 w-3.5" />}
        </button>
      </div>
      <div className="flex flex-wrap items-center gap-2 px-1 pt-2.5 pb-0.5">
        <button
          type="button"
          onClick={() => onOpenArtifact(artifact)}
          className="inline-flex items-center gap-1.5 rounded-full border border-(--gl) bg-(--field) px-3 py-1.5 text-xs font-medium whitespace-nowrap shrink-0 hover:opacity-85 transition-opacity"
        >
          <Maximize2 className="h-3.5 w-3.5" />
          Artifact
        </button>
        <button
          type="button"
          onClick={() => void handleEdit()}
          className="inline-flex items-center gap-1.5 rounded-full border border-(--gl) bg-(--field) px-3 py-1.5 text-xs font-medium whitespace-nowrap shrink-0 hover:opacity-85 transition-opacity"
        >
          <Pencil className="h-3.5 w-3.5" />
          Edit in Studio
        </button>
        <button
          type="button"
          onClick={() => void handleDownloadRaster("image/png")}
          className="inline-flex items-center gap-1.5 rounded-full bg-(--accent) px-3 py-1.5 text-xs font-semibold text-(--accent-ink) whitespace-nowrap shrink-0 hover:opacity-90 transition-opacity"
        >
          <Download className="h-3.5 w-3.5" />
          HD PNG
        </button>
        <button
          type="button"
          onClick={() => void handleDownloadRaster("image/jpeg")}
          className="inline-flex items-center gap-1.5 rounded-full border border-(--gl) bg-(--field) px-3 py-1.5 text-xs font-medium whitespace-nowrap shrink-0 hover:opacity-85 transition-opacity"
        >
          JPG
        </button>
        <button
          type="button"
          onClick={() => void handleDownloadRaster("image/webp")}
          className="inline-flex items-center gap-1.5 rounded-full border border-(--gl) bg-(--field) px-3 py-1.5 text-xs font-medium whitespace-nowrap shrink-0 hover:opacity-85 transition-opacity"
        >
          WebP
        </button>
        <button
          type="button"
          onClick={() => void handleDownloadPdf()}
          className="inline-flex items-center gap-1.5 rounded-full border border-(--gl) bg-(--field) px-3 py-1.5 text-xs font-medium whitespace-nowrap shrink-0 hover:opacity-85 transition-opacity"
        >
          <FileDown className="h-3.5 w-3.5" />
          PDF
        </button>
        <button
          type="button"
          onClick={() => downloadText("opus-picture.svg", code, "image/svg+xml;charset=utf-8")}
          className="inline-flex items-center gap-1.5 rounded-full border border-(--gl) bg-(--field) px-3 py-1.5 text-xs font-medium whitespace-nowrap shrink-0 hover:opacity-85 transition-opacity"
        >
          SVG
        </button>
        <button
          type="button"
          onClick={() => {
            void copyText(code).then((ok) => {
              if (!ok) return;
              setCopied(true);
              setTimeout(() => setCopied(false), 1200);
            });
          }}
          className="inline-flex items-center gap-1.5 rounded-full border border-(--gl) bg-(--field) px-3 py-1.5 text-xs font-medium whitespace-nowrap shrink-0 hover:opacity-85 transition-opacity"
        >
          {copied ? <Check className="h-3.5 w-3.5" /> : <Copy className="h-3.5 w-3.5" />}
          {copied ? "Copied" : "Copy SVG"}
        </button>
        {statusError && <span className="text-xs text-red-600 dark:text-red-400">{statusError}</span>}
      </div>
    </div>
  );
}

function AppConnectCard({
  provider,
  appsLabel,
  prompt,
  reason,
  onConnect,
}: {
  provider: "google" | "microsoft" | "apple";
  appsLabel?: string;
  prompt: string;
  reason?: string;
  onConnect: () => Promise<void>;
}) {
  const [connecting, setConnecting] = useState(false);
  const [connectErr, setConnectErr] = useState<string | null>(null);

  const handleConnect = async () => {
    if (connecting) return;
    setConnecting(true);
    setConnectErr(null);
    try {
      await onConnect();
    } catch (err) {
      setConnectErr(
        err instanceof Error
          ? err.message
          : "Could not complete app connection."
      );
      setConnecting(false);
    }
  };

  const title =
    provider === "microsoft"
      ? "Connect Microsoft 365"
      : provider === "apple"
      ? "Connect Apple Mail & Messages"
      : `Connect ${appsLabel || "Google Workspace"}`;

  const defaultReason =
    provider === "microsoft"
      ? "Connect Outlook Mail, Calendar, OneDrive, and Microsoft Teams messages so opusAi can read your Microsoft 365 info."
      : provider === "apple"
      ? "Connect iCloud Mail via Apple App-Specific Password or import Apple Messages exports so opusAi can answer with your real messages."
      : "Sign in with Google to grant read-only access to Gmail, Drive, Calendar, Docs, Sheets, Slides, Tasks, Contacts, Forms, Meet & Classroom.";

  return (
    <div className="flame-glass my-2.5 rounded-2xl border border-(--accent)/30 p-4 space-y-3">
      <div className="flex items-start gap-3">
        <div className="grid h-9 w-9 shrink-0 place-items-center rounded-xl bg-(--accent)/15 text-(--accent)">
          <Mail className="h-4 w-4" />
        </div>
        <div className="min-w-0 flex-1 space-y-1">
          <div className="text-sm font-semibold text-(--ink)">{title}</div>
          <p className="text-xs leading-relaxed text-(--muted)">
            {reason || defaultReason}
          </p>
        </div>
      </div>

      {connectErr && (
        <div className="rounded-xl border border-red-500/30 bg-red-500/10 px-3 py-2 text-xs text-red-600 dark:text-red-300">
          {connectErr}
        </div>
      )}

      <div className="flex flex-wrap items-center gap-2">
        {provider === "google" ? (
          <button
            type="button"
            disabled={connecting}
            onClick={() => void handleConnect()}
            className="inline-flex items-center gap-2.5 rounded-xl border border-[#747775]/40 bg-white px-4 py-2 text-xs font-medium text-[#1f1f1f] shadow-sm transition hover:bg-[#f8fafd] disabled:opacity-60"
          >
            {connecting ? (
              <Loader2 className="h-4 w-4 animate-spin text-[#1f1f1f]" />
            ) : (
              <svg viewBox="0 0 24 24" className="h-4 w-4 shrink-0" aria-hidden="true">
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
            <span>{connecting ? "Connecting Google…" : "Sign in with Google"}</span>
          </button>
        ) : (
          <button
            type="button"
            disabled={connecting}
            onClick={() => void handleConnect()}
            className="flame-send inline-flex items-center gap-2 rounded-xl px-4 py-2 text-xs font-semibold disabled:opacity-60"
          >
            {connecting && <Loader2 className="h-3.5 w-3.5 animate-spin" />}
            <span>
              {provider === "microsoft"
                ? connecting
                  ? "Connecting Microsoft…"
                  : "Connect Microsoft 365"
                : "Open Apple Mail & Messages Setup"}
            </span>
          </button>
        )}
      </div>
    </div>
  );
}

function useSmoothStreamText(
  text: string,
  streaming: boolean | undefined,
  onRevealProgress?: () => void
): { visibleText: string; isAnimating: boolean } {
  const [displayedLen, setDisplayedLen] = useState<number>(() =>
    streaming ? 0 : text.length
  );
  const targetRef = useRef(text);
  const displayedRef = useRef(streaming ? 0 : text.length);
  const rafIdRef = useRef<number | null>(null);
  const onProgressRef = useRef(onRevealProgress);
  targetRef.current = text;
  onProgressRef.current = onRevealProgress;

  useEffect(() => {
    if (!streaming) {
      if (rafIdRef.current !== null) {
        cancelAnimationFrame(rafIdRef.current);
        rafIdRef.current = null;
      }
      displayedRef.current = text.length;
      setDisplayedLen(text.length);
      return;
    }

    if (displayedRef.current > text.length) {
      displayedRef.current = text.length;
      setDisplayedLen(text.length);
    }

    if (displayedRef.current < text.length && rafIdRef.current === null) {
      let lastTime = 0;
      const tick = (now: number) => {
        const target = targetRef.current;
        const cur = displayedRef.current;
        if (cur >= target.length) {
          rafIdRef.current = null;
          return;
        }
        const dt = lastTime ? Math.min(48, now - lastTime) : 16;
        lastTime = now;
        const remaining = target.length - cur;
        let step = 1;
        if (remaining > 220) {
          step = Math.max(5, Math.ceil(remaining / 16));
        } else if (remaining > 70) {
          step = Math.max(2, Math.ceil(remaining / 24));
        } else if (remaining > 20 && dt > 22) {
          step = 2;
        }
        let nextLen = Math.min(target.length, cur + step);
        if (nextLen < target.length) {
          const code = target.charCodeAt(nextLen - 1);
          if (code >= 0xd800 && code <= 0xdbff) {
            nextLen = Math.min(target.length, nextLen + 1);
          }
        }
        displayedRef.current = nextLen;
        setDisplayedLen(nextLen);
        onProgressRef.current?.();

        if (nextLen < target.length) {
          rafIdRef.current = requestAnimationFrame(tick);
        } else {
          rafIdRef.current = null;
        }
      };
      rafIdRef.current = requestAnimationFrame(tick);
    }
  }, [streaming, text]);

  useEffect(() => {
    return () => {
      if (rafIdRef.current !== null) {
        cancelAnimationFrame(rafIdRef.current);
        rafIdRef.current = null;
      }
    };
  }, []);

  if (!streaming) {
    return { visibleText: text, isAnimating: false };
  }
  const safeLen = Math.min(displayedLen, text.length);
  return {
    visibleText: text.slice(0, safeLen),
    isAnimating: true,
  };
}

function MessageBodyInner({
  msgId,
  text,
  sources,
  steps,
  thoughts,
  codeExecutions,
  generatedVideo,
  streaming,
  collaboration,
  referenceImgUrl,
  activeArtifactId,
  needsGmailConnect,
  onConnectGmail,
  needsAppConnect,
  onConnectApp,
  onOpenArtifact,
  onOpenEditor,
  onPromptAction,
  onRetryVideo,
  onStreamReveal,
}: MessageBodyProps) {
  const { visibleText, isAnimating } = useSmoothStreamText(
    text,
    streaming,
    onStreamReveal
  );

  const segments = useMemo(
    () => parseMessageSegments(visibleText, msgId),
    [visibleText, msgId]
  );

  const [copiedAllFiles, setCopiedAllFiles] = useState(false);

  const webBundle = useMemo(() => {
    const htmlParts: string[] = [];
    const cssParts: string[] = [];
    const jsParts: string[] = [];
    for (const seg of segments) {
      if (seg.type !== "code" || !seg.closed) continue;
      const l = (seg.lang || "").toLowerCase();
      if (l === "html" || l === "htm") htmlParts.push(seg.content);
      else if (l === "css") cssParts.push(seg.content);
      else if (l === "js" || l === "javascript") jsParts.push(seg.content);
    }
    return { htmlParts, cssParts, jsParts };
  }, [segments]);

  const multiFileEntries = useMemo(() => {
    const files: Array<{ domId: string; filename: string; lang: string; content: string }> = [];
    segments.forEach((seg, idx) => {
      if (seg.type !== "code" || !seg.closed || !seg.content.trim()) return;
      const filename = detectBlockFilename(seg.content, seg.lang || "");
      files.push({
        domId: `${msgId}-code-${idx}`,
        filename,
        lang: (seg.lang || "txt").toLowerCase(),
        content: seg.content,
      });
    });
    return files;
  }, [segments, msgId]);

  return (
    <div className="space-y-3">
      <ThinkingSteps
        steps={steps}
        thoughts={thoughts}
        streaming={streaming}
      />

      <CollaborationPanel perspectives={collaboration?.perspectives} />

      <GeneratedVideoCard video={generatedVideo} onRetry={onRetryVideo} />

      <CodeExecutionPanel blocks={codeExecutions} />

      {multiFileEntries.length >= 2 && (
        <div className="flame-glass flex flex-wrap items-center gap-1.5 rounded-2xl border border-(--hairline) px-3 py-2 text-xs">
          <span className="font-semibold text-(--ink) mr-1">
            Files ({multiFileEntries.length}):
          </span>
          {multiFileEntries.map((file) => (
            <button
              key={file.domId}
              type="button"
              onClick={() =>
                document
                  .getElementById(file.domId)
                  ?.scrollIntoView({ behavior: "smooth", block: "nearest" })
              }
              className="inline-flex items-center gap-1 rounded-lg border border-(--hairline) bg-(--field) px-2 py-0.5 font-mono text-[11px] text-(--ink) hover:border-(--accent)/50 hover:text-(--accent) transition-colors"
            >
              <FileCode className="h-3 w-3 text-(--accent) shrink-0" />
              <span className="truncate max-w-[180px]">{file.filename}</span>
            </button>
          ))}
          <button
            type="button"
            onClick={() => {
              const bundle = multiFileEntries
                .map((f) => `// === ${f.filename} ===\n${f.content}`)
                .join("\n\n");
              void copyText(bundle).then((ok) => {
                if (!ok) return;
                setCopiedAllFiles(true);
                setTimeout(() => setCopiedAllFiles(false), 1400);
              });
            }}
            className="ml-auto inline-flex items-center gap-1 rounded-lg bg-(--accent)/15 px-2.5 py-0.5 text-[11px] font-semibold text-(--accent) hover:bg-(--accent)/25 transition-colors"
          >
            {copiedAllFiles ? <Check className="h-3 w-3" /> : <Copy className="h-3 w-3" />}
            <span>{copiedAllFiles ? "Copied All" : "Copy All Files"}</span>
          </button>
        </div>
      )}

      {needsAppConnect && onConnectApp ? (
        <AppConnectCard
          provider={needsAppConnect.provider}
          appsLabel={needsAppConnect.appsLabel}
          prompt={needsAppConnect.originalPrompt}
          reason={needsAppConnect.reason}
          onConnect={() =>
            onConnectApp(needsAppConnect.provider, needsAppConnect.originalPrompt)
          }
        />
      ) : (
        needsGmailConnect &&
        onConnectGmail && (
          <AppConnectCard
            provider="google"
            appsLabel="Gmail"
            prompt={needsGmailConnect.originalPrompt}
            reason={needsGmailConnect.reason}
            onConnect={() => onConnectGmail(needsGmailConnect.originalPrompt)}
          />
        )
      )}

      {segments.map((seg, idx) => {
        if (seg.type === "artifact") {
          return (
            <ArtifactCard
              key={seg.artifact.id || idx}
              artifact={seg.artifact}
              isActive={activeArtifactId === seg.artifact.id}
              onOpen={() => onOpenArtifact(seg.artifact)}
            />
          );
        }
        if (seg.type === "image-edit") {
          return (
            <EditedImageCard
              key={`edit-${idx}`}
              patch={seg.patch}
              closed={seg.closed}
              referenceImgUrl={referenceImgUrl}
              onOpenEditor={onOpenEditor}
            />
          );
        }
        if (seg.type === "svg") {
          return (
            <SvgCard
              key={seg.artifact.id || idx}
              code={seg.content}
              artifact={seg.artifact}
              onOpenArtifact={onOpenArtifact}
              onOpenEditor={onOpenEditor}
            />
          );
        }
        if (seg.type === "code") {
          return (
            <CodeBlock
              key={idx}
              domId={`${msgId}-code-${idx}`}
              lang={seg.lang}
              code={seg.content}
              closed={seg.closed}
              webBundle={webBundle}
              onPromptAction={onPromptAction}
              onOpenArtifact={onOpenArtifact}
            />
          );
        }
        const isLastStreamingText = isAnimating && idx === segments.length - 1;
        return (
          <div
            key={idx}
            className={`flame-prose text-[16.5px] sm:text-[17px] leading-[1.68] max-w-[68ch] space-y-3 [&_a]:text-(--accent) [&_a]:underline [&_a]:underline-offset-2 [&_ul]:list-disc [&_ul]:pl-5 [&_ul]:space-y-1 [&_ol]:list-decimal [&_ol]:pl-5 [&_ol]:space-y-1 [&_blockquote]:border-l-2 [&_blockquote]:border-(--accent)/50 [&_blockquote]:pl-3.5 [&_blockquote]:text-(--muted) [&_code]:flame-mono [&_code]:rounded-md [&_code]:bg-(--field) [&_code]:px-1.5 [&_code]:py-0.5 [&_code]:text-[0.84em] [&_h1]:font-sans [&_h1]:text-xl [&_h1]:font-semibold [&_h1]:tracking-tight [&_h2]:font-sans [&_h2]:text-lg [&_h2]:font-semibold [&_h2]:tracking-tight [&_h3]:font-sans [&_h3]:text-base [&_h3]:font-semibold [&_table]:w-full [&_table]:border-collapse [&_th]:border-b [&_th]:border-(--hairline) [&_th]:px-2.5 [&_th]:py-1.5 [&_th]:text-left [&_th]:font-sans [&_th]:text-xs [&_td]:border-b [&_td]:border-(--hairline) [&_td]:px-2.5 [&_td]:py-1.5 [&_td]:text-sm ${
              isLastStreamingText ? "opus-streaming-prose" : ""
            }`}
          >
            <ReactMarkdown
              remarkPlugins={[remarkGfm]}
              components={{
                a: ({ href, children }) => (
                  <a href={href} target="_blank" rel="noopener noreferrer">
                    {children}
                  </a>
                ),
              }}
            >
              {seg.content}
            </ReactMarkdown>
          </div>
        );
      })}

      {isAnimating && segments.length > 0 && segments[segments.length - 1].type !== "prose" && (
        <span className="opus-typing-cursor" aria-hidden="true" />
      )}

      {sources && sources.length > 0 && (
        <div className="pt-2.5 border-t border-(--hairline) text-xs text-(--muted)">
          <span className="font-medium text-(--ink) mr-2">Sources:</span>
          <span className="inline-flex flex-wrap items-center gap-x-2 gap-y-1">
            {sources.map((src, i) => (
              <span key={src.uri} className="inline-flex items-center gap-1.5">
                {i > 0 && <span aria-hidden="true">·</span>}
                <a
                  href={src.uri}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="inline-flex items-center gap-1 hover:text-(--accent) underline underline-offset-2 transition-colors"
                >
                  {src.title}
                  <ExternalLink className="h-3 w-3 shrink-0" />
                </a>
              </span>
            ))}
          </span>
        </div>
      )}
    </div>
  );
}

export const MessageBody = memo(
  MessageBodyInner,
  (prev, next) =>
    prev.msgId === next.msgId &&
    prev.msgIndex === next.msgIndex &&
    prev.text === next.text &&
    prev.streaming === next.streaming &&
    prev.steps === next.steps &&
    prev.thoughts === next.thoughts &&
    prev.sources === next.sources &&
    prev.codeExecutions === next.codeExecutions &&
    prev.generatedVideo === next.generatedVideo &&
    prev.collaboration === next.collaboration &&
    prev.activeArtifactId === next.activeArtifactId &&
    prev.needsGmailConnect === next.needsGmailConnect &&
    prev.needsAppConnect === next.needsAppConnect &&
    prev.referenceImgUrl === next.referenceImgUrl
);

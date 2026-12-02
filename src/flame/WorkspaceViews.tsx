import { useMemo, useState } from "react";
import {
  ArrowUp,
  Bug,
  Check,
  Code2,
  Copy,
  Download,
  ExternalLink,
  FolderKanban,
  Layers,
  MessageSquarePlus,
  Play,
  Plus,
  ShieldCheck,
  Terminal,
  Trash2,
  Wrench,
} from "lucide-react";
import { type ArtifactItem, parseMessageSegments } from "./artifacts";
import type { ChatSession, ProjectWorkspace } from "./types";
import { copyText, downloadText, formatRelativeTime } from "./utils";

interface ProjectsWorkspaceViewProps {
  projects: ProjectWorkspace[];
  activeProjectId: string;
  chats: ChatSession[];
  onSelectProject: (id: string) => void;
  onCreateProject: (name: string) => void;
  onDeleteProject: (id: string) => void;
  onOpenProjectSettings: () => void;
  onStartChatInProject: (projectId: string) => void;
}

export function ProjectsWorkspaceView({
  projects,
  activeProjectId,
  chats,
  onSelectProject,
  onCreateProject,
  onDeleteProject,
  onOpenProjectSettings,
  onStartChatInProject,
}: ProjectsWorkspaceViewProps) {
  const [newName, setNewName] = useState("");

  return (
    <div className="mx-auto w-full max-w-[960px] flex-1 overflow-y-auto px-4 sm:px-6 py-6">
      <div className="flex flex-wrap items-center justify-between gap-3 mb-6">
        <div>
          <h1 className="flame-prose text-2xl sm:text-3xl font-semibold tracking-tight">
            Projects
          </h1>
          <p className="mt-1 text-sm text-(--muted)">
            Persistent workspaces with shared instructions and context files across chats.
          </p>
        </div>

        <form
          onSubmit={(e) => {
            e.preventDefault();
            const clean = newName.trim();
            if (!clean) return;
            onCreateProject(clean);
            setNewName("");
          }}
          className="flex items-center gap-2"
        >
          <input
            type="text"
            value={newName}
            onChange={(e) => setNewName(e.target.value)}
            placeholder="New project name…"
            className="rounded-xl border border-(--hairline) bg-(--surface) px-3.5 py-2 text-xs outline-none focus:border-(--accent)"
          />
          <button
            type="submit"
            disabled={!newName.trim()}
            className="flame-send inline-flex items-center gap-1.5 rounded-xl px-3.5 py-2 text-xs font-semibold disabled:opacity-50"
          >
            <Plus className="h-3.5 w-3.5" />
            <span>Create</span>
          </button>
        </form>
      </div>

      <div className="grid grid-cols-1 md:grid-cols-2 gap-3.5">
        {projects.map((proj) => {
          const isActive = proj.id === activeProjectId;
          const chatCount = chats.filter(
            (c) => (c.projectId || activeProjectId) === proj.id
          ).length;

          return (
            <div
              key={proj.id}
              className={`rounded-2xl border p-4 transition-colors ${
                isActive
                  ? "border-(--accent) bg-(--accent)/8"
                  : "border-(--hairline) bg-(--surface) hover:border-(--accent)/40"
              }`}
            >
              <div className="flex items-start justify-between gap-2">
                <div className="flex items-center gap-2.5 min-w-0">
                  <div className="grid h-9 w-9 shrink-0 place-items-center rounded-xl bg-(--accent)/15 text-(--accent)">
                    <FolderKanban className="h-4 w-4" />
                  </div>
                  <div className="min-w-0">
                    <div className="truncate text-sm font-semibold">{proj.name}</div>
                    <div className="text-[11px] text-(--muted)">
                      {proj.files.length} files · {chatCount} chats · {formatRelativeTime(proj.updatedAt)}
                    </div>
                  </div>
                </div>

                {projects.length > 1 && (
                  <button
                    type="button"
                    onClick={() => onDeleteProject(proj.id)}
                    aria-label={`Delete ${proj.name}`}
                    className="grid h-7 w-7 place-items-center rounded-lg text-(--muted) hover:bg-(--field) hover:text-rose-500"
                  >
                    <Trash2 className="h-3.5 w-3.5" />
                  </button>
                )}
              </div>

              <p className="mt-2.5 line-clamp-2 text-xs text-(--muted)">
                {proj.description ||
                  proj.instructions ||
                  "No custom instructions yet. Add specs, guidelines, or files for opusAi."}
              </p>

              <div className="mt-4 flex flex-wrap items-center gap-2">
                <button
                  type="button"
                  onClick={() => onStartChatInProject(proj.id)}
                  className="inline-flex items-center gap-1.5 rounded-xl bg-(--accent) px-3 py-1.5 text-xs font-semibold text-(--accent-ink) hover:opacity-90"
                >
                  <MessageSquarePlus className="h-3.5 w-3.5" />
                  <span>New chat</span>
                </button>
                <button
                  type="button"
                  onClick={() => {
                    onSelectProject(proj.id);
                    onOpenProjectSettings();
                  }}
                  className="rounded-xl border border-(--hairline) bg-(--field) px-3 py-1.5 text-xs font-medium hover:opacity-85"
                >
                  Edit files &amp; rules
                </button>
              </div>
            </div>
          );
        })}
      </div>
    </div>
  );
}

interface IndexedCodeBlock {
  id: string;
  chatId: string;
  chatTitle: string;
  lang: string;
  code: string;
  output?: string;
  isPythonExec?: boolean;
  updatedAt?: number;
}

interface CodeWorkspaceViewProps {
  chats: ChatSession[];
  onOpenChat: (chatId: string) => void;
  onStartCodingPrompt: (prompt: string) => void;
  onOpenArtifact: (artifact: ArtifactItem) => void;
}

export function CodeWorkspaceView({
  chats,
  onOpenChat,
  onStartCodingPrompt,
  onOpenArtifact,
}: CodeWorkspaceViewProps) {
  const [filterLang, setFilterLang] = useState("all");
  const [copiedId, setCopiedId] = useState<string | null>(null);

  const items = useMemo<IndexedCodeBlock[]>(() => {
    const out: IndexedCodeBlock[] = [];
    for (const chat of chats) {
      if (chat.temporary) continue;
      for (const msg of chat.msgs) {
        if (msg.role !== "assistant") continue;
        if (msg.codeExecutions?.length) {
          msg.codeExecutions.forEach((ce, idx) => {
            if (!ce.code?.trim()) return;
            out.push({
              id: `${msg.id}-exec-${idx}`,
              chatId: chat.id,
              chatTitle: chat.title,
              lang: (ce.language || "python").toLowerCase(),
              code: ce.code,
              output: ce.output,
              isPythonExec: true,
              updatedAt: chat.updatedAt,
            });
          });
        }
        const segs = parseMessageSegments(msg.text, msg.id);
        segs.forEach((seg, idx) => {
          if (seg.type === "code" && seg.content.trim()) {
            out.push({
              id: `${msg.id}-code-${idx}`,
              chatId: chat.id,
              chatTitle: chat.title,
              lang: (seg.lang || "txt").toLowerCase(),
              code: seg.content,
              updatedAt: chat.updatedAt,
            });
          }
        });
      }
    }
    return out;
  }, [chats]);

  const langs = useMemo(() => {
    const set = new Set(items.map((i) => i.lang));
    return ["all", ...Array.from(set).slice(0, 8)];
  }, [items]);

  const visible =
    filterLang === "all" ? items : items.filter((i) => i.lang === filterLang);

  return (
    <div className="mx-auto w-full max-w-[960px] flex-1 overflow-y-auto px-4 sm:px-6 py-6">
      <div className="flex flex-wrap items-center justify-between gap-3 mb-5">
        <div>
          <h1 className="flame-prose text-2xl sm:text-3xl font-semibold tracking-tight">
            Code Workspace
          </h1>
          <p className="mt-1 text-sm text-(--muted)">
            opusAi Code Specialist library — verified Python executions, runnable modules, and live previews.
          </p>
        </div>

        <button
          type="button"
          onClick={() =>
            onStartCodingPrompt(
              "Build a complete, well-commented Python solution and verify edge cases with Python Code Execution."
            )
          }
          className="flame-send inline-flex items-center gap-1.5 rounded-xl px-4 py-2 text-xs font-semibold"
        >
          <Code2 className="h-3.5 w-3.5" />
          <span>New Code Session</span>
        </button>
      </div>

      {langs.length > 1 && (
        <div className="mb-4 flex flex-wrap gap-1.5">
          {langs.map((l) => (
            <button
              key={l}
              type="button"
              onClick={() => setFilterLang(l)}
              className={`rounded-full px-3 py-1 text-xs font-medium capitalize transition-colors ${
                filterLang === l
                  ? "bg-(--accent) text-(--accent-ink)"
                  : "border border-(--hairline) bg-(--surface) text-(--muted) hover:text-(--ink)"
              }`}
            >
              {l}
            </button>
          ))}
        </div>
      )}

      {visible.length === 0 ? (
        <div className="rounded-3xl border border-(--hairline) bg-(--surface) p-8 text-center">
          <Terminal className="mx-auto mb-3 h-8 w-8 text-(--accent)" />
          <div className="text-sm font-semibold">No code snippets indexed yet</div>
          <p className="mt-1 text-xs text-(--muted)">
            Ask opusAi to build algorithms, scripts, APIs, or web interfaces and every verified block will be indexed here.
          </p>
        </div>
      ) : (
        <div className="space-y-3.5">
          {visible.map((item) => {
            const isWebPreviewable =
              item.lang === "html" || item.lang === "svg";
            return (
              <div
                key={item.id}
                className="opus-code-glass overflow-hidden rounded-2xl"
              >
                <div className="opus-code-header-glass flex flex-wrap items-center justify-between gap-2 px-4 py-2.5 text-[#c5cedf]">
                  <div className="flex items-center gap-2 min-w-0">
                    <span className="rounded-md bg-(--accent)/15 px-2 py-0.5 text-[11px] font-semibold uppercase text-(--accent)">
                      {item.lang}
                    </span>
                    {item.isPythonExec && (
                      <span className="inline-flex items-center gap-1 text-[11px] font-medium text-emerald-500">
                        <Play className="h-3 w-3" />
                        Executed
                      </span>
                    )}
                    <button
                      type="button"
                      onClick={() => onOpenChat(item.chatId)}
                      className="truncate text-xs font-medium text-(--muted) hover:text-(--ink) hover:underline"
                    >
                      {item.chatTitle}
                    </button>
                  </div>

                  <div className="flex items-center gap-1.5">
                    {isWebPreviewable && (
                      <button
                        type="button"
                        onClick={() =>
                          onOpenArtifact({
                            id: item.id,
                            title: `${item.chatTitle} (${item.lang.toUpperCase()})`,
                            kind: item.lang === "svg" ? "svg" : "html",
                            language: item.lang,
                            content: item.code,
                            closed: true,
                          })
                        }
                        className="inline-flex items-center gap-1 rounded-lg bg-(--accent)/15 px-2.5 py-1 text-[11px] font-semibold text-(--accent) hover:opacity-85"
                      >
                        <ExternalLink className="h-3 w-3" />
                        <span>Live Preview</span>
                      </button>
                    )}
                    <button
                      type="button"
                      onClick={() => {
                        void copyText(item.code).then((ok) => {
                          if (!ok) return;
                          setCopiedId(item.id);
                          setTimeout(() => setCopiedId(null), 1200);
                        });
                      }}
                      className="inline-flex items-center gap-1 rounded-lg border border-(--hairline) bg-(--field) px-2.5 py-1 text-[11px] font-medium hover:opacity-85"
                    >
                      {copiedId === item.id ? (
                        <Check className="h-3 w-3 text-(--accent)" />
                      ) : (
                        <Copy className="h-3 w-3" />
                      )}
                      <span>Copy</span>
                    </button>
                    <button
                      type="button"
                      onClick={() =>
                        downloadText(
                          `opus-snippet.${item.lang === "python" ? "py" : item.lang || "txt"}`,
                          item.code
                        )
                      }
                      className="inline-flex items-center gap-1 rounded-lg border border-(--hairline) bg-(--field) px-2.5 py-1 text-[11px] font-medium hover:opacity-85"
                    >
                      <Download className="h-3 w-3" />
                      <span>Save</span>
                    </button>
                  </div>
                </div>
                <pre className="flame-mono max-h-56 overflow-auto p-4 text-xs leading-relaxed text-[#e8edf7]">
                  <code>{item.code}</code>
                </pre>
                {item.output && (
                  <div className="opus-code-footer-glass px-4 py-2.5 text-xs">
                    <div className="mb-1 text-[10px] font-semibold uppercase tracking-wide text-[#9ba7bd]">
                      Python Output
                    </div>
                    <pre className="flame-mono whitespace-pre-wrap text-emerald-200">
                      {item.output}
                    </pre>
                  </div>
                )}
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
}

interface ArtifactsWorkspaceViewProps {
  chats: ChatSession[];
  onOpenArtifact: (artifact: ArtifactItem) => void;
  onOpenChat: (chatId: string) => void;
  onStartBuildPrompt: () => void;
}

export function ArtifactsWorkspaceView({
  chats,
  onOpenArtifact,
  onOpenChat,
  onStartBuildPrompt,
}: ArtifactsWorkspaceViewProps) {
  const artifacts = useMemo(() => {
    const out: Array<{
      artifact: ArtifactItem;
      chatId: string;
      chatTitle: string;
      updatedAt?: number;
    }> = [];
    for (const chat of chats) {
      if (chat.temporary) continue;
      for (const msg of chat.msgs) {
        if (msg.role !== "assistant") continue;
        const segs = parseMessageSegments(msg.text, msg.id);
        for (const seg of segs) {
          if (seg.type === "artifact" && seg.artifact.closed) {
            out.push({
              artifact: seg.artifact,
              chatId: chat.id,
              chatTitle: chat.title,
              updatedAt: chat.updatedAt,
            });
          } else if (seg.type === "svg") {
            out.push({
              artifact: seg.artifact,
              chatId: chat.id,
              chatTitle: chat.title,
              updatedAt: chat.updatedAt,
            });
          }
        }
      }
    }
    return out;
  }, [chats]);

  return (
    <div className="mx-auto w-full max-w-[960px] flex-1 overflow-y-auto px-4 sm:px-6 py-6">
      <div className="flex flex-wrap items-center justify-between gap-3 mb-6">
        <div>
          <h1 className="flame-prose text-2xl sm:text-3xl font-semibold tracking-tight">
            Artifacts
          </h1>
          <p className="mt-1 text-sm text-(--muted)">
            Interactive apps, games, SVG illustrations, and documents built across your chats.
          </p>
        </div>

        <button
          type="button"
          onClick={onStartBuildPrompt}
          className="flame-send inline-flex items-center gap-1.5 rounded-xl px-4 py-2 text-xs font-semibold"
        >
          <Layers className="h-3.5 w-3.5" />
          <span>Build Artifact</span>
        </button>
      </div>

      {artifacts.length === 0 ? (
        <div className="rounded-3xl border border-(--hairline) bg-(--surface) p-8 text-center">
          <Layers className="mx-auto mb-3 h-8 w-8 text-(--accent)" />
          <div className="text-sm font-semibold">No interactive artifacts yet</div>
          <p className="mt-1 text-xs text-(--muted)">
            Ask opusAi to build a web app, visualizer, dashboard, or game to see it appear here.
          </p>
        </div>
      ) : (
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3.5">
          {artifacts.map(({ artifact, chatId, chatTitle, updatedAt }) => (
            <div
              key={artifact.id}
              className="flex flex-col justify-between rounded-2xl border border-(--hairline) bg-(--surface) p-4 hover:border-(--accent)/50 transition-colors"
            >
              <div>
                <div className="flex items-center justify-between gap-2">
                  <span className="rounded-md bg-(--accent)/15 px-2 py-0.5 text-[11px] font-semibold uppercase text-(--accent)">
                    {artifact.kind}
                  </span>
                  <span className="text-[11px] text-(--muted)">
                    {formatRelativeTime(updatedAt)}
                  </span>
                </div>
                <div className="mt-2.5 truncate text-sm font-semibold">
                  {artifact.title}
                </div>
                <button
                  type="button"
                  onClick={() => onOpenChat(chatId)}
                  className="mt-1 truncate text-xs text-(--muted) hover:text-(--ink) hover:underline"
                >
                  From: {chatTitle}
                </button>
              </div>

              <div className="mt-4 flex items-center gap-2">
                <button
                  type="button"
                  onClick={() => onOpenArtifact(artifact)}
                  className="flex-1 rounded-xl bg-(--accent) py-1.5 text-xs font-semibold text-(--accent-ink) hover:opacity-90"
                >
                  Open Canvas
                </button>
                <button
                  type="button"
                  onClick={() =>
                    downloadText(
                      `${artifact.title.toLowerCase().replace(/[^a-z0-9]+/g, "-") || "artifact"}.${
                        artifact.kind === "svg"
                          ? "svg"
                          : artifact.kind === "markdown"
                          ? "md"
                          : "html"
                      }`,
                      artifact.content
                    )
                  }
                  aria-label="Download artifact"
                  className="grid h-8 w-8 place-items-center rounded-xl border border-(--hairline) bg-(--field) hover:opacity-85"
                >
                  <Download className="h-3.5 w-3.5" />
                </button>
              </div>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}

interface OpusCodeWorkspaceViewProps {
  onStartCodingPrompt: (prompt: string, isBlank?: boolean) => void;
}

export function OpusCodeWorkspaceView({ onStartCodingPrompt }: OpusCodeWorkspaceViewProps) {
  const [quickPrompt, setQuickPrompt] = useState("");
  const [codeSnippet, setCodeSnippet] = useState("");
  const [focusTag, setFocusTag] = useState<
    "build" | "debug" | "refactor" | "security" | "architect"
  >("build");
  const [stackTag, setStackTag] = useState<
    "Auto / TypeScript" | "Python" | "React + Tailwind" | "Node / Express API" | "SQL / Database" | "CLI / Shell"
  >("Auto / TypeScript");

  const focusPrefixes: Record<typeof focusTag, { label: string; prefix: string; placeholder: string }> = {
    build: {
      label: "Build & Ship",
      prefix:
        "Engineer a complete, production-grade implementation with strict types, edge-case guards, zero placeholders/TODOs, and exact verification commands.",
      placeholder: "Describe the feature, API route, script, or UI component to build completely…",
    },
    debug: {
      label: "Debug & Root Cause",
      prefix:
        "Trace the exact root cause first (call path, state/async ordering, assumptions violated), present a severity/fix summary, return 100% complete fixed drop-in code, and include a regression test.",
      placeholder: "Describe the failing behavior or paste your error summary…",
    },
    refactor: {
      label: "Refactor & Optimize",
      prefix:
        "Refactor cleanly for strict type safety, reduced complexity, cancellation/error resilience, and zero behavioral regressions. Output full drop-in code.",
      placeholder: "Describe what to simplify, decouple, or speed up…",
    },
    security: {
      label: "Tests & Hardening",
      prefix:
        "Audit inputs, auth/authz boundaries, concurrency races, and failure paths. List findings by severity (Critical/High/Medium/Low), harden the code completely, and write runnable unit/integration tests.",
      placeholder: "Describe or paste module/endpoint requirements to test and harden…",
    },
    architect: {
      label: "Architecture Plan",
      prefix:
        "Act as a Staff Systems Architect: lay out file boundaries, data contracts/schemas, failure recovery, concurrency/edge-case invariants, and then implement the core code completely.",
      placeholder: "Describe the system, data flow, or multi-file feature to architect…",
    },
  };

  const stackOptions: Array<typeof stackTag> = [
    "Auto / TypeScript",
    "Python",
    "React + Tailwind",
    "Node / Express API",
    "SQL / Database",
    "CLI / Shell",
  ];

  const prompts = [
    {
      title: "Root-Cause Debug & Regression Test",
      icon: Bug,
      prompt:
        "Trace the root cause of a failing async workflow, explain which invariant broke, return complete fixed drop-in TypeScript code with AbortController cancellation, and include a Vitest regression test.",
    },
    {
      title: "Production Express + TypeScript API",
      icon: Terminal,
      prompt:
        "Build a complete multi-file Express + TypeScript API feature (`// filename:` per file) with strict runtime payload validation, typed error handling, rate limiting, and integration test suite.",
    },
    {
      title: "Verified Python Algorithm & Sandbox",
      icon: Play,
      prompt:
        "Write a clean, well-typed Python module with comprehensive edge-case tests and execute it in the Python sandbox to verify every assertion passes.",
    },
    {
      title: "Auth, RBAC & Security Audit",
      icon: ShieldCheck,
      prompt:
        "Audit and implement a secure OAuth 2.0 PKCE + session token helper in TypeScript, flag any vulnerabilities by severity, and return hardened drop-in code.",
    },
    {
      title: "Accessible React + Tailwind Component",
      icon: Code2,
      prompt:
        "Build a production-grade React + strict TypeScript component with keyboard navigation, accessible ARIA attributes, smooth virtualization, and zero memory leaks.",
    },
    {
      title: "Clean Multi-File Refactor",
      icon: Wrench,
      prompt:
        "Refactor a callback-heavy module into modular async/await TypeScript with explicit contracts, retry backoff, and clean separation of concerns.",
    },
  ];

  const buildComposedPrompt = () => {
    const clean = quickPrompt.trim();
    const snippet = codeSnippet.trim();
    if (!clean && !snippet) return "";
    const parts = [
      `[Opus Code · Focus: ${focusPrefixes[focusTag].label} · Stack: ${stackTag}]`,
      focusPrefixes[focusTag].prefix,
    ];
    if (clean) parts.push(`Task:\n${clean}`);
    if (snippet) parts.push(`Code / Trace Context:\n\`\`\`\n${snippet}\n\`\`\``);
    return parts.join("\n\n");
  };

  const handleLaunch = (e: React.FormEvent) => {
    e.preventDefault();
    const composed = buildComposedPrompt();
    if (!composed) return;
    onStartCodingPrompt(composed);
    setQuickPrompt("");
    setCodeSnippet("");
  };

  const canRun = Boolean(quickPrompt.trim() || codeSnippet.trim());

  return (
    <div className="mx-auto w-full max-w-[960px] flex-1 overflow-y-auto px-4 sm:px-6 py-6 text-(--ink)">
      <div className="flex flex-wrap items-center justify-between gap-3 mb-5">
        <div>
          <h1 className="flame-prose text-2xl sm:text-3xl font-semibold tracking-tight">
            Opus Code
          </h1>
          <p className="mt-1 text-sm text-(--muted)">
            Claude-caliber software engineering — root-cause tracing, complete multi-file output, zero placeholders, and live Python sandbox verification.
          </p>
        </div>
        <button
          type="button"
          onClick={() => onStartCodingPrompt("", true)}
          className="flame-send opus-press inline-flex items-center gap-1.5 rounded-xl px-4 py-2 text-xs font-semibold"
        >
          <Code2 className="h-3.5 w-3.5" />
          <span>Blank Code Chat</span>
        </button>
      </div>

      {/* Inline Quick Coding Launcher */}
      <form
        onSubmit={handleLaunch}
        className="flame-glass mb-6 rounded-2xl p-4 space-y-3"
      >
        <div className="flex flex-wrap items-center gap-1.5">
          {(Object.keys(focusPrefixes) as Array<keyof typeof focusPrefixes>).map((key) => (
            <button
              key={key}
              type="button"
              onClick={() => setFocusTag(key)}
              className={`opus-press rounded-full px-3 py-1 text-xs font-medium transition-colors ${
                focusTag === key
                  ? "bg-(--accent) text-(--accent-ink)"
                  : "border border-(--hairline) bg-(--field) text-(--muted) hover:text-(--ink)"
              }`}
            >
              {focusPrefixes[key].label}
            </button>
          ))}
        </div>

        <div className="flex flex-wrap items-center gap-1.5 border-t border-(--hairline)/70 pt-2.5">
          <span className="text-[11px] font-medium text-(--muted) mr-1">Stack:</span>
          {stackOptions.map((stack) => (
            <button
              key={stack}
              type="button"
              onClick={() => setStackTag(stack)}
              className={`opus-press rounded-lg px-2.5 py-1 text-[11px] font-medium transition-colors ${
                stackTag === stack
                  ? "bg-(--ink) text-(--base)"
                  : "bg-(--field) text-(--muted) hover:text-(--ink)"
              }`}
            >
              {stack}
            </button>
          ))}
        </div>

        <textarea
          rows={2}
          value={quickPrompt}
          onChange={(e) => setQuickPrompt(e.target.value)}
          onKeyDown={(e) => {
            if (e.key === "Enter" && !e.shiftKey && !codeSnippet.trim()) {
              e.preventDefault();
              const composed = buildComposedPrompt();
              if (composed) {
                onStartCodingPrompt(composed);
                setQuickPrompt("");
              }
            }
          }}
          placeholder={focusPrefixes[focusTag].placeholder}
          className="w-full resize-none rounded-xl border border-(--hairline) bg-(--field) px-3.5 py-2.5 text-sm text-(--ink) outline-none focus:border-(--accent)"
        />

        <div className="flex flex-col sm:flex-row gap-2.5 items-stretch sm:items-end">
          <textarea
            rows={2}
            value={codeSnippet}
            onChange={(e) => setCodeSnippet(e.target.value)}
            placeholder="Optional: paste existing code, stack trace, or schema here…"
            className="min-w-0 flex-1 resize-y rounded-xl border border-(--hairline) bg-(--field) px-3.5 py-2 font-mono text-xs text-(--ink) outline-none focus:border-(--accent)"
          />
          <button
            type="submit"
            disabled={!canRun}
            className="flame-send opus-press inline-flex items-center justify-center gap-1.5 rounded-xl px-4 py-2.5 text-xs font-semibold disabled:opacity-45 shrink-0"
          >
            <span>Run in Opus Code</span>
            <ArrowUp className="h-3.5 w-3.5" />
          </button>
        </div>
      </form>

      <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
        {prompts.map((p, idx) => {
          const Icon = p.icon;
          return (
            <div
              key={idx}
              className="flame-glass rounded-2xl p-4 flex flex-col justify-between hover:border-(--accent)/50 transition-colors"
            >
              <div>
                <div className="flex items-center gap-2 mb-2">
                  <span className="grid h-7 w-7 place-items-center rounded-lg bg-(--accent)/15 text-(--accent)">
                    <Icon className="h-4 w-4" />
                  </span>
                  <span className="text-sm font-semibold">{p.title}</span>
                </div>
                <p className="text-xs text-(--muted) line-clamp-3 leading-relaxed">{p.prompt}</p>
              </div>
              <button
                type="button"
                onClick={() => onStartCodingPrompt(p.prompt)}
                className="opus-press mt-3.5 w-full rounded-xl bg-(--field) py-2 text-xs font-semibold hover:bg-(--accent) hover:text-(--accent-ink) transition-colors"
              >
                Start Session
              </button>
            </div>
          );
        })}
      </div>
    </div>
  );
}

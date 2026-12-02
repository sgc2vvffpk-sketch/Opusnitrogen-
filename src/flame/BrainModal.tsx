import { useEffect, useState } from "react";
import {
  BookOpen,
  Check,
  ChevronDown,
  ChevronRight,
  Copy,
  Cpu,
  GraduationCap,
  Plus,
  RotateCcw,
  ShieldCheck,
  Sparkles,
  Terminal,
  Trash2,
  X,
  Zap,
} from "lucide-react";
import {
  CLAUDE_CODE_CURRICULUM_SECTIONS,
  CLAUDE_CODE_FULL_PROTOCOL,
  CLAUDE_CODE_PRESETS,
  CLAUDE_MD_CANONICAL_SPEC,
  CLAUDE_MD_DEFAULT_FILE_CONTENT,
  DEFAULT_BRAIN,
  DEFAULT_CLAUDE_CODE_BRAIN,
} from "./constants";
import { copyText } from "./utils";

interface BrainModalProps {
  open: boolean;
  brain: string;
  learned: string[];
  learnEnabled: boolean;
  onUpdateBrain: (brain: string) => void;
  onAddLearned?: (item: string) => void;
  onBatchAddLearned?: (items: string[]) => void;
  onDeleteLearned: (index: number) => void;
  onClearLearned: () => void;
  onToggleLearn: (enabled: boolean) => void;
  onClose: () => void;
}

const CORE_CLAUDE_CODE_MEMORIES = [
  "Claude Code Standard: Treat CLAUDE.md as the repository's single source of truth for build commands, style rules, and invariants.",
  "Claude Code Invariant: Always establish 3–5 bullets on module boundaries, schema contracts, and async ordering before emitting code.",
  "Claude Code Completeness: Strictly zero // TODO stubs or omissions. Deliver 100% complete runnable code with // filename headers.",
  "Claude Code Debugging: State root-cause failure in 1–2 crisp sentences, output severity table, provide drop-in fix, and include regression test.",
  "Claude Code Defensive Craft: Stale closure prevention, cleanup on all effects/timers/AbortControllers, and parameterize all SQL queries.",
  "Opus Liquid Glass Mandate: Whenever building ANY web application, tool, dashboard, game, website, or UI component, ALWAYS build with the signature blue liquid glass aesthetic (frosted blur(20px) saturate(160%), 8-18% white tint, 1px light border, top specular rim highlight, and blue glow on hover).",
];

export function BrainModal({
  open,
  brain,
  learned,
  learnEnabled,
  onUpdateBrain,
  onAddLearned,
  onBatchAddLearned,
  onDeleteLearned,
  onClearLearned,
  onToggleLearn,
  onClose,
}: BrainModalProps) {
  const [activeTab, setActiveTab] = useState<"training" | "memory" | "prompt">("training");
  const [draftBrain, setDraftBrain] = useState(brain);
  const [selectedPresetId, setSelectedPresetId] = useState<string>("principal_staff");
  const [expandedCurriculumId, setExpandedCurriculumId] = useState<string | null>("agentic-loop");
  const [newMemoryText, setNewMemoryText] = useState("");
  const [justTrained, setJustTrained] = useState(false);
  const [copiedLabel, setCopiedLabel] = useState<string | null>(null);

  useEffect(() => {
    setDraftBrain(brain);
  }, [brain, open]);

  useEffect(() => {
    if (!open) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape") {
        onUpdateBrain(draftBrain.trim() || DEFAULT_BRAIN);
        onClose();
      }
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [open, draftBrain, onUpdateBrain, onClose]);

  if (!open) return null;

  const handleDone = () => {
    onUpdateBrain(draftBrain.trim() || DEFAULT_BRAIN);
    onClose();
  };

  const handleTrainOpus = () => {
    const targetBrain = DEFAULT_CLAUDE_CODE_BRAIN;
    setDraftBrain(targetBrain);
    onUpdateBrain(targetBrain);

    // Inject core invariants into memory if missing
    if (onBatchAddLearned) {
      const missing = CORE_CLAUDE_CODE_MEMORIES.filter((m) => !learned.includes(m));
      if (missing.length > 0) {
        onBatchAddLearned(missing);
      }
    } else if (onAddLearned) {
      CORE_CLAUDE_CODE_MEMORIES.forEach((m) => {
        if (!learned.includes(m)) {
          onAddLearned(m);
        }
      });
    }

    setJustTrained(true);
    setTimeout(() => setJustTrained(false), 4000);
  };

  const handleApplyPreset = (presetId: string) => {
    const preset = CLAUDE_CODE_PRESETS.find((p) => p.id === presetId);
    if (!preset) return;
    setSelectedPresetId(presetId);
    setDraftBrain(preset.brain);
    onUpdateBrain(preset.brain);
    setJustTrained(true);
    setTimeout(() => setJustTrained(false), 3000);
  };

  const handleAddCustomMemory = () => {
    const clean = newMemoryText.trim();
    if (!clean) return;
    if (onAddLearned) {
      onAddLearned(clean);
    }
    setNewMemoryText("");
  };

  const handleCopy = async (text: string, label: string) => {
    const ok = await copyText(text);
    if (ok) {
      setCopiedLabel(label);
      setTimeout(() => setCopiedLabel(null), 2500);
    }
  };

  return (
    <div
      className="fixed inset-0 z-50 flex flex-col bg-(--base) text-(--ink)"
      style={{
        backgroundImage:
          "radial-gradient(60% 45% at 12% 8%, var(--b1), transparent 70%), radial-gradient(55% 45% at 92% 32%, var(--b2), transparent 70%)",
      }}
      role="dialog"
      aria-modal="true"
      aria-label="opusAi Memory and Claude Code Training Studio"
    >
      {/* Top Header Bar */}
      <div className="flame-glass mx-auto mt-2.5 flex w-[calc(100%-20px)] max-w-4xl items-center justify-between gap-3 rounded-[22px] px-4 py-2.5">
        <div className="flex items-center gap-2.5 min-w-0">
          <div className="grid h-8 w-8 place-items-center rounded-xl bg-(--accent)/15 text-(--accent)">
            <GraduationCap className="h-4.5 w-4.5" />
          </div>
          <div>
            <div className="flex items-center gap-2">
              <h2 className="text-[15px] font-bold tracking-tight">opusAi Training &amp; Memory Studio</h2>
              <span className="hidden sm:inline-flex items-center gap-1 rounded-full border border-emerald-500/30 bg-emerald-500/10 px-2 py-0.5 text-[10px] font-semibold text-emerald-600 dark:text-emerald-400">
                <ShieldCheck className="h-3 w-3" />
                Claude Code Invariants Active
              </span>
            </div>
            <p className="text-[11px] text-(--muted) truncate">
              Trained with Claude Code agentic engineering loop, CLAUDE.md standards, and multi-file rigor.
            </p>
          </div>
        </div>

        <div className="flex items-center gap-2 shrink-0">
          <button
            type="button"
            onClick={handleDone}
            className="rounded-full bg-(--accent) px-4 py-1.5 text-xs font-semibold text-(--accent-ink) hover:opacity-90 transition-opacity"
          >
            Done
          </button>
        </div>
      </div>

      {/* Segmented Tab Bar */}
      <div className="mx-auto mt-3 flex w-[calc(100%-20px)] max-w-4xl items-center justify-start gap-1 rounded-2xl border border-(--gl) bg-(--field) p-1">
        <button
          type="button"
          onClick={() => setActiveTab("training")}
          className={`flex items-center gap-2 rounded-xl px-3.5 py-1.5 text-xs font-semibold transition-all ${
            activeTab === "training"
              ? "bg-(--surface) text-(--ink) shadow-xs"
              : "text-(--muted) hover:text-(--ink)"
          }`}
        >
          <Zap className="h-3.5 w-3.5 text-(--accent)" />
          <span>Claude Code Training</span>
        </button>
        <button
          type="button"
          onClick={() => setActiveTab("memory")}
          className={`flex items-center gap-2 rounded-xl px-3.5 py-1.5 text-xs font-semibold transition-all ${
            activeTab === "memory"
              ? "bg-(--surface) text-(--ink) shadow-xs"
              : "text-(--muted) hover:text-(--ink)"
          }`}
        >
          <Sparkles className="h-3.5 w-3.5 text-amber-500" />
          <span>Learned Memory ({learned.length})</span>
        </button>
        <button
          type="button"
          onClick={() => setActiveTab("prompt")}
          className={`flex items-center gap-2 rounded-xl px-3.5 py-1.5 text-xs font-semibold transition-all ${
            activeTab === "prompt"
              ? "bg-(--surface) text-(--ink) shadow-xs"
              : "text-(--muted) hover:text-(--ink)"
          }`}
        >
          <Terminal className="h-3.5 w-3.5 text-(--muted)" />
          <span>Core Directives Editor</span>
        </button>
      </div>

      {/* Main Body View */}
      <div className="mx-auto flex w-full max-w-4xl flex-1 flex-col gap-5 overflow-y-auto px-4 py-4">
        {justTrained && (
          <div className="flame-glass flex items-center justify-between gap-3 rounded-2xl border border-emerald-500/40 bg-emerald-500/10 px-4 py-3 text-xs text-emerald-700 dark:text-emerald-300 animate-in fade-in">
            <div className="flex items-center gap-2">
              <Check className="h-4 w-4 shrink-0 text-emerald-600 dark:text-emerald-400" />
              <span>
                <strong>Opus Successfully Trained with Claude Code Standards!</strong> Core invariants, agentic loop, and CLAUDE.md directives have been applied.
              </span>
            </div>
          </div>
        )}

        {/* TAB 1: CLAUDE CODE TRAINING */}
        {activeTab === "training" && (
          <div className="space-y-6">
            {/* Master Training Banner */}
            <div className="flame-glass relative overflow-hidden rounded-3xl border border-(--accent)/35 bg-gradient-to-br from-(--accent)/15 via-(--surface) to-cyan-500/10 p-5 sm:p-6 shadow-sm">
              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
                <div className="space-y-1.5">
                  <div className="flex items-center gap-2">
                    <span className="grid h-7 w-7 place-items-center rounded-lg bg-(--accent) text-(--accent-ink)">
                      <Zap className="h-4 w-4" />
                    </span>
                    <h3 className="text-base font-bold tracking-tight">Train Opus with Claude Code</h3>
                  </div>
                  <p className="text-xs text-(--muted) max-w-xl leading-relaxed">
                    Instantly sync opusAi with the complete Claude Code agentic engineering discipline: 5-step loop (Explore &rarr; Plan &rarr; Act &rarr; Verify &rarr; Explain), strict CLAUDE.md adherence, zero-stub output, root-cause severity tables, and cross-file symbol parity.
                  </p>
                </div>

                <div className="flex flex-wrap items-center gap-2 shrink-0">
                  <button
                    type="button"
                    onClick={handleTrainOpus}
                    className="flex items-center gap-2 rounded-2xl bg-(--accent) px-4 py-2.5 text-xs font-bold text-(--accent-ink) shadow-md hover:opacity-90 transition-transform active:scale-95"
                  >
                    <Zap className="h-4 w-4" />
                    <span>Train Opus Now</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => handleCopy(CLAUDE_CODE_FULL_PROTOCOL, "full-protocol")}
                    className="flex items-center gap-1.5 rounded-2xl border border-(--gl) bg-(--field) px-3.5 py-2.5 text-xs font-semibold hover:bg-(--surface)"
                  >
                    {copiedLabel === "full-protocol" ? (
                      <>
                        <Check className="h-3.5 w-3.5 text-emerald-500" />
                        <span>Copied Protocol!</span>
                      </>
                    ) : (
                      <>
                        <Copy className="h-3.5 w-3.5 text-(--muted)" />
                        <span>Copy Full Protocol</span>
                      </>
                    )}
                  </button>
                </div>
              </div>
            </div>

            {/* Role-Specific Claude Code Specialization Presets */}
            <section className="space-y-3">
              <div className="flex items-center justify-between">
                <div>
                  <h4 className="text-sm font-bold flex items-center gap-2">
                    <Cpu className="h-4 w-4 text-(--accent)" />
                    Claude Code Specialization Presets
                  </h4>
                  <p className="text-xs text-(--muted)">
                    Select a targeted engineering specialization trained on Claude Code invariants.
                  </p>
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3">
                {CLAUDE_CODE_PRESETS.map((preset) => {
                  const isSelected = selectedPresetId === preset.id;
                  return (
                    <div
                      key={preset.id}
                      className={`flame-glass flex flex-col justify-between rounded-2xl border p-4 transition-all ${
                        isSelected
                          ? "border-(--accent) bg-(--accent)/8 ring-1 ring-(--accent)/30"
                          : "border-(--gl) bg-(--surface) hover:border-(--accent)/30"
                      }`}
                    >
                      <div className="space-y-2">
                        <div className="flex items-center justify-between gap-2">
                          <span className="rounded-full bg-(--accent)/15 px-2.5 py-0.5 text-[10px] font-semibold text-(--accent)">
                            {preset.badge}
                          </span>
                          {isSelected && (
                            <span className="flex items-center gap-1 text-[11px] font-semibold text-emerald-600 dark:text-emerald-400">
                              <Check className="h-3 w-3" />
                              Active
                            </span>
                          )}
                        </div>
                        <h5 className="text-xs font-bold">{preset.name}</h5>
                        <p className="text-[11px] text-(--muted) leading-relaxed">
                          {preset.summary}
                        </p>
                      </div>

                      <div className="mt-4 pt-3 border-t border-(--hairline) flex items-center justify-between">
                        <button
                          type="button"
                          onClick={() => handleApplyPreset(preset.id)}
                          className={`w-full rounded-xl py-1.5 text-xs font-semibold transition-colors ${
                            isSelected
                              ? "bg-(--accent) text-(--accent-ink)"
                              : "border border-(--gl) bg-(--field) hover:bg-(--surface)"
                          }`}
                        >
                          {isSelected ? "Current Specialization" : "Apply to Opus"}
                        </button>
                      </div>
                    </div>
                  );
                })}
              </div>
            </section>

            {/* Interactive Claude Code Curriculum Modules */}
            <section className="space-y-3 pt-2">
              <div className="flex items-center justify-between">
                <div>
                  <h4 className="text-sm font-bold flex items-center gap-2">
                    <BookOpen className="h-4 w-4 text-emerald-500" />
                    Claude Code Curriculum &amp; Training Material
                  </h4>
                  <p className="text-xs text-(--muted)">
                    Browse the 5 core foundational modules powering opusAi&apos;s software architecture and execution.
                  </p>
                </div>
              </div>

              <div className="space-y-2.5">
                {CLAUDE_CODE_CURRICULUM_SECTIONS.map((sec) => {
                  const isExpanded = expandedCurriculumId === sec.id;
                  return (
                    <div
                      key={sec.id}
                      className="flame-glass rounded-2xl border border-(--gl) bg-(--surface) overflow-hidden transition-all"
                    >
                      <button
                        type="button"
                        onClick={() => setExpandedCurriculumId(isExpanded ? null : sec.id)}
                        className="flex w-full items-center justify-between px-4 py-3 text-left"
                      >
                        <div className="flex items-center gap-2.5 min-w-0">
                          <span className="rounded-full bg-(--accent)/15 px-2 py-0.5 text-[10px] font-semibold text-(--accent) shrink-0">
                            {sec.badge}
                          </span>
                          <div className="min-w-0">
                            <h5 className="text-xs font-bold truncate">{sec.title}</h5>
                            <p className="text-[11px] text-(--muted) truncate">{sec.summary}</p>
                          </div>
                        </div>

                        <div className="flex items-center gap-2 shrink-0">
                          {isExpanded ? (
                            <ChevronDown className="h-4 w-4 text-(--muted)" />
                          ) : (
                            <ChevronRight className="h-4 w-4 text-(--muted)" />
                          )}
                        </div>
                      </button>

                      {isExpanded && (
                        <div className="px-4 pb-4 pt-1 border-t border-(--hairline) space-y-3">
                          <pre className="flame-mono rounded-xl bg-(--field) p-3 text-[11px] leading-relaxed whitespace-pre-wrap text-(--ink) overflow-x-auto">
                            {sec.content}
                          </pre>
                          <div className="flex justify-end gap-2">
                            <button
                              type="button"
                              onClick={() => handleCopy(sec.content, sec.id)}
                              className="inline-flex items-center gap-1.5 rounded-full border border-(--gl) bg-(--field) px-3 py-1 text-[11px] font-semibold hover:bg-(--surface)"
                            >
                              {copiedLabel === sec.id ? (
                                <>
                                  <Check className="h-3 w-3 text-emerald-500" />
                                  <span>Copied Module!</span>
                                </>
                              ) : (
                                <>
                                  <Copy className="h-3 w-3 text-(--muted)" />
                                  <span>Copy Directives</span>
                                </>
                              )}
                            </button>
                          </div>
                        </div>
                      )}
                    </div>
                  );
                })}
              </div>
            </section>

            {/* Quick Reference Documents (CLAUDE.md & Playbook) */}
            <section className="space-y-3 pt-2">
              <h4 className="text-sm font-bold flex items-center gap-2">
                <Terminal className="h-4 w-4 text-cyan-500" />
                Repository Memory Reference Templates
              </h4>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div className="flame-glass rounded-2xl border border-(--gl) bg-(--surface) p-4 space-y-2.5">
                  <div className="flex items-center justify-between">
                    <span className="text-xs font-bold">Default CLAUDE.md Template</span>
                    <button
                      type="button"
                      onClick={() => handleCopy(CLAUDE_MD_DEFAULT_FILE_CONTENT, "claudemd-template")}
                      className="text-[11px] font-semibold text-(--accent) hover:underline flex items-center gap-1"
                    >
                      {copiedLabel === "claudemd-template" ? "Copied!" : "Copy Template"}
                    </button>
                  </div>
                  <p className="text-[11px] text-(--muted)">
                    Production CLAUDE.md with quick commands, architecture boundaries, and non-negotiables.
                  </p>
                </div>

                <div className="flame-glass rounded-2xl border border-(--gl) bg-(--surface) p-4 space-y-2.5">
                  <div className="flex items-center justify-between">
                    <span className="text-xs font-bold">Canonical CLAUDE.md Spec</span>
                    <button
                      type="button"
                      onClick={() => handleCopy(CLAUDE_MD_CANONICAL_SPEC, "claudemd-spec")}
                      className="text-[11px] font-semibold text-(--accent) hover:underline flex items-center gap-1"
                    >
                      {copiedLabel === "claudemd-spec" ? "Copied!" : "Copy Spec"}
                    </button>
                  </div>
                  <p className="text-[11px] text-(--muted)">
                    Detailed specification of required sections, invariants, and style conventions.
                  </p>
                </div>
              </div>
            </section>
          </div>
        )}

        {/* TAB 2: LEARNED MEMORY & FACTS */}
        {activeTab === "memory" && (
          <div className="space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div>
                <h3 className="text-sm font-semibold">Learned automatically from chats &amp; training</h3>
                <p className="text-xs text-(--muted)">
                  opusAi quietly remembers your coding stack, style preferences, project goals, and Claude Code invariants across conversations.
                </p>
              </div>
              {learned.length > 0 && (
                <button
                  type="button"
                  onClick={onClearLearned}
                  className="inline-flex items-center gap-1.5 rounded-full border border-(--gl) bg-(--field) px-3 py-1.5 text-xs font-medium text-(--muted) hover:text-(--ink) whitespace-nowrap shrink-0"
                >
                  <Trash2 className="h-3.5 w-3.5" />
                  Clear all
                </button>
              )}
            </div>

            <label className="inline-flex items-center gap-2 text-xs font-medium text-(--ink) cursor-pointer">
              <input
                type="checkbox"
                checked={learnEnabled}
                onChange={(e) => onToggleLearn(e.target.checked)}
                className="accent-(--accent)"
              />
              Learn automatically from my chats
            </label>

            {/* Quick Add Custom Memory or Invariant */}
            <div className="flex items-center gap-2 pt-1">
              <input
                type="text"
                value={newMemoryText}
                onChange={(e) => setNewMemoryText(e.target.value)}
                onKeyDown={(e) => {
                  if (e.key === "Enter") {
                    e.preventDefault();
                    handleAddCustomMemory();
                  }
                }}
                placeholder="Add a durable preference or repo invariant (e.g. Always use TypeScript strict mode)..."
                className="flex-1 rounded-xl border border-(--gl) bg-(--field) px-3.5 py-2 text-xs outline-none focus:border-(--accent)"
              />
              <button
                type="button"
                onClick={handleAddCustomMemory}
                disabled={!newMemoryText.trim()}
                className="inline-flex items-center gap-1.5 rounded-xl bg-(--accent) px-3.5 py-2 text-xs font-semibold text-(--accent-ink) disabled:opacity-40"
              >
                <Plus className="h-3.5 w-3.5" />
                <span>Add</span>
              </button>
            </div>

            {learned.length === 0 ? (
              <div className="flame-glass rounded-2xl px-4 py-8 text-center text-xs text-(--muted) space-y-3">
                <p>No memories saved yet. Click below to inject the core Claude Code engineering standards into memory!</p>
                <button
                  type="button"
                  onClick={handleTrainOpus}
                  className="inline-flex items-center gap-1.5 rounded-full bg-(--accent) px-4 py-1.5 text-xs font-semibold text-(--accent-ink)"
                >
                  <Zap className="h-3.5 w-3.5" />
                  Inject Claude Code Invariants
                </button>
              </div>
            ) : (
              <div className="flex flex-col gap-2">
                {learned.map((item, idx) => (
                  <div
                    key={`${idx}-${item}`}
                    className="flame-glass flex items-start gap-2.5 rounded-2xl px-3.5 py-2.5 text-sm"
                  >
                    <span className="flex-1 text-xs leading-relaxed">{item}</span>
                    <button
                      type="button"
                      onClick={() => onDeleteLearned(idx)}
                      aria-label="Forget item"
                      className="text-(--muted) hover:text-(--ink) shrink-0 mt-0.5"
                    >
                      <X className="h-4 w-4" />
                    </button>
                  </div>
                ))}
              </div>
            )}
          </div>
        )}

        {/* TAB 3: CORE DIRECTIVES EDITOR */}
        {activeTab === "prompt" && (
          <div className="space-y-4">
            <div className="flex items-center justify-between">
              <div>
                <h3 className="text-sm font-semibold">Active Core System Instructions</h3>
                <p className="text-xs text-(--muted)">
                  Baseline engineering directives applied to opusAi across all chats and project sessions.
                </p>
              </div>
              <button
                type="button"
                onClick={() => setDraftBrain(DEFAULT_CLAUDE_CODE_BRAIN)}
                className="inline-flex items-center gap-1.5 rounded-full border border-(--gl) bg-(--field) px-3 py-1.5 text-xs font-semibold hover:bg-(--surface)"
              >
                <RotateCcw className="h-3.5 w-3.5 text-(--accent)" />
                Reset to Claude Code Default
              </button>
            </div>

            <textarea
              rows={14}
              value={draftBrain}
              onChange={(e) => setDraftBrain(e.target.value)}
              className="flame-mono w-full rounded-2xl border border-(--gl) bg-(--field) px-4 py-3 text-xs leading-relaxed outline-none focus-visible:ring-2 focus-visible:ring-(--accent)"
            />

            <div className="flex items-center justify-between text-xs text-(--muted)">
              <span>{draftBrain.length} characters</span>
              <button
                type="button"
                onClick={() => onUpdateBrain(draftBrain.trim() || DEFAULT_BRAIN)}
                className="rounded-full bg-(--accent) px-4 py-1.5 font-semibold text-(--accent-ink)"
              >
                Save Directives
              </button>
            </div>
          </div>
        )}
      </div>
    </div>
  );
}

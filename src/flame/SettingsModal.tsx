import { useEffect, useRef, useState } from "react";
import {
  Check,
  Download,
  Equal,
  Info,
  Loader2,
  LogOut,
  Moon,
  Palette,
  Shield,
  SlidersHorizontal,
  Sparkles,
  Sun,
  Trash2,
  User,
  Zap,
} from "lucide-react";
import {
  CLAUDE_CODE_PRESETS,
  DEFAULT_BRAIN,
  DEFAULT_CLAUDE_CODE_BRAIN,
  EFFORT_LABELS,
  MODEL_PROFILES,
} from "./constants";
import { calculateAgeFromBirthday, parseBirthdayInput } from "./ageGuard";
import type { ChatSession, EffortLevel, UserProfile } from "./types";
import { blobToImage, canvasToResizedImage, downloadText } from "./utils";

const CORE_CLAUDE_CODE_MEMORIES = [
  "Claude Code Standard: Treat CLAUDE.md as the repository's single source of truth for build commands, style rules, and invariants.",
  "Claude Code Invariant: Always establish 3–5 bullets on module boundaries, schema contracts, and async ordering before emitting code.",
  "Claude Code Completeness: Strictly zero // TODO stubs or omissions. Deliver 100% complete runnable code with // filename headers.",
  "Claude Code Debugging: State root-cause failure in 1–2 crisp sentences, output severity table, provide drop-in fix, and include regression test.",
  "Claude Code Defensive Craft: Stale closure prevention, cleanup on all effects/timers/AbortControllers, and parameterize all SQL queries.",
  "Opus Liquid Glass Mandate: Whenever building ANY web application, tool, dashboard, game, website, or UI component, ALWAYS build with the signature blue liquid glass aesthetic (frosted blur(20px) saturate(160%), 8-18% white tint, 1px light border, top specular rim highlight, and blue glow on hover).",
];

type SettingsTab = "profile" | "instructions" | "appearance" | "memory" | "privacy";

interface SettingsModalProps {
  open: boolean;
  profile: UserProfile;
  effort: EffortLevel;
  tier: 0 | 1 | 2 | 3 | 4 | 5;
  brain: string;
  learn: boolean;
  learned: string[];
  dark: boolean;
  chats: ChatSession[];
  onSaveProfile: (patch: Partial<UserProfile>) => Promise<void>;
  onUpdateWorkspace: (patch: {
    effort?: EffortLevel;
    tier?: 0 | 1 | 2 | 3 | 4 | 5;
    brain?: string;
    learn?: boolean;
    learned?: string[];
  }) => void;
  onToggleDark: (dark: boolean) => void;
  onOpenProjects: () => void;
  onSignOut: () => Promise<void>;
  onDeleteAccount: () => Promise<void>;
  onClose: () => void;
}

export function SettingsModal({
  open,
  profile,
  effort,
  tier,
  brain,
  learn,
  learned,
  dark,
  chats,
  onSaveProfile,
  onUpdateWorkspace,
  onToggleDark,
  onOpenProjects,
  onSignOut,
  onDeleteAccount,
  onClose,
}: SettingsModalProps) {
  const [tab, setTab] = useState<SettingsTab>("profile");
  const [mobileDetailOpen, setMobileDetailOpen] = useState(false);
  const [fullName, setFullName] = useState(profile.fullName);
  const [instructions, setInstructions] = useState(profile.instructions);
  const [photoUrl, setPhotoUrl] = useState(profile.photoUrl || "");
  const [brainDraft, setBrainDraft] = useState(brain);
  const [saving, setSaving] = useState(false);
  const [confirmDelete, setConfirmDelete] = useState(false);
  const [deleting, setDeleting] = useState(false);
  const [showInfo, setShowInfo] = useState(false);
  const [notice, setNotice] = useState<string | null>(null);
  const photoInputRef = useRef<HTMLInputElement | null>(null);

  useEffect(() => {
    if (!open) return;
    setMobileDetailOpen(false);
    setFullName(profile.fullName);
    setInstructions(profile.instructions);
    setPhotoUrl(profile.photoUrl || "");
    setBrainDraft(brain);
    setConfirmDelete(false);
    setNotice(null);
  }, [open, profile, brain]);

  if (!open) return null;

  const initials = (fullName || profile.email || "U")
    .trim()
    .slice(0, 2)
    .toUpperCase();
  const parsedBirthday = parseBirthdayInput(profile.birthday);
  const userAge = calculateAgeFromBirthday(profile.birthday);

  const handlePhotoUpload = async (file: File) => {
    try {
      const { im } = await blobToImage(file);
      const canvas = document.createElement("canvas");
      canvas.width = Math.max(1, im.naturalWidth || 256);
      canvas.height = Math.max(1, im.naturalHeight || 256);
      canvas.getContext("2d")?.drawImage(im, 0, 0, canvas.width, canvas.height);
      const resized = await canvasToResizedImage(canvas, 256, "image/jpeg", 0.86);
      setPhotoUrl(resized.url);
    } catch {
      setNotice("Could not process that photo. Try a PNG or JPG image.");
    }
  };

  const handleSaveAndClose = async () => {
    setSaving(true);
    setNotice(null);
    try {
      const cleanFull = fullName.trim() || "User";
      const cleanNick = cleanFull.split(/\s+/)[0] || cleanFull;
      await onSaveProfile({
        fullName: cleanFull,
        nickname: cleanNick,
        instructions: instructions.trim(),
        photoUrl: photoUrl || undefined,
      });
      if (brainDraft.trim() && brainDraft !== brain) {
        onUpdateWorkspace({ brain: brainDraft.trim() });
      }
      onClose();
    } catch (err) {
      setNotice(err instanceof Error ? err.message : "Failed to save settings.");
    } finally {
      setSaving(false);
    }
  };

  const navItems: Array<{ id: SettingsTab; label: string; icon: typeof User }> = [
    { id: "profile", label: "Profile", icon: User },
    { id: "instructions", label: "Instructions", icon: SlidersHorizontal },
    { id: "appearance", label: "Appearance & Effort", icon: Palette },
    { id: "memory", label: "Memory", icon: Sparkles },
    { id: "privacy", label: "Privacy & Data", icon: Shield },
  ];

  const activeLabel = navItems.find((n) => n.id === tab)?.label || "Profile";

  return (
    <div
      className="fixed inset-0 z-50 flex bg-(--base) text-(--ink)"
      role="dialog"
      aria-modal="true"
      aria-label="Settings and Profile"
    >
      {/* Left Navigation Pane (matching Screenshot 3) */}
      <aside
        className={`${
          mobileDetailOpen ? "hidden sm:flex" : "flex"
        } w-full sm:w-[300px] lg:w-[330px] shrink-0 flex-col border-r border-(--hairline) bg-(--sidebar) p-4`}
      >
        <div className="flex items-center justify-between pb-4">
          <button
            type="button"
            onClick={onClose}
            aria-label="Close settings"
            className="grid h-9 w-9 place-items-center rounded-xl text-(--muted) hover:bg-(--field) hover:text-(--ink)"
          >
            <Equal className="h-4 w-4" />
          </button>
          <h2 className="text-[15px] font-semibold">Settings</h2>
          <button
            type="button"
            onClick={() => setShowInfo((s) => !s)}
            aria-label="Account sync information"
            className="grid h-9 w-9 place-items-center rounded-xl text-(--muted) hover:bg-(--field) hover:text-(--ink)"
          >
            <Info className="h-4 w-4" />
          </button>
        </div>

        {showInfo && (
          <div className="mb-3 rounded-2xl border border-(--accent)/30 bg-(--accent)/10 px-3.5 py-2.5 text-xs text-(--ink)">
            Signed in &amp; backed by Firestore. Your chats, projects, instructions, and memory restore automatically whenever you sign back in.
          </div>
        )}

        <div className="flex items-center justify-between gap-2 rounded-2xl border border-(--hairline) bg-(--surface) px-3.5 py-3">
          <span className="truncate text-[13px] font-medium">{profile.email || "Signed-in account"}</span>
          <span className="shrink-0 rounded-full bg-(--accent) px-2.5 py-0.5 text-[11px] font-semibold text-(--accent-ink)">
            opusAi
          </span>
        </div>

        <div className="mt-3 flex items-center justify-between gap-2 rounded-2xl border border-emerald-500/30 bg-emerald-500/10 px-3.5 py-3">
          <div className="flex items-center gap-2">
            <span className="flex h-2.5 w-2.5 rounded-full bg-emerald-500 animate-pulse" />
            <span className="text-xs font-semibold text-emerald-700 dark:text-emerald-300">Gemini Free Tier Active</span>
          </div>
          <span className="text-[11px] font-medium text-(--muted)">$0.00 / mo</span>
        </div>

        <div className="mt-3 rounded-2xl border border-(--hairline) bg-(--surface) p-4">
          <div className="text-sm font-semibold">opusAi Cloud Sync</div>
          <p className="mt-1 text-xs leading-relaxed text-(--muted)">
            Full access to opusAi Code Specialist, Python sandbox verification, Gmail inbox lookup, live web grounding, and cross-device chat persistence.
          </p>
          <button
            type="button"
            onClick={() => {
              onClose();
              onOpenProjects();
            }}
            className="mt-3 rounded-full bg-(--ink) px-4 py-1.5 text-xs font-semibold text-(--base) hover:opacity-90"
          >
            Manage Projects
          </button>
        </div>

        <div className="mt-5 mb-2 px-2 text-xs font-semibold text-(--muted)">Account</div>

        <nav className="flex-1 space-y-1 overflow-y-auto">
          {navItems.map((item) => {
            const Icon = item.icon;
            const isActive = tab === item.id;
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => {
                  setTab(item.id);
                  setMobileDetailOpen(true);
                }}
                className={`flex w-full items-center gap-3 rounded-2xl px-3.5 py-2.5 text-left text-sm transition-colors ${
                  isActive
                    ? "bg-(--field-active) font-medium text-(--ink)"
                    : "text-(--muted) hover:bg-(--field) hover:text-(--ink)"
                }`}
              >
                <Icon className="h-4 w-4 shrink-0" />
                <span>{item.label}</span>
              </button>
            );
          })}

          <button
            type="button"
            onClick={() => void onSignOut()}
            className="flex w-full items-center gap-3 rounded-2xl px-3.5 py-2.5 text-left text-sm text-(--muted) transition-colors hover:bg-(--field) hover:text-(--ink)"
          >
            <LogOut className="h-4 w-4 shrink-0" />
            <span>Sign out</span>
          </button>
        </nav>

        {/* Mobile quick save button */}
        <div className="mt-3 flex sm:hidden justify-end">
          <button
            type="button"
            onClick={() => void handleSaveAndClose()}
            className="flame-send rounded-full px-4 py-2 text-xs font-semibold"
          >
            Done
          </button>
        </div>
      </aside>

      {/* Right Content Pane */}
      <section
        className={`${
          mobileDetailOpen ? "flex" : "hidden sm:flex"
        } min-w-0 flex-1 flex-col bg-(--base)`}
      >
        <header className="flex items-center justify-between px-6 py-4">
          <button
            type="button"
            onClick={() => setMobileDetailOpen(false)}
            aria-label="Back to settings list"
            className="grid sm:invisible h-9 w-9 place-items-center rounded-xl text-(--muted) hover:bg-(--field) hover:text-(--ink)"
          >
            <Equal className="h-4 w-4" />
          </button>
          <h3 className="text-[15px] font-semibold">{activeLabel}</h3>
          <button
            type="button"
            disabled={saving}
            onClick={() => void handleSaveAndClose()}
            aria-label="Save and close settings"
            className="grid h-9 w-9 place-items-center rounded-xl text-(--muted) hover:bg-(--field) hover:text-(--ink) disabled:opacity-50"
          >
            {saving ? <Loader2 className="h-4 w-4 animate-spin" /> : <Check className="h-5 w-5" />}
          </button>
        </header>

        <div className="mx-auto w-full max-w-[680px] flex-1 overflow-y-auto px-6 pb-12">
          {notice && (
            <div className="mb-4 rounded-2xl border border-red-500/30 bg-red-500/10 px-4 py-2.5 text-xs text-red-600 dark:text-red-300">
              {notice}
            </div>
          )}

          {tab === "profile" && (
            <div className="space-y-6 pt-2">
              <div className="flex flex-col items-center gap-3">
                {photoUrl ? (
                  <img
                    src={photoUrl}
                    alt={fullName}
                    referrerPolicy="no-referrer"
                    className="h-24 w-24 rounded-full border border-(--hairline) object-cover"
                  />
                ) : (
                  <div className="grid h-24 w-24 place-items-center rounded-full border border-(--accent)/35 bg-(--accent)/15 text-2xl font-bold text-(--accent)">
                    {initials}
                  </div>
                )}

                <input
                  ref={photoInputRef}
                  type="file"
                  hidden
                  accept="image/*"
                  onChange={(e) => {
                    const f = e.target.files?.[0];
                    if (f) void handlePhotoUpload(f);
                    e.target.value = "";
                  }}
                />

                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    onClick={() => photoInputRef.current?.click()}
                    className="rounded-full border border-(--hairline) bg-(--surface) px-4 py-1.5 text-xs font-semibold hover:bg-(--field)"
                  >
                    Edit photo
                  </button>
                  {photoUrl && (
                    <button
                      type="button"
                      onClick={() => setPhotoUrl("")}
                      className="rounded-full px-3 py-1.5 text-xs text-(--muted) hover:text-(--ink)"
                    >
                      Remove
                    </button>
                  )}
                </div>
              </div>

              <div className="overflow-hidden rounded-2xl border border-(--hairline) bg-(--surface) divide-y divide-(--hairline)">
                <label className="flex items-center gap-4 px-5 py-4">
                  <span className="w-28 shrink-0 text-sm text-(--muted)">Full name</span>
                  <input
                    type="text"
                    value={fullName}
                    onChange={(e) => setFullName(e.target.value)}
                    placeholder="Your full name"
                    maxLength={80}
                    className="min-w-0 flex-1 bg-transparent text-sm text-(--ink) outline-none"
                  />
                </label>
                <div className="flex items-center justify-between gap-4 px-5 py-4">
                  <span className="w-28 shrink-0 text-sm text-(--muted)">Birthday</span>
                  <span className="min-w-0 flex-1 text-sm text-(--ink) tabular-nums">
                    {parsedBirthday.valid && parsedBirthday.displayDate
                      ? `${parsedBirthday.displayDate}${userAge !== null ? ` · Age ${userAge}` : ""}`
                      : "Not set"}
                  </span>
                </div>
                {profile.email && (
                  <div className="flex items-center justify-between gap-4 px-5 py-4">
                    <span className="w-28 shrink-0 text-sm text-(--muted)">Account</span>
                    <span className="min-w-0 flex-1 truncate text-sm text-(--muted)">
                      {profile.email}
                    </span>
                  </div>
                )}
              </div>
              <p className="-mt-4 px-1 text-xs text-(--muted)">
                {userAge !== null
                  ? `opusAi AI access is matched to Age ${userAge}.`
                  : "Birthday is set during account setup."}
              </p>

              <div className="space-y-2">
                <div className="px-1 text-sm font-medium text-(--muted)">Instructions</div>
                <textarea
                  rows={3}
                  value={instructions}
                  onChange={(e) => setInstructions(e.target.value)}
                  placeholder="How you'd like opusAi to respond"
                  maxLength={4000}
                  className="w-full resize-none rounded-2xl border border-(--hairline) bg-(--surface) px-5 py-4 text-sm text-(--ink) outline-none focus:border-(--accent)"
                />
                <p className="px-1 text-xs text-(--muted)">
                  Your preferences will apply to all conversations.
                </p>
              </div>

              <div className="pt-2">
                {!confirmDelete ? (
                  <button
                    type="button"
                    onClick={() => setConfirmDelete(true)}
                    className="flex w-full items-center gap-3 rounded-2xl border border-(--hairline) bg-(--surface) px-5 py-4 text-left text-sm font-medium text-rose-500 hover:bg-rose-500/10 transition-colors"
                  >
                    <Trash2 className="h-4 w-4" />
                    <span>Delete account</span>
                  </button>
                ) : (
                  <div className="rounded-2xl border border-rose-500/40 bg-rose-500/10 p-4 space-y-3">
                    <div className="text-sm font-semibold text-rose-600 dark:text-rose-300">
                      Delete your opusAi account data permanently?
                    </div>
                    <p className="text-xs text-(--muted)">
                      This removes all saved chats, projects, instructions, and memory from cloud storage and signs you out.
                    </p>
                    <div className="flex items-center gap-2">
                      <button
                        type="button"
                        disabled={deleting}
                        onClick={async () => {
                          setDeleting(true);
                          try {
                            await onDeleteAccount();
                          } catch (err) {
                            setNotice(
                              err instanceof Error
                                ? err.message
                                : "Failed to delete account data."
                            );
                            setDeleting(false);
                          }
                        }}
                        className="rounded-xl bg-rose-600 px-4 py-2 text-xs font-semibold text-white hover:bg-rose-500 disabled:opacity-60"
                      >
                        {deleting ? "Deleting…" : "Confirm delete"}
                      </button>
                      <button
                        type="button"
                        onClick={() => setConfirmDelete(false)}
                        className="rounded-xl border border-(--hairline) bg-(--surface) px-4 py-2 text-xs font-medium"
                      >
                        Cancel
                      </button>
                    </div>
                  </div>
                )}
              </div>
            </div>
          )}

          {tab === "instructions" && (
            <div className="space-y-5 pt-2">
              {/* Claude Code Training Banner */}
              <div className="rounded-2xl border border-(--accent)/35 bg-gradient-to-r from-(--accent)/15 to-cyan-500/10 p-4 space-y-2.5">
                <div className="flex items-center justify-between">
                  <div className="flex items-center gap-2">
                    <Zap className="h-4 w-4 text-(--accent)" />
                    <span className="text-sm font-bold">Claude Code Training &amp; Invariants</span>
                  </div>
                  <span className="rounded-full bg-emerald-500/15 px-2.5 py-0.5 text-[10px] font-semibold text-emerald-600 dark:text-emerald-400">
                    Trained &amp; Active
                  </span>
                </div>
                <p className="text-xs text-(--muted) leading-relaxed">
                  Equips opusAi with the full Claude Code agentic engineering discipline: 5-step loop (Explore &rarr; Plan &rarr; Act &rarr; Verify &rarr; Explain), strict CLAUDE.md compliance, zero stubs, and root-cause severity tables.
                </p>
                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    onClick={() => {
                      setBrainDraft(DEFAULT_CLAUDE_CODE_BRAIN);
                      onUpdateWorkspace({ brain: DEFAULT_CLAUDE_CODE_BRAIN });
                    }}
                    className="rounded-xl bg-(--accent) px-3 py-1.5 text-xs font-semibold text-(--accent-ink)"
                  >
                    Train Opus with Default Claude Code
                  </button>
                </div>
              </div>

              {/* Claude Code Role Specializations */}
              <div className="space-y-2">
                <div className="text-sm font-semibold">Claude Code Role Specializations</div>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                  {CLAUDE_CODE_PRESETS.map((preset) => (
                    <button
                      key={preset.id}
                      type="button"
                      onClick={() => {
                        setBrainDraft(preset.brain);
                        onUpdateWorkspace({ brain: preset.brain });
                      }}
                      className="rounded-xl border border-(--hairline) bg-(--surface) p-3 text-left hover:border-(--accent)/50 transition-colors"
                    >
                      <div className="flex items-center justify-between gap-1">
                        <span className="text-xs font-bold truncate">{preset.name}</span>
                        <span className="rounded-full bg-(--accent)/15 px-2 py-0.5 text-[9px] font-semibold text-(--accent) shrink-0">
                          {preset.badge}
                        </span>
                      </div>
                      <p className="mt-1 text-[11px] text-(--muted) leading-snug line-clamp-2">
                        {preset.summary}
                      </p>
                    </button>
                  ))}
                </div>
              </div>

              <div className="space-y-2">
                <div className="text-sm font-semibold">How you&apos;d like opusAi to respond</div>
                <textarea
                  rows={3}
                  value={instructions}
                  onChange={(e) => setInstructions(e.target.value)}
                  placeholder="Preferred tone, formatting, tech stack, or role..."
                  className="w-full rounded-2xl border border-(--hairline) bg-(--surface) p-4 text-sm outline-none focus:border-(--accent)"
                />
              </div>

              <div className="space-y-2">
                <div className="flex items-center justify-between">
                  <div className="text-sm font-semibold">Active Core System Prompt</div>
                  <button
                    type="button"
                    onClick={() => setBrainDraft(DEFAULT_CLAUDE_CODE_BRAIN)}
                    className="text-xs font-medium text-(--accent) hover:underline"
                  >
                    Reset to Claude Code Default
                  </button>
                </div>
                <textarea
                  rows={8}
                  value={brainDraft}
                  onChange={(e) => setBrainDraft(e.target.value)}
                  className="w-full rounded-2xl border border-(--hairline) bg-(--surface) p-4 text-xs leading-relaxed outline-none focus:border-(--accent)"
                />
              </div>
            </div>
          )}

          {tab === "appearance" && (
            <div className="space-y-6 pt-2">
              <div className="space-y-2">
                <div className="text-sm font-semibold">Theme</div>
                <div className="grid grid-cols-2 gap-3">
                  <button
                    type="button"
                    onClick={() => onToggleDark(false)}
                    className={`flex items-center gap-3 rounded-2xl border p-4 text-left ${
                      !dark
                        ? "border-(--accent) bg-(--accent)/10"
                        : "border-(--hairline) bg-(--surface)"
                    }`}
                  >
                    <Sun className="h-4 w-4 text-(--accent)" />
                    <div>
                      <div className="text-sm font-semibold">Light</div>
                      <div className="text-xs text-(--muted)">Crisp studio canvas</div>
                    </div>
                  </button>
                  <button
                    type="button"
                    onClick={() => onToggleDark(true)}
                    className={`flex items-center gap-3 rounded-2xl border p-4 text-left ${
                      dark
                        ? "border-(--accent) bg-(--accent)/10"
                        : "border-(--hairline) bg-(--surface)"
                    }`}
                  >
                    <Moon className="h-4 w-4 text-(--accent)" />
                    <div>
                      <div className="text-sm font-semibold">Dark</div>
                      <div className="text-xs text-(--muted)">Obsidian studio surface</div>
                    </div>
                  </button>
                </div>
              </div>

              <div className="space-y-2">
                <div className="text-sm font-semibold">Default Reasoning Effort</div>
                <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
                  {(["low", "medium", "high", "max"] as const).map((lvl) => (
                    <button
                      key={lvl}
                      type="button"
                      onClick={() => onUpdateWorkspace({ effort: lvl })}
                      className={`rounded-2xl border p-3 text-left transition-colors ${
                        effort === lvl
                          ? "border-(--accent) bg-(--accent)/12 text-(--ink)"
                          : "border-(--hairline) bg-(--surface) text-(--muted) hover:text-(--ink)"
                      }`}
                    >
                      <div className="text-xs font-semibold uppercase tracking-wide">
                        {EFFORT_LABELS[lvl].label}
                      </div>
                      <div className="mt-1 text-[11px] leading-snug">
                        {EFFORT_LABELS[lvl].summary}
                      </div>
                    </button>
                  ))}
                </div>
              </div>

              <div className="space-y-2">
                <div className="text-sm font-semibold">Default Model Router</div>
                <div className="space-y-1.5">
                  {MODEL_PROFILES.map((mp) => (
                    <button
                      key={mp.tier}
                      type="button"
                      onClick={() => onUpdateWorkspace({ tier: mp.tierIndex })}
                      className={`flex w-full items-center justify-between rounded-2xl border px-4 py-3 text-left ${
                        tier === mp.tierIndex
                          ? "border-(--accent) bg-(--accent)/10"
                          : "border-(--hairline) bg-(--surface)"
                      }`}
                    >
                      <div>
                        <div className="text-xs font-semibold">{mp.title}</div>
                        <div className="text-[11px] text-(--muted)">{mp.summary}</div>
                      </div>
                      {tier === mp.tierIndex && (
                        <Check className="h-4 w-4 text-(--accent)" />
                      )}
                    </button>
                  ))}
                </div>
              </div>
            </div>
          )}

          {tab === "memory" && (
            <div className="space-y-5 pt-2">
              <div className="flex items-center justify-between rounded-2xl border border-(--hairline) bg-(--surface) p-4">
                <div>
                  <div className="text-sm font-semibold">Automatic Cross-Chat Memory</div>
                  <div className="text-xs text-(--muted)">
                    Remembers durable stack preferences and workflows across sessions.
                  </div>
                </div>
                <button
                  type="button"
                  onClick={() => onUpdateWorkspace({ learn: !learn })}
                  className={`rounded-full px-3.5 py-1.5 text-xs font-semibold ${
                    learn
                      ? "bg-(--accent) text-(--accent-ink)"
                      : "border border-(--hairline) bg-(--field) text-(--muted)"
                  }`}
                >
                  {learn ? "On" : "Off"}
                </button>
              </div>

              <div className="flex items-center justify-between">
                <div className="text-xs font-semibold text-(--muted)">
                  Saved facts ({learned.length})
                </div>
                <div className="flex items-center gap-3">
                  <button
                    type="button"
                    onClick={() => {
                      const missing = CORE_CLAUDE_CODE_MEMORIES.filter((m) => !learned.includes(m));
                      if (missing.length > 0) {
                        onUpdateWorkspace({ learned: [...learned, ...missing] });
                      }
                    }}
                    className="text-xs font-semibold text-(--accent) hover:underline flex items-center gap-1"
                  >
                    <Zap className="h-3 w-3" />
                    Inject Claude Code Invariants
                  </button>
                  {learned.length > 0 && (
                    <button
                      type="button"
                      onClick={() => onUpdateWorkspace({ learned: [] })}
                      className="text-xs text-rose-500 hover:underline"
                    >
                      Clear all
                    </button>
                  )}
                </div>
              </div>

              {learned.length === 0 ? (
                <div className="rounded-2xl border border-(--hairline) bg-(--surface) p-6 text-center text-xs text-(--muted)">
                  Nothing memorized yet. As you chat with opusAi, helpful coding and style preferences appear here.
                </div>
              ) : (
                <div className="space-y-2">
                  {learned.map((item, idx) => (
                    <div
                      key={`${idx}-${item}`}
                      className="flex items-start justify-between gap-3 rounded-2xl border border-(--hairline) bg-(--surface) px-4 py-3 text-xs"
                    >
                      <span className="leading-relaxed">{item}</span>
                      <button
                        type="button"
                        onClick={() =>
                          onUpdateWorkspace({
                            learned: learned.filter((_, i) => i !== idx),
                          })
                        }
                        aria-label="Forget memory item"
                        className="text-(--muted) hover:text-rose-500"
                      >
                        <Trash2 className="h-3.5 w-3.5" />
                      </button>
                    </div>
                  ))}
                </div>
              )}
            </div>
          )}

          {tab === "privacy" && (
            <div className="space-y-4 pt-2">
              <div className="rounded-2xl border border-(--hairline) bg-(--surface) p-5 space-y-2">
                <div className="text-sm font-semibold">Private User Storage</div>
                <p className="text-xs leading-relaxed text-(--muted)">
                  All conversations, project workspaces, instructions, and memory are scoped strictly to your authenticated Firebase user ID and encrypted in transit. Temporary (Ghost) chats never touch the database.
                </p>
              </div>

              <button
                type="button"
                onClick={() =>
                  downloadText(
                    `opus-export-${new Date().toISOString().slice(0, 10)}.json`,
                    JSON.stringify({ profile, chats }, null, 2),
                    "application/json"
                  )
                }
                className="flex w-full items-center justify-between rounded-2xl border border-(--hairline) bg-(--surface) px-5 py-4 text-sm font-medium hover:bg-(--field)"
              >
                <span>Export all conversations &amp; settings (JSON)</span>
                <Download className="h-4 w-4 text-(--accent)" />
              </button>
            </div>
          )}
        </div>
      </section>
    </div>
  );
}

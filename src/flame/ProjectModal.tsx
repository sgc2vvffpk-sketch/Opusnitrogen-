import { useEffect, useRef, useState } from "react";
import {
  Check,
  FileText,
  FolderKanban,
  Plus,
  Trash2,
  Upload,
  X,
} from "lucide-react";
import type { ProjectContextFile, ProjectWorkspace } from "./types";
import { readUploadedFile } from "./utils";

interface ProjectModalProps {
  open: boolean;
  projects: ProjectWorkspace[];
  activeProjectId: string;
  onSelectProject: (id: string) => void;
  onCreateProject: (name: string) => void;
  onUpdateProject: (id: string, patch: Partial<ProjectWorkspace>) => void;
  onDeleteProject: (id: string) => void;
  onClose: () => void;
}

export function ProjectModal({
  open,
  projects,
  activeProjectId,
  onSelectProject,
  onCreateProject,
  onUpdateProject,
  onDeleteProject,
  onClose,
}: ProjectModalProps) {
  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const [newName, setNewName] = useState("");
  const [notice, setNotice] = useState<string | null>(null);
  const [pasteOpen, setPasteOpen] = useState(false);
  const [pasteTitle, setPasteTitle] = useState("");
  const [pasteBody, setPasteBody] = useState("");

  const active =
    projects.find((p) => p.id === activeProjectId) ?? projects[0];

  useEffect(() => {
    if (!open) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape") onClose();
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [open, onClose]);

  if (!open || !active) return null;

  const handleUploadContextFiles = async (fileList: FileList | null) => {
    if (!fileList || fileList.length === 0) return;
    setNotice(null);
    const additions: ProjectContextFile[] = [];
    for (const file of Array.from(fileList)) {
      const res = await readUploadedFile(file);
      if (res.error) {
        setNotice(res.error);
        continue;
      }
      if (res.attachment?.file?.text) {
        additions.push({
          id: `${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
          name: res.attachment.file.name,
          mimeType: res.attachment.file.mimeType || "text/plain",
          text: res.attachment.file.text.slice(0, 40000),
          addedAt: Date.now(),
        });
      } else {
        setNotice(
          `"${file.name}" is binary or image-only; project knowledge stores text, code, Markdown, JSON, CSV, or DOCX files.`
        );
      }
    }
    if (additions.length > 0) {
      onUpdateProject(active.id, {
        files: [...active.files, ...additions].slice(-16),
        updatedAt: Date.now(),
      });
    }
  };

  const handleAddPastedDoc = () => {
    const body = pasteBody.trim();
    if (!body) return;
    const doc: ProjectContextFile = {
      id: `${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
      name: pasteTitle.trim() || "Project Spec.md",
      mimeType: "text/markdown",
      text: body.slice(0, 40000),
      addedAt: Date.now(),
    };
    onUpdateProject(active.id, {
      files: [...active.files, doc].slice(-16),
      updatedAt: Date.now(),
    });
    setPasteTitle("");
    setPasteBody("");
    setPasteOpen(false);
  };

  return (
    <div
      className="fixed inset-0 z-50 flex flex-col bg-(--base)"
      style={{
        backgroundImage:
          "radial-gradient(60% 45% at 12% 8%, var(--b1), transparent 70%), radial-gradient(55% 45% at 92% 32%, var(--b2), transparent 70%)",
      }}
      role="dialog"
      aria-modal="true"
      aria-label="Projects & Long-Term Context"
    >
      <div className="flame-glass mx-auto mt-2.5 flex w-[calc(100%-20px)] max-w-5xl items-center gap-3 rounded-[22px] px-4 py-2">
        <FolderKanban className="h-4 w-4 text-(--accent) shrink-0" />
        <h2 className="flex-1 text-base font-semibold">
          Projects &amp; Long-Term Context
        </h2>
        <button
          type="button"
          onClick={onClose}
          className="rounded-full bg-(--accent) px-4 py-1.5 text-xs font-semibold text-(--accent-ink) whitespace-nowrap shrink-0"
        >
          Done
        </button>
      </div>

      <div className="mx-auto grid w-full max-w-5xl flex-1 gap-4 overflow-y-auto px-4 py-5 md:grid-cols-[260px_1fr]">
        {/* Project List */}
        <div className="space-y-3">
          <form
            onSubmit={(e) => {
              e.preventDefault();
              const clean = newName.trim();
              if (!clean) return;
              onCreateProject(clean);
              setNewName("");
            }}
            className="flex gap-1.5"
          >
            <input
              type="text"
              value={newName}
              onChange={(e) => setNewName(e.target.value)}
              placeholder="New project name…"
              className="min-w-0 flex-1 rounded-xl border border-(--gl) bg-(--field) px-3 py-2 text-xs outline-none focus-visible:ring-2 focus-visible:ring-(--accent)"
            />
            <button
              type="submit"
              aria-label="Create project"
              className="flame-send grid h-9 w-9 place-items-center rounded-xl shrink-0"
            >
              <Plus className="h-4 w-4" />
            </button>
          </form>

          <div className="space-y-1.5">
            {projects.map((proj) => {
              const isSelected = proj.id === active.id;
              return (
                <div
                  key={proj.id}
                  className={`flame-glass flex items-center gap-2 rounded-2xl px-3 py-2.5 transition-colors ${
                    isSelected ? "border-(--accent)" : ""
                  }`}
                >
                  <button
                    type="button"
                    onClick={() => onSelectProject(proj.id)}
                    className="min-w-0 flex-1 text-left"
                  >
                    <div className="flex items-center gap-1.5">
                      <span className="truncate text-sm font-semibold">
                        {proj.name}
                      </span>
                      {isSelected && (
                        <Check className="h-3.5 w-3.5 text-(--accent) shrink-0" />
                      )}
                    </div>
                    <div className="text-[11px] text-(--muted) tabular-nums">
                      {proj.files.length} file{proj.files.length === 1 ? "" : "s"}
                    </div>
                  </button>
                  {projects.length > 1 && (
                    <button
                      type="button"
                      onClick={() => onDeleteProject(proj.id)}
                      aria-label={`Delete ${proj.name}`}
                      className="rounded-lg p-1 text-(--muted) hover:text-(--ink)"
                    >
                      <Trash2 className="h-3.5 w-3.5" />
                    </button>
                  )}
                </div>
              );
            })}
          </div>
        </div>

        {/* Active Project Details */}
        <div className="flame-glass flex flex-col gap-4 rounded-[24px] p-5">
          <div className="grid gap-3 sm:grid-cols-2">
            <div>
              <label className="mb-1 block text-xs font-semibold text-(--muted)">
                Project Name
              </label>
              <input
                type="text"
                value={active.name}
                onChange={(e) =>
                  onUpdateProject(active.id, {
                    name: e.target.value,
                    updatedAt: Date.now(),
                  })
                }
                className="w-full rounded-xl border border-(--gl) bg-(--field) px-3 py-2 text-sm font-medium outline-none focus-visible:ring-2 focus-visible:ring-(--accent)"
              />
            </div>
            <div>
              <label className="mb-1 block text-xs font-semibold text-(--muted)">
                Goal / Summary
              </label>
              <input
                type="text"
                value={active.description}
                onChange={(e) =>
                  onUpdateProject(active.id, {
                    description: e.target.value,
                    updatedAt: Date.now(),
                  })
                }
                placeholder="e.g. TypeScript SaaS platform & API"
                className="w-full rounded-xl border border-(--gl) bg-(--field) px-3 py-2 text-sm outline-none focus-visible:ring-2 focus-visible:ring-(--accent)"
              />
            </div>
          </div>

          <div>
            <label className="mb-1 block text-xs font-semibold text-(--muted)">
              Persistent Project Instructions
            </label>
            <p className="mb-2 text-xs text-(--muted)">
              Applied automatically to every conversation inside this project (stack, architecture rules, formatting, domain terms).
            </p>
            <textarea
              rows={5}
              value={active.instructions}
              onChange={(e) =>
                onUpdateProject(active.id, {
                  instructions: e.target.value,
                  updatedAt: Date.now(),
                })
              }
              placeholder="e.g. Use React 19, strict TypeScript, Tailwind v4, PostgreSQL with Drizzle ORM. Always include edge-case unit tests."
              className="w-full rounded-2xl border border-(--gl) bg-(--field) px-3.5 py-2.5 text-sm leading-relaxed outline-none focus-visible:ring-2 focus-visible:ring-(--accent)"
            />
          </div>

          <div className="space-y-2.5 border-t border-(--hairline) pt-3">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div>
                <h3 className="text-sm font-semibold">Project Knowledge Files</h3>
                <p className="text-xs text-(--muted)">
                  Attach specs, schemas, code, or DOCX files so Opus remembers them across chats.
                </p>
              </div>
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={() => setPasteOpen((p) => !p)}
                  className="inline-flex items-center gap-1.5 rounded-full border border-(--gl) bg-(--field) px-3 py-1.5 text-xs font-medium hover:opacity-85 whitespace-nowrap shrink-0"
                >
                  Paste Reference
                </button>
                <button
                  type="button"
                  onClick={() => fileInputRef.current?.click()}
                  className="inline-flex items-center gap-1.5 rounded-full bg-(--accent) px-3.5 py-1.5 text-xs font-semibold text-(--accent-ink) whitespace-nowrap shrink-0"
                >
                  <Upload className="h-3.5 w-3.5" />
                  Add Files
                </button>
              </div>
            </div>

            {notice && (
              <div className="rounded-xl bg-rose-500/10 px-3 py-2 text-xs text-rose-600 dark:text-rose-300">
                {notice}
              </div>
            )}

            {pasteOpen && (
              <div className="space-y-2 rounded-2xl border border-(--hairline) bg-(--field) p-3">
                <input
                  type="text"
                  value={pasteTitle}
                  onChange={(e) => setPasteTitle(e.target.value)}
                  placeholder="Document name (e.g. api-contract.md)"
                  className="w-full rounded-xl border border-(--gl) bg-(--base) px-3 py-1.5 text-xs outline-none"
                />
                <textarea
                  rows={4}
                  value={pasteBody}
                  onChange={(e) => setPasteBody(e.target.value)}
                  placeholder="Paste architecture notes, schema, API spec, or code…"
                  className="flame-mono w-full rounded-xl border border-(--gl) bg-(--base) p-2.5 text-xs outline-none"
                />
                <div className="flex justify-end gap-2">
                  <button
                    type="button"
                    onClick={() => setPasteOpen(false)}
                    className="rounded-full border border-(--gl) px-3 py-1 text-xs"
                  >
                    Cancel
                  </button>
                  <button
                    type="button"
                    onClick={handleAddPastedDoc}
                    className="rounded-full bg-(--accent) px-3.5 py-1 text-xs font-semibold text-(--accent-ink)"
                  >
                    Save to Project
                  </button>
                </div>
              </div>
            )}

            {active.files.length === 0 ? (
              <div className="rounded-2xl border border-dashed border-(--hairline) px-4 py-6 text-center text-xs text-(--muted)">
                No knowledge files attached to this project yet.
              </div>
            ) : (
              <div className="grid gap-2 sm:grid-cols-2">
                {active.files.map((pf) => (
                  <div
                    key={pf.id}
                    className="flex items-center gap-2.5 rounded-2xl border border-(--hairline) bg-(--field) px-3 py-2"
                  >
                    <FileText className="h-4 w-4 text-(--accent) shrink-0" />
                    <div className="min-w-0 flex-1">
                      <div className="truncate text-xs font-semibold">{pf.name}</div>
                      <div className="text-[11px] text-(--muted) tabular-nums">
                        {pf.text.length.toLocaleString()} chars
                      </div>
                    </div>
                    <button
                      type="button"
                      onClick={() =>
                        onUpdateProject(active.id, {
                          files: active.files.filter((f) => f.id !== pf.id),
                          updatedAt: Date.now(),
                        })
                      }
                      aria-label={`Remove ${pf.name}`}
                      className="rounded-lg p-1 text-(--muted) hover:text-(--ink)"
                    >
                      <X className="h-3.5 w-3.5" />
                    </button>
                  </div>
                ))}
              </div>
            )}

            <input
              ref={fileInputRef}
              type="file"
              hidden
              multiple
              accept=".txt,.md,.json,.csv,.yaml,.yml,.xml,.html,.docx,.ts,.tsx,.js,.jsx,.py,.sql,.css,.go,.rs,.java"
              onChange={(e) => {
                void handleUploadContextFiles(e.target.files);
                e.target.value = "";
              }}
            />
          </div>
        </div>
      </div>
    </div>
  );
}

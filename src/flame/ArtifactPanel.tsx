import { useEffect, useMemo, useRef, useState } from "react";
import ReactMarkdown from "react-markdown";
import remarkGfm from "remark-gfm";
import {
  AlertTriangle,
  Check,
  Code2,
  Copy,
  Download,
  Eye,
  FileDown,
  Maximize2,
  Minimize2,
  Monitor,
  Pencil,
  RotateCw,
  Smartphone,
  Tablet,
  Video,
  Wrench,
  X,
} from "lucide-react";
import type { ArtifactItem } from "./artifacts";
import { exportDocumentToPdf, exportImagesToPdf } from "./pdfConverter";
import {
  blobToImage,
  copyText,
  downloadBlob,
  downloadText,
  svgToDataUrl,
  svgToPngBlob,
} from "./utils";

interface ArtifactPanelProps {
  artifact: ArtifactItem | null;
  expanded: boolean;
  onToggleExpand: () => void;
  onClose: () => void;
  onFixError?: (errorSummary: string, htmlCode: string) => void;
  onOpenEditor?: (blob: Blob) => void;
}

type ViewportSize = "full" | "tablet" | "mobile";
type PanelTab = "preview" | "code";

function injectErrorBridge(html: string): string {
  const bridge = `<script>(function(){try{window.addEventListener('error',function(e){parent.postMessage({opusPreviewError:(e&&e.message?e.message:'Script error')+(e&&e.lineno?' (line '+e.lineno+')':'')},'*');});window.addEventListener('unhandledrejection',function(e){var r=e&&e.reason;parent.postMessage({opusPreviewError:'Unhandled promise: '+(r&&r.message?r.message:String(r))},'*');});}catch(_){}})();<\/script>`;
  if (/<head[^>]*>/i.test(html)) {
    return html.replace(/<head[^>]*>/i, (m) => `${m}${bridge}`);
  }
  if (/<html[^>]*>/i.test(html)) {
    return html.replace(/<html[^>]*>/i, (m) => `${m}<head>${bridge}</head>`);
  }
  if (/<!doctype html[^>]*>/i.test(html)) {
    return html.replace(/<!doctype html[^>]*>/i, (m) => `${m}${bridge}`);
  }
  return `${bridge}${html}`;
}

function slugify(text: string): string {
  return (
    text
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, "-")
      .replace(/^-|-$/g, "") || "opus-artifact"
  );
}

export function ArtifactPanel({
  artifact,
  expanded,
  onToggleExpand,
  onClose,
  onFixError,
  onOpenEditor,
}: ArtifactPanelProps) {
  const iframeRef = useRef<HTMLIFrameElement | null>(null);
  const [tab, setTab] = useState<PanelTab>("preview");
  const [viewport, setViewport] = useState<ViewportSize>("full");
  const [reloadKey, setReloadKey] = useState(0);
  const [runtimeError, setRuntimeError] = useState<string | null>(null);
  const [videoBlob, setVideoBlob] = useState<Blob | null>(null);
  const [copied, setCopied] = useState(false);
  const [svgBg, setSvgBg] = useState<"light" | "dark">("light");

  useEffect(() => {
    setRuntimeError(null);
    setVideoBlob(null);
    setReloadKey(0);
    setTab(artifact?.kind === "code" ? "code" : "preview");
  }, [artifact?.id, artifact?.kind]);

  useEffect(() => {
    const onMessage = (e: MessageEvent) => {
      if (!iframeRef.current || e.source !== iframeRef.current.contentWindow) return;
      const data = e.data as {
        opusVideo?: unknown;
        flameVideo?: unknown;
        opusPreviewError?: unknown;
        flamePreviewError?: unknown;
      } | null;
      const incomingVideo = data?.opusVideo ?? data?.flameVideo;
      if (
        incomingVideo instanceof Blob &&
        incomingVideo.size > 0 &&
        incomingVideo.size < 150e6
      ) {
        setVideoBlob(incomingVideo);
      }
      const incomingError = data?.opusPreviewError ?? data?.flamePreviewError;
      if (typeof incomingError === "string" && incomingError) {
        setRuntimeError(incomingError);
      }
    };
    window.addEventListener("message", onMessage);
    return () => window.removeEventListener("message", onMessage);
  }, []);

  useEffect(() => {
    if (!artifact) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape" && expanded) {
        onToggleExpand();
      }
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [artifact, expanded, onToggleExpand]);

  const instrumentedCode = useMemo(
    () =>
      artifact?.kind === "html" && artifact.closed
        ? injectErrorBridge(artifact.content)
        : "",
    [artifact]
  );

  if (!artifact) return null;

  const slug = slugify(artifact.title);
  const hasPreview = artifact.kind !== "code";
  const lineCount = artifact.content ? artifact.content.split("\n").length : 0;

  const frameWidthClass =
    viewport === "mobile"
      ? "w-[390px] max-w-full rounded-[24px] border border-(--gl) shadow-2xl"
      : viewport === "tablet"
      ? "w-[768px] max-w-full rounded-[20px] border border-(--gl) shadow-2xl"
      : "w-full";

  const handleDownload = async () => {
    if (artifact.kind === "html") {
      downloadText(`${slug}.html`, artifact.content, "text/html;charset=utf-8");
      return;
    }
    if (artifact.kind === "svg") {
      downloadText(`${slug}.svg`, artifact.content, "image/svg+xml;charset=utf-8");
      return;
    }
    if (artifact.kind === "markdown") {
      downloadText(`${slug}.md`, artifact.content, "text/markdown;charset=utf-8");
      return;
    }
    downloadText(`${slug}.${artifact.language || "txt"}`, artifact.content);
  };

  const handleSvgPng = async () => {
    try {
      const blob = await svgToPngBlob(artifact.content);
      downloadBlob(`${slug}.png`, blob);
    } catch {
      // Ignore export error
    }
  };

  const handleSvgEdit = async () => {
    if (!onOpenEditor) return;
    try {
      const blob = await svgToPngBlob(artifact.content);
      onOpenEditor(blob);
    } catch {
      // Ignore
    }
  };

  const handleExportPdf = async () => {
    if (artifact.kind === "svg") {
      try {
        const blob = await svgToPngBlob(artifact.content);
        const { im, url } = await blobToImage(blob);
        exportImagesToPdf(
          [
            {
              dataUrl: url,
              width: im.naturalWidth || 1024,
              height: im.naturalHeight || 1024,
            },
          ],
          { filename: slug }
        );
      } catch {
        // Ignore
      }
      return;
    }
    exportDocumentToPdf({
      title: artifact.title,
      content: artifact.content,
      isHtml: artifact.kind === "html",
      filename: slug,
    });
  };

  const containerClass = expanded
    ? "fixed inset-0 z-50 flex flex-col bg-(--base)"
    : "fixed inset-0 z-40 flex flex-col bg-(--base) lg:static lg:z-auto lg:h-full lg:w-[58%] lg:min-w-[460px] lg:border-l lg:border-(--hairline) lg:bg-(--base)/90 lg:backdrop-blur-md";

  return (
    <section aria-label={artifact.title} className={containerClass}>
      <div className="flame-glass mx-2.5 mt-2.5 flex flex-wrap items-center gap-2 rounded-[20px] px-3 py-2">
        <div className="flex items-center gap-2.5 min-w-0 flex-1">
          <div className="grid h-8 w-8 shrink-0 place-items-center rounded-xl bg-(--artifact-badge) text-(--artifact-badge-ink)">
            <svg viewBox="0 0 24 24" className="h-4 w-4" fill="none" stroke="currentColor" strokeWidth="1.9" strokeLinecap="round" strokeLinejoin="round">
              <rect x="7" y="4" width="12" height="14" rx="2.5" />
              <path d="M5 8v10a2.5 2.5 0 0 0 2.5 2.5H16" />
            </svg>
          </div>
          <div className="min-w-0">
            <h2 className="truncate text-sm font-semibold text-(--ink)">
              {artifact.title}
            </h2>
            <p className="text-[11px] text-(--muted)">
              {artifact.closed
                ? `${artifact.kind.toUpperCase()} Artifact · ${lineCount} lines`
                : `Creating artifact… · ${lineCount} lines`}
            </p>
          </div>
        </div>

        {hasPreview && (
          <div className="flex items-center gap-0.5 rounded-full border border-(--gl) bg-(--field) p-0.5">
            <button
              type="button"
              onClick={() => setTab("preview")}
              className={`inline-flex items-center gap-1 rounded-full px-2.5 py-1 text-xs font-medium whitespace-nowrap transition-colors ${
                tab === "preview"
                  ? "bg-(--accent) text-(--accent-ink)"
                  : "text-(--muted) hover:text-(--ink)"
              }`}
            >
              <Eye className="h-3.5 w-3.5" />
              Preview
            </button>
            <button
              type="button"
              onClick={() => setTab("code")}
              className={`inline-flex items-center gap-1 rounded-full px-2.5 py-1 text-xs font-medium whitespace-nowrap transition-colors ${
                tab === "code"
                  ? "bg-(--accent) text-(--accent-ink)"
                  : "text-(--muted) hover:text-(--ink)"
              }`}
            >
              <Code2 className="h-3.5 w-3.5" />
              Code
            </button>
          </div>
        )}

        {tab === "preview" && artifact.kind === "html" && (
          <div className="hidden md:flex items-center gap-0.5 rounded-full border border-(--gl) bg-(--field) p-0.5">
            <button
              type="button"
              title="Desktop view"
              onClick={() => setViewport("full")}
              className={`grid h-7 w-7 place-items-center rounded-full transition-colors ${
                viewport === "full" ? "bg-(--accent) text-(--accent-ink)" : "text-(--muted)"
              }`}
            >
              <Monitor className="h-3.5 w-3.5" />
            </button>
            <button
              type="button"
              title="Tablet view (768px)"
              onClick={() => setViewport("tablet")}
              className={`grid h-7 w-7 place-items-center rounded-full transition-colors ${
                viewport === "tablet" ? "bg-(--accent) text-(--accent-ink)" : "text-(--muted)"
              }`}
            >
              <Tablet className="h-3.5 w-3.5" />
            </button>
            <button
              type="button"
              title="Mobile view (390px)"
              onClick={() => setViewport("mobile")}
              className={`grid h-7 w-7 place-items-center rounded-full transition-colors ${
                viewport === "mobile" ? "bg-(--accent) text-(--accent-ink)" : "text-(--muted)"
              }`}
            >
              <Smartphone className="h-3.5 w-3.5" />
            </button>
          </div>
        )}

        {tab === "preview" && artifact.kind === "html" && artifact.closed && (
          <button
            type="button"
            title="Reload preview"
            onClick={() => {
              setRuntimeError(null);
              setReloadKey((k) => k + 1);
            }}
            className="grid h-8 w-8 place-items-center rounded-full border border-(--gl) bg-(--field) hover:opacity-85 shrink-0"
          >
            <RotateCw className="h-3.5 w-3.5" />
          </button>
        )}

        {videoBlob && (
          <button
            type="button"
            onClick={() => downloadBlob("opus-video.webm", videoBlob)}
            className="inline-flex items-center gap-1 rounded-full bg-(--accent) px-3 py-1.5 text-xs font-semibold text-(--accent-ink) whitespace-nowrap shrink-0"
          >
            <Video className="h-3.5 w-3.5" />
            Video
          </button>
        )}

        <button
          type="button"
          title="Copy code"
          onClick={() => {
            void copyText(artifact.content).then((ok) => {
              if (!ok) return;
              setCopied(true);
              setTimeout(() => setCopied(false), 1200);
            });
          }}
          className="inline-flex h-8 items-center gap-1 rounded-full border border-(--gl) bg-(--field) px-2.5 text-xs font-medium hover:opacity-85 shrink-0"
        >
          {copied ? <Check className="h-3.5 w-3.5" /> : <Copy className="h-3.5 w-3.5" />}
          <span className="hidden sm:inline">{copied ? "Copied" : "Copy"}</span>
        </button>

        <button
          type="button"
          title="Download artifact"
          onClick={() => void handleDownload()}
          className="inline-flex h-8 items-center gap-1 rounded-full border border-(--gl) bg-(--field) px-2.5 text-xs font-medium hover:opacity-85 shrink-0"
        >
          <Download className="h-3.5 w-3.5" />
          <span className="hidden sm:inline">Download</span>
        </button>

        <button
          type="button"
          title={expanded ? "Split view" : "Expand fullscreen"}
          onClick={onToggleExpand}
          className="hidden lg:grid h-8 w-8 place-items-center rounded-full border border-(--gl) bg-(--field) hover:opacity-85 shrink-0"
        >
          {expanded ? (
            <Minimize2 className="h-3.5 w-3.5" />
          ) : (
            <Maximize2 className="h-3.5 w-3.5" />
          )}
        </button>

        <button
          type="button"
          title="Close artifact"
          onClick={onClose}
          className="grid h-8 w-8 place-items-center rounded-full bg-(--accent) text-(--accent-ink) hover:opacity-90 shrink-0"
        >
          <X className="h-4 w-4" />
        </button>
      </div>

      {runtimeError && tab === "preview" && (
        <div className="flame-glass mx-2.5 mt-2 flex flex-wrap items-center justify-between gap-2 rounded-2xl px-3.5 py-2 text-xs text-red-700 dark:text-red-300">
          <span className="inline-flex items-center gap-1.5">
            <AlertTriangle className="h-4 w-4 shrink-0" />
            <span>Preview error: {runtimeError}</span>
          </span>
          {onFixError && (
            <button
              type="button"
              onClick={() => onFixError(runtimeError, artifact.content)}
              className="inline-flex items-center gap-1 rounded-full bg-(--accent) px-3 py-1 text-xs font-semibold text-(--accent-ink)"
            >
              <Wrench className="h-3 w-3" />
              Fix with Opus
            </button>
          )}
        </div>
      )}

      <div className="mt-2.5 flex-1 min-h-0 overflow-hidden px-2.5 pb-2.5">
        {tab === "code" ? (
          <div className="opus-code-glass h-full overflow-auto rounded-2xl p-4">
            <pre className="flame-mono m-0 text-[13px] leading-relaxed whitespace-pre-wrap break-words">
              <code>{artifact.content}</code>
            </pre>
          </div>
        ) : artifact.kind === "html" ? (
          artifact.closed ? (
            <div className="flex h-full justify-center overflow-hidden rounded-2xl border border-(--gl) bg-[#070b14]">
              <iframe
                key={`${artifact.id}-${reloadKey}`}
                ref={iframeRef}
                srcDoc={instrumentedCode}
                sandbox="allow-scripts allow-forms allow-modals allow-popups allow-downloads"
                allow="autoplay"
                onLoad={() => iframeRef.current?.focus()}
                title={artifact.title}
                className={`h-full border-0 bg-[#070b14] transition-all ${frameWidthClass}`}
              />
            </div>
          ) : (
            <div className="flame-glass flex h-full flex-col items-center justify-center rounded-2xl p-8 text-center">
              <p className="flame-prose text-lg font-medium text-(--ink)">
                Crystalizing {artifact.title}…
              </p>
              <p className="mt-1 text-xs text-(--muted)">
                Live preview will launch automatically as soon as the build completes ({lineCount} lines written).
              </p>
            </div>
          )
        ) : artifact.kind === "svg" ? (
          <div className="flex h-full flex-col gap-2.5 overflow-auto">
            <div className="flex flex-wrap items-center justify-between gap-2 px-1">
              <div className="flex items-center gap-1.5">
                <button
                  type="button"
                  onClick={() => setSvgBg((b) => (b === "light" ? "dark" : "light"))}
                  className="rounded-full border border-(--gl) bg-(--field) px-3 py-1 text-xs font-medium hover:opacity-85"
                >
                  Backdrop: {svgBg === "light" ? "Light" : "Dark"}
                </button>
                {onOpenEditor && (
                  <button
                    type="button"
                    onClick={() => void handleSvgEdit()}
                    className="inline-flex items-center gap-1 rounded-full border border-(--gl) bg-(--field) px-3 py-1 text-xs font-medium hover:opacity-85"
                  >
                    <Pencil className="h-3 w-3" />
                    Edit in Studio
                  </button>
                )}
              </div>
              <div className="flex items-center gap-1.5">
                <button
                  type="button"
                  onClick={() => void handleSvgPng()}
                  className="inline-flex items-center gap-1 rounded-full border border-(--gl) bg-(--field) px-3 py-1 text-xs font-medium hover:opacity-85"
                >
                  <Download className="h-3 w-3" />
                  PNG
                </button>
                <button
                  type="button"
                  onClick={() => void handleExportPdf()}
                  className="inline-flex items-center gap-1 rounded-full border border-(--gl) bg-(--field) px-3 py-1 text-xs font-medium hover:opacity-85"
                >
                  <FileDown className="h-3 w-3" />
                  PDF
                </button>
              </div>
            </div>
            <div
              className={`grid flex-1 place-items-center overflow-auto rounded-2xl border border-(--gl) p-6 ${
                svgBg === "light" ? "bg-white" : "bg-[#111218]"
              }`}
            >
              <img
                src={svgToDataUrl(artifact.content)}
                alt={artifact.title}
                referrerPolicy="no-referrer"
                className="max-h-full max-w-full rounded-xl object-contain"
              />
            </div>
          </div>
        ) : (
          <div className="flex h-full flex-col gap-2 overflow-hidden">
            <div className="flex justify-end px-1">
              <button
                type="button"
                onClick={() => void handleExportPdf()}
                className="inline-flex items-center gap-1.5 rounded-full border border-(--gl) bg-(--field) px-3 py-1 text-xs font-medium hover:opacity-85"
              >
                <FileDown className="h-3.5 w-3.5" />
                Export PDF
              </button>
            </div>
            <div className="flame-glass flex-1 overflow-auto rounded-2xl p-6">
              <div className="flame-prose mx-auto max-w-[68ch] text-[16px] leading-[1.7] space-y-3 [&_h1]:font-sans [&_h1]:text-2xl [&_h1]:font-semibold [&_h2]:font-sans [&_h2]:text-lg [&_h2]:font-semibold [&_ul]:list-disc [&_ul]:pl-5 [&_ol]:list-decimal [&_ol]:pl-5 [&_table]:w-full [&_table]:border-collapse [&_th]:border-b [&_th]:border-(--hairline) [&_th]:px-2 [&_th]:py-1.5 [&_th]:text-left [&_td]:border-b [&_td]:border-(--hairline) [&_td]:px-2 [&_td]:py-1.5">
                <ReactMarkdown remarkPlugins={[remarkGfm]}>
                  {artifact.content}
                </ReactMarkdown>
              </div>
            </div>
          </div>
        )}
      </div>
    </section>
  );
}

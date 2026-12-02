import { useCallback, useEffect, useRef, useState } from "react";
import {
  Download,
  Droplet,
  Eraser,
  Eye,
  FlipHorizontal,
  ImagePlus,
  MousePointer,
  Pencil,
  Redo2,
  RotateCw,
  Send,
  Sparkles,
  Undo2,
  Upload,
  X,
} from "lucide-react";
import { CROPS, DEFAULT_FILTERS, SLIDER_DEFS } from "./constants";
import {
  type BrushStroke,
  createDefaultEditState,
  IMAGE_PRESETS,
  type ImageBackdropId,
  type ImageEditState,
  mergePartialEditConfig,
  renderImageEditToCanvas,
} from "./imageEngine";
import { exportImagesToPdf } from "./pdfConverter";
import type { CropPreset, PendingAttachment } from "./types";
import {
  blobToImage,
  canvasToResizedImage,
  downloadBlob,
  formatBytes,
} from "./utils";

interface PhotoEditorModalProps {
  open: boolean;
  blob: Blob | null;
  onSelectBlob: (blob: Blob) => void;
  onClose: () => void;
  onSendToChat: (attachment: PendingAttachment) => void;
}

type ExportFormat = "image/png" | "image/jpeg" | "image/webp" | "pdf";
type CanvasTool = "view" | "blur" | "draw";

const BACKDROPS: Array<{ id: ImageBackdropId; label: string; swatch: string }> = [
  { id: "transparent", label: "None", swatch: "repeating-conic-gradient(#d4d4d8 0% 25%, #fff 0% 50%) 50%/10px 10px" },
  { id: "#ffffff", label: "White", swatch: "#ffffff" },
  { id: "#0f1117", label: "Obsidian", swatch: "#0f1117" },
  { id: "#f5efe6", label: "Cream", swatch: "#f5efe6" },
  { id: "gradient-studio", label: "Studio", swatch: "radial-gradient(circle, #f5f5f7, #c7ccd6)" },
  { id: "gradient-sunset", label: "Sunset", swatch: "linear-gradient(135deg, #ff9a76, #f06292, #5c4d9a)" },
  { id: "gradient-ocean", label: "Ocean", swatch: "linear-gradient(135deg, #0f2027, #203a43, #2c5364)" },
];

const DRAW_COLORS = ["#ffffff", "#111827", "#ef4444", "#f59e0b", "#10b981", "#3b82f6"];

export function PhotoEditorModal({
  open,
  blob,
  onSelectBlob,
  onClose,
  onSendToChat,
}: PhotoEditorModalProps) {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const imgRef = useRef<HTMLImageElement | null>(null);
  const uploadInputRef = useRef<HTMLInputElement | null>(null);

  const [imgVersion, setImgVersion] = useState(0);
  const [edit, setEdit] = useState<ImageEditState>(() =>
    createDefaultEditState(DEFAULT_FILTERS)
  );
  const [history, setHistory] = useState<ImageEditState[]>([]);
  const [redoStack, setRedoStack] = useState<ImageEditState[]>([]);
  const [showOriginal, setShowOriginal] = useState(false);

  const [tool, setTool] = useState<CanvasTool>("view");
  const [brushSize, setBrushSize] = useState<number>(0.045);
  const [drawColor, setDrawColor] = useState<string>("#ef4444");
  const activeStrokeRef = useRef<BrushStroke | null>(null);
  const isDrawingRef = useRef(false);

  const [exportFormat, setExportFormat] = useState<ExportFormat>("image/png");
  const [quality, setQuality] = useState<number>(92);
  const [outputInfo, setOutputInfo] = useState<string>("");

  const [aiPrompt, setAiPrompt] = useState("");
  const [aiStatus, setAiStatus] = useState("");
  const [aiBusy, setAiBusy] = useState(false);

  const [genPrompt, setGenPrompt] = useState("");
  const [genStyle, setGenStyle] = useState("Studio Vector Illustration");
  const [genRatio, setGenRatio] = useState<"1:1" | "16:9" | "9:16" | "4:3" | "3:4">("1:1");
  const [genEngine, setGenEngine] = useState<"canvas" | "svg">("canvas");
  const [genBusy, setGenBusy] = useState(false);
  const [genError, setGenError] = useState("");
  const [studioMode, setStudioMode] = useState<"edit" | "generate">(blob ? "edit" : "generate");

  useEffect(() => {
    if (blob) setStudioMode("edit");
  }, [blob]);

  const commitEdit = useCallback((updater: (prev: ImageEditState) => ImageEditState) => {
    setEdit((prev) => {
      const next = updater(prev);
      setHistory((h) => [...h.slice(-19), prev]);
      setRedoStack([]);
      return next;
    });
  }, []);

  const resetAll = useCallback(() => {
    setEdit(createDefaultEditState(DEFAULT_FILTERS));
    setHistory([]);
    setRedoStack([]);
    setShowOriginal(false);
    setTool("view");
    setQuality(92);
  }, []);

  const handleUndo = () => {
    setHistory((h) => {
      if (h.length === 0) return h;
      const previous = h[h.length - 1];
      setRedoStack((r) => [...r, edit]);
      setEdit(previous);
      return h.slice(0, -1);
    });
  };

  const handleRedo = () => {
    setRedoStack((r) => {
      if (r.length === 0) return r;
      const next = r[r.length - 1];
      setHistory((h) => [...h, edit]);
      setEdit(next);
      return r.slice(0, -1);
    });
  };

  useEffect(() => {
    if (!open || !blob) {
      imgRef.current = null;
      setOutputInfo("");
      return;
    }
    let active = true;
    blobToImage(blob)
      .then(({ im }) => {
        if (!active) return;
        imgRef.current = im;
        resetAll();
        setAiPrompt("");
        setAiStatus("");
        setImgVersion((v) => v + 1);
      })
      .catch(() => {
        if (active) setAiStatus("Unable to load picture.");
      });
    return () => {
      active = false;
    };
  }, [open, blob, resetAll]);

  useEffect(() => {
    if (!open) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape") onClose();
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [open, onClose]);

  useEffect(() => {
    const im = imgRef.current;
    const cv = canvasRef.current;
    if (!im || !cv || !open || !blob || studioMode !== "edit") return;

    const renderState = showOriginal ? createDefaultEditState(DEFAULT_FILTERS) : edit;
    const displayState =
      isDrawingRef.current && activeStrokeRef.current
        ? { ...renderState, strokes: [...renderState.strokes, activeStrokeRef.current] }
        : renderState;

    renderImageEditToCanvas(im, cv, displayState, 1600);

    const timer = window.setTimeout(() => {
      const mime = exportFormat === "pdf" ? "image/jpeg" : exportFormat;
      void canvasToResizedImage(cv, edit.maxSide, mime, quality / 100)
        .then((res) => {
          setOutputInfo(
            `${res.width}×${res.height} · ~${formatBytes(res.blob.size)}`
          );
        })
        .catch(() => setOutputInfo(`${cv.width}×${cv.height}`));
    }, 140);

    return () => window.clearTimeout(timer);
  }, [open, blob, studioMode, imgVersion, edit, showOriginal, exportFormat, quality]);

  if (!open) return null;

  const getNormalizedPointer = (e: React.PointerEvent<HTMLCanvasElement>) => {
    const cv = canvasRef.current;
    if (!cv) return { x: 0.5, y: 0.5 };
    const rect = cv.getBoundingClientRect();
    const x = Math.min(1, Math.max(0, (e.clientX - rect.left) / Math.max(1, rect.width)));
    const y = Math.min(1, Math.max(0, (e.clientY - rect.top) / Math.max(1, rect.height)));
    return { x, y };
  };

  const redrawWithActiveStroke = () => {
    const im = imgRef.current;
    const cv = canvasRef.current;
    if (!im || !cv || !activeStrokeRef.current) return;
    renderImageEditToCanvas(
      im,
      cv,
      { ...edit, strokes: [...edit.strokes, activeStrokeRef.current] },
      1600
    );
  };

  const handlePointerDown = (e: React.PointerEvent<HTMLCanvasElement>) => {
    if (tool === "view" || showOriginal) return;
    e.currentTarget.setPointerCapture(e.pointerId);
    isDrawingRef.current = true;
    const pt = getNormalizedPointer(e);
    activeStrokeRef.current = {
      mode: tool === "blur" ? "blur" : "draw",
      points: [pt],
      size: brushSize,
      color: drawColor,
    };
    redrawWithActiveStroke();
  };

  const handlePointerMove = (e: React.PointerEvent<HTMLCanvasElement>) => {
    if (!isDrawingRef.current || !activeStrokeRef.current) return;
    const pt = getNormalizedPointer(e);
    const pts = activeStrokeRef.current.points;
    const last = pts[pts.length - 1];
    if (!last || Math.hypot(pt.x - last.x, pt.y - last.y) > 0.006) {
      pts.push(pt);
      redrawWithActiveStroke();
    }
  };

  const handlePointerUp = () => {
    if (!isDrawingRef.current || !activeStrokeRef.current) return;
    isDrawingRef.current = false;
    const finalized = activeStrokeRef.current;
    activeStrokeRef.current = null;
    commitEdit((prev) => ({
      ...prev,
      strokes: [...prev.strokes, finalized],
    }));
  };

  const handleGenerateArt = async () => {
    const prompt = genPrompt.trim();
    if (!prompt || genBusy) return;
    setGenBusy(true);
    setGenError("");
    try {
      const res = await fetch("/api/opus/generate-art", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          prompt,
          style: genStyle,
          aspectRatio: genRatio,
          engine: genEngine,
        }),
      });
      const data = (await res.json()) as {
        width?: number;
        height?: number;
        svg?: string;
        drawScript?: string;
        error?: string;
      };
      if (!res.ok) {
        throw new Error(data.error || "Could not generate artwork.");
      }

      if (genEngine === "canvas" && data.drawScript) {
        const cv = document.createElement("canvas");
        cv.width = data.width || 1024;
        cv.height = data.height || 1024;
        const ctx = cv.getContext("2d");
        if (!ctx) throw new Error("Canvas unavailable");
        const paint = new Function("ctx", "width", "height", data.drawScript);
        paint(ctx, cv.width, cv.height);
        const out = await new Promise<Blob>((resolve, reject) =>
          cv.toBlob((b) => (b ? resolve(b) : reject(new Error("Encode failed"))), "image/png", 0.96)
        );
        onSelectBlob(out);
        setStudioMode("edit");
      } else if (data.svg) {
        const svgBlob = new Blob([data.svg], { type: "image/svg+xml;charset=utf-8" });
        onSelectBlob(svgBlob);
        setStudioMode("edit");
      } else {
        throw new Error("Artwork output was empty. Try rephrasing your prompt.");
      }
    } catch (err) {
      setGenError(err instanceof Error ? err.message : "Failed to generate artwork.");
    } finally {
      setGenBusy(false);
    }
  };

  const handleAiEdit = async () => {
    const ins = aiPrompt.trim();
    const cv = canvasRef.current;
    if (!ins || !cv || aiBusy) return;

    setAiBusy(true);
    setAiStatus("opusAi is inspecting and editing…");
    try {
      const small = await canvasToResizedImage(cv, 896, "image/jpeg", 0.88);
      const prompt = `You are opusAi, an expert AI photo editor. Inspect the attached image and the user's request, then reply with ONLY a JSON object containing any relevant adjustments:
- preset: "none" | "auto" | "studio" | "golden" | "cinematic" | "bw" | "pastel" | "vivid"
- brightness (50-150), contrast (50-150), saturate (0-200), warmth (-50..50), hue (-180..180)
- shadows (-50..50), highlights (-50..50), clarity (0-100 sharpen/crispness), fade (0-60 matte), grain (0-50 film grain)
- vignette (0-100), blur (0-10), grayscale (0-100), sepia (0-100), invert (0-100)
- rotate (0|90|180|270), flip (boolean), crop ("orig"|"1:1"|"4:5"|"3:4"|"3:2"|"16:9"|"9:16")
- removeBg (boolean for flat/studio background cutout), bgTolerance (10-90), bgColor ("transparent"|"#ffffff"|"#0f1117"|"#f5efe6"|"gradient-sunset"|"gradient-ocean"|"gradient-studio")
- padding (0-120), cornerRadius (0-160)
- text (string, empty for none), textSize (20-140), textX (10-90), textY (5-95), textColor (hex), textFont ("sans"|"serif"|"mono"), textBg (boolean pill backdrop)
- maxSide (0, 1600, 1024, 720, 480, 256)
- summary (short 1-sentence description of what you changed)

Current settings: ${JSON.stringify({
        ...edit.filters,
        clarity: edit.clarity,
        shadows: edit.shadows,
        highlights: edit.highlights,
        crop: edit.crop,
        removeBg: edit.removeBg,
        bgColor: edit.bgColor,
        text: edit.text,
        maxSide: edit.maxSide,
      })}
Request: ${ins}`;

      const res = await fetch("/api/flame/json", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          prompt,
          image: { mimeType: small.mimeType, data: small.base64 },
          tier: "default",
        }),
      });
      const json = (await res.json()) as {
        data?: Record<string, unknown>;
        error?: string;
      };
      if (!res.ok) {
        throw new Error(json.error || "Edit failed");
      }
      const d = json.data;
      if (d && typeof d === "object") {
        commitEdit((prev) => mergePartialEditConfig(prev, d, DEFAULT_FILTERS));
        const summary =
          typeof d.summary === "string" && d.summary.trim()
            ? d.summary.trim()
            : "Applied edit. Fine-tune any slider, use Undo, or ask for another change.";
        setAiStatus(summary);
      } else {
        setAiStatus("Couldn’t read that edit. Try rephrasing.");
      }
    } catch (err) {
      setAiStatus(err instanceof Error ? err.message : "Couldn’t reach Gemini.");
    } finally {
      setAiBusy(false);
    }
  };

  const renderFinalCanvas = async (): Promise<HTMLCanvasElement | null> => {
    const im = imgRef.current;
    if (!im) return canvasRef.current;
    const exportCanvas = document.createElement("canvas");
    renderImageEditToCanvas(im, exportCanvas, edit, 2400);
    return exportCanvas;
  };

  const handleDownload = async () => {
    const cv = await renderFinalCanvas();
    if (!cv) return;
    if (exportFormat === "pdf") {
      const res = await canvasToResizedImage(cv, edit.maxSide, "image/jpeg", quality / 100);
      exportImagesToPdf(
        [{ dataUrl: res.url, width: res.width, height: res.height }],
        { filename: "opus-image" }
      );
      return;
    }
    const res = await canvasToResizedImage(cv, edit.maxSide, exportFormat, quality / 100);
    const ext =
      exportFormat === "image/jpeg"
        ? "jpg"
        : exportFormat === "image/webp"
        ? "webp"
        : "png";
    downloadBlob(`opus-edit.${ext}`, res.blob);
  };

  const handleSend = async () => {
    const cv = await renderFinalCanvas();
    if (!cv) return;
    const resized = await canvasToResizedImage(
      cv,
      edit.maxSide > 0 ? Math.min(edit.maxSide, 1536) : 1536,
      edit.removeBg && edit.bgColor === "transparent" ? "image/png" : "image/jpeg",
      quality / 100
    );
    onSendToChat({
      url: resized.url,
      mimeType: resized.mimeType,
      base64: resized.base64,
    });
    onClose();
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
      aria-label="opusAi Image Studio"
    >
      <div className="flame-glass mx-auto mt-2.5 flex w-[calc(100%-20px)] max-w-4xl items-center gap-2 rounded-[22px] px-3.5 py-2">
        <h2 className="truncate text-base font-semibold">Image Studio</h2>
        <div className="flex items-center gap-1 rounded-full border border-(--gl) bg-(--field) p-0.5 ml-2">
          <button
            type="button"
            onClick={() => setStudioMode("generate")}
            className={`rounded-full px-3 py-1 text-xs font-medium whitespace-nowrap transition-colors ${
              studioMode === "generate"
                ? "bg-(--accent) text-(--accent-ink)"
                : "text-(--muted) hover:text-(--ink)"
            }`}
          >
            Create Art
          </button>
          <button
            type="button"
            onClick={() => setStudioMode("edit")}
            className={`rounded-full px-3 py-1 text-xs font-medium whitespace-nowrap transition-colors ${
              studioMode === "edit"
                ? "bg-(--accent) text-(--accent-ink)"
                : "text-(--muted) hover:text-(--ink)"
            }`}
          >
            Edit Photo
          </button>
        </div>
        <span className="flex-1" />
        {blob && studioMode === "edit" && (
          <>
            <button
              type="button"
              disabled={history.length === 0}
              onClick={handleUndo}
              title="Undo"
              className="grid h-8 w-8 place-items-center rounded-full border border-(--gl) bg-(--field) disabled:opacity-35"
            >
              <Undo2 className="h-3.5 w-3.5" />
            </button>
            <button
              type="button"
              disabled={redoStack.length === 0}
              onClick={handleRedo}
              title="Redo"
              className="grid h-8 w-8 place-items-center rounded-full border border-(--gl) bg-(--field) disabled:opacity-35"
            >
              <Redo2 className="h-3.5 w-3.5" />
            </button>
          </>
        )}
        <button
          type="button"
          onClick={() => uploadInputRef.current?.click()}
          className="inline-flex items-center gap-1 rounded-full border border-(--gl) bg-(--field) px-3 py-1.5 text-xs font-medium whitespace-nowrap shrink-0"
        >
          <Upload className="h-3.5 w-3.5" />
          <span className="hidden sm:inline">Upload</span>
        </button>
        <button
          type="button"
          onClick={onClose}
          className="inline-flex items-center gap-1 rounded-full border border-(--gl) bg-(--field) px-3 py-1.5 text-xs font-medium whitespace-nowrap shrink-0"
        >
          <X className="h-3.5 w-3.5" />
          <span className="hidden sm:inline">Close</span>
        </button>
        {blob && studioMode === "edit" && (
          <>
            <button
              type="button"
              onClick={() => void handleSend()}
              className="inline-flex items-center gap-1 rounded-full border border-(--gl) bg-(--field) px-3 py-1.5 text-xs font-medium whitespace-nowrap shrink-0"
            >
              <Send className="h-3.5 w-3.5" />
              <span className="hidden sm:inline">Send to chat</span>
            </button>
            <button
              type="button"
              onClick={() => void handleDownload()}
              className="inline-flex items-center gap-1 rounded-full bg-(--accent) px-3.5 py-1.5 text-xs font-semibold text-(--accent-ink) whitespace-nowrap shrink-0"
            >
              <Download className="h-3.5 w-3.5" />
              {exportFormat === "pdf"
                ? "PDF"
                : exportFormat === "image/jpeg"
                ? "JPG"
                : exportFormat === "image/webp"
                ? "WebP"
                : "PNG"}
            </button>
          </>
        )}
        <input
          ref={uploadInputRef}
          type="file"
          hidden
          accept="image/*,.png,.jpg,.jpeg,.webp,.svg,.ico,.bmp"
          onChange={(e) => {
            const f = e.target.files?.[0];
            if (f) {
              onSelectBlob(f);
              setStudioMode("edit");
            }
            e.target.value = "";
          }}
        />
      </div>

      <div className="mx-auto flex w-full max-w-4xl flex-1 flex-col gap-3.5 overflow-y-auto px-4 py-4">
        {studioMode === "generate" ? (
          <div className="flame-glass m-auto flex w-full max-w-xl flex-col gap-4 rounded-3xl p-6 sm:p-8">
            <div className="flex items-center gap-3">
              <div className="grid h-11 w-11 place-items-center rounded-2xl bg-(--accent)/15 text-(--accent) shrink-0">
                <Sparkles className="h-5 w-5" />
              </div>
              <div>
                <h3 className="text-lg font-semibold">Generate Studio Artwork</h3>
                <p className="text-xs text-(--muted)">
                  Create high-resolution Canvas paintings or multi-layered vector art, then fine-tune &amp; export in the Studio.
                </p>
              </div>
            </div>

            <textarea
              rows={3}
              value={genPrompt}
              onChange={(e) => setGenPrompt(e.target.value)}
              placeholder="Describe what to create — e.g. glowing liquid-glass solar observatory above misty alpine peaks at twilight, warm rim lighting..."
              className="w-full rounded-2xl border border-(--gl) bg-(--field) p-3.5 text-sm outline-none focus-visible:ring-2 focus-visible:ring-(--accent)"
            />

            <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5 text-xs">
              <label className="flex flex-col gap-1">
                <span className="text-(--muted)">Visual Style</span>
                <select
                  value={genStyle}
                  onChange={(e) => setGenStyle(e.target.value)}
                  className="rounded-xl border border-(--gl) bg-(--field) px-2.5 py-2 outline-none"
                >
                  <option>Atmospheric Canvas Painting</option>
                  <option>Studio Vector Illustration</option>
                  <option>3D Isometric Glass</option>
                  <option>Minimalist Brand Logo</option>
                  <option>Cyberpunk Neon Scene</option>
                  <option>Editorial Poster</option>
                </select>
              </label>

              <label className="flex flex-col gap-1">
                <span className="text-(--muted)">Aspect Ratio</span>
                <select
                  value={genRatio}
                  onChange={(e) =>
                    setGenRatio(
                      e.target.value as "1:1" | "16:9" | "9:16" | "4:3" | "3:4"
                    )
                  }
                  className="rounded-xl border border-(--gl) bg-(--field) px-2.5 py-2 outline-none"
                >
                  <option value="1:1">1:1 Square (1024×1024)</option>
                  <option value="16:9">16:9 Wide (1280×720)</option>
                  <option value="9:16">9:16 Portrait (720×1280)</option>
                  <option value="4:3">4:3 Classic (1200×900)</option>
                  <option value="3:4">3:4 Poster (900×1200)</option>
                </select>
              </label>

              <label className="flex flex-col gap-1">
                <span className="text-(--muted)">Engine</span>
                <select
                  value={genEngine}
                  onChange={(e) => setGenEngine(e.target.value as "canvas" | "svg")}
                  className="rounded-xl border border-(--gl) bg-(--field) px-2.5 py-2 outline-none"
                >
                  <option value="canvas">HD Canvas Paint</option>
                  <option value="svg">Vector SVG</option>
                </select>
              </label>
            </div>

            {genError && (
              <p className="text-xs text-rose-500">{genError}</p>
            )}

            <div className="flex flex-wrap items-center gap-2 pt-1">
              <button
                type="button"
                disabled={genBusy || !genPrompt.trim()}
                onClick={() => void handleGenerateArt()}
                className="flame-send inline-flex items-center gap-2 rounded-full px-5 py-2.5 text-xs font-semibold disabled:opacity-50"
              >
                <Sparkles className="h-3.5 w-3.5" />
                {genBusy ? "Creating artwork…" : "Generate & Open in Studio"}
              </button>
              <button
                type="button"
                onClick={() => uploadInputRef.current?.click()}
                className="inline-flex items-center gap-1.5 rounded-full border border-(--gl) bg-(--field) px-4 py-2.5 text-xs font-medium hover:opacity-85"
              >
                <ImagePlus className="h-3.5 w-3.5" />
                Or upload a photo
              </button>
            </div>
          </div>
        ) : !blob ? (
          <div className="flame-glass m-auto flex max-w-md flex-col items-center gap-3 rounded-3xl p-8 text-center">
            <div className="grid h-14 w-14 place-items-center rounded-2xl bg-(--accent)/15 text-(--accent)">
              <ImagePlus className="h-7 w-7" />
            </div>
            <h3 className="text-lg font-semibold">Upload a photo or create artwork</h3>
            <p className="text-xs text-(--muted)">
              Color grade, sharpen clarity, remove backgrounds, blur sensitive details, draw annotations, crop, shrink, or export to PNG / JPG / WebP / PDF.
            </p>
            <div className="flex flex-wrap items-center justify-center gap-2">
              <button
                type="button"
                onClick={() => uploadInputRef.current?.click()}
                className="flame-send rounded-full px-5 py-2.5 text-xs font-semibold"
              >
                Choose image
              </button>
              <button
                type="button"
                onClick={() => setStudioMode("generate")}
                className="rounded-full border border-(--gl) bg-(--field) px-4 py-2.5 text-xs font-medium hover:opacity-85"
              >
                Create with AI
              </button>
            </div>
          </div>
        ) : (
          <>
            {/* Preview Canvas + Tool Strip */}
            <div className="flex flex-col items-center gap-2.5">
              <div
                className="relative grid place-items-center rounded-2xl p-2"
                style={{
                  background:
                    "repeating-conic-gradient(rgba(128,128,128,0.12) 0% 25%, transparent 0% 50%) 50%/16px 16px",
                }}
              >
                <canvas
                  ref={canvasRef}
                  onPointerDown={handlePointerDown}
                  onPointerMove={handlePointerMove}
                  onPointerUp={handlePointerUp}
                  onPointerCancel={handlePointerUp}
                  style={{
                    touchAction: tool === "view" ? "auto" : "none",
                    cursor: tool === "view" ? "default" : "crosshair",
                  }}
                  className="max-h-[40vh] max-w-full rounded-xl shadow-[0_8px_30px_var(--gs)]"
                />
              </div>

              <div className="flex flex-wrap items-center justify-center gap-2">
                <button
                  type="button"
                  onClick={() => setTool("view")}
                  className={`inline-flex items-center gap-1.5 rounded-full border px-3 py-1 text-xs font-medium transition-colors ${
                    tool === "view"
                      ? "border-transparent bg-(--accent) text-(--accent-ink)"
                      : "border-(--gl) bg-(--field)"
                  }`}
                >
                  <MousePointer className="h-3.5 w-3.5" />
                  View
                </button>
                <button
                  type="button"
                  onClick={() => setTool("blur")}
                  className={`inline-flex items-center gap-1.5 rounded-full border px-3 py-1 text-xs font-medium transition-colors ${
                    tool === "blur"
                      ? "border-transparent bg-(--accent) text-(--accent-ink)"
                      : "border-(--gl) bg-(--field)"
                  }`}
                >
                  <Droplet className="h-3.5 w-3.5" />
                  Privacy Blur Brush
                </button>
                <button
                  type="button"
                  onClick={() => setTool("draw")}
                  className={`inline-flex items-center gap-1.5 rounded-full border px-3 py-1 text-xs font-medium transition-colors ${
                    tool === "draw"
                      ? "border-transparent bg-(--accent) text-(--accent-ink)"
                      : "border-(--gl) bg-(--field)"
                  }`}
                >
                  <Pencil className="h-3.5 w-3.5" />
                  Draw
                </button>
                {edit.strokes.length > 0 && (
                  <button
                    type="button"
                    onClick={() => commitEdit((p) => ({ ...p, strokes: [] }))}
                    className="inline-flex items-center gap-1 rounded-full border border-(--gl) bg-(--field) px-3 py-1 text-xs font-medium"
                  >
                    <Eraser className="h-3.5 w-3.5" />
                    Clear strokes
                  </button>
                )}
                <button
                  type="button"
                  onPointerDown={() => setShowOriginal(true)}
                  onPointerUp={() => setShowOriginal(false)}
                  onPointerLeave={() => setShowOriginal(false)}
                  onClick={() => setShowOriginal((s) => !s)}
                  className={`inline-flex items-center gap-1.5 rounded-full border px-3 py-1 text-xs font-medium transition-colors ${
                    showOriginal
                      ? "border-(--accent) bg-(--accent)/15 text-(--accent)"
                      : "border-(--gl) bg-(--field)"
                  }`}
                >
                  <Eye className="h-3.5 w-3.5" />
                  {showOriginal ? "Showing Original" : "Compare Original"}
                </button>
                {outputInfo && (
                  <span className="flame-mono text-xs text-(--muted)">
                    {outputInfo}
                  </span>
                )}
              </div>

              {tool !== "view" && (
                <div className="flame-glass flex flex-wrap items-center gap-3 rounded-2xl px-3.5 py-2 text-xs">
                  <label className="flex items-center gap-2">
                    <span className="text-(--muted)">Brush size</span>
                    <input
                      type="range"
                      min={0.015}
                      max={0.12}
                      step={0.005}
                      value={brushSize}
                      onChange={(e) => setBrushSize(Number(e.target.value))}
                      className="w-24 accent-(--accent)"
                    />
                  </label>
                  {tool === "draw" && (
                    <div className="flex items-center gap-1.5">
                      <span className="text-(--muted)">Color</span>
                      {DRAW_COLORS.map((c) => (
                        <button
                          key={c}
                          type="button"
                          onClick={() => setDrawColor(c)}
                          style={{ backgroundColor: c }}
                          className={`h-5 w-5 rounded-full border ${
                            drawColor === c
                              ? "ring-2 ring-(--accent) ring-offset-1"
                              : "border-black/20"
                          }`}
                          aria-label={`Color ${c}`}
                        />
                      ))}
                    </div>
                  )}
                  <span className="text-(--muted)">Drag directly on the image above</span>
                </div>
              )}
            </div>

            {/* AI Prompt Edit */}
            <div className="space-y-2">
              <h3 className="flex items-center gap-1.5 text-sm font-semibold">
                <Sparkles className="h-4 w-4 text-(--accent)" />
                Ask opusAi to edit it
              </h3>
              <div className="flex gap-2">
                <input
                  type="text"
                  value={aiPrompt}
                  onChange={(e) => setAiPrompt(e.target.value)}
                  onKeyDown={(e) => {
                    if (e.key === "Enter") {
                      e.preventDefault();
                      void handleAiEdit();
                    }
                  }}
                  placeholder="e.g. crisp studio portrait, remove background with dark backdrop, 4:5 crop, sharpen"
                  className="flex-1 rounded-xl border border-(--gl) bg-(--field) px-3 py-2 text-sm outline-none focus-visible:ring-2 focus-visible:ring-(--accent)"
                />
                <button
                  type="button"
                  disabled={aiBusy}
                  onClick={() => void handleAiEdit()}
                  className="rounded-full bg-(--accent) px-4 py-2 text-xs font-semibold text-(--accent-ink) disabled:opacity-50 whitespace-nowrap shrink-0"
                >
                  {aiBusy ? "Editing…" : "Apply AI Edit"}
                </button>
              </div>
              {aiStatus && <p className="text-xs text-(--muted)">{aiStatus}</p>}
            </div>

            {/* One-Tap Presets */}
            <div className="space-y-2">
              <h3 className="text-sm font-semibold">Presets</h3>
              <div className="flex flex-wrap gap-1.5">
                {IMAGE_PRESETS.map((preset) => (
                  <button
                    key={preset.id}
                    type="button"
                    onClick={() =>
                      commitEdit((prev) =>
                        mergePartialEditConfig(
                          prev,
                          { preset: preset.id },
                          DEFAULT_FILTERS
                        )
                      )
                    }
                    className="rounded-full border border-(--gl) bg-(--field) px-3 py-1.5 text-xs font-medium hover:border-(--accent) transition-colors"
                  >
                    {preset.label}
                  </button>
                ))}
              </div>
            </div>

            {/* Background Cutout & Framing */}
            <div className="flame-glass space-y-2.5 rounded-2xl p-3.5">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <h3 className="text-sm font-semibold">Background Cutout &amp; Frame</h3>
                <label className="inline-flex items-center gap-2 text-xs font-medium cursor-pointer">
                  <input
                    type="checkbox"
                    checked={edit.removeBg}
                    onChange={(e) =>
                      commitEdit((p) => ({ ...p, removeBg: e.target.checked }))
                    }
                    className="accent-(--accent)"
                  />
                  Remove flat / studio background
                </label>
              </div>

              {edit.removeBg && (
                <div className="grid grid-cols-[110px_1fr_44px] items-center gap-2 text-xs">
                  <span>Cutout edge</span>
                  <input
                    type="range"
                    min={10}
                    max={90}
                    value={edit.bgTolerance}
                    onChange={(e) =>
                      setEdit((p) => ({ ...p, bgTolerance: Number(e.target.value) }))
                    }
                    className="w-full accent-(--accent)"
                  />
                  <output className="flame-mono text-right text-(--muted)">
                    {edit.bgTolerance}
                  </output>
                </div>
              )}

              <div className="flex flex-wrap items-center gap-2 text-xs">
                <span className="text-(--muted) mr-1">Backdrop:</span>
                {BACKDROPS.map((b) => (
                  <button
                    key={b.id}
                    type="button"
                    onClick={() => commitEdit((p) => ({ ...p, bgColor: b.id }))}
                    className={`inline-flex items-center gap-1.5 rounded-full border px-2.5 py-1 text-xs font-medium ${
                      edit.bgColor === b.id
                        ? "border-(--accent) bg-(--accent)/10"
                        : "border-(--gl) bg-(--field)"
                    }`}
                  >
                    <span
                      className="h-3.5 w-3.5 rounded-full border border-black/15"
                      style={{ background: b.swatch }}
                    />
                    {b.label}
                  </button>
                ))}
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5 pt-1 text-xs">
                <div className="grid grid-cols-[80px_1fr_36px] items-center gap-2">
                  <span>Padding</span>
                  <input
                    type="range"
                    min={0}
                    max={120}
                    value={edit.padding}
                    onChange={(e) =>
                      setEdit((p) => ({ ...p, padding: Number(e.target.value) }))
                    }
                    className="w-full accent-(--accent)"
                  />
                  <output className="flame-mono text-right text-(--muted)">
                    {edit.padding}
                  </output>
                </div>
                <div className="grid grid-cols-[80px_1fr_36px] items-center gap-2">
                  <span>Corners</span>
                  <input
                    type="range"
                    min={0}
                    max={160}
                    value={edit.cornerRadius}
                    onChange={(e) =>
                      setEdit((p) => ({
                        ...p,
                        cornerRadius: Number(e.target.value),
                      }))
                    }
                    className="w-full accent-(--accent)"
                  />
                  <output className="flame-mono text-right text-(--muted)">
                    {edit.cornerRadius}
                  </output>
                </div>
              </div>
            </div>

            {/* Resize, Shrink & Export */}
            <div className="flame-glass space-y-2.5 rounded-2xl p-3.5">
              <h3 className="text-sm font-semibold">Resize, shrink &amp; export format</h3>
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5 text-xs">
                <label className="flex flex-col gap-1">
                  <span className="text-(--muted)">Max size (shrink)</span>
                  <select
                    value={edit.maxSide}
                    onChange={(e) =>
                      commitEdit((p) => ({ ...p, maxSide: Number(e.target.value) }))
                    }
                    className="rounded-xl border border-(--gl) bg-(--field) px-2.5 py-2 text-xs outline-none"
                  >
                    <option value={0}>Original size</option>
                    <option value={1600}>1600 px</option>
                    <option value={1024}>1024 px</option>
                    <option value={720}>720 px</option>
                    <option value={480}>480 px (compact)</option>
                    <option value={256}>256 px (icon)</option>
                  </select>
                </label>
                <label className="flex flex-col gap-1">
                  <span className="text-(--muted)">Format</span>
                  <select
                    value={exportFormat}
                    onChange={(e) => setExportFormat(e.target.value as ExportFormat)}
                    className="rounded-xl border border-(--gl) bg-(--field) px-2.5 py-2 text-xs outline-none"
                  >
                    <option value="image/png">PNG (keeps transparency)</option>
                    <option value="image/jpeg">JPG (smaller file)</option>
                    <option value="image/webp">WebP (smallest)</option>
                    <option value="pdf">PDF (.pdf)</option>
                  </select>
                </label>
                <label className="flex flex-col gap-1">
                  <span className="text-(--muted)">Quality ({quality}%)</span>
                  <input
                    type="range"
                    min={30}
                    max={100}
                    value={quality}
                    disabled={exportFormat === "image/png"}
                    onChange={(e) => setQuality(Number(e.target.value))}
                    className="mt-2 w-full accent-(--accent) disabled:opacity-40"
                  />
                </label>
              </div>
            </div>

            {/* Pro Tone, Detail & Light */}
            <div className="space-y-2 pt-1">
              <h3 className="text-sm font-semibold">Tone, Detail &amp; Color</h3>
              <div className="grid grid-cols-1 md:grid-cols-2 gap-x-6 gap-y-2">
                {[
                  { label: "Clarity", key: "clarity" as const, min: 0, max: 100 },
                  { label: "Shadows", key: "shadows" as const, min: -50, max: 50 },
                  { label: "Highlights", key: "highlights" as const, min: -50, max: 50 },
                  { label: "Fade", key: "fade" as const, min: 0, max: 60 },
                  { label: "Grain", key: "grain" as const, min: 0, max: 50 },
                ].map((s) => (
                  <div
                    key={s.key}
                    className="grid grid-cols-[96px_1fr_44px] items-center gap-2 text-xs"
                  >
                    <span>{s.label}</span>
                    <input
                      type="range"
                      min={s.min}
                      max={s.max}
                      value={edit[s.key]}
                      aria-label={s.label}
                      onChange={(e) =>
                        setEdit((prev) => ({
                          ...prev,
                          [s.key]: Number(e.target.value),
                        }))
                      }
                      className="w-full accent-(--accent)"
                    />
                    <output className="flame-mono text-right text-(--muted)">
                      {edit[s.key]}
                    </output>
                  </div>
                ))}

                {SLIDER_DEFS.map((s) => (
                  <div
                    key={s.key}
                    className="grid grid-cols-[96px_1fr_44px] items-center gap-2 text-xs"
                  >
                    <span>{s.label}</span>
                    <input
                      type="range"
                      min={s.min}
                      max={s.max}
                      step={s.key === "blur" ? 0.5 : 1}
                      value={edit.filters[s.key]}
                      aria-label={s.label}
                      onChange={(e) =>
                        setEdit((prev) => ({
                          ...prev,
                          filters: {
                            ...prev.filters,
                            [s.key]: Number(e.target.value),
                          },
                        }))
                      }
                      className="w-full accent-(--accent)"
                    />
                    <output className="flame-mono text-right text-(--muted)">
                      {edit.filters[s.key]}
                    </output>
                  </div>
                ))}
              </div>
            </div>

            {/* Crop & Rotate */}
            <div className="space-y-2 pt-1">
              <h3 className="text-sm font-semibold">Crop &amp; rotate</h3>
              <div className="flex flex-wrap gap-2">
                {(Object.keys(CROPS) as CropPreset[]).map((k) => (
                  <button
                    key={k}
                    type="button"
                    onClick={() => commitEdit((p) => ({ ...p, crop: k }))}
                    className={`rounded-full border px-3.5 py-1.5 text-xs font-medium transition-colors ${
                      edit.crop === k
                        ? "border-transparent bg-(--accent) text-(--accent-ink)"
                        : "border-(--gl) bg-(--field)"
                    }`}
                  >
                    {CROPS[k]}
                  </button>
                ))}
                <button
                  type="button"
                  onClick={() =>
                    commitEdit((p) => ({ ...p, rotate: (p.rotate + 90) % 360 }))
                  }
                  className="inline-flex items-center gap-1 rounded-full border border-(--gl) bg-(--field) px-3.5 py-1.5 text-xs font-medium"
                >
                  <RotateCw className="h-3.5 w-3.5" />
                  Rotate
                </button>
                <button
                  type="button"
                  onClick={() => commitEdit((p) => ({ ...p, flip: !p.flip }))}
                  className={`inline-flex items-center gap-1 rounded-full border px-3.5 py-1.5 text-xs font-medium ${
                    edit.flip
                      ? "border-transparent bg-(--accent) text-(--accent-ink)"
                      : "border-(--gl) bg-(--field)"
                  }`}
                >
                  <FlipHorizontal className="h-3.5 w-3.5" />
                  Flip
                </button>
              </div>
            </div>

            {/* Text Overlay */}
            <div className="space-y-2 pt-1">
              <h3 className="text-sm font-semibold">Text overlay</h3>
              <input
                type="text"
                value={edit.text}
                onChange={(e) =>
                  setEdit((p) => ({ ...p, text: e.target.value }))
                }
                placeholder="Add title or watermark on the picture"
                className="w-full rounded-xl border border-(--gl) bg-(--field) px-3 py-2 text-sm outline-none focus-visible:ring-2 focus-visible:ring-(--accent)"
              />
              <div className="flex flex-wrap items-center gap-2 text-xs">
                {(["sans", "serif", "mono"] as const).map((f) => (
                  <button
                    key={f}
                    type="button"
                    onClick={() => commitEdit((p) => ({ ...p, textFont: f }))}
                    className={`rounded-full border px-3 py-1 font-medium capitalize ${
                      edit.textFont === f
                        ? "border-transparent bg-(--accent) text-(--accent-ink)"
                        : "border-(--gl) bg-(--field)"
                    }`}
                  >
                    {f}
                  </button>
                ))}
                <label className="inline-flex items-center gap-1.5 ml-2 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={edit.textBg}
                    onChange={(e) =>
                      commitEdit((p) => ({ ...p, textBg: e.target.checked }))
                    }
                    className="accent-(--accent)"
                  />
                  Pill backdrop
                </label>
              </div>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-x-6 gap-y-2 text-xs">
                <div className="grid grid-cols-[80px_1fr_40px] items-center gap-2">
                  <span>Size</span>
                  <input
                    type="range"
                    min={20}
                    max={140}
                    value={edit.textSize}
                    onChange={(e) =>
                      setEdit((p) => ({ ...p, textSize: Number(e.target.value) }))
                    }
                    className="w-full accent-(--accent)"
                  />
                  <output className="flame-mono text-right text-(--muted)">
                    {edit.textSize}
                  </output>
                </div>
                <div className="grid grid-cols-[80px_1fr_40px] items-center gap-2">
                  <span>X Pos</span>
                  <input
                    type="range"
                    min={10}
                    max={90}
                    value={edit.textX}
                    onChange={(e) =>
                      setEdit((p) => ({ ...p, textX: Number(e.target.value) }))
                    }
                    className="w-full accent-(--accent)"
                  />
                  <output className="flame-mono text-right text-(--muted)">
                    {edit.textX}%
                  </output>
                </div>
                <div className="grid grid-cols-[80px_1fr_40px] items-center gap-2">
                  <span>Y Pos</span>
                  <input
                    type="range"
                    min={5}
                    max={95}
                    value={edit.textY}
                    onChange={(e) =>
                      setEdit((p) => ({ ...p, textY: Number(e.target.value) }))
                    }
                    className="w-full accent-(--accent)"
                  />
                  <output className="flame-mono text-right text-(--muted)">
                    {edit.textY}%
                  </output>
                </div>
                <div className="grid grid-cols-[80px_1fr_56px] items-center gap-2">
                  <span>Color</span>
                  <input
                    type="color"
                    value={edit.textColor}
                    onChange={(e) =>
                      setEdit((p) => ({ ...p, textColor: e.target.value }))
                    }
                    className="h-7 w-14 cursor-pointer rounded border border-(--gl) bg-transparent"
                  />
                  <output className="flame-mono text-right text-(--muted)">
                    {edit.textColor}
                  </output>
                </div>
              </div>
            </div>

            <div className="pt-2 pb-4">
              <button
                type="button"
                onClick={resetAll}
                className="rounded-full border border-(--gl) bg-(--field) px-4 py-1.5 text-xs font-medium hover:opacity-85"
              >
                Reset all
              </button>
            </div>
          </>
        )}
      </div>
    </div>
  );
}

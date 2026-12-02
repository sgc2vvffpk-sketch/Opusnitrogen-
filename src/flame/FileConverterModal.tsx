import { useRef, useState } from "react";
import {
  Check,
  Copy,
  Download,
  FileText,
  Image as ImageIcon,
  ImagePlus,
  Sparkles,
  Trash2,
  Upload,
  X,
} from "lucide-react";
import {
  convertTextFormat,
  downloadConvertedText,
  exportDocumentToPdf,
  exportImagesToPdf,
  type ConvertibleFormat,
  type PdfPageSize,
  type SourceFormat,
} from "./pdfConverter";
import {
  blobToImage,
  canvasToResizedImage,
  copyText,
  downloadBlob,
  formatBytes,
  readUploadedFile,
} from "./utils";

interface FileConverterModalProps {
  open: boolean;
  initialText?: string;
  initialTitle?: string;
  onClose: () => void;
  onAskFlame?: (prompt: string, file?: { name: string; text: string }) => void;
}

interface QueuedImage {
  id: string;
  name: string;
  dataUrl: string;
  width: number;
  height: number;
  sizeBytes: number;
}

function detectSourceFormat(filename: string): SourceFormat {
  const lower = filename.toLowerCase();
  if (lower.endsWith(".md") || lower.endsWith(".markdown")) return "md";
  if (lower.endsWith(".html") || lower.endsWith(".htm")) return "html";
  if (lower.endsWith(".csv")) return "csv";
  if (lower.endsWith(".json")) return "json";
  if (lower.endsWith(".yaml") || lower.endsWith(".yml")) return "yaml";
  if (lower.endsWith(".xml")) return "xml";
  return "txt";
}

export function FileConverterModal({
  open,
  initialText = "",
  initialTitle = "opusAi Document",
  onClose,
  onAskFlame,
}: FileConverterModalProps) {
  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const imgInputRef = useRef<HTMLInputElement | null>(null);

  const [tab, setTab] = useState<"doc" | "images" | "imgfmt">("doc");
  const [title, setTitle] = useState(initialTitle);
  const [content, setContent] = useState(initialText);
  const [sourceFormat, setSourceFormat] = useState<SourceFormat>("md");
  const [targetFormat, setTargetFormat] = useState<ConvertibleFormat>("pdf");
  const [pageSize, setPageSize] = useState<PdfPageSize>("a4");
  const [fontSize, setFontSize] = useState(11);
  const [includeHeader, setIncludeHeader] = useState(true);
  const [status, setStatus] = useState<string>("");
  const [copied, setCopied] = useState(false);

  const [images, setImages] = useState<QueuedImage[]>([]);
  const [imgTargetMime, setImgTargetMime] = useState<"image/png" | "image/jpeg" | "image/webp">(
    "image/webp"
  );
  const [imgMaxSide, setImgMaxSide] = useState<number>(0);
  const [imgQuality, setImgQuality] = useState<number>(90);

  if (!open) return null;

  const handleUploadDoc = async (file?: File) => {
    if (!file) return;
    setStatus("");
    const lower = file.name.toLowerCase();
    if (file.type.startsWith("image/") || /\.(png|jpe?g|webp|gif|svg|ico|bmp)$/i.test(lower)) {
      await handleAddImages([file]);
      if (tab === "doc") setTab("images");
      return;
    }
    if (lower.endsWith(".pdf")) {
      setStatus(
        `For PDF reading & extraction, attach "${file.name}" directly in chat using the paperclip. Drop .docx, .md, .txt, .html, .csv, .json, .yaml, .xml, or images here to convert.`
      );
      return;
    }
    const res = await readUploadedFile(file);
    if (res.error) {
      setStatus(res.error);
      return;
    }
    if (res.attachment?.file?.text) {
      const baseName = file.name.replace(/\.[^.]+$/, "");
      setTitle(baseName || "Document");
      setContent(res.attachment.file.text);
      setSourceFormat(detectSourceFormat(file.name));
      setTab("doc");
      setStatus(`Loaded "${file.name}". Ready to convert.`);
    }
  };

  const handleAddImages = async (fileList: File[]) => {
    setStatus("");
    const added: QueuedImage[] = [];
    for (const file of fileList) {
      try {
        const { im, url } = await blobToImage(file);
        added.push({
          id: `${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
          name: file.name,
          dataUrl: url,
          width: im.naturalWidth || 800,
          height: im.naturalHeight || 800,
          sizeBytes: file.size,
        });
      } catch {
        setStatus(`Could not load "${file.name}".`);
      }
    }
    if (added.length > 0) {
      setImages((prev) => [...prev, ...added]);
    }
  };

  const convertedPreview = (() => {
    if (targetFormat === "pdf" || !content.trim()) return null;
    try {
      return convertTextFormat(content, sourceFormat, targetFormat, title);
    } catch (err) {
      return {
        error: err instanceof Error ? err.message : "Conversion failed",
      };
    }
  })();

  const handleConvertImagesFormat = async () => {
    setStatus("");
    if (images.length === 0) {
      setStatus("Add at least one image first.");
      return;
    }
    const ext =
      imgTargetMime === "image/jpeg"
        ? "jpg"
        : imgTargetMime === "image/webp"
        ? "webp"
        : "png";

    let count = 0;
    for (const item of images) {
      try {
        const im = new Image();
        await new Promise<void>((resolve, reject) => {
          im.onload = () => resolve();
          im.onerror = () => reject(new Error("Load error"));
          im.src = item.dataUrl;
        });
        const cv = document.createElement("canvas");
        cv.width = item.width;
        cv.height = item.height;
        const ctx = cv.getContext("2d");
        if (!ctx) continue;
        if (imgTargetMime === "image/jpeg") {
          ctx.fillStyle = "#ffffff";
          ctx.fillRect(0, 0, cv.width, cv.height);
        }
        ctx.drawImage(im, 0, 0, cv.width, cv.height);
        const res = await canvasToResizedImage(
          cv,
          imgMaxSide,
          imgTargetMime,
          imgQuality / 100
        );
        const base = item.name.replace(/\.[^.]+$/, "") || `opus-image-${count + 1}`;
        downloadBlob(`${base}.${ext}`, res.blob);
        count++;
      } catch {
        // Skip failed item
      }
    }
    setStatus(`Converted & downloaded ${count} image(s) as .${ext.toUpperCase()}.`);
  };

  const handleExport = () => {
    setStatus("");
    if (tab === "images") {
      if (images.length === 0) {
        setStatus("Add at least one image first.");
        return;
      }
      exportImagesToPdf(images, {
        pageSize,
        filename: title || "opus-images",
      });
      setStatus(`Downloaded PDF with ${images.length} page(s).`);
      return;
    }

    if (tab === "imgfmt") {
      void handleConvertImagesFormat();
      return;
    }

    if (!content.trim()) {
      setStatus(
        "Paste text or upload a file (.docx, .md, .txt, .html, .csv, .json, .yaml, .xml) first."
      );
      return;
    }

    if (targetFormat === "pdf") {
      exportDocumentToPdf({
        title,
        content,
        isHtml: sourceFormat === "html",
        pageSize,
        fontSize,
        includeHeader,
        filename: title || "opus-document",
      });
      setStatus("PDF downloaded.");
      return;
    }

    if (convertedPreview && "output" in convertedPreview) {
      downloadConvertedText(
        convertedPreview.output,
        title || "opus-converted",
        convertedPreview.ext,
        convertedPreview.mime
      );
      setStatus(`Downloaded .${convertedPreview.ext} file.`);
    } else if (convertedPreview && "error" in convertedPreview) {
      setStatus(convertedPreview.error);
    }
  };

  return (
    <div
      className="fixed inset-0 z-50 flex flex-col bg-(--base)"
      style={{
        backgroundImage:
          "radial-gradient(60% 45% at 12% 8%, var(--b1), transparent 70%), radial-gradient(55% 45% at 92% 32%, var(--b2), transparent 70%)",
      }}
      onDragOver={(e) => e.preventDefault()}
      onDrop={(e) => {
        e.preventDefault();
        const files = Array.from(e.dataTransfer.files || []);
        if (files.length === 0) return;
        if (
          files.every(
            (f) =>
              f.type.startsWith("image/") ||
              /\.(png|jpe?g|webp|gif|svg|ico|bmp)$/i.test(f.name)
          )
        ) {
          void handleAddImages(files);
          if (tab === "doc") setTab("images");
        } else {
          void handleUploadDoc(files[0]);
        }
      }}
      role="dialog"
      aria-modal="true"
      aria-label="Universal file converter"
    >
      <div className="flame-glass mx-auto mt-2.5 flex w-[calc(100%-20px)] max-w-3xl items-center gap-2 rounded-[22px] px-3.5 py-2">
        <FileText className="h-4 w-4 text-(--accent) shrink-0" />
        <h2 className="flex-1 truncate text-base font-semibold">
          Universal File &amp; Media Converter
        </h2>
        <button
          type="button"
          onClick={onClose}
          className="inline-flex items-center gap-1 rounded-full border border-(--gl) bg-(--field) px-3 py-1.5 text-xs font-medium whitespace-nowrap shrink-0"
        >
          <X className="h-3.5 w-3.5" />
          Close
        </button>
        <button
          type="button"
          onClick={handleExport}
          className="inline-flex items-center gap-1.5 rounded-full bg-(--accent) px-3.5 py-1.5 text-xs font-semibold text-(--accent-ink) whitespace-nowrap shrink-0"
        >
          <Download className="h-3.5 w-3.5" />
          {tab === "images" || (tab === "doc" && targetFormat === "pdf")
            ? "Download PDF"
            : tab === "imgfmt"
            ? `Convert to ${imgTargetMime.split("/")[1].toUpperCase()}`
            : `Download .${targetFormat}`}
        </button>
      </div>

      <div className="mx-auto flex w-full max-w-3xl flex-1 flex-col gap-3 overflow-y-auto px-4 py-4">
        {/* Mode Switch */}
        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={() => setTab("doc")}
            className={`rounded-full px-3.5 py-1.5 text-xs font-semibold whitespace-nowrap transition-colors ${
              tab === "doc"
                ? "bg-(--accent) text-(--accent-ink)"
                : "border border-(--gl) bg-(--field)"
            }`}
          >
            Docs &amp; Data (PDF / HTML / JSON / CSV / YAML / XML)
          </button>
          <button
            type="button"
            onClick={() => setTab("images")}
            className={`rounded-full px-3.5 py-1.5 text-xs font-semibold whitespace-nowrap transition-colors ${
              tab === "images"
                ? "bg-(--accent) text-(--accent-ink)"
                : "border border-(--gl) bg-(--field)"
            }`}
          >
            Images → PDF ({images.length})
          </button>
          <button
            type="button"
            onClick={() => setTab("imgfmt")}
            className={`rounded-full px-3.5 py-1.5 text-xs font-semibold whitespace-nowrap transition-colors ${
              tab === "imgfmt"
                ? "bg-(--accent) text-(--accent-ink)"
                : "border border-(--gl) bg-(--field)"
            }`}
          >
            PNG ↔ JPG ↔ WebP ({images.length})
          </button>
        </div>

        {tab === "doc" ? (
          <>
            <div className="flex flex-wrap items-center gap-2">
              <button
                type="button"
                onClick={() => fileInputRef.current?.click()}
                className="inline-flex items-center gap-1.5 rounded-full border border-(--gl) bg-(--field) px-3.5 py-2 text-xs font-medium hover:opacity-85 whitespace-nowrap"
              >
                <Upload className="h-3.5 w-3.5" />
                Upload .docx, .md, .txt, .html, .csv, .json, .yaml, .xml
              </button>
              {onAskFlame && content.trim() && (
                <button
                  type="button"
                  onClick={() => {
                    onAskFlame(
                      `Clean up, structure, and convert this ${sourceFormat.toUpperCase()} content cleanly into ${targetFormat.toUpperCase()} format.`,
                      { name: `${title || "document"}.${sourceFormat}`, text: content }
                    );
                    onClose();
                  }}
                  className="inline-flex items-center gap-1.5 rounded-full border border-(--gl) bg-(--field) px-3.5 py-2 text-xs font-medium hover:opacity-85 whitespace-nowrap"
                >
                  <Sparkles className="h-3.5 w-3.5 text-(--accent)" />
                  AI Smart Convert with Opus
                </button>
              )}
              <input
                ref={fileInputRef}
                type="file"
                hidden
                accept=".docx,.txt,.md,.markdown,.html,.htm,.csv,.json,.xml,.yaml,.yml,.log,text/*,image/*"
                onChange={(e) => {
                  const f = e.target.files?.[0];
                  void handleUploadDoc(f);
                  e.target.value = "";
                }}
              />
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
              <label className="flex flex-col gap-1 text-xs">
                <span className="text-(--muted)">Document title / filename</span>
                <input
                  type="text"
                  value={title}
                  onChange={(e) => setTitle(e.target.value)}
                  placeholder="Document title"
                  className="rounded-xl border border-(--gl) bg-(--field) px-3 py-2 text-sm outline-none focus-visible:ring-2 focus-visible:ring-(--accent)"
                />
              </label>

              <div className="grid grid-cols-2 gap-2">
                <label className="flex flex-col gap-1 text-xs">
                  <span className="text-(--muted)">Input format</span>
                  <select
                    value={sourceFormat}
                    onChange={(e) => setSourceFormat(e.target.value as SourceFormat)}
                    className="rounded-xl border border-(--gl) bg-(--field) px-2.5 py-2 text-sm outline-none"
                  >
                    <option value="md">Markdown / Rich</option>
                    <option value="txt">Plain Text / DOCX</option>
                    <option value="html">HTML</option>
                    <option value="csv">CSV</option>
                    <option value="json">JSON</option>
                    <option value="yaml">YAML</option>
                    <option value="xml">XML</option>
                  </select>
                </label>

                <label className="flex flex-col gap-1 text-xs">
                  <span className="text-(--muted)">Convert to</span>
                  <select
                    value={targetFormat}
                    onChange={(e) => setTargetFormat(e.target.value as ConvertibleFormat)}
                    className="rounded-xl border border-(--gl) bg-(--field) px-2.5 py-2 text-sm outline-none font-semibold"
                  >
                    <option value="pdf">PDF (.pdf)</option>
                    <option value="html">HTML (.html)</option>
                    <option value="md">Markdown (.md)</option>
                    <option value="txt">Plain Text (.txt)</option>
                    <option value="json">JSON (.json)</option>
                    <option value="csv">CSV (.csv)</option>
                    <option value="yaml">YAML (.yaml)</option>
                    <option value="xml">XML (.xml)</option>
                  </select>
                </label>
              </div>
            </div>

            {targetFormat === "pdf" && (
              <div className="flame-glass flex flex-wrap items-center gap-4 rounded-2xl px-3.5 py-2.5 text-xs">
                <label className="inline-flex items-center gap-2">
                  <span className="text-(--muted)">Page</span>
                  <select
                    value={pageSize}
                    onChange={(e) => setPageSize(e.target.value as PdfPageSize)}
                    className="rounded-lg border border-(--gl) bg-(--field) px-2 py-1 text-xs outline-none"
                  >
                    <option value="a4">A4</option>
                    <option value="letter">US Letter</option>
                  </select>
                </label>
                <label className="inline-flex items-center gap-2">
                  <span className="text-(--muted)">Font</span>
                  <select
                    value={fontSize}
                    onChange={(e) => setFontSize(Number(e.target.value))}
                    className="rounded-lg border border-(--gl) bg-(--field) px-2 py-1 text-xs outline-none"
                  >
                    <option value={10}>10 pt</option>
                    <option value={11}>11 pt</option>
                    <option value={12}>12 pt</option>
                    <option value={14}>14 pt</option>
                  </select>
                </label>
                <label className="inline-flex items-center gap-1.5 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={includeHeader}
                    onChange={(e) => setIncludeHeader(e.target.checked)}
                    className="accent-(--accent)"
                  />
                  <span>Include title header</span>
                </label>
              </div>
            )}

            <textarea
              rows={10}
              value={content}
              onChange={(e) => setContent(e.target.value)}
              placeholder="Paste or drop Markdown, JSON, CSV, YAML, XML, HTML, or upload a .docx / text file above…"
              className="flame-mono w-full flex-1 min-h-[200px] rounded-2xl border border-(--gl) bg-(--field) p-3.5 text-xs leading-relaxed outline-none focus-visible:ring-2 focus-visible:ring-(--accent)"
            />

            {convertedPreview && "output" in convertedPreview && (
              <div className="space-y-1.5">
                <div className="flex items-center justify-between text-xs">
                  <span className="font-semibold text-(--muted)">
                    Converted preview (.{convertedPreview.ext})
                  </span>
                  <button
                    type="button"
                    onClick={() => {
                      void copyText(convertedPreview.output).then((ok) => {
                        if (!ok) return;
                        setCopied(true);
                        setTimeout(() => setCopied(false), 1200);
                      });
                    }}
                    className="inline-flex items-center gap-1 text-xs font-medium hover:text-(--accent)"
                  >
                    {copied ? <Check className="h-3.5 w-3.5" /> : <Copy className="h-3.5 w-3.5" />}
                    {copied ? "Copied" : "Copy output"}
                  </button>
                </div>
                <pre className="flame-mono max-h-48 overflow-auto rounded-2xl border border-(--gl) bg-(--code-bg) p-3 text-xs text-(--code-ink)">
                  {convertedPreview.output}
                </pre>
              </div>
            )}
            {convertedPreview && "error" in convertedPreview && (
              <p className="text-xs text-rose-500">{convertedPreview.error}</p>
            )}
          </>
        ) : (
          <div className="space-y-3">
            <div className="flex flex-wrap items-center gap-3">
              <button
                type="button"
                onClick={() => imgInputRef.current?.click()}
                className="inline-flex items-center gap-1.5 rounded-full border border-(--gl) bg-(--field) px-4 py-2 text-xs font-medium hover:opacity-85 whitespace-nowrap"
              >
                <ImagePlus className="h-4 w-4" />
                Add images (PNG, JPG, WebP, SVG)
              </button>

              {tab === "images" ? (
                <label className="inline-flex items-center gap-2 text-xs">
                  <span className="text-(--muted)">Page size</span>
                  <select
                    value={pageSize}
                    onChange={(e) => setPageSize(e.target.value as PdfPageSize)}
                    className="rounded-lg border border-(--gl) bg-(--field) px-2.5 py-1.5 text-xs outline-none"
                  >
                    <option value="a4">A4</option>
                    <option value="letter">US Letter</option>
                  </select>
                </label>
              ) : (
                <div className="flex flex-wrap items-center gap-3 text-xs">
                  <label className="inline-flex items-center gap-1.5">
                    <span className="text-(--muted)">Output</span>
                    <select
                      value={imgTargetMime}
                      onChange={(e) =>
                        setImgTargetMime(
                          e.target.value as "image/png" | "image/jpeg" | "image/webp"
                        )
                      }
                      className="rounded-lg border border-(--gl) bg-(--field) px-2.5 py-1.5 text-xs font-semibold outline-none"
                    >
                      <option value="image/webp">WebP (.webp)</option>
                      <option value="image/png">PNG (.png)</option>
                      <option value="image/jpeg">JPG (.jpg)</option>
                    </select>
                  </label>
                  <label className="inline-flex items-center gap-1.5">
                    <span className="text-(--muted)">Max side</span>
                    <select
                      value={imgMaxSide}
                      onChange={(e) => setImgMaxSide(Number(e.target.value))}
                      className="rounded-lg border border-(--gl) bg-(--field) px-2.5 py-1.5 text-xs outline-none"
                    >
                      <option value={0}>Original</option>
                      <option value={2048}>2048 px</option>
                      <option value={1600}>1600 px</option>
                      <option value={1024}>1024 px</option>
                      <option value={720}>720 px</option>
                    </select>
                  </label>
                  <label className="inline-flex items-center gap-1.5">
                    <span className="text-(--muted)">Quality {imgQuality}%</span>
                    <input
                      type="range"
                      min={40}
                      max={100}
                      value={imgQuality}
                      onChange={(e) => setImgQuality(Number(e.target.value))}
                      className="w-20 accent-(--accent)"
                    />
                  </label>
                </div>
              )}

              <input
                ref={imgInputRef}
                type="file"
                hidden
                multiple
                accept="image/*,.png,.jpg,.jpeg,.webp,.svg,.ico,.bmp"
                onChange={(e) => {
                  const files = Array.from(e.target.files || []);
                  if (files.length > 0) void handleAddImages(files);
                  e.target.value = "";
                }}
              />
            </div>

            {images.length === 0 ? (
              <div className="flame-glass grid place-items-center rounded-2xl p-10 text-center text-sm text-(--muted)">
                <ImageIcon className="mb-2 h-6 w-6 text-(--accent) opacity-75" />
                {tab === "images"
                  ? "Drop or upload photos/scans to combine them into a clean multi-page PDF."
                  : "Drop or upload PNG, JPG, WebP, or SVG images to convert & resize in batch."}
              </div>
            ) : (
              <div className="grid grid-cols-2 sm:grid-cols-3 gap-3">
                {images.map((im, idx) => (
                  <div
                    key={im.id}
                    className="flame-glass relative overflow-hidden rounded-2xl p-2"
                  >
                    <img
                      src={im.dataUrl}
                      alt={im.name}
                      className="h-36 w-full rounded-xl object-contain bg-white"
                    />
                    <div className="mt-1.5 flex items-center justify-between gap-2 px-1 text-xs">
                      <span className="truncate text-(--muted)">
                        {idx + 1}. {im.name} ({im.width}×{im.height} · {formatBytes(im.sizeBytes)})
                      </span>
                      <button
                        type="button"
                        aria-label="Remove image"
                        onClick={() =>
                          setImages((prev) => prev.filter((x) => x.id !== im.id))
                        }
                        className="text-(--muted) hover:text-(--ink)"
                      >
                        <Trash2 className="h-3.5 w-3.5" />
                      </button>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>
        )}

        {status && <p className="text-xs font-medium text-(--accent)">{status}</p>}
      </div>
    </div>
  );
}

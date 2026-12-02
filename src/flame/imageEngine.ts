import type { CropPreset, PhotoFilters } from "./types";

export type ImagePresetId =
  | "none"
  | "auto"
  | "studio"
  | "golden"
  | "cinematic"
  | "bw"
  | "pastel"
  | "vivid";

export type ImageBackdropId =
  | "transparent"
  | "#ffffff"
  | "#0f1117"
  | "#f5efe6"
  | "gradient-sunset"
  | "gradient-ocean"
  | "gradient-studio";

export interface BrushStroke {
  mode: "blur" | "draw";
  points: Array<{ x: number; y: number }>; // normalized 0..1 on cropped output
  size: number; // normalized fraction of min(width, height), e.g. 0.04
  color: string;
}

export interface ImageEditState {
  filters: PhotoFilters;
  clarity: number; // 0..100
  shadows: number; // -50..50
  highlights: number; // -50..50
  fade: number; // 0..60
  grain: number; // 0..50
  rotate: number; // 0 | 90 | 180 | 270
  flip: boolean;
  crop: CropPreset;
  removeBg: boolean;
  bgTolerance: number; // 10..90
  bgColor: ImageBackdropId;
  padding: number; // 0..120
  cornerRadius: number; // 0..160
  text: string;
  textSize: number;
  textX: number; // 10..90
  textY: number; // 5..95
  textColor: string;
  textFont: "sans" | "serif" | "mono";
  textBg: boolean;
  maxSide: number;
  strokes: BrushStroke[];
}

export const IMAGE_PRESETS: Array<{
  id: ImagePresetId;
  label: string;
  filters: Partial<PhotoFilters>;
  clarity?: number;
  shadows?: number;
  highlights?: number;
  fade?: number;
  grain?: number;
}> = [
  {
    id: "none",
    label: "Original",
    filters: {
      brightness: 100,
      contrast: 100,
      saturate: 100,
      warmth: 0,
      hue: 0,
      vignette: 0,
      blur: 0,
      grayscale: 0,
      sepia: 0,
      invert: 0,
    },
    clarity: 0,
    shadows: 0,
    highlights: 0,
    fade: 0,
    grain: 0,
  },
  {
    id: "auto",
    label: "Auto Enhance",
    filters: {
      brightness: 104,
      contrast: 112,
      saturate: 114,
      warmth: 6,
      vignette: 12,
    },
    clarity: 28,
    shadows: 16,
    highlights: -10,
    fade: 0,
    grain: 0,
  },
  {
    id: "studio",
    label: "Studio Crisp",
    filters: {
      brightness: 103,
      contrast: 118,
      saturate: 106,
      warmth: -4,
      vignette: 16,
    },
    clarity: 48,
    shadows: 12,
    highlights: -14,
    fade: 0,
    grain: 0,
  },
  {
    id: "golden",
    label: "Golden Hour",
    filters: {
      brightness: 105,
      contrast: 108,
      saturate: 122,
      warmth: 26,
      vignette: 22,
    },
    clarity: 20,
    shadows: 18,
    highlights: -12,
    fade: 8,
    grain: 8,
  },
  {
    id: "cinematic",
    label: "Cinematic",
    filters: {
      brightness: 98,
      contrast: 122,
      saturate: 94,
      warmth: -10,
      vignette: 34,
    },
    clarity: 32,
    shadows: 14,
    highlights: -18,
    fade: 16,
    grain: 14,
  },
  {
    id: "bw",
    label: "B&W Pro",
    filters: {
      brightness: 102,
      contrast: 132,
      saturate: 100,
      grayscale: 100,
      vignette: 28,
    },
    clarity: 40,
    shadows: 10,
    highlights: -12,
    fade: 8,
    grain: 16,
  },
  {
    id: "pastel",
    label: "Soft Pastel",
    filters: {
      brightness: 109,
      contrast: 92,
      saturate: 90,
      warmth: 10,
      vignette: 8,
    },
    clarity: 8,
    shadows: 24,
    highlights: -8,
    fade: 24,
    grain: 0,
  },
  {
    id: "vivid",
    label: "Vibrant Pop",
    filters: {
      brightness: 104,
      contrast: 116,
      saturate: 138,
      warmth: 4,
      vignette: 10,
    },
    clarity: 34,
    shadows: 12,
    highlights: -8,
    fade: 0,
    grain: 0,
  },
];

export const CROP_RATIOS: Record<CropPreset, number | null> = {
  orig: null,
  "1:1": 1,
  "4:5": 4 / 5,
  "3:4": 3 / 4,
  "3:2": 3 / 2,
  "16:9": 16 / 9,
  "9:16": 9 / 16,
};

export function createDefaultEditState(defaultFilters: PhotoFilters): ImageEditState {
  return {
    filters: { ...defaultFilters },
    clarity: 0,
    shadows: 0,
    highlights: 0,
    fade: 0,
    grain: 0,
    rotate: 0,
    flip: false,
    crop: "orig",
    removeBg: false,
    bgTolerance: 36,
    bgColor: "transparent",
    padding: 0,
    cornerRadius: 0,
    text: "",
    textSize: 60,
    textX: 50,
    textY: 86,
    textColor: "#ffffff",
    textFont: "sans",
    textBg: false,
    maxSide: 0,
    strokes: [],
  };
}

function clampByte(n: number): number {
  return n < 0 ? 0 : n > 255 ? 255 : n;
}

function applyEdgeFloodCutout(
  ctx: CanvasRenderingContext2D,
  w: number,
  h: number,
  tolerance: number
): void {
  const imgData = ctx.getImageData(0, 0, w, h);
  const data = imgData.data;
  const total = w * h;
  if (total === 0) return;

  // Sample average edge color across the 4 corners + edge midpoints
  const sampleCoords: Array<[number, number]> = [
    [0, 0],
    [w - 1, 0],
    [0, h - 1],
    [w - 1, h - 1],
    [Math.floor(w / 2), 0],
    [Math.floor(w / 2), h - 1],
    [0, Math.floor(h / 2)],
    [w - 1, Math.floor(h / 2)],
  ];

  // Pick the dominant corner color cluster (median-like closest to corner[0])
  let refR = 0;
  let refG = 0;
  let refB = 0;
  let refCount = 0;
  const c0Idx = 0;
  const c0R = data[c0Idx];
  const c0G = data[c0Idx + 1];
  const c0B = data[c0Idx + 2];

  for (const [sx, sy] of sampleCoords) {
    const idx = (sy * w + sx) * 4;
    if (data[idx + 3] < 20) continue;
    const dist = Math.hypot(data[idx] - c0R, data[idx + 1] - c0G, data[idx + 2] - c0B);
    if (dist < 90 || refCount === 0) {
      refR += data[idx];
      refG += data[idx + 1];
      refB += data[idx + 2];
      refCount++;
    }
  }
  if (refCount === 0) return;
  refR /= refCount;
  refG /= refCount;
  refB /= refCount;

  const maxDist = (tolerance / 100) * 190 + 14;
  const featherRange = maxDist * 0.35;
  const hardDist = maxDist - featherRange;

  const visited = new Uint8Array(total);
  const bgMask = new Uint8Array(total);
  const queue = new Int32Array(total);
  let head = 0;
  let tail = 0;

  const pushIfBg = (x: number, y: number) => {
    const pos = y * w + x;
    if (visited[pos]) return;
    visited[pos] = 1;
    const idx = pos * 4;
    if (data[idx + 3] < 16) {
      bgMask[pos] = 255;
      queue[tail++] = pos;
      return;
    }
    const d = Math.hypot(data[idx] - refR, data[idx + 1] - refG, data[idx + 2] - refB);
    if (d <= maxDist) {
      bgMask[pos] =
        d <= hardDist
          ? 255
          : Math.round(255 * (1 - (d - hardDist) / Math.max(1, featherRange)));
      queue[tail++] = pos;
    }
  };

  for (let x = 0; x < w; x++) {
    pushIfBg(x, 0);
    pushIfBg(x, h - 1);
  }
  for (let y = 1; y < h - 1; y++) {
    pushIfBg(0, y);
    pushIfBg(w - 1, y);
  }

  while (head < tail) {
    const pos = queue[head++];
    const x = pos % w;
    const y = (pos - x) / w;
    if (x > 0) pushIfBg(x - 1, y);
    if (x + 1 < w) pushIfBg(x + 1, y);
    if (y > 0) pushIfBg(x, y - 1);
    if (y + 1 < h) pushIfBg(x, y + 1);
  }

  for (let p = 0; p < total; p++) {
    const m = bgMask[p];
    if (m > 0) {
      const idx = p * 4;
      data[idx + 3] = Math.round(data[idx + 3] * (1 - m / 255));
    }
  }

  ctx.putImageData(imgData, 0, 0);
}

function applyPixelToneAndClarity(
  ctx: CanvasRenderingContext2D,
  w: number,
  h: number,
  state: Pick<ImageEditState, "clarity" | "shadows" | "highlights" | "fade" | "grain">
): void {
  const { clarity, shadows, highlights, fade, grain } = state;
  if (!clarity && !shadows && !highlights && !fade && !grain) return;

  const imgData = ctx.getImageData(0, 0, w, h);
  const d = imgData.data;
  const total = w * h;

  let origCopy: Uint8ClampedArray | null = null;
  if (clarity > 0) {
    origCopy = new Uint8ClampedArray(d);
  }

  const shadowAmt = shadows * 0.9;
  const highlightAmt = highlights * 0.9;
  const fadeLift = fade * 0.75;
  const fadeCompress = 1 - (fade / 100) * 0.25;
  const sharpenStrength = (clarity / 100) * 1.1;

  // Simple deterministic LCG for organic grain so sliders don't flicker wildly
  let seed = 1337;
  const nextRand = () => {
    seed = (seed * 1664525 + 1013904223) >>> 0;
    return seed / 4294967296 - 0.5;
  };

  for (let y = 0; y < h; y++) {
    for (let x = 0; x < w; x++) {
      const pos = y * w + x;
      const idx = pos * 4;
      if (d[idx + 3] === 0) continue;

      let r = d[idx];
      let g = d[idx + 1];
      let b = d[idx + 2];

      // 3x3 unsharp mask on RGB
      if (origCopy && x > 0 && x < w - 1 && y > 0 && y < h - 1) {
        const up = ((y - 1) * w + x) * 4;
        const dn = ((y + 1) * w + x) * 4;
        const lf = (y * w + (x - 1)) * 4;
        const rt = (y * w + (x + 1)) * 4;
        const avgR =
          (origCopy[up] + origCopy[dn] + origCopy[lf] + origCopy[rt] + origCopy[idx]) / 5;
        const avgG =
          (origCopy[up + 1] +
            origCopy[dn + 1] +
            origCopy[lf + 1] +
            origCopy[rt + 1] +
            origCopy[idx + 1]) /
          5;
        const avgB =
          (origCopy[up + 2] +
            origCopy[dn + 2] +
            origCopy[lf + 2] +
            origCopy[rt + 2] +
            origCopy[idx + 2]) /
          5;
        r = r + (r - avgR) * sharpenStrength;
        g = g + (g - avgG) * sharpenStrength;
        b = b + (b - avgB) * sharpenStrength;
      }

      // Shadows & Highlights recovery
      if (shadowAmt !== 0 || highlightAmt !== 0) {
        const lum = (0.299 * r + 0.587 * g + 0.114 * b) / 255;
        const shadowWeight = Math.pow(1 - Math.min(1, lum), 1.7);
        const highlightWeight = Math.pow(Math.max(0, lum), 1.7);
        const delta = shadowAmt * shadowWeight + highlightAmt * highlightWeight;
        r += delta;
        g += delta;
        b += delta;
      }

      // Matte fade
      if (fade > 0) {
        r = r * fadeCompress + fadeLift;
        g = g * fadeCompress + fadeLift;
        b = b * fadeCompress + fadeLift;
      }

      // Film grain
      if (grain > 0 && pos < total) {
        const gDelta = nextRand() * grain * 1.4;
        r += gDelta;
        g += gDelta;
        b += gDelta;
      }

      d[idx] = clampByte(r);
      d[idx + 1] = clampByte(g);
      d[idx + 2] = clampByte(b);
    }
  }

  ctx.putImageData(imgData, 0, 0);
}

function drawRoundedRectPath(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  w: number,
  h: number,
  r: number
) {
  const radius = Math.min(r, w / 2, h / 2);
  ctx.beginPath();
  ctx.moveTo(x + radius, y);
  ctx.arcTo(x + w, y, x + w, y + h, radius);
  ctx.arcTo(x + w, y + h, x, y + h, radius);
  ctx.arcTo(x, y + h, x, y, radius);
  ctx.arcTo(x, y, x + w, y, radius);
  ctx.closePath();
}

function fillBackdrop(
  ctx: CanvasRenderingContext2D,
  w: number,
  h: number,
  bgColor: ImageBackdropId
) {
  if (bgColor === "transparent") return;
  if (bgColor === "gradient-sunset") {
    const grad = ctx.createLinearGradient(0, 0, w, h);
    grad.addColorStop(0, "#ff9a76");
    grad.addColorStop(0.5, "#f06292");
    grad.addColorStop(1, "#5c4d9a");
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, w, h);
    return;
  }
  if (bgColor === "gradient-ocean") {
    const grad = ctx.createLinearGradient(0, 0, w, h);
    grad.addColorStop(0, "#0f2027");
    grad.addColorStop(0.5, "#203a43");
    grad.addColorStop(1, "#2c5364");
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, w, h);
    return;
  }
  if (bgColor === "gradient-studio") {
    const grad = ctx.createRadialGradient(w * 0.5, h * 0.35, 10, w * 0.5, h * 0.5, Math.max(w, h) * 0.75);
    grad.addColorStop(0, "#f5f5f7");
    grad.addColorStop(1, "#d2d6de");
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, w, h);
    return;
  }
  ctx.fillStyle = bgColor;
  ctx.fillRect(0, 0, w, h);
}

export function renderImageEditToCanvas(
  im: HTMLImageElement,
  targetCanvas: HTMLCanvasElement,
  state: ImageEditState,
  maxPreviewDim = 2000
): void {
  const { filters, rotate, flip, crop } = state;
  const swap = rotate % 180 !== 0;
  const sw = swap ? im.naturalHeight : im.naturalWidth;
  const sh = swap ? im.naturalWidth : im.naturalHeight;
  const scale = Math.min(1, maxPreviewDim / Math.max(1, Math.max(sw, sh)));
  const bw = Math.max(1, Math.round(sw * scale));
  const bh = Math.max(1, Math.round(sh * scale));

  const offscreen = document.createElement("canvas");
  offscreen.width = bw;
  offscreen.height = bh;
  const bctx = offscreen.getContext("2d");
  if (!bctx) return;

  const warmSepia = filters.warmth > 0 ? filters.warmth * 0.6 : 0;
  const coolHue = filters.warmth < 0 ? filters.warmth * 0.4 : 0;
  const totalSepia = Math.min(100, filters.sepia + warmSepia);
  const totalHue = filters.hue + coolHue;

  bctx.filter = `brightness(${filters.brightness}%) contrast(${filters.contrast}%) saturate(${filters.saturate}%) hue-rotate(${totalHue}deg) blur(${filters.blur}px) grayscale(${filters.grayscale}%) sepia(${totalSepia}%) invert(${filters.invert}%)`;
  bctx.save();
  bctx.translate(bw / 2, bh / 2);
  bctx.rotate((rotate * Math.PI) / 180);
  if (flip) bctx.scale(-1, 1);
  const dw = im.naturalWidth * scale;
  const dh = im.naturalHeight * scale;
  bctx.drawImage(im, -dw / 2, -dh / 2, dw, dh);
  bctx.restore();

  const ratio = CROP_RATIOS[crop] ?? bw / bh;
  let cw = bw;
  let ch = bh;
  if (bw / bh > ratio) cw = Math.round(bh * ratio);
  else ch = Math.round(bw / ratio);

  const cropped = document.createElement("canvas");
  cropped.width = Math.max(1, cw);
  cropped.height = Math.max(1, ch);
  const cctx = cropped.getContext("2d");
  if (!cctx) return;

  cctx.drawImage(
    offscreen,
    Math.round((bw - cw) / 2),
    Math.round((bh - ch) / 2),
    cw,
    ch,
    0,
    0,
    cw,
    ch
  );

  // Pixel tone, clarity, fade, grain
  applyPixelToneAndClarity(cctx, cw, ch, state);

  // Edge-aware background cutout
  if (state.removeBg) {
    applyEdgeFloodCutout(cctx, cw, ch, state.bgTolerance);
  }

  // Interactive strokes (privacy blur + drawing)
  if (state.strokes.length > 0) {
    const minSide = Math.min(cw, ch);
    const hasBlurStroke = state.strokes.some((s) => s.mode === "blur");
    let blurredLayer: HTMLCanvasElement | null = null;
    if (hasBlurStroke) {
      blurredLayer = document.createElement("canvas");
      blurredLayer.width = cw;
      blurredLayer.height = ch;
      const blCtx = blurredLayer.getContext("2d");
      if (blCtx) {
        blCtx.filter = `blur(${Math.max(8, Math.round(minSide * 0.025))}px)`;
        blCtx.drawImage(cropped, 0, 0);
      }
    }

    for (const stroke of state.strokes) {
      if (stroke.points.length === 0) continue;
      const strokePx = Math.max(4, stroke.size * minSide);
      if (stroke.mode === "blur" && blurredLayer) {
        cctx.save();
        cctx.beginPath();
        stroke.points.forEach((pt, idx) => {
          const px = pt.x * cw;
          const py = pt.y * ch;
          if (idx === 0) cctx.moveTo(px, py);
          else cctx.lineTo(px, py);
        });
        cctx.lineCap = "round";
        cctx.lineJoin = "round";
        cctx.lineWidth = strokePx;
        // Clip using stroke outline via offscreen mask
        const mask = document.createElement("canvas");
        mask.width = cw;
        mask.height = ch;
        const mctx = mask.getContext("2d");
        if (mctx) {
          mctx.lineCap = "round";
          mctx.lineJoin = "round";
          mctx.lineWidth = strokePx;
          mctx.strokeStyle = "#000";
          mctx.beginPath();
          stroke.points.forEach((pt, idx) => {
            const px = pt.x * cw;
            const py = pt.y * ch;
            if (idx === 0) mctx.moveTo(px, py);
            else mctx.lineTo(px, py);
          });
          if (stroke.points.length === 1) {
            mctx.arc(
              stroke.points[0].x * cw,
              stroke.points[0].y * ch,
              strokePx / 2,
              0,
              Math.PI * 2
            );
            mctx.fill();
          } else {
            mctx.stroke();
          }
          mctx.globalCompositeOperation = "source-in";
          mctx.drawImage(blurredLayer, 0, 0);
          cctx.drawImage(mask, 0, 0);
        }
        cctx.restore();
      } else if (stroke.mode === "draw") {
        cctx.save();
        cctx.lineCap = "round";
        cctx.lineJoin = "round";
        cctx.lineWidth = strokePx;
        cctx.strokeStyle = stroke.color;
        cctx.fillStyle = stroke.color;
        cctx.beginPath();
        stroke.points.forEach((pt, idx) => {
          const px = pt.x * cw;
          const py = pt.y * ch;
          if (idx === 0) cctx.moveTo(px, py);
          else cctx.lineTo(px, py);
        });
        if (stroke.points.length === 1) {
          cctx.arc(
            stroke.points[0].x * cw,
            stroke.points[0].y * ch,
            strokePx / 2,
            0,
            Math.PI * 2
          );
          cctx.fill();
        } else {
          cctx.stroke();
        }
        cctx.restore();
      }
    }
  }

  // Vignette on image
  if (filters.vignette > 0) {
    const grad = cctx.createRadialGradient(
      cw / 2,
      ch / 2,
      Math.min(cw, ch) * 0.25,
      cw / 2,
      ch / 2,
      Math.max(cw, ch) * 0.72
    );
    grad.addColorStop(0, "rgba(0,0,0,0)");
    grad.addColorStop(1, `rgba(0,0,0,${(filters.vignette / 100) * 0.8})`);
    cctx.fillStyle = grad;
    cctx.fillRect(0, 0, cw, ch);
  }

  // Outer framing (padding + backdrop + rounded corners)
  const padPx = Math.round((state.padding / 1000) * Math.max(cw, ch));
  const outW = cw + padPx * 2;
  const outH = ch + padPx * 2;
  targetCanvas.width = outW;
  targetCanvas.height = outH;
  const outCtx = targetCanvas.getContext("2d");
  if (!outCtx) return;

  outCtx.clearRect(0, 0, outW, outH);
  fillBackdrop(outCtx, outW, outH, state.bgColor);

  const radiusPx = Math.round((state.cornerRadius / 500) * Math.min(cw, ch));
  outCtx.save();
  if (radiusPx > 0) {
    drawRoundedRectPath(outCtx, padPx, padPx, cw, ch, radiusPx);
    outCtx.clip();
  }
  outCtx.drawImage(cropped, padPx, padPx, cw, ch);
  outCtx.restore();

  // Text overlay
  if (state.text.trim()) {
    const fontFamily =
      state.textFont === "serif"
        ? '"Source Serif 4", Georgia, serif'
        : state.textFont === "mono"
        ? '"JetBrains Mono", ui-monospace, monospace'
        : '"Plus Jakarta Sans", -apple-system, sans-serif';
    const fs = Math.max(14, Math.round(((outW * state.textSize) / 1000) * 1.35));
    outCtx.save();
    outCtx.font = `700 ${fs}px ${fontFamily}`;
    outCtx.textAlign = "center";
    outCtx.textBaseline = "middle";
    const tx = (outW * state.textX) / 100;
    const ty = (outH * state.textY) / 100;

    if (state.textBg) {
      const metrics = outCtx.measureText(state.text);
      const boxW = Math.min(outW * 0.94, metrics.width + fs * 1.1);
      const boxH = fs * 1.65;
      outCtx.fillStyle = "rgba(15, 17, 23, 0.72)";
      drawRoundedRectPath(outCtx, tx - boxW / 2, ty - boxH / 2, boxW, boxH, boxH / 2);
      outCtx.fill();
    } else {
      outCtx.shadowColor = "rgba(0,0,0,0.62)";
      outCtx.shadowBlur = fs * 0.25;
      outCtx.shadowOffsetY = fs * 0.06;
    }
    outCtx.fillStyle = state.textColor;
    outCtx.fillText(state.text, tx, ty, outW * 0.9);
    outCtx.restore();
  }
}

export function mergePartialEditConfig(
  base: ImageEditState,
  patch: Record<string, unknown>,
  defaultFilters: PhotoFilters
): ImageEditState {
  const clampNum = (v: unknown, min: number, max: number, fb: number) => {
    const n = Number(v);
    return Number.isFinite(n) ? Math.min(max, Math.max(min, n)) : fb;
  };

  let next: ImageEditState = {
    ...base,
    filters: { ...base.filters },
    strokes: [...base.strokes],
  };

  if (typeof patch.preset === "string") {
    const found = IMAGE_PRESETS.find((p) => p.id === patch.preset);
    if (found) {
      next.filters = { ...defaultFilters, ...found.filters };
      next.clarity = found.clarity ?? 0;
      next.shadows = found.shadows ?? 0;
      next.highlights = found.highlights ?? 0;
      next.fade = found.fade ?? 0;
      next.grain = found.grain ?? 0;
    }
  }

  const filterBounds: Record<keyof PhotoFilters, [number, number]> = {
    brightness: [50, 150],
    contrast: [50, 150],
    saturate: [0, 200],
    warmth: [-50, 50],
    hue: [-180, 180],
    vignette: [0, 100],
    blur: [0, 10],
    grayscale: [0, 100],
    sepia: [0, 100],
    invert: [0, 100],
  };

  (Object.keys(filterBounds) as Array<keyof PhotoFilters>).forEach((k) => {
    if (k in patch) {
      const [mn, mx] = filterBounds[k];
      next.filters[k] = clampNum(patch[k], mn, mx, next.filters[k]);
    }
  });

  if ("clarity" in patch) next.clarity = clampNum(patch.clarity, 0, 100, next.clarity);
  if ("shadows" in patch) next.shadows = clampNum(patch.shadows, -50, 50, next.shadows);
  if ("highlights" in patch) next.highlights = clampNum(patch.highlights, -50, 50, next.highlights);
  if ("fade" in patch) next.fade = clampNum(patch.fade, 0, 60, next.fade);
  if ("grain" in patch) next.grain = clampNum(patch.grain, 0, 50, next.grain);
  if (patch.rotate === 0 || patch.rotate === 90 || patch.rotate === 180 || patch.rotate === 270) {
    next.rotate = patch.rotate;
  }
  if (typeof patch.flip === "boolean") next.flip = patch.flip;
  if (typeof patch.crop === "string" && patch.crop in CROP_RATIOS) {
    next.crop = patch.crop as CropPreset;
  }
  if (typeof patch.removeBg === "boolean") next.removeBg = patch.removeBg;
  if ("bgTolerance" in patch) next.bgTolerance = clampNum(patch.bgTolerance, 10, 90, next.bgTolerance);
  if (typeof patch.bgColor === "string") {
    const bgMap: Record<string, ImageBackdropId> = {
      transparent: "transparent",
      none: "transparent",
      "#ffffff": "#ffffff",
      white: "#ffffff",
      "#0f1117": "#0f1117",
      obsidian: "#0f1117",
      dark: "#0f1117",
      black: "#0f1117",
      "#f5efe6": "#f5efe6",
      cream: "#f5efe6",
      "gradient-sunset": "gradient-sunset",
      sunset: "gradient-sunset",
      "gradient-ocean": "gradient-ocean",
      ocean: "gradient-ocean",
      "gradient-studio": "gradient-studio",
      studio: "gradient-studio",
    };
    const mapped = bgMap[patch.bgColor.trim().toLowerCase()];
    if (mapped) {
      next.bgColor = mapped;
    }
  }
  if ("padding" in patch) next.padding = clampNum(patch.padding, 0, 120, next.padding);
  if ("cornerRadius" in patch) next.cornerRadius = clampNum(patch.cornerRadius, 0, 160, next.cornerRadius);
  if (typeof patch.text === "string") next.text = patch.text.slice(0, 80);
  if ("textSize" in patch) next.textSize = clampNum(patch.textSize, 20, 140, next.textSize);
  if ("textX" in patch) next.textX = clampNum(patch.textX, 10, 90, next.textX);
  if ("textY" in patch) next.textY = clampNum(patch.textY, 5, 95, next.textY);
  if (typeof patch.textColor === "string" && /^#[0-9a-f]{6}$/i.test(patch.textColor)) {
    next.textColor = patch.textColor;
  }
  if (patch.textFont === "sans" || patch.textFont === "serif" || patch.textFont === "mono") {
    next.textFont = patch.textFont;
  }
  if (typeof patch.textBg === "boolean") next.textBg = patch.textBg;
  if (typeof patch.maxSide === "number" && patch.maxSide >= 0) next.maxSide = patch.maxSide;

  return next;
}

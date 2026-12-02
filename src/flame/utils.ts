import mammoth from "mammoth";
import { calculateAgeFromBirthday } from "./ageGuard";
import {
  ARTIFACT_RULES,
  BROWSER_KNOWLEDGE,
  BUG_FINDING_RULES,
  CODING_RULES,
  DOC_PDF_RULES,
  DOMAIN_EXPERTISE,
  GAME_RULES,
  HARDWARE_OS_PROTOCOL,
  IMAGE_RULES,
  IQBAL_ADVANCED_TECH_PROTOCOL,
  KIND_PLAIN_ENGLISH_PROTOCOL,
  LIQUID_GLASS_BUILD_PROTOCOL,
  MODES,
  OPUS_CORE_CODING_MANDATE,
  REAL_DATA_RULES,
  SITE_RULES,
  VIDEO_RULES,
  VIDEO_UNDERSTANDING_RULES,
  WEB_OFF,
  WEB_ON,
  WRITING_RULES,
} from "./constants";
import type { FlameMode, FlameState, PendingAttachment, ProjectWorkspace, UserProfile } from "./types";

export function formatRelativeTime(timestampMs?: number): string {
  if (!timestampMs || !Number.isFinite(timestampMs)) return "Just now";
  const diffSec = Math.max(0, Math.floor((Date.now() - timestampMs) / 1000));
  if (diffSec < 60) return "Just now";
  const mins = Math.floor(diffSec / 60);
  if (mins < 60) return `${mins} ${mins === 1 ? "minute" : "minutes"} ago`;
  const hrs = Math.floor(mins / 60);
  if (hrs < 24) return `${hrs} ${hrs === 1 ? "hour" : "hours"} ago`;
  const days = Math.floor(hrs / 24);
  if (days < 30) return `${days} ${days === 1 ? "day" : "days"} ago`;
  const months = Math.floor(days / 30);
  return `${months} ${months === 1 ? "month" : "months"} ago`;
}

export function isCoffeeAndCodingTime(now: Date = new Date()): boolean {
  const hour = now.getHours();
  return (
    (hour >= 6 && hour <= 10) || // Morning coffee (6:00 AM – 10:59 AM)
    hour === 12 || // Midday / 12 PM coffee
    (hour >= 14 && hour <= 16) // Afternoon coffee break (2:00 PM – 4:59 PM)
  );
}

export function getWeekdayGreeting(name?: string, now: Date = new Date()): string {
  const cleanName = (name || "").trim();
  if (isCoffeeAndCodingTime(now)) {
    return cleanName ? `Coffee and coding time, ${cleanName}` : "Coffee and coding time";
  }
  const weekday = now.toLocaleDateString("en-US", { weekday: "long" });
  if (cleanName) {
    return `Happy ${weekday}, ${cleanName}`;
  }
  return `Happy ${weekday}`;
}

export interface HomeGreetingData {
  headline: string;
  badge: {
    icon: string;
    text: string;
    pillClass: string;
  };
  subtitle: string;
}

export function getHomeGreetingData(
  name?: string,
  age?: number | null,
  now: Date = new Date()
): HomeGreetingData {
  const cleanName = (name || "").trim();
  const headline = getWeekdayGreeting(cleanName, now);

  if (age !== null && age !== undefined) {
    if (age <= 12) {
      return {
        headline,
        badge: {
          icon: "🌟",
          text: `Junior Creator & STEM Studio · Age ${age}`,
          pillClass: "border-amber-500/30 bg-amber-500/10 text-amber-600 dark:text-amber-400",
        },
        subtitle: cleanName
          ? `Welcome, ${cleanName}! Ready to build fun games, explore cool science, and bring your creative coding ideas to life? I'm here to help you step by step with zero stress!`
          : "Ready to build fun games, explore cool science, and bring your creative coding ideas to life? I'm here to help you step by step with zero stress!",
      };
    }
    if (age <= 17) {
      return {
        headline,
        badge: {
          icon: "⚡",
          text: `Teen Dev & Student Studio · Age ${age}`,
          pillClass: "border-sky-500/30 bg-sky-500/10 text-sky-600 dark:text-sky-400",
        },
        subtitle: cleanName
          ? `Welcome back, ${cleanName}! Whether you're building full-stack apps, mastering algorithms, or crafting games, let's engineer something awesome together.`
          : "Whether you're building full-stack apps, mastering algorithms, or crafting games, let's engineer something awesome together.",
      };
    }
    return {
      headline,
      badge: {
        icon: "⚡",
        text: "Claude-Caliber Engineering · Opus Pro",
        pillClass: "border-emerald-500/30 bg-emerald-500/10 text-emerald-600 dark:text-emerald-400",
      },
      subtitle: cleanName
        ? `Welcome back, ${cleanName}. Claude Code scope, system invariants, and full-repo precision are active. What are we architecting, auditing, or deploying today?`
        : "Claude Code scope, system invariants, and full-repo precision are active. What are we architecting, auditing, or deploying today?",
    };
  }

  return {
    headline,
    badge: {
      icon: "✨",
      text: "Opus Core · Claude Code Precision",
      pillClass: "border-(--accent)/30 bg-(--accent)/10 text-(--accent)",
    },
    subtitle: cleanName
      ? `Welcome back, ${cleanName}! Ready to architect production software, solve deep problems, or craft creative projects with Claude-caliber precision.`
      : "Ready to architect production software, solve deep problems, or craft creative projects with Claude-caliber precision.",
  };
}

export interface HomeSuggestion {
  mode: FlameMode;
  label: string;
  prompt: string;
  web?: boolean;
  category?: string;
}

export function getSuggestionsForAge(age?: number | null): HomeSuggestion[] {
  if (age !== null && age !== undefined) {
    if (age <= 12) {
      return [
        {
          mode: "build",
          category: "Game & Fun",
          label: "Build a colorful bouncing bubble pop game",
          prompt:
            "Build an original, single-file HTML5 Canvas 2D game with colorful bouncing bubbles that make gentle pleasant sounds when popped, a score counter, and easy keyboard/mouse controls.",
        },
        {
          mode: "code",
          category: "Coding Lab",
          label: "Write a secret message encoder in Python",
          prompt:
            "Write a fun, beginner-friendly Python script that encodes and decodes secret messages using a Caesar cipher, with friendly comments explaining how it works and test messages.",
        },
        {
          mode: "auto",
          category: "STEM & Science",
          label: "Explain how rockets and gravity work with fun analogies",
          prompt:
            "Explain how rockets reach space and how gravity works using fun, vivid real-world analogies, step-by-step explanations, and cool cosmic facts.",
        },
        {
          mode: "write",
          category: "Creative Story",
          label: "Start an interactive fantasy adventure story",
          prompt:
            "Write the beginning of an exciting interactive adventure story where I get to choose the path of a young dragon trainer exploring an enchanted kingdom.",
        },
      ];
    }
    if (age <= 17) {
      return [
        {
          mode: "build",
          category: "Arcade Engine",
          label: "Build an arcade space combat game with particle trails",
          prompt:
            "Build an ultra-polished single-file HTML5 Canvas 2D space combat arcade game with smooth ship controls, laser bursts, particle explosions, sound synth, and high scores.",
        },
        {
          mode: "code",
          category: "Python Dev",
          label: "Build a modular Python quiz engine or CLI bot",
          prompt:
            "Write a clean, modular Python quiz engine CLI with timer countdowns, score tracking, multiple question categories, robust error handling, and unit tests.",
        },
        {
          mode: "code",
          category: "Computer Science",
          label: "Master sorting algorithms with visual explanations",
          prompt:
            "Write clean implementations of QuickSort, MergeSort, and Binary Search in TypeScript with step-by-step invariant explanations, comparisons, and test cases.",
        },
        {
          mode: "write",
          category: "Portfolio & Essay",
          label: "Draft a standout coding project showcase & README",
          prompt:
            "Help me write a compelling, authentic project overview and README for my GitHub portfolio that clearly highlights real problem-solving and architecture.",
        },
      ];
    }
  }

  return [
    {
      mode: "build",
      category: "Artifact Build",
      label: "Build a liquid-glass arcade game like Shatter Range",
      prompt:
        "Build an original, ultra-polished single-file HTML5 Canvas 2D liquid-glass arcade game comparable to Shatter Range: living multi-hue gradient mesh backdrop, real Canvas lens refraction & specular highlights, Timed & Survival modes, hitstop slow-mo, recoil crosshair, shard particles, Web Audio combo synth with mute toggle, high-score saving, and R-key restart.",
    },
    {
      mode: "code",
      category: "Claude Code",
      label: "Generate a production CLAUDE.md with full repo invariants",
      prompt:
        "Generate a comprehensive, production-grade CLAUDE.md for my project following Claude Code standards: single-line dev/build/test/lint commands, directory architecture map, strict invariants (parameterized SQL, zero TODOs, boundary schema validation, effect cleanup), and git workflow rules.",
    },
    {
      mode: "code",
      category: "Systems Craft",
      label: "Architect a lock-free Python ring buffer with verified tests",
      prompt:
        "Write a complete, thread-safe Python ring buffer module with edge-case unit tests verified using Python Code Execution, and explain how to run it.",
    },
    {
      mode: "review",
      category: "Systems Audit",
      label: "Run a rigorous multi-file bug audit with edge-case tests",
      prompt:
        "Perform a principal-engineer-level bug audit on a concurrency and state-management system: pinpoint race conditions, stale closures, memory leaks, and provide complete drop-in fixes with regression tests.",
    },
    {
      mode: "write",
      category: "Executive Memo",
      label: "Draft a sharp product launch memo with zero fluff",
      prompt:
        "Write a crisp, persuasive 350-word launch memo to engineering and design leadership announcing a faster offline-first sync engine. Clear structure, active voice, zero clichés.",
    },
  ];
}

export function downloadBlob(filename: string, blob: Blob): void {
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}

export function downloadText(
  filename: string,
  text: string,
  mime = "text/plain;charset=utf-8"
): void {
  downloadBlob(filename, new Blob([text], { type: mime }));
}

export async function copyText(text: string): Promise<boolean> {
  try {
    if (navigator.clipboard?.writeText) {
      await navigator.clipboard.writeText(text);
      return true;
    }
  } catch {
    // Fall through to execCommand fallback
  }
  try {
    const el = document.createElement("textarea");
    el.value = text;
    el.setAttribute("readonly", "");
    el.style.position = "fixed";
    el.style.left = "-9999px";
    document.body.appendChild(el);
    el.select();
    const ok = document.execCommand("copy");
    el.remove();
    return ok;
  } catch {
    return false;
  }
}

export function fixSvg(code: string): string {
  let sanitized = code
    .replace(/<script[\s\S]*?<\/script>/gi, "")
    .replace(/\son[a-z]+\s*=\s*(?:"[^"]*"|'[^']*'|[^\s>]+)/gi, "");

  sanitized = sanitized.replace(
    /&(?!(?:amp|lt|gt|quot|apos|#\d+|#x[0-9a-fA-F]+);)/g,
    "&amp;"
  );

  if (!/xmlns=/.test(sanitized)) {
    sanitized = sanitized.replace(
      /<svg\b/,
      '<svg xmlns="http://www.w3.org/2000/svg"'
    );
  }
  if (/xlink:/i.test(sanitized) && !/xmlns:xlink=/i.test(sanitized)) {
    sanitized = sanitized.replace(
      /<svg\b/,
      '<svg xmlns:xlink="http://www.w3.org/1999/xlink"'
    );
  }

  const svgTagMatch = sanitized.match(/<svg\b([^>]*)>/i);
  if (svgTagMatch) {
    const attrs = svgTagMatch[1];
    const hasWidth = /\bwidth\s*=/i.test(attrs);
    const hasHeight = /\bheight\s*=/i.test(attrs);
    if (!hasWidth || !hasHeight) {
      const vbMatch = attrs.match(
        /viewBox\s*=\s*["']\s*[-\d.]+[\s,]+[-\d.]+[\s,]+([\d.]+)[\s,]+([\d.]+)/i
      );
      const w = vbMatch ? Number(vbMatch[1]) || 1024 : 1024;
      const h = vbMatch ? Number(vbMatch[2]) || 1024 : 1024;
      let extra = "";
      if (!hasWidth) extra += ` width="${w}"`;
      if (!hasHeight) extra += ` height="${h}"`;
      sanitized = sanitized.replace(/<svg\b/, `<svg${extra}`);
    }
  }

  return sanitized;
}

export function svgToDataUrl(code: string): string {
  return "data:image/svg+xml;charset=utf-8," + encodeURIComponent(fixSvg(code));
}

export function svgToRasterBlob(
  code: string,
  targetWidth = 2048,
  mimeType: "image/png" | "image/jpeg" | "image/webp" = "image/png",
  quality = 0.94
): Promise<Blob> {
  return new Promise((resolve, reject) => {
    const fixed = fixSvg(code);
    const vb =
      fixed.match(
        /viewBox=["']\s*[-\d.]+[\s,]+[-\d.]+[\s,]+([\d.]+)[\s,]+([\d.]+)/
      ) || [];
    const w = targetWidth;
    const vw = Number(vb[1]) || 1;
    const vh = Number(vb[2]) || 1;
    const h = Math.max(1, Math.round(targetWidth * (vh / vw)));
    const img = new Image();
    img.onload = () => {
      const canvas = document.createElement("canvas");
      canvas.width = w;
      canvas.height = h;
      const ctx = canvas.getContext("2d");
      if (!ctx) {
        reject(new Error("Canvas unavailable"));
        return;
      }
      if (mimeType === "image/jpeg") {
        ctx.fillStyle = "#ffffff";
        ctx.fillRect(0, 0, w, h);
      }
      ctx.drawImage(img, 0, 0, w, h);
      canvas.toBlob(
        (b) => (b ? resolve(b) : reject(new Error("Failed to encode image"))),
        mimeType,
        quality
      );
    };
    img.onerror = () => reject(new Error("Failed to render SVG"));
    img.src = svgToDataUrl(fixed);
  });
}

export function svgToPngBlob(code: string, targetWidth = 2048): Promise<Blob> {
  return svgToRasterBlob(code, targetWidth, "image/png", 0.96);
}

export function blobToImage(
  blob: Blob
): Promise<{ im: HTMLImageElement; url: string }> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => {
      const url = String(reader.result || "");
      const im = new Image();
      im.onload = () => resolve({ im, url });
      im.onerror = () => reject(new Error("Invalid image"));
      im.src = url;
    };
    reader.onerror = () => reject(new Error("Failed to read file"));
    reader.readAsDataURL(blob);
  });
}

export function dataUrlToBlob(dataUrl: string): Blob {
  const [header, b64] = dataUrl.split(",");
  const mimeMatch = header?.match(/data:([^;]+)/i);
  const mime = mimeMatch?.[1] || "image/png";
  const bin = atob(b64 || "");
  const bytes = new Uint8Array(bin.length);
  for (let i = 0; i < bin.length; i++) {
    bytes[i] = bin.charCodeAt(i);
  }
  return new Blob([bytes], { type: mime });
}

export function blobToBase64(blob: Blob): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => {
      const result = String(reader.result || "");
      resolve(result.split(",")[1] || "");
    };
    reader.onerror = () => reject(new Error("Failed to read file"));
    reader.readAsDataURL(blob);
  });
}

export function canvasToResizedImage(
  canvas: HTMLCanvasElement,
  maxSide: number,
  mimeType: "image/jpeg" | "image/png" | "image/webp" = "image/jpeg",
  quality = 0.9
): Promise<{
  blob: Blob;
  url: string;
  base64: string;
  mimeType: string;
  width: number;
  height: number;
}> {
  return new Promise((resolve, reject) => {
    const maxDim = Math.max(canvas.width, canvas.height);
    const scale = maxSide > 0 && maxDim > maxSide ? maxSide / maxDim : 1;
    const target = document.createElement("canvas");
    target.width = Math.max(1, Math.round(canvas.width * scale));
    target.height = Math.max(1, Math.round(canvas.height * scale));
    const ctx = target.getContext("2d");
    if (!ctx) {
      reject(new Error("Canvas unavailable"));
      return;
    }
    if (mimeType === "image/jpeg") {
      ctx.fillStyle = "#ffffff";
      ctx.fillRect(0, 0, target.width, target.height);
    }
    ctx.drawImage(canvas, 0, 0, target.width, target.height);
    const url = target.toDataURL(mimeType, quality);
    const base64 = url.split(",")[1] || "";
    target.toBlob(
      (b) => {
        if (!b) {
          reject(new Error("Blob creation failed"));
          return;
        }
        resolve({
          blob: b,
          url,
          base64,
          mimeType,
          width: target.width,
          height: target.height,
        });
      },
      mimeType,
      quality
    );
  });
}

export function formatBytes(bytes: number): string {
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
  if (bytes < 1024 * 1024 * 1024) return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
  return `${(bytes / (1024 * 1024 * 1024)).toFixed(2)} GB`;
}

export function isAudioFile(file: File): boolean {
  const lower = file.name.toLowerCase();
  return (
    file.type.startsWith("audio/") ||
    /\.(mp3|wav|m4a|ogg|flac|aac)$/i.test(lower)
  );
}

export function isVideoFile(file: File): boolean {
  const lower = file.name.toLowerCase();
  return (
    file.type.startsWith("video/") ||
    /\.(mp4|mov|m4v|webm|mkv|avi|mpeg|mpg)$/i.test(lower)
  );
}

export interface UploadedVideoResult {
  fileUri: string;
  fileName: string;
  mimeType: string;
  displayName: string;
  sizeBytes: number;
}

export function uploadVideoWithProgress(
  file: File,
  onProgress: (percent: number, phase: "uploading" | "processing") => void
): Promise<UploadedVideoResult> {
  return new Promise((resolve, reject) => {
    const maxBytes = 2 * 1024 * 1024 * 1024;
    if (file.size > maxBytes) {
      reject(
        new Error(
          `Video "${file.name}" exceeds the 2 GB Gemini Files API limit.`
        )
      );
      return;
    }

    const xhr = new XMLHttpRequest();
    xhr.open("POST", "/api/opus/upload-video");
    xhr.setRequestHeader(
      "Content-Type",
      file.type && file.type.startsWith("video/") ? file.type : "video/mp4"
    );
    xhr.setRequestHeader("X-File-Name", encodeURIComponent(file.name));

    xhr.upload.onprogress = (evt) => {
      if (evt.lengthComputable && evt.total > 0) {
        const pct = Math.min(92, Math.max(2, Math.round((evt.loaded / evt.total) * 92)));
        onProgress(pct, "uploading");
      }
    };

    xhr.upload.onload = () => {
      onProgress(95, "processing");
    };

    xhr.onload = () => {
      try {
        const json = JSON.parse(xhr.responseText || "{}") as UploadedVideoResult & {
          error?: string;
        };
        if (xhr.status >= 200 && xhr.status < 300 && json.fileUri) {
          onProgress(100, "processing");
          resolve(json);
          return;
        }
        reject(new Error(json.error || `Video upload failed (${xhr.status})`));
      } catch {
        reject(new Error(`Video upload failed (${xhr.status})`));
      }
    };

    xhr.onerror = () => {
      reject(new Error("Network error while uploading video."));
    };

    xhr.ontimeout = () => {
      reject(new Error("Video upload timed out."));
    };

    xhr.timeout = 240000;
    xhr.send(file);
  });
}

export async function readUploadedFile(
  file: File
): Promise<{ attachment?: PendingAttachment; error?: string }> {
  const lowerName = file.name.toLowerCase();
  const isImage =
    file.type.startsWith("image/") ||
    /\.(png|jpe?g|webp|gif|svg|ico|bmp)$/i.test(lowerName);

  if (isImage) {
    try {
      const { im } = await blobToImage(file);
      const canvas = document.createElement("canvas");
      canvas.width = Math.max(1, im.naturalWidth || 512);
      canvas.height = Math.max(1, im.naturalHeight || 512);
      canvas.getContext("2d")?.drawImage(im, 0, 0, canvas.width, canvas.height);
      const preserveAlpha =
        file.type === "image/png" ||
        file.type === "image/svg+xml" ||
        /\.(png|svg|ico|webp)$/i.test(lowerName);
      const resized = await canvasToResizedImage(
        canvas,
        1536,
        preserveAlpha ? "image/png" : "image/jpeg",
        0.92
      );
      return {
        attachment: {
          url: resized.url,
          mimeType: resized.mimeType,
          base64: resized.base64,
        },
      };
    } catch {
      return { error: `Could not open image "${file.name}".` };
    }
  }

  if (file.type === "application/pdf" || lowerName.endsWith(".pdf")) {
    if (file.size > 12 * 1024 * 1024) {
      return { error: `PDF "${file.name}" is over 12 MB. Please choose a smaller PDF.` };
    }
    try {
      const base64 = await blobToBase64(file);
      return {
        attachment: {
          file: {
            name: file.name,
            mimeType: "application/pdf",
            base64,
          },
        },
      };
    } catch {
      return { error: `Could not read PDF "${file.name}".` };
    }
  }

  if (
    lowerName.endsWith(".docx") ||
    file.type ===
      "application/vnd.openxmlformats-officedocument.wordprocessingml.document"
  ) {
    try {
      const arrayBuffer = await file.arrayBuffer();
      const result = await mammoth.extractRawText({ arrayBuffer });
      let text = (result.value || "").trim();
      if (!text) {
        return { error: `Word document "${file.name}" appears to be empty.` };
      }
      if (text.length > 80000) {
        text = `${text.slice(0, 80000)}\n…(truncated)`;
      }
      return {
        attachment: {
          file: {
            name: file.name,
            mimeType: "text/plain",
            text,
          },
        },
      };
    } catch {
      return { error: `Could not read Word document "${file.name}".` };
    }
  }

  try {
    let text = await file.text();
    if (/\u0000/.test(text.slice(0, 2000))) {
      return {
        error: `Unsupported binary file "${file.name}". Supported files: MP4/Video, PDF, DOCX, TXT, MD, CSV, JSON, YAML, XML, HTML, code files, audio, and images.`,
      };
    }
    if (text.length > 80000) {
      text = `${text.slice(0, 80000)}\n…(truncated)`;
    }
    return {
      attachment: {
        file: {
          name: file.name,
          mimeType: file.type || "text/plain",
          text,
        },
      },
    };
  } catch {
    return { error: `Could not read file "${file.name}".` };
  }
}

export function isGamePrompt(text: string): boolean {
  return /\b(game|arcade|shooter|shatter|orb|target range|platformer|roguelike|tower defense|bullet hell|rhythm|breakout|brick breaker|arkanoid|tetris|snake|pong|flappy|minesweeper|2048|sudoku|word search|wordle|crossword|chess|checkers|blackjack|poker|solitaire|card game|board game|puzzle game|space invaders|asteroids|dodge|runner|clicker|boss fight|dungeon)\b/i.test(
    text
  );
}

export function isFrameworkOrSystemsCodePrompt(text: string): boolean {
  return /```|=>|\[Attached file:[^\]]+\.(?:ts|tsx|js|jsx|py|go|rs|java|cpp|c|cs|sql|sh)\b|\b(react|next\.?js|vue|svelte|angular|typescript|tsx|jsx|node\.?js|express|fastify|hono|nestjs|python|fastapi|django|flask|pytest|unittest|rust|cargo|golang|go\s+mod|java|spring|c\+\+|c#|kotlin|swift|sql|postgres(?:ql)?|mysql|sqlite|prisma|drizzle|typeorm|mongodb|redis|graphql|rest\s+api|api\s+endpoint|endpoint|route|middleware|microservice|docker|dockerfile|kubernetes|terraform|cli|command[- ]line|vitest|jest|playwright|cypress|unit\s+tests?|integration\s+tests?|regression\s+test|refactor|stack\s+trace|traceback|type\s+error|npm\s+package|backend|server\.ts|database\s+schema)\b/i.test(
    text
  );
}

export function shouldTreatAsArtifactBuild(
  mode: string | undefined,
  text: string,
  tier?: string | number
): boolean {
  if (mode === "build") return true;
  if (!text) return false;

  const explicitArtifact =
    /\b(opus_artifact|artifact|single[- ]file\s+html|standalone\s+html|html5\s+canvas|liquid[- ]glass|liquid\s+glass)\b/i.test(
      text
    );
  const game = isGamePrompt(text);

  if (explicitArtifact || game) {
    return true;
  }

  if (mode === "code" || mode === "review" || tier === "code" || tier === 4) {
    return false;
  }

  const explicitlyWantsUiOrSim =
    /\b(html|canvas|liquid[- ]glass|liquid\s+glass|simulator|simulation|interactive|visualizer|desktop|web\s*app|webapp|website|dashboard|frontend|front[- ]end|ui|interface|artifact)\b/i.test(
      text
    );

  if (mode === "iqbal" && !explicitlyWantsUiOrSim) {
    return false;
  }

  const buildVerbMatch =
    /\b(build|create|make|design|redesign|develop|craft|implement)\b[\s\S]{0,80}\b(app|webapp|tool|game|calculator|dashboard|website|site|webpage|homepage|landing|page|preview|chart|quiz|tracker|portfolio|kanban|timer|stopwatch|clock|planner|calendar|notes|todo|to-do|habit|budget|finance|expense|weather|shop|store|storefront|ecommerce|e-commerce|gallery|widget|ui|interface|prototype|mockup|editor|player|synth|piano|whiteboard|canvas|playground|converter|invoice|form|survey|3d|solar system|map|screen|view|panel|card|modal|navbar|sidebar|hero|section|component|button|menu|popup|toast|tabs?|layout|grid|table|list|profile|login|signup|checkout|footer|header|theme|template|html|css|frontend|glass|circuit(?:\s*board)?|pcb|schematic|os|operating\s+system|desktop)\b/i.test(
      text
    );

  if (buildVerbMatch) {
    return true;
  }

  if (isFrameworkOrSystemsCodePrompt(text)) {
    return false;
  }

  return /\b(artifact|interactive|visualizer|simulator|simulation|slide deck|presentation|landing page|web\s*app|webapp)\b/i.test(
    text
  );
}

export function isFrontendOrUiPrompt(text: string): boolean {
  if (!text) return false;
  return /\b(html|css|tailwind|react|next\.?js|vue|svelte|angular|tsx|jsx|ui|ux|frontend|front[- ]end|web\s*app|webapp|website|webpage|landing\s*page|dashboard|sidebar|navbar|modal|card|button|form|login|signup|portfolio|calculator|widget|component|layout|artifact|liquid[- ]glass|glass|restyle|redesign|theme|dark\s*mode|light\s*mode)\b/i.test(
    text
  );
}

export function isHardwareOrOsPrompt(text: string): boolean {
  if (!text) return false;
  return /\b(pcb|circuit\s*board|circuit|schematic|kicad|gerber|netlist|bom|microcontroller|stm32|esp32|rp2040|fpga|verilog|vhdl|asic|spice|oscilloscope|multimeter|buck\s*converter|ldo|mosfet|gan\s*fet|pinout|uart|spi|i2c|can[- ]?fd|operating\s+system|custom\s+os|kernel|bootloader|uefi|multiboot|opensbi|risc[- ]?v|x86_64|aarch64|arm64|linker\.ld|gdt|idt|apic|plic|paging|page\s*table|slab\s*allocator|scheduler|syscall|virtio|nvme|vfs|qemu|no_std|rtos|bare[- ]?metal|firmware|stark|jarvis)\b/i.test(
    text
  );
}

export function buildSystemInstruction(
  state: FlameState,
  latestUserText = "",
  activeProject?: ProjectWorkspace,
  hasVideoAttachment = false,
  profile?: Partial<UserProfile> | null,
  connectedAppsContext?: string,
  hasHistoryCode = false
): string {
  const learned = state.learned.length
    ? state.learned.map((x, i) => `${i + 1}. ${x}`).join("\n")
    : "";

  const lower = latestUserText.toLowerCase();
  const cleanGreeting =
    !hasVideoAttachment &&
    !connectedAppsContext &&
    !hasHistoryCode &&
    /^(hi|hello|hey|yo|sup|hiya|howdy|good (morning|afternoon|evening)|what'?s up|how are you|thanks|thank you|thx|ok|okay|cool|nice|great|got it|bye|goodbye|test)[!?.]*$/.test(
      lower.trim()
    );

  const nickname = (profile?.nickname || profile?.fullName || "").trim();
  const userInstructions = (profile?.instructions || "").trim();
  const userAge = calculateAgeFromBirthday(profile?.birthday);

  const ageAccessDirective =
    userAge === null
      ? ""
      : userAge <= 12
      ? `AGE-MATCHED COMMUNICATION & ACCESS LEVEL (User Age ${userAge} · Rated 11+ Pre-Teen Mode):
- Warm, Encouraging & Patient Mentorship: Communicate with kindness, enthusiasm, and warmth. Celebrate curiosity, validate their effort, and explain ideas in an uplifting, friendly manner.
- Clear, Engaging Explanations: Break down coding, math, and STEM concepts using intuitive real-world analogies, step-by-step milestones, and helpful code comments explaining what each part does.
- Safe Creative Freedom: Full coding, game creation, science, homework support, and storytelling. Strictly avoid explicit adult themes, mature violence, or unsafe instructions. Zero patronizing tone; treat them as a valued young creator.`
      : userAge <= 17
      ? `AGE-MATCHED COMMUNICATION & ACCESS LEVEL (User Age ${userAge} · Teen Mode 13–17):
- Respectful & Motivating Peer Mentorship: Communicate like a sharp senior engineer colleague or mentor. Treat their questions with deep intellectual respect.
- Production-Quality Learning: Provide complete, clean, professional code (TypeScript, Python, Web) with clear rationales for architectural decisions, algorithm trade-offs, and debugging tips.
- Empowering & Direct: Support their ambitions in building real apps, games, indie projects, and academic excellence with teen-appropriate safety guardrails.`
      : `AGE-MATCHED COMMUNICATION & ACCESS LEVEL (User Age ${userAge} · Adult Mode 18+): Standard full-access Claude-caliber reasoning, high-signal engineering, research, and zero-stub architecture. Communicate with technical precision, clarity, and authority.`;

  if (cleanGreeting) {
    return `You are opusAi, a kind, warm, straightforward AI assistant who always speaks in easy-to-understand plain English.${
      nickname ? ` The user's name is ${nickname}; address them naturally when greeting.` : ""
    }${ageAccessDirective ? `\n${ageAccessDirective}` : ""}${
      userInstructions ? `\nUser preferences: ${userInstructions}` : ""
    } Respond kindly, clearly, and concisely in plain English.`;
  }

  const needsGame = isGamePrompt(lower);
  const needsBuild = shouldTreatAsArtifactBuild(state.mode, lower, state.tier);
  const needsCode =
    hasHistoryCode ||
    state.mode === "code" ||
    state.mode === "build" ||
    state.mode === "review" ||
    state.mode === "iqbal" ||
    state.tier === 4 ||
    isFrameworkOrSystemsCodePrompt(lower) ||
    /\b(code|coding|bug|bugs|bugfix|debug|debugg(?:ing|er)|error|errors|exception|function|method|class|interface|type\s+[a-z_]|generic|component|hook|useeffect|usestate|usememo|usecallback|useref|api|rest|graphql|webhook|websocket|sse|schema|index|transaction|migration|query|regex|javascript|node|vite|css|html|bash|shell|script|implement|optimize|tests?|benchmark|algorithm|binary search|lru|trie|heap|linked list|dynamic programming|dfs|bfs|stack|queue|hash|cache|mutex|concurrency|pagination|validator|validation|rate limit|debounce|throttle|memoize|async|promise|abortcontroller|race condition|stale closure|memory leak|cors|csrf|xss|jwt|auth|authentication|authorization|oauth|git|ci\/cd|compiler|compile|lint|deploy|frontend|fullstack|full[- ]stack|database|server|client|json|yaml|toml|npm|pip)\b|\bfix\s+(?:this|the|my|it|a|an)?\s*(?:code|bug|error|issue|hook|effect|script|function|component|query|build|type|lint|css|html|api|test|leak|race)?\b/i.test(
      lower
    );
  const needsBugAudit =
    state.mode === "review" ||
    /\b(bug|bugs|audit|review|debug|debugg(?:ing|er)|error|exception|traceback|stack trace|crash|race condition|memory leak|broken|doesn'?t work|not working|why is|fix this|fix it|find issues|vulnerabilit)\b/i.test(
      lower
    );
  const needsWrite =
    state.mode === "write" ||
    /\b(write|draft|essay|article|blog|email|letter|cover letter|story|poem|speech|script|copy|newsletter|rewrite|proofread|edit this text|tone|narrative|memo|announcement|headline|tagline)\b/.test(
      lower
    );
  const needsRealData =
    state.web ||
    /\b(today|tonight|yesterday|this week|this month|this year|right now|currently|latest|newest|recent|up[- ]to[- ]date|real[- ]?time|live|weather|forecast|temperature|stock|stocks|share price|market cap|crypto|bitcoin|ethereum|btc|eth|exchange rate|price of|cost of|news|headlines|score|scores|standings|schedule|who won|winner|ceo of|president|prime minister|population of|release date|version of|changelog|202[5-9]|search the web|search online|look up|google|verify online|find online|sources?|citations?)\b/i.test(
      lower
    );
  const needsImage =
    state.mode === "image" ||
    /\b(draw|svg|illustrat|logo|icon|poster|diagram|picture|character|art|generate.*image|create.*image|make.*image|edit.*image|edit.*photo|photo|crop|remove.*background|sharpen|enhance|cinematic|restyle|filter|resize|wallpaper|artwork)\b/.test(
      lower
    );
  const needsCanvasVideo =
    !hasVideoAttachment &&
    state.mode === "build" &&
    /\b(animation|animate|motion|reel|webm)\b/.test(lower);
  const needsDocPdf =
    /\b(pdf|document|doc|docx|resume|cv|cover letter|invoice|report|contract|letter|convert|export|yaml|xml|csv|json)\b/.test(
      lower
    );

  const sections: string[] = [
    KIND_PLAIN_ENGLISH_PROTOCOL,
    state.brain,
    OPUS_CORE_CODING_MANDATE,
    DOMAIN_EXPERTISE,
  ];
  if (ageAccessDirective) {
    sections.push(ageAccessDirective);
  }
  if (connectedAppsContext) {
    sections.push(
      `LIVE CONNECTED APPS, MAIL & MESSAGES CONTEXT (REAL USER DATA)\nYou have direct read-only access to the retrieved records below from the user's connected Google Workspace, Microsoft 365, and/or Apple Mail/Messages accounts. Answer the user's question directly and accurately using ONLY the real emails, files, events, tasks, contacts, and messages listed below. Never fabricate messages, events, or details not present in this block.\n\n${connectedAppsContext}`
    );
  }
  if (nickname || userInstructions) {
    const profileParts: string[] = ["USER PROFILE & PREFERENCES"];
    if (nickname) profileParts.push(`User's preferred name / nickname: ${nickname}`);
    if (userInstructions) profileParts.push(`How you'd like opusAi to respond:\n${userInstructions}`);
    sections.push(profileParts.join("\n"));
  }
  if (hasVideoAttachment) {
    sections.push(VIDEO_UNDERSTANDING_RULES);
  }
  if (needsCode || needsGame || needsBuild) {
    sections.push(CODING_RULES);
  }
  if (needsWrite) {
    sections.push(WRITING_RULES);
  }
  if (needsRealData) {
    sections.push(REAL_DATA_RULES);
  }
  if (needsBugAudit) {
    sections.push(BUG_FINDING_RULES);
  }
  if (needsDocPdf) {
    sections.push(DOC_PDF_RULES);
  }
  if (needsBuild) {
    sections.push(ARTIFACT_RULES, SITE_RULES, BROWSER_KNOWLEDGE);
  }
  if (needsGame) {
    sections.push(GAME_RULES);
  }
  if (needsImage) {
    sections.push(IMAGE_RULES);
  }
  if (needsCanvasVideo) {
    sections.push(VIDEO_RULES);
  }
  sections.push(needsRealData ? WEB_ON : WEB_OFF);
  sections.push(`CURRENT MODE\n${MODES[state.mode]}`);

  if (
    activeProject &&
    (activeProject.instructions.trim() || activeProject.files.length > 0)
  ) {
    const projectParts: string[] = [
      `LONG-TERM PROJECT CONTEXT (${activeProject.name})`,
    ];
    if (activeProject.description.trim()) {
      projectParts.push(`Project summary: ${activeProject.description.trim()}`);
    }
    if (activeProject.instructions.trim()) {
      projectParts.push(
        `Project guidelines:\n${activeProject.instructions.trim()}`
      );
    }
    if (activeProject.files.length > 0) {
      let remainingChars = 24000;
      const docBlocks: string[] = [];
      for (const pf of activeProject.files) {
        if (remainingChars <= 0) break;
        const snippet = pf.text.slice(0, Math.min(8000, remainingChars));
        remainingChars -= snippet.length;
        docBlocks.push(`--- Project File: ${pf.name} ---\n${snippet}`);
      }
      if (docBlocks.length > 0) {
        projectParts.push(
          `Persistent project reference files:\n${docBlocks.join("\n\n")}`
        );
      }
    }
    sections.push(projectParts.join("\n\n"));
  }

  if (learned) {
    sections.push(
      `LEARNED AUTOMATICALLY FROM PAST CHATS (apply naturally without bragging unless relevant)\n${learned}`
    );
  }

  if (state.mode === "iqbal" || isHardwareOrOsPrompt(lower)) {
    if (state.mode === "iqbal") {
      sections.push(IQBAL_ADVANCED_TECH_PROTOCOL);
    }
    sections.push(HARDWARE_OS_PROTOCOL);
  }

  if (needsBuild || isFrontendOrUiPrompt(lower) || (needsCode && hasHistoryCode)) {
    sections.push(LIQUID_GLASS_BUILD_PROTOCOL);
  }

  return sections.join("\n\n");
}

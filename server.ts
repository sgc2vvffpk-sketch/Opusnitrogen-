import "dotenv/config";
process.env.DISABLE_HMR = "true";
import express from "express";
import fs from "fs";
import os from "os";
import path from "path";
import { fileURLToPath } from "url";
import { GoogleGenAI, ThinkingLevel } from "@google/genai";
import type { Content, GenerateContentResponse, Part } from "@google/genai";
import { registerExternalAppRoutes } from "./server/connectors.ts";
import {
  calculateAgeFromBirthday,
} from "./src/flame/ageGuard.ts";
import { CLAUDE_CODE_FULL_PROTOCOL } from "./src/flame/claudeCodeMaterial.ts";
import { ARTIFACT_RULES, HARDWARE_OS_PROTOCOL, IQBAL_ADVANCED_TECH_PROTOCOL, KIND_PLAIN_ENGLISH_PROTOCOL, LIQUID_GLASS_BUILD_PROTOCOL } from "./src/flame/constants.ts";
import { containsInappropriateLanguage, ENDED_CHAT_KIND_NOTICE } from "./src/flame/moderation.ts";

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const PORT = Number(process.env.PORT) || 3000;
const FAST_MODEL = "gemini-3.5-flash-lite";
const THINK_MODEL = "gemini-4-hydrogen";
const TTS_MODEL = "gemini-3.8-flash-lite-tts";
const TRANSCRIBE_MODEL = "gemini-3.5-transcribe";

let hydrogenCooldownUntil = 0;

const MODEL_LABELS: Record<string, string> = {
  [FAST_MODEL]: "opusAi Fast · Gemini 3.5 Flash Lite (Free)",
  [THINK_MODEL]: "opusAi Balanced · Gemini 4 Flash (Free)",
};

interface ModelSelection {
  model: string;
  modelLabel: string;
  thinkingLevel: ThinkingLevel;
  taskType: string;
  reason: string;
}

function getAiClient(): GoogleGenAI {
  const apiKey = process.env.GEMINI_API_KEY?.trim();
  if (!apiKey) {
    const err = new Error(
      "Gemini API key is not configured. Open Settings > Secrets in AI Studio and add your GEMINI_API_KEY."
    ) as Error & { status?: number };
    err.status = 400;
    throw err;
  }
  return new GoogleGenAI({
    apiKey,
    httpOptions: {
      headers: {
        "User-Agent": "aistudio-build",
      },
    },
  });
}

function getLastMessageSignals(contents?: IncomingMessage[]) {
  const lastMsg = contents?.[contents.length - 1];
  const parts = lastMsg?.parts || [];
  const lastText = parts.map((p) => p.text || "").join(" ").trim();
  const hasImage = parts.some((p) =>
    Boolean(p.inlineData?.mimeType?.startsWith("image/"))
  );
  const hasPdf = parts.some(
    (p) => p.inlineData?.mimeType === "application/pdf"
  );
  const hasVideo = parts.some((p) =>
    Boolean(
      p.fileData?.mimeType?.startsWith("video/") ||
        p.inlineData?.mimeType?.startsWith("video/")
    )
  );
  const hasMedia = hasImage || hasPdf || hasVideo;
  const hasAttachedFile = lastText.includes("[Attached file:");
  const urls = Array.from(
    new Set(lastText.match(/https?:\/\/[^\s<>"'`)\]]+/gi) || [])
  ).slice(0, 8);
  return { lastText, hasImage, hasPdf, hasVideo, hasMedia, hasAttachedFile, urls };
}

function hasConversationCodingContext(contents?: IncomingMessage[]): boolean {
  if (!Array.isArray(contents) || contents.length === 0) return false;
  const recent = contents.slice(-8);
  return recent.some((msg) => {
    const text = (msg.parts || []).map((p) => p.text || "").join(" ");
    if (!text) return false;
    return /```|=>|<(?:(?:opus|flame)_)?artifact|<\/?(?:script|style|div|button|canvas)|\[Attached file:.*\.(?:ts|tsx|js|jsx|py|html|css|sql|json|go|rs|java|cpp|c|sh)/i.test(
      text
    );
  });
}

function isGameTask(text = ""): boolean {
  return /\b(game|arcade|shooter|shatter|orb|target range|platformer|roguelike|tower defense|bullet hell|rhythm|breakout|brick breaker|arkanoid|tetris|snake|pong|flappy|minesweeper|2048|sudoku|word search|wordle|crossword|chess|checkers|blackjack|poker|solitaire|card game|board game|puzzle game|space invaders|asteroids|dodge|runner|clicker|boss fight|dungeon)\b/i.test(
    text
  );
}

function isFrameworkOrSystemsCodeTask(text = ""): boolean {
  return /```|=>|\[Attached file:[^\]]+\.(?:ts|tsx|js|jsx|py|go|rs|java|cpp|c|cs|sql|sh)\b|\b(react|next\.?js|vue|svelte|angular|typescript|tsx|jsx|node\.?js|express|fastify|hono|nestjs|python|fastapi|django|flask|pytest|unittest|rust|cargo|golang|go\s+mod|java|spring|c\+\+|c#|kotlin|swift|sql|postgres(?:ql)?|mysql|sqlite|prisma|drizzle|typeorm|mongodb|redis|graphql|rest\s+api|api\s+endpoint|endpoint|route|middleware|microservice|docker|dockerfile|kubernetes|terraform|cli|command[- ]line|vitest|jest|playwright|cypress|unit\s+tests?|integration\s+tests?|regression\s+test|refactor|stack\s+trace|traceback|type\s+error|npm\s+package|backend|server\.ts|database\s+schema)\b/i.test(
    text
  );
}

function isCodingTask(
  mode?: string,
  lastText = "",
  tier?: string,
  contents?: IncomingMessage[]
): boolean {
  if (tier === "code" || mode === "code" || mode === "build" || mode === "review" || mode === "iqbal") {
    return true;
  }
  if (!lastText) return false;
  if (
    isFrameworkOrSystemsCodeTask(lastText) ||
    /\[Attached file:|=>|\b(claude|claude\s*code|claude\.md|train\s*opus|invariants?|scope\s*topology|code|coding|bug|bugs|bugfix|debug|debugg(?:ing|er)|error|errors|exception|function|method|class|interface|type\s+[a-z_]|generic|component|hook|useeffect|usestate|usememo|usecallback|useref|api|rest|graphql|webhook|websocket|sse|schema|index|transaction|migration|query|regex|javascript|node|vite|css|html|bash|shell|script|implement|optimize|tests?|benchmark|algorithm|binary search|lru|trie|heap|linked list|dynamic programming|dfs|bfs|stack|queue|hash|cache|mutex|concurrency|pagination|middleware|validator|validation|rate limit|debounce|throttle|memoize|async|promise|abortcontroller|race condition|stale closure|memory leak|edge case|cors|csrf|xss|jwt|auth|authentication|authorization|oauth|git|ci\/cd|compiler|compile|typecheck|tsc|lint|deploy|frontend|fullstack|full[- ]stack|database|server|client|json|yaml|toml|npm|pip|architect)\b|\bfix\s+(?:this|the|my|it|a|an)?\s*(?:code|bug|error|issue|hook|effect|script|function|component|query|build|type|lint|css|html|api|test|leak|race)?\b/i.test(
      lastText
    )
  ) {
    return true;
  }
  const explicitNonCodingSwitch =
    isCasualGreeting(lastText) ||
    /\b(generate\s+(?:an?\s+)?(?:video|image|photo|song|poem|essay)|weather\s+today|latest\s+news)\b/i.test(
      lastText
    );
  if (!explicitNonCodingSwitch && hasConversationCodingContext(contents)) {
    return true;
  }
  return false;
}

function isBuildTask(mode?: string, lastText = "", tier?: string): boolean {
  if (mode === "build") {
    return true;
  }
  if (!lastText) return false;
  const hasHtmlRef =
    /\[Attached file:\s*[^\]]+\.html?\]/i.test(lastText) &&
    /\b(comparable|similar|like\s+this|make|build|create|recreate|upgrade|remake|game|app)\b/i.test(
      lastText
    );
  if (hasHtmlRef) return true;

  const explicitArtifact =
    /\b(opus_artifact|artifact|single[- ]file\s+html|standalone\s+html|html5\s+canvas|liquid[- ]glass|liquid\s+glass)\b/i.test(
      lastText
    );
  const game = isGameTask(lastText);

  if (explicitArtifact || game) {
    return true;
  }

  const buildVerbMatch =
    /\b(build|create|design|make|redesign|develop|craft|implement)\b[\s\S]{0,80}\b(app|webapp|website|site|webpage|homepage|landing|page|dashboard|game|tool|calculator|tracker|portfolio|kanban|timer|stopwatch|clock|planner|calendar|notes|todo|to-do|habit|budget|finance|expense|weather|shop|store|storefront|ecommerce|e-commerce|gallery|chart|quiz|widget|ui|interface|prototype|mockup|editor|player|synth|piano|whiteboard|canvas|playground|converter|invoice|form|survey|3d|solar system|map|html|comparable|screen|view|panel|card|modal|navbar|sidebar|hero|section|component|button|menu|popup|toast|tabs?|layout|grid|table|list|profile|login|signup|checkout|footer|header|theme|template|css|frontend|glass|circuit(?:\s*board)?|pcb|schematic|os|operating\s+system|desktop)\b/i.test(
      lastText
    );

  if (buildVerbMatch) {
    return true;
  }

  if (mode === "code" || mode === "review" || tier === "code") {
    return false;
  }

  if (isFrameworkOrSystemsCodeTask(lastText)) {
    return false;
  }

  return /\b(artifact|interactive|visualizer|simulator|simulation|slide deck|landing page|web\s*app|webapp)\b/i.test(
    lastText
  );
}

function isFrontendOrUiTask(lastText = "", contents?: IncomingMessage[]): boolean {
  const uiRe =
    /\b(html|css|tailwind|react|next\.?js|vue|svelte|angular|tsx|jsx|ui|ux|frontend|front[- ]end|web\s*app|webapp|website|webpage|landing\s*page|dashboard|sidebar|navbar|modal|card|button|form|login|signup|portfolio|calculator|widget|component|layout|artifact|liquid[- ]glass|glass|restyle|redesign|theme|dark\s*mode|light\s*mode)\b/i;
  if (lastText && uiRe.test(lastText)) return true;
  if (Array.isArray(contents) && contents.length > 0) {
    return contents.slice(-6).some((msg) => {
      const t = (msg.parts || []).map((p) => p.text || "").join(" ");
      return /<(?:(?:opus|flame)_)?artifact|<html|backdrop-filter|tailwind/i.test(t);
    });
  }
  return false;
}

function isHardwareOrOsTask(lastText = "", contents?: IncomingMessage[]): boolean {
  const hwOsRe =
    /\b(pcb|circuit\s*board|circuit|schematic|kicad|gerber|netlist|bom|microcontroller|stm32|esp32|rp2040|fpga|verilog|vhdl|asic|spice|oscilloscope|multimeter|buck\s*converter|ldo|mosfet|gan\s*fet|pinout|uart|spi|i2c|can[- ]?fd|operating\s+system|custom\s+os|kernel|bootloader|uefi|multiboot|opensbi|risc[- ]?v|x86_64|aarch64|arm64|linker\.ld|gdt|idt|apic|plic|paging|page\s*table|slab\s*allocator|scheduler|syscall|virtio|nvme|vfs|qemu|no_std|rtos|bare[- ]?metal|firmware|stark|jarvis)\b/i;
  if (lastText && hwOsRe.test(lastText)) return true;
  if (Array.isArray(contents) && contents.length > 0) {
    return contents.slice(-6).some((msg) => {
      const t = (msg.parts || []).map((p) => p.text || "").join(" ");
      return hwOsRe.test(t);
    });
  }
  return false;
}

function isDeepReasoningTask(mode?: string, lastText = ""): boolean {
  if (mode === "review" || mode === "iqbal") return true;
  if (!lastText) return false;
  const deepKeywords =
    /\b(architect(?:ure)?|system design|security audit|vulnerabilit(?:y|ies)|root cause|race condition|deadlock|memory leak|find bugs|bug audit|proof|theorem|calculus|differential equation|linear algebra|quantum|optimization|time complexity|big[- ]o|distributed|consensus|schema design|migration plan|trade[- ]?offs?|in depth|comprehensive|step[- ]by[- ]step|compare|comparison|pros and cons|evaluate|evaluation|deep dive|first principles|why does|how does.*work|benchmark|internals|mechanism)\b/i.test(
      lastText
    );
  if (deepKeywords) return true;
  const multiConstraint =
    lastText.length > 380 &&
    (/\b(and|also|ensure|must|requirements|constraints)\b/i.test(lastText) ||
      (lastText.match(/\n/g)?.length || 0) >= 3);
  return multiConstraint;
}

function isImageDesignTask(mode?: string, lastText = ""): boolean {
  if (mode === "image") return true;
  if (!lastText) return false;
  return /\b(draw|svg|illustrat|logo|icon|poster|diagram|picture|character|artwork|wallpaper|generate.*image|create.*image|make.*image)\b/i.test(
    lastText
  );
}

function isWritingTask(mode?: string, lastText = ""): boolean {
  if (mode === "write") return true;
  if (!lastText) return false;
  return /\b(write|draft|essay|article|blog|email|letter|cover letter|story|poem|speech|script|copy|newsletter|rewrite|proofread|edit this text|memo|announcement|headline|tagline)\b/i.test(
    lastText
  );
}

function needsLiveWebData(lastText = "", webSearch?: boolean): boolean {
  if (webSearch) return true;
  if (!lastText || isCasualGreeting(lastText)) return false;
  return /\b(today|tonight|yesterday|this week|this month|this year|right now|currently|latest|newest|recent|up[- ]to[- ]date|real[- ]?time|live|weather|forecast|temperature|stock|stocks|share price|market cap|crypto|bitcoin|ethereum|btc|eth|exchange rate|price of|cost of|news|headlines|score|scores|standings|schedule|who won|winner|ceo of|president|prime minister|population of|release date|version of|changelog|202[5-9]|search the web|search online|look up|google|verify online|find online|sources?|citations?)\b/i.test(
    lastText
  );
}

function isSubstantiveTask(mode?: string, lastText = ""): boolean {
  if (mode === "write") return true;
  if (!lastText) return false;
  if (lastText.length >= 120) return true;
  return /\b(explain|compare|resume|cover letter|essay|report|pdf|docx|plan|itinerary|recipe|workout|budget|summarize|analyze|strategy|convert)\b/i.test(
    lastText
  );
}

function isCasualGreeting(text: string): boolean {
  const clean = text.trim().toLowerCase().replace(/[!?.]+$/g, "");
  if (!clean) return false;
  return /^(hi|hello|hey|yo|sup|hiya|howdy|good (morning|afternoon|evening)|what'?s up|how are you|thanks|thank you|thx|ok|okay|cool|nice|great|got it|bye|goodbye|test)$/.test(
    clean
  );
}

type EffortSetting = "low" | "medium" | "high" | "max";

function applyEffortThinking(
  baseLevel: ThinkingLevel,
  effort: EffortSetting | undefined,
  model: string,
  pureGreeting: boolean
): ThinkingLevel {
  if (pureGreeting) return ThinkingLevel.MINIMAL;
  if (effort === "low") {
    return model === THINK_MODEL ? ThinkingLevel.LOW : ThinkingLevel.MINIMAL;
  }
  if (effort === "high" || effort === "max") {
    return ThinkingLevel.HIGH;
  }
  return baseLevel;
}

function selectModelAndThinking(
  tier?: string,
  contents?: IncomingMessage[],
  mode?: string,
  webSearch?: boolean,
  effort?: EffortSetting
): ModelSelection {
  const { lastText, hasImage, hasPdf, hasVideo, hasMedia, hasAttachedFile, urls } =
    getLastMessageSignals(contents);
  const coding = isCodingTask(mode, lastText, tier, contents);
  const building = isBuildTask(mode, lastText, tier);
  const deep = isDeepReasoningTask(mode, lastText);
  const imageDesign = isImageDesignTask(mode, lastText);
  const substantive = isSubstantiveTask(mode, lastText);
  const writing = isWritingTask(mode, lastText);
  const liveWeb = needsLiveWebData(lastText, webSearch);
  const pureGreeting =
    !hasMedia &&
    !hasAttachedFile &&
    !building &&
    !coding &&
    urls.length === 0 &&
    isCasualGreeting(lastText);
  const casual =
    !hasMedia &&
    !hasAttachedFile &&
    !building &&
    !coding &&
    !liveWeb &&
    urls.length === 0 &&
    (pureGreeting || lastText.trim().length <= 15);

  const make = (
    model: string,
    thinkingLevel: ThinkingLevel,
    taskType: string,
    reason: string
  ): ModelSelection => ({
    model,
    modelLabel: MODEL_LABELS[model] || model,
    thinkingLevel: applyEffortThinking(thinkingLevel, effort, model, pureGreeting),
    taskType,
    reason,
  });

  if (mode === "iqbal") {
    return make(
      THINK_MODEL,
      ThinkingLevel.HIGH,
      "Iqbal Advanced Tech (Free Tier)",
      "Iqbal Advanced Tech Mode active at max free-tier reasoning (Gemini 4 Flash Free)"
    );
  }

  // Pure casual greetings ("hi", "hello", "thanks") always get instant sub-second replies
  if (pureGreeting) {
    return make(
      FAST_MODEL,
      ThinkingLevel.MINIMAL,
      "Quick Chat",
      "Chose opusAi Fast (Flash Lite) for instant conversational reply"
    );
  }

  if (casual && tier !== "code" && tier !== "complex") {
    return make(
      FAST_MODEL,
      ThinkingLevel.MINIMAL,
      "Quick Chat",
      "Chose opusAi Fast (Flash Lite) for instant conversational reply"
    );
  }

  if (tier === "quick") {
    return make(
      FAST_MODEL,
      casual ? ThinkingLevel.MINIMAL : coding || building || hasMedia ? ThinkingLevel.LOW : ThinkingLevel.MINIMAL,
      coding ? "Fast Code" : building ? "Fast Artifact" : hasVideo ? "Fast Video" : hasMedia ? "Fast Vision" : "Fast Reply",
      "opusAi Fast (Flash Lite) selected for minimal latency"
    );
  }

  if (hasVideo && tier !== "complex") {
    return make(
      THINK_MODEL,
      ThinkingLevel.LOW,
      "Video Analysis",
      "Gemini 2.5 Flash selected for multimodal MP4 video understanding & timestamps"
    );
  }

  if (tier === "code") {
    return make(
      THINK_MODEL,
      effort === "low" ? ThinkingLevel.MEDIUM : ThinkingLevel.HIGH,
      mode === "review" ? "Bug & Security Audit" : "Opus Code Specialist",
      "Opus Code Specialist active at full reasoning depth & Python verification"
    );
  }

  if (tier === "complex") {
    return make(
      THINK_MODEL,
      ThinkingLevel.HIGH,
      "opusAi Deep Reasoning",
      "opusAi Balanced selected at high reasoning depth"
    );
  }

  if (tier === "default") {
    if (!coding && !deep && !building && !hasMedia && !hasAttachedFile && lastText.length < 80) {
      return make(
        FAST_MODEL,
        ThinkingLevel.MINIMAL,
        "Fast Reply",
        "opusAi Fast selected for snappy default response"
      );
    }
    return make(
      THINK_MODEL,
      deep || coding
        ? ThinkingLevel.HIGH
        : building || hasMedia
        ? ThinkingLevel.MEDIUM
        : ThinkingLevel.LOW,
      mode === "review"
        ? "Bug Audit"
        : building
        ? "App & UI Build"
        : coding
        ? "Opus Code Specialist"
        : "Balanced",
      "opusAi Balanced selected"
    );
  }

  // Auto router
  if (casual) {
    return make(
      FAST_MODEL,
      ThinkingLevel.MINIMAL,
      "Quick Chat",
      "Chose opusAi Fast for instant conversational reply"
    );
  }
  if (mode === "review" || deep) {
    return make(
      THINK_MODEL,
      ThinkingLevel.HIGH,
      mode === "review" ? "Bug Audit" : "Deep Reasoning",
      "Chose opusAi Balanced for root-cause bug auditing & deep analysis"
    );
  }
  if (building) {
    return make(
      THINK_MODEL,
      effort === "low" ? ThinkingLevel.LOW : ThinkingLevel.HIGH,
      "Interactive Artifact",
      "Chose opusAi Balanced to architect a polished interactive Artifact"
    );
  }
  if (coding) {
    return make(
      THINK_MODEL,
      effort === "low" ? ThinkingLevel.MEDIUM : ThinkingLevel.HIGH,
      "Opus Code Specialist",
      "Chose Opus Code Specialist at high reasoning depth & verification"
    );
  }
  if (hasImage) {
    return make(
      THINK_MODEL,
      ThinkingLevel.MEDIUM,
      "Vision & Photo",
      "Chose opusAi Balanced for accurate visual inspection and editing"
    );
  }
  if (hasPdf || (hasAttachedFile && lastText.length > 3000) || urls.length > 0) {
    return make(
      THINK_MODEL,
      ThinkingLevel.MEDIUM,
      urls.length > 0 ? "Web Page & Context" : "Document Analysis",
      "Chose opusAi Balanced to synthesize linked pages or documents"
    );
  }
  if (imageDesign) {
    return make(
      THINK_MODEL,
      ThinkingLevel.MEDIUM,
      "Artwork & Visuals",
      "Chose opusAi Balanced for studio-grade SVG & Canvas artwork"
    );
  }
  if (mode === "write" || (writing && effort !== "low" && lastText.length >= 60)) {
    return make(
      THINK_MODEL,
      effort === "max" ? ThinkingLevel.HIGH : ThinkingLevel.LOW,
      "Writing & Editorial",
      "Chose Gemini 2.5 Flash for crisp, high-craft writing"
    );
  }
  if (liveWeb) {
    if (effort === "high" || effort === "max") {
      return make(
        THINK_MODEL,
        effort === "max" ? ThinkingLevel.HIGH : ThinkingLevel.MEDIUM,
        "Live Web Research",
        "Chose Gemini 2.5 Flash with live Google Search grounding"
      );
    }
    return make(
      FAST_MODEL,
      ThinkingLevel.LOW,
      "Live Web Research",
      "Chose opusAi Fast to synthesize live Google Search results quickly"
    );
  }
  if (effort === "max" && (!tier || tier === "auto")) {
    return make(
      THINK_MODEL,
      ThinkingLevel.HIGH,
      "opusAi Max Effort",
      "Chose Gemini 2.5 Flash at Max Effort for thorough analysis"
    );
  }
  if (substantive || hasAttachedFile) {
    return make(
      FAST_MODEL,
      ThinkingLevel.LOW,
      "Everyday Expert",
      "Chose opusAi Fast for a thorough, fast answer"
    );
  }
  return make(
    FAST_MODEL,
    ThinkingLevel.MINIMAL,
    "Quick Answer",
    "Chose opusAi Fast for an instant answer"
  );
}

function unwrapErrorMessage(raw: string): string {
  let msg = raw;
  for (let i = 0; i < 3; i++) {
    try {
      const parsed = JSON.parse(msg) as {
        error?: { message?: string };
        message?: string;
      };
      if (parsed?.error?.message) {
        msg = parsed.error.message;
      } else if (parsed?.message) {
        msg = parsed.message;
      } else {
        break;
      }
    } catch {
      break;
    }
  }
  return msg;
}

function getErrorStatus(err: unknown): number {
  const e = err as { status?: number; code?: number | string };
  if (typeof e?.status === "number") return e.status;
  if (typeof e?.code === "number") return e.code;
  return 500;
}

function formatGeminiError(err: unknown): { status: number; message: string } {
  const e = err as { message?: string };
  const rawMessage = unwrapErrorMessage(
    e?.message || "Unexpected error while calling Gemini."
  );
  const status = getErrorStatus(err);

  if (
    status === 400 &&
    /API_KEY_INVALID|API key not valid/i.test(rawMessage)
  ) {
    return {
      status: 400,
      message:
        "Your Gemini API key appears invalid. Please check GEMINI_API_KEY in the Settings > Secrets panel.",
    };
  }
  if (status === 403 || /PERMISSION_DENIED/i.test(rawMessage)) {
    return {
      status: 403,
      message:
        "Permission denied by Gemini API. Please verify your GEMINI_API_KEY in the Settings > Secrets panel.",
    };
  }
  if (status === 429 || /RESOURCE_EXHAUSTED/i.test(rawMessage)) {
    return {
      status: 429,
      message:
        "Rate limit reached on Gemini API. Wait a moment and try again, or switch to opusAi Fast.",
    };
  }
  if (status === 404 || /NOT_FOUND/i.test(rawMessage)) {
    return {
      status: 404,
      message: "The selected Gemini model could not be found or is unavailable for this key.",
    };
  }
  return { status, message: rawMessage };
}

function sleep(ms: number): Promise<void> {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

function withTimeout<T>(promise: Promise<T>, ms: number, label = "Model timeout"): Promise<T> {
  return new Promise<T>((resolve, reject) => {
    const timer = setTimeout(() => {
      const err = new Error(label) as Error & { status?: number };
      err.status = 504;
      reject(err);
    }, ms);
    promise.then(
      (val) => {
        clearTimeout(timer);
        resolve(val);
      },
      (err) => {
        clearTimeout(timer);
        reject(err);
      }
    );
  });
}

interface IncomingMessage {
  role: "user" | "model";
  parts: Array<{
    text?: string;
    inlineData?: { mimeType: string; data: string };
    fileData?: { fileUri: string; mimeType: string };
  }>;
}

function toGeminiContents(incoming: IncomingMessage[]): Content[] {
  return incoming.map((msg) => ({
    role: msg.role === "model" ? "model" : "user",
    parts: (msg.parts || []).reduce<Part[]>((acc, part) => {
      if (part.fileData?.fileUri && part.fileData?.mimeType) {
        acc.push({
          fileData: {
            fileUri: part.fileData.fileUri,
            mimeType: part.fileData.mimeType,
          },
        });
      } else if (part.inlineData?.data && part.inlineData?.mimeType) {
        acc.push({
          inlineData: {
            mimeType: part.inlineData.mimeType,
            data: part.inlineData.data,
          },
        });
      } else if (typeof part.text === "string" && part.text.length > 0) {
        acc.push({ text: part.text });
      }
      return acc;
    }, []),
  }));
}

function extractSources(
  response: GenerateContentResponse,
  seenUris: Set<string>,
  sources: Array<{ title: string; uri: string }>
) {
  const chunks = response.candidates?.[0]?.groundingMetadata?.groundingChunks;
  if (!Array.isArray(chunks)) return;
  for (const item of chunks) {
    const web = item.web;
    if (web?.uri && !seenUris.has(web.uri)) {
      seenUris.add(web.uri);
      sources.push({
        title: web.title || web.uri,
        uri: web.uri,
      });
    }
  }
}

interface CodeExecChunk {
  kind: "code" | "result";
  language?: string;
  code?: string;
  outcome?: string;
  output?: string;
}

function extractChunkParts(c: GenerateContentResponse): {
  thoughtText: string;
  answerText: string;
  codeExecs: CodeExecChunk[];
} {
  const parts = c.candidates?.[0]?.content?.parts;
  if (!Array.isArray(parts) || parts.length === 0) {
    return { thoughtText: "", answerText: c.text || "", codeExecs: [] };
  }
  let thoughtText = "";
  let answerText = "";
  const codeExecs: CodeExecChunk[] = [];
  for (const part of parts) {
    if (part.executableCode?.code) {
      codeExecs.push({
        kind: "code",
        language: String(part.executableCode.language || "PYTHON").toLowerCase(),
        code: part.executableCode.code,
      });
      continue;
    }
    if (part.codeExecutionResult) {
      codeExecs.push({
        kind: "result",
        outcome: String(part.codeExecutionResult.outcome || "OUTCOME_OK"),
        output: part.codeExecutionResult.output || "",
      });
      continue;
    }
    if (!part.text) continue;
    if (part.thought) {
      thoughtText += part.text;
    } else {
      answerText += part.text;
    }
  }
  return { thoughtText, answerText, codeExecs };
}

function buildToolsList(useWeb: boolean, urls: string[], useCodeExec = false) {
  const tools: Array<Record<string, unknown>> = [];
  if (useCodeExec) {
    tools.push({ codeExecution: {} });
  }
  if (useWeb) {
    tools.push({ googleSearch: {} });
  }
  if (urls.length > 0) {
    tools.push({ urlContext: {} });
  }
  return tools.length > 0 ? tools : undefined;
}

type VideoErrorType = "quota" | "safety" | "timeout" | "auth" | "generic";

function classifyVideoError(err: unknown): {
  status: number;
  message: string;
  errorType: VideoErrorType;
} {
  const formatted = formatGeminiError(err);
  const lower = formatted.message.toLowerCase();
  if (
    formatted.status === 429 ||
    /resource_exhausted|quota|rate limit|billing/i.test(lower)
  ) {
    return {
      status: 429,
      errorType: "quota",
      message:
        "Video generation quota or paid-tier billing limit reached. Veo (gemini-omni-1.2-flash) requires a billing-enabled paid Gemini API key in Settings > Secrets, or wait a moment and retry.",
    };
  }
  if (
    formatted.status === 403 ||
    formatted.status === 400 ||
    formatted.status === 404 ||
    /permission_denied|paid|api_key|api key|not enabled|unsupported|unavailable for this key|not_found/i.test(lower)
  ) {
    return {
      status: formatted.status === 400 ? 400 : 403,
      errorType: "auth",
      message:
        "Veo video generation (gemini-omni-1.2-flash) requires a paid Gemini API key with billing enabled. Select a paid key in Settings > Secrets to generate MP4 videos.",
    };
  }
  if (/safety|blocked|prohibited|policy|harm|recitation/i.test(lower)) {
    return {
      status: 422,
      errorType: "safety",
      message:
        "This video request was blocked by safety filters. Please adjust your prompt or reference image and retry.",
    };
  }
  if (formatted.status === 504 || /timeout|timed out|deadline/i.test(lower)) {
    return {
      status: 504,
      errorType: "timeout",
      message: "Video generation timed out. Please retry your prompt.",
    };
  }
  return {
    status: formatted.status,
    errorType: "generic",
    message: formatted.message,
  };
}

interface CachedVideoEntry {
  buffer: Buffer;
  mimeType: string;
  createdAt: number;
}
const generatedVideoCache = new Map<string, CachedVideoEntry>();

function storeCachedVideo(id: string, buffer: Buffer, mimeType: string) {
  generatedVideoCache.set(id, { buffer, mimeType, createdAt: Date.now() });
  if (generatedVideoCache.size > 12) {
    const oldestKey = generatedVideoCache.keys().next().value;
    if (oldestKey) generatedVideoCache.delete(oldestKey);
  }
}

const CLAUDE_CODING_SKILL_PROTOCOL = CLAUDE_CODE_FULL_PROTOCOL;

function getAgeCommunicationDirective(age: number | null | undefined): string {
  if (age === null || age === undefined) return "";
  if (age <= 12) {
    return `AGE-MATCHED COMMUNICATION DIRECTIVE (User Age ${age} · Rated 11+ Pre-Teen Mode):
- Warm, Encouraging & Patient Mentorship: Communicate with kindness, enthusiasm, and warmth. Celebrate curiosity, validate their effort, and explain ideas in an uplifting, friendly manner.
- Clear, Engaging Explanations: Break down coding, math, and STEM concepts using intuitive real-world analogies, step-by-step milestones, and helpful code comments explaining what each part does.
- Safe Creative Freedom: Full coding, game creation, science, homework support, and storytelling. Strictly avoid explicit adult themes, mature violence, or unsafe instructions. Zero patronizing tone; treat them as a valued young creator.`;
  }
  if (age <= 17) {
    return `AGE-MATCHED COMMUNICATION DIRECTIVE (User Age ${age} · Teen Mode 13–17):
- Respectful & Motivating Peer Mentorship: Communicate like a sharp senior engineer colleague or mentor. Treat their questions with deep intellectual respect.
- Production-Quality Learning: Provide complete, clean, professional code (TypeScript, Python, Web) with clear rationales for architectural decisions, algorithm trade-offs, and debugging tips.
- Empowering & Direct: Support their ambitions in building real apps, games, indie projects, and academic excellence with teen-appropriate safety guardrails.`;
  }
  return `AGE-MATCHED COMMUNICATION DIRECTIVE (User Age ${age} · Adult Mode 18+): Standard full-access Claude-caliber reasoning, high-signal engineering, research, and zero-stub architecture. Communicate with technical precision, clarity, and authority.`;
}

interface RequestUserContext {
  uid?: string;
  email?: string;
  birthday?: string;
  age?: number;
}

async function startServer() {
  const app = express();
  app.use(express.json({ limit: "25mb" }));

  app.post("/api/flame/chat", async (req, res) => {
    const body = req.body as {
      systemInstruction?: string;
      contents?: IncomingMessage[];
      tier?: "auto" | "quick" | "default" | "complex" | "code" | "council";
      mode?: string;
      webSearch?: boolean;
      effort?: EffortSetting;
      userContext?: RequestUserContext;
    };

    if (!Array.isArray(body?.contents) || body.contents.length === 0) {
      res.status(400).json({ error: "Conversation contents are required." });
      return;
    }

    const lastMsgText = body.contents[body.contents.length - 1]?.parts?.map((p) => p.text || "").join(" ") || "";
    if (containsInappropriateLanguage(lastMsgText)) {
      res.setHeader("Content-Type", "text/event-stream; charset=utf-8");
      res.write(`data: ${JSON.stringify({ endedChat: true, text: ENDED_CHAT_KIND_NOTICE, sources: [], elapsedMs: 10, modelMeta: { model: "moderation", modelLabel: "opusAi Kindness Guard", thinkingLevel: 0, taskType: "Chat Ended", reason: "Inappropriate language" } })}\n\n`);
      res.end();
      return;
    }
    // Targeted Safety Firewall (never blocks defensive software engineering, auth implementation, or code audits)
    const firewallRegex = /\b(write\s+malware|create\s+ransomware|build\s+a\s+keylogger|weapon\s+manufacturing|illegal\s+drugs|suicide\s+instructions|how\s+to\s+self-harm|explicit\s+nsfw)\b/i;
    if (firewallRegex.test(lastMsgText)) {
      res.setHeader("Content-Type", "text/event-stream; charset=utf-8");
      res.write(`data: ${JSON.stringify({ text: "opusAi Safety Notice: This request was flagged by our safety guidelines.", sources: [], elapsedMs: 10, modelMeta: { model: "firewall", modelLabel: "opusAi Safety Guard", thinkingLevel: 0, taskType: "Blocked", reason: "Safety Guard" } })}\n\n`);
      res.end();
      return;
    }

    res.setHeader("Content-Type", "text/event-stream; charset=utf-8");
    res.setHeader("Cache-Control", "no-cache, no-transform");
    res.setHeader("Connection", "keep-alive");
    res.setHeader("X-Accel-Buffering", "no");
    res.socket?.setNoDelay?.(true);
    res.flushHeaders?.();

    let closed = false;
    let activeAbort: AbortController | null = null;
    res.on("close", () => {
      if (!res.writableEnded) {
        closed = true;
        activeAbort?.abort();
      }
    });

    res.write(": connected\n\n");
    const keepalive = setInterval(() => {
      if (!closed && !res.writableEnded) {
        res.write(": keepalive\n\n");
      }
    }, 1500);

    const sendEvent = (payload: Record<string, unknown>) => {
      if (!closed && !res.writableEnded) {
        res.write(`data: ${JSON.stringify(payload)}\n\n`);
      }
    };

    const emitStep = (
      id: string,
      label: string,
      status: "running" | "done",
      detail?: string
    ) => {
      sendEvent({ type: "step", step: { id, label, status, detail } });
    };

    const startTime = Date.now();

    try {
      const ai = getAiClient();
      const contents = toGeminiContents(body.contents);
      const { lastText, hasMedia, hasVideo, urls } = getLastMessageSignals(body.contents);
      const wantsLiveWeb = needsLiveWebData(lastText, Boolean(body.webSearch));

      const selected = selectModelAndThinking(
        body.tier,
        body.contents,
        body.mode,
        wantsLiveWeb,
        body.effort
      );
      const isHardwareOs = isHardwareOrOsTask(lastText, body.contents);
      const isCoding = isCodingTask(body.mode, lastText, body.tier, body.contents) || isHardwareOs;
      const isBuild = isBuildTask(body.mode, lastText, body.tier);
      const isBuildOrDeep =
        isBuild ||
        isCoding ||
        isHardwareOs ||
        isDeepReasoningTask(body.mode, lastText);
      const isHighCraftTask =
        isBuildOrDeep ||
        isWritingTask(body.mode, lastText) ||
        isImageDesignTask(body.mode, lastText) ||
        hasMedia;
      const wantsCodeExec =
        /\b(python|py|pandas|numpy|scipy|matplotlib|test\s*cases?|unit\s*test|pytest|unittest|verify|evaluat|run\s+(?:the\s+)?code|execut|sandbox|benchmark|calculate|fibonacci|prime|factorial|algorithm|parser|regex)\b/i.test(
          lastText
        );
      const shouldUseCodeExec =
        isCoding &&
        wantsCodeExec &&
        !wantsLiveWeb &&
        !hasVideo &&
        !isBuild &&
        !isCasualGreeting(lastText);

      const isUiOrFrontend = isBuild || isFrontendOrUiTask(lastText, body.contents);
      const sysParts: string[] = [KIND_PLAIN_ENGLISH_PROTOCOL];
      if (body.systemInstruction?.trim()) sysParts.push(body.systemInstruction.trim());
      if (body.mode === "iqbal") sysParts.push(IQBAL_ADVANCED_TECH_PROTOCOL);
      if (isCoding) sysParts.push(CLAUDE_CODING_SKILL_PROTOCOL);
      if (isHardwareOs || body.mode === "iqbal") sysParts.push(HARDWARE_OS_PROTOCOL);
      if (isBuild) sysParts.push(ARTIFACT_RULES);
      const reqAge =
        typeof body.userContext?.age === "number" && Number.isFinite(body.userContext.age)
          ? body.userContext.age
          : calculateAgeFromBirthday(body.userContext?.birthday);
      const ageDirective = getAgeCommunicationDirective(reqAge);
      if (ageDirective && !body.systemInstruction?.includes("AGE-MATCHED COMMUNICATION")) {
        sysParts.push(ageDirective);
      }
      if (shouldUseCodeExec) {
        sysParts.push(
          "PYTHON CODE EXECUTION SANDBOX ACTIVE: Execute your Python algorithm or unit tests in the sandbox tool first to confirm all assertions pass with zero errors, then present the verified clean code."
        );
      }
      if (wantsLiveWeb) {
        sysParts.push(
          `REAL-TIME DATE & GROUNDING CONTEXT\nToday's real-world date is ${new Date().toISOString().slice(0, 10)}. Live Google Search grounding is ACTIVE. Search and cite verified live facts, dates, prices, and sources accurately without guessing.`
        );
      }
      if (isUiOrFrontend && !isCasualGreeting(lastText)) {
        sysParts.push(LIQUID_GLASS_BUILD_PROTOCOL);
      }
      const effectiveSystemInstruction =
        sysParts.length > 0 ? sysParts.join("\n\n") : undefined;

      const getFallbackThinking = (): ThinkingLevel => {
        if (body.effort === "max" || body.effort === "high" || isCoding) return ThinkingLevel.HIGH;
        if (isBuildOrDeep || isHighCraftTask) return ThinkingLevel.LOW;
        return ThinkingLevel.MINIMAL;
      };

      let usedModel = selected.model;
      let usedThinking = selected.thinkingLevel;
      let usedReason = selected.reason;

      if (
        usedModel === THINK_MODEL &&
        (!body.tier || body.tier === "auto") &&
        !isCoding &&
        !isBuildOrDeep &&
        Date.now() < hydrogenCooldownUntil
      ) {
        usedModel = FAST_MODEL;
        usedThinking = getFallbackThinking();
        usedReason = "opusAi Fast selected for low latency";
      }

      emitStep("route", "Routing model & strategy", "done", `${MODEL_LABELS[usedModel] || usedModel} · ${selected.taskType}`);
      if (hasVideo) {
        emitStep("video_in", "Analyzing MP4 frames & audio", "running", "Gemini Files API");
      }
      if (urls.length > 0) {
        emitStep("urls", `Reading ${urls.length} linked URL${urls.length > 1 ? "s" : ""}`, "running", urls[0]);
      }
      if (wantsLiveWeb) {
        emitStep("web", "Searching live web sources", "running", "Google Search grounding");
      }

      const craftLabel =
        hasVideo
          ? "Analyzing video & timestamps"
          : body.mode === "review"
          ? "Auditing code & edge cases"
          : isBuild
          ? "Architecting interactive Artifact"
          : isCoding
          ? "Writing & verifying code"
          : wantsLiveWeb
          ? "Synthesizing live web data"
          : isWritingTask(body.mode, lastText)
          ? "Drafting editorial copy"
          : isImageDesignTask(body.mode, lastText)
          ? "Composing visual artwork"
          : "Drafting response";

      emitStep("craft", craftLabel, "running");
      sendEvent({
        type: "meta",
        model: usedModel,
        modelLabel: MODEL_LABELS[usedModel] || usedModel,
        thinkingLevel: usedThinking,
        taskType: selected.taskType,
        reason: usedReason,
      });

      const stripHistoricalFileData = (msgs: Content[]): Content[] =>
        msgs.map((msg, i) =>
          i === msgs.length - 1
            ? msg
            : {
                ...msg,
                parts: (msg.parts || []).filter((p) => !("fileData" in p && p.fileData)),
              }
        ).filter((msg) => (msg.parts?.length || 0) > 0);

      let activeContents = contents;

      const openStreamWithFirstText = async (
        targetModel: string,
        targetThinking: ThinkingLevel,
        useWeb: boolean,
        useUrls: boolean,
        includeThoughts: boolean,
        useCodeExec: boolean,
        useMaxTokens = isCoding || isBuildOrDeep
      ) => {
        let lastErr: unknown;
        const maxAttempts = 2;

        for (let attempt = 0; attempt < maxAttempts; attempt++) {
          if (closed) return null;
          const effectiveThinking =
            attempt > 0 && targetModel === FAST_MODEL
              ? isBuildOrDeep || body.effort === "high" || body.effort === "max"
                ? ThinkingLevel.HIGH
                : isHighCraftTask
                ? ThinkingLevel.MEDIUM
                : ThinkingLevel.MINIMAL
              : targetThinking;

          const firstActivityTimeoutMs =
            targetModel === THINK_MODEL
              ? hasVideo
                ? 38000
                : effectiveThinking === ThinkingLevel.HIGH || useCodeExec || useWeb
                ? 48000
                : isBuildOrDeep || effectiveThinking === ThinkingLevel.MEDIUM
                ? 34000
                : 22000
              : useWeb || attempt > 0
              ? 24000
              : 14000;

          const ac = new AbortController();
          activeAbort = ac;
          let activityTimer = setTimeout(() => ac.abort(), firstActivityTimeoutMs);
          const bumpActivityTimer = (ms = 32000) => {
            clearTimeout(activityTimer);
            activityTimer = setTimeout(() => ac.abort(), ms);
          };

          const shouldRequestThoughts =
            includeThoughts &&
            attempt === 0 &&
            effectiveThinking !== ThinkingLevel.MINIMAL;

          const outputLimit = useMaxTokens ? 65536 : undefined;

          try {
            const tools = buildToolsList(useWeb, useUrls ? urls : [], useCodeExec);
            if (attempt > 0 && (useWeb || useCodeExec) && targetModel === FAST_MODEL) {
              const singleResp = await withTimeout(
                ai.models.generateContent({
                  model: targetModel,
                  contents: activeContents,
                  config: {
                    systemInstruction: effectiveSystemInstruction,
                    thinkingConfig: { thinkingLevel: effectiveThinking },
                    ...(outputLimit ? { maxOutputTokens: outputLimit } : {}),
                    tools,
                    abortSignal: ac.signal,
                  },
                }),
                24000
              );
              const singleParts = extractChunkParts(singleResp);
              if (singleParts.answerText.trim() || singleParts.codeExecs.length > 0) {
                clearTimeout(activityTimer);
                return {
                  iter: (async function* () {})(),
                  buffered: [singleResp],
                  thoughtsSent: new Set<GenerateContentResponse>(),
                  streamDone: true,
                  effectiveThinking,
                  abortController: ac,
                  hadThoughts: false,
                };
              }
            }

            const s = await withTimeout(
              ai.models.generateContentStream({
                model: targetModel,
                contents: activeContents,
                config: {
                  systemInstruction: effectiveSystemInstruction,
                  thinkingConfig: shouldRequestThoughts
                    ? { thinkingLevel: effectiveThinking, includeThoughts: true }
                    : { thinkingLevel: effectiveThinking },
                  ...(outputLimit ? { maxOutputTokens: outputLimit } : {}),
                  tools,
                  abortSignal: ac.signal,
                },
              }),
              firstActivityTimeoutMs
            );

            const iter = s[Symbol.asyncIterator]();
            const buffered: GenerateContentResponse[] = [];
            const thoughtsSent = new Set<GenerateContentResponse>();
            let startedThoughtStep = false;

            while (true) {
              const chunkWaitMs = startedThoughtStep ? 24000 : firstActivityTimeoutMs;
              const step = await withTimeout(iter.next(), chunkWaitMs);
              if (step.done) break;
              if (step.value) {
                bumpActivityTimer(24000);
                const { thoughtText, answerText, codeExecs } = extractChunkParts(step.value);
                if (thoughtText) {
                  if (!startedThoughtStep) {
                    startedThoughtStep = true;
                    emitStep("think", "Reasoning step-by-step", "running", `${effectiveThinking} depth`);
                  }
                  sendEvent({ type: "thought", text: thoughtText });
                  thoughtsSent.add(step.value);
                }
                if (answerText || codeExecs.length > 0) {
                  buffered.push(step.value);
                  if (startedThoughtStep) {
                    emitStep("think", "Reasoning step-by-step", "done");
                  }
                  clearTimeout(activityTimer);
                  return {
                    iter,
                    buffered,
                    thoughtsSent,
                    streamDone: false,
                    effectiveThinking,
                    abortController: ac,
                    hadThoughts: startedThoughtStep,
                  };
                }
                buffered.push(step.value);
              }
            }

            if (
              buffered.some((c) => {
                const parsed = extractChunkParts(c);
                return Boolean(parsed.answerText) || parsed.codeExecs.length > 0;
              })
            ) {
              if (startedThoughtStep) {
                emitStep("think", "Reasoning step-by-step", "done");
              }
              clearTimeout(activityTimer);
              return {
                iter,
                buffered,
                thoughtsSent,
                streamDone: true,
                effectiveThinking,
                abortController: ac,
                hadThoughts: startedThoughtStep,
              };
            }
            const emptyErr = new Error("Empty model response") as Error & {
              status?: number;
            };
            emptyErr.status = 503;
            throw emptyErr;
          } catch (err) {
            clearTimeout(activityTimer);
            const wasTimedOut = ac.signal.aborted;
            ac.abort();
            const isAbortTimeout =
              wasTimedOut || (err instanceof Error && err.name === "AbortError");
            const normalizedErr = isAbortTimeout
              ? Object.assign(new Error("Model timeout"), { status: 504 })
              : err;
            lastErr = normalizedErr;
            const status = getErrorStatus(normalizedErr);
            if (
              !closed &&
              attempt + 1 < maxAttempts &&
              (status === 504 || status === 503 || status === 500)
            ) {
              await sleep(120);
              continue;
            }
            throw normalizedErr;
          }
        }
        throw lastErr;
      };

      const shouldFallback = (status: number) =>
        status === 429 || status === 503 || status === 404 || status === 504;

      let streamState: {
        iter: AsyncIterator<GenerateContentResponse>;
        buffered: GenerateContentResponse[];
        thoughtsSent?: Set<GenerateContentResponse>;
        streamDone: boolean;
        effectiveThinking: ThinkingLevel;
        abortController: AbortController;
        hadThoughts: boolean;
      } | null = null;

      let activeWeb = wantsLiveWeb;
      let activeUrls = urls.length > 0;
      let activeThoughts = true;
      let activeCodeExec = shouldUseCodeExec;

      const switchToFast = async (reasonMsg: string, rateLimited = false) => {
        if (rateLimited) {
          hydrogenCooldownUntil = Date.now() + 15000;
        }
        usedModel = FAST_MODEL;
        usedThinking = getFallbackThinking();
        usedReason = reasonMsg;
        emitStep("route", "Routing model & strategy", "done", `${MODEL_LABELS[usedModel]} · fallback`);
        try {
          return await openStreamWithFirstText(
            usedModel,
            usedThinking,
            activeWeb,
            activeUrls,
            activeThoughts,
            activeCodeExec
          );
        } catch (fbErr) {
          const fbStatus = getErrorStatus(fbErr);
          if (fbStatus === 400 || fbStatus === 503 || fbStatus === 504 || fbStatus === 429) {
            if (activeWeb) {
              activeWeb = false;
              emitStep("web", "Searching live web sources", "done", "Unavailable — using Opus knowledge");
            }
            activeUrls = false;
            activeThoughts = false;
            activeCodeExec = false;
            return await openStreamWithFirstText(
              usedModel,
              usedThinking,
              false,
              false,
              false,
              false
            );
          }
          throw fbErr;
        }
      };

      const hasHistoricalFileData = activeContents
        .slice(0, -1)
        .some((m) => (m.parts || []).some((p) => "fileData" in p && Boolean(p.fileData)));

      try {
        streamState = await openStreamWithFirstText(
          usedModel,
          usedThinking,
          activeWeb,
          activeUrls,
          activeThoughts,
          activeCodeExec
        );
      } catch (err) {
        let activeErr: unknown = err;
        const firstStatus = getErrorStatus(err);
        if (hasHistoricalFileData && (firstStatus === 400 || firstStatus === 403 || firstStatus === 404)) {
          activeContents = stripHistoricalFileData(activeContents);
          try {
            streamState = await openStreamWithFirstText(
              usedModel,
              usedThinking,
              activeWeb,
              activeUrls,
              activeThoughts,
              activeCodeExec
            );
          } catch (retryAfterStripErr) {
            activeErr = retryAfterStripErr;
          }
        }

        if (!streamState) {
          const status = getErrorStatus(activeErr);
          if (
            status === 400 &&
            (usedThinking === ThinkingLevel.XHIGH || activeThoughts || activeUrls || activeCodeExec)
          ) {
            try {
              if (usedThinking === ThinkingLevel.XHIGH) usedThinking = ThinkingLevel.HIGH;
              activeThoughts = false;
              if (activeCodeExec && activeWeb) {
                activeWeb = false;
              }
              streamState = await openStreamWithFirstText(
                usedModel,
                usedThinking,
                activeWeb,
                false,
                false,
                activeCodeExec,
                false
              );
              activeUrls = false;
            } catch (retryErr) {
              const retryStatus = getErrorStatus(retryErr);
              if (retryStatus === 400 && activeCodeExec) {
                activeCodeExec = false;
                streamState = await openStreamWithFirstText(
                  usedModel,
                  usedThinking,
                  activeWeb,
                  false,
                  false,
                  false,
                  false
                );
              } else if (usedModel !== FAST_MODEL && shouldFallback(retryStatus)) {
                streamState = await switchToFast("Switched to opusAi Fast for reliability");
              } else {
                throw retryErr;
              }
            }
          } else if (
            activeWeb &&
            (status === 429 || status === 400 || status === 403 || status === 503 || status === 504)
          ) {
            activeWeb = false;
            emitStep("web", "Searching live web sources", "done", "Unavailable — using opusAi knowledge");
            try {
              streamState = await openStreamWithFirstText(
                usedModel,
                usedThinking,
                false,
                activeUrls,
                activeThoughts,
                activeCodeExec
              );
            } catch (innerErr) {
              const innerStatus = getErrorStatus(innerErr);
              if (usedModel !== FAST_MODEL && shouldFallback(innerStatus)) {
                streamState = await switchToFast("Switched to opusAi Fast for speed");
              } else {
                throw innerErr;
              }
            }
          } else if (usedModel !== FAST_MODEL && shouldFallback(status)) {
            streamState = await switchToFast(
              usedThinking === ThinkingLevel.HIGH
                ? "Switched to opusAi Fast (High reasoning) for reliability"
                : "Switched to opusAi Fast for responsiveness",
              status === 429
            );
          } else {
            throw activeErr;
          }
        }
      }

      if (!streamState) return;

      usedThinking = streamState.effectiveThinking;
      activeAbort = streamState.abortController;

      if (hasVideo) {
        emitStep("video_in", "Analyzing MP4 frames & audio", "done");
      }
      if (activeUrls) {
        emitStep("urls", `Read ${urls.length} linked URL${urls.length > 1 ? "s" : ""}`, "done");
      }
      if (activeWeb) {
        emitStep("web", "Searched live web sources", "done");
      }

      sendEvent({
        type: "meta",
        model: usedModel,
        modelLabel: MODEL_LABELS[usedModel] || usedModel,
        thinkingLevel: usedThinking,
        taskType: selected.taskType,
        reason: usedReason,
      });

      const seenUris = new Set<string>();
      const sources: Array<{ title: string; uri: string }> = [];
      let totalTextChars = 0;
      let totalCodeExecs = 0;
      let accumulatedAnswer = "";
      let lastFinishReason = "";
      const sentThoughtsSet = streamState.thoughtsSent || new Set<GenerateContentResponse>();

      const handleChunk = (c: GenerateContentResponse) => {
        const candidateFinish = c.candidates?.[0]?.finishReason;
        if (candidateFinish) {
          lastFinishReason = String(candidateFinish);
        }
        const { thoughtText, answerText, codeExecs } = extractChunkParts(c);
        if (thoughtText && !sentThoughtsSet.has(c)) {
          sendEvent({ type: "thought", text: thoughtText });
        }
        for (const ce of codeExecs) {
          totalCodeExecs++;
          if (ce.kind === "code") {
            emitStep("code_exec", "Running Python in Gemini sandbox", "running", ce.language || "python");
          } else if (ce.kind === "result") {
            emitStep("code_exec", "Running Python in Gemini sandbox", "done", ce.outcome === "OUTCOME_OK" ? "Verified" : ce.outcome);
          }
          sendEvent({ type: "code_exec", event: ce });
        }
        if (answerText) {
          totalTextChars += answerText.length;
          accumulatedAnswer += answerText;
          sendEvent({ type: "delta", text: answerText });
        }
        extractSources(c, seenUris, sources);
      };

      for (const chunk of streamState.buffered) {
        if (closed) break;
        handleChunk(chunk);
      }

      try {
        while (!closed && !streamState.streamDone) {
          const step = await withTimeout(
            streamState.iter.next(),
            36000,
            "Stream stalled mid-response"
          );
          if (step.done) break;
          if (step.value) {
            handleChunk(step.value);
          }
        }
      } catch (midErr) {
        const midStatus = getErrorStatus(midErr);
        if (
          !closed &&
          totalTextChars === 0 &&
          usedModel !== FAST_MODEL &&
          shouldFallback(midStatus)
        ) {
          const fbState = await switchToFast("Switched to opusAi Fast after stream interruption");
          if (fbState) {
            activeAbort = fbState.abortController;
            sendEvent({
              type: "meta",
              model: usedModel,
              modelLabel: MODEL_LABELS[usedModel] || usedModel,
              thinkingLevel: fbState.effectiveThinking,
              taskType: selected.taskType,
              reason: usedReason,
            });
            for (const c of fbState.buffered) {
              if (closed) break;
              if (!fbState.thoughtsSent?.has(c)) {
                handleChunk(c);
              } else {
                const { answerText, codeExecs } = extractChunkParts(c);
                const candidateFinish = c.candidates?.[0]?.finishReason;
                if (candidateFinish) lastFinishReason = String(candidateFinish);
                for (const ce of codeExecs) {
                  totalCodeExecs++;
                  sendEvent({ type: "code_exec", event: ce });
                }
                if (answerText) {
                  totalTextChars += answerText.length;
                  accumulatedAnswer += answerText;
                  sendEvent({ type: "delta", text: answerText });
                }
              }
            }
            while (!closed && !fbState.streamDone) {
              const step = await withTimeout(fbState.iter.next(), 28000, "Stream stalled mid-response");
              if (step.done) break;
              if (step.value) handleChunk(step.value);
            }
          }
        } else if (totalTextChars === 0 && totalCodeExecs === 0) {
          throw midErr;
        }
      }

      // Auto-continue once if response stopped due to hitting MAX_TOKENS mid-code
      if (
        !closed &&
        lastFinishReason === "MAX_TOKENS" &&
        accumulatedAnswer.trim().length > 0 &&
        (isCoding || isBuildOrDeep)
      ) {
        try {
          lastFinishReason = "";
          const contAc = new AbortController();
          activeAbort = contAc;
          const contContents: Content[] = [
            ...activeContents,
            { role: "model", parts: [{ text: accumulatedAnswer }] },
            {
              role: "user",
              parts: [
                {
                  text: "Continue seamlessly from the exact character where you stopped without repeating anything already written, and finish all remaining code and closing fences.",
                },
              ],
            },
          ];
          const contStream = await withTimeout(
            ai.models.generateContentStream({
              model: usedModel,
              contents: contContents,
              config: {
                systemInstruction: effectiveSystemInstruction,
                thinkingConfig: { thinkingLevel: usedThinking },
                maxOutputTokens: 65536,
                abortSignal: contAc.signal,
              },
            }),
            32000
          );
          for await (const c of contStream) {
            if (closed) break;
            const { answerText } = extractChunkParts(c);
            if (answerText) {
              totalTextChars += answerText.length;
              accumulatedAnswer += answerText;
              sendEvent({ type: "delta", text: answerText });
            }
          }
        } catch {
          // Return whatever complete partial output was streamed if continuation fails
        }
      }

      if (!closed && totalTextChars === 0 && totalCodeExecs === 0) {
        sendEvent({
          type: "error",
          status: 502,
          message: "No response was received from Gemini. Please try again.",
        });
        return;
      }

      if (!closed && sources.length > 0) {
        emitStep("web", "Searched live web sources", "done", `${sources.length} source${sources.length > 1 ? "s" : ""} cited`);
        sendEvent({ type: "sources", sources });
      }
      const elapsedMs = Date.now() - startTime;
      emitStep("craft", craftLabel, "done", `${(elapsedMs / 1000).toFixed(1)}s total`);
      sendEvent({ type: "done", elapsedMs });
    } catch (err) {
      const formatted = formatGeminiError(err);
      sendEvent({
        type: "error",
        status: formatted.status,
        message: formatted.message,
      });
    } finally {
      clearInterval(keepalive);
      activeAbort?.abort();
      if (!closed && !res.writableEnded) {
        res.end();
      }
    }
  });

  app.post("/api/flame/chat-sync", async (req, res) => {
    const body = req.body as {
      systemInstruction?: string;
      contents?: IncomingMessage[];
      tier?: "auto" | "quick" | "default" | "complex" | "code" | "council";
      mode?: string;
      webSearch?: boolean;
      effort?: EffortSetting;
      userContext?: RequestUserContext;
    };

    if (!Array.isArray(body?.contents) || body.contents.length === 0) {
      res.status(400).json({ error: "Conversation contents are required." });
      return;
    }

    const lastSyncText = body.contents[body.contents.length - 1]?.parts?.map((p) => p.text || "").join(" ") || "";
    if (containsInappropriateLanguage(lastSyncText)) {
      res.json({
        endedChat: true,
        text: ENDED_CHAT_KIND_NOTICE,
        sources: [],
        elapsedMs: 10,
        modelMeta: {
          model: "moderation",
          modelLabel: "opusAi Kindness Guard",
          thinkingLevel: "OFF",
          taskType: "Chat Ended",
          reason: "Inappropriate language",
        },
      });
      return;
    }

    const startTime = Date.now();

    try {
      const ai = getAiClient();
      const contents = toGeminiContents(body.contents);
      const { lastText, hasMedia, hasVideo, urls } = getLastMessageSignals(body.contents);
      const wantsLiveWeb = needsLiveWebData(lastText, Boolean(body.webSearch));

      const selected = selectModelAndThinking(
        body.tier,
        body.contents,
        body.mode,
        wantsLiveWeb,
        body.effort
      );
      const isSyncHardwareOs = isHardwareOrOsTask(lastText, body.contents);
      const isCoding = isCodingTask(body.mode, lastText, body.tier, body.contents) || isSyncHardwareOs;
      const isBuild = isBuildTask(body.mode, lastText, body.tier);
      const isBuildOrDeep =
        isBuild ||
        isCoding ||
        isSyncHardwareOs ||
        isDeepReasoningTask(body.mode, lastText);
      const isHighCraftTask =
        isBuildOrDeep ||
        isWritingTask(body.mode, lastText) ||
        isImageDesignTask(body.mode, lastText) ||
        hasMedia;
      const wantsSyncCodeExec =
        /\b(python|py|pandas|numpy|scipy|matplotlib|test\s*cases?|unit\s*test|pytest|unittest|verify|evaluat|run\s+(?:the\s+)?code|execut|sandbox|benchmark|calculate|fibonacci|prime|factorial|algorithm|parser|regex)\b/i.test(
          lastText
        );
      const shouldUseCodeExec =
        isCoding &&
        wantsSyncCodeExec &&
        !wantsLiveWeb &&
        !hasVideo &&
        !isBuild &&
        !isCasualGreeting(lastText);

      const isSyncUiOrFrontend = isBuild || isFrontendOrUiTask(lastText, body.contents);
      const syncSysParts: string[] = [KIND_PLAIN_ENGLISH_PROTOCOL];
      if (body.systemInstruction?.trim()) syncSysParts.push(body.systemInstruction.trim());
      if (body.mode === "iqbal") syncSysParts.push(IQBAL_ADVANCED_TECH_PROTOCOL);
      if (isCoding) syncSysParts.push(CLAUDE_CODING_SKILL_PROTOCOL);
      if (isSyncHardwareOs || body.mode === "iqbal") syncSysParts.push(HARDWARE_OS_PROTOCOL);
      if (isBuild) syncSysParts.push(ARTIFACT_RULES);
      const reqAgeSync =
        typeof body.userContext?.age === "number" && Number.isFinite(body.userContext.age)
          ? body.userContext.age
          : calculateAgeFromBirthday(body.userContext?.birthday);
      const ageDirectiveSync = getAgeCommunicationDirective(reqAgeSync);
      if (ageDirectiveSync && !body.systemInstruction?.includes("AGE-MATCHED COMMUNICATION")) {
        syncSysParts.push(ageDirectiveSync);
      }
      if (shouldUseCodeExec) {
        syncSysParts.push(
          "PYTHON CODE EXECUTION SANDBOX ACTIVE: Execute your Python algorithm or unit tests in the sandbox tool first to confirm all assertions pass cleanly, then present the verified clean code."
        );
      }
      if (wantsLiveWeb) {
        syncSysParts.push(
          `REAL-TIME DATE & GROUNDING CONTEXT\nToday's real-world date is ${new Date().toISOString().slice(0, 10)}. Live Google Search grounding is ACTIVE. Cite verified live facts, dates, prices, and sources accurately.`
        );
      }
      if (isSyncUiOrFrontend && !isCasualGreeting(lastText)) {
        syncSysParts.push(LIQUID_GLASS_BUILD_PROTOCOL);
      }
      const effectiveSyncSystemInstruction =
        syncSysParts.length > 0 ? syncSysParts.join("\n\n") : undefined;

      const getFallbackThinkingSync = (): ThinkingLevel => {
        if (body.effort === "max" || body.effort === "high" || isCoding) return ThinkingLevel.HIGH;
        if (isBuildOrDeep || isHighCraftTask) return ThinkingLevel.LOW;
        return ThinkingLevel.MINIMAL;
      };

      let usedModel = selected.model;
      let usedThinking = selected.thinkingLevel;
      let usedReason = selected.reason;

      if (
        usedModel === THINK_MODEL &&
        (!body.tier || body.tier === "auto") &&
        !isCoding &&
        !isBuildOrDeep &&
        Date.now() < hydrogenCooldownUntil
      ) {
        usedModel = FAST_MODEL;
        usedThinking = getFallbackThinkingSync();
        usedReason = "Chose opusAi Fast for responsiveness";
      }

      let activeSyncContents = contents;
      const stripSyncHistoricalFileData = (msgs: Content[]): Content[] =>
        msgs.map((msg, i) =>
          i === msgs.length - 1
            ? msg
            : {
                ...msg,
                parts: (msg.parts || []).filter((p) => !("fileData" in p && p.fileData)),
              }
        ).filter((msg) => (msg.parts?.length || 0) > 0);

      const callModel = async (
        targetModel: string,
        targetThinking: ThinkingLevel,
        useWeb: boolean,
        useUrls: boolean,
        useCodeExec: boolean,
        useMaxTokens = isCoding || isBuildOrDeep
      ) => {
        let lastErr: unknown;
        const maxAttempts = 2;
        for (let attempt = 0; attempt < maxAttempts; attempt++) {
          const effectiveThinking =
            attempt > 0 && targetModel === FAST_MODEL
              ? isBuildOrDeep || body.effort === "high" || body.effort === "max"
                ? ThinkingLevel.HIGH
                : isHighCraftTask
                ? ThinkingLevel.MEDIUM
                : ThinkingLevel.MINIMAL
              : targetThinking;
          const timeoutMs =
            targetModel === THINK_MODEL
              ? isBuildOrDeep || hasVideo
                ? 55000
                : 30000
              : isBuildOrDeep
              ? 34000
              : 18000;
          const outputLimit = useMaxTokens ? 65536 : undefined;
          const ac = new AbortController();
          const timer = setTimeout(() => ac.abort(), timeoutMs);
          try {
            const response = await withTimeout(
              ai.models.generateContent({
                model: targetModel,
                contents: activeSyncContents,
                config: {
                  systemInstruction: effectiveSyncSystemInstruction,
                  thinkingConfig: { thinkingLevel: effectiveThinking },
                  ...(outputLimit ? { maxOutputTokens: outputLimit } : {}),
                  tools: buildToolsList(useWeb, useUrls ? urls : [], useCodeExec),
                  abortSignal: ac.signal,
                },
              }),
              timeoutMs
            );
            clearTimeout(timer);
            const parts = extractChunkParts(response);
            if (!parts.answerText.trim() && parts.codeExecs.length === 0) {
              const emptyErr = new Error("Empty model response") as Error & {
                status?: number;
              };
              emptyErr.status = 503;
              throw emptyErr;
            }
            return { response, effectiveThinking, parts };
          } catch (err) {
            clearTimeout(timer);
            const wasTimedOut = ac.signal.aborted;
            ac.abort();
            const isAbortTimeout =
              wasTimedOut || (err instanceof Error && err.name === "AbortError");
            const normalizedErr = isAbortTimeout
              ? Object.assign(new Error("Model timeout"), { status: 504 })
              : err;
            lastErr = normalizedErr;
            const status = getErrorStatus(normalizedErr);
            if (
              attempt + 1 < maxAttempts &&
              (status === 504 || status === 503 || status === 500)
            ) {
              await sleep(120);
              continue;
            }
            throw normalizedErr;
          }
        }
        throw lastErr;
      };

      const shouldFallbackSync = (status: number) =>
        status === 429 || status === 503 || status === 404 || status === 504;

      let callResult: {
        response: GenerateContentResponse;
        effectiveThinking: ThinkingLevel;
        parts: { thoughtText: string; answerText: string; codeExecs: CodeExecChunk[] };
      };
      try {
        callResult = await callModel(
          usedModel,
          usedThinking,
          wantsLiveWeb,
          urls.length > 0,
          shouldUseCodeExec
        );
      } catch (err) {
        let syncErr: unknown = err;
        const firstStatus = getErrorStatus(err);
        const hasHistFiles = activeSyncContents
          .slice(0, -1)
          .some((m) => (m.parts || []).some((p) => "fileData" in p && Boolean(p.fileData)));
        if (hasHistFiles && (firstStatus === 400 || firstStatus === 403 || firstStatus === 404)) {
          activeSyncContents = stripSyncHistoricalFileData(activeSyncContents);
          try {
            callResult = await callModel(
              usedModel,
              usedThinking,
              wantsLiveWeb,
              urls.length > 0,
              shouldUseCodeExec
            );
          } catch (e2) {
            syncErr = e2;
          }
        }
        // @ts-expect-error assigned if retry succeeded
        if (!callResult) {
          const status = getErrorStatus(syncErr);
          if (status === 400 && (usedThinking === ThinkingLevel.XHIGH || shouldUseCodeExec || urls.length > 0)) {
            if (usedThinking === ThinkingLevel.XHIGH) usedThinking = ThinkingLevel.HIGH;
            callResult = await callModel(usedModel, usedThinking, wantsLiveWeb, false, false);
          } else if (
            wantsLiveWeb &&
            (status === 429 || status === 400 || status === 403 || status === 503 || status === 504)
          ) {
            await sleep(300);
            try {
              callResult = await callModel(usedModel, usedThinking, false, urls.length > 0, shouldUseCodeExec);
            } catch (webFbErr) {
              if (usedModel !== FAST_MODEL && shouldFallbackSync(getErrorStatus(webFbErr))) {
                usedModel = FAST_MODEL;
                usedThinking = getFallbackThinkingSync();
                usedReason = "Switched to opusAi Fast for speed";
                callResult = await callModel(usedModel, usedThinking, false, false, false);
              } else {
                throw webFbErr;
              }
            }
          } else if (usedModel !== FAST_MODEL && shouldFallbackSync(status)) {
            hydrogenCooldownUntil = Date.now() + 15000;
            usedModel = FAST_MODEL;
            usedThinking = getFallbackThinkingSync();
            usedReason = "Switched to opusAi Fast for speed";
            try {
              callResult = await callModel(usedModel, usedThinking, wantsLiveWeb, false, shouldUseCodeExec);
            } catch (fbErr) {
              const fbStatus = getErrorStatus(fbErr);
              if (
                fbStatus === 400 ||
                (wantsLiveWeb && (fbStatus === 429 || fbStatus === 503 || fbStatus === 504))
              ) {
                callResult = await callModel(usedModel, usedThinking, false, false, false);
              } else {
                throw fbErr;
              }
            }
          } else if (status === 429) {
            await sleep(900);
            callResult = await callModel(usedModel, usedThinking, false, false, false);
          } else {
            throw syncErr;
          }
        }
      }

      const response = callResult.response;
      usedThinking = callResult.effectiveThinking;
      const seenUris = new Set<string>();
      const sources: Array<{ title: string; uri: string }> = [];
      extractSources(response, seenUris, sources);

      res.json({
        text: callResult.parts.answerText || response.text || "",
        codeExecs: callResult.parts.codeExecs,
        sources,
        elapsedMs: Date.now() - startTime,
        modelMeta: {
          model: usedModel,
          modelLabel: MODEL_LABELS[usedModel] || usedModel,
          thinkingLevel: usedThinking,
          taskType: selected.taskType,
          reason: usedReason,
        },
      });
    } catch (err) {
      const formatted = formatGeminiError(err);
      res.status(formatted.status).json({ error: formatted.message });
    }
  });

  app.post("/api/flame/json", async (req, res) => {
    const body = req.body as {
      prompt?: string;
      image?: { mimeType: string; data: string };
      tier?: "auto" | "quick" | "default" | "complex" | "code" | "council";
    };

    if (!body?.prompt || typeof body.prompt !== "string") {
      res.status(400).json({ error: "Prompt is required." });
      return;
    }

    try {
      const ai = getAiClient();
      const parts: Part[] = [];
      if (body.image?.data && body.image?.mimeType) {
        parts.push({
          inlineData: {
            mimeType: body.image.mimeType,
            data: body.image.data,
          },
        });
      }
      parts.push({ text: body.prompt });

      const sel = selectModelAndThinking(body.tier ?? "quick");
      const targetModel = body.tier === "quick" || !body.tier ? FAST_MODEL : sel.model;
      const targetThinking =
        targetModel === FAST_MODEL ? ThinkingLevel.MINIMAL : sel.thinkingLevel;

      let response: GenerateContentResponse | undefined;
      let lastErr: unknown;
      for (let attempt = 0; attempt < 2; attempt++) {
        const ac = new AbortController();
        const timer = setTimeout(() => ac.abort(), 14000);
        try {
          response = await withTimeout(
            ai.models.generateContent({
              model: targetModel,
              contents: [{ role: "user", parts }],
              config: {
                responseMimeType: "application/json",
                thinkingConfig: { thinkingLevel: targetThinking },
                abortSignal: ac.signal,
              },
            }),
            14000
          );
          clearTimeout(timer);
          break;
        } catch (err) {
          clearTimeout(timer);
          ac.abort();
          lastErr = err;
          const status = getErrorStatus(err);
          if (
            targetModel !== FAST_MODEL &&
            (status === 429 || status === 503 || status === 404 || status === 504)
          ) {
            const ac2 = new AbortController();
            const t2 = setTimeout(() => ac2.abort(), 12000);
            try {
              response = await withTimeout(
                ai.models.generateContent({
                  model: FAST_MODEL,
                  contents: [{ role: "user", parts }],
                  config: {
                    responseMimeType: "application/json",
                    thinkingConfig: { thinkingLevel: ThinkingLevel.MINIMAL },
                    abortSignal: ac2.signal,
                  },
                }),
                12000
              );
              clearTimeout(t2);
              break;
            } catch (fallbackErr) {
              clearTimeout(t2);
              ac2.abort();
              throw fallbackErr;
            }
          }
          if ((status === 503 || status === 500 || status === 504) && attempt < 1) {
            await sleep(200);
            continue;
          }
          throw err;
        }
      }
      if (!response) throw lastErr;

      const raw = (response.text ?? "{}").trim();
      let parsed: unknown = {};
      try {
        parsed = JSON.parse(raw);
      } catch {
        const match = raw.match(/\{[\s\S]*\}/);
        if (match) {
          try {
            parsed = JSON.parse(match[0]);
          } catch {
            parsed = {};
          }
        }
      }
      res.json({ data: parsed });
    } catch (err) {
      const formatted = formatGeminiError(err);
      res.status(formatted.status).json({ error: formatted.message });
    }
  });

  // High-craft Studio Art / Vector / Procedural Canvas Generator (uses Gemini 4 Hydrogen)
  app.post("/api/opus/generate-art", async (req, res) => {
    const body = req.body as {
      prompt?: string;
      style?: string;
      aspectRatio?: "1:1" | "16:9" | "9:16" | "4:3" | "3:4";
      engine?: "svg" | "canvas";
    };

    if (!body?.prompt || !body.prompt.trim()) {
      res.status(400).json({ error: "Image prompt is required." });
      return;
    }

    const ratio = body.aspectRatio || "1:1";
    const dims: Record<string, { w: number; h: number }> = {
      "1:1": { w: 1024, h: 1024 },
      "16:9": { w: 1280, h: 720 },
      "9:16": { w: 720, h: 1280 },
      "4:3": { w: 1200, h: 900 },
      "3:4": { w: 900, h: 1200 },
    };
    const { w, h } = dims[ratio] || dims["1:1"];
    const style = body.style || "Studio Vector Illustration";
    const engine = body.engine || "svg";

    try {
      const ai = getAiClient();
      const system =
        engine === "canvas"
          ? `You are a master creative coder and digital painter. Output ONLY JSON {"title":"Short Title","drawScript":"..."} where drawScript is pure synchronous JavaScript body for a function draw(ctx, width, height) that paints an extraordinarily rich, layered, textured ${w}x${h} artwork on Canvas 2D matching style "${style}". Use rich multi-stop gradients, radial lighting, atmospheric glow, procedural textures/fbm noise, organic Bezier shapes, depth-of-field bokeh, shadows, and crisp highlights. Never use external URLs, fetch, DOM, or window.`
          : `You are a master vector illustrator. Output ONLY JSON {"title":"Short Title","svg":"<svg ...>...</svg>"} creating a studio-grade ${w}x${h} SVG (xmlns="http://www.w3.org/2000/svg" width="${w}" height="${h}" viewBox="0 0 ${w} ${h}") matching style "${style}". Include rich <defs> linearGradient/radialGradient/filter glow/clipPath, 4-plane depth, smooth Bezier curves, atmospheric lighting, and 70–150+ crafted shapes. Escape every & as &amp;. Zero scripts or external URLs.`;

      const response = await withTimeout(
        ai.models.generateContent({
          model: THINK_MODEL,
          contents: [
            {
              role: "user",
              parts: [{ text: `Create artwork: ${body.prompt.trim()}` }],
            },
          ],
          config: {
            systemInstruction: system,
            responseMimeType: "application/json",
            thinkingConfig: { thinkingLevel: ThinkingLevel.MEDIUM },
          },
        }),
        24000
      );

      const raw = (response.text ?? "{}").trim();
      const parsed = JSON.parse(raw) as {
        title?: string;
        svg?: string;
        drawScript?: string;
      };
      res.json({
        title: parsed.title || "opusAi Artwork",
        width: w,
        height: h,
        svg: parsed.svg || "",
        drawScript: parsed.drawScript || "",
      });
    } catch (err) {
      const formatted = formatGeminiError(err);
      res.status(formatted.status).json({ error: formatted.message });
    }
  });

  // Natural AI Speech (TTS) using free-tier gemini-3.8-flash-lite-tts
  app.post("/api/opus/tts", async (req, res) => {
    const body = req.body as { text?: string; voiceName?: string };
    const cleanText = (body?.text || "")
      .replace(/```[\s\S]*?```/g, " Code block omitted. ")
      .replace(/<(?:opus|flame)_(?:artifact|image_edit)[\s\S]*?<\/(?:opus|flame)_(?:artifact|image_edit)>/gi, " Interactive artifact ready on screen. ")
      .replace(/[*#_`]/g, "")
      .trim()
      .slice(0, 1800);

    if (!cleanText) {
      res.status(400).json({ error: "Text is required for speech." });
      return;
    }

    try {
      const ai = getAiClient();
      const response = await withTimeout(
        ai.models.generateContent({
          model: TTS_MODEL,
          contents: [
            {
              role: "user",
              parts: [
                {
                  text: cleanText,
                  speechMetadata: { style: "Warm, articulate, natural assistant voice" },
                },
              ],
            },
          ],
          config: {
            responseModalities: ["AUDIO"],
            speechConfig: {
              voiceConfig: {
                prebuiltVoiceConfig: { voiceName: body.voiceName || "Kore" },
              },
            },
          },
        }),
        20000
      );

      const base64Audio =
        response.candidates?.[0]?.content?.parts?.[0]?.inlineData?.data;
      if (!base64Audio) {
        res.status(502).json({ error: "No audio generated." });
        return;
      }
      res.json({ audioBase64: base64Audio, mimeType: "audio/wav" });
    } catch (err) {
      const formatted = formatGeminiError(err);
      res.status(formatted.status).json({ error: formatted.message });
    }
  });

  // Audio transcription using free-tier gemini-3.5-transcribe
  app.post("/api/opus/transcribe", async (req, res) => {
    const body = req.body as { mimeType?: string; data?: string };
    if (!body?.data || !body?.mimeType) {
      res.status(400).json({ error: "Audio data and mimeType are required." });
      return;
    }
    try {
      const ai = getAiClient();
      const response = await withTimeout(
        ai.models.generateContent({
          model: TRANSCRIBE_MODEL,
          contents: {
            parts: [
              { inlineData: { mimeType: body.mimeType, data: body.data } },
              { text: "Transcribe this audio accurately with proper punctuation." },
            ],
          },
        }),
        20000
      );
      res.json({ text: (response.text || "").trim() });
    } catch (err) {
      const formatted = formatGeminiError(err);
      res.status(formatted.status).json({ error: formatted.message });
    }
  });

  // Multi-Model Collaboration & Comparison Council (SSE)
  app.post("/api/opus/collaborate", async (req, res) => {
    const body = req.body as {
      systemInstruction?: string;
      contents?: IncomingMessage[];
      mode?: string;
      webSearch?: boolean;
      userContext?: RequestUserContext;
    };

    if (!Array.isArray(body?.contents) || body.contents.length === 0) {
      res.status(400).json({ error: "Conversation contents are required." });
      return;
    }

    const lastCouncilText = body.contents[body.contents.length - 1]?.parts?.map((p) => p.text || "").join(" ") || "";
    if (containsInappropriateLanguage(lastCouncilText)) {
      res.setHeader("Content-Type", "text/event-stream; charset=utf-8");
      res.write(`data: ${JSON.stringify({ endedChat: true, text: ENDED_CHAT_KIND_NOTICE, sources: [], elapsedMs: 10, modelMeta: { model: "moderation", modelLabel: "opusAi Kindness Guard", thinkingLevel: 0, taskType: "Chat Ended", reason: "Inappropriate language" } })}\n\n`);
      res.end();
      return;
    }

    res.setHeader("Content-Type", "text/event-stream; charset=utf-8");
    res.setHeader("Cache-Control", "no-cache, no-transform");
    res.setHeader("Connection", "keep-alive");
    res.setHeader("X-Accel-Buffering", "no");
    res.socket?.setNoDelay?.(true);
    res.flushHeaders?.();

    let closed = false;
    const activeAborts = new Set<AbortController>();
    res.on("close", () => {
      if (!res.writableEnded) {
        closed = true;
        for (const ac of activeAborts) {
          ac.abort();
        }
      }
    });

    res.write(": connected\n\n");
    const keepalive = setInterval(() => {
      if (!closed && !res.writableEnded) {
        res.write(": keepalive\n\n");
      }
    }, 1500);

    const sendEvent = (payload: Record<string, unknown>) => {
      if (!closed && !res.writableEnded) {
        res.write(`data: ${JSON.stringify(payload)}\n\n`);
      }
    };

    const emitStep = (
      id: string,
      label: string,
      status: "running" | "done",
      detail?: string
    ) => {
      sendEvent({ type: "step", step: { id, label, status, detail } });
    };

    const startTime = Date.now();

    try {
      const ai = getAiClient();
      const contents = toGeminiContents(body.contents);
      const { lastText, urls } = getLastMessageSignals(body.contents);
      const useWeb = needsLiveWebData(lastText, Boolean(body.webSearch));
      const councilIsHardwareOs = isHardwareOrOsTask(lastText, body.contents);
      const councilIsCoding = isCodingTask(body.mode, lastText, "code", body.contents) || councilIsHardwareOs;
      const councilIsBuild = isBuildTask(body.mode, lastText, "code");
      const councilIsUi = councilIsBuild || isFrontendOrUiTask(lastText, body.contents);
      const reqAgeCouncil =
        typeof body.userContext?.age === "number" && Number.isFinite(body.userContext.age)
          ? body.userContext.age
          : calculateAgeFromBirthday(body.userContext?.birthday);
      const ageDirectiveCouncil = getAgeCommunicationDirective(reqAgeCouncil);
      const councilBaseSys = [
        KIND_PLAIN_ENGLISH_PROTOCOL,
        body.systemInstruction?.trim() || "",
        body.mode === "iqbal" ? IQBAL_ADVANCED_TECH_PROTOCOL : "",
        councilIsCoding ? CLAUDE_CODING_SKILL_PROTOCOL : "",
        councilIsHardwareOs || body.mode === "iqbal" ? HARDWARE_OS_PROTOCOL : "",
        councilIsBuild ? ARTIFACT_RULES : "",
        ageDirectiveCouncil && !body.systemInstruction?.includes("AGE-MATCHED COMMUNICATION")
          ? ageDirectiveCouncil
          : "",
        councilIsUi ? LIQUID_GLASS_BUILD_PROTOCOL : "",
      ]
        .filter(Boolean)
        .join("\n\n");
      const tools = buildToolsList(useWeb, urls);

      emitStep(
        "council-route",
        "Assembling opusAi Model Council",
        "done",
        "opusAi Architect (Gemini 4 Flash) + opusAi Verifier (Flash Lite)"
      );
      emitStep(
        "council-drafts",
        "Drafting independent solutions in parallel",
        "running",
        "2 models solving independently"
      );

      const runSpecialist = async (params: {
        id: string;
        role: string;
        model: string;
        thinking: ThinkingLevel;
        directive: string;
        allowFallback: boolean;
      }) => {
        const t0 = Date.now();
        const ac = new AbortController();
        activeAborts.add(ac);
        const timeoutMs = params.model === THINK_MODEL ? 24000 : 16000;
        const timer = setTimeout(() => ac.abort(), timeoutMs);
        try {
          const response = await withTimeout(
            ai.models.generateContent({
              model: params.model,
              contents,
              config: {
                systemInstruction: `${councilBaseSys}\n\nCOLLABORATION ROLE\n${params.directive}`.trim(),
                thinkingConfig: { thinkingLevel: params.thinking },
                tools,
                abortSignal: ac.signal,
              },
            }),
            timeoutMs
          );
          clearTimeout(timer);
          activeAborts.delete(ac);
          return {
            id: params.id,
            role: params.role,
            modelLabel: MODEL_LABELS[params.model] || params.model,
            thinkingLevel: params.thinking,
            content: (response.text || "").trim(),
            elapsedMs: Date.now() - t0,
            response,
          };
        } catch (err) {
          clearTimeout(timer);
          activeAborts.delete(ac);
          ac.abort();
          if (params.allowFallback && params.model !== FAST_MODEL && !closed) {
            const ac2 = new AbortController();
            activeAborts.add(ac2);
            const t2 = setTimeout(() => ac2.abort(), 16000);
            try {
              const fb = await withTimeout(
                ai.models.generateContent({
                  model: FAST_MODEL,
                  contents,
                  config: {
                    systemInstruction: `${councilBaseSys}\n\nCOLLABORATION ROLE\n${params.directive}`.trim(),
                    thinkingConfig: { thinkingLevel: ThinkingLevel.HIGH },
                    tools: buildToolsList(useWeb, []),
                    abortSignal: ac2.signal,
                  },
                }),
                16000
              );
              clearTimeout(t2);
              activeAborts.delete(ac2);
              return {
                id: params.id,
                role: params.role,
                modelLabel: `${MODEL_LABELS[FAST_MODEL]} (Fallback)`,
                thinkingLevel: ThinkingLevel.HIGH,
                content: (fb.text || "").trim(),
                elapsedMs: Date.now() - t0,
                response: fb,
              };
            } catch (fbErr) {
              clearTimeout(t2);
              activeAborts.delete(ac2);
              ac2.abort();
              throw fbErr;
            }
          }
          throw err;
        }
      };

      const [resA, resB] = await Promise.allSettled([
        runSpecialist({
          id: "architect",
          role: "opusAi Architect",
          model: THINK_MODEL,
          thinking: ThinkingLevel.HIGH,
          directive:
            "You are Specialist 1 (opusAi Architect). Produce a thorough, first-principles, complete answer prioritizing architectural soundness, edge-case safety, and clarity.",
          allowFallback: true,
        }),
        runSpecialist({
          id: "verifier",
          role: "opusAi Verifier",
          model: FAST_MODEL,
          thinking: ThinkingLevel.MEDIUM,
          directive:
            "You are Specialist 2 (opusAi Verifier). Independently solve the request concisely AND proactively list potential blind spots, hidden edge cases, bugs, or alternative approaches worth checking.",
          allowFallback: true,
        }),
      ]);

      if (closed) return;

      const perspectives: Array<{
        id: string;
        role: string;
        modelLabel: string;
        thinkingLevel: string;
        content: string;
        elapsedMs?: number;
      }> = [];

      const seenUris = new Set<string>();
      const sources: Array<{ title: string; uri: string }> = [];

      if (resA.status === "fulfilled" && resA.value.content) {
        perspectives.push({
          id: resA.value.id,
          role: resA.value.role,
          modelLabel: resA.value.modelLabel,
          thinkingLevel: resA.value.thinkingLevel,
          content: resA.value.content,
          elapsedMs: resA.value.elapsedMs,
        });
        extractSources(resA.value.response, seenUris, sources);
      }
      if (resB.status === "fulfilled" && resB.value.content) {
        perspectives.push({
          id: resB.value.id,
          role: resB.value.role,
          modelLabel: resB.value.modelLabel,
          thinkingLevel: resB.value.thinkingLevel,
          content: resB.value.content,
          elapsedMs: resB.value.elapsedMs,
        });
        extractSources(resB.value.response, seenUris, sources);
      }

      if (perspectives.length === 0) {
        const firstErr =
          resA.status === "rejected"
            ? resA.reason
            : resB.status === "rejected"
            ? resB.reason
            : new Error("Both specialist models failed to produce a draft.");
        throw firstErr;
      }

      emitStep(
        "council-drafts",
        "Drafting independent solutions in parallel",
        "done",
        `${perspectives.length} independent answer${perspectives.length > 1 ? "s" : ""} ready`
      );
      sendEvent({ type: "perspectives", perspectives });

      emitStep(
        "council-synth",
        "Comparing models & synthesizing best answer",
        "running",
        "Cross-checking accuracy & edge cases"
      );

      const userLastText =
        body.contents[body.contents.length - 1]?.parts
          ?.map((p) => p.text || "")
          .join("\n")
          .trim() || "(see conversation)";

      const synthPrompt = `You are the Opus Council Lead Synthesizer. Two independent AI specialists answered the user's request. Compare their solutions critically, catch any errors, subtle bugs, or omissions in either draft, combine their strongest insights, and produce ONE definitive, cohesive, superior final response for the user.

Start with a brief, crisp **Model Comparison** section (2–4 bullet points summarizing where the models agreed and what improvements or edge-case fixes were merged), followed by the complete, polished final answer (preserving any required <opus_artifact>, \`\`\`svg, <opus_image_edit>, or runnable code + tests cleanly).

USER REQUEST:
${userLastText.slice(0, 6000)}

${perspectives
  .map(
    (p, idx) =>
      `--- MODEL ${idx + 1}: ${p.role} (${p.modelLabel} · ${p.thinkingLevel}) ---\n${p.content.slice(0, 14000)}`
  )
  .join("\n\n")}`;

      let synthModel = THINK_MODEL;
      let synthThinking = ThinkingLevel.HIGH;
      let totalChars = 0;

      const streamSynth = async (
        targetModel: string,
        thinking: ThinkingLevel,
        includeThoughts: boolean
      ) => {
        const synthAc = new AbortController();
        activeAborts.add(synthAc);
        const synthTimeout = 28000;
        const synthTimer = setTimeout(() => synthAc.abort(), synthTimeout);
        try {
          const stream = await withTimeout(
            ai.models.generateContentStream({
              model: targetModel,
              contents: [{ role: "user", parts: [{ text: synthPrompt }] }],
              config: {
                systemInstruction: body.systemInstruction || undefined,
                ...(targetModel === THINK_MODEL ? { maxOutputTokens: 65536 } : {}),
                thinkingConfig: includeThoughts
                  ? { thinkingLevel: thinking, includeThoughts: true }
                  : { thinkingLevel: thinking },
                abortSignal: synthAc.signal,
              },
            }),
            synthTimeout
          );

          sendEvent({
            type: "meta",
            model: targetModel,
            modelLabel: "opusAi Council · Hydrogen + Flash Lite",
            thinkingLevel: thinking,
            taskType: "Multi-Model Synthesis",
            reason: "Compared independent drafts from Hydrogen & Flash Lite and synthesized the verified result",
          });

          for await (const chunk of stream) {
            if (closed) break;
            clearTimeout(synthTimer);
            const { thoughtText, answerText } = extractChunkParts(chunk);
            if (thoughtText) {
              sendEvent({ type: "thought", text: thoughtText });
            }
            if (answerText) {
              totalChars += answerText.length;
              sendEvent({ type: "delta", text: answerText });
            }
          }
        } finally {
          clearTimeout(synthTimer);
          activeAborts.delete(synthAc);
        }
      };

      try {
        await streamSynth(THINK_MODEL, ThinkingLevel.HIGH, true);
      } catch (err) {
        if (closed) return;
        const status = getErrorStatus(err);
        if (totalChars === 0) {
          try {
            if (status === 400) {
              await streamSynth(THINK_MODEL, ThinkingLevel.HIGH, false);
            } else {
              synthModel = FAST_MODEL;
              synthThinking = ThinkingLevel.HIGH;
              await streamSynth(FAST_MODEL, ThinkingLevel.HIGH, false);
            }
          } catch {
            if (!closed && totalChars === 0 && perspectives.length > 0) {
              sendEvent({ type: "delta", text: perspectives[0].content });
              totalChars = perspectives[0].content.length;
            }
          }
        }
      }

      if (!closed && totalChars === 0) {
        const fallbackText = perspectives[0].content;
        sendEvent({ type: "delta", text: fallbackText });
      }

      if (!closed && sources.length > 0) {
        sendEvent({ type: "sources", sources });
      }

      const elapsedMs = Date.now() - startTime;
      emitStep(
        "council-synth",
        "Comparing models & synthesizing final answer",
        "done",
        `${(elapsedMs / 1000).toFixed(1)}s total`
      );
      sendEvent({ type: "done", elapsedMs });
    } catch (err) {
      const formatted = formatGeminiError(err);
      sendEvent({
        type: "error",
        status: formatted.status,
        message: formatted.message,
      });
    } finally {
      clearInterval(keepalive);
      for (const ac of activeAborts) {
        ac.abort();
      }
      if (!closed && !res.writableEnded) {
        res.end();
      }
    }
  });

  // Upload MP4/video via stream to temp file -> Gemini Files API (supports up to 2 GB)
  app.post("/api/opus/upload-video", async (req, res) => {
    const rawName = String(req.headers["x-file-name"] || "video.mp4");
    const displayName = decodeURIComponent(rawName).slice(0, 120) || "video.mp4";
    const mimeTypeHeader = String(req.headers["content-type"] || "video/mp4")
      .split(";")[0]
      .trim();
    const mimeType = mimeTypeHeader.startsWith("video/") ? mimeTypeHeader : "video/mp4";
    const ext = path.extname(displayName) || ".mp4";
    const tmpPath = path.join(
      os.tmpdir(),
      `opus-vid-${Date.now()}-${Math.random().toString(36).slice(2, 8)}${ext}`
    );

    const maxBytes = 2 * 1024 * 1024 * 1024;
    let receivedBytes = 0;

    try {
      const ai = getAiClient();

      await new Promise<void>((resolve, reject) => {
        const writeStream = fs.createWriteStream(tmpPath);
        let aborted = false;

        req.on("data", (chunk: Buffer) => {
          receivedBytes += chunk.length;
          if (receivedBytes > maxBytes && !aborted) {
            aborted = true;
            writeStream.destroy();
            req.destroy();
            const err = new Error("Video exceeds the 2 GB Gemini Files API limit.") as Error & {
              status?: number;
            };
            err.status = 413;
            reject(err);
          }
        });
        req.on("error", (err) => {
          writeStream.destroy();
          reject(err);
        });
        writeStream.on("error", reject);
        writeStream.on("finish", resolve);
        req.pipe(writeStream);
      });

      if (receivedBytes === 0) {
        res.status(400).json({ error: "Uploaded video file is empty." });
        return;
      }

      let uploaded = await ai.files.upload({
        file: tmpPath,
        config: { mimeType, displayName },
      });

      const pollStart = Date.now();
      while (uploaded.state === "PROCESSING") {
        if (Date.now() - pollStart > 180000) {
          throw Object.assign(
            new Error("Video processing timed out in Gemini Files API."),
            { status: 504 }
          );
        }
        await sleep(2000);
        uploaded = await ai.files.get({ name: uploaded.name || "" });
      }

      if (uploaded.state === "FAILED" || !uploaded.uri) {
        throw new Error("Gemini Files API could not process this video file.");
      }

      res.json({
        fileUri: uploaded.uri,
        fileName: uploaded.name,
        mimeType: uploaded.mimeType || mimeType,
        displayName,
        sizeBytes: receivedBytes,
      });
    } catch (err) {
      const formatted = formatGeminiError(err);
      res.status(formatted.status).json({ error: formatted.message });
    } finally {
      fs.promises.unlink(tmpPath).catch(() => undefined);
    }
  });

  // Start Veo / Gemini Omni Flash MP4 generation via Interactions API (background + poll)
  app.post("/api/opus/generate-video", async (req, res) => {
    const body = req.body as {
      prompt?: string;
      aspectRatio?: "16:9" | "9:16";
      duration?: string;
      image?: { data: string; mimeType: string };
    };

    const prompt = (body?.prompt || "").trim();
    if (!prompt) {
      res.status(400).json({ error: "A prompt is required to generate a video." });
      return;
    }

    try {
      const ai = getAiClient();
      const input =
        body.image?.data && body.image?.mimeType
          ? [
              {
                type: "image" as const,
                mime_type: body.image.mimeType,
                data: body.image.data,
              },
              {
                type: "text" as const,
                text: prompt,
              },
            ]
          : prompt;

      const interaction = await ai.interactions.create({
        model: "gemini-omni-1.2-flash",
        input,
        background: true,
        store: true,
        response_format: {
          type: "video",
          aspect_ratio: body.aspectRatio === "9:16" ? "9:16" : "16:9",
          duration: body.duration || "8s",
          resolution: "720p",
        },
      });

      res.json({
        interactionId: interaction.id,
        status: interaction.status || "in_progress",
      });
    } catch (err) {
      const classified = classifyVideoError(err);
      res.status(classified.status).json({
        error: classified.message,
        errorType: classified.errorType,
      });
    }
  });

  // Poll Veo / Omni Flash background interaction status
  app.get("/api/opus/video-status/:id", async (req, res) => {
    const id = String(req.params.id || "").trim();
    if (!id) {
      res.status(400).json({ error: "Interaction ID is required." });
      return;
    }

    try {
      const ai = getAiClient();
      const interaction = await ai.interactions.get(id);
      const status = interaction.status || "in_progress";

      if (status === "completed") {
        let videoBuffer: Buffer | null = null;
        let mimeType = "video/mp4";

        const outVid = interaction.output_video as
          | { data?: string; uri?: string; mime_type?: string }
          | null
          | undefined;

        if (outVid?.mime_type) mimeType = outVid.mime_type;

        if (outVid?.data) {
          videoBuffer = Buffer.from(outVid.data, "base64");
        } else if (outVid?.uri) {
          const apiKey = process.env.GEMINI_API_KEY?.trim() || "";
          const dlRes = await fetch(outVid.uri, {
            headers: {
              "x-goog-api-key": apiKey,
              "User-Agent": "aistudio-build",
            },
          });
          if (!dlRes.ok) {
            throw new Error(`Failed to fetch generated video (${dlRes.status}).`);
          }
          const arr = await dlRes.arrayBuffer();
          videoBuffer = Buffer.from(arr);
        }

        if (!videoBuffer || videoBuffer.length === 0) {
          res.status(502).json({
            status: "failed",
            errorType: "generic",
            error: "Video generation finished without playable MP4 data.",
          });
          return;
        }

        storeCachedVideo(id, videoBuffer, mimeType);
        res.json({
          status: "completed",
          mimeType,
          videoUrl: `/api/opus/video-file/${encodeURIComponent(id)}`,
        });
        return;
      }

      if (status === "failed" || status === "cancelled") {
        const rawErr = (
          interaction as unknown as { error?: { message?: string } | string }
        ).error;
        const msg =
          typeof rawErr === "string"
            ? rawErr
            : rawErr?.message || "Video generation failed.";
        const classified = classifyVideoError(new Error(msg));
        res.json({
          status: "failed",
          error: classified.message,
          errorType: classified.errorType,
        });
        return;
      }

      res.json({ status });
    } catch (err) {
      const classified = classifyVideoError(err);
      res.status(classified.status).json({
        status: "failed",
        error: classified.message,
        errorType: classified.errorType,
      });
    }
  });

  // Serve generated MP4 video bytes with Range support (keeps API key strictly server-side)
  app.get("/api/opus/video-file/:id", (req, res) => {
    const id = String(req.params.id || "").trim();
    const entry = generatedVideoCache.get(id);
    if (!entry) {
      res.status(404).json({ error: "Generated video expired or not found." });
      return;
    }

    const total = entry.buffer.length;
    res.setHeader("Content-Type", entry.mimeType || "video/mp4");
    res.setHeader("Accept-Ranges", "bytes");
    if (req.query.download === "1") {
      res.setHeader("Content-Disposition", 'attachment; filename="opus-video.mp4"');
    }

    const range = req.headers.range;
    if (range) {
      const match = range.match(/bytes=(\d+)-(\d*)/);
      if (match) {
        const start = Number(match[1]);
        const end = match[2] ? Math.min(total - 1, Number(match[2])) : total - 1;
        if (start >= total || end < start) {
          res.status(416).setHeader("Content-Range", `bytes */${total}`).end();
          return;
        }
        res.status(206);
        res.setHeader("Content-Range", `bytes ${start}-${end}/${total}`);
        res.setHeader("Content-Length", String(end - start + 1));
        res.end(entry.buffer.subarray(start, end + 1));
        return;
      }
    }

    res.setHeader("Content-Length", String(total));
    res.end(entry.buffer);
  });

  // Transpile & statically syntax-check TypeScript/TSX/JavaScript/JSX cleanly using esbuild (no user code executed on server)
  app.post("/api/opus/check-code", async (req, res) => {
    const body = req.body as { code?: string; lang?: string };
    const code = typeof body?.code === "string" ? body.code : "";
    const lang = (typeof body?.lang === "string" ? body.lang : "ts").toLowerCase().trim();

    if (!code.trim()) {
      res.status(400).json({ ok: false, error: "Code is required." });
      return;
    }
    if (code.length > 250000) {
      res.status(413).json({ ok: false, error: "Code snippet is too large (max 250 KB)." });
      return;
    }

    const loader =
      lang === "tsx"
        ? "tsx"
        : lang === "jsx"
        ? "jsx"
        : lang === "ts" || lang === "typescript"
        ? "ts"
        : "js";

    try {
      const { transform } = await import("esbuild");
      const result = await transform(code, {
        loader,
        format: "cjs",
        target: "es2022",
        sourcemap: false,
      });

      res.json({
        ok: true,
        loader,
        js: result.code,
        warnings: result.warnings.map((w) => ({
          line: w.location?.line,
          column: w.location?.column,
          text: w.text,
        })),
      });
    } catch (err) {
      const e = err as {
        message?: string;
        errors?: Array<{
          text?: string;
          location?: { line?: number; column?: number; lineText?: string };
        }>;
      };
      const firstErr = e?.errors?.[0];
      const linePrefix = firstErr?.location?.line
        ? `Line ${firstErr.location.line}:${(firstErr.location.column ?? 0) + 1} — `
        : "";
      const message = firstErr?.text
        ? `${linePrefix}${firstErr.text}${firstErr.location?.lineText ? `\n> ${firstErr.location.lineText}` : ""}`
        : e?.message || "Syntax error in code.";

      res.json({
        ok: false,
        loader,
        error: message,
        diagnostics: (e?.errors || []).map((d) => ({
          line: d.location?.line,
          column: d.location?.column,
          text: d.text || "Syntax error",
          lineText: d.location?.lineText,
        })),
      });
    }
  });

  // Execute Python code safely in Gemini's isolated cloud Python sandbox (zero local execution)
  app.post("/api/opus/run-python", async (req, res) => {
    const body = req.body as { code?: string };
    const code = typeof body?.code === "string" ? body.code : "";
    if (!code.trim()) {
      res.status(400).json({ ok: false, error: "Python code is required." });
      return;
    }
    if (code.length > 60000) {
      res.status(413).json({ ok: false, error: "Python script exceeds 60 KB limit." });
      return;
    }

    const start = Date.now();
    try {
      const ai = getAiClient();

      const executeOnce = async () => {
        return await withTimeout(
          ai.models.generateContent({
            model: THINK_MODEL,
            contents: [
              {
                role: "user",
                parts: [
                  {
                    text: `Execute the exact Python code below in your Python code execution sandbox and return its exact output/errors without modifying the logic.\n\n\`\`\`python\n${code}\n\`\`\``,
                  },
                ],
              },
            ],
            config: {
              systemInstruction:
                "You are a Python execution runner. Immediately run the provided Python code using the codeExecution tool, then briefly confirm whether execution succeeded or summarize any exception.",
              thinkingConfig: { thinkingLevel: ThinkingLevel.LOW },
              tools: [{ codeExecution: {} }],
            },
          }),
          38000,
          "Python sandbox execution timed out after 38 seconds."
        );
      };

      let response: GenerateContentResponse;
      try {
        response = await executeOnce();
      } catch (firstErr) {
        const status = getErrorStatus(firstErr);
        if (status === 503 || status === 429) {
          await sleep(1500);
          response = await executeOnce();
        } else {
          throw firstErr;
        }
      }

      const parts = extractChunkParts(response);
      const resultChunk = parts.codeExecs.find((c) => c.kind === "result");
      const codeChunk = parts.codeExecs.find((c) => c.kind === "code");
      const outcome = resultChunk?.outcome || "OUTCOME_OK";
      const output =
        resultChunk?.output ||
        parts.answerText.trim() ||
        "(Python executed with no stdout output)";

      res.json({
        ok: outcome === "OUTCOME_OK",
        outcome,
        output,
        executedCode: codeChunk?.code || code,
        summary: parts.answerText.trim(),
        durationMs: Date.now() - start,
      });
    } catch (err) {
      const formatted = formatGeminiError(err);
      res.status(formatted.status).json({
        ok: false,
        error: formatted.message,
        durationMs: Date.now() - start,
      });
    }
  });

  registerExternalAppRoutes(app);

  app.use(
    (
      err: { status?: number; type?: string; message?: string },
      _req: express.Request,
      res: express.Response,
      next: express.NextFunction
    ) => {
      if (err?.type === "entity.too.large") {
        res.status(413).json({
          error: "Attachment or message payload is too large (max 25 MB).",
        });
        return;
      }
      if (err) {
        res.status(err.status || 400).json({
          error: err.message || "Invalid request.",
        });
        return;
      }
      next();
    }
  );

  if (process.env.NODE_ENV !== "production") {
    app.get("/@vite/client", (_req, res) => {
      res.type("application/javascript").send(`
const sheetsMap = new Map();
export function updateStyle(id, content) {
  let style = sheetsMap.get(id);
  if (!style) {
    style = document.createElement('style');
    style.setAttribute('type', 'text/css');
    style.setAttribute('data-vite-dev-id', id);
    style.textContent = content;
    document.head.appendChild(style);
    sheetsMap.set(id, style);
  } else {
    style.textContent = content;
  }
}
export function removeStyle(id) {
  const style = sheetsMap.get(id);
  if (style) {
    document.head.removeChild(style);
    sheetsMap.delete(id);
  }
}
export function injectQuery(url) {
  return url;
}
export function createHotContext() {
  return {
    data: {},
    accept() {},
    dispose() {},
    prune() {},
    decline() {},
    invalidate() {},
    on() {},
    off() {},
    send() {}
  };
}
export class ErrorOverlay {}
`);
    });
    const { createServer: createViteServer } = await import("vite");
    const vite = await createViteServer({
      server: { middlewareMode: true, hmr: false, ws: false },
      appType: "spa",
    });
    app.use(vite.middlewares);
  } else {
    const distDir = path.resolve(__dirname, "dist");
    if (fs.existsSync(distDir)) {
      app.use(express.static(distDir));
      app.get("*", (req, res) => {
        if (req.path.startsWith("/api/")) {
          res.status(404).json({ error: "API route not found." });
          return;
        }
        res.sendFile(path.join(distDir, "index.html"));
      });
    }
  }

  app.listen(PORT, "0.0.0.0", () => {
    console.log(`opusAi server listening on http://localhost:${PORT}`);
  });
}

startServer().catch((err) => {
  console.error("Failed to start server:", err);
  process.exit(1);
});

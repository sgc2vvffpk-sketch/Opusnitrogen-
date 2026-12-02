export type FlameMode =
  | "auto"
  | "build"
  | "code"
  | "write"
  | "review"
  | "image"
  | "video"
  | "iqbal";
export type FlameTier = "auto" | "quick" | "default" | "complex" | "code" | "council";
export type EffortLevel = "low" | "medium" | "high" | "max";
export type SidebarSection = "chats" | "projects" | "code" | "opusCode" | "artifacts";

export interface UserProfile {
  ownerId: string;
  fullName: string;
  nickname: string;
  email: string;
  birthday?: string;
  photoUrl?: string;
  instructions: string;
  holdActive?: boolean;
  holdStartedAtMs?: number;
  holdUntilMs?: number;
  holdReason?: string;
}

export interface GroundingSource {
  title: string;
  uri: string;
}

export interface ExecutionStep {
  id: string;
  label: string;
  status: "running" | "done";
  detail?: string;
}

export interface ModelSelectionMeta {
  model: string;
  modelLabel: string;
  thinkingLevel: string;
  taskType: string;
  reason: string;
}

export interface CollaborationPerspective {
  id: string;
  role: string;
  modelLabel: string;
  thinkingLevel: string;
  content: string;
  elapsedMs?: number;
}

export interface CodeExecutionBlock {
  id: string;
  language: string;
  code: string;
  outcome?: string;
  output?: string;
}

export interface GeneratedVideoData {
  status: "generating" | "completed" | "failed";
  interactionId?: string;
  prompt: string;
  aspectRatio?: "16:9" | "9:16";
  duration?: string;
  videoUrl?: string;
  mimeType?: string;
  error?: string;
  errorType?: "quota" | "safety" | "timeout" | "auth" | "generic";
  statusMessage?: string;
}

export interface AttachedFile {
  name: string;
  mimeType?: string;
  text?: string;
  base64?: string;
  fileUri?: string;
  geminiFileName?: string;
  videoUrl?: string;
  sizeBytes?: number;
}

export interface ProjectContextFile {
  id: string;
  name: string;
  mimeType: string;
  text: string;
  addedAt: number;
}

export interface ProjectWorkspace {
  id: string;
  name: string;
  description: string;
  instructions: string;
  files: ProjectContextFile[];
  updatedAt: number;
}

export interface ChatMessage {
  id: string;
  role: "user" | "assistant";
  text: string;
  img?: string;
  imgMime?: string;
  hasImg?: boolean;
  images?: Array<{ url: string; mimeType: string }>;
  file?: AttachedFile;
  files?: AttachedFile[];
  sources?: GroundingSource[];
  modelMeta?: ModelSelectionMeta;
  steps?: ExecutionStep[];
  thoughts?: string;
  codeExecutions?: CodeExecutionBlock[];
  generatedVideo?: GeneratedVideoData;
  elapsedMs?: number;
  needsGmailConnect?: {
    originalPrompt: string;
    reason?: string;
  };
  needsAppConnect?: {
    provider: "google" | "microsoft" | "apple";
    originalPrompt: string;
    reason?: string;
    appsLabel?: string;
  };
  collaboration?: {
    perspectives: CollaborationPerspective[];
  };
}

export interface ChatSession {
  id: string;
  title: string;
  msgs: ChatMessage[];
  projectId?: string;
  pinned?: boolean;
  updatedAt?: number;
  temporary?: boolean;
  ended?: boolean;
  endedReason?: string;
  endedAt?: number;
}

export interface FlameState {
  mode: FlameMode;
  tier: 0 | 1 | 2 | 3 | 4 | 5;
  effort: EffortLevel;
  userEmail: string;
  brain: string;
  lessons: string[];
  learned: string[];
  learn: boolean;
  web: boolean;
  projects: ProjectWorkspace[];
  curProject: string;
  chats: ChatSession[];
  cur: string;
  n: number;
}

export interface PendingAttachment {
  id?: string;
  file?: AttachedFile;
  url?: string;
  mimeType?: string;
  base64?: string;
  videoUrl?: string;
  uploadProgress?: number;
  uploadPhase?: "uploading" | "processing" | "ready" | "error";
  uploadError?: string;
}

export interface PhotoFilters {
  brightness: number;
  contrast: number;
  saturate: number;
  hue: number;
  blur: number;
  grayscale: number;
  sepia: number;
  warmth: number;
  vignette: number;
  invert: number;
}

export type CropPreset = "orig" | "1:1" | "4:5" | "3:4" | "3:2" | "16:9" | "9:16";

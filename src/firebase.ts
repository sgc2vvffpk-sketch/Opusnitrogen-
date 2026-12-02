import { initializeApp } from "firebase/app";
import {
  getAuth,
  GoogleAuthProvider,
  linkWithPopup,
  onAuthStateChanged,
  OAuthProvider,
  signInWithPopup,
  signOut,
  type User,
} from "firebase/auth";
import {
  collection,
  deleteDoc,
  doc,
  getDoc,
  getDocFromServer,
  getDocs,
  getFirestore,
  orderBy,
  query,
  serverTimestamp,
  setDoc,
  where,
  writeBatch,
} from "firebase/firestore";
import firebaseConfig from "../firebase-applet-config.json";
import { DEFAULT_BRAIN } from "./flame/constants";
import type {
  ChatMessage,
  ChatSession,
  EffortLevel,
  FlameMode,
  ProjectWorkspace,
  UserProfile,
} from "./flame/types";

export const SCOPES = [
  "https://www.googleapis.com/auth/gmail.readonly",
  "https://www.googleapis.com/auth/drive.readonly",
  "https://www.googleapis.com/auth/calendar.readonly",
  "https://www.googleapis.com/auth/documents.readonly",
  "https://www.googleapis.com/auth/spreadsheets.readonly",
  "https://www.googleapis.com/auth/presentations.readonly",
  "https://www.googleapis.com/auth/tasks.readonly",
  "https://www.googleapis.com/auth/contacts.readonly",
  "https://www.googleapis.com/auth/forms.body.readonly",
  "https://www.googleapis.com/auth/forms.responses.readonly",
  "https://www.googleapis.com/auth/meetings.space.readonly",
  "https://www.googleapis.com/auth/classroom.courses.readonly",
  "https://www.googleapis.com/auth/classroom.coursework.me.readonly",
] as const;

const app = initializeApp(firebaseConfig);
export const auth = getAuth(app);
const firestoreDatabaseId = (
  firebaseConfig as { firestoreDatabaseId?: string }
).firestoreDatabaseId;
export const db = firestoreDatabaseId
  ? getFirestore(app, firestoreDatabaseId)
  : getFirestore(app);

// Clean Google Auth provider for instant, unblocked app sign-in
export const googleProvider = new GoogleAuthProvider();
googleProvider.setCustomParameters({ prompt: "select_account" });

// Google Workspace providers for accessing Gmail, Drive, Calendar, Docs, etc.
export const workspaceProvider = new GoogleAuthProvider();
SCOPES.forEach((scope) => workspaceProvider.addScope(scope));
workspaceProvider.setCustomParameters({ prompt: "consent select_account" });

export const appleProvider = new OAuthProvider("apple.com");
appleProvider.addScope("email");
appleProvider.addScope("name");
appleProvider.setCustomParameters({ locale: "en" });

// Strictly in-memory OAuth access token cache (never persisted to localStorage/sessionStorage)
let cachedGmailAccessToken: string | null = null;
let cachedGmailTokenExpiresAt = 0;
const gmailTokenListeners = new Set<(connected: boolean) => void>();

function notifyGmailTokenListeners(): void {
  const connected = Boolean(getGmailAccessToken());
  gmailTokenListeners.forEach((listener) => listener(connected));
}

export function setGmailAccessToken(token: string | null): void {
  const clean = token?.trim() || null;
  cachedGmailAccessToken = clean;
  cachedGmailTokenExpiresAt = clean ? Date.now() + 50 * 60 * 1000 : 0;
  notifyGmailTokenListeners();
}

export function getGmailAccessToken(): string | null {
  if (!cachedGmailAccessToken) return null;
  if (cachedGmailTokenExpiresAt && Date.now() > cachedGmailTokenExpiresAt) {
    cachedGmailAccessToken = null;
    cachedGmailTokenExpiresAt = 0;
    return null;
  }
  return cachedGmailAccessToken;
}

export function clearGmailAccessToken(): void {
  setGmailAccessToken(null);
}

export function subscribeGmailToken(
  listener: (connected: boolean) => void
): () => void {
  gmailTokenListeners.add(listener);
  listener(Boolean(getGmailAccessToken()));
  return () => {
    gmailTokenListeners.delete(listener);
  };
}

onAuthStateChanged(auth, (user) => {
  if (!user) {
    clearGmailAccessToken();
  }
});

export enum OperationType {
  CREATE = "create",
  UPDATE = "update",
  DELETE = "delete",
  LIST = "list",
  GET = "get",
  WRITE = "write",
}

export interface FirestoreErrorInfo {
  error: string;
  operationType: OperationType;
  path: string | null;
  authInfo: {
    userId?: string | null;
    email?: string | null;
    emailVerified?: boolean | null;
    isAnonymous?: boolean | null;
    tenantId?: string | null;
    providerInfo?: {
      providerId?: string | null;
      email?: string | null;
    }[];
  };
}

export function handleFirestoreError(
  error: unknown,
  operationType: OperationType,
  path: string | null
): never {
  const errInfo: FirestoreErrorInfo = {
    error: error instanceof Error ? error.message : String(error),
    authInfo: {
      userId: auth.currentUser?.uid,
      email: auth.currentUser?.email,
      emailVerified: auth.currentUser?.emailVerified,
      isAnonymous: auth.currentUser?.isAnonymous,
      tenantId: auth.currentUser?.tenantId,
      providerInfo:
        auth.currentUser?.providerData?.map((provider) => ({
          providerId: provider.providerId,
          email: provider.email,
        })) || [],
    },
    operationType,
    path,
  };
  console.error("Firestore Error: ", JSON.stringify(errInfo));
  throw new Error(JSON.stringify(errInfo));
}

export async function testFirestoreConnection(): Promise<void> {
  try {
    await getDocFromServer(doc(db, "test", "connection"));
  } catch (error) {
    if (error instanceof Error && error.message.includes("the client is offline")) {
      console.error("Please check your Firebase configuration.");
    }
  }
}

void testFirestoreConnection();

export interface PersistedWorkspaceProfile extends UserProfile {
  brain: string;
  effort: EffortLevel;
  tier: 0 | 1 | 2 | 3 | 4 | 5;
  mode: FlameMode;
  web: boolean;
  learn: boolean;
  learned: string[];
  curChatId?: string;
  curProjectId?: string;
}

function formatGoogleAuthError(err: unknown): Error {
  const code = (err as { code?: string })?.code || "";
  const rawMsg = err instanceof Error ? err.message : String(err || "");
  const host = typeof window !== "undefined" ? window.location.hostname : "this domain";

  if (code === "auth/popup-closed-by-user" || code === "auth/cancelled-popup-request") {
    return new Error(
      "Google sign-in popup was closed before finishing. Click Sign in with Google and approve access to link your data."
    );
  }
  if (code === "auth/popup-blocked") {
    return new Error(
      "Your browser blocked the Google sign-in popup. Allow popups for this site and click Sign in with Google again."
    );
  }
  if (code === "auth/unauthorized-domain") {
    return new Error(
      `This domain (${host}) needs to be added under Firebase Console → Authentication → Settings → Authorized domains.`
    );
  }
  if (code === "auth/operation-not-allowed") {
    return new Error(
      "Google Sign-In is disabled in Firebase Authentication. Enable the Google provider in Firebase Console."
    );
  }
  if (
    code === "auth/credential-already-in-use" ||
    code === "auth/account-exists-with-different-credential"
  ) {
    return new Error(
      "That Google account is already registered separately. Sign out and sign in with Google directly, or try another account."
    );
  }
  return new Error(
    rawMsg || "Could not connect Google Workspace. Please allow popups and approve access."
  );
}

export async function signInWithGooglePopup(): Promise<User> {
  try {
    const cred = await signInWithPopup(auth, googleProvider);
    const credential = GoogleAuthProvider.credentialFromResult(cred);
    if (credential?.accessToken) {
      setGmailAccessToken(credential.accessToken);
    }
    return cred.user;
  } catch (err) {
    throw formatGoogleAuthError(err);
  }
}

export async function connectGmailAccess(): Promise<string> {
  const current = auth.currentUser;
  const hasGoogleProvider = Boolean(
    current?.providerData.some((p) => p.providerId === "google.com")
  );

  // Single-popup rule: never open a fallback popup after an await, or browsers block it.
  if (current && !hasGoogleProvider) {
    try {
      const res = await linkWithPopup(current, workspaceProvider);
      const token = GoogleAuthProvider.credentialFromResult(res)?.accessToken;
      if (token) {
        setGmailAccessToken(token);
        return token;
      }
    } catch (err) {
      const errToken = GoogleAuthProvider.credentialFromError(
        err as Parameters<typeof GoogleAuthProvider.credentialFromError>[0]
      )?.accessToken;
      if (errToken) {
        setGmailAccessToken(errToken);
        return errToken;
      }
      throw formatGoogleAuthError(err);
    }
  } else {
    try {
      const cred = await signInWithPopup(auth, workspaceProvider);
      const token = GoogleAuthProvider.credentialFromResult(cred)?.accessToken;
      if (token) {
        setGmailAccessToken(token);
        return token;
      }
    } catch (err) {
      throw formatGoogleAuthError(err);
    }
  }

  throw new Error(
    "Google did not return an access token. Please allow popups and check all requested permissions."
  );
}

export async function signInWithApplePopup(): Promise<User> {
  const cred = await signInWithPopup(auth, appleProvider);
  return cred.user;
}

export async function signOutAccount(): Promise<void> {
  clearGmailAccessToken();
  try {
    localStorage.removeItem("opus_local_session");
  } catch {
    // Ignore storage errors
  }
  try {
    await signOut(auth);
  } catch {
    // Ignore if not signed in with Firebase
  }
}

function sanitizeMessagesForFirestore(msgs: ChatMessage[]): Array<Record<string, unknown>> {
  return msgs.slice(-200).map((m) => {
    const clean: Record<string, unknown> = {
      id: m.id,
      role: m.role,
      text: (m.text || "").slice(0, 60000),
    };
    if (m.hasImg) clean.hasImg = true;
    if (m.file) {
      clean.file = {
        name: m.file.name,
        ...(m.file.mimeType ? { mimeType: m.file.mimeType } : {}),
        ...(m.file.fileUri ? { fileUri: m.file.fileUri } : {}),
        ...(m.file.geminiFileName ? { geminiFileName: m.file.geminiFileName } : {}),
        ...(typeof m.file.sizeBytes === "number" ? { sizeBytes: m.file.sizeBytes } : {}),
      };
    }
    if (m.files?.length) {
      clean.files = m.files.slice(0, 8).map((f) => ({
        name: f.name,
        ...(f.mimeType ? { mimeType: f.mimeType } : {}),
        ...(f.fileUri ? { fileUri: f.fileUri } : {}),
        ...(f.geminiFileName ? { geminiFileName: f.geminiFileName } : {}),
        ...(typeof f.sizeBytes === "number" ? { sizeBytes: f.sizeBytes } : {}),
      }));
    }
    if (m.sources?.length) {
      clean.sources = m.sources.slice(0, 12).map((s) => ({
        title: s.title.slice(0, 160),
        uri: s.uri.slice(0, 500),
      }));
    }
    if (m.modelMeta) clean.modelMeta = m.modelMeta;
    if (m.steps?.length) clean.steps = m.steps.slice(0, 12);
    if (m.thoughts) clean.thoughts = m.thoughts.slice(0, 12000);
    if (m.codeExecutions?.length) {
      clean.codeExecutions = m.codeExecutions.slice(0, 8).map((ce) => ({
        id: ce.id,
        language: ce.language,
        code: (ce.code || "").slice(0, 15000),
        ...(ce.outcome ? { outcome: ce.outcome } : {}),
        ...(ce.output !== undefined ? { output: String(ce.output).slice(0, 8000) } : {}),
      }));
    }
    if (typeof m.elapsedMs === "number") clean.elapsedMs = m.elapsedMs;
    if (m.collaboration?.perspectives?.length) {
      clean.collaboration = {
        perspectives: m.collaboration.perspectives.slice(0, 3).map((p) => ({
          id: p.id,
          role: p.role,
          modelLabel: p.modelLabel,
          thinkingLevel: p.thinkingLevel,
          content: p.content.slice(0, 16000),
          ...(typeof p.elapsedMs === "number" ? { elapsedMs: p.elapsedMs } : {}),
        })),
      };
    }
    if (m.generatedVideo && m.generatedVideo.status !== "generating") {
      clean.generatedVideo = {
        status: m.generatedVideo.status,
        prompt: m.generatedVideo.prompt,
        ...(m.generatedVideo.aspectRatio ? { aspectRatio: m.generatedVideo.aspectRatio } : {}),
        ...(m.generatedVideo.duration ? { duration: m.generatedVideo.duration } : {}),
        ...(m.generatedVideo.error ? { error: m.generatedVideo.error } : {}),
        ...(m.generatedVideo.errorType ? { errorType: m.generatedVideo.errorType } : {}),
      };
    }
    return clean;
  });
}

export async function loadUserProfile(uid: string): Promise<PersistedWorkspaceProfile | null> {
  if (uid.startsWith("local_")) {
    try {
      const raw = localStorage.getItem(`opus_profile_${uid}`);
      return raw ? (JSON.parse(raw) as PersistedWorkspaceProfile) : null;
    } catch {
      return null;
    }
  }
  const path = `users/${uid}/private/profile`;
  try {
    const snap = await getDoc(doc(db, "users", uid, "private", "profile"));
    if (!snap.exists()) return null;
    const d = snap.data();
    return {
      ownerId: uid,
      fullName: typeof d.fullName === "string" ? d.fullName : "",
      nickname: typeof d.nickname === "string" ? d.nickname : "",
      email: typeof d.email === "string" ? d.email : "",
      photoUrl: typeof d.photoUrl === "string" ? d.photoUrl : undefined,
      instructions: typeof d.instructions === "string" ? d.instructions : "",
      brain: typeof d.brain === "string" && d.brain.trim() ? d.brain : DEFAULT_BRAIN,
      effort:
        d.effort === "low" || d.effort === "medium" || d.effort === "high" || d.effort === "max"
          ? d.effort
          : "medium",
      tier:
        typeof d.tier === "number" && d.tier >= 0 && d.tier <= 5
          ? (d.tier as 0 | 1 | 2 | 3 | 4 | 5)
          : 0,
      mode: typeof d.mode === "string" ? (d.mode as FlameMode) : "auto",
      web: Boolean(d.web),
      learn: d.learn !== false,
      learned: Array.isArray(d.learned)
        ? d.learned.filter((x): x is string => typeof x === "string").slice(0, 40)
        : [],
      curChatId: typeof d.curChatId === "string" ? d.curChatId : undefined,
      curProjectId: typeof d.curProjectId === "string" ? d.curProjectId : undefined,
      birthday: typeof d.birthday === "string" ? d.birthday : undefined,
      holdActive: typeof d.holdActive === "boolean" ? d.holdActive : undefined,
      holdStartedAtMs:
        typeof d.holdStartedAtMs === "number" ? d.holdStartedAtMs : undefined,
      holdUntilMs: typeof d.holdUntilMs === "number" ? d.holdUntilMs : undefined,
      holdReason: typeof d.holdReason === "string" ? d.holdReason : undefined,
    };
  } catch (err) {
    try {
      const raw = localStorage.getItem(`opus_profile_${uid}`);
      if (raw) return JSON.parse(raw) as PersistedWorkspaceProfile;
    } catch {
      // Ignore
    }
    handleFirestoreError(err, OperationType.GET, path);
  }
}

export async function saveUserProfile(
  uid: string,
  profile: PersistedWorkspaceProfile,
  _isNew = false
): Promise<void> {
  try {
    localStorage.setItem(`opus_profile_${uid}`, JSON.stringify(profile));
  } catch {
    // Ignore storage limit
  }
  if (uid.startsWith("local_")) return;

  const path = `users/${uid}/private/profile`;
  const ref = doc(db, "users", uid, "private", "profile");
  try {
    const rawBirthday = (profile.birthday || "").trim();
    const safeBirthday = /^[0-9]{4}-[0-9]{2}-[0-9]{2}$/.test(rawBirthday)
      ? rawBirthday
      : "";
    const safeFullName = (profile.fullName || "").trim().slice(0, 100) || "User";
    const safeNickname =
      (profile.nickname || "").trim().slice(0, 60) || safeFullName.slice(0, 60) || "User";
    const safeTier = Math.min(5, Math.max(0, Math.round(Number(profile.tier ?? 0) || 0)));
    const safeLearned = (Array.isArray(profile.learned) ? profile.learned : [])
      .filter((s): s is string => typeof s === "string" && s.length > 0)
      .slice(0, 40)
      .map((s) => s.slice(0, 300));

    const payload: Record<string, unknown> = {
      ownerId: uid,
      fullName: safeFullName,
      nickname: safeNickname,
      email: (profile.email || "").trim().slice(0, 180),
      instructions: (profile.instructions || "").slice(0, 4000),
      brain: (profile.brain || DEFAULT_BRAIN).slice(0, 8000),
      effort:
        profile.effort === "low" ||
        profile.effort === "medium" ||
        profile.effort === "high" ||
        profile.effort === "max"
          ? profile.effort
          : "medium",
      tier: safeTier,
      mode:
        profile.mode === "auto" ||
        profile.mode === "build" ||
        profile.mode === "code" ||
        profile.mode === "write" ||
        profile.mode === "review" ||
        profile.mode === "image" ||
        profile.mode === "video"
          ? profile.mode
          : "auto",
      web: Boolean(profile.web),
      learn: Boolean(profile.learn),
      learned: safeLearned,
      curChatId: (profile.curChatId || "").slice(0, 128),
      curProjectId: (profile.curProjectId || "").slice(0, 128),
      birthday: safeBirthday,
      holdActive: Boolean(profile.holdActive),
      holdStartedAtMs:
        typeof profile.holdStartedAtMs === "number" &&
        Number.isFinite(profile.holdStartedAtMs)
          ? Math.max(0, Math.round(profile.holdStartedAtMs))
          : 0,
      holdUntilMs:
        typeof profile.holdUntilMs === "number" &&
        Number.isFinite(profile.holdUntilMs)
          ? Math.max(0, Math.round(profile.holdUntilMs))
          : 0,
      holdReason: (profile.holdReason || "").slice(0, 300),
      updatedAt: serverTimestamp(),
    };
    if (profile.photoUrl && profile.photoUrl.length <= 240000) {
      payload.photoUrl = profile.photoUrl;
    }

    const existingSnap = await getDoc(ref);
    if (!existingSnap.exists()) {
      await setDoc(ref, { ...payload, createdAt: serverTimestamp() });
    } else {
      const existingData = existingSnap.data();
      await setDoc(ref, {
        ...payload,
        createdAt: existingData?.createdAt || serverTimestamp(),
      });
    }
  } catch (err) {
    handleFirestoreError(err, OperationType.WRITE, path);
  }
}

export async function loadUserChats(uid: string): Promise<ChatSession[]> {
  if (uid.startsWith("local_")) {
    try {
      const raw = localStorage.getItem(`opus_chats_${uid}`);
      return raw ? (JSON.parse(raw) as ChatSession[]) : [];
    } catch {
      return [];
    }
  }
  const path = `users/${uid}/chats`;
  try {
    const q = query(
      collection(db, "users", uid, "chats"),
      where("ownerId", "==", uid),
      orderBy("updatedAtMs", "desc")
    );
    const snap = await getDocs(q);
    return snap.docs.map((d) => {
      const data = d.data();
      const msgs = Array.isArray(data.msgs) ? (data.msgs as ChatMessage[]) : [];
      const wasEnded =
        Boolean(data.ended) ||
        msgs.some(
          (m) =>
            m.role === "assistant" &&
            m.modelMeta?.model === "moderation" &&
            m.modelMeta?.taskType === "Chat Ended"
        );
      return {
        id: String(data.id || d.id),
        title: String(data.title || "New chat"),
        projectId: typeof data.projectId === "string" ? data.projectId : undefined,
        pinned: Boolean(data.pinned),
        updatedAt: typeof data.updatedAtMs === "number" ? data.updatedAtMs : Date.now(),
        msgs,
        ...(wasEnded
          ? {
              ended: true,
              endedReason: "Chat ended due to inappropriate language.",
            }
          : {}),
      };
    });
  } catch (err) {
    try {
      const raw = localStorage.getItem(`opus_chats_${uid}`);
      if (raw) return JSON.parse(raw) as ChatSession[];
    } catch {
      // Ignore
    }
    handleFirestoreError(err, OperationType.LIST, path);
  }
}

export async function saveUserChat(uid: string, chat: ChatSession): Promise<void> {
  if (chat.temporary) return;
  const safeId = chat.id.replace(/[^a-zA-Z0-9_-]/g, "").slice(0, 120);
  if (!safeId) return;

  try {
    const raw = localStorage.getItem(`opus_chats_${uid}`);
    const list: ChatSession[] = raw ? JSON.parse(raw) : [];
    const filtered = list.filter((c) => c.id !== chat.id);
    localStorage.setItem(
      `opus_chats_${uid}`,
      JSON.stringify([chat, ...filtered].slice(0, 100))
    );
  } catch {
    // Ignore storage limit
  }

  if (uid.startsWith("local_")) return;

  const path = `users/${uid}/chats/${safeId}`;
  const ref = doc(db, "users", uid, "chats", safeId);
  try {
    const existingSnap = await getDoc(ref);
    const basePayload = {
      ownerId: uid,
      id: safeId,
      title: (chat.title || "New chat").trim().slice(0, 120) || "New chat",
      projectId: (chat.projectId || "default-workspace").slice(0, 128),
      pinned: Boolean(chat.pinned),
      updatedAtMs: chat.updatedAt || Date.now(),
      msgs: sanitizeMessagesForFirestore(chat.msgs || []),
      updatedAt: serverTimestamp(),
    };
    if (!existingSnap.exists()) {
      await setDoc(ref, { ...basePayload, createdAt: serverTimestamp() });
    } else {
      await setDoc(ref, {
        ...basePayload,
        createdAt: existingSnap.data().createdAt || serverTimestamp(),
      });
    }
  } catch (err) {
    handleFirestoreError(err, OperationType.WRITE, path);
  }
}

export async function deleteUserChat(uid: string, chatId: string): Promise<void> {
  const safeId = chatId.replace(/[^a-zA-Z0-9_-]/g, "").slice(0, 120);
  if (!safeId) return;

  try {
    const raw = localStorage.getItem(`opus_chats_${uid}`);
    if (raw) {
      const list: ChatSession[] = JSON.parse(raw);
      localStorage.setItem(
        `opus_chats_${uid}`,
        JSON.stringify(list.filter((c) => c.id !== chatId))
      );
    }
  } catch {
    // Ignore
  }

  if (uid.startsWith("local_")) return;

  const path = `users/${uid}/chats/${safeId}`;
  try {
    await deleteDoc(doc(db, "users", uid, "chats", safeId));
  } catch (err) {
    handleFirestoreError(err, OperationType.DELETE, path);
  }
}

export async function loadUserProjects(uid: string): Promise<ProjectWorkspace[]> {
  if (uid.startsWith("local_")) {
    try {
      const raw = localStorage.getItem(`opus_projects_${uid}`);
      return raw ? (JSON.parse(raw) as ProjectWorkspace[]) : [];
    } catch {
      return [];
    }
  }
  const path = `users/${uid}/projects`;
  try {
    const q = query(
      collection(db, "users", uid, "projects"),
      where("ownerId", "==", uid)
    );
    const snap = await getDocs(q);
    return snap.docs.map((d) => {
      const data = d.data();
      return {
        id: String(data.id || d.id),
        name: String(data.name || "General Workspace"),
        description: String(data.description || ""),
        instructions: String(data.instructions || ""),
        files: Array.isArray(data.files) ? data.files : [],
        updatedAt: typeof data.updatedAtMs === "number" ? data.updatedAtMs : Date.now(),
      };
    });
  } catch (err) {
    try {
      const raw = localStorage.getItem(`opus_projects_${uid}`);
      if (raw) return JSON.parse(raw) as ProjectWorkspace[];
    } catch {
      // Ignore
    }
    handleFirestoreError(err, OperationType.LIST, path);
  }
}

export async function saveUserProject(uid: string, project: ProjectWorkspace): Promise<void> {
  const safeId = project.id.replace(/[^a-zA-Z0-9_-]/g, "").slice(0, 120);
  if (!safeId) return;

  try {
    const raw = localStorage.getItem(`opus_projects_${uid}`);
    const list: ProjectWorkspace[] = raw ? JSON.parse(raw) : [];
    const filtered = list.filter((p) => p.id !== project.id);
    localStorage.setItem(
      `opus_projects_${uid}`,
      JSON.stringify([project, ...filtered])
    );
  } catch {
    // Ignore
  }

  if (uid.startsWith("local_")) return;

  const path = `users/${uid}/projects/${safeId}`;
  const ref = doc(db, "users", uid, "projects", safeId);
  try {
    const existingSnap = await getDoc(ref);
    const basePayload = {
      ownerId: uid,
      id: safeId,
      name: (project.name || "Workspace").trim().slice(0, 100) || "Workspace",
      description: (project.description || "").slice(0, 300),
      instructions: (project.instructions || "").slice(0, 4000),
      files: (project.files || []).slice(0, 16).map((f) => ({
        id: f.id,
        name: f.name.slice(0, 160),
        mimeType: f.mimeType.slice(0, 80),
        text: f.text.slice(0, 30000),
        addedAt: f.addedAt,
      })),
      updatedAtMs: project.updatedAt || Date.now(),
      updatedAt: serverTimestamp(),
    };
    if (!existingSnap.exists()) {
      await setDoc(ref, { ...basePayload, createdAt: serverTimestamp() });
    } else {
      await setDoc(ref, {
        ...basePayload,
        createdAt: existingSnap.data().createdAt || serverTimestamp(),
      });
    }
  } catch (err) {
    handleFirestoreError(err, OperationType.WRITE, path);
  }
}

export async function deleteUserProjectDoc(uid: string, projectId: string): Promise<void> {
  const safeId = projectId.replace(/[^a-zA-Z0-9_-]/g, "").slice(0, 120);
  if (!safeId) return;

  try {
    const raw = localStorage.getItem(`opus_projects_${uid}`);
    if (raw) {
      const list: ProjectWorkspace[] = JSON.parse(raw);
      localStorage.setItem(
        `opus_projects_${uid}`,
        JSON.stringify(list.filter((p) => p.id !== projectId))
      );
    }
  } catch {
    // Ignore
  }

  if (uid.startsWith("local_")) return;

  const path = `users/${uid}/projects/${safeId}`;
  try {
    await deleteDoc(doc(db, "users", uid, "projects", safeId));
  } catch (err) {
    handleFirestoreError(err, OperationType.DELETE, path);
  }
}

export async function deleteAllUserAccountData(uid: string): Promise<void> {
  try {
    localStorage.removeItem(`opus_profile_${uid}`);
    localStorage.removeItem(`opus_chats_${uid}`);
    localStorage.removeItem(`opus_projects_${uid}`);
    localStorage.removeItem("opus_local_session");
  } catch {
    // Ignore
  }

  if (uid.startsWith("local_")) return;

  try {
    const batch = writeBatch(db);
    const chatsSnap = await getDocs(
      query(collection(db, "users", uid, "chats"), where("ownerId", "==", uid))
    );
    chatsSnap.forEach((d) => batch.delete(d.ref));
    const projSnap = await getDocs(
      query(collection(db, "users", uid, "projects"), where("ownerId", "==", uid))
    );
    projSnap.forEach((d) => batch.delete(d.ref));
    batch.delete(doc(db, "users", uid, "private", "profile"));
    await batch.commit();
  } catch (err) {
    handleFirestoreError(err, OperationType.DELETE, `users/${uid}`);
  }
}

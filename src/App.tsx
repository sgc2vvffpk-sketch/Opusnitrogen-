import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { onAuthStateChanged, type User } from "firebase/auth";
import {
  ArrowUp,
  Bug,
  Check,
  ChevronDown,
  ChevronRight,
  ClipboardPaste,
  Code2,
  Copy,
  Download,
  Equal,
  FileDown,
  FileSpreadsheet,
  FileText,
  Film,
  FolderKanban,
  Ghost,
  GitBranch,
  GitCompareArrows,
  Globe,
  Grid2x2,
  ImagePlus,
  Layers,
  ListFilter,
  Loader2,
  Lock,
  Mail,
  MessageSquare,
  Mic,
  MicOff,
  Moon,
  PanelLeft,
  Paperclip,
  Pencil,
  Pin,
  Plus,
  RotateCcw,
  Search,
  SlidersHorizontal,
  Sparkles,
  Square,
  Sun,
  ThumbsDown,
  ThumbsUp,
  Volume2,
  VolumeX,
  X,
  Zap,
} from "lucide-react";
import {
  auth,
  clearGmailAccessToken,
  connectGmailAccess,
  deleteAllUserAccountData,
  deleteUserChat,
  deleteUserProjectDoc,
  getGmailAccessToken,
  loadUserChats,
  loadUserProfile,
  loadUserProjects,
  type PersistedWorkspaceProfile,
  saveUserChat,
  saveUserProfile,
  saveUserProject,
  signInWithApplePopup,
  signInWithGooglePopup,
  signOutAccount,
  subscribeGmailToken,
} from "./firebase";
import { ArtifactPanel } from "./flame/ArtifactPanel";
import { AppsHubModal } from "./flame/AppsHubModal";
import {
  type ArtifactItem,
  getFirstPrimaryArtifact,
  getStreamingArtifact,
} from "./flame/artifacts";
import {
  FirestoreErrorBoundary,
  NameOnboardingScreen,
  SignInScreen,
} from "./flame/AuthGate";
import {
  calculateAgeFromBirthday,
  parseBirthdayInput,
} from "./flame/ageGuard";
import { BrainModal } from "./flame/BrainModal";
import {
  CLAUDE_CODE_PLAYBOOK_CONTENT,
  CLAUDE_MD_DEFAULT_FILE_CONTENT,
  DEFAULT_BRAIN,
  EFFORT_LABELS,
  MODE_LABELS,
  MODEL_PROFILES,
  SUGGESTIONS,
  TIER_LABELS,
  TIERS,
} from "./flame/constants";
import {
  clearExternalAppSessions,
  connectMicrosoftAccount,
  detectAppleMailOrMessagesIntent,
  detectMicrosoftIntent,
  type ExternalAppsStatus,
  fetchAppleContextForPrompt,
  fetchMicrosoftContextForPrompt,
  getExternalAppsStatus,
  subscribeExternalApps,
} from "./flame/externalApps";
import { FileConverterModal } from "./flame/FileConverterModal";
import { GmailAuthError } from "./flame/gmail";
import {
  detectGoogleWorkspaceApps,
  fetchGoogleWorkspaceContextForPrompt,
} from "./flame/googleWorkspace";
import { MessageBody } from "./flame/MessageBody";
import { containsInappropriateLanguage, ENDED_CHAT_KIND_NOTICE } from "./flame/moderation";
import { OpusStarburst } from "./flame/OpusStarburst";
import { exportChatToPdf, exportDocumentToPdf } from "./flame/pdfConverter";
import { PhotoEditorModal } from "./flame/PhotoEditorModal";
import { ProjectModal } from "./flame/ProjectModal";
import { SettingsModal } from "./flame/SettingsModal";
import { StarkFoundryModal } from "./flame/StarkFoundryModal";
import type {
  AttachedFile,
  ChatMessage,
  ChatSession,
  CodeExecutionBlock,
  CollaborationPerspective,
  EffortLevel,
  ExecutionStep,
  FlameMode,
  FlameState,
  GeneratedVideoData,
  GroundingSource,
  ModelSelectionMeta,
  PendingAttachment,
  ProjectWorkspace,
  SidebarSection,
  UserProfile,
} from "./flame/types";
import {
  blobToBase64,
  buildSystemInstruction,
  copyText,
  dataUrlToBlob,
  downloadText,
  formatBytes,
  formatRelativeTime,
  getHomeGreetingData,
  getSuggestionsForAge,
  getWeekdayGreeting,
  isAudioFile,
  isVideoFile,
  readUploadedFile,
  uploadVideoWithProgress,
} from "./flame/utils";
import {
  ArtifactsWorkspaceView,
  CodeWorkspaceView,
  OpusCodeWorkspaceView,
  ProjectsWorkspaceView,
} from "./flame/WorkspaceViews";

interface SpeechRecognitionAlternativeLike {
  transcript: string;
}

interface SpeechRecognitionResultLike {
  isFinal: boolean;
  0: SpeechRecognitionAlternativeLike;
}

interface SpeechRecognitionEventLike {
  resultIndex: number;
  results: ArrayLike<SpeechRecognitionResultLike>;
}

interface SpeechRecognitionLike {
  continuous: boolean;
  interimResults: boolean;
  lang: string;
  onresult: ((event: SpeechRecognitionEventLike) => void) | null;
  onend: (() => void) | null;
  onerror: (() => void) | null;
  start: () => void;
  stop: () => void;
}

type SpeechRecognitionCtor = new () => SpeechRecognitionLike;

function createId(): string {
  return `${Date.now()}-${Math.random().toString(36).slice(2, 8)}`;
}

function createDefaultProject(): ProjectWorkspace {
  return {
    id: "default-workspace",
    name: "General Workspace",
    description: "Everyday engineering, writing, and live research with Claude Code standards",
    instructions: "Always uphold Claude Code engineering rigor, CLAUDE.md standards, scope topology, zero-stub completeness, and root-cause debugging.",
    files: [
      {
        id: "claude-md-ref",
        name: "CLAUDE.md",
        mimeType: "text/markdown",
        text: CLAUDE_MD_DEFAULT_FILE_CONTENT,
        addedAt: Date.now(),
      },
      {
        id: "claude-code-playbook-ref",
        name: "claude_code_playbook.md",
        mimeType: "text/markdown",
        text: CLAUDE_CODE_PLAYBOOK_CONTENT,
        addedAt: Date.now(),
      },
    ],
    updatedAt: Date.now(),
  };
}

function createBlankChat(projectId: string, temporary = false): ChatSession {
  return {
    id: createId(),
    title: temporary ? "Temporary chat" : "New chat",
    msgs: [],
    projectId,
    updatedAt: Date.now(),
    temporary,
  };
}

function createEmptyState(): FlameState {
  const defaultProject = createDefaultProject();
  const firstChat = createBlankChat(defaultProject.id);
  return {
    mode: "auto",
    tier: 0,
    effort: "medium",
    userEmail: "",
    brain: DEFAULT_BRAIN,
    lessons: [],
    learned: [],
    learn: true,
    web: false,
    projects: [defaultProject],
    curProject: defaultProject.id,
    chats: [firstChat],
    cur: firstChat.id,
    n: 0,
  };
}

interface AppSessionUser {
  uid: string;
  email?: string | null;
  displayName?: string | null;
  photoURL?: string | null;
  isLocal?: boolean;
}

function OpusWorkspaceApp() {
  const [authReady, setAuthReady] = useState(false);
  const [firebaseUser, setFirebaseUser] = useState<User | AppSessionUser | null>(null);
  const [authLoading, setAuthLoading] = useState(false);
  const [loadingProvider, setLoadingProvider] = useState<"google" | "apple" | "name" | null>(null);
  const [authError, setAuthError] = useState<string | null>(null);
  const [preferredNameDraft, setPreferredNameDraft] = useState("");
  const [birthdayDraft, setBirthdayDraft] = useState(() => {
    try {
      const saved = localStorage.getItem("opus_pending_birthday") || "";
      const parsed = parseBirthdayInput(saved);
      return parsed.valid && parsed.isoDate ? parsed.isoDate : "";
    } catch {
      return "";
    }
  });
  const [userProfile, setUserProfile] = useState<UserProfile | null>(null);
  const [needsOnboarding, setNeedsOnboarding] = useState(false);
  const [hydratingAccount, setHydratingAccount] = useState(false);

  const [state, setState] = useState<FlameState>(createEmptyState);
  const [activeSection, setActiveSection] = useState<SidebarSection>("chats");
  const [sidebarViewMode, setSidebarViewMode] = useState<"main" | "chatsList">("main");
  const [justSentMsgId, setJustSentMsgId] = useState<string | null>(null);

  const [input, setInput] = useState("");
  const [attachments, setAttachments] = useState<PendingAttachment[]>([]);
  const [uploadNotice, setUploadNotice] = useState<string | null>(null);
  const [transcribing, setTranscribing] = useState(false);
  const [dragging, setDragging] = useState(false);
  const [busy, setBusy] = useState(false);
  const [showScrollBottom, setShowScrollBottom] = useState(false);
  const [videoAspectRatio, setVideoAspectRatio] = useState<"16:9" | "9:16">("16:9");
  const [videoDuration, setVideoDuration] = useState<"5s" | "8s" | "10s">("8s");

  const [menuOpen, setMenuOpen] = useState(false);
  const [modelMenuOpen, setModelMenuOpen] = useState(false);
  const [desktopSideOpen, setDesktopSideOpen] = useState<boolean>(() =>
    typeof window !== "undefined" ? window.innerWidth >= 1024 : true
  );
  const [mobileSideOpen, setMobileSideOpen] = useState(false);
  const [filterByProject, setFilterByProject] = useState(false);
  const [searchModalOpen, setSearchModalOpen] = useState(false);
  const [searchModalQuery, setSearchModalQuery] = useState("");
  const [renamingChatId, setRenamingChatId] = useState<string | null>(null);
  const [renameDraft, setRenameDraft] = useState("");

  const [editingMsgId, setEditingMsgId] = useState<string | null>(null);
  const [editingMsgDraft, setEditingMsgDraft] = useState("");

  const [gmailConnected, setGmailConnected] = useState<boolean>(() =>
    Boolean(getGmailAccessToken())
  );
  const [gmailEnabled, setGmailEnabled] = useState(false);
  const [appsHubOpen, setAppsHubOpen] = useState(false);
  const [externalApps, setExternalApps] = useState<ExternalAppsStatus>(() =>
    getExternalAppsStatus()
  );

  const [settingsOpen, setSettingsOpen] = useState(false);
  const [brainOpen, setBrainOpen] = useState(false);
  const [projectModalOpen, setProjectModalOpen] = useState(false);
  const [starkOpen, setStarkOpen] = useState(false);
  const [pasteOpen, setPasteOpen] = useState(false);
  const [pasteDraft, setPasteDraft] = useState("");
  const [activeArtifact, setActiveArtifact] = useState<ArtifactItem | null>(null);
  const [artifactExpanded, setArtifactExpanded] = useState(false);
  const [editorOpen, setEditorOpen] = useState(false);
  const [editorBlob, setEditorBlob] = useState<Blob | null>(null);
  const [converterOpen, setConverterOpen] = useState(false);
  const [converterSeed, setConverterSeed] = useState<{
    text: string;
    title: string;
  }>({
    text: "",
    title: "opusAi Document",
  });
  const [talk, setTalk] = useState(false);
  const [listening, setListening] = useState(false);
  const [speakingMsgId, setSpeakingMsgId] = useState<string | null>(null);
  const [copiedMsgId, setCopiedMsgId] = useState<string | null>(null);
  const [feedbackByMsgId, setFeedbackByMsgId] = useState<
    Record<string, "up" | "down">
  >({});
  const [greetingNow, setGreetingNow] = useState<Date>(() => new Date());

  const [dark, setDark] = useState<boolean>(() => {
    try {
      const saved =
        localStorage.getItem("opus_theme") ?? localStorage.getItem("flame_theme");
      if (saved === "dark") return true;
      if (saved === "light") return false;
      return true;
    } catch {
      return true;
    }
  });

  const abortRef = useRef<AbortController | null>(null);
  const ttsAbortRef = useRef<AbortController | null>(null);
  const audioRef = useRef<HTMLAudioElement | null>(null);
  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const textareaRef = useRef<HTMLTextAreaElement | null>(null);
  const messagesEndRef = useRef<HTMLDivElement | null>(null);
  const mainRef = useRef<HTMLElement | null>(null);
  const menuRef = useRef<HTMLDivElement | null>(null);
  const plusBtnRef = useRef<HTMLButtonElement | null>(null);
  const modelMenuRef = useRef<HTMLDivElement | null>(null);
  const modelBtnRef = useRef<HTMLButtonElement | null>(null);
  const recognitionRef = useRef<SpeechRecognitionLike | null>(null);
  const talkRef = useRef(talk);
  talkRef.current = talk;
  const preferredNameRef = useRef(preferredNameDraft);
  preferredNameRef.current = preferredNameDraft;
  const pendingBirthdayRef = useRef(birthdayDraft);
  pendingBirthdayRef.current = birthdayDraft;
  const updateBirthdayDraft = useCallback((isoDate: string) => {
    setBirthdayDraft(isoDate);
    pendingBirthdayRef.current = isoDate;
    try {
      if (isoDate) {
        localStorage.setItem("opus_pending_birthday", isoDate);
      } else {
        localStorage.removeItem("opus_pending_birthday");
      }
    } catch {
      // Ignore storage quota errors
    }
  }, []);
  const uidRef = useRef<string | null>(null);
  uidRef.current = firebaseUser?.uid ?? null;
  const userScrolledUpRef = useRef(false);
  const prevChatIdRef = useRef<string>(state.cur);
  const stateRef = useRef(state);
  stateRef.current = state;
  const brandClickTrackerRef = useRef<{ count: number; lastAt: number }>({
    count: 0,
    lastAt: 0,
  });

  const handleStealthBrandClick = useCallback(
    (e: React.MouseEvent, normalAction?: () => void) => {
      if (e.altKey) {
        e.preventDefault();
        brandClickTrackerRef.current = { count: 0, lastAt: 0 };
        setStarkOpen(true);
        return;
      }
      const now = Date.now();
      const prev = brandClickTrackerRef.current;
      const count = now - prev.lastAt <= 650 ? prev.count + 1 : 1;
      brandClickTrackerRef.current = { count, lastAt: now };
      if (count >= 3) {
        e.preventDefault();
        brandClickTrackerRef.current = { count: 0, lastAt: 0 };
        setStarkOpen(true);
        return;
      }
      normalAction?.();
    },
    []
  );

  const speechCtor: SpeechRecognitionCtor | undefined =
    typeof window !== "undefined"
      ? (
          window as unknown as {
            SpeechRecognition?: SpeechRecognitionCtor;
            webkitSpeechRecognition?: SpeechRecognitionCtor;
          }
        ).SpeechRecognition ||
        (
          window as unknown as {
            webkitSpeechRecognition?: SpeechRecognitionCtor;
          }
        ).webkitSpeechRecognition
      : undefined;

  useEffect(() => {
    document.documentElement.classList.toggle("dark", dark);
    try {
      localStorage.setItem("opus_theme", dark ? "dark" : "light");
    } catch {
      // Ignore
    }
  }, [dark]);

  useEffect(() => {
    return subscribeGmailToken((connected) => {
      setGmailConnected(connected);
    });
  }, []);

  useEffect(() => {
    return subscribeExternalApps((status) => {
      setExternalApps(status);
    });
  }, []);



  const hydrateUserWorkspace = useCallback(
    async (
      uid: string,
      displayName: string,
      email: string,
      photoUrl?: string
    ) => {
      setHydratingAccount(true);
      try {
        const [profileDoc, loadedProjects, loadedChats] = await Promise.all([
          loadUserProfile(uid),
          loadUserProjects(uid),
          loadUserChats(uid),
        ]);

        const resolvedEmail = email || profileDoc?.email || "";
        const pendingParsed = parseBirthdayInput(pendingBirthdayRef.current);
        const profileParsed = parseBirthdayInput(profileDoc?.birthday);
        const resolvedBirthday =
          pendingParsed.valid && pendingParsed.isoDate
            ? pendingParsed.isoDate
            : profileParsed.valid && profileParsed.isoDate
            ? profileParsed.isoDate
            : "";
        if (pendingParsed.valid) {
          try {
            localStorage.removeItem("opus_pending_birthday");
          } catch {
            // Ignore
          }
        }

        const defaultProj = createDefaultProject();
        const safeProjects =
          loadedProjects.length > 0 ? loadedProjects : [defaultProj];
        if (loadedProjects.length === 0) {
          void saveUserProject(uid, defaultProj);
        }

        const freshChat = createBlankChat(safeProjects[0].id);
        const safeChats =
          loadedChats.length > 0 ? [freshChat, ...loadedChats] : [freshChat];

        const typedName = preferredNameRef.current.trim();
        const resolvedName = displayName.trim() || typedName || "Guest";

        let hydratedProfile: PersistedWorkspaceProfile;

        if (!profileDoc || !profileDoc.nickname?.trim()) {
          hydratedProfile = {
            ownerId: uid,
            fullName: resolvedName,
            nickname: resolvedName.split(/\s+/)[0] || resolvedName,
            email: resolvedEmail,
            birthday: resolvedBirthday,
            photoUrl: photoUrl || undefined,
            instructions: "",
            brain: DEFAULT_BRAIN,
            effort: "medium",
            tier: 0,
            mode: "auto",
            web: false,
            learn: true,
            learned: [],
            curChatId: freshChat.id,
            curProjectId: safeProjects[0].id,
          };
          await saveUserProfile(uid, hydratedProfile, true);
          setUserProfile(hydratedProfile);
          setNeedsOnboarding(false);
        } else {
          hydratedProfile = {
            ...profileDoc,
            birthday: resolvedBirthday,
          };
          if ((profileDoc.birthday || "") !== resolvedBirthday) {
            void saveUserProfile(uid, hydratedProfile).catch(() => undefined);
          }
          setUserProfile(hydratedProfile);
          setNeedsOnboarding(false);
        }

        const activeProjId =
          profileDoc?.curProjectId &&
          safeProjects.some((p) => p.id === profileDoc.curProjectId)
            ? profileDoc.curProjectId
            : safeProjects[0].id;

        const storedBrain = profileDoc?.brain?.trim() || "";
        const isLegacyDefaultBrain =
          !storedBrain ||
          ((storedBrain.startsWith("You are opusAi") || storedBrain.startsWith("You are Flame")) &&
            (!storedBrain.includes("Mandatory Liquid Glass Architecture") ||
              !storedBrain.includes("ALWAYS KIND & PLAIN ENGLISH VOICE")));

        setState({
          mode: profileDoc?.mode || "auto",
          tier: profileDoc?.tier ?? 0,
          effort: profileDoc?.effort || "medium",
          userEmail: resolvedEmail,
          brain: isLegacyDefaultBrain ? DEFAULT_BRAIN : storedBrain,
          lessons: [],
          learned: profileDoc?.learned || [],
          learn: profileDoc?.learn ?? true,
          web: profileDoc?.web ?? false,
          projects: safeProjects,
          curProject: activeProjId,
          chats: safeChats,
          cur: freshChat.id,
          n: 0,
        });
      } catch (err) {
        setAuthError(
          err instanceof Error
            ? err.message
            : "Could not load your opusAi workspace."
        );
      } finally {
        setHydratingAccount(false);
      }
    },
    []
  );

  // Mandatory Firebase Auth listener + cross-device hydration + local session fallback
  useEffect(() => {
    const unsub = onAuthStateChanged(auth, async (user) => {
      if (!user) {
        try {
          const stored = localStorage.getItem("opus_local_session");
          if (stored) {
            const parsed = JSON.parse(stored) as AppSessionUser;
            if (parsed && parsed.uid) {
              setFirebaseUser(parsed);
              setAuthReady(true);
              await hydrateUserWorkspace(
                parsed.uid,
                parsed.displayName || "Guest",
                parsed.email || "",
                parsed.photoURL || undefined
              );
              return;
            }
          }
        } catch {
          // Ignore storage parse error
        }
        clearExternalAppSessions();
        setFirebaseUser(null);
        setUserProfile(null);
        setNeedsOnboarding(false);
        setHydratingAccount(false);
        setState(createEmptyState());
        setActiveArtifact(null);
        setAuthReady(true);
        return;
      }

      setFirebaseUser(user);
      setAuthReady(true);
      await hydrateUserWorkspace(
        user.uid,
        user.displayName || preferredNameRef.current.trim(),
        user.email || "",
        user.photoURL || undefined
      );
    });

    return () => unsub();
  }, [hydrateUserWorkspace]);

  const syncProfileToCloud = useCallback(
    (nextState: FlameState, profileOverride?: UserProfile | null) => {
      const uid = uidRef.current;
      const prof = profileOverride ?? userProfile;
      if (!uid || !prof || !prof.nickname?.trim()) return;
      void saveUserProfile(uid, {
        ...prof,
        brain: nextState.brain,
        effort: nextState.effort,
        tier: nextState.tier,
        mode: nextState.mode,
        web: nextState.web,
        learn: nextState.learn,
        learned: nextState.learned,
        curChatId: nextState.cur,
        curProjectId: nextState.curProject,
      }).catch(() => undefined);
    },
    [userProfile]
  );

  // Sync workspace settings (effort, tier, mode, web, brain, memory) smoothly to Firestore
  useEffect(() => {
    if (!firebaseUser || !userProfile || needsOnboarding || hydratingAccount) {
      return;
    }
    const timer = setTimeout(() => {
      syncProfileToCloud(stateRef.current);
    }, 600);
    return () => clearTimeout(timer);
  }, [
    firebaseUser,
    userProfile,
    needsOnboarding,
    hydratingAccount,
    state.effort,
    state.tier,
    state.mode,
    state.web,
    state.brain,
    state.learn,
    state.learned,
    state.curProject,
    syncProfileToCloud,
  ]);

  useEffect(() => {
    const el = textareaRef.current;
    if (!el) return;
    el.style.height = "auto";
    el.style.height = `${Math.min(el.scrollHeight, 160)}px`;
  }, [input]);

  const handleMainScroll = useCallback(() => {
    const el = mainRef.current;
    if (!el) return;
    const distanceFromBottom = el.scrollHeight - el.scrollTop - el.clientHeight;
    userScrolledUpRef.current = distanceFromBottom > 96;
    setShowScrollBottom(distanceFromBottom > 140);
  }, []);

  const scrollToBottom = useCallback(() => {
    const el = mainRef.current;
    if (!el) return;
    userScrolledUpRef.current = false;
    setShowScrollBottom(false);
    el.scrollTo({ top: el.scrollHeight, behavior: "smooth" });
  }, []);

  const handleStreamReveal = useCallback(() => {
    const el = mainRef.current;
    if (!el || userScrolledUpRef.current) return;
    el.scrollTop = el.scrollHeight;
  }, []);

  useEffect(() => {
    const el = mainRef.current;
    if (!el) return;
    if (prevChatIdRef.current !== state.cur) {
      prevChatIdRef.current = state.cur;
      userScrolledUpRef.current = false;
      setShowScrollBottom(false);
      el.scrollTop = el.scrollHeight;
      return;
    }
    if (!userScrolledUpRef.current) {
      el.scrollTop = el.scrollHeight;
    }
  }, [state.chats, state.cur, busy]);

  useEffect(() => {
    const onDocClick = (e: MouseEvent) => {
      const target = e.target as Node | null;
      if (
        menuOpen &&
        target &&
        !menuRef.current?.contains(target) &&
        !plusBtnRef.current?.contains(target)
      ) {
        setMenuOpen(false);
      }
      if (
        modelMenuOpen &&
        target &&
        !modelMenuRef.current?.contains(target) &&
        !modelBtnRef.current?.contains(target)
      ) {
        setModelMenuOpen(false);
      }
    };
    const onKeyDown = (e: KeyboardEvent) => {
      if ((e.metaKey || e.ctrlKey) && e.shiftKey && e.key.toLowerCase() === "x") {
        e.preventDefault();
        setStarkOpen((open) => !open);
        return;
      }
      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === "k") {
        e.preventDefault();
        setSearchModalOpen((open) => !open);
        return;
      }
      if (e.key === "Escape") {
        setMenuOpen(false);
        setModelMenuOpen(false);
        setMobileSideOpen(false);
        setPasteOpen(false);
        setConverterOpen(false);
        setSearchModalOpen(false);
        setSettingsOpen(false);
        setStarkOpen(false);
        setRenamingChatId(null);
      }
    };
    document.addEventListener("click", onDocClick);
    window.addEventListener("keydown", onKeyDown);
    return () => {
      document.removeEventListener("click", onDocClick);
      window.removeEventListener("keydown", onKeyDown);
    };
  }, [menuOpen, modelMenuOpen]);

  const currentChat =
    state.chats.find((c) => c.id === state.cur) ?? state.chats[0];

  const activeProject =
    state.projects.find(
      (p) => p.id === (currentChat.projectId || state.curProject)
    ) ??
    state.projects.find((p) => p.id === state.curProject) ??
    state.projects[0];

  const savedChats = useMemo(
    () => state.chats.filter((c) => !c.temporary && c.msgs.length > 0),
    [state.chats]
  );

  const sortedChats = useMemo(() => {
    const base = filterByProject
      ? savedChats.filter(
          (c) => (c.projectId || state.curProject) === state.curProject
        )
      : savedChats;
    return [...base].sort((a, b) => {
      const pinDiff = Number(Boolean(b.pinned)) - Number(Boolean(a.pinned));
      if (pinDiff !== 0) return pinDiff;
      return (b.updatedAt || 0) - (a.updatedAt || 0);
    });
  }, [savedChats, filterByProject, state.curProject]);

  const modalSearchResults = useMemo(() => {
    const q = searchModalQuery.trim().toLowerCase();
    const pool = [...savedChats].sort(
      (a, b) => (b.updatedAt || 0) - (a.updatedAt || 0)
    );
    if (!q) return pool.slice(0, 15);
    return pool.filter(
      (c) =>
        c.title.toLowerCase().includes(q) ||
        c.msgs.some((m) => m.text.toLowerCase().includes(q))
    );
  }, [savedChats, searchModalQuery]);

  const isHomeEmpty =
    activeSection === "chats" && currentChat.msgs.length === 0;

  useEffect(() => {
    if (!authReady || !firebaseUser || needsOnboarding || !isHomeEmpty) return;
    setGreetingNow(new Date());
    const id = setInterval(() => setGreetingNow(new Date()), 30_000);
    return () => clearInterval(id);
  }, [authReady, firebaseUser, needsOnboarding, isHomeEmpty]);

  const stopSpeak = () => {
    ttsAbortRef.current?.abort();
    ttsAbortRef.current = null;
    if (audioRef.current) {
      try {
        audioRef.current.pause();
        audioRef.current.src = "";
      } catch {
        // Ignore
      }
      audioRef.current = null;
    }
    try {
      window.speechSynthesis?.cancel();
    } catch {
      // Ignore
    }
    setSpeakingMsgId(null);
  };

  const speakBrowserFallback = (text: string, msgId?: string) => {
    try {
      const syn = window.speechSynthesis;
      if (!syn) {
        setSpeakingMsgId(null);
        return;
      }
      const clean = text
        .replace(/```[\s\S]*?(```|$)/g, " Code block shown on screen. ")
        .replace(
          /<(?:opus|flame)_(?:artifact|image_edit)[\s\S]*?<\/(?:opus|flame)_(?:artifact|image_edit)>/gi,
          " Interactive artifact ready on screen. "
        )
        .replace(/[*#_`]/g, "")
        .trim();
      if (!clean) {
        setSpeakingMsgId(null);
        return;
      }
      syn.cancel();
      const utterance = new SpeechSynthesisUtterance(clean.slice(0, 1600));
      utterance.rate = 1.03;
      utterance.onend = () => setSpeakingMsgId(null);
      utterance.onerror = () => setSpeakingMsgId(null);
      if (msgId) setSpeakingMsgId(msgId);
      syn.speak(utterance);
    } catch {
      setSpeakingMsgId(null);
    }
  };

  const speak = async (text: string, msgId = "talk") => {
    if (speakingMsgId === msgId) {
      stopSpeak();
      return;
    }
    stopSpeak();
    setSpeakingMsgId(msgId);

    const ac = new AbortController();
    ttsAbortRef.current = ac;
    try {
      const res = await fetch("/api/opus/tts", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        signal: ac.signal,
        body: JSON.stringify({ text, voiceName: "Kore" }),
      });
      if (!res.ok) throw new Error("TTS fallback");
      const data = (await res.json()) as {
        audioBase64?: string;
        mimeType?: string;
      };
      if (!data.audioBase64) throw new Error("Empty TTS");
      if (ac.signal.aborted) return;

      const audio = new Audio(
        `data:${data.mimeType || "audio/wav"};base64,${data.audioBase64}`
      );
      audioRef.current = audio;
      audio.onended = () => {
        if (audioRef.current === audio) {
          audioRef.current = null;
          setSpeakingMsgId(null);
        }
      };
      audio.onerror = () => {
        if (audioRef.current === audio) {
          audioRef.current = null;
          speakBrowserFallback(text, msgId);
        }
      };
      await audio.play();
    } catch (err) {
      if ((err as { name?: string })?.name === "AbortError") {
        setSpeakingMsgId(null);
        return;
      }
      speakBrowserFallback(text, msgId);
    }
  };

  const handleNewChat = (projectIdOverride?: string, temporary = false) => {
    if (busy) {
      abortRef.current?.abort();
    }
    const projId = projectIdOverride || state.curProject;
    const fresh = createBlankChat(projId, temporary);
    setState((prev) => ({
      ...prev,
      curProject: projId,
      chats: [fresh, ...prev.chats.filter((c) => c.msgs.length > 0)],
      cur: fresh.id,
    }));
    setActiveSection("chats");
    setActiveArtifact(null);
    setArtifactExpanded(false);
    setMobileSideOpen(false);
    setEditingMsgId(null);
    setTimeout(() => textareaRef.current?.focus(), 40);
  };

  const handleToggleTemporary = () => {
    if (currentChat.msgs.length === 0) {
      setState((prev) => ({
        ...prev,
        chats: prev.chats.map((c) =>
          c.id === currentChat.id
            ? {
                ...c,
                temporary: !c.temporary,
                title: !c.temporary ? "Temporary chat" : "New chat",
              }
            : c
        ),
      }));
    } else {
      handleNewChat(state.curProject, !currentChat.temporary);
    }
  };

  const handleDeleteChat = (id: string) => {
    if (busy && id === currentChat.id) {
      abortRef.current?.abort();
    }
    if (uidRef.current) {
      void deleteUserChat(uidRef.current, id);
    }
    setState((prev) => {
      const remaining = prev.chats.filter((c) => c.id !== id);
      if (remaining.length === 0) {
        const fresh = createBlankChat(prev.curProject);
        return { ...prev, chats: [fresh], cur: fresh.id };
      }
      const nextCur = prev.cur === id ? remaining[0].id : prev.cur;
      return { ...prev, chats: remaining, cur: nextCur };
    });
  };

  const handleTogglePinChat = (id: string) => {
    setState((prev) => {
      const nextChats = prev.chats.map((c) =>
        c.id === id ? { ...c, pinned: !c.pinned } : c
      );
      const updated = nextChats.find((c) => c.id === id);
      if (uidRef.current && updated && !updated.temporary && updated.msgs.length > 0) {
        void saveUserChat(uidRef.current, updated);
      }
      return { ...prev, chats: nextChats };
    });
  };

  const handleCommitRenameChat = (id: string) => {
    const clean = renameDraft.trim();
    if (clean) {
      setState((prev) => {
        const nextChats = prev.chats.map((c) =>
          c.id === id ? { ...c, title: clean.slice(0, 80) } : c
        );
        const updated = nextChats.find((c) => c.id === id);
        if (uidRef.current && updated && !updated.temporary && updated.msgs.length > 0) {
          void saveUserChat(uidRef.current, updated);
        }
        return { ...prev, chats: nextChats };
      });
    }
    setRenamingChatId(null);
  };

  const handleBranchFromMessage = (msgIndex: number) => {
    const sliced = currentChat.msgs.slice(0, msgIndex + 1);
    if (sliced.length === 0) return;
    const branched: ChatSession = {
      id: createId(),
      title: `${
        currentChat.title === "New chat" ? "opusAi Chat" : currentChat.title
      } (branch)`.slice(0, 60),
      projectId: currentChat.projectId || state.curProject,
      msgs: sliced.map((m) => ({ ...m, id: createId() })),
      updatedAt: Date.now(),
      temporary: currentChat.temporary,
    };
    setState((prev) => ({
      ...prev,
      chats: [branched, ...prev.chats],
      cur: branched.id,
    }));
    if (uidRef.current && !branched.temporary) {
      void saveUserChat(uidRef.current, branched);
    }
    setActiveArtifact(null);
    setArtifactExpanded(false);
  };

  const learnFromExchange = async (
    userText: string,
    assistantText: string,
    currentState: FlameState
  ) => {
    if (!currentState.learn) return;
    if (
      !userText ||
      userText.length < 14 ||
      !assistantText ||
      assistantText.length < 20
    ) {
      return;
    }

    try {
      const known = currentState.learned;
      const prompt = `You maintain automatic long-term memory for opusAi. From the conversation exchange below, extract at most 2 concise, durable facts or user preferences worth remembering across future chats (e.g. tech stack, frameworks, coding style, formatting preferences, recurring bugs/patterns, active project context, preferred tone/role). Skip one-off questions, anything already listed, and any sensitive private data. Reply ONLY with JSON {"learned":["short crisp sentence"]} or {"learned":[]} when nothing durable applies.\n\nAlready known:\n${
        known.join("\n") || "(none)"
      }\n\nUser: ${userText.slice(0, 1500)}\nopusAi: ${assistantText.slice(
        0,
        700
      )}`;

      const res = await fetch("/api/flame/json", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ prompt, tier: "quick" }),
      });
      if (!res.ok) return;
      const json = (await res.json()) as { data?: { learned?: unknown[] } };
      const candidates = Array.isArray(json.data?.learned)
        ? json.data.learned
        : [];
      const additions = candidates
        .filter(
          (x): x is string =>
            typeof x === "string" &&
            x.trim().length > 4 &&
            x.trim().length < 170 &&
            !known.some((k) => k.toLowerCase() === x.trim().toLowerCase())
        )
        .map((x) => x.trim());

      if (additions.length > 0) {
        setState((prev) => {
          const existingLower = new Set(prev.learned.map((l) => l.toLowerCase()));
          const uniqueNew = additions.filter(
            (a) => !existingLower.has(a.toLowerCase())
          );
          if (uniqueNew.length === 0) return prev;
          return {
            ...prev,
            n: (prev.n || 0) + 1,
            learned: [...prev.learned, ...uniqueNew].slice(-40),
          };
        });
      }
    } catch {
      // Non-critical background memory extraction
    }
  };

  const persistFinishedChat = (targetChatId: string, chatsList: ChatSession[]) => {
    const uid = uidRef.current;
    if (!uid) return;
    const chat = chatsList.find((c) => c.id === targetChatId);
    if (!chat || chat.temporary || chat.msgs.length === 0) return;
    void saveUserChat(uid, chat);
  };

  const sendPrompt = async (
    rawQuery: string,
    options?: {
      redo?: boolean;
      redoTargetIdx?: number;
      replaceUserMsgId?: string;
      overrideMode?: FlameMode;
      overrideTier?: 0 | 1 | 2 | 3 | 4 | 5;
      overrideEffort?: EffortLevel;
      newChat?: boolean;
      forceCouncil?: boolean;
      inlineAttachment?: PendingAttachment;
    }
  ) => {
    if (busy) return;
    let trimmed = rawQuery.trim();

    const iqbalMatch = trimmed.match(/^\/iqbal(?:\s+([\s\S]+))?$/i);
    if (iqbalMatch) {
      const iqbalTask = (iqbalMatch[1] || "").trim();
      if (!iqbalTask) {
        setInput("");
        if (textareaRef.current) {
          textareaRef.current.style.height = "auto";
        }
        setState((prev) => ({ ...prev, mode: "iqbal", tier: 3, effort: "max" }));
        setStarkOpen(true);
        return;
      }
      trimmed = iqbalTask;
      options = {
        ...options,
        overrideMode: "iqbal",
        overrideTier: 3,
        overrideEffort: "max",
      };
      setState((prev) => ({ ...prev, mode: "iqbal", tier: 3, effort: "max" }));
    } else if (/^\/(?:foundry|workshop|jarvis|opus-?nitrogen|nitrogen|circuit-?lab|os-?lab)$/i.test(trimmed)) {
      setInput("");
      if (textareaRef.current) {
        textareaRef.current.style.height = "auto";
      }
      setStarkOpen(true);
      return;
    }

    setActiveSection("chats");
    const redo = Boolean(options?.redo);
    const activeAttachments = options?.inlineAttachment
      ? [options.inlineAttachment]
      : attachments;
    if (
      activeAttachments.some(
        (a) => a.uploadPhase === "uploading" || a.uploadPhase === "processing"
      )
    ) {
      setUploadNotice("Please wait for the MP4 video upload to finish before sending.");
      return;
    }

    const readyAttachments = activeAttachments.filter(
      (a) => a.uploadPhase !== "error"
    );

    if (
      !trimmed &&
      readyAttachments.length === 0 &&
      !redo &&
      !options?.replaceUserMsgId
    ) {
      if (activeAttachments.some((a) => a.uploadPhase === "error")) {
        setUploadNotice("Remove the failed upload or attach a valid file before sending.");
      }
      return;
    }

    setUploadNotice(null);
    userScrolledUpRef.current = false;
    setShowScrollBottom(false);

    const startFreshChat =
      Boolean(options?.newChat) && !redo && !options?.replaceUserMsgId;
    const baseChat = startFreshChat
      ? createBlankChat(state.curProject, currentChat.temporary)
      : currentChat;
    if (baseChat.ended && !startFreshChat) {
      setEditingMsgId(null);
      setEditingMsgDraft("");
      return;
    }

    if (containsInappropriateLanguage(trimmed)) {
      stopSpeak();
      const chatIdToEnd = baseChat.id;
      const userTurn: ChatMessage = {
        id: createId(),
        role: "user",
        text: trimmed,
      };
      const kindCloseMsg: ChatMessage = {
        id: createId(),
        role: "assistant",
        text: ENDED_CHAT_KIND_NOTICE,
        modelMeta: {
          model: "moderation",
          modelLabel: "opusAi Kindness Guard",
          thinkingLevel: "OFF",
          taskType: "Chat Ended",
          reason: "Ended due to inappropriate language",
        },
      };
      const existingBaseMsgs = options?.replaceUserMsgId
        ? baseChat.msgs.slice(
            0,
            Math.max(
              0,
              baseChat.msgs.findIndex((m) => m.id === options.replaceUserMsgId)
            )
          )
        : baseChat.msgs;
      const endedMsgs = [...existingBaseMsgs, userTurn, kindCloseMsg];
      const nextEndedTitle =
        baseChat.title === "New chat" || baseChat.title === "Temporary chat"
          ? "Ended chat"
          : baseChat.title;

      setState((prev) => {
        const exists = prev.chats.some((c) => c.id === chatIdToEnd);
        const updatedList = (exists
          ? prev.chats
          : [baseChat, ...prev.chats.filter((c) => c.msgs.length > 0)]
        ).map((c) =>
          c.id === chatIdToEnd
            ? {
                ...c,
                title: nextEndedTitle,
                msgs: endedMsgs,
                ended: true,
                endedAt: Date.now(),
                endedReason: "Chat ended due to inappropriate language.",
                updatedAt: Date.now(),
              }
            : c
        );
        persistFinishedChat(chatIdToEnd, updatedList);
        return {
          ...prev,
          cur: chatIdToEnd,
          chats: updatedList,
        };
      });
      setInput("");
      setAttachments([]);
      setEditingMsgId(null);
      setEditingMsgDraft("");
      if (textareaRef.current) {
        textareaRef.current.style.height = "auto";
      }
      return;
    }

    const chatId = baseChat.id;
    const assistantMsgId = createId();

    let snapshotForApi: FlameState = {
      ...state,
      ...(options?.overrideMode ? { mode: options.overrideMode } : {}),
      ...(typeof options?.overrideTier === "number"
        ? { tier: options.overrideTier }
        : {}),
      ...(options?.overrideEffort ? { effort: options.overrideEffort } : {}),
      ...(startFreshChat
        ? {
            cur: baseChat.id,
            chats: [baseChat, ...state.chats.filter((c) => c.msgs.length > 0)],
          }
        : {}),
    };

    if (startFreshChat) {
      setActiveArtifact(null);
      setArtifactExpanded(false);
      setMobileSideOpen(false);
      setEditingMsgId(null);
    }

    const useCouncil =
      Boolean(options?.forceCouncil) || TIERS[snapshotForApi.tier] === "council";

    let updatedMsgs: ChatMessage[] = [...baseChat.msgs];
    let pendingImages: Array<{ url: string; mimeType: string; base64: string }> =
      [];
    let lastUserTextForLearn = "";
    let redoWasVideoGen = false;
    let redoVideoAspect: "16:9" | "9:16" = videoAspectRatio;
    let redoVideoDuration: string = videoDuration;

    if (options?.replaceUserMsgId) {
      const targetIdx = updatedMsgs.findIndex(
        (m) => m.id === options.replaceUserMsgId
      );
      if (targetIdx === -1) return;
      const targetMsg = updatedMsgs[targetIdx];
      const nextUserMsg: ChatMessage = {
        ...targetMsg,
        text: trimmed || targetMsg.text,
      };
      if (nextUserMsg.images?.length) {
        pendingImages = nextUserMsg.images
          .map((im) => ({
            url: im.url,
            mimeType: im.mimeType,
            base64: im.url.split(",")[1] || "",
          }))
          .filter((x) => Boolean(x.base64));
      } else if (nextUserMsg.img && nextUserMsg.imgMime) {
        const b64 = nextUserMsg.img.split(",")[1];
        if (b64) {
          pendingImages = [
            { url: nextUserMsg.img, mimeType: nextUserMsg.imgMime, base64: b64 },
          ];
        }
      }
      lastUserTextForLearn = nextUserMsg.text;
      updatedMsgs = [...updatedMsgs.slice(0, targetIdx), nextUserMsg];
      const assistantPlaceholder: ChatMessage = {
        id: assistantMsgId,
        role: "assistant",
        text: "",
        steps: [],
        thoughts: "",
      };
      snapshotForApi = {
        ...snapshotForApi,
        chats: snapshotForApi.chats.map((c) =>
          c.id === chatId
            ? {
                ...c,
                updatedAt: Date.now(),
                msgs: [...updatedMsgs, assistantPlaceholder],
              }
            : c
        ),
      };
      setState(snapshotForApi);
      setEditingMsgId(null);
      setEditingMsgDraft("");
    } else if (!redo) {
      const attachedFiles = readyAttachments
        .map((a) => a.file)
        .filter((f): f is AttachedFile => Boolean(f));
      const attachedImages = readyAttachments
        .filter((a) => Boolean(a.url && a.base64 && a.mimeType))
        .map((a) => ({
          url: a.url!,
          mimeType: a.mimeType!,
          base64: a.base64!,
        }));

      pendingImages = attachedImages;

      const userMsgId = createId();
      const userMsg: ChatMessage = {
        id: userMsgId,
        role: "user",
        text:
          trimmed ||
          (attachedFiles.length > 0
            ? "(file)"
            : attachedImages.length > 0
            ? "(image)"
            : ""),
      };

      if (attachedFiles.length === 1) {
        userMsg.file = attachedFiles[0];
      }
      if (attachedFiles.length > 0) {
        userMsg.files = attachedFiles;
      }
      if (attachedImages.length > 0) {
        userMsg.img = attachedImages[0].url;
        userMsg.imgMime = attachedImages[0].mimeType;
        userMsg.hasImg = true;
        userMsg.images = attachedImages.map((im) => ({
          url: im.url,
          mimeType: im.mimeType,
        }));
      }

      setJustSentMsgId(userMsgId);
      setTimeout(() => setJustSentMsgId(null), 500);

      lastUserTextForLearn = userMsg.text;
      updatedMsgs = [...updatedMsgs, userMsg];
      const nextTitle =
        baseChat.title === "New chat" || baseChat.title === "Temporary chat"
          ? (
              trimmed ||
              attachedFiles[0]?.name ||
              "opusAi Workspace"
            ).slice(0, 48)
          : baseChat.title;

      const assistantPlaceholder: ChatMessage = {
        id: assistantMsgId,
        role: "assistant",
        text: "",
        steps: [],
        thoughts: "",
      };
      const nextMsgsWithPlaceholder = [...updatedMsgs, assistantPlaceholder];

      snapshotForApi = {
        ...snapshotForApi,
        chats: snapshotForApi.chats.map((c) =>
          c.id === chatId
            ? {
                ...c,
                title: nextTitle,
                updatedAt: Date.now(),
                msgs: nextMsgsWithPlaceholder,
              }
            : c
        ),
      };
      setState(snapshotForApi);
      if (!options?.inlineAttachment) {
        setAttachments([]);
        setInput("");
        if (textareaRef.current) {
          textareaRef.current.style.height = "auto";
        }
      }
    } else {
      const cutEnd =
        typeof options?.redoTargetIdx === "number"
          ? options.redoTargetIdx
          : updatedMsgs.length > 0 &&
            updatedMsgs[updatedMsgs.length - 1].role === "assistant"
          ? updatedMsgs.length - 1
          : updatedMsgs.length;
      const targetAssistant = updatedMsgs[cutEnd];
      if (targetAssistant?.role === "assistant" && targetAssistant.generatedVideo) {
        redoWasVideoGen = true;
        redoVideoAspect = targetAssistant.generatedVideo.aspectRatio || videoAspectRatio;
        redoVideoDuration = targetAssistant.generatedVideo.duration || videoDuration;
      }
      const cleaned = updatedMsgs.slice(0, cutEnd);
      updatedMsgs = cleaned;
      const lastUser = [...cleaned].reverse().find((m) => m.role === "user");
      lastUserTextForLearn = lastUser?.text || "";
      if (lastUser?.images?.length) {
        pendingImages = lastUser.images
          .map((im) => ({
            url: im.url,
            mimeType: im.mimeType,
            base64: im.url.split(",")[1] || "",
          }))
          .filter((x) => Boolean(x.base64));
      } else if (lastUser?.img && lastUser.imgMime) {
        const b64 = lastUser.img.split(",")[1];
        if (b64) {
          pendingImages = [
            { url: lastUser.img, mimeType: lastUser.imgMime, base64: b64 },
          ];
        }
      }
      const nextMsgsWithPlaceholder: ChatMessage[] = [
        ...cleaned,
        {
          id: assistantMsgId,
          role: "assistant",
          text: "",
          steps: [],
          thoughts: "",
        },
      ];
      snapshotForApi = {
        ...snapshotForApi,
        chats: snapshotForApi.chats.map((c) =>
          c.id === chatId
            ? { ...c, updatedAt: Date.now(), msgs: nextMsgsWithPlaceholder }
            : c
        ),
      };
      setState(snapshotForApi);
    }

    const latestUserRecord = [...updatedMsgs].reverse().find((m) => m.role === "user");
    const latestUserFiles = latestUserRecord?.files?.length
      ? latestUserRecord.files
      : latestUserRecord?.file
      ? [latestUserRecord.file]
      : [];
    const hasVideoAttachment = updatedMsgs.some((m) => {
      const fs = m.files?.length ? m.files : m.file ? [m.file] : [];
      return fs.some((f) => Boolean(f.fileUri && f.mimeType?.startsWith("video/")));
    });
    const hasTextOrPdfAttachment = latestUserFiles.some((f) =>
      Boolean(f.text || f.base64)
    );
    const hasCurrentVideoAttachment = latestUserFiles.some((f) =>
      Boolean(f.fileUri && f.mimeType?.startsWith("video/"))
    );

    const autoVideoGenIntent =
      snapshotForApi.mode === "auto" &&
      !hasCurrentVideoAttachment &&
      !hasTextOrPdfAttachment &&
      /\b(generate|create|make|render|produce)\b[\s\S]{0,35}\b(video|mp4|clip|footage|scene|movie)\b/i.test(
        lastUserTextForLearn
      ) &&
      !/\b(html|canvas|game|app|website|artifact|code|python|react|css|javascript|script|player|call|editor|downloader|viral|tutorial|prompt|idea|ideas)\b/i.test(
        lastUserTextForLearn
      );

    const isVideoGenRequest =
      snapshotForApi.mode !== "iqbal" &&
      !useCouncil &&
      (redoWasVideoGen ||
        snapshotForApi.mode === "video" ||
        autoVideoGenIntent);

    const controller = new AbortController();
    abortRef.current = controller;
    const startMs = Date.now();
    setBusy(true);

    if (isVideoGenRequest) {
      const aspect = redoWasVideoGen ? redoVideoAspect : videoAspectRatio;
      const duration = redoWasVideoGen ? redoVideoDuration : videoDuration;
      const genPrompt = lastUserTextForLearn.trim();

      const updateVideoMessage = (
        vid: GeneratedVideoData,
        extra?: {
          steps?: ExecutionStep[];
          elapsedMs?: number;
          modelMeta?: ModelSelectionMeta;
        }
      ) => {
        setState((prev) => {
          const nextChats = prev.chats.map((c) =>
            c.id === chatId
              ? {
                  ...c,
                  updatedAt: Date.now(),
                  msgs: c.msgs.map((m) =>
                    m.id === assistantMsgId
                      ? {
                          ...m,
                          generatedVideo: vid,
                          steps: extra?.steps ?? m.steps,
                          elapsedMs: extra?.elapsedMs ?? m.elapsedMs,
                          modelMeta: extra?.modelMeta ?? m.modelMeta,
                        }
                      : m
                  ),
                }
              : c
          );
          if (vid.status !== "generating") {
            persistFinishedChat(chatId, nextChats);
          }
          return { ...prev, chats: nextChats };
        });
      };

      const abortableWait = (ms: number) =>
        new Promise<void>((resolve, reject) => {
          if (controller.signal.aborted) {
            reject(Object.assign(new Error("Aborted"), { name: "AbortError" }));
            return;
          }
          const t = setTimeout(() => {
            controller.signal.removeEventListener("abort", onAbort);
            resolve();
          }, ms);
          const onAbort = () => {
            clearTimeout(t);
            reject(Object.assign(new Error("Aborted"), { name: "AbortError" }));
          };
          controller.signal.addEventListener("abort", onAbort, { once: true });
        });

      try {
        if (!genPrompt || genPrompt === "(image)" || genPrompt === "(file)") {
          updateVideoMessage({
            status: "failed",
            prompt: "",
            aspectRatio: aspect,
            duration,
            errorType: "generic",
            error: "Please describe the video scene you want Veo to generate.",
          });
          return;
        }

        updateVideoMessage(
          {
            status: "generating",
            prompt: genPrompt,
            aspectRatio: aspect,
            duration,
            statusMessage: "Submitting prompt to Veo (gemini-omni-1.2-flash)…",
          },
          {
            steps: [
              {
                id: "route",
                label: "Routing to Veo video generator",
                status: "done",
                detail: `gemini-omni-1.2-flash · ${aspect} · ${duration}`,
              },
              {
                id: "veo_gen",
                label: "Rendering MP4 video",
                status: "running",
                detail: pendingImages[0] ? "Image-to-video" : "Text-to-video",
              },
            ],
          }
        );

        const startRes = await fetch("/api/opus/generate-video", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          signal: controller.signal,
          body: JSON.stringify({
            prompt: genPrompt,
            aspectRatio: aspect,
            duration,
            image: pendingImages[0]
              ? {
                  data: pendingImages[0].base64,
                  mimeType: pendingImages[0].mimeType,
                }
              : undefined,
          }),
        });

        const startJson = (await startRes.json().catch(() => ({}))) as {
          interactionId?: string;
          status?: string;
          error?: string;
          errorType?: GeneratedVideoData["errorType"];
        };

        if (!startRes.ok || !startJson.interactionId) {
          updateVideoMessage(
            {
              status: "failed",
              prompt: genPrompt,
              aspectRatio: aspect,
              duration,
              errorType: startJson.errorType || "generic",
              error: startJson.error || `Video generation failed (${startRes.status})`,
            },
            {
              elapsedMs: Date.now() - startMs,
              steps: [
                {
                  id: "route",
                  label: "Routing to Veo video generator",
                  status: "done",
                  detail: "gemini-omni-1.2-flash",
                },
                {
                  id: "veo_gen",
                  label: "Rendering MP4 video",
                  status: "done",
                  detail: "Blocked",
                },
              ],
            }
          );
          return;
        }

        const interactionId = startJson.interactionId;
        updateVideoMessage({
          status: "generating",
          interactionId,
          prompt: genPrompt,
          aspectRatio: aspect,
          duration,
          statusMessage: "Rendering frames & audio in Veo… this can take 20–90 seconds.",
        });

        const maxPolls = 75;
        let finished = false;
        for (let poll = 0; poll < maxPolls; poll++) {
          await abortableWait(2500);
          const statusRes = await fetch(
            `/api/opus/video-status/${encodeURIComponent(interactionId)}`,
            { signal: controller.signal }
          );
          const statusJson = (await statusRes.json().catch(() => ({}))) as {
            status?: string;
            videoUrl?: string;
            mimeType?: string;
            error?: string;
            errorType?: GeneratedVideoData["errorType"];
          };

          if (statusJson.status === "completed" && statusJson.videoUrl) {
            const elapsedMs = Date.now() - startMs;
            updateVideoMessage(
              {
                status: "completed",
                interactionId,
                prompt: genPrompt,
                aspectRatio: aspect,
                duration,
                videoUrl: statusJson.videoUrl,
                mimeType: statusJson.mimeType || "video/mp4",
              },
              {
                elapsedMs,
                steps: [
                  {
                    id: "route",
                    label: "Routing to Veo video generator",
                    status: "done",
                    detail: `gemini-omni-1.2-flash · ${aspect}`,
                  },
                  {
                    id: "veo_gen",
                    label: "Rendered 720p MP4 video",
                    status: "done",
                    detail: `${(elapsedMs / 1000).toFixed(1)}s`,
                  },
                ],
                modelMeta: {
                  model: "gemini-omni-1.2-flash",
                  modelLabel: "Veo · Gemini Omni Flash",
                  thinkingLevel: "VIDEO",
                  taskType: "Video Generation",
                  reason: "Routed to Veo for 720p MP4 generation",
                },
              }
            );
            finished = true;
            break;
          }

          if (!statusRes.ok || statusJson.status === "failed") {
            updateVideoMessage(
              {
                status: "failed",
                interactionId,
                prompt: genPrompt,
                aspectRatio: aspect,
                duration,
                errorType: statusJson.errorType || "generic",
                error: statusJson.error || "Video generation failed.",
              },
              {
                elapsedMs: Date.now() - startMs,
                steps: [
                  {
                    id: "route",
                    label: "Routing to Veo video generator",
                    status: "done",
                  },
                  {
                    id: "veo_gen",
                    label: "Rendering MP4 video",
                    status: "done",
                    detail: "Failed",
                  },
                ],
              }
            );
            finished = true;
            break;
          }
        }

        if (!finished) {
          updateVideoMessage({
            status: "failed",
            interactionId,
            prompt: genPrompt,
            aspectRatio: aspect,
            duration,
            errorType: "timeout",
            error: "Video generation timed out while polling. Tap Retry to try again.",
          });
        }
      } catch (err) {
        const isAbort = (err as { name?: string })?.name === "AbortError";
        updateVideoMessage({
          status: "failed",
          prompt: genPrompt,
          aspectRatio: aspect,
          duration,
          errorType: "generic",
          error: isAbort
            ? "Video generation stopped."
            : err instanceof Error
            ? err.message
            : "Video generation failed.",
        });
      } finally {
        setBusy(false);
        abortRef.current = null;
      }
      return;
    }

    const recentHistory = updatedMsgs.slice(-20);
    const mappedContents = recentHistory
      .map((m, idx) => {
        const isLastUser = idx === recentHistory.length - 1 && m.role === "user";
        const parts: Array<{
          text?: string;
          inlineData?: { mimeType: string; data: string };
          fileData?: { fileUri: string; mimeType: string };
        }> = [];

        if (isLastUser && pendingImages.length > 0) {
          for (const im of pendingImages) {
            parts.push({ inlineData: { mimeType: im.mimeType, data: im.base64 } });
          }
        }

        const msgFiles = m.files?.length ? m.files : m.file ? [m.file] : [];
        let textPart = m.text || "";

        if (m.role === "assistant" && !textPart.trim() && !m.generatedVideo) {
          return null;
        }
        if (m.role === "assistant" && textPart === "(stopped)") {
          return null;
        }

        for (const f of msgFiles) {
          if (f.fileUri && f.mimeType) {
            parts.push({
              fileData: { fileUri: f.fileUri, mimeType: f.mimeType },
            });
          } else if (isLastUser && f.base64 && f.mimeType === "application/pdf") {
            parts.push({
              inlineData: { mimeType: "application/pdf", data: f.base64 },
            });
          } else if (f.text) {
            textPart += `\n\n[Attached file: ${f.name}]\n${f.text}\n[End of file]`;
          } else if (f.mimeType === "application/pdf" && !isLastUser) {
            textPart = `[Attached PDF earlier: ${f.name}] ${textPart}`;
          }
        }

        if (m.hasImg && !isLastUser) {
          textPart = `[Attached an image earlier] ${textPart}`;
        }

        if (m.role === "assistant" && !textPart.trim() && m.generatedVideo) {
          textPart = `[Video request: ${m.generatedVideo.prompt || "MP4 video"}]`;
        }

        if (textPart.trim()) {
          parts.push({ text: textPart });
        } else if (parts.length === 0) {
          parts.push({ text: "(attachment)" });
        }
        return {
          role: (m.role === "assistant" ? "model" : "user") as "user" | "model",
          parts,
        };
      })
      .filter((entry): entry is NonNullable<typeof entry> => Boolean(entry));

    while (mappedContents.length > 1 && mappedContents[0].role === "model") {
      mappedContents.shift();
    }
    const apiContents = mappedContents;

    let accumulated = "";
    let thoughtTrace = "";
    let codeExecBlocks: CodeExecutionBlock[] = [];
    let stepsList: ExecutionStep[] = [];
    let perspectives: CollaborationPerspective[] | undefined;
    let sources: GroundingSource[] = [];
    let selectedMeta: ModelSelectionMeta | undefined;
    let totalElapsedMs: number | undefined;
    let failed = false;
    let latestChatsSnapshot = snapshotForApi.chats;

    const patchAssistantMessage = () => {
      setState((prev) => {
        const nextChats = prev.chats.map((c) =>
          c.id === chatId
            ? {
                ...c,
                updatedAt: Date.now(),
                msgs: c.msgs.map((m) =>
                  m.id === assistantMsgId
                    ? {
                        ...m,
                        text: accumulated,
                        sources: sources.length > 0 ? sources : m.sources,
                        modelMeta: selectedMeta ?? m.modelMeta,
                        steps: stepsList.length > 0 ? [...stepsList] : m.steps,
                        thoughts: thoughtTrace || m.thoughts,
                        codeExecutions:
                          codeExecBlocks.length > 0
                            ? [...codeExecBlocks]
                            : m.codeExecutions,
                        elapsedMs: totalElapsedMs ?? m.elapsedMs,
                        collaboration: perspectives
                          ? { perspectives }
                          : m.collaboration,
                      }
                    : m
                ),
              }
            : c
        );
        latestChatsSnapshot = nextChats;
        return { ...prev, chats: nextChats };
      });
    };

    const upsertStep = (incoming: ExecutionStep) => {
      const idx = stepsList.findIndex((s) => s.id === incoming.id);
      if (idx >= 0) {
        stepsList = stepsList.map((s, i) =>
          i === idx
            ? {
                ...s,
                ...incoming,
                detail: incoming.detail ?? s.detail,
              }
            : s
        );
      } else {
        stepsList = [...stepsList, incoming];
      }
    };

    const finalizeRunningSteps = () => {
      stepsList = stepsList.map((s) =>
        s.status === "running" ? { ...s, status: "done" } : s
      );
    };

    const requestedGoogleApps =
      !useCouncil && !isVideoGenRequest
        ? detectGoogleWorkspaceApps(lastUserTextForLearn, gmailEnabled)
        : [];
    const wantsGoogle = requestedGoogleApps.length > 0;
    const wantsMicrosoft =
      !useCouncil &&
      !isVideoGenRequest &&
      detectMicrosoftIntent(lastUserTextForLearn);
    const wantsApple =
      !useCouncil &&
      !isVideoGenRequest &&
      detectAppleMailOrMessagesIntent(lastUserTextForLearn);

    const setAppConnectPrompt = (
      provider: "google" | "microsoft" | "apple",
      reason: string,
      appsLabel?: string
    ) => {
      let snap: ChatSession[] = snapshotForApi.chats;
      const introText =
        provider === "microsoft"
          ? "Connect your Microsoft 365 account so opusAi can read your Outlook mail, calendar, OneDrive files, and Microsoft Teams messages."
          : provider === "apple"
          ? "Connect your iCloud / Apple Mail account or import Apple Messages exports so opusAi can read your real messages."
          : `Sign in with Google to grant read-only access to ${
              appsLabel || "Google Workspace"
            } so opusAi can read your real data.`;
      setState((prev) => {
        const nextChats = prev.chats.map((c) =>
          c.id === chatId
            ? {
                ...c,
                updatedAt: Date.now(),
                msgs: c.msgs.map((m) =>
                  m.id === assistantMsgId
                    ? {
                        ...m,
                        text: introText,
                        needsAppConnect: {
                          provider,
                          originalPrompt: lastUserTextForLearn,
                          reason,
                          appsLabel,
                        },
                        steps: [
                          {
                            id: `${provider}_connect`,
                            label: `${
                              provider === "microsoft"
                                ? "Microsoft 365"
                                : provider === "apple"
                                ? "Apple Mail & Messages"
                                : appsLabel || "Google Workspace"
                            } access required`,
                            status: "done" as const,
                            detail: "Connect account to proceed",
                          },
                        ],
                        elapsedMs: Date.now() - startMs,
                      }
                    : m
                ),
              }
            : c
        );
        snap = nextChats;
        return { ...prev, chats: nextChats };
      });
      setBusy(false);
      abortRef.current = null;
      persistFinishedChat(chatId, snap);
    };

    const collectedContexts: string[] = [];

    // 1. Google Workspace (Gmail, Drive, Calendar, Docs, Sheets, Slides, Tasks, Contacts, Forms, Meet, Classroom)
    if (wantsGoogle) {
      const googleToken = getGmailAccessToken();
      if (!googleToken) {
        if (!wantsMicrosoft && !wantsApple) {
          setAppConnectPrompt(
            "google",
            "Sign in with Google to grant read-only access across Gmail, Drive, Calendar, Docs, Sheets, Slides, Tasks, Contacts, Forms, Meet & Classroom.",
            "Google Workspace"
          );
          return;
        }
      } else {
        upsertStep({
          id: "google_workspace",
          label: "Checking Google Workspace apps",
          status: "running",
          detail: requestedGoogleApps.join(", "),
        });
        patchAssistantMessage();
        try {
          const gwData = await fetchGoogleWorkspaceContextForPrompt(
            googleToken,
            lastUserTextForLearn,
            gmailEnabled
          );
          if (gwData.formattedContext) {
            collectedContexts.push(gwData.formattedContext);
          }
          upsertStep({
            id: "google_workspace",
            label: "Read Google Workspace",
            status: "done",
            detail: gwData.summaryLabel || "Checked Google apps",
          });
          patchAssistantMessage();
        } catch (gwErr) {
          if (gwErr instanceof GmailAuthError) {
            clearGmailAccessToken();
            setAppConnectPrompt(
              "google",
              "Your Google Workspace authorization expired or lacks permission for all requested Google apps. Sign in with Google again to update permissions.",
              "Google Workspace"
            );
            return;
          }
          const errDetail =
            gwErr instanceof Error ? gwErr.message : "Google Workspace lookup failed";
          upsertStep({
            id: "google_workspace",
            label: "Google Workspace lookup failed",
            status: "done",
            detail: errDetail,
          });
          patchAssistantMessage();
          collectedContexts.push(
            `GOOGLE WORKSPACE LOOKUP ERROR: ${errDetail}. Inform the user honestly and suggest refreshing Google permissions in Connected Apps.`
          );
        }
      }
    }

    // 2. Microsoft 365 (Outlook Mail, Calendar, OneDrive, Teams Messages)
    if (wantsMicrosoft || externalApps.microsoftConnected) {
      if (wantsMicrosoft && !externalApps.microsoftConnected) {
        if (!wantsGoogle && !wantsApple) {
          setAppConnectPrompt(
            "microsoft",
            "Connect Microsoft 365 to let opusAi read Outlook Mail, Calendar, OneDrive files, and Microsoft Teams messages."
          );
          return;
        }
      } else if (externalApps.microsoftConnected && wantsMicrosoft) {
        upsertStep({
          id: "microsoft_365",
          label: "Checking Microsoft 365",
          status: "running",
          detail: "Outlook, Calendar, OneDrive & Teams",
        });
        patchAssistantMessage();
        try {
          const msCtx = await fetchMicrosoftContextForPrompt(lastUserTextForLearn);
          if (msCtx) collectedContexts.push(msCtx);
          upsertStep({
            id: "microsoft_365",
            label: "Read Microsoft 365",
            status: "done",
            detail: externalApps.microsoftAccount || "Connected",
          });
          patchAssistantMessage();
        } catch (msErr) {
          const errDetail =
            msErr instanceof Error ? msErr.message : "Microsoft lookup failed";
          upsertStep({
            id: "microsoft_365",
            label: "Microsoft 365 lookup failed",
            status: "done",
            detail: errDetail,
          });
          patchAssistantMessage();
          collectedContexts.push(`MICROSOFT 365 ERROR: ${errDetail}`);
        }
      }
    }

    // 3. Apple Mail (iCloud IMAP) & Apple Messages exports
    if (
      wantsApple ||
      externalApps.appleMailConnected ||
      externalApps.importedAppleNotesCount > 0
    ) {
      const hasAnyAppleSource =
        externalApps.appleMailConnected || externalApps.importedAppleNotesCount > 0;
      if (wantsApple && !hasAnyAppleSource) {
        if (!wantsGoogle && !wantsMicrosoft) {
          setAppConnectPrompt(
            "apple",
            "Connect iCloud Mail via Apple App-Specific Password or upload/paste Apple Messages exports in the Connected Apps hub."
          );
          return;
        }
      } else if (wantsApple && hasAnyAppleSource) {
        upsertStep({
          id: "apple_mail",
          label: "Checking Apple Mail & Messages",
          status: "running",
          detail: externalApps.appleMailAccount || "Imported Apple threads",
        });
        patchAssistantMessage();
        try {
          const appleCtx = await fetchAppleContextForPrompt(lastUserTextForLearn);
          if (appleCtx) collectedContexts.push(appleCtx);
          upsertStep({
            id: "apple_mail",
            label: "Read Apple Mail & Messages",
            status: "done",
            detail: externalApps.appleMailAccount || "Session imports",
          });
          patchAssistantMessage();
        } catch (appleErr) {
          const errDetail =
            appleErr instanceof Error ? appleErr.message : "Apple Mail lookup failed";
          upsertStep({
            id: "apple_mail",
            label: "Apple Mail lookup failed",
            status: "done",
            detail: errDetail,
          });
          patchAssistantMessage();
          collectedContexts.push(`APPLE MAIL ERROR: ${errDetail}`);
        }
      }
    }

    const connectedAppsContextStr =
      collectedContexts.length > 0 ? collectedContexts.join("\n\n") : undefined;

    const hasHistoryCode = updatedMsgs.some(
      (m) =>
        /```|=>|<(?:(?:opus|flame)_)?artifact/i.test(m.text) ||
        Boolean(m.codeExecutions?.length) ||
        Boolean(m.files?.length || m.file)
    );

    const systemInstruction = buildSystemInstruction(
      snapshotForApi,
      lastUserTextForLearn,
      activeProject,
      hasVideoAttachment,
      userProfile,
      connectedAppsContextStr,
      hasHistoryCode
    );

    const requestBody = JSON.stringify({
      systemInstruction,
      contents: apiContents,
      tier: TIERS[snapshotForApi.tier],
      effort: snapshotForApi.effort,
      mode: snapshotForApi.mode,
      webSearch: snapshotForApi.web,
      userContext: {
        uid: uidRef.current || "",
        email: userProfile?.email || firebaseUser?.email || "",
        birthday: userProfile?.birthday || pendingBirthdayRef.current || "",
        age:
          calculateAgeFromBirthday(
            userProfile?.birthday || pendingBirthdayRef.current
          ) ?? undefined,
      },
    });

    const endpoint = useCouncil ? "/api/opus/collaborate" : "/api/flame/chat";

    const sseController = new AbortController();
    const onOuterAbort = () => sseController.abort();
    controller.signal.addEventListener("abort", onOuterAbort, { once: true });

    try {
      const response = await fetch(endpoint, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        signal: sseController.signal,
        body: requestBody,
      });

      if (!response.ok || !response.body) {
        const errJson = (await response.json().catch(() => ({}))) as {
          error?: string;
        };
        throw new Error(errJson.error || `Request failed (${response.status})`);
      }

      const reader = response.body.getReader();
      const decoder = new TextDecoder();
      let buffer = "";
      let receivedAnyBytes = false;

      const processEvent = (evt: string) => {
        const lines = evt.split(/\r?\n/);
        for (const line of lines) {
          if (!line.startsWith("data:")) continue;
          const jsonStr = line.slice(5).trim();
          if (!jsonStr) continue;
          let parsed: {
            type?: string;
            endedChat?: boolean;
            text?: string;
            step?: ExecutionStep;
            perspectives?: CollaborationPerspective[];
            sources?: GroundingSource[];
            event?: {
              kind?: "code" | "result";
              language?: string;
              code?: string;
              outcome?: string;
              output?: string;
            };
            message?: string;
            model?: string;
            modelLabel?: string;
            thinkingLevel?: string;
            taskType?: string;
            reason?: string;
            elapsedMs?: number;
            startedAtMs?: number;
            holdUntilMs?: number;
          };
          try {
            parsed = JSON.parse(jsonStr);
          } catch {
            continue;
          }

          if (parsed.endedChat && parsed.text) {
            accumulated = parsed.text;
            totalElapsedMs = parsed.elapsedMs || Date.now() - startMs;
            finalizeRunningSteps();
            setState((prev) => {
              const nextChats = prev.chats.map((c) =>
                c.id === chatId
                  ? {
                      ...c,
                      ended: true,
                      endedAt: Date.now(),
                      endedReason: "Chat ended due to inappropriate language.",
                      updatedAt: Date.now(),
                      msgs: c.msgs.map((m) =>
                        m.id === assistantMsgId
                          ? {
                              ...m,
                              text: accumulated,
                              elapsedMs: totalElapsedMs,
                            }
                          : m
                      ),
                    }
                  : c
              );
              latestChatsSnapshot = nextChats;
              return { ...prev, chats: nextChats };
            });
          } else if (parsed.type === "step" && parsed.step) {
            upsertStep(parsed.step);
            patchAssistantMessage();
          } else if (
            parsed.type === "perspectives" &&
            Array.isArray(parsed.perspectives)
          ) {
            perspectives = parsed.perspectives;
            patchAssistantMessage();
          } else if (parsed.type === "thought" && parsed.text) {
            thoughtTrace += parsed.text;
            patchAssistantMessage();
          } else if (parsed.type === "code_exec" && parsed.event) {
            const ev = parsed.event;
            if (ev.kind === "code" && ev.code) {
              codeExecBlocks = [
                ...codeExecBlocks,
                {
                  id: createId(),
                  language: ev.language || "python",
                  code: ev.code,
                },
              ];
            } else if (ev.kind === "result") {
              if (codeExecBlocks.length > 0) {
                const lastIdx = codeExecBlocks.length - 1;
                codeExecBlocks = codeExecBlocks.map((b, i) =>
                  i === lastIdx
                    ? {
                        ...b,
                        outcome: ev.outcome || "OUTCOME_OK",
                        output: ev.output ?? "",
                      }
                    : b
                );
              } else {
                codeExecBlocks = [
                  {
                    id: createId(),
                    language: "python",
                    code: "",
                    outcome: ev.outcome || "OUTCOME_OK",
                    output: ev.output ?? "",
                  },
                ];
              }
            }
            patchAssistantMessage();
          } else if (parsed.type === "meta" && parsed.model && parsed.modelLabel) {
            selectedMeta = {
              model: parsed.model,
              modelLabel: parsed.modelLabel,
              thinkingLevel: parsed.thinkingLevel || "MEDIUM",
              taskType: parsed.taskType || "Task",
              reason: parsed.reason || "",
            };
            patchAssistantMessage();
          } else if (parsed.type === "delta" && parsed.text) {
            accumulated += parsed.text;
            patchAssistantMessage();
            const liveArt = getStreamingArtifact(accumulated, assistantMsgId);
            if (liveArt && liveArt.kind !== "svg") {
              setActiveArtifact(liveArt);
            }
          } else if (parsed.type === "sources" && Array.isArray(parsed.sources)) {
            sources = parsed.sources;
            patchAssistantMessage();
          } else if (parsed.type === "done") {
            totalElapsedMs = parsed.elapsedMs || Date.now() - startMs;
            finalizeRunningSteps();
            patchAssistantMessage();
          } else if (parsed.type === "error") {
            failed = true;
            finalizeRunningSteps();
            totalElapsedMs = Date.now() - startMs;
            const errMsg = parsed.message || "Unable to complete request.";
            accumulated = accumulated ? `${accumulated}\n\n${errMsg}` : errMsg;
            patchAssistantMessage();
          }
        }
      };

      while (true) {
        let readTimer: ReturnType<typeof setTimeout> | undefined;
        const waitMs = receivedAnyBytes ? 45000 : 25000;
        const readTimeout = new Promise<never>((_, reject) => {
          readTimer = setTimeout(() => {
            sseController.abort();
            reject(new Error("STREAM_STALL"));
          }, waitMs);
        });
        const { done, value } = await Promise.race([
          reader.read().finally(() => clearTimeout(readTimer)),
          readTimeout,
        ]);
        if (done) break;
        receivedAnyBytes = true;
        buffer += decoder.decode(value, { stream: true });
        const events = buffer.split(/\r?\n\r?\n/);
        buffer = events.pop() || "";
        for (const evt of events) {
          processEvent(evt);
        }
      }
      if (buffer.trim()) {
        processEvent(buffer);
      }
      if (!accumulated.trim() && codeExecBlocks.length === 0 && !failed) {
        throw new Error("Empty response from stream");
      }
    } catch (err) {
      if (controller.signal.aborted) {
        finalizeRunningSteps();
        totalElapsedMs = Date.now() - startMs;
        if (!accumulated) {
          accumulated = "(stopped)";
        }
        patchAssistantMessage();
      } else if (!accumulated && codeExecBlocks.length === 0 && !failed) {
        try {
          const syncPayload = useCouncil
            ? JSON.stringify({
                systemInstruction,
                contents: apiContents,
                tier: "complex",
                effort: snapshotForApi.effort,
                mode: snapshotForApi.mode,
                webSearch: snapshotForApi.web,
                userContext: {
                  uid: uidRef.current || "",
                  email: userProfile?.email || firebaseUser?.email || "",
                  birthday: userProfile?.birthday || pendingBirthdayRef.current || "",
                  age:
                    calculateAgeFromBirthday(
                      userProfile?.birthday || pendingBirthdayRef.current
                    ) ?? undefined,
                },
              })
            : requestBody;
          const syncRes = await fetch("/api/flame/chat-sync", {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            signal: controller.signal,
            body: syncPayload,
          });
          const syncJson = (await syncRes.json().catch(() => ({}))) as {
            text?: string;
            codeExecs?: Array<{
              kind: "code" | "result";
              language?: string;
              code?: string;
              outcome?: string;
              output?: string;
            }>;
            sources?: GroundingSource[];
            modelMeta?: ModelSelectionMeta;
            elapsedMs?: number;
            error?: string;
            accountHold?: boolean;
            startedAtMs?: number;
            holdUntilMs?: number;
            reason?: string;
          };
          if (!syncRes.ok) {
            throw new Error(
              syncJson.error || `Request failed (${syncRes.status})`
            );
          }
          accumulated = syncJson.text || "";
          if (Array.isArray(syncJson.codeExecs)) {
            for (const ev of syncJson.codeExecs) {
              if (ev.kind === "code" && ev.code) {
                codeExecBlocks.push({
                  id: createId(),
                  language: ev.language || "python",
                  code: ev.code,
                });
              } else if (ev.kind === "result" && codeExecBlocks.length > 0) {
                const last = codeExecBlocks[codeExecBlocks.length - 1];
                last.outcome = ev.outcome || "OUTCOME_OK";
                last.output = ev.output ?? "";
              }
            }
          }
          if (!syncJson.text?.trim() && codeExecBlocks.length === 0) {
            throw new Error("No response was received from Gemini. Please try again.");
          }
          sources = Array.isArray(syncJson.sources) ? syncJson.sources : [];
          selectedMeta = syncJson.modelMeta;
          totalElapsedMs = syncJson.elapsedMs || Date.now() - startMs;
          finalizeRunningSteps();
          patchAssistantMessage();
        } catch (syncErr) {
          finalizeRunningSteps();
          totalElapsedMs = Date.now() - startMs;
          if (
            controller.signal.aborted ||
            (syncErr as { name?: string })?.name === "AbortError"
          ) {
            accumulated = "(stopped)";
            patchAssistantMessage();
          } else {
            failed = true;
            const rawMsg =
              syncErr instanceof Error
                ? syncErr.message
                : "Could not reach the opusAi server.";
            const friendly = /failed to fetch/i.test(rawMsg)
              ? "Could not reach the opusAi server—please reload the page and try again."
              : rawMsg;
            accumulated = friendly;
            patchAssistantMessage();
          }
        }
      } else {
        failed = true;
        finalizeRunningSteps();
        totalElapsedMs = Date.now() - startMs;
        const msg =
          err instanceof Error
            ? err.message
            : "Something went wrong while contacting Gemini.";
        accumulated = accumulated ? `${accumulated}\n\n${msg}` : msg;
        patchAssistantMessage();
      }
    } finally {
      controller.signal.removeEventListener("abort", onOuterAbort);
      setBusy(false);
      abortRef.current = null;
      persistFinishedChat(chatId, latestChatsSnapshot);
    }

    if (!failed && accumulated && accumulated !== "(stopped)") {
      const builtArtifact = getFirstPrimaryArtifact(accumulated, assistantMsgId);
      if (builtArtifact) {
        setActiveArtifact(builtArtifact);
      }
      if (!baseChat.temporary) {
        void learnFromExchange(lastUserTextForLearn, accumulated, snapshotForApi);
      }
      if (talkRef.current) {
        void speak(accumulated, assistantMsgId);
      }
    }
  };

  const handleAttachFiles = async (files: FileList | File[]) => {
    const list = Array.from(files);
    if (list.length === 0) return;
    setUploadNotice(null);

    const added: PendingAttachment[] = [];
    for (const file of list.slice(0, 6)) {
      if (isVideoFile(file)) {
        if (file.size > 2 * 1024 * 1024 * 1024) {
          setUploadNotice(
            `Video "${file.name}" exceeds the 2 GB Gemini Files API limit.`
          );
          continue;
        }
        const attId = createId();
        const localVideoUrl = URL.createObjectURL(file);
        const pendingVideo: PendingAttachment = {
          id: attId,
          file: {
            name: file.name,
            mimeType: file.type || "video/mp4",
            videoUrl: localVideoUrl,
            sizeBytes: file.size,
          },
          videoUrl: localVideoUrl,
          uploadProgress: 2,
          uploadPhase: "uploading",
        };
        setAttachments((prev) => [...prev, pendingVideo].slice(0, 8));

        void uploadVideoWithProgress(file, (percent, phase) => {
          setAttachments((prev) =>
            prev.map((a) =>
              a.id === attId
                ? { ...a, uploadProgress: percent, uploadPhase: phase }
                : a
            )
          );
        })
          .then((result) => {
            setAttachments((prev) =>
              prev.map((a) =>
                a.id === attId
                  ? {
                      ...a,
                      uploadProgress: 100,
                      uploadPhase: "ready",
                      file: {
                        name: result.displayName || file.name,
                        mimeType: result.mimeType || file.type || "video/mp4",
                        fileUri: result.fileUri,
                        geminiFileName: result.fileName,
                        videoUrl: localVideoUrl,
                        sizeBytes: result.sizeBytes || file.size,
                      },
                    }
                  : a
              )
            );
          })
          .catch((err) => {
            const msg =
              err instanceof Error
                ? err.message
                : `Could not upload video "${file.name}".`;
            setUploadNotice(msg);
            setAttachments((prev) =>
              prev.map((a) =>
                a.id === attId
                  ? {
                      ...a,
                      uploadPhase: "error",
                      uploadError: msg,
                    }
                  : a
              )
            );
          });
        continue;
      }

      if (isAudioFile(file)) {
        if (file.size > 15 * 1024 * 1024) {
          setUploadNotice(`Audio "${file.name}" exceeds 15 MB limit.`);
          continue;
        }
        setTranscribing(true);
        try {
          const data = await blobToBase64(file);
          const res = await fetch("/api/opus/transcribe", {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({
              mimeType: file.type || "audio/mpeg",
              data,
            }),
          });
          const json = (await res.json()) as { text?: string; error?: string };
          if (!res.ok) {
            throw new Error(json.error || "Audio transcription failed.");
          }
          const transcript = (json.text || "").trim();
          if (!transcript) {
            setUploadNotice(`No speech detected in "${file.name}".`);
          } else {
            setInput((prev) =>
              prev.trim()
                ? `${prev.trim()}\n\n[Audio transcript from ${file.name}]\n${transcript}`
                : transcript
            );
            textareaRef.current?.focus();
          }
        } catch (err) {
          setUploadNotice(
            err instanceof Error
              ? err.message
              : `Could not transcribe "${file.name}".`
          );
        } finally {
          setTranscribing(false);
        }
        continue;
      }

      const res = await readUploadedFile(file);
      if (res.error) {
        setUploadNotice(res.error);
        continue;
      }
      if (res.attachment) {
        added.push({ ...res.attachment, id: createId() });
      }
    }

    if (added.length > 0) {
      setAttachments((prev) => [...prev, ...added].slice(0, 8));
    }
  };

  const handleToggleMic = () => {
    stopSpeak();
    if (!speechCtor) return;
    if (listening && recognitionRef.current) {
      recognitionRef.current.stop();
      return;
    }

    const recognition = new speechCtor();
    recognition.continuous = false;
    recognition.interimResults = true;
    recognition.lang = navigator.language || "en-US";
    const prefix = input ? `${input.trim()} ` : "";
    let latestTranscript = "";

    recognition.onresult = (event) => {
      let combined = "";
      for (let i = event.resultIndex; i < event.results.length; i++) {
        combined += event.results[i][0].transcript;
      }
      latestTranscript = `${prefix}${combined}`.trim();
      setInput(latestTranscript);
    };

    recognition.onend = () => {
      setListening(false);
      recognitionRef.current = null;
      if (talkRef.current && latestTranscript.trim() && !busy) {
        void sendPrompt(latestTranscript);
      }
    };

    recognition.onerror = () => {
      setListening(false);
      recognitionRef.current = null;
    };

    recognitionRef.current = recognition;
    setListening(true);
    recognition.start();
  };

  const openEditorWithBlob = (blob: Blob | null) => {
    setEditorBlob(blob);
    setEditorOpen(true);
  };

  const openConverter = (text = "", title = "opusAi Document") => {
    setConverterSeed({ text, title });
    setConverterOpen(true);
  };

  const handleGoogleSignIn = async () => {
    const parsedBirthday = parseBirthdayInput(pendingBirthdayRef.current);
    if (!parsedBirthday.valid || !parsedBirthday.isoDate) {
      setAuthError(
        parsedBirthday.error ||
          "Please type or select your birthday before signing in with Google."
      );
      return;
    }
    updateBirthdayDraft(parsedBirthday.isoDate);
    setAuthLoading(true);
    setLoadingProvider("google");
    setAuthError(null);
    try {
      await signInWithGooglePopup();
    } catch (err) {
      const msg =
        err instanceof Error ? err.message : "Could not sign in with Google.";
      setAuthError(
        /popup-closed-by-user/i.test(msg)
          ? "Sign-in was canceled. Click Sign in with Google to try again."
          : msg
      );
    } finally {
      setAuthLoading(false);
      setLoadingProvider(null);
    }
  };

  const handleAppleSignIn = async () => {
    const parsedBirthday = parseBirthdayInput(pendingBirthdayRef.current);
    if (!parsedBirthday.valid || !parsedBirthday.isoDate) {
      setAuthError(
        parsedBirthday.error ||
          "Please type or select your birthday before signing in with Apple."
      );
      return;
    }
    updateBirthdayDraft(parsedBirthday.isoDate);
    setAuthLoading(true);
    setLoadingProvider("apple");
    setAuthError(null);
    try {
      await signInWithApplePopup();
    } catch (err) {
      const msg =
        err instanceof Error ? err.message : "Could not sign in with Apple.";
      if (/popup-closed-by-user/i.test(msg)) {
        setAuthError(
          "Apple sign-in was canceled. Click Continue with Apple to try again."
        );
      } else if (/popup-blocked/i.test(msg)) {
        setAuthError(
          "Your browser blocked the Apple sign-in popup. Allow popups for this site and click Continue with Apple again."
        );
      } else if (/operation-not-allowed|invalid-credential|missing-or-invalid-nonce/i.test(msg)) {
        setAuthError(
          "Apple Sign-In must be enabled in Firebase Console (mystic-earth-m0z9n → Authentication → Sign-in method → Apple) with your Apple Services ID, Team ID, Key ID, private key, and Return URL https://mystic-earth-m0z9n.firebaseapp.com/__/auth/handler."
        );
      } else if (/account-exists-with-different-credential/i.test(msg)) {
        setAuthError(
          "An account with this email already exists via Google. Please sign in with Google instead."
        );
      } else if (/unauthorized-domain/i.test(msg)) {
        setAuthError(
          "Add this preview domain under Firebase Console → Authentication → Settings → Authorized domains to complete Apple Sign-In."
        );
      } else {
        setAuthError(msg);
      }
    } finally {
      setAuthLoading(false);
      setLoadingProvider(null);
    }
  };

  const handleSignOut = async () => {
    await signOutAccount();
    setFirebaseUser(null);
    setUserProfile(null);
    setNeedsOnboarding(false);
    setState(createEmptyState());
    setActiveArtifact(null);
  };

  const handleContinueWithName = async () => {
    const parsedBirthday = parseBirthdayInput(pendingBirthdayRef.current);
    if (!parsedBirthday.valid || !parsedBirthday.isoDate) {
      setAuthError(
        parsedBirthday.error || "Please type or select your birthday before continuing."
      );
      return;
    }
    updateBirthdayDraft(parsedBirthday.isoDate);
    setAuthLoading(true);
    setLoadingProvider("name");
    setAuthError(null);
    try {
      const typed = preferredNameDraft.trim();
      const nickname = typed ? typed.split(/\s+/)[0] : "Guest";
      const fullName = typed || "Guest";
      const email = "";

      const safeKey = nickname.toLowerCase().replace(/[^a-z0-9]/g, "_");
      const localUid = `local_${safeKey || "user"}_${parsedBirthday.isoDate.replace(/-/g, "")}`;

      const localUser: AppSessionUser = {
        uid: localUid,
        displayName: fullName,
        email: null,
        isLocal: true,
      };

      try {
        localStorage.setItem("opus_local_session", JSON.stringify(localUser));
      } catch {
        // Ignore storage limit
      }

      setFirebaseUser(localUser);
      await hydrateUserWorkspace(localUid, fullName, email);
    } catch (err) {
      setAuthError(
        err instanceof Error ? err.message : "Could not start session."
      );
    } finally {
      setAuthLoading(false);
      setLoadingProvider(null);
    }
  };

  // Show loading / SignInScreen / AccountHoldScreen / NameOnboardingScreen before workspace
  if (!authReady || hydratingAccount) {
    return (
      <div className="opus-page-enter flex min-h-dvh flex-col items-center justify-center gap-3.5 bg-(--base) text-(--ink)">
        <OpusStarburst size={48} className="flame-crystal-icon" />
        <div className="flex items-center gap-2.5 text-sm text-(--muted)">
          <span className="opus-thinking-dots" aria-hidden="true">
            <span />
            <span />
            <span />
          </span>
          <span>Loading your opusAi workspace…</span>
        </div>
      </div>
    );
  }

  if (!firebaseUser) {
    return (
      <SignInScreen
        preferredName={preferredNameDraft}
        onChangePreferredName={setPreferredNameDraft}
        birthday={birthdayDraft}
        onChangeBirthday={updateBirthdayDraft}
        onGoogleSignIn={handleGoogleSignIn}
        onAppleSignIn={handleAppleSignIn}
        onContinueWithName={handleContinueWithName}
        loading={authLoading}
        loadingProvider={loadingProvider}
        error={authError}
      />
    );
  }

  if (needsOnboarding || !userProfile) {
    return (
      <NameOnboardingScreen
        email={firebaseUser.email || ""}
        initialFullName={
          preferredNameDraft.trim() ||
          userProfile?.fullName ||
          firebaseUser.displayName ||
          ""
        }
        initialBirthday={userProfile?.birthday || birthdayDraft}
        onComplete={async ({ fullName, email, birthday, instructions }) => {
          const nextProfile: PersistedWorkspaceProfile = {
            ownerId: firebaseUser.uid,
            fullName,
            nickname: fullName.split(/\s+/)[0] || fullName,
            email: email || userProfile?.email || "",
            birthday,
            photoUrl: userProfile?.photoUrl || firebaseUser.photoURL || undefined,
            instructions: instructions || userProfile?.instructions || "",
            brain: state.brain,
            effort: state.effort,
            tier: state.tier,
            mode: state.mode,
            web: state.web,
            learn: state.learn,
            learned: state.learned,
            curChatId: state.cur,
            curProjectId: state.curProject,
          };
          await saveUserProfile(firebaseUser.uid, nextProfile);
          setUserProfile(nextProfile);
          setNeedsOnboarding(false);
        }}
        onSignOut={handleSignOut}
      />
    );
  }

  const learnedCount = state.learned.length;
  const isCouncilActive = TIERS[state.tier] === "council";
  const displayName = userProfile.nickname || userProfile.fullName || "there";
  const avatarInitials = displayName.trim().slice(0, 2).toUpperCase();
  const currentEffort = EFFORT_LABELS[state.effort || "medium"];
  const userAge = calculateAgeFromBirthday(userProfile.birthday);
  const homeGreeting = getHomeGreetingData(displayName, userAge, greetingNow);
  const homeSuggestions = getSuggestionsForAge(userAge);

  const sidebarNavItems: Array<{
    id: SidebarSection;
    label: string;
    icon: typeof MessageSquare;
  }> = [
    { id: "chats", label: "Chats", icon: MessageSquare },
    { id: "projects", label: "Projects", icon: FolderKanban },
    { id: "code", label: "Code", icon: Code2 },
    { id: "opusCode", label: "Opus Code", icon: Code2 },
    { id: "artifacts", label: "Artifacts", icon: Layers },
  ];

  const sidebarContent =
    sidebarViewMode === "chatsList" ? (
      <div className="flex h-full flex-col">
        {/* Expanded Chats Header (Screenshot 2) */}
        <div className="flex items-center justify-between px-1 pb-3">
          <button
            type="button"
            onClick={() => setSidebarViewMode("main")}
            aria-label="Back to navigation"
            className="grid h-8 w-8 place-items-center rounded-xl text-(--muted) hover:bg-(--field) hover:text-(--ink)"
          >
            <Equal className="h-4 w-4" />
          </button>
          <span className="text-[15px] font-semibold">Chats</span>
          <button
            type="button"
            onClick={() => setFilterByProject((f) => !f)}
            title={
              filterByProject
                ? `Filtered by project: ${activeProject.name}`
                : "Filter by current project"
            }
            aria-label="Filter chats"
            className={`grid h-8 w-8 place-items-center rounded-xl transition-colors ${
              filterByProject
                ? "bg-(--accent)/15 text-(--accent)"
                : "text-(--muted) hover:bg-(--field) hover:text-(--ink)"
            }`}
          >
            <ListFilter className="h-4 w-4" />
          </button>
        </div>

        {/* Chats list with live relative timestamps */}
        <div className="flex-1 overflow-y-auto space-y-0.5 pr-0.5">
          {sortedChats.length === 0 ? (
            <div className="px-3 py-8 text-center text-xs text-(--muted)">
              No saved chats yet. Start a conversation below!
            </div>
          ) : (
            sortedChats.map((chat) => (
              <div
                key={chat.id}
                className={`group flex items-start gap-2 rounded-2xl px-2.5 py-2 transition-colors ${
                  chat.id === state.cur
                    ? "bg-(--field-active)"
                    : "hover:bg-(--field)"
                }`}
              >
                <MessageSquare className="mt-0.5 h-4 w-4 shrink-0 text-(--muted)" />
                <button
                  type="button"
                  onClick={() => {
                    setActiveSection("chats");
                    setState((prev) => ({
                      ...prev,
                      cur: chat.id,
                      curProject: chat.projectId || prev.curProject,
                    }));
                    setActiveArtifact(null);
                    setArtifactExpanded(false);
                    setMobileSideOpen(false);
                  }}
                  className="min-w-0 flex-1 text-left"
                >
                  <div className="truncate text-[13px] font-medium text-(--ink)">
                    {chat.title}
                  </div>
                  <div className="mt-0.5 text-[11px] text-(--muted)">
                    {formatRelativeTime(chat.updatedAt)}
                  </div>
                </button>
                <button
                  type="button"
                  onClick={() => handleDeleteChat(chat.id)}
                  aria-label="Delete chat"
                  className="opacity-0 group-hover:opacity-100 grid h-6 w-6 place-items-center rounded-md text-(--muted) hover:text-rose-500 transition-opacity"
                >
                  <X className="h-3.5 w-3.5" />
                </button>
              </div>
            ))
          )}
        </div>

        {/* Bottom-left circular Search CTA + New Chat (Screenshot 2) */}
        <div className="mt-3 flex items-center justify-between pt-2">
          <button
            type="button"
            onClick={() => setSearchModalOpen(true)}
            aria-label="Search chats"
            title="Search chats (Ctrl+K)"
            className="grid h-10 w-10 place-items-center rounded-full border border-(--hairline) bg-(--surface) text-(--ink) hover:bg-(--field)"
          >
            <Search className="h-4 w-4" />
          </button>

          <button
            type="button"
            onClick={() => handleNewChat()}
            className="opus-press inline-flex h-10 items-center gap-1.5 rounded-full bg-(--ink) px-4 text-xs font-semibold text-(--base) hover:opacity-90"
          >
            <Plus className="h-4 w-4" />
            <span>New chat</span>
          </button>
        </div>
      </div>
    ) : (
      <div className="flex h-full flex-col">
        {/* Main Sidebar Brand Header (Screenshot 1) */}
        <div className="flex items-center justify-between px-2 pt-1 pb-4">
          <button
            type="button"
            onClick={(e) => handleStealthBrandClick(e, () => handleNewChat())}
            className="opus-press flame-prose inline-flex items-center gap-2 text-[26px] font-semibold tracking-tight text-(--ink)"
          >
            <OpusStarburst size={24} className="shrink-0" />
            <span>opusAi</span>
          </button>
          <button
            type="button"
            onClick={() => setSearchModalOpen(true)}
            title="Search chats (Ctrl+K)"
            aria-label="Search chats"
            className="opus-press grid h-8 w-8 place-items-center rounded-xl text-(--muted) hover:bg-(--field) hover:text-(--ink)"
          >
            <Search className="h-4 w-4" />
          </button>
        </div>

        {/* Primary Pill Nav: Chats, Projects, Code, Artifacts */}
        <nav className="space-y-1" aria-label="Workspace sections">
          {sidebarNavItems.map((item) => {
            const Icon = item.icon;
            const isActive = activeSection === item.id;
            return (
              <div key={item.id} className="flex items-center gap-1">
                <button
                  type="button"
                  onClick={() => {
                    if (item.id === "chats" && activeSection === "chats") {
                      setSidebarViewMode("chatsList");
                    } else {
                      setActiveSection(item.id);
                      setMobileSideOpen(false);
                    }
                  }}
                  className={`opus-press flex flex-1 items-center gap-3 rounded-full px-3.5 py-2.5 text-sm ${
                    isActive
                      ? "bg-(--field-active) font-medium text-(--ink)"
                      : "text-(--muted) hover:bg-(--field) hover:text-(--ink)"
                  }`}
                >
                  <Icon
                    className={`h-4 w-4 shrink-0 ${
                      isActive ? "text-(--accent)" : ""
                    }`}
                  />
                  <span>{item.label}</span>
                </button>
                {item.id === "chats" && (
                  <button
                    type="button"
                    onClick={() => setSidebarViewMode("chatsList")}
                    title="View all chats with timestamps"
                    aria-label="Expand all chats"
                    className="opus-press grid h-8 w-8 place-items-center rounded-full text-(--muted) hover:bg-(--field) hover:text-(--ink)"
                  >
                    <ChevronRight className="h-3.5 w-3.5" />
                  </button>
                )}
              </div>
            );
          })}
        </nav>

        <div className="my-3.5 border-t border-(--hairline)" />

        <div className="flex items-center justify-between px-3 pb-1.5 text-xs font-semibold text-(--muted)">
          <span>Recents</span>
          {sortedChats.length > 0 && (
            <button
              type="button"
              onClick={() => setSidebarViewMode("chatsList")}
              className="text-[11px] font-medium hover:text-(--ink)"
            >
              See all
            </button>
          )}
        </div>

        <div className="flex flex-1 flex-col gap-0.5 overflow-y-auto pr-0.5">
          {sortedChats.length === 0 ? (
            <div className="px-3 py-4 text-xs text-(--muted)">
              Your conversations will sync here automatically.
            </div>
          ) : (
            sortedChats.slice(0, 24).map((chat) => {
              const isRenaming = renamingChatId === chat.id;
              return (
                <div
                  key={chat.id}
                  className={`group flex items-center gap-1 rounded-xl pl-2.5 pr-1 transition-colors ${
                    chat.id === state.cur && activeSection === "chats"
                      ? "bg-(--field-active) font-medium"
                      : "hover:bg-(--field)"
                  }`}
                >
                  <MessageSquare className="h-3.5 w-3.5 shrink-0 text-(--muted)" />
                  {chat.pinned && (
                    <Pin className="h-3 w-3 shrink-0 text-(--accent)" />
                  )}
                  {chat.ended && (
                    <Lock className="h-3 w-3 shrink-0 text-amber-400" />
                  )}
                  {isRenaming ? (
                    <input
                      autoFocus
                      value={renameDraft}
                      onChange={(e) => setRenameDraft(e.target.value)}
                      onBlur={() => handleCommitRenameChat(chat.id)}
                      onKeyDown={(e) => {
                        if (e.key === "Enter") handleCommitRenameChat(chat.id);
                        if (e.key === "Escape") setRenamingChatId(null);
                      }}
                      className="my-1 flex-1 rounded-lg border border-(--hairline) bg-(--base) px-2 py-1 text-xs outline-none"
                    />
                  ) : (
                    <button
                      type="button"
                      onClick={() => {
                        setActiveSection("chats");
                        setState((prev) => ({
                          ...prev,
                          cur: chat.id,
                          curProject: chat.projectId || prev.curProject,
                        }));
                        setActiveArtifact(null);
                        setArtifactExpanded(false);
                        setMobileSideOpen(false);
                      }}
                      className="min-w-0 flex-1 truncate py-2 text-left text-[13px]"
                    >
                      {chat.title}
                    </button>
                  )}

                  <div className="flex items-center opacity-70 sm:opacity-0 sm:group-hover:opacity-100 focus-within:opacity-100 transition-opacity">
                    <button
                      type="button"
                      title={chat.pinned ? "Unpin chat" : "Pin chat"}
                      aria-label={chat.pinned ? "Unpin chat" : "Pin chat"}
                      onClick={() => handleTogglePinChat(chat.id)}
                      className={`grid h-6 w-6 place-items-center rounded-md ${
                        chat.pinned
                          ? "text-(--accent) opacity-100"
                          : "text-(--muted) hover:text-(--ink)"
                      }`}
                    >
                      <Pin className="h-3 w-3" />
                    </button>
                    <button
                      type="button"
                      title="Rename chat"
                      aria-label="Rename chat"
                      onClick={() => {
                        setRenamingChatId(chat.id);
                        setRenameDraft(chat.title);
                      }}
                      className="grid h-6 w-6 place-items-center rounded-md text-(--muted) hover:text-(--ink)"
                    >
                      <Pencil className="h-3 w-3" />
                    </button>
                    <button
                      type="button"
                      title="Delete chat"
                      aria-label="Delete chat"
                      onClick={() => handleDeleteChat(chat.id)}
                      className="grid h-6 w-6 place-items-center rounded-md text-(--muted) hover:text-rose-500"
                    >
                      <X className="h-3.5 w-3.5" />
                    </button>
                  </div>
                </div>
              );
            })
          )}
        </div>

        {/* Bottom Row: User Avatar (opens Settings) + Pill "+ New chat" (Screenshot 1) */}
        <div className="mt-3 flex items-center justify-between gap-2 pt-2">
          <button
            type="button"
            onClick={() => {
              setMobileSideOpen(false);
              setSettingsOpen(true);
            }}
            title={`${displayName} · Profile & Settings`}
            aria-label="Open Profile and Settings"
            className="opus-press flex items-center gap-2 rounded-full p-0.5 hover:ring-2 hover:ring-(--accent)/50"
          >
            {userProfile.photoUrl ? (
              <img
                src={userProfile.photoUrl}
                alt={displayName}
                referrerPolicy="no-referrer"
                className="h-10 w-10 rounded-full border border-(--hairline) object-cover"
              />
            ) : (
              <div className="grid h-10 w-10 place-items-center rounded-full border border-(--accent)/35 bg-(--accent)/18 text-xs font-bold text-(--accent)">
                {avatarInitials}
              </div>
            )}
          </button>

          <button
            type="button"
            onClick={() => handleNewChat()}
            className="opus-press inline-flex h-10 items-center gap-1.5 rounded-full bg-(--ink) px-4 text-xs font-semibold text-(--base) shadow-sm hover:opacity-90 whitespace-nowrap shrink-0"
          >
            <Plus className="h-4 w-4" />
            <span>New chat</span>
          </button>
        </div>
      </div>
    );

  return (
    <div
      className="relative flex h-dvh flex-row overflow-hidden bg-(--base) text-(--ink)"
      onDragOver={(e) => {
        e.preventDefault();
        setDragging(true);
      }}
      onDragLeave={(e) => {
        if (e.currentTarget === e.target) setDragging(false);
      }}
      onDrop={(e) => {
        e.preventDefault();
        setDragging(false);
        if (e.dataTransfer.files?.length) {
          void handleAttachFiles(e.dataTransfer.files);
        }
      }}
    >
      {/* Desktop Collapsible Sidebar (Screenshot 1 / 2) */}
      {desktopSideOpen && (
        <aside className="hidden lg:flex w-[274px] shrink-0 flex-col border-r border-(--hairline) bg-(--sidebar) px-3 py-3">
          {sidebarContent}
        </aside>
      )}

      {/* Mobile Slide-Over Drawer */}
      {mobileSideOpen && (
        <div
          onClick={() => setMobileSideOpen(false)}
          className="fixed inset-0 z-30 bg-black/45 backdrop-blur-xs lg:hidden"
        />
      )}
      <aside
        className={`fixed top-0 bottom-0 left-0 z-40 flex w-[min(320px,84vw)] flex-col border-r border-(--hairline) bg-(--sidebar) px-3 py-3 pb-[max(0.75rem,env(safe-area-inset-bottom))] transition-transform duration-200 ease-out lg:hidden ${
          mobileSideOpen ? "translate-x-0" : "-translate-x-[105%]"
        }`}
      >
        {sidebarContent}
      </aside>

      {/* Main Content Area */}
      <div
        className={`flex min-w-0 flex-1 flex-col overflow-hidden ${
          activeArtifact && !artifactExpanded ? "lg:w-[44%]" : "w-full"
        }`}
      >
        {dragging && (
          <div className="pointer-events-none fixed inset-0 z-50 grid place-items-center bg-black/40 backdrop-blur-xs">
            <div className="flame-glass opus-panel-in rounded-3xl px-8 py-6 text-center shadow-2xl">
              <p className="text-base font-semibold">
                Drop files to attach or transcribe
              </p>
              <p className="mt-1 text-xs text-(--muted)">
                Attach MP4/video (up to 2 GB), code files, PDFs, DOCX, YAML, XML, CSV, JSON, Audio, or Images
              </p>
            </div>
          </div>
        )}

        {/* Minimalist Top Bar (matching Screenshot 1 & 2) */}
        <header
          className={`flex items-center justify-between gap-3 px-4 sm:px-5 py-3 transition-colors ${
            currentChat.msgs.length > 0 && activeSection === "chats"
              ? "opus-header-glass border-b border-(--hairline)/60"
              : ""
          }`}
        >
          <div className="flex items-center gap-2 min-w-0">
            <button
              type="button"
              onClick={() => {
                if (window.innerWidth >= 1024) {
                  setDesktopSideOpen((o) => !o);
                } else {
                  setMobileSideOpen(true);
                }
              }}
              aria-label="Toggle workspace sidebar"
              className="opus-press grid h-9 w-9 place-items-center rounded-xl text-(--muted) hover:bg-(--field) hover:text-(--ink) shrink-0"
            >
              <PanelLeft className="h-4 w-4" />
            </button>

            {currentChat.msgs.length > 0 && activeSection === "chats" && (
              <div className="flex items-center gap-2 min-w-0">
                <span className="truncate text-sm font-medium text-(--ink)">
                  {currentChat.title}
                </span>
                {currentChat.temporary && (
                  <span className="shrink-0 rounded-full border border-(--hairline) bg-(--field) px-2 py-0.5 text-[11px] font-medium text-(--muted)">
                    Temporary
                  </span>
                )}
                {currentChat.ended && (
                  <span className="shrink-0 inline-flex items-center gap-1 rounded-full border border-amber-400/35 bg-amber-500/15 px-2.5 py-0.5 text-[11px] font-medium text-amber-300">
                    <Lock className="h-3 w-3" />
                    Chat ended
                  </span>
                )}
              </div>
            )}
          </div>

          <div className="flex items-center gap-1.5 shrink-0">
            {currentChat.msgs.length > 0 && activeSection === "chats" && (
              <button
                type="button"
                onClick={() => exportChatToPdf(currentChat.title, currentChat.msgs)}
                title="Export chat to PDF"
                className="opus-press hidden sm:inline-flex h-8 items-center gap-1.5 rounded-xl px-2.5 text-xs font-medium text-(--muted) hover:bg-(--field) hover:text-(--ink)"
              >
                <FileDown className="h-3.5 w-3.5" />
                <span>PDF</span>
              </button>
            )}

            <button
              type="button"
              onClick={() => setDark((d) => !d)}
              aria-label={dark ? "Switch to light mode" : "Switch to dark mode"}
              title={dark ? "Switch to light mode" : "Switch to dark mode"}
              className="opus-press grid h-9 w-9 place-items-center rounded-xl text-(--muted) hover:bg-(--field) hover:text-(--ink) shrink-0"
            >
              {dark ? <Sun className="h-4 w-4" /> : <Moon className="h-4 w-4" />}
            </button>

            {/* Ghost / Temporary Incognito Toggle (top-right icon in Screenshot 1 & 2) */}
            <button
              type="button"
              onClick={handleToggleTemporary}
              aria-label="Toggle temporary incognito chat"
              title={
                currentChat.temporary
                  ? "Temporary chat is active (not saved to history)"
                  : "Start temporary chat (not saved to history)"
              }
              className={`opus-press grid h-9 w-9 place-items-center rounded-xl shrink-0 ${
                currentChat.temporary
                  ? "bg-(--accent)/18 text-(--accent)"
                  : "text-(--muted) hover:bg-(--field) hover:text-(--ink)"
              }`}
            >
              <Ghost className="h-4 w-4" />
            </button>
          </div>
        </header>

        {activeSection === "projects" ? (
          <div
            key="projects"
            className="opus-page-enter flex min-h-0 flex-1 flex-col overflow-hidden"
          >
            <ProjectsWorkspaceView
              projects={state.projects}
              activeProjectId={activeProject.id}
              chats={savedChats}
              onSelectProject={(projectId) => {
                setState((prev) => ({ ...prev, curProject: projectId }));
              }}
              onCreateProject={(name) => {
                const proj: ProjectWorkspace = {
                  id: createId(),
                  name,
                  description: "",
                  instructions: "",
                  files: [],
                  updatedAt: Date.now(),
                };
                setState((prev) => ({
                  ...prev,
                  projects: [...prev.projects, proj],
                  curProject: proj.id,
                }));
                if (uidRef.current) void saveUserProject(uidRef.current, proj);
              }}
              onDeleteProject={(id) => {
                if (uidRef.current) void deleteUserProjectDoc(uidRef.current, id);
                setState((prev) => {
                  const remaining = prev.projects.filter((p) => p.id !== id);
                  if (remaining.length === 0) return prev;
                  const fallbackId = remaining[0].id;
                  return {
                    ...prev,
                    projects: remaining,
                    curProject: prev.curProject === id ? fallbackId : prev.curProject,
                  };
                });
              }}
              onOpenProjectSettings={() => setProjectModalOpen(true)}
              onStartChatInProject={(projectId) => handleNewChat(projectId)}
            />
          </div>
        ) : activeSection === "code" ? (
          <div
            key="code"
            className="opus-page-enter flex min-h-0 flex-1 flex-col overflow-hidden"
          >
            <CodeWorkspaceView
              chats={savedChats}
              onOpenChat={(chatId) => {
                setActiveSection("chats");
                setState((prev) => ({ ...prev, cur: chatId }));
              }}
              onStartCodingPrompt={(prompt) => {
                handleNewChat();
                setState((prev) => ({
                  ...prev,
                  mode: "code",
                  tier: 4,
                  effort: prev.effort === "max" ? "max" : "high",
                }));
                setInput(prompt);
                setTimeout(() => textareaRef.current?.focus(), 60);
              }}
              onOpenArtifact={(art) => setActiveArtifact(art)}
            />
          </div>
        ) : activeSection === "opusCode" ? (
          <div
            key="opusCode"
            className="opus-page-enter flex min-h-0 flex-1 flex-col overflow-hidden"
          >
            <OpusCodeWorkspaceView
              onStartCodingPrompt={(prompt, isBlank) => {
                if (isBlank || !prompt.trim()) {
                  handleNewChat();
                  setState((prev) => ({
                    ...prev,
                    mode: "code",
                    tier: 4,
                    effort: prev.effort === "max" ? "max" : "high",
                  }));
                  setTimeout(() => textareaRef.current?.focus(), 60);
                  return;
                }
                void sendPrompt(prompt, {
                  newChat: true,
                  overrideMode: "code",
                  overrideTier: state.tier === 5 ? 5 : 4,
                  overrideEffort: state.effort === "max" ? "max" : "high",
                });
              }}
            />
          </div>
        ) : activeSection === "artifacts" ? (
          <div
            key="artifacts"
            className="opus-page-enter flex min-h-0 flex-1 flex-col overflow-hidden"
          >
            <ArtifactsWorkspaceView
              chats={savedChats}
              onOpenArtifact={(art) => setActiveArtifact(art)}
              onOpenChat={(chatId) => {
                setActiveSection("chats");
                setState((prev) => ({ ...prev, cur: chatId }));
              }}
              onStartBuildPrompt={() => {
                handleNewChat();
                setState((prev) => ({ ...prev, mode: "build" }));
                setInput("Build an interactive ");
                setTimeout(() => textareaRef.current?.focus(), 60);
              }}
            />
          </div>
        ) : (
          <>
            {/* Conversation Feed or Home Screen */}
            <main
              ref={mainRef}
              onScroll={handleMainScroll}
              className="opus-scroll-smooth mx-auto flex w-full max-w-[820px] flex-1 flex-col gap-5 overflow-y-auto px-4 sm:px-6 pt-3 pb-5"
            >
              {isHomeEmpty ? (
                <div className="opus-page-enter m-auto flex w-full max-w-[660px] flex-col items-center px-2 py-4 text-center">
                  <div
                    onClick={(e) => handleStealthBrandClick(e)}
                    className="mb-4 inline-flex cursor-default"
                  >
                    <OpusStarburst size={46} />
                  </div>

                  <h1 className="flame-prose text-[30px] sm:text-[38px] font-medium tracking-tight leading-tight">
                    {homeGreeting.headline}
                  </h1>

                  {/* Age-tailored badge communicating nicely depending on age */}
                  <div
                    className={`mt-2.5 inline-flex items-center gap-1.5 rounded-full border px-3 py-1 text-xs font-medium backdrop-blur-md shadow-xs ${homeGreeting.badge.pillClass}`}
                  >
                    <span>{homeGreeting.badge.icon}</span>
                    <span>{homeGreeting.badge.text}</span>
                  </div>

                  {/* Age-tailored warm welcoming subtitle */}
                  <p className="mt-2.5 max-w-[540px] text-sm text-(--muted) leading-relaxed">
                    {homeGreeting.subtitle}
                  </p>

                  {/* Interactive Effort & Plan control right under greeting */}
                  <button
                    type="button"
                    onClick={() => setModelMenuOpen(true)}
                    className="opus-press mt-3 inline-flex items-center gap-2 rounded-full border border-(--hairline) bg-(--surface) px-4 py-1.5 text-xs font-medium text-(--muted) hover:border-(--accent)/50 hover:text-(--ink)"
                  >
                    <span>opusAi</span>
                    <span aria-hidden="true">·</span>
                    <span className="font-semibold text-(--accent)">
                      {currentEffort.label} effort
                    </span>
                    <span aria-hidden="true">·</span>
                    <span>{TIER_LABELS[state.tier]}</span>
                  </button>

                  {currentChat.temporary && (
                    <p className="mt-2.5 text-xs text-(--muted)">
                      Temporary chat enabled — messages won&apos;t appear in Recents or update opusAi Memory.
                    </p>
                  )}

                  {/* Adaptive workspace cards scaled cleanly for larger viewports */}
                  <div className="mt-8 hidden sm:grid w-full grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-2.5 text-left">
                    {homeSuggestions.map((item) => (
                      <button
                        key={item.label}
                        type="button"
                        onClick={() => {
                          if (item.web) {
                            setState((prev) => ({ ...prev, web: true }));
                          }
                          const isCodingSuggestion = item.mode === "code" || item.mode === "review";
                          void sendPrompt(item.prompt, {
                            overrideMode: item.mode,
                            ...(isCodingSuggestion ? { overrideTier: 4, overrideEffort: "high" } : {}),
                          });
                        }}
                        className="opus-press group rounded-2xl border border-(--hairline) bg-(--surface) p-3.5 hover:border-(--accent)/50 transition-colors"
                      >
                        <div className="flex items-center justify-between text-[11px] font-semibold uppercase tracking-wide text-(--accent)">
                          <span>{item.category || MODE_LABELS[item.mode]}</span>
                          <ChevronRight className="h-3.5 w-3.5 opacity-60 group-hover:translate-x-0.5 transition-transform" />
                        </div>
                        <div className="mt-1.5 text-[13px] font-medium leading-snug text-(--ink)">
                          {item.label}
                        </div>
                      </button>
                    ))}
                  </div>

                  {/* Quick-access tool links on spacious screens */}
                  <div className="mt-4 hidden md:flex flex-wrap items-center justify-center gap-4 text-xs font-medium text-(--muted)">
                    <button
                      type="button"
                      onClick={() => {
                        setState((prev) => ({ ...prev, mode: "code", tier: 4 }));
                        textareaRef.current?.focus();
                      }}
                      className="opus-press inline-flex items-center gap-1.5 hover:text-(--accent)"
                    >
                      <Code2 className="h-3.5 w-3.5" />
                      <span>Code Specialist</span>
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        setState((prev) => ({ ...prev, mode: "write" }));
                        textareaRef.current?.focus();
                      }}
                      className="opus-press inline-flex items-center gap-1.5 hover:text-(--accent)"
                    >
                      <Pencil className="h-3.5 w-3.5" />
                      <span>Pro Writing</span>
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        setState((prev) => ({ ...prev, mode: "review", tier: 4 }));
                        textareaRef.current?.focus();
                      }}
                      className="opus-press inline-flex items-center gap-1.5 hover:text-(--accent)"
                    >
                      <Bug className="h-3.5 w-3.5" />
                      <span>Find Bugs</span>
                    </button>
                    <button
                      type="button"
                      onClick={() => openConverter("", "opusAi Document")}
                      className="opus-press inline-flex items-center gap-1.5 hover:text-(--accent)"
                    >
                      <FileDown className="h-3.5 w-3.5" />
                      <span>Convert &amp; PDF</span>
                    </button>
                    <button
                      type="button"
                      onClick={() => openEditorWithBlob(null)}
                      className="opus-press inline-flex items-center gap-1.5 hover:text-(--accent)"
                    >
                      <ImagePlus className="h-3.5 w-3.5" />
                      <span>Image Studio</span>
                    </button>
                  </div>
                </div>
              ) : (
                currentChat.msgs.map((msg, idx) => {
                  if (msg.role === "user") {
                    const isEditing = editingMsgId === msg.id;
                    const msgImages =
                      msg.images && msg.images.length > 0
                        ? msg.images
                        : msg.img
                        ? [{ url: msg.img, mimeType: msg.imgMime || "image/png" }]
                        : [];
                    const msgFiles =
                      msg.files && msg.files.length > 0
                        ? msg.files
                        : msg.file
                        ? [msg.file]
                        : [];

                    return (
                      <div
                        key={msg.id}
                        className={`${
                          justSentMsgId === msg.id ? "opus-user-send" : "opus-enter"
                        } group self-end max-w-[86%] flex flex-col items-end gap-1`}
                      >
                        <div className="w-full rounded-[22px] border border-(--hairline) bg-(--surface) px-4 py-2.5 text-[15px] whitespace-pre-wrap break-words shadow-xs">
                          {msgImages.length > 0 ? (
                            <div className="mb-2 flex flex-wrap gap-2">
                              {msgImages.map((im, i) => (
                                <div key={i} className="space-y-1.5">
                                  <img
                                    src={im.url}
                                    alt={`Attached ${i + 1}`}
                                    referrerPolicy="no-referrer"
                                    className="block max-h-56 max-w-full rounded-[14px]"
                                  />
                                  <button
                                    type="button"
                                    onClick={() =>
                                      openEditorWithBlob(dataUrlToBlob(im.url))
                                    }
                                    className="inline-flex items-center gap-1 rounded-full border border-(--hairline) bg-(--field) px-2.5 py-1 text-[11px] font-medium hover:opacity-85"
                                  >
                                    <Pencil className="h-3 w-3" />
                                    Edit in Studio
                                  </button>
                                </div>
                              ))}
                            </div>
                          ) : msg.hasImg ? (
                            <div className="mb-1 text-xs text-(--muted)">
                              (attached image)
                            </div>
                          ) : null}

                          {msgFiles.length > 0 && (
                            <div className="mb-1.5 flex flex-col gap-2 text-xs text-(--muted)">
                              {msgFiles.map((f, i) =>
                                f.mimeType?.startsWith("video/") ? (
                                  <div key={`${f.name}-${i}`} className="space-y-1">
                                    {f.videoUrl ? (
                                      <video
                                        controls
                                        playsInline
                                        preload="metadata"
                                        src={f.videoUrl}
                                        className="block max-h-56 w-full max-w-[360px] rounded-[14px] bg-black"
                                      />
                                    ) : null}
                                    <span className="inline-flex items-center gap-1.5">
                                      <Film className="h-3.5 w-3.5 text-(--accent)" />
                                      <span>{f.name}</span>
                                      {f.sizeBytes ? (
                                        <span className="tabular-nums">
                                          · {formatBytes(f.sizeBytes)}
                                        </span>
                                      ) : null}
                                    </span>
                                  </div>
                                ) : (
                                  <span
                                    key={`${f.name}-${i}`}
                                    className="inline-flex items-center gap-1.5"
                                  >
                                    <FileText className="h-3.5 w-3.5" />
                                    <span>{f.name}</span>
                                    {f.text && (
                                      <button
                                        type="button"
                                        onClick={() =>
                                          openConverter(f.text || "", f.name)
                                        }
                                        className="inline-flex items-center gap-1 rounded-full border border-(--hairline) bg-(--field) px-2 py-0.5 text-[11px] font-medium text-(--ink) hover:opacity-85"
                                      >
                                        <FileDown className="h-3 w-3" />
                                        Convert
                                      </button>
                                    )}
                                  </span>
                                )
                              )}
                            </div>
                          )}

                          {isEditing ? (
                            <div className="min-w-[260px] sm:min-w-[380px] space-y-2">
                              <textarea
                                rows={3}
                                autoFocus
                                value={editingMsgDraft}
                                onChange={(e) => setEditingMsgDraft(e.target.value)}
                                className="w-full rounded-xl border border-(--hairline) bg-(--field) p-2.5 text-sm outline-none focus-visible:ring-2 focus-visible:ring-(--accent)"
                              />
                              <div className="flex justify-end gap-1.5">
                                <button
                                  type="button"
                                  onClick={() => {
                                    setEditingMsgId(null);
                                    setEditingMsgDraft("");
                                  }}
                                  className="rounded-full border border-(--hairline) bg-(--field) px-3 py-1 text-xs font-medium"
                                >
                                  Cancel
                                </button>
                                <button
                                  type="button"
                                  disabled={busy || !editingMsgDraft.trim()}
                                  onClick={() =>
                                    void sendPrompt(editingMsgDraft, {
                                      replaceUserMsgId: msg.id,
                                    })
                                  }
                                  className="rounded-full bg-(--accent) px-3.5 py-1 text-xs font-semibold text-(--accent-ink) disabled:opacity-45"
                                >
                                  Save &amp; Resend
                                </button>
                              </div>
                            </div>
                          ) : (
                            msg.text &&
                            msg.text !== "(image)" &&
                            msg.text !== "(file)" && <div>{msg.text}</div>
                          )}
                        </div>

                        {!isEditing && (
                          <div className="flex items-center gap-1 opacity-75 sm:opacity-0 sm:group-hover:opacity-100 focus-within:opacity-100 transition-opacity text-(--muted)">
                            <button
                              type="button"
                              title="Copy prompt"
                              onClick={() => {
                                void copyText(msg.text).then((ok) => {
                                  if (!ok) return;
                                  setCopiedMsgId(msg.id);
                                  setTimeout(() => setCopiedMsgId(null), 1200);
                                });
                              }}
                              className="opus-press grid h-7 w-7 place-items-center rounded-lg hover:bg-(--field) hover:text-(--ink)"
                            >
                              {copiedMsgId === msg.id ? (
                                <Check className="h-3.5 w-3.5" />
                              ) : (
                                <Copy className="h-3.5 w-3.5" />
                              )}
                            </button>
                            {!busy && !currentChat.ended && (
                              <button
                                type="button"
                                title="Edit & resend"
                                onClick={() => {
                                  setEditingMsgId(msg.id);
                                  setEditingMsgDraft(msg.text);
                                }}
                                className="opus-press grid h-7 w-7 place-items-center rounded-lg hover:bg-(--field) hover:text-(--ink)"
                              >
                                <Pencil className="h-3.5 w-3.5" />
                              </button>
                            )}
                          </div>
                        )}
                      </div>
                    );
                  }

                  const isStreamingLast = busy && idx === currentChat.msgs.length - 1;
                  const hasStepsOrThoughts = Boolean(
                    (msg.steps && msg.steps.length > 0) ||
                      msg.thoughts ||
                      msg.collaboration?.perspectives?.length
                  );
                  let referenceImgUrl: string | undefined;
                  for (let j = idx - 1; j >= 0; j--) {
                    const candidate = currentChat.msgs[j];
                    if (candidate.role === "user") {
                      if (candidate.images?.[0]?.url) {
                        referenceImgUrl = candidate.images[0].url;
                        break;
                      }
                      if (candidate.img) {
                        referenceImgUrl = candidate.img;
                        break;
                      }
                    }
                  }

                  const feedback = feedbackByMsgId[msg.id];

                  return (
                    <div key={msg.id} className="opus-enter w-full">
                      {msg.text ||
                      hasStepsOrThoughts ||
                      Boolean(msg.codeExecutions?.length) ||
                      Boolean(msg.generatedVideo) ||
                      Boolean(msg.needsGmailConnect) ||
                      Boolean(msg.needsAppConnect) ? (
                        <>
                          <MessageBody
                            msgId={msg.id}
                            msgIndex={idx}
                            text={msg.text}
                            sources={msg.sources}
                            steps={msg.steps}
                            thoughts={msg.thoughts}
                            codeExecutions={msg.codeExecutions}
                            generatedVideo={msg.generatedVideo}
                            elapsedMs={msg.elapsedMs}
                            streaming={isStreamingLast}
                            collaboration={msg.collaboration}
                            referenceImgUrl={referenceImgUrl}
                            activeArtifactId={activeArtifact?.id}
                            needsGmailConnect={msg.needsGmailConnect}
                            onConnectGmail={async (originalPrompt) => {
                              await connectGmailAccess();
                              await sendPrompt(originalPrompt, {
                                redo: true,
                                redoTargetIdx: idx,
                              });
                            }}
                            needsAppConnect={msg.needsAppConnect}
                            onConnectApp={async (provider, originalPrompt) => {
                              if (provider === "google") {
                                await connectGmailAccess();
                                await sendPrompt(originalPrompt, {
                                  redo: true,
                                  redoTargetIdx: idx,
                                });
                              } else if (provider === "microsoft") {
                                await connectMicrosoftAccount();
                                await sendPrompt(originalPrompt, {
                                  redo: true,
                                  redoTargetIdx: idx,
                                });
                              } else {
                                setAppsHubOpen(true);
                              }
                            }}
                            onOpenArtifact={(artifact) => setActiveArtifact(artifact)}
                            onOpenEditor={(blob) => openEditorWithBlob(blob)}
                            onPromptAction={(prompt, overrideMode) =>
                              void sendPrompt(prompt, {
                                overrideMode,
                                overrideTier: state.tier === 5 ? 5 : 4,
                                overrideEffort: state.effort === "max" ? "max" : "high",
                              })
                            }
                            onRetryVideo={() =>
                              void sendPrompt("", { redo: true, redoTargetIdx: idx })
                            }
                            onStreamReveal={isStreamingLast ? handleStreamReveal : undefined}
                          />
                          {!msg.text && isStreamingLast && (
                            <div
                              role="status"
                              aria-live="polite"
                              className="opus-panel-in inline-flex items-center gap-2.5 py-1 text-xs text-(--muted)"
                            >
                              <span className="opus-thinking-dots" aria-hidden="true">
                                <span />
                                <span />
                                <span />
                              </span>
                              <span className="flame-prose flame-crystal-text text-[15px] font-medium">
                                Thinking…
                              </span>
                            </div>
                          )}
                        </>
                      ) : isStreamingLast ? (
                        <div
                          role="status"
                          aria-live="polite"
                          className="opus-panel-in inline-flex items-center gap-2.5 py-1.5"
                        >
                          <OpusStarburst
                            size={20}
                            className="flame-crystal-icon shrink-0"
                          />
                          <span className="opus-thinking-dots" aria-hidden="true">
                            <span />
                            <span />
                            <span />
                          </span>
                          <span className="flame-prose flame-crystal-text text-[16px] font-medium">
                            Thinking…
                          </span>
                        </div>
                      ) : (
                        <p className="text-sm text-(--muted)">
                          No response was received. Tap Retry below to try again.
                        </p>
                      )}

                      {!isStreamingLast && (
                        <div className="mt-1.5 flex flex-wrap items-center gap-1 text-(--muted)">
                          <button
                            type="button"
                            title="Copy"
                            onClick={() => {
                              void copyText(msg.text).then((ok) => {
                                if (!ok) return;
                                setCopiedMsgId(msg.id);
                                setTimeout(() => setCopiedMsgId(null), 1200);
                              });
                            }}
                            className="opus-press grid h-8 w-8 place-items-center rounded-lg hover:bg-(--field) hover:text-(--ink)"
                          >
                            {copiedMsgId === msg.id ? (
                              <Check className="h-4 w-4" />
                            ) : (
                              <Copy className="h-4 w-4" />
                            )}
                          </button>

                          <button
                            type="button"
                            title={
                              speakingMsgId === msg.id
                                ? "Stop reading"
                                : "Read aloud with opusAi voice"
                            }
                            onClick={() => void speak(msg.text, msg.id)}
                            className={`opus-press grid h-8 w-8 place-items-center rounded-lg hover:bg-(--field) hover:text-(--ink) ${
                              speakingMsgId === msg.id ? "text-(--accent)" : ""
                            }`}
                          >
                            {speakingMsgId === msg.id ? (
                              <VolumeX className="h-4 w-4" />
                            ) : (
                              <Volume2 className="h-4 w-4" />
                            )}
                          </button>

                          <button
                            type="button"
                            title="Save reply as PDF"
                            onClick={() =>
                              exportDocumentToPdf({
                                title:
                                  currentChat.title === "New chat"
                                    ? "opusAi Document"
                                    : currentChat.title,
                                content: msg.text,
                                filename:
                                  currentChat.title === "New chat"
                                    ? "opus-document"
                                    : currentChat.title,
                              })
                            }
                            className="opus-press inline-flex h-8 items-center gap-1 rounded-lg px-2 text-xs font-medium hover:bg-(--field) hover:text-(--ink) whitespace-nowrap shrink-0"
                          >
                            <FileDown className="h-3.5 w-3.5" />
                            <span>PDF</span>
                          </button>

                          <button
                            type="button"
                            title="Open in Universal Converter"
                            onClick={() =>
                              openConverter(
                                msg.text,
                                currentChat.title === "New chat"
                                  ? "opusAi Document"
                                  : currentChat.title
                              )
                            }
                            className="opus-press inline-flex h-8 items-center gap-1 rounded-lg px-2 text-xs font-medium hover:bg-(--field) hover:text-(--ink) whitespace-nowrap shrink-0"
                          >
                            <FileSpreadsheet className="h-3.5 w-3.5" />
                            <span className="hidden sm:inline">Convert</span>
                          </button>

                          {!currentChat.ended && (
                            <button
                              type="button"
                              title="Compare Models & Synthesize (Model Council)"
                              onClick={() =>
                                void sendPrompt("", {
                                  redo: true,
                                  redoTargetIdx: idx,
                                  forceCouncil: true,
                                })
                              }
                              className="opus-press inline-flex h-8 items-center gap-1 rounded-lg px-2 text-xs font-medium hover:bg-(--field) hover:text-(--accent) whitespace-nowrap shrink-0"
                            >
                              <GitCompareArrows className="h-3.5 w-3.5" />
                              <span className="hidden sm:inline">Compare Models</span>
                            </button>
                          )}

                          {!currentChat.ended && (
                            <button
                              type="button"
                              title="Branch chat from this reply"
                              onClick={() => handleBranchFromMessage(idx)}
                              className="opus-press grid h-8 w-8 place-items-center rounded-lg hover:bg-(--field) hover:text-(--ink)"
                            >
                              <GitBranch className="h-3.5 w-3.5" />
                            </button>
                          )}

                          <button
                            type="button"
                            title="Helpful"
                            onClick={() =>
                              setFeedbackByMsgId((prev) => ({
                                ...prev,
                                [msg.id]:
                                  prev[msg.id] === "up"
                                    ? (undefined as unknown as "up")
                                    : "up",
                              }))
                            }
                            className={`opus-press grid h-8 w-8 place-items-center rounded-lg hover:bg-(--field) hover:text-(--ink) ${
                              feedback === "up" ? "text-(--accent)" : ""
                            }`}
                          >
                            <ThumbsUp className="h-4 w-4" />
                          </button>

                          <button
                            type="button"
                            title="Needs improvement"
                            onClick={() =>
                              setFeedbackByMsgId((prev) => ({
                                ...prev,
                                [msg.id]: "down",
                              }))
                            }
                            className={`opus-press grid h-8 w-8 place-items-center rounded-lg hover:bg-(--field) hover:text-(--ink) ${
                              feedback === "down" ? "text-rose-500" : ""
                            }`}
                          >
                            <ThumbsDown className="h-4 w-4" />
                          </button>

                          {!currentChat.ended && (
                            <button
                              type="button"
                              title="Regenerate response"
                              onClick={() =>
                                void sendPrompt("", { redo: true, redoTargetIdx: idx })
                              }
                              className="opus-press grid h-8 w-8 place-items-center rounded-lg hover:bg-(--field) hover:text-(--ink)"
                            >
                              <RotateCcw className="h-4 w-4" />
                            </button>
                          )}
                        </div>
                      )}
                    </div>
                  );
                })
              )}
              <div ref={messagesEndRef} />
            </main>

            {/* Bottom Rounded Composer Dock (Screenshot 1 & 2) */}
            <div
              className={`relative mx-auto w-full max-w-[820px] px-3 sm:px-5 pb-[max(0.875rem,env(safe-area-inset-bottom))] ${
                currentChat.msgs.length > 0 ? "opus-dock-settle" : ""
              }`}
            >
              {showScrollBottom && !isHomeEmpty && (
                <button
                  type="button"
                  onClick={scrollToBottom}
                  aria-label="Scroll to latest message"
                  title="Jump to latest message"
                  className="flame-glass opus-press opus-panel-in absolute -top-11 right-4 sm:right-6 z-20 grid h-8 w-8 place-items-center rounded-full text-(--muted) hover:text-(--ink)"
                >
                  <ChevronDown className="h-4 w-4" />
                </button>
              )}

              {(uploadNotice || transcribing) && (
                <div className="opus-panel-in mb-2 flex items-center justify-between gap-2 rounded-2xl border border-(--hairline) bg-(--surface) px-3.5 py-2 text-xs shadow-md">
                  <span
                    className={
                      transcribing
                        ? "inline-flex items-center gap-2 text-(--ink)"
                        : "text-red-600 dark:text-red-300"
                    }
                  >
                    {transcribing && (
                      <Loader2 className="h-3.5 w-3.5 animate-spin text-(--accent)" />
                    )}
                    {transcribing ? "Transcribing audio with opusAi…" : uploadNotice}
                  </span>
                  {uploadNotice && (
                    <button
                      type="button"
                      onClick={() => setUploadNotice(null)}
                      aria-label="Dismiss notice"
                      className="p-0.5 hover:opacity-75"
                    >
                      <X className="h-3.5 w-3.5" />
                    </button>
                  )}
                </div>
              )}

              {menuOpen && (
                <div
                  ref={menuRef}
                  className="flame-glass opus-panel-in absolute bottom-[calc(100%+4px)] left-3 sm:left-4 z-30 min-w-[260px] max-w-[calc(100vw-1.5rem)] max-h-[70dvh] overflow-y-auto rounded-[22px] p-1.5"
                >
                  <button
                    type="button"
                    onClick={() => {
                      setMenuOpen(false);
                      fileInputRef.current?.click();
                    }}
                    className="flex w-full items-center gap-2.5 rounded-[14px] px-3 py-2.5 text-left text-sm hover:bg-(--field)"
                  >
                    <ImagePlus className="h-4 w-4 text-(--muted)" />
                    <span>Upload files, MP4 video, images, PDF</span>
                  </button>

                  <button
                    type="button"
                    onClick={() => {
                      setMenuOpen(false);
                      setProjectModalOpen(true);
                    }}
                    className="flex w-full items-center gap-2.5 rounded-[14px] px-3 py-2.5 text-left text-sm hover:bg-(--field)"
                  >
                    <FolderKanban className="h-4 w-4 text-(--accent)" />
                    <span>Project Context ({activeProject.name})</span>
                  </button>

                  <button
                    type="button"
                    onClick={() => {
                      setMenuOpen(false);
                      openConverter("", "opusAi Document");
                    }}
                    className="flex w-full items-center gap-2.5 rounded-[14px] px-3 py-2.5 text-left text-sm hover:bg-(--field)"
                  >
                    <FileDown className="h-4 w-4 text-(--accent)" />
                    <span>Convert Docs, Data &amp; PDF</span>
                  </button>

                  <button
                    type="button"
                    onClick={() => {
                      setMenuOpen(false);
                      openEditorWithBlob(null);
                    }}
                    className="flex w-full items-center gap-2.5 rounded-[14px] px-3 py-2.5 text-left text-sm hover:bg-(--field)"
                  >
                    <SlidersHorizontal className="h-4 w-4 text-(--accent)" />
                    <span>Image Studio</span>
                  </button>

                  <button
                    type="button"
                    onClick={() => {
                      setMenuOpen(false);
                      setBrainOpen(true);
                    }}
                    className="flex w-full items-center justify-between rounded-[14px] px-3 py-2.5 text-left text-sm hover:bg-(--field)"
                  >
                    <span className="inline-flex items-center gap-2.5">
                      <Sparkles className="h-4 w-4 text-(--accent)" />
                      <span>opusAi Memory</span>
                    </span>
                    <span className="text-xs text-(--muted) tabular-nums">
                      {learnedCount}
                    </span>
                  </button>

                  <hr className="my-1 border-t border-(--hairline)" />

                  {(Object.keys(MODE_LABELS) as FlameMode[])
                    .filter((modeKey) => modeKey !== "iqbal")
                    .map((modeKey) => (
                    <button
                      key={modeKey}
                      type="button"
                      onClick={() => {
                        setState((prev) => ({ ...prev, mode: modeKey }));
                        setMenuOpen(false);
                      }}
                      className={`flex w-full items-center justify-between rounded-[14px] px-3 py-2 text-left text-sm hover:bg-(--field) ${
                        state.mode === modeKey ? "bg-(--field) font-semibold" : ""
                      }`}
                    >
                      <span>{MODE_LABELS[modeKey]}</span>
                      {state.mode === modeKey && (
                        <Check className="h-4 w-4 text-(--accent)" />
                      )}
                    </button>
                  ))}

                  <hr className="my-1 border-t border-(--hairline)" />

                  <button
                    type="button"
                    onClick={() => {
                      setTalk((t) => {
                        if (t) stopSpeak();
                        return !t;
                      });
                    }}
                    className="flex w-full items-center gap-2.5 rounded-[14px] px-3 py-2.5 text-left text-sm hover:bg-(--field)"
                  >
                    {talk ? (
                      <Volume2 className="h-4 w-4 text-(--accent)" />
                    ) : (
                      <VolumeX className="h-4 w-4 text-(--muted)" />
                    )}
                    <span>{talk ? "Talk mode: on" : "Talk mode: off"}</span>
                  </button>

                  <button
                    type="button"
                    onClick={() =>
                      setState((prev) => ({ ...prev, web: !prev.web }))
                    }
                    className="flex w-full items-center gap-2.5 rounded-[14px] px-3 py-2.5 text-left text-sm hover:bg-(--field)"
                  >
                    <Globe
                      className={`h-4 w-4 ${
                        state.web ? "text-(--accent)" : "text-(--muted)"
                      }`}
                    />
                    <span>{state.web ? "Web search: on" : "Web search: auto"}</span>
                  </button>

                  <button
                    type="button"
                    onClick={() => {
                      setMenuOpen(false);
                      setAppsHubOpen(true);
                    }}
                    className="flex w-full items-center justify-between gap-2.5 rounded-[14px] px-3 py-2.5 text-left text-sm hover:bg-(--field)"
                  >
                    <span className="inline-flex items-center gap-2.5">
                      <Grid2x2
                        className={`h-4 w-4 ${
                          gmailConnected ||
                          externalApps.microsoftConnected ||
                          externalApps.appleMailConnected ||
                          externalApps.importedAppleNotesCount > 0
                            ? "text-(--accent)"
                            : "text-(--muted)"
                        }`}
                      />
                      <span>Connected Apps, Mail &amp; Messages</span>
                    </span>
                    {(gmailConnected ||
                      externalApps.microsoftConnected ||
                      externalApps.appleMailConnected ||
                      externalApps.importedAppleNotesCount > 0) && (
                      <span className="text-[11px] font-semibold text-(--accent)">
                        Active
                      </span>
                    )}
                  </button>

                  <button
                    type="button"
                    onClick={() => {
                      setMenuOpen(false);
                      setPasteOpen(true);
                    }}
                    className="flex w-full items-center gap-2.5 rounded-[14px] px-3 py-2.5 text-left text-sm hover:bg-(--field)"
                  >
                    <ClipboardPaste className="h-4 w-4 text-(--muted)" />
                    <span>Paste notes or code</span>
                  </button>
                </div>
              )}

              {currentChat.ended ? (
                <div className="opus-composer-glass flex flex-col sm:flex-row items-center justify-between gap-3 rounded-[28px] border border-amber-400/35 px-5 py-4 text-center sm:text-left">
                  <div className="flex items-center gap-3">
                    <div className="grid h-9 w-9 shrink-0 place-items-center rounded-full border border-amber-400/40 bg-amber-500/15 text-amber-300">
                      <Lock className="h-4 w-4" />
                    </div>
                    <div>
                      <div className="text-sm font-semibold text-(--ink)">
                        This chat has ended
                      </div>
                      <p className="text-xs text-(--muted)">
                        Because foul language was used, opusAi ended and locked this chat kindly. Start a new chat whenever you&apos;re ready.
                      </p>
                    </div>
                  </div>
                  <button
                    type="button"
                    onClick={() => handleNewChat()}
                    className="opus-press inline-flex h-9 shrink-0 items-center gap-1.5 rounded-full bg-(--accent) px-4 text-xs font-semibold text-(--accent-ink) shadow-sm hover:opacity-90"
                  >
                    <Plus className="h-3.5 w-3.5" />
                    <span>Start New Chat</span>
                  </button>
                </div>
              ) : (
              <form
                onSubmit={(e) => {
                  e.preventDefault();
                  if (busy) {
                    abortRef.current?.abort();
                    return;
                  }
                  stopSpeak();
                  void sendPrompt(input);
                }}
              >
                <div className="opus-composer-glass rounded-[28px] border border-(--hairline) px-3.5 pt-3 pb-2.5">
                  {state.mode === "video" && (
                    <div className="mb-2 flex flex-wrap items-center justify-between gap-2 rounded-2xl border border-(--hairline) bg-(--field) px-3 py-1.5 text-xs">
                      <div className="flex items-center gap-2 font-medium text-(--ink)">
                        <Film className="h-3.5 w-3.5 text-(--accent)" />
                        <span>Veo Video Generator</span>
                      </div>
                      <div className="flex items-center gap-1.5">
                        {(["16:9", "9:16"] as const).map((ratio) => (
                          <button
                            key={ratio}
                            type="button"
                            onClick={() => setVideoAspectRatio(ratio)}
                            className={`rounded-lg px-2 py-0.5 text-[11px] font-medium tabular-nums transition-colors ${
                              videoAspectRatio === ratio
                                ? "bg-(--accent) text-(--accent-ink)"
                                : "bg-(--base) text-(--muted) hover:text-(--ink)"
                            }`}
                          >
                            {ratio}
                          </button>
                        ))}
                        <span className="text-(--muted)" aria-hidden="true">|</span>
                        {(["5s", "8s", "10s"] as const).map((dur) => (
                          <button
                            key={dur}
                            type="button"
                            onClick={() => setVideoDuration(dur)}
                            className={`rounded-lg px-2 py-0.5 text-[11px] font-medium tabular-nums transition-colors ${
                              videoDuration === dur
                                ? "bg-(--accent) text-(--accent-ink)"
                                : "bg-(--base) text-(--muted) hover:text-(--ink)"
                            }`}
                          >
                            {dur}
                          </button>
                        ))}
                      </div>
                    </div>
                  )}

                  {attachments.length > 0 && (
                    <div className="flex flex-wrap items-center gap-2 pb-2.5">
                      {attachments.map((att, idx) => (
                        <div
                          key={att.id || idx}
                          className="relative inline-flex items-center gap-2"
                        >
                          {att.videoUrl || att.file?.mimeType?.startsWith("video/") ? (
                            <div className="flex items-center gap-2.5 rounded-2xl border border-(--hairline) bg-(--field) p-1.5 pr-7 text-xs">
                              <video
                                src={att.videoUrl || att.file?.videoUrl}
                                muted
                                playsInline
                                preload="metadata"
                                className="h-12 w-20 rounded-xl object-cover bg-black shrink-0"
                              />
                              <div className="min-w-[130px] max-w-[210px] space-y-1">
                                <div className="truncate font-medium text-(--ink)">
                                  {att.file?.name || "video.mp4"}
                                </div>
                                {att.uploadPhase === "error" ? (
                                  <div className="text-[11px] text-red-600 dark:text-red-400 truncate">
                                    {att.uploadError || "Upload failed"}
                                  </div>
                                ) : att.uploadPhase === "uploading" ||
                                  att.uploadPhase === "processing" ? (
                                  <div className="space-y-1">
                                    <div className="flex items-center justify-between text-[10px] text-(--muted) tabular-nums">
                                      <span>
                                        {att.uploadPhase === "processing"
                                          ? "Processing in Gemini…"
                                          : "Uploading MP4…"}
                                      </span>
                                      <span>{att.uploadProgress ?? 0}%</span>
                                    </div>
                                    <div className="h-1.5 w-full overflow-hidden rounded-full bg-(--base)">
                                      <div
                                        className="h-full rounded-full bg-(--accent) transition-all duration-200"
                                        style={{
                                          width: `${Math.max(4, att.uploadProgress ?? 0)}%`,
                                        }}
                                      />
                                    </div>
                                  </div>
                                ) : (
                                  <div className="text-[11px] text-(--muted) tabular-nums">
                                    Ready ·{" "}
                                    {att.file?.sizeBytes
                                      ? formatBytes(att.file.sizeBytes)
                                      : "MP4"}
                                  </div>
                                )}
                              </div>
                            </div>
                          ) : att.file ? (
                            <div className="inline-flex items-center gap-2 rounded-full border border-(--hairline) bg-(--field) px-3 py-1.5 pr-7 text-xs">
                              <FileText className="h-3.5 w-3.5" />
                              <span className="max-w-[180px] truncate">
                                {att.file.name}
                              </span>
                              {att.file.text && (
                                <button
                                  type="button"
                                  onClick={() =>
                                    openConverter(
                                      att.file?.text || "",
                                      att.file?.name || "Document"
                                    )
                                  }
                                  className="rounded-full bg-(--accent)/15 px-2 py-0.5 text-[11px] font-semibold text-(--accent) hover:opacity-85"
                                >
                                  Convert
                                </button>
                              )}
                            </div>
                          ) : (
                            <div className="relative inline-flex items-center gap-2 pr-2">
                              <img
                                src={att.url}
                                alt="Pending attachment"
                                referrerPolicy="no-referrer"
                                className="block h-14 rounded-xl"
                              />
                              <button
                                type="button"
                                onClick={() =>
                                  att.url && openEditorWithBlob(dataUrlToBlob(att.url))
                                }
                                className="inline-flex items-center gap-1 rounded-full border border-(--hairline) bg-(--field) px-2.5 py-1 text-xs font-medium hover:opacity-85"
                              >
                                <Pencil className="h-3 w-3" />
                                Edit
                              </button>
                            </div>
                          )}
                          <button
                            type="button"
                            aria-label="Remove attachment"
                            onClick={() =>
                              setAttachments((prev) =>
                                prev.filter((_, i) => i !== idx)
                              )
                            }
                            className="absolute -top-1.5 -right-1.5 grid h-5 w-5 place-items-center rounded-full bg-(--accent) text-[11px] text-(--accent-ink)"
                          >
                            <X className="h-3 w-3" />
                          </button>
                        </div>
                      ))}
                    </div>
                  )}

                  <textarea
                    ref={textareaRef}
                    rows={1}
                    value={input}
                    onChange={(e) => {
                      setInput(e.target.value);
                      e.target.style.height = "auto";
                      e.target.style.height = `${Math.min(
                        e.target.scrollHeight,
                        160
                      )}px`;
                    }}
                    onKeyDown={(e) => {
                      if (e.key === "Enter" && !e.shiftKey) {
                        e.preventDefault();
                        if (!busy) {
                          stopSpeak();
                          void sendPrompt(input);
                        }
                      }
                    }}
                    placeholder={
                      currentChat.temporary
                        ? "Temporary chat with opusAi…"
                        : "Chat with opusAi…"
                    }
                    className="w-full resize-none border-0 bg-transparent px-1.5 pt-0.5 pb-2.5 text-[15px] leading-snug outline-none placeholder:text-(--muted)"
                  />

                  <div className="flex items-center gap-1.5">
                    <button
                      ref={plusBtnRef}
                      type="button"
                      onClick={() => {
                        setModelMenuOpen(false);
                        setMenuOpen((o) => !o);
                      }}
                      aria-label="Attach or choose tools"
                      className="opus-press grid h-9 w-9 place-items-center rounded-full text-(--muted) hover:bg-(--field) hover:text-(--ink) shrink-0"
                    >
                      <Plus className="h-5 w-5" />
                    </button>

                    {/* Model + Claude-style Effort Setting Dropdown */}
                    <div className="relative shrink-0">
                      <button
                        ref={modelBtnRef}
                        type="button"
                        onClick={() => {
                          setMenuOpen(false);
                          setModelMenuOpen((o) => !o);
                        }}
                        title="Choose opusAi model routing & effort level"
                        className="opus-press inline-flex h-9 items-center gap-1.5 rounded-full px-3 text-xs font-medium text-(--muted) hover:bg-(--field) hover:text-(--ink) whitespace-nowrap shrink-0"
                      >
                        <span className="font-semibold text-(--ink)">opusAi</span>
                        <span aria-hidden="true">·</span>
                        <span className="font-semibold text-(--accent)">
                          {currentEffort.label}
                        </span>
                        <ChevronDown className="h-3.5 w-3.5" />
                      </button>

                      {modelMenuOpen && (
                        <div
                          ref={modelMenuRef}
                          className="flame-glass opus-panel-in absolute bottom-[calc(100%+10px)] left-0 z-30 w-[min(318px,calc(100vw-2rem))] rounded-[22px] p-2"
                        >
                          <div className="px-2.5 py-1 text-[11px] font-semibold uppercase tracking-wide text-(--muted)">
                            opusAi Model &amp; Router
                          </div>
                          {MODEL_PROFILES.map((profile) => {
                            const active = state.tier === profile.tierIndex;
                            return (
                              <button
                                key={profile.tier}
                                type="button"
                                onClick={() => {
                                  setState((prev) => ({
                                    ...prev,
                                    tier: profile.tierIndex,
                                  }));
                                }}
                                className={`flex w-full items-start justify-between gap-2 rounded-2xl px-2.5 py-2 text-left hover:bg-(--field) ${
                                  active ? "bg-(--field-active)" : ""
                                }`}
                              >
                                <div className="min-w-0">
                                  <div className="text-xs font-semibold text-(--ink)">
                                    {profile.title}
                                  </div>
                                  <div className="mt-0.5 text-[11px] leading-snug text-(--muted)">
                                    {profile.summary}
                                  </div>
                                </div>
                                {active && (
                                  <Check className="mt-0.5 h-4 w-4 shrink-0 text-(--accent)" />
                                )}
                              </button>
                            );
                          })}

                          {/* Effort Setting directly under Model tab like Claude */}
                          <div className="mt-1.5 border-t border-(--hairline) pt-2 px-1">
                            <div className="px-1.5 pb-1.5 flex items-center justify-between text-[11px] font-semibold uppercase tracking-wide text-(--muted)">
                              <span>Effort</span>
                              <span className="normal-case font-normal">
                                {currentEffort.summary}
                              </span>
                            </div>
                            <div className="grid grid-cols-4 gap-1">
                              {(["low", "medium", "high", "max"] as const).map(
                                (lvl) => {
                                  const isEffortActive =
                                    (state.effort || "medium") === lvl;
                                  return (
                                    <button
                                      key={lvl}
                                      type="button"
                                      onClick={() => {
                                        setState((prev) => ({
                                          ...prev,
                                          effort: lvl,
                                        }));
                                      }}
                                      className={`rounded-xl py-1.5 text-center text-xs font-semibold capitalize transition-colors ${
                                        isEffortActive
                                          ? "bg-(--accent) text-(--accent-ink)"
                                          : "bg-(--field) text-(--muted) hover:text-(--ink)"
                                      }`}
                                    >
                                      {lvl}
                                    </button>
                                  );
                                }
                              )}
                            </div>
                          </div>
                        </div>
                      )}
                    </div>

                    {/* Quick desktop mode toggles */}
                    <button
                      type="button"
                      onClick={() =>
                        setState((prev) => {
                          const activating =
                            prev.mode !== "code" || prev.tier !== 4;
                          return {
                            ...prev,
                            mode: activating ? "code" : "auto",
                            tier: activating ? 4 : 0,
                          };
                        })
                      }
                      title="opusAi Code Specialist"
                      className={`opus-press hidden sm:inline-flex h-8 items-center gap-1 rounded-full px-2.5 text-xs font-medium whitespace-nowrap ${
                        state.mode === "code" || state.tier === 4
                          ? "bg-(--accent)/15 text-(--accent)"
                          : "text-(--muted) hover:bg-(--field) hover:text-(--ink)"
                      }`}
                    >
                      <Code2 className="h-3.5 w-3.5" />
                      <span>Code</span>
                    </button>

                    <button
                      type="button"
                      onClick={() =>
                        setState((prev) => ({ ...prev, web: !prev.web }))
                      }
                      title={
                        state.web
                          ? "Always search the web: ON"
                          : "Live web search: Auto (click to force ON)"
                      }
                      className={`opus-press hidden sm:inline-flex h-8 items-center gap-1 rounded-full px-2.5 text-xs font-medium whitespace-nowrap ${
                        state.web
                          ? "bg-(--accent)/15 text-(--accent)"
                          : "text-(--muted) hover:bg-(--field) hover:text-(--ink)"
                      }`}
                    >
                      <Globe className="h-3.5 w-3.5" />
                      <span>{state.web ? "Web on" : "Web"}</span>
                    </button>

                    <button
                      type="button"
                      onClick={() => setAppsHubOpen(true)}
                      title="Connect Google Workspace, Microsoft 365, and Apple Mail & Messages"
                      className={`opus-press hidden sm:inline-flex h-8 items-center gap-1 rounded-full px-2.5 text-xs font-medium whitespace-nowrap ${
                        gmailEnabled ||
                        externalApps.microsoftConnected ||
                        externalApps.appleMailConnected ||
                        externalApps.importedAppleNotesCount > 0
                          ? "bg-(--accent)/15 text-(--accent)"
                          : gmailConnected
                          ? "text-(--ink) hover:bg-(--field)"
                          : "text-(--muted) hover:bg-(--field) hover:text-(--ink)"
                      }`}
                    >
                      <Grid2x2
                        className={`h-3.5 w-3.5 ${
                          gmailConnected ||
                          externalApps.microsoftConnected ||
                          externalApps.appleMailConnected
                            ? "text-(--accent)"
                            : ""
                        }`}
                      />
                      <span>Apps &amp; Mail</span>
                    </button>

                    {state.mode === "iqbal" ? (
                      <button
                        type="button"
                        onClick={() =>
                          setState((prev) => ({
                            ...prev,
                            mode: "auto",
                            tier: 0,
                          }))
                        }
                        title="Iqbal Advanced Tech Mode active (Free Tier) · Click to exit"
                        className="opus-press inline-flex h-8 items-center gap-1.5 rounded-full border border-cyan-400/35 bg-cyan-500/15 px-2.5 text-xs font-semibold text-cyan-300 hover:bg-cyan-500/25 whitespace-nowrap"
                      >
                        <Zap className="h-3.5 w-3.5 text-cyan-300" />
                        <span>{MODE_LABELS.iqbal}</span>
                        <X className="h-3 w-3 opacity-80" />
                      </button>
                    ) : state.mode !== "auto" && state.mode !== "code" ? (
                      <button
                        type="button"
                        onClick={() => setMenuOpen(true)}
                        className="opus-press hidden sm:inline-flex h-8 items-center rounded-full bg-(--accent)/15 px-2.5 text-xs font-medium text-(--accent)"
                      >
                        {MODE_LABELS[state.mode]}
                      </button>
                    ) : null}

                    <span className="flex-1" />

                    <button
                      type="button"
                      onClick={() => fileInputRef.current?.click()}
                      aria-label="Attach files"
                      title="Attach MP4 video, images, PDFs, or code files"
                      className="opus-press grid h-9 w-9 place-items-center rounded-full text-(--muted) hover:bg-(--field) hover:text-(--ink) shrink-0"
                    >
                      <Paperclip className="h-4 w-4" />
                    </button>

                    {speechCtor && (
                      <button
                        type="button"
                        onClick={handleToggleMic}
                        aria-label={listening ? "Stop listening" : "Voice input"}
                        className={`opus-press grid h-9 w-9 place-items-center rounded-full shrink-0 ${
                          listening
                            ? "bg-(--accent) text-(--accent-ink)"
                            : "text-(--muted) hover:bg-(--field) hover:text-(--ink)"
                        }`}
                      >
                        {listening ? (
                          <MicOff className="h-4 w-4" />
                        ) : (
                          <Mic className="h-4 w-4" />
                        )}
                      </button>
                    )}

                    <button
                      type="submit"
                      aria-label={busy ? "Stop generating" : "Send message"}
                      className="flame-send grid h-10 w-10 place-items-center rounded-full shrink-0"
                    >
                      {busy ? (
                        <Square className="h-4 w-4 fill-current" />
                      ) : (
                        <ArrowUp className="h-5 w-5" />
                      )}
                    </button>
                  </div>
                </div>
              </form>
              )}

              <input
                ref={fileInputRef}
                type="file"
                hidden
                multiple
                accept="image/*,video/*,.mp4,.mov,.m4v,.webm,.mkv,audio/*,.pdf,.docx,text/*,.txt,.md,.csv,.json,.js,.jsx,.ts,.tsx,.py,.html,.css,.java,.c,.cpp,.cs,.go,.rs,.rb,.php,.sh,.sql,.xml,.yaml,.yml,.log,.ini,.toml,.ico,.svg,.mp3,.wav,.m4a,.ogg"
                onChange={(e) => {
                  if (e.target.files?.length) {
                    void handleAttachFiles(e.target.files);
                  }
                  e.target.value = "";
                }}
              />
            </div>
          </>
        )}

        {/* Global Chat Search Modal (Ctrl+K) */}
        {searchModalOpen && (
          <div
            className="fixed inset-0 z-50 flex items-start justify-center bg-black/50 p-4 pt-16 backdrop-blur-xs"
            onClick={() => setSearchModalOpen(false)}
          >
            <div
              className="flame-glass w-full max-w-lg rounded-[24px] p-3 shadow-2xl"
              onClick={(e) => e.stopPropagation()}
              role="dialog"
              aria-modal="true"
              aria-label="Search chats"
            >
              <div className="flex items-center gap-2 border-b border-(--hairline) px-2 pb-2.5">
                <Search className="h-4 w-4 text-(--muted)" />
                <input
                  autoFocus
                  value={searchModalQuery}
                  onChange={(e) => setSearchModalQuery(e.target.value)}
                  placeholder="Search conversations and messages…"
                  className="flex-1 bg-transparent text-sm outline-none"
                />
                <button
                  type="button"
                  onClick={() => setSearchModalOpen(false)}
                  className="rounded-lg p-1 text-(--muted) hover:text-(--ink)"
                >
                  <X className="h-4 w-4" />
                </button>
              </div>
              <div className="mt-2 max-h-80 overflow-y-auto space-y-1">
                {modalSearchResults.length === 0 ? (
                  <div className="py-8 text-center text-xs text-(--muted)">
                    No matching chats found.
                  </div>
                ) : (
                  modalSearchResults.map((chat) => {
                    const lastMsg = chat.msgs[chat.msgs.length - 1]?.text || "";
                    return (
                      <button
                        key={chat.id}
                        type="button"
                        onClick={() => {
                          setActiveSection("chats");
                          setState((prev) => ({
                            ...prev,
                            cur: chat.id,
                            curProject: chat.projectId || prev.curProject,
                          }));
                          setActiveArtifact(null);
                          setArtifactExpanded(false);
                          setSearchModalOpen(false);
                          setSearchModalQuery("");
                        }}
                        className="flex w-full items-start gap-2.5 rounded-xl px-3 py-2 text-left hover:bg-(--field)"
                      >
                        {chat.pinned && (
                          <Pin className="mt-1 h-3 w-3 shrink-0 text-(--accent)" />
                        )}
                        <div className="min-w-0 flex-1">
                          <div className="truncate text-sm font-medium">
                            {chat.title}
                          </div>
                          {lastMsg && (
                            <div className="truncate text-xs text-(--muted)">
                              {lastMsg.slice(0, 90)}
                            </div>
                          )}
                        </div>
                        <span className="text-[11px] font-medium text-(--muted) tabular-nums shrink-0">
                          {formatRelativeTime(chat.updatedAt)}
                        </span>
                      </button>
                    );
                  })
                )}
              </div>
            </div>
          </div>
        )}

        {/* Paste Notes Modal */}
        {pasteOpen && (
          <div
            className="fixed inset-0 z-50 flex flex-col bg-(--base)"
            role="dialog"
            aria-modal="true"
            aria-label="Paste notes"
          >
            <div className="mx-auto mt-3 flex w-[calc(100%-24px)] max-w-3xl items-center gap-2 rounded-2xl border border-(--hairline) bg-(--surface) px-4 py-2.5">
              <h2 className="flex-1 text-base font-semibold">Paste notes or code</h2>
              <button
                type="button"
                onClick={() => setPasteOpen(false)}
                className="rounded-full border border-(--hairline) bg-(--field) px-3.5 py-1.5 text-xs font-medium"
              >
                Cancel
              </button>
              <button
                type="button"
                onClick={() => {
                  let text = pasteDraft.trim();
                  if (!text) return;
                  if (text.length > 80000) {
                    text = `${text.slice(0, 80000)}\n…(truncated)`;
                  }
                  setAttachments((prev) =>
                    [
                      ...prev,
                      { id: createId(), file: { name: "Pasted notes", text } },
                    ].slice(0, 8)
                  );
                  setPasteDraft("");
                  setPasteOpen(false);
                  textareaRef.current?.focus();
                }}
                className="rounded-full bg-(--accent) px-4 py-1.5 text-xs font-semibold text-(--accent-ink)"
              >
                Attach
              </button>
            </div>
            <div className="mx-auto flex w-full max-w-3xl flex-1 flex-col gap-3 px-4 py-4">
              <textarea
                autoFocus
                value={pasteDraft}
                onChange={(e) => setPasteDraft(e.target.value)}
                placeholder="Paste logs, source files, or reference notes…"
                className="w-full flex-1 rounded-2xl border border-(--hairline) bg-(--surface) p-4 text-sm outline-none focus-visible:ring-2 focus-visible:ring-(--accent)"
              />
            </div>
          </div>
        )}

        {/* Settings & Profile Split-Pane View (Screenshot 3) */}
        <SettingsModal
          open={settingsOpen}
          profile={userProfile}
          effort={state.effort}
          tier={state.tier}
          brain={state.brain}
          learn={state.learn}
          learned={state.learned}
          dark={dark}
          chats={savedChats}
          onSaveProfile={async (patch) => {
            const nextProfile: UserProfile = {
              ...userProfile,
              ...patch,
            };
            setUserProfile(nextProfile);
            syncProfileToCloud(state, nextProfile);
          }}
          onUpdateWorkspace={(patch) => {
            setState((prev) => ({
              ...prev,
              ...patch,
            }));
          }}
          onToggleDark={(isDark) => setDark(isDark)}
          onOpenProjects={() => setActiveSection("projects")}
          onSignOut={async () => {
            setSettingsOpen(false);
            await handleSignOut();
          }}
          onDeleteAccount={async () => {
            if (!firebaseUser) return;
            await deleteAllUserAccountData(firebaseUser.uid);
            setSettingsOpen(false);
            await handleSignOut();
          }}
          onClose={() => setSettingsOpen(false)}
        />

        {/* Projects & Long-Term Context Modal */}
        <ProjectModal
          open={projectModalOpen}
          projects={state.projects}
          activeProjectId={activeProject.id}
          onSelectProject={(projectId) => {
            setState((prev) => ({
              ...prev,
              curProject: projectId,
              chats: prev.chats.map((c) =>
                c.id === currentChat.id && c.msgs.length === 0
                  ? { ...c, projectId }
                  : c
              ),
            }));
          }}
          onCreateProject={(name) => {
            const proj: ProjectWorkspace = {
              id: createId(),
              name,
              description: "",
              instructions: "",
              files: [],
              updatedAt: Date.now(),
            };
            setState((prev) => ({
              ...prev,
              projects: [...prev.projects, proj],
              curProject: proj.id,
            }));
            if (uidRef.current) void saveUserProject(uidRef.current, proj);
          }}
          onUpdateProject={(id, patch) => {
            setState((prev) => {
              const nextProjects = prev.projects.map((p) =>
                p.id === id ? { ...p, ...patch, updatedAt: Date.now() } : p
              );
              const updated = nextProjects.find((p) => p.id === id);
              if (uidRef.current && updated) {
                void saveUserProject(uidRef.current, updated);
              }
              return { ...prev, projects: nextProjects };
            });
          }}
          onDeleteProject={(id) => {
            if (uidRef.current) void deleteUserProjectDoc(uidRef.current, id);
            setState((prev) => {
              const remaining = prev.projects.filter((p) => p.id !== id);
              if (remaining.length === 0) return prev;
              const fallbackId = remaining[0].id;
              return {
                ...prev,
                projects: remaining,
                curProject: prev.curProject === id ? fallbackId : prev.curProject,
                chats: prev.chats.map((c) =>
                  c.projectId === id ? { ...c, projectId: fallbackId } : c
                ),
              };
            });
          }}
          onClose={() => setProjectModalOpen(false)}
        />

        {/* opusAi Memory Modal */}
        <BrainModal
          open={brainOpen}
          brain={state.brain}
          learned={state.learned}
          learnEnabled={state.learn}
          onUpdateBrain={(brain) => setState((prev) => ({ ...prev, brain }))}
          onAddLearned={(item) =>
            setState((prev) => ({
              ...prev,
              learned: prev.learned.includes(item) ? prev.learned : [...prev.learned, item],
            }))
          }
          onBatchAddLearned={(items) =>
            setState((prev) => {
              const toAdd = items.filter((m) => !prev.learned.includes(m));
              return toAdd.length === 0 ? prev : { ...prev, learned: [...prev.learned, ...toAdd] };
            })
          }
          onDeleteLearned={(index) =>
            setState((prev) => ({
              ...prev,
              learned: prev.learned.filter((_, i) => i !== index),
            }))
          }
          onClearLearned={() =>
            setState((prev) => ({ ...prev, learned: [] }))
          }
          onToggleLearn={(learn) => setState((prev) => ({ ...prev, learn }))}
          onClose={() => setBrainOpen(false)}
        />
      </div>

      {/* Interactive Artifact Workspace */}
      <ArtifactPanel
        artifact={activeArtifact}
        expanded={artifactExpanded}
        onToggleExpand={() => setArtifactExpanded((e) => !e)}
        onClose={() => {
          setActiveArtifact(null);
          setArtifactExpanded(false);
        }}
        onFixError={(errorSummary, htmlCode) => {
          void sendPrompt(
            `Fix this runtime error in the Artifact and return the complete fixed <opus_artifact>:\n\nError: ${errorSummary}\n\n\`\`\`html\n${htmlCode.slice(
              0,
              40000
            )}\n\`\`\``,
            { overrideMode: "build" }
          );
        }}
        onOpenEditor={(blob) => openEditorWithBlob(blob)}
      />

      {/* Image Studio Modal */}
      <PhotoEditorModal
        open={editorOpen}
        blob={editorBlob}
        onSelectBlob={(b) => setEditorBlob(b)}
        onClose={() => {
          setEditorOpen(false);
          setEditorBlob(null);
        }}
        onSendToChat={(att) => {
          setAttachments((prev) => [...prev, { ...att, id: createId() }].slice(0, 8));
          textareaRef.current?.focus();
        }}
      />

      {/* Universal File & PDF Converter Modal */}
      <FileConverterModal
        key={`${converterOpen}-${converterSeed.title}-${converterSeed.text.length}`}
        open={converterOpen}
        initialText={converterSeed.text}
        initialTitle={converterSeed.title}
        onClose={() => setConverterOpen(false)}
        onAskFlame={(prompt, file) => {
          void sendPrompt(prompt, {
            inlineAttachment: { id: createId(), file },
          });
        }}
      />

      {/* Connected Apps, Mail & Messages Modal */}
      <AppsHubModal
        open={appsHubOpen}
        googleConnected={gmailConnected}
        googleAppsAlwaysOn={gmailEnabled}
        onConnectGoogle={async () => {
          await connectGmailAccess();
        }}
        onToggleGoogleAlwaysOn={(enabled) => setGmailEnabled(enabled)}
        onClose={() => setAppsHubOpen(false)}
      />

      {/* Stealth Hardware & OS Foundry (Ctrl+Shift+X / Triple-click opusAi / /iqbal) */}
      <StarkFoundryModal
        open={starkOpen}
        onClose={() => setStarkOpen(false)}
        onSynthesizePrompt={(prompt, overrideMode) => {
          if (overrideMode === "iqbal") {
            setState((prev) => ({
              ...prev,
              mode: "iqbal",
              tier: 3,
              effort: "max",
            }));
            void sendPrompt(prompt, {
              overrideMode,
              overrideTier: 3,
              overrideEffort: "max",
            });
            return;
          }
          void sendPrompt(prompt, { overrideMode });
        }}
      />
    </div>
  );
}

export default function App() {
  return (
    <FirestoreErrorBoundary>
      <OpusWorkspaceApp />
    </FirestoreErrorBoundary>
  );
}

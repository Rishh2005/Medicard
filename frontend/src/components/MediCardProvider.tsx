"use client";

import { deleteUser, User } from "firebase/auth";
import { deleteDoc, doc } from "firebase/firestore";
import { Activity } from "lucide-react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import {
  Component,
  createContext,
  ErrorInfo,
  ReactNode,
  useCallback,
  useContext,
  useEffect,
  useRef,
  useState,
} from "react";
import {
  type AccountPortalType,
  AuthAccountSummary,
  type PatientHealthSurvey,
  fetchServerProfile,
  healthCheck,
  RoutingResult,
  updateServerProfile,
  type UserProfileFields,
} from "@/lib/api";
import {
  CareWorkflowRecord,
  checkGoogleRedirectResult,
  clearWorkspaceTokenCache,
  connectGoogleWorkspace,
  consumePendingGoogleAccountType,
  createCareWorkflow,
  createWorkspaceLink,
  db,
  ensureUserProfile,
  getUserProfile,
  googleSignIn,
  initAuth,
  listCareWorkflows,
  listWorkspaceLinks,
  logout,
  removeCareWorkflow,
  removeWorkspaceLink,
  saveUserProfile,
  updateCareWorkflowStatus,
  WorkspaceLinkRecord,
} from "@/lib/firebase";
import { AppShell } from "./AppShell";
import { AuthPortal } from "./AuthPortal";
import { SelectedFacility } from "./CareNetworkMapPanel";
import { ConfirmActionModal, ConfirmActionRequest } from "./ConfirmActionModal";
import { OfflineBanner } from "./OfflineBanner";
import { PatientHealthSurveyForm } from "./PatientHealthSurveyForm";
import { PWAInstallButton } from "./PWAInstallButton";
import { QuotaBanner } from "./QuotaBanner";
import { ServiceWorkerRegister } from "./ServiceWorkerRegister";
import { VoiceAgentPopup } from "./VoiceAgentPopup";
import { useOnlineStatus } from "@/hooks/useOnlineStatus";
import {
  clearOfflineWorkspaceCache,
  enqueueOfflineAction,
  getOfflineQueue,
  loadOfflineLinks,
  loadOfflineWorkflows,
  saveOfflineSnapshot,
  setOfflineQueue,
} from "@/lib/offlineCache";
import { type AppLanguage, isRtlLanguage, isValidLanguage } from "@/lib/i18n/languages";
import type { TravelerLang } from "@/lib/travelerData";

export interface AssistantProposedAction {
  actionType:
    | "create_ticket"
    | "create_refund"
    | "approve_refund"
    | "reject_refund"
    | "send_email"
    | "create_calendar_event"
    | "create_task"
    | "create_doc"
    | "append_doc"
    | "create_sheet"
    | "append_sheet_row"
    | "create_meet_space";
  summary: string;
  requiresElevation?: boolean;
  payload: Record<string, unknown>;
}

export interface AssistantTurnRecord {
  id: string;
  role: "user" | "assistant";
  text: string;
  traceId?: string;
  blocked?: boolean;
  cacheHit?: boolean;
  latencyMs?: number;
  router?: {
    tier: "easy" | "hard" | "blocked";
    model: string;
    reason?: string;
  };
  guardrails?: {
    verdict: string;
    piiRedactedCount: number;
    piiTypes?: string[];
    competitorFiltered?: boolean;
  };
  ragSources?: Array<{ docId: string; title: string; category: string; score: number }>;
  toolsUsed?: Array<{ name: string; status: string; latencyMs?: number }>;
  pendingActions?: AssistantProposedAction[];
  executedIndexes?: number[];
}

interface MediCardContextValue {
  mapsApiKey: string;
  firebaseUser: User | null;
  accountUser: AuthAccountSummary | null;
  accountType: AccountPortalType;
  userProfile: UserProfileFields | null;
  workspaceToken: string | null;
  clinicalToken: string;
  serviceStatus: "checking" | "operational" | "unavailable";
  isOnline: boolean;
  pendingSyncCount: number;
  syncMessage: string;
  globalError: string;
  setGlobalError: (msg: string) => void;
  workflows: CareWorkflowRecord[];
  workspaceLinks: WorkspaceLinkRecord[];
  selectedFacility: SelectedFacility | null;
  setSelectedFacility: (facility: SelectedFacility | null) => void;
  activeRoute: RoutingResult | null;
  setActiveRoute: (route: RoutingResult | null) => void;
  aiTurns: AssistantTurnRecord[];
  setAiTurns: React.Dispatch<React.SetStateAction<AssistantTurnRecord[]>>;
  aiInteractionId: string | null;
  setAiInteractionId: (id: string | null) => void;
  preferredLanguage: TravelerLang;
  setPreferredLanguage: (lang: TravelerLang) => void;
  destinationCountry: string;
  setDestinationCountry: (code: string) => void;
  refreshFirestoreData: () => Promise<void>;
  refreshUserProfile: () => Promise<void>;
  saveFullProfile: (patch: UserProfileFields & { displayName?: string }) => Promise<void>;
  saveWorkflow: (input: {
    title: string;
    priority: "routine" | "urgent" | "immediate";
    route: "routine_review_queue" | "urgent_clinician_review" | "immediate_clinician_review";
    facilityName?: string;
    facilityAddress?: string;
    notes?: string;
  }) => Promise<string | null>;
  advanceWorkflow: (wf: CareWorkflowRecord) => Promise<void>;
  deleteWorkflow: (workflowId: string) => Promise<void>;
  pinLink: (link: {
    kind: "doc" | "sheet" | "calendar" | "meet" | "task" | "gmail";
    title: string;
    externalId: string;
    externalUrl: string;
    workflowId?: string;
  }) => Promise<void>;
  deleteLink: (linkId: string) => Promise<void>;
  requestConfirm: (req: ConfirmActionRequest) => void;
  workspaceFetch: <T>(url: string, init?: RequestInit) => Promise<T>;
  handleWorkspaceAuthExpired: () => void;
  reconnectGoogle: () => Promise<void>;
  signOut: () => Promise<void>;
  deleteAccount: () => Promise<void>;
}

const SESSION_STORAGE_KEY = "medicard:session";
const PROFILE_SNAPSHOT_KEY = "medicard:profile:snapshot";

interface SavedSession {
  token: string;
  user: AuthAccountSummary;
}

function saveLocalSession(token: string, user: AuthAccountSummary): void {
  if (typeof window === "undefined") return;
  try {
    const payload: SavedSession = { token, user };
    window.localStorage.setItem(SESSION_STORAGE_KEY, JSON.stringify(payload));
  } catch {
    // Ignore storage quota errors
  }
}

function readLocalSession(): SavedSession | null {
  if (typeof window === "undefined") return null;
  try {
    const raw = window.localStorage.getItem(SESSION_STORAGE_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as SavedSession;
    if (parsed?.token && parsed?.user?.username) return parsed;
    return null;
  } catch {
    return null;
  }
}

function clearLocalSession(): void {
  if (typeof window === "undefined") return;
  try {
    window.localStorage.removeItem(SESSION_STORAGE_KEY);
  } catch {
    // Ignore storage failures
  }
}

function saveProfileSnapshot(profile: UserProfileFields, displayName?: string): void {
  if (typeof window === "undefined") return;
  try {
    window.localStorage.setItem(
      PROFILE_SNAPSHOT_KEY,
      JSON.stringify({ ...profile, ...(displayName ? { displayName } : {}) })
    );
  } catch {
    // Ignore storage quota errors
  }
}

function clearAccountLocalCaches(): void {
  if (typeof window === "undefined") return;
  try {
    window.localStorage.removeItem(SESSION_STORAGE_KEY);
    window.localStorage.removeItem(PROFILE_SNAPSHOT_KEY);
    window.localStorage.removeItem("medicard:chat:history");
    const keysToRemove: string[] = [];
    for (let i = 0; i < window.localStorage.length; i += 1) {
      const k = window.localStorage.key(i);
      if (k && k.startsWith("medicard:fitness:")) keysToRemove.push(k);
    }
    keysToRemove.forEach((k) => window.localStorage.removeItem(k));
  } catch {
    // Ignore storage failures
  }
}

const MediCardContext = createContext<MediCardContextValue | null>(null);

export function useMediCard(): MediCardContextValue {
  const ctx = useContext(MediCardContext);
  if (!ctx) {
    throw new Error("useMediCard must be used within MediCardProvider");
  }
  return ctx;
}

class WorkspaceErrorBoundary extends Component<
  { children: ReactNode },
  { hasError: boolean; message: string }
> {
  constructor(props: { children: ReactNode }) {
    super(props);
    this.state = { hasError: false, message: "" };
  }

  static getDerivedStateFromError(error: Error) {
    return { hasError: true, message: error.message || "An unexpected error occurred." };
  }

  componentDidCatch(error: Error, info: ErrorInfo) {
    console.error("MediCard Workspace Error:", error, info);
  }

  render() {
    if (this.state.hasError) {
      return (
        <main className="login-shell login-shell-center">
          <div className="login-card panel">
            <p className="eyebrow">Session recovery</p>
            <h1>Workspace interrupted</h1>
            <p className="muted">{this.state.message}</p>
            <button
              type="button"
              className="primary-button full-width"
              onClick={() => this.setState({ hasError: false, message: "" })}
            >
              Reload workspace
            </button>
          </div>
        </main>
      );
    }
    return this.props.children;
  }
}



export function MediCardProvider({
  mapsApiKey,
  children,
}: {
  mapsApiKey: string;
  children: ReactNode;
}) {
  const pathname = usePathname() || "/";
  const isOnline = useOnlineStatus();
  const [isCheckingAuth, setIsCheckingAuth] = useState(true);
  const [needsAuth, setNeedsAuth] = useState(true);
  const [firebaseUser, setFirebaseUser] = useState<User | null>(null);
  const [accountUser, setAccountUser] = useState<AuthAccountSummary | null>(null);
  const [userProfile, setUserProfile] = useState<UserProfileFields | null>(null);
  const [workspaceToken, setWorkspaceToken] = useState<string | null>(null);
  const [clinicalToken, setClinicalToken] = useState<string>("");
  const [isSigningIn, setIsSigningIn] = useState(false);
  const [authNotice, setAuthNotice] = useState<string | null>(null);

  const [serviceStatus, setServiceStatus] = useState<"checking" | "operational" | "unavailable">("checking");
  const [pendingSyncCount, setPendingSyncCount] = useState<number>(0);
  const [syncMessage, setSyncMessage] = useState<string>("");
  const [globalError, setGlobalError] = useState("");
  const [workflows, setWorkflows] = useState<CareWorkflowRecord[]>([]);
  const [workspaceLinks, setWorkspaceLinks] = useState<WorkspaceLinkRecord[]>([]);
  const [selectedFacility, setSelectedFacility] = useState<SelectedFacility | null>(null);
  const [activeRoute, setActiveRoute] = useState<RoutingResult | null>(null);
  const [aiTurns, setAiTurns] = useState<AssistantTurnRecord[]>([]);
  const [aiInteractionId, setAiInteractionId] = useState<string | null>(null);
  const [confirmRequest, setConfirmRequest] = useState<ConfirmActionRequest | null>(null);
  const [confirmBusy, setConfirmBusy] = useState(false);
  const [surveyDismissed, setSurveyDismissed] = useState(false);
  const [surveySaving, setSurveySaving] = useState(false);
  const [preferredLanguage, setPreferredLanguageState] = useState<TravelerLang>("en");
  const [destinationCountry, setDestinationCountryState] = useState<string>("IN");

  useEffect(() => {
    setPendingSyncCount(getOfflineQueue().length);
  }, []);

  // Restore saved session immediately so returning users avoid repeated logins
  useEffect(() => {
    const saved = readLocalSession();
    if (!saved) return;
    setAccountUser(saved.user);
    setClinicalToken(saved.token);
    if (saved.user.profile) {
      setUserProfile(saved.user.profile);
      if (saved.user.profile.preferredLanguage && isValidLanguage(saved.user.profile.preferredLanguage)) {
        setPreferredLanguageState(saved.user.profile.preferredLanguage as AppLanguage);
      }
    } else {
      setUserProfile({ accountType: saved.user.accountType || "patient" });
    }
    setNeedsAuth(false);
    setIsCheckingAuth(false);

    if (typeof navigator === "undefined" || navigator.onLine) {
      void fetch("/api/v1/profile", {
        headers: { Authorization: `Bearer ${saved.token}` },
        cache: "no-store",
      })
        .then(async (res) => {
          if (res.status === 401) {
            clearLocalSession();
            setClinicalToken("");
            setAccountUser(null);
            setUserProfile(null);
            if (!firebaseUser) setNeedsAuth(true);
            return;
          }
          if (!res.ok) return;
          const data = (await res.json()) as {
            displayName?: string;
            accountType?: AccountPortalType;
            profile?: UserProfileFields;
          };
          const mergedProfile: UserProfileFields = {
            ...saved.user.profile,
            ...data.profile,
            accountType: data.accountType || saved.user.accountType || "patient",
          };
          const mergedUser: AuthAccountSummary = {
            ...saved.user,
            displayName: data.displayName || saved.user.displayName,
            accountType: mergedProfile.accountType || "patient",
            profile: mergedProfile,
          };
          setAccountUser(mergedUser);
          setUserProfile(mergedProfile);
          saveLocalSession(saved.token, mergedUser);
          saveProfileSnapshot(mergedProfile, mergedUser.displayName);
          if (
            mergedProfile.preferredLanguage &&
            isValidLanguage(mergedProfile.preferredLanguage)
          ) {
            setPreferredLanguageState(mergedProfile.preferredLanguage as AppLanguage);
          }
        })
        .catch(() => {
          // Offline or temporary network issue: keep restored session active
        });
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  useEffect(() => {
    try {
      const savedLang = window.localStorage.getItem("medicard:lang");
      if (isValidLanguage(savedLang)) {
        setPreferredLanguageState(savedLang);
      }
      const savedDest = window.localStorage.getItem("medicard:dest");
      if (savedDest && savedDest.length === 2) {
        setDestinationCountryState(savedDest);
      }
    } catch {
      // Ignore storage access errors
    }
  }, []);

  useEffect(() => {
    if (typeof document === "undefined") return;
    document.documentElement.lang = preferredLanguage;
    document.documentElement.dir = isRtlLanguage(preferredLanguage) ? "rtl" : "ltr";
  }, [preferredLanguage]);

  const setPreferredLanguage = useCallback((lang: TravelerLang) => {
    setPreferredLanguageState(lang);
    try {
      window.localStorage.setItem("medicard:lang", lang);
    } catch {
      // Ignore storage access errors
    }
  }, []);

  const setDestinationCountry = useCallback((code: string) => {
    setDestinationCountryState(code);
    try {
      window.localStorage.setItem("medicard:dest", code);
    } catch {
      // Ignore storage access errors
    }
  }, []);

  const clinicalTokenRef = useRef(clinicalToken);
  clinicalTokenRef.current = clinicalToken;

  const loadFirestoreData = useCallback(async (uid: string) => {
    if (typeof navigator !== "undefined" && !navigator.onLine) {
      setWorkflows(loadOfflineWorkflows(uid));
      setWorkspaceLinks(loadOfflineLinks(uid));
      return;
    }
    try {
      const [wfList, linkList] = await Promise.all([listCareWorkflows(uid), listWorkspaceLinks(uid)]);
      setWorkflows(wfList);
      setWorkspaceLinks(linkList);
      saveOfflineSnapshot(uid, wfList, linkList);
    } catch (reason) {
      const cachedWf = loadOfflineWorkflows(uid);
      const cachedLinks = loadOfflineLinks(uid);
      if (cachedWf.length > 0 || cachedLinks.length > 0) {
        setWorkflows(cachedWf);
        setWorkspaceLinks(cachedLinks);
      } else {
        setGlobalError(reason instanceof Error ? reason.message : "Failed to load saved workflows.");
      }
    }
  }, []);

  const flushOfflineQueue = useCallback(
    async (uid: string) => {
      if (typeof navigator !== "undefined" && !navigator.onLine) return;
      const queue = getOfflineQueue();
      if (queue.length === 0) return;

      const remaining = [];
      let syncedCount = 0;

      for (const item of queue) {
        if (item.ownerId !== uid) {
          remaining.push(item);
          continue;
        }
        try {
          if (item.type === "create_workflow") {
            await createCareWorkflow({ ownerId: uid, ...item.payload });
          } else if (item.type === "update_workflow_status") {
            await updateCareWorkflowStatus(item.workflowId, item.nextStatus);
          } else if (item.type === "delete_workflow") {
            await removeCareWorkflow(item.workflowId);
          }
          syncedCount += 1;
        } catch {
          remaining.push(item);
        }
      }

      setOfflineQueue(remaining);
      setPendingSyncCount(remaining.length);
      if (syncedCount > 0) {
        setSyncMessage(`Synced ${syncedCount} offline change${syncedCount === 1 ? "" : "s"}`);
        window.setTimeout(() => setSyncMessage(""), 4000);
        await loadFirestoreData(uid);
      }
    },
    [loadFirestoreData]
  );

  useEffect(() => {
    if (isOnline && firebaseUser?.emailVerified) {
      void flushOfflineQueue(firebaseUser.uid);
    }
  }, [isOnline, firebaseUser, flushOfflineQueue]);

  useEffect(() => {
    if (!isOnline) {
      setServiceStatus("unavailable");
      return;
    }
    let active = true;
    const updateStatus = async () => {
      const healthy = await healthCheck();
      if (active) setServiceStatus(healthy ? "operational" : "unavailable");
    };
    void updateStatus();
    const interval = window.setInterval(updateStatus, 30000);
    return () => {
      active = false;
      window.clearInterval(interval);
    };
  }, [isOnline]);

  const applyLoadedProfile = useCallback(
    (profile: UserProfileFields | null) => {
      if (!profile) return;
      setUserProfile(profile);
      saveProfileSnapshot(profile);
      if (profile.preferredLanguage && isValidLanguage(profile.preferredLanguage)) {
        setPreferredLanguage(profile.preferredLanguage as AppLanguage);
      }
    },
    [setPreferredLanguage]
  );

  const refreshUserProfile = useCallback(async () => {
    if (firebaseUser?.emailVerified && (typeof navigator === "undefined" || navigator.onLine)) {
      try {
        const fbProfile = await getUserProfile(firebaseUser.uid);
        if (fbProfile) {
          applyLoadedProfile(fbProfile);
          return;
        }
      } catch {
        // Fallback to server profile below
      }
    }
    if (clinicalTokenRef.current && (typeof navigator === "undefined" || navigator.onLine)) {
      try {
        const res = await fetchServerProfile(clinicalTokenRef.current);
        if (res) {
          applyLoadedProfile({
            ...res.profile,
            accountType: res.accountType || res.profile?.accountType || "patient",
          });
        }
      } catch {
        // Ignore if session doesn't have a server SQL record yet
      }
    }
  }, [firebaseUser, applyLoadedProfile]);

  const saveFullProfile = useCallback(
    async (patch: UserProfileFields & { displayName?: string }) => {
      const nextProfile: UserProfileFields = {
        ...userProfile,
        ...patch,
      };
      const accountTypeResolved: AccountPortalType =
        patch.accountType || userProfile?.accountType || accountUser?.accountType || "patient";
      nextProfile.accountType = accountTypeResolved;

      let savedAnywhere = false;

      if (firebaseUser?.emailVerified && (typeof navigator === "undefined" || navigator.onLine)) {
        await saveUserProfile(firebaseUser.uid, {
          ...nextProfile,
          displayName:
            patch.displayName?.trim() ||
            firebaseUser.displayName ||
            firebaseUser.email ||
            "User",
        });
        savedAnywhere = true;
      }

      if (clinicalTokenRef.current && (typeof navigator === "undefined" || navigator.onLine)) {
        try {
          const resolvedDisplayName =
            patch.displayName?.trim() ||
            accountUser?.displayName ||
            firebaseUser?.displayName ||
            firebaseUser?.email ||
            accountUser?.username ||
            "User";
          const updated = await updateServerProfile(clinicalTokenRef.current, {
            displayName: resolvedDisplayName,
            accountType: accountTypeResolved,
            profile: nextProfile,
          });
          setUserProfile({ ...nextProfile, ...updated.profile });
          savedAnywhere = true;
        } catch {
          if (!savedAnywhere) {
            throw new Error("Could not save profile right now. Please try again.");
          }
        }
      }

      setUserProfile(nextProfile);
      const nextDisplay = patch.displayName?.trim() || accountUser?.displayName || firebaseUser?.displayName || "";
      saveProfileSnapshot(nextProfile, nextDisplay);
      setAccountUser((prev) => {
        if (!prev) return prev;
        const updatedUser: AuthAccountSummary = {
          ...prev,
          displayName: patch.displayName?.trim() || prev.displayName,
          accountType: accountTypeResolved,
          profile: nextProfile,
        };
        if (clinicalTokenRef.current) {
          saveLocalSession(clinicalTokenRef.current, updatedUser);
        }
        return updatedUser;
      });
      if (patch.preferredLanguage && isValidLanguage(patch.preferredLanguage)) {
        setPreferredLanguage(patch.preferredLanguage as AppLanguage);
      }
    },
    [userProfile, accountUser, firebaseUser, setPreferredLanguage]
  );

  const accountTypeRef = useRef<AccountPortalType>("patient");
  accountTypeRef.current = userProfile?.accountType || accountUser?.accountType || "patient";

  const formatGoogleAuthError = useCallback((err: unknown): string => {
    const code = (err as { code?: string } | null)?.code || "";
    const rawMessage = err instanceof Error ? err.message : String(err || "");
    const host = typeof window !== "undefined" ? window.location.hostname : "this domain";

    if (code === "auth/unauthorized-domain" || rawMessage.includes("auth/unauthorized-domain")) {
      return `Google sign-in is not authorized for "${host}". Add "${host}" under Firebase Console -> Authentication -> Settings -> Authorized domains.`;
    }
    if (code === "auth/popup-blocked" || rawMessage.includes("auth/popup-blocked")) {
      return "Pop-up sign-in was blocked by your browser. Allow pop-ups for this site or open MediCard in a new tab and try again.";
    }
    if (
      code === "auth/popup-closed-by-user" ||
      code === "auth/cancelled-popup-request" ||
      rawMessage.includes("auth/popup-closed-by-user")
    ) {
      return "Google sign-in window was closed before completing sign-in. Please try again.";
    }
    if (code === "auth/operation-not-allowed" || rawMessage.includes("auth/operation-not-allowed")) {
      return "Google sign-in is not enabled in Firebase Authentication for this project.";
    }
    if (code === "auth/account-exists-with-different-credential") {
      return "An account already exists for this email using email and password. Please sign in with your password instead.";
    }
    if (code === "auth/network-request-failed") {
      return "Network error while contacting Google sign-in. Please check your connection and try again.";
    }
    if (
      rawMessage.includes("Missing or insufficient permissions") ||
      rawMessage.includes("Google Workspace permission was not granted") ||
      rawMessage.includes("access_denied")
    ) {
      return rawMessage;
    }
    return rawMessage || "Google sign-in could not be completed. Please try again.";
  }, []);

  const exchangeFirebaseToken = useCallback(
    async (
      idToken: string,
      selectedType?: AccountPortalType,
      userSummary?: { email?: string | null; uid: string; displayName?: string | null }
    ): Promise<string | null> => {
      try {
        const exchangeRes = await fetch("/api/v1/auth/firebase", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            idToken,
            ...(selectedType && selectedType !== "hospital" ? { accountType: selectedType } : {}),
          }),
          cache: "no-store",
        });
        if (!exchangeRes.ok) return null;
        const tokenData = (await exchangeRes.json()) as {
          access_token?: string;
          accountType?: AccountPortalType;
          scopes?: string[];
        };
        if (tokenData.access_token) {
          setClinicalToken(tokenData.access_token);
          if (userSummary) {
            const effectiveType = tokenData.accountType || selectedType || "patient";
            const summary: AuthAccountSummary = {
              username: userSummary.email || userSummary.uid,
              displayName: userSummary.displayName || userSummary.email || "User",
              role:
                effectiveType === "patient"
                  ? "patient"
                  : effectiveType === "hospital"
                  ? "hospital"
                  : "doctor",
              accountType: effectiveType,
              scopes: tokenData.scopes || (effectiveType === "patient" ? ["records:read"] : []),
            };
            saveLocalSession(tokenData.access_token, summary);
          }
          return tokenData.access_token;
        }
      } catch {
        // Offline or temporary network issue: Firebase session stays valid
      }
      return null;
    },
    []
  );

  useEffect(() => {
    let active = true;

    void checkGoogleRedirectResult()
      .then(async (redirectRes) => {
        if (!active || !redirectRes) return;
        const pendingType = consumePendingGoogleAccountType() || accountTypeRef.current || "patient";
        setFirebaseUser(redirectRes.user);
        setWorkspaceToken(redirectRes.accessToken);
        setNeedsAuth(false);
        setIsCheckingAuth(false);
        setAccountUser((prev) =>
          prev || {
            username: redirectRes.user.email || redirectRes.user.uid,
            displayName: redirectRes.user.displayName || redirectRes.user.email || "User",
            role:
              pendingType === "patient"
                ? "patient"
                : pendingType === "hospital"
                ? "hospital"
                : "doctor",
            accountType: pendingType,
            scopes: pendingType === "patient" ? ["records:read"] : [],
          }
        );
        await exchangeFirebaseToken(redirectRes.idToken, pendingType, redirectRes.user);
        if (redirectRes.user.emailVerified) {
          await ensureUserProfile(redirectRes.user, pendingType);
          await loadFirestoreData(redirectRes.user.uid);
          const fbProfile = await getUserProfile(redirectRes.user.uid);
          applyLoadedProfile(fbProfile ?? { accountType: pendingType });
        }
      })
      .catch((err) => {
        if (!active) return;
        console.error("Google redirect sign-in failed:", err);
        setAuthNotice(formatGoogleAuthError(err));
        setIsCheckingAuth(false);
      });

    const unsubscribe = initAuth(
      (signedInUser, accessToken) => {
        if (!active) return;
        const pendingType = consumePendingGoogleAccountType();
        const fallbackType = pendingType || accountTypeRef.current || "patient";
        setFirebaseUser(signedInUser);
        setWorkspaceToken(accessToken);
        setNeedsAuth(false);
        setIsCheckingAuth(false);
        setAccountUser((prev) =>
          prev || {
            username: signedInUser.email || signedInUser.uid,
            displayName: signedInUser.displayName || signedInUser.email || "User",
            role:
              fallbackType === "patient"
                ? "patient"
                : fallbackType === "hospital"
                ? "hospital"
                : "doctor",
            accountType: fallbackType,
            scopes: fallbackType === "patient" ? ["records:read"] : [],
          }
        );
        if (!clinicalTokenRef.current) {
          void signedInUser
            .getIdToken()
            .then((idToken) => exchangeFirebaseToken(idToken, fallbackType, signedInUser))
            .catch(() => undefined);
        }
        if (signedInUser.emailVerified) {
          void ensureUserProfile(signedInUser, pendingType || undefined)
            .then(async () => {
              await loadFirestoreData(signedInUser.uid);
              const fbProfile = await getUserProfile(signedInUser.uid);
              applyLoadedProfile(fbProfile);
              if (fbProfile?.accountType) {
                setAccountUser((prev) =>
                  prev
                    ? {
                        ...prev,
                        displayName: fbProfile.displayName || prev.displayName,
                        accountType: fbProfile.accountType,
                        profile: fbProfile,
                      }
                    : prev
                );
              }
            })
            .catch((reason) => {
              setGlobalError(reason instanceof Error ? reason.message : "Failed to sync profile.");
            });
        }
      },
      () => {
        if (!active) return;
        setFirebaseUser(null);
        setWorkspaceToken(null);
        const hasSavedSession = Boolean(clinicalTokenRef.current || readLocalSession());
        setNeedsAuth(!hasSavedSession);
        setIsCheckingAuth(false);
      }
    );
    return () => {
      active = false;
      unsubscribe();
    };
  }, [loadFirestoreData, applyLoadedProfile, exchangeFirebaseToken, formatGoogleAuthError]);

  const handleGoogleLogin = useCallback(
    async (selectedType: AccountPortalType = "patient") => {
      setIsSigningIn(true);
      setAuthNotice(null);
      setGlobalError("");
      try {
        const res = await googleSignIn(selectedType);
        if (!res) return;
        setFirebaseUser(res.user);
        setAccountUser({
          username: res.user.email || res.user.uid,
          displayName: res.user.displayName || res.user.email || "User",
          role:
            selectedType === "patient"
              ? "patient"
              : selectedType === "hospital"
              ? "hospital"
              : "doctor",
          accountType: selectedType,
          scopes: selectedType === "patient" ? ["records:read"] : [],
        });
        setUserProfile((prev) => ({
          ...prev,
          accountType: selectedType,
        }));
        setWorkspaceToken(res.accessToken);
        setNeedsAuth(false);

        await exchangeFirebaseToken(res.idToken, selectedType, res.user);

        if (res.user.emailVerified) {
          await ensureUserProfile(res.user, selectedType);
          await loadFirestoreData(res.user.uid);
          const fbProfile = await getUserProfile(res.user.uid);
          applyLoadedProfile(fbProfile ?? { accountType: selectedType });
          setSurveyDismissed(false);
        }
      } catch (err) {
        console.error("Google sign-in failed:", err);
        setAuthNotice(formatGoogleAuthError(err));
      } finally {
        setIsSigningIn(false);
      }
    },
    [exchangeFirebaseToken, formatGoogleAuthError, loadFirestoreData, applyLoadedProfile]
  );

  const handleConnectWorkspace = useCallback(async () => {
    setGlobalError("");
    try {
      const res = await connectGoogleWorkspace();
      if (!res) return;
      setFirebaseUser(res.user);
      setWorkspaceToken(res.accessToken);
      if (!clinicalTokenRef.current) {
        await exchangeFirebaseToken(res.idToken, accountTypeRef.current, res.user);
      }
    } catch (err) {
      const message = formatGoogleAuthError(err);
      setGlobalError(message);
      throw new Error(message);
    }
  }, [exchangeFirebaseToken, formatGoogleAuthError]);

  function handleAccountSuccess(token: string, user: AuthAccountSummary) {
    const initialProfile = user.profile ?? { accountType: user.accountType || "patient" };
    setAccountUser(user);
    setUserProfile(initialProfile);
    setClinicalToken(token);
    setNeedsAuth(false);
    setIsCheckingAuth(false);
    setAuthNotice(null);
    setGlobalError("");
    setSurveyDismissed(false);
    saveLocalSession(token, { ...user, profile: initialProfile });
    saveProfileSnapshot(initialProfile, user.displayName);
    if (user.profile?.preferredLanguage && isValidLanguage(user.profile.preferredLanguage)) {
      setPreferredLanguage(user.profile.preferredLanguage as AppLanguage);
    }
    void fetchServerProfile(token)
      .then((res) => {
        if (!res) return;
        const mergedProfile: UserProfileFields = {
          ...res.profile,
          accountType: res.accountType || user.accountType || "patient",
        };
        applyLoadedProfile(mergedProfile);
        saveLocalSession(token, {
          ...user,
          displayName: res.displayName || user.displayName,
          accountType: mergedProfile.accountType || "patient",
          profile: mergedProfile,
        });
      })
      .catch(() => {
        // Ignore if signed credential has no profile entry
      });
  }

  const handleWorkspaceAuthExpired = useCallback(() => {
    clearWorkspaceTokenCache();
    setWorkspaceToken(null);
    setGlobalError("Your Google Workspace session expired. Click 'Connect Google Workspace' to reconnect.");
  }, []);

  const workspaceFetch = useCallback(
    async <T,>(url: string, init: RequestInit = {}): Promise<T> => {
      if (!workspaceToken) {
        throw new Error("Google Workspace authentication is required.");
      }
      const headers = new Headers(init.headers);
      headers.set("Authorization", `Bearer ${workspaceToken}`);
      if (init.body && !headers.has("Content-Type")) {
        headers.set("Content-Type", "application/json");
      }
      const res = await fetch(url, { ...init, headers, cache: "no-store" });
      if (res.status === 401) {
        handleWorkspaceAuthExpired();
        throw new Error("Google Workspace session expired. Please reconnect Google Workspace.");
      }
      const data = (await res.json()) as T & { detail?: string; error?: string };
      if (!res.ok) {
        throw new Error(data.detail || data.error || `Request failed (${res.status})`);
      }
      return data;
    },
    [workspaceToken, handleWorkspaceAuthExpired]
  );

  const refreshFirestoreData = useCallback(async () => {
    if (!firebaseUser) return;
    await loadFirestoreData(firebaseUser.uid);
  }, [firebaseUser, loadFirestoreData]);

  const saveWorkflow = useCallback(
    async (input: {
      title: string;
      priority: "routine" | "urgent" | "immediate";
      route: "routine_review_queue" | "urgent_clinician_review" | "immediate_clinician_review";
      facilityName?: string;
      facilityAddress?: string;
      notes?: string;
    }): Promise<string | null> => {
      if (!firebaseUser) return null;
      if (typeof navigator !== "undefined" && !navigator.onLine) {
        const tempId = `offline-${Date.now()}`;
        const localRecord = {
          id: tempId,
          ownerId: firebaseUser.uid,
          status: "open" as const,
          ...input,
        } as CareWorkflowRecord;
        setWorkflows((prev) => {
          const next = [localRecord, ...prev];
          saveOfflineSnapshot(firebaseUser.uid, next, workspaceLinks);
          return next;
        });
        const queue = enqueueOfflineAction({
          id: tempId,
          type: "create_workflow",
          ownerId: firebaseUser.uid,
          createdAt: Date.now(),
          payload: input,
        });
        setPendingSyncCount(queue.length);
        return tempId;
      }
      const id = await createCareWorkflow({
        ownerId: firebaseUser.uid,
        ...input,
      });
      await loadFirestoreData(firebaseUser.uid);
      return id;
    },
    [firebaseUser, loadFirestoreData, workspaceLinks]
  );

  const advanceWorkflow = useCallback(
    async (wf: CareWorkflowRecord) => {
      if (!firebaseUser || wf.status === "completed") return;
      const nextStatus: "in_progress" | "completed" =
        wf.status === "open" ? "in_progress" : "completed";
      if (typeof navigator !== "undefined" && !navigator.onLine) {
        setWorkflows((prev) => {
          const next = prev.map((item) =>
            item.id === wf.id ? { ...item, status: nextStatus } : item
          );
          saveOfflineSnapshot(firebaseUser.uid, next, workspaceLinks);
          return next;
        });
        const queue = enqueueOfflineAction({
          id: `offline-upd-${Date.now()}`,
          type: "update_workflow_status",
          ownerId: firebaseUser.uid,
          createdAt: Date.now(),
          workflowId: wf.id,
          nextStatus,
        });
        setPendingSyncCount(queue.length);
        return;
      }
      await updateCareWorkflowStatus(wf.id, nextStatus);
      await loadFirestoreData(firebaseUser.uid);
    },
    [firebaseUser, loadFirestoreData, workspaceLinks]
  );

  const deleteWorkflow = useCallback(
    async (workflowId: string) => {
      if (!firebaseUser) return;
      if (typeof navigator !== "undefined" && !navigator.onLine) {
        setWorkflows((prev) => {
          const next = prev.filter((item) => item.id !== workflowId);
          saveOfflineSnapshot(firebaseUser.uid, next, workspaceLinks);
          return next;
        });
        const queue = enqueueOfflineAction({
          id: `offline-del-${Date.now()}`,
          type: "delete_workflow",
          ownerId: firebaseUser.uid,
          createdAt: Date.now(),
          workflowId,
        });
        setPendingSyncCount(queue.length);
        return;
      }
      await removeCareWorkflow(workflowId);
      await loadFirestoreData(firebaseUser.uid);
    },
    [firebaseUser, loadFirestoreData, workspaceLinks]
  );

  const pinLink = useCallback(
    async (link: {
      kind: "doc" | "sheet" | "calendar" | "meet" | "task" | "gmail";
      title: string;
      externalId: string;
      externalUrl: string;
      workflowId?: string;
    }) => {
      if (!firebaseUser) return;
      await createWorkspaceLink({
        ownerId: firebaseUser.uid,
        ...link,
      });
      await loadFirestoreData(firebaseUser.uid);
    },
    [firebaseUser, loadFirestoreData]
  );

  const deleteLink = useCallback(
    async (linkId: string) => {
      if (!firebaseUser) return;
      await removeWorkspaceLink(linkId);
      await loadFirestoreData(firebaseUser.uid);
    },
    [firebaseUser, loadFirestoreData]
  );

  async function handleConfirmModalExecute() {
    if (!confirmRequest) return;
    setConfirmBusy(true);
    setGlobalError("");
    try {
      await confirmRequest.onConfirm();
      setConfirmRequest(null);
    } catch (reason) {
      setGlobalError(reason instanceof Error ? reason.message : "Action failed.");
      setConfirmRequest(null);
    } finally {
      setConfirmBusy(false);
    }
  }

  const signOut = useCallback(async () => {
    await logout();
    clearOfflineWorkspaceCache();
    clearLocalSession();
    setPendingSyncCount(0);
    setSyncMessage("");
    setFirebaseUser(null);
    setAccountUser(null);
    setUserProfile(null);
    setWorkspaceToken(null);
    setClinicalToken("");
    setNeedsAuth(true);
    setWorkflows([]);
    setWorkspaceLinks([]);
    setSelectedFacility(null);
    setActiveRoute(null);
    setAiTurns([]);
    setAiInteractionId(null);
    setSurveyDismissed(false);
    setGlobalError("");
  }, []);

  const deleteAccount = useCallback(async () => {
    const token = clinicalTokenRef.current;
    if (token && (typeof navigator === "undefined" || navigator.onLine)) {
      const res = await fetch("/api/v1/profile", {
        method: "DELETE",
        headers: { Authorization: `Bearer ${token}` },
        cache: "no-store",
      });
      if (!res.ok && res.status !== 404 && res.status !== 401) {
        const data = (await res.json().catch(() => ({}))) as { error?: string; detail?: string };
        throw new Error(data.error || data.detail || "Could not delete your account right now.");
      }
    }

    if (firebaseUser) {
      try {
        await deleteDoc(doc(db, "users", firebaseUser.uid));
      } catch {
        // Ignore if profile doc does not exist or offline
      }
      try {
        await deleteUser(firebaseUser);
      } catch (err) {
        const code = (err as { code?: string })?.code || "";
        if (code === "auth/requires-recent-login") {
          throw new Error(
            "For your security, please sign out, sign in again, and then delete your account."
          );
        }
        // Ignore other non-fatal errors if account already removed server-side
      }
    }

    clearOfflineWorkspaceCache();
    clearAccountLocalCaches();
    await logout().catch(() => undefined);
    setPendingSyncCount(0);
    setSyncMessage("");
    setFirebaseUser(null);
    setAccountUser(null);
    setUserProfile(null);
    setWorkspaceToken(null);
    setClinicalToken("");
    setNeedsAuth(true);
    setWorkflows([]);
    setWorkspaceLinks([]);
    setSelectedFacility(null);
    setActiveRoute(null);
    setAiTurns([]);
    setAiInteractionId(null);
    setSurveyDismissed(false);
    setGlobalError("");
  }, [firebaseUser]);

  const isPublicOfflineRoute =
    pathname === "/offline" || pathname === "/travel-kit" || pathname === "/legal";
  const accountType: AccountPortalType =
    userProfile?.accountType || accountUser?.accountType || "patient";

  useEffect(() => {
    if (typeof document === "undefined") return;
    document.body.dataset.portal = needsAuth || isPublicOfflineRoute && needsAuth ? "auth" : accountType;
  }, [accountType, needsAuth, isPublicOfflineRoute]);

  const needsPatientSurvey =
    !needsAuth &&
    !surveyDismissed &&
    accountType === "patient" &&
    userProfile !== null &&
    userProfile.onboardingCompleted === false &&
    pathname !== "/offline" &&
    pathname !== "/travel-kit";

  async function handleSaveOnboardingSurvey(survey: PatientHealthSurvey) {
    setSurveySaving(true);
    try {
      await saveFullProfile({
        accountType: "patient",
        onboardingCompleted: true,
        healthSurvey: survey,
      });
      setSurveyDismissed(true);
    } catch (reason) {
      setGlobalError(reason instanceof Error ? reason.message : "Could not save health survey.");
    } finally {
      setSurveySaving(false);
    }
  }

  async function handleSkipOnboardingSurvey() {
    setSurveyDismissed(true);
    try {
      await saveFullProfile({
        accountType: "patient",
        onboardingCompleted: true,
      });
    } catch {
      // Allow user to proceed even if offline
    }
  }

  const contextValue: MediCardContextValue = {
    mapsApiKey,
    firebaseUser,
    accountUser,
    accountType,
    userProfile,
    workspaceToken,
    clinicalToken,
    serviceStatus,
    isOnline,
    pendingSyncCount,
    syncMessage,
    globalError,
    setGlobalError,
    workflows,
    workspaceLinks,
    selectedFacility,
    setSelectedFacility,
    activeRoute,
    setActiveRoute,
    aiTurns,
    setAiTurns,
    aiInteractionId,
    setAiInteractionId,
    preferredLanguage,
    setPreferredLanguage,
    destinationCountry,
    setDestinationCountry,
    refreshFirestoreData,
    refreshUserProfile,
    saveFullProfile,
    saveWorkflow,
    advanceWorkflow,
    deleteWorkflow,
    pinLink,
    deleteLink,
    requestConfirm: setConfirmRequest,
    workspaceFetch,
    handleWorkspaceAuthExpired,
    reconnectGoogle: handleConnectWorkspace,
    signOut,
    deleteAccount,
  };

  if (isCheckingAuth && !isPublicOfflineRoute) {
    return (
      <>
        <ServiceWorkerRegister />
        <main className="login-shell login-shell-center">
          <div className="login-card panel">
            <div className="brand-mark">
              <Activity size={21} />
            </div>
            <p className="eyebrow">MediCard workspace</p>
            <h1>Restoring workspace session…</h1>
          </div>
        </main>
        <OfflineBanner pendingSyncCount={pendingSyncCount} syncMessage={syncMessage} />
      </>
    );
  }

  if (needsAuth && isPublicOfflineRoute) {
    return (
      <MediCardContext.Provider value={contextValue}>
        <ServiceWorkerRegister />
        {pathname === "/offline" ? (
          children
        ) : (
          <main className="offline-guest-shell">
            <header className="offline-guest-bar">
              <Link href="/" className="brand">
                <span className="brand-mark" aria-hidden="true">
                  <Activity size={17} />
                </span>
                <span>MediCard</span>
              </Link>
              <div className="topbar-actions">
                <PWAInstallButton compact />
                <Link href="/" className="secondary-button">
                  Sign in
                </Link>
              </div>
            </header>
            <div className="content-wrap">{children}</div>
          </main>
        )}
        <OfflineBanner
          pendingSyncCount={pendingSyncCount}
          syncMessage={syncMessage}
          showTravelerLink={false}
        />
      </MediCardContext.Provider>
    );
  }

  if (needsAuth) {
    return (
      <>
        <ServiceWorkerRegister />
        <QuotaBanner />
        <AuthPortal
          preferredLanguage={preferredLanguage}
          onLanguageChange={setPreferredLanguage}
          onGoogleSignIn={handleGoogleLogin}
          onAccountSuccess={handleAccountSuccess}
          isSigningIn={isSigningIn}
          notice={authNotice}
        />
        <OfflineBanner pendingSyncCount={pendingSyncCount} syncMessage={syncMessage} />
      </>
    );
  }

  return (
    <MediCardContext.Provider value={contextValue}>
      <ServiceWorkerRegister />
      <WorkspaceErrorBoundary>
        <QuotaBanner />
        <AppShell>{children}</AppShell>
        <VoiceAgentPopup />
        <ConfirmActionModal
          request={confirmRequest}
          busy={confirmBusy}
          onCancel={() => {
            if (!confirmBusy) setConfirmRequest(null);
          }}
          onConfirm={() => void handleConfirmModalExecute()}
        />
        {needsPatientSurvey && (
          <div className="modal-backdrop" role="dialog" aria-modal="true" aria-label="Patient health survey">
            <div className="modal-card survey-modal-card">
              <div className="modal-header">
                <div>
                  <p className="eyebrow">Patient onboarding</p>
                  <h2>Complete your basic health survey</h2>
                  <p className="muted">
                    A quick 1-minute summary to personalize your MediCard profile and emergency travel card.
                  </p>
                </div>
              </div>
              <PatientHealthSurveyForm
                initialValue={userProfile?.healthSurvey}
                submitLabel="Save & Continue"
                submittingLabel="Saving…"
                busy={surveySaving}
                onSkip={() => void handleSkipOnboardingSurvey()}
                onSubmit={handleSaveOnboardingSurvey}
              />
            </div>
          </div>
        )}
      </WorkspaceErrorBoundary>
    </MediCardContext.Provider>
  );
}

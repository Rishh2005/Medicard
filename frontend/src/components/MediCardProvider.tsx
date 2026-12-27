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
  auth,
  CareWorkflowRecord,
  checkGoogleRedirectResult,
  clearWorkspaceTokenCache,
  connectGoogleWorkspace,
  consumePendingGoogleAccountType,
  consumePendingHospitalMeta,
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
  type PendingHospitalGoogleMeta,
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

function readProfileSnapshot(): (UserProfileFields & { displayName?: string }) | null {
  if (typeof window === "undefined") return null;
  try {
    const raw = window.localStorage.getItem(PROFILE_SNAPSHOT_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as UserProfileFields & { displayName?: string };
    return parsed && typeof parsed === "object" ? parsed : null;
  } catch {
    return null;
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

  const clinicalTokenRef = useRef(clinicalToken);
  clinicalTokenRef.current = clinicalToken;
  const userProfileRef = useRef<UserProfileFields | null>(userProfile);
  userProfileRef.current = userProfile;
  const accountUserRef = useRef<AuthAccountSummary | null>(accountUser);
  accountUserRef.current = accountUser;
  const firebaseSettledRef = useRef(false);
  const tokenInvalidRef = useRef(false);

  // Restore saved session immediately so returning users avoid repeated logins
  useEffect(() => {
    const saved = readLocalSession();
    const snapshot = readProfileSnapshot();
    if (!saved) return;

    const initialProfile: UserProfileFields = {
      ...saved.user.profile,
      ...snapshot,
      accountType:
        snapshot?.accountType ||
        saved.user.profile?.accountType ||
        saved.user.accountType ||
        "patient",
    };
    const initialDisplayName =
      snapshot?.displayName ||
      saved.user.displayName ||
      saved.user.username;
    const initialUser: AuthAccountSummary = {
      ...saved.user,
      displayName: initialDisplayName,
      accountType: initialProfile.accountType || "patient",
      profile: initialProfile,
    };

    setAccountUser(initialUser);
    setUserProfile(initialProfile);
    setClinicalToken(saved.token);
    if (
      initialProfile.preferredLanguage &&
      isValidLanguage(initialProfile.preferredLanguage)
    ) {
      setPreferredLanguageState(initialProfile.preferredLanguage as AppLanguage);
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
            tokenInvalidRef.current = true;
            setClinicalToken("");
            // If Firebase Auth already confirmed no signed-in user, clear expired email/password session
            if (auth.currentUser) {
              try {
                const freshIdToken = await auth.currentUser.getIdToken(true);
                await exchangeFirebaseTokenRef.current?.(
                  freshIdToken,
                  initialProfile.accountType,
                  auth.currentUser
                );
              } catch {
                // Handled by initAuth listener if refresh fails
              }
            } else if (firebaseSettledRef.current) {
              clearLocalSession();
              setAccountUser(null);
              setUserProfile(null);
              setNeedsAuth(true);
            }
            return;
          }
          if (!res.ok) return;
          const data = (await res.json()) as {
            user?: AuthAccountSummary | null;
            displayName?: string;
            accountType?: AccountPortalType;
            profile?: UserProfileFields;
          };
          const serverUser = data.user;
          const serverProfile = serverUser?.profile ?? data.profile;
          const serverAccountType =
            serverUser?.accountType ||
            data.accountType ||
            initialProfile.accountType ||
            "patient";
          const mergedProfile: UserProfileFields = {
            ...saved.user.profile,
            ...serverProfile,
            ...snapshot,
            accountType: serverAccountType,
          };
          const resolvedDisplayName =
            snapshot?.displayName ||
            serverUser?.displayName ||
            data.displayName ||
            initialUser.displayName;
          mergedProfile.displayName = resolvedDisplayName;

          const mergedUser: AuthAccountSummary = {
            ...initialUser,
            ...(serverUser ?? {}),
            displayName: resolvedDisplayName,
            accountType: serverAccountType,
            profile: mergedProfile,
          };
          setAccountUser(mergedUser);
          setUserProfile(mergedProfile);
          saveLocalSession(saved.token, mergedUser);
          saveProfileSnapshot(mergedProfile, resolvedDisplayName);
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


  const loadFirestoreData = useCallback(async (uid: string) => {
    if (!auth.currentUser || auth.currentUser.uid !== uid) {
      return;
    }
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
      if (!auth.currentUser || auth.currentUser.uid !== uid) return;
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
    (profile: UserProfileFields | null, overrideDisplayName?: string) => {
      if (!profile) return;
      const snapshot = readProfileSnapshot();
      const merged: UserProfileFields = {
        ...snapshot,
        ...userProfileRef.current,
        ...profile,
        accountType:
          profile.accountType ||
          userProfileRef.current?.accountType ||
          snapshot?.accountType ||
          accountUserRef.current?.accountType ||
          "patient",
      };
      const resolvedDisplay =
        overrideDisplayName?.trim() ||
        profile.displayName?.trim() ||
        userProfileRef.current?.displayName?.trim() ||
        snapshot?.displayName?.trim() ||
        accountUserRef.current?.displayName;
      if (resolvedDisplay) {
        merged.displayName = resolvedDisplay;
      }

      setUserProfile(merged);
      saveProfileSnapshot(merged, resolvedDisplay);

      setAccountUser((prev) => {
        if (!prev) return prev;
        const nextUser: AuthAccountSummary = {
          ...prev,
          displayName: resolvedDisplay || prev.displayName,
          accountType: merged.accountType || prev.accountType || "patient",
          profile: merged,
        };
        if (clinicalTokenRef.current) {
          saveLocalSession(clinicalTokenRef.current, nextUser);
        }
        return nextUser;
      });

      if (merged.preferredLanguage && isValidLanguage(merged.preferredLanguage)) {
        setPreferredLanguage(merged.preferredLanguage as AppLanguage);
      }
    },
    [setPreferredLanguage]
  );

  const refreshUserProfile = useCallback(async () => {
    let loadedFromFirebase: UserProfileFields | null = null;
    const activeFbUser = auth.currentUser;
    if (
      activeFbUser?.emailVerified &&
      (typeof navigator === "undefined" || navigator.onLine)
    ) {
      try {
        const fbProfile = await getUserProfile(activeFbUser.uid);
        if (fbProfile) {
          loadedFromFirebase = fbProfile;
          applyLoadedProfile(fbProfile, fbProfile.displayName);
        }
      } catch {
        // Fallback to server profile below
      }
    }
    if (clinicalTokenRef.current && (typeof navigator === "undefined" || navigator.onLine)) {
      try {
        const res = await fetchServerProfile(clinicalTokenRef.current);
        if (res) {
          const combined: UserProfileFields = {
            ...res.profile,
            ...loadedFromFirebase,
            displayName:
              loadedFromFirebase?.displayName ||
              res.displayName ||
              res.profile?.displayName,
            accountType:
              loadedFromFirebase?.accountType ||
              res.accountType ||
              res.profile?.accountType ||
              "patient",
          };
          applyLoadedProfile(combined, combined.displayName);
        }
      } catch {
        // Ignore if session doesn't have a server SQL record yet
      }
    }
  }, [applyLoadedProfile]);

  const exchangeFirebaseTokenRef = useRef<
    | ((
        idToken: string,
        selectedType?: AccountPortalType,
        userSummary?: { email?: string | null; uid: string; displayName?: string | null },
        hospitalMeta?: PendingHospitalGoogleMeta | null
      ) => Promise<{ token: string | null; user?: AuthAccountSummary; error?: string }>)
    | null
  >(null);

  const saveFullProfile = useCallback(
    async (patch: UserProfileFields & { displayName?: string }) => {
      const accountTypeResolved: AccountPortalType =
        patch.accountType || userProfile?.accountType || accountUser?.accountType || "patient";
      const resolvedDisplayName =
        patch.displayName?.trim() ||
        userProfile?.displayName?.trim() ||
        accountUser?.displayName?.trim() ||
        firebaseUser?.displayName?.trim() ||
        firebaseUser?.email ||
        accountUser?.username ||
        "MediCard User";

      const nextProfile: UserProfileFields = {
        ...userProfile,
        ...patch,
        displayName: resolvedDisplayName,
        accountType: accountTypeResolved,
      };

      // Update local state and snapshot immediately so edits never flicker or disappear
      setUserProfile(nextProfile);
      saveProfileSnapshot(nextProfile, resolvedDisplayName);
      setAccountUser((prev) => {
        if (!prev) return prev;
        const updatedUser: AuthAccountSummary = {
          ...prev,
          displayName: resolvedDisplayName,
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

      let savedAnywhere = false;
      let lastError: unknown = null;

      if (firebaseUser?.emailVerified && (typeof navigator === "undefined" || navigator.onLine)) {
        try {
          await saveUserProfile(firebaseUser.uid, {
            ...nextProfile,
            displayName: resolvedDisplayName,
          });
          savedAnywhere = true;
        } catch (err) {
          lastError = err;
        }
      }

      const tryServerSave = async (token: string) => {
        const updated = await updateServerProfile(token, {
          displayName: resolvedDisplayName,
          accountType: accountTypeResolved,
          profile: nextProfile,
        });
        const mergedAfterServer: UserProfileFields = {
          ...nextProfile,
          ...updated.profile,
          displayName: updated.displayName || resolvedDisplayName,
          accountType: updated.accountType || accountTypeResolved,
        };
        setUserProfile(mergedAfterServer);
        saveProfileSnapshot(mergedAfterServer, mergedAfterServer.displayName);
        setAccountUser((prev) => {
          if (!prev) return prev;
          const updatedUser: AuthAccountSummary = {
            ...prev,
            displayName: mergedAfterServer.displayName || prev.displayName,
            accountType: mergedAfterServer.accountType || accountTypeResolved,
            profile: mergedAfterServer,
          };
          saveLocalSession(token, updatedUser);
          return updatedUser;
        });
      };

      if (typeof navigator === "undefined" || navigator.onLine) {
        let activeToken = clinicalTokenRef.current;
        if (!activeToken && firebaseUser && exchangeFirebaseTokenRef.current) {
          try {
            const idToken = await firebaseUser.getIdToken();
            const exchanged = await exchangeFirebaseTokenRef.current(
              idToken,
              accountTypeResolved,
              firebaseUser
            );
            if (exchanged.token) activeToken = exchanged.token;
          } catch {
            // Continue gracefully
          }
        }

        if (activeToken) {
          try {
            await tryServerSave(activeToken);
            savedAnywhere = true;
          } catch (err) {
            if (firebaseUser && exchangeFirebaseTokenRef.current) {
              try {
                const freshIdToken = await firebaseUser.getIdToken(true);
                const exchanged = await exchangeFirebaseTokenRef.current(
                  freshIdToken,
                  accountTypeResolved,
                  firebaseUser
                );
                if (exchanged.token) {
                  await tryServerSave(exchanged.token);
                  savedAnywhere = true;
                } else {
                  lastError = err;
                }
              } catch (retryErr) {
                lastError = retryErr;
              }
            } else {
              lastError = err;
            }
          }
        }
      }

      if (!savedAnywhere && (typeof navigator === "undefined" || navigator.onLine) && lastError) {
        throw lastError instanceof Error
          ? lastError
          : new Error("Could not save profile right now. Please try again.");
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
      userSummary?: { email?: string | null; uid: string; displayName?: string | null },
      hospitalMeta?: PendingHospitalGoogleMeta | null
    ): Promise<{ token: string | null; user?: AuthAccountSummary; error?: string }> => {
      try {
        const exchangeRes = await fetch("/api/v1/auth/firebase", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            idToken,
            ...(selectedType ? { accountType: selectedType } : {}),
            ...(hospitalMeta
              ? {
                  verificationCode: hospitalMeta.verificationCode,
                  registrationNumber: hospitalMeta.registrationNumber,
                  facilityName: hospitalMeta.facilityName,
                }
              : {}),
          }),
          cache: "no-store",
        });
        const tokenData = (await exchangeRes.json().catch(() => ({}))) as {
          access_token?: string;
          accountType?: AccountPortalType;
          scopes?: string[];
          user?: AuthAccountSummary;
          error?: string;
        };
        if (!exchangeRes.ok) {
          return {
            token: null,
            error: tokenData.error || "Could not complete session verification.",
          };
        }
        if (tokenData.access_token) {
          tokenInvalidRef.current = false;
          setClinicalToken(tokenData.access_token);
          const snapshot = readProfileSnapshot();
          const serverUser = tokenData.user;
          const effectiveType =
            serverUser?.accountType || tokenData.accountType || selectedType || "patient";
          const mergedProfile: UserProfileFields = {
            ...snapshot,
            ...userProfileRef.current,
            ...serverUser?.profile,
            accountType: effectiveType,
          };
          const resolvedDisplay =
            snapshot?.displayName ||
            userProfileRef.current?.displayName ||
            serverUser?.displayName ||
            userSummary?.displayName ||
            userSummary?.email ||
            "MediCard User";
          mergedProfile.displayName = resolvedDisplay;

          const summary: AuthAccountSummary = {
            username: serverUser?.username || userSummary?.email || userSummary?.uid || "user",
            displayName: resolvedDisplay,
            role:
              serverUser?.role ||
              (effectiveType === "patient"
                ? "patient"
                : effectiveType === "hospital"
                ? "hospital"
                : "doctor"),
            accountType: effectiveType,
            profile: mergedProfile,
            scopes:
              serverUser?.scopes ||
              tokenData.scopes ||
              (effectiveType === "patient" ? ["records:read"] : []),
          };
          saveLocalSession(tokenData.access_token, summary);
          saveProfileSnapshot(mergedProfile, resolvedDisplay);
          return { token: tokenData.access_token, user: summary };
        }
        return { token: null, error: "Token exchange failed." };
      } catch {
        // Offline or temporary network issue: Firebase session stays valid
        return { token: null };
      }
    },
    []
  );
  exchangeFirebaseTokenRef.current = exchangeFirebaseToken;

  useEffect(() => {
    let active = true;

    void checkGoogleRedirectResult()
      .then(async (redirectRes) => {
        if (!active || !redirectRes) return;
        const pendingType =
          consumePendingGoogleAccountType() || accountTypeRef.current || "patient";
        const pendingHospital = consumePendingHospitalMeta();
        const exchanged = await exchangeFirebaseToken(
          redirectRes.idToken,
          pendingType,
          redirectRes.user,
          pendingHospital
        );
        if (!active) return;

        if (pendingType === "hospital" && !exchanged.token && exchanged.error) {
          await logout().catch(() => undefined);
          setAuthNotice(exchanged.error);
          setNeedsAuth(true);
          setIsCheckingAuth(false);
          return;
        }

        const effectiveType = exchanged.user?.accountType || pendingType;
        setFirebaseUser(redirectRes.user);
        setWorkspaceToken(redirectRes.accessToken);
        setNeedsAuth(false);
        setIsCheckingAuth(false);
        setAccountUser(
          exchanged.user || {
            username: redirectRes.user.email || redirectRes.user.uid,
            displayName: redirectRes.user.displayName || redirectRes.user.email || "User",
            role:
              effectiveType === "patient"
                ? "patient"
                : effectiveType === "hospital"
                ? "hospital"
                : "doctor",
            accountType: effectiveType,
            scopes: effectiveType === "patient" ? ["records:read"] : [],
          }
        );

        if (redirectRes.user.emailVerified && auth.currentUser?.uid === redirectRes.user.uid) {
          try {
            await ensureUserProfile(redirectRes.user, effectiveType);
            if (!active || auth.currentUser?.uid !== redirectRes.user.uid) return;
            await loadFirestoreData(redirectRes.user.uid);
            const fbProfile = await getUserProfile(redirectRes.user.uid);
            if (!active || auth.currentUser?.uid !== redirectRes.user.uid) return;
            applyLoadedProfile(
              {
                ...exchanged.user?.profile,
                ...fbProfile,
                accountType: fbProfile?.accountType || effectiveType,
              },
              fbProfile?.displayName || exchanged.user?.displayName
            );
          } catch (err) {
            if (active && auth.currentUser?.uid === redirectRes.user.uid) {
              setGlobalError(err instanceof Error ? err.message : "Failed to sync cloud profile.");
            }
          }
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
        firebaseSettledRef.current = true;
        tokenInvalidRef.current = false;
        const pendingType = consumePendingGoogleAccountType();
        const pendingHospital = consumePendingHospitalMeta();
        const fallbackType = pendingType || accountTypeRef.current || "patient";
        const snapshot = readProfileSnapshot();

        setFirebaseUser(signedInUser);
        setWorkspaceToken(accessToken);
        setNeedsAuth(false);
        setIsCheckingAuth(false);
        setAccountUser((prev) =>
          prev || {
            username: signedInUser.email || signedInUser.uid,
            displayName:
              snapshot?.displayName || signedInUser.displayName || signedInUser.email || "User",
            role:
              fallbackType === "patient"
                ? "patient"
                : fallbackType === "hospital"
                ? "hospital"
                : "doctor",
            accountType: fallbackType,
            profile: snapshot || undefined,
            scopes: fallbackType === "patient" ? ["records:read"] : [],
          }
        );
        if (!clinicalTokenRef.current) {
          void signedInUser
            .getIdToken()
            .then((idToken) =>
              exchangeFirebaseToken(idToken, fallbackType, signedInUser, pendingHospital)
            )
            .then((exchanged) => {
              if (active && exchanged.user) {
                setAccountUser((prev) => ({
                  ...exchanged.user!,
                  displayName:
                    userProfileRef.current?.displayName ||
                    prev?.displayName ||
                    exchanged.user!.displayName,
                  profile: {
                    ...exchanged.user!.profile,
                    ...userProfileRef.current,
                  },
                }));
              }
            })
            .catch(() => undefined);
        }
        if (signedInUser.emailVerified && auth.currentUser?.uid === signedInUser.uid) {
          void ensureUserProfile(signedInUser, pendingType || undefined)
            .then(async () => {
              if (!active || auth.currentUser?.uid !== signedInUser.uid) return;
              await loadFirestoreData(signedInUser.uid);
              const fbProfile = await getUserProfile(signedInUser.uid);
              if (!active || auth.currentUser?.uid !== signedInUser.uid) return;
              applyLoadedProfile(fbProfile, fbProfile?.displayName);
            })
            .catch((reason) => {
              if (active && auth.currentUser?.uid === signedInUser.uid) {
                setGlobalError(reason instanceof Error ? reason.message : "Failed to sync profile.");
              }
            });
        }
      },
      () => {
        if (!active) return;
        firebaseSettledRef.current = true;
        setFirebaseUser(null);
        setWorkspaceToken(null);
        if (tokenInvalidRef.current) {
          clearLocalSession();
          setClinicalToken("");
          setAccountUser(null);
          setUserProfile(null);
          setNeedsAuth(true);
        } else {
          const hasSavedSession = Boolean(clinicalTokenRef.current || readLocalSession());
          setNeedsAuth(!hasSavedSession);
        }
        setIsCheckingAuth(false);
      }
    );
    return () => {
      active = false;
      unsubscribe();
    };
  }, [loadFirestoreData, applyLoadedProfile, exchangeFirebaseToken, formatGoogleAuthError]);

  const handleGoogleLogin = useCallback(
    async (
      selectedType: AccountPortalType = "patient",
      hospitalMeta?: PendingHospitalGoogleMeta
    ) => {
      setIsSigningIn(true);
      setAuthNotice(null);
      setGlobalError("");
      try {
        const res = await googleSignIn(selectedType, hospitalMeta);
        if (!res) return;

        const exchanged = await exchangeFirebaseToken(
          res.idToken,
          selectedType,
          res.user,
          hospitalMeta
        );

        if (selectedType === "hospital" && !exchanged.token && exchanged.error) {
          await logout().catch(() => undefined);
          setAuthNotice(exchanged.error);
          setNeedsAuth(true);
          return;
        }

        const effectiveType = exchanged.user?.accountType || selectedType;
        const resolvedDisplay =
          (effectiveType === "hospital" && hospitalMeta?.facilityName?.trim()) ||
          exchanged.user?.displayName ||
          res.user.displayName ||
          res.user.email ||
          "MediCard User";

        setFirebaseUser(res.user);
        setAccountUser(
          exchanged.user || {
            username: res.user.email || res.user.uid,
            displayName: resolvedDisplay,
            role:
              effectiveType === "patient"
                ? "patient"
                : effectiveType === "hospital"
                ? "hospital"
                : "doctor",
            accountType: effectiveType,
            scopes: effectiveType === "patient" ? ["records:read"] : [],
          }
        );
        setUserProfile((prev) => ({
          ...prev,
          ...exchanged.user?.profile,
          displayName: resolvedDisplay,
          accountType: effectiveType,
        }));
        setWorkspaceToken(res.accessToken);
        setNeedsAuth(false);

        if (res.user.emailVerified && auth.currentUser?.uid === res.user.uid) {
          try {
            await ensureUserProfile(res.user, effectiveType);
            if (auth.currentUser?.uid !== res.user.uid) return;
            if (effectiveType === "hospital" && hospitalMeta?.registrationNumber) {
              await saveUserProfile(res.user.uid, {
                displayName: resolvedDisplay,
                accountType: "hospital",
                facilityName: hospitalMeta.facilityName || resolvedDisplay,
                licenseNumber: hospitalMeta.registrationNumber,
                onboardingCompleted: true,
              });
            }
            if (auth.currentUser?.uid !== res.user.uid) return;
            await loadFirestoreData(res.user.uid);
            const fbProfile = await getUserProfile(res.user.uid);
            if (auth.currentUser?.uid !== res.user.uid) return;
            applyLoadedProfile(
              {
                ...exchanged.user?.profile,
                ...fbProfile,
                accountType: fbProfile?.accountType || effectiveType,
              },
              fbProfile?.displayName || resolvedDisplay
            );
            setSurveyDismissed(false);
          } catch (fsErr) {
            if (auth.currentUser?.uid === res.user.uid) {
              setGlobalError(
                fsErr instanceof Error ? fsErr.message : "Signed in, but cloud profile sync failed."
              );
            }
          }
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
    tokenInvalidRef.current = false;
    const initialProfile: UserProfileFields = {
      ...user.profile,
      displayName: user.displayName || user.profile?.displayName,
      accountType: user.accountType || "patient",
    };
    setAccountUser({ ...user, profile: initialProfile });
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
          displayName: res.displayName || user.displayName,
          accountType: res.accountType || user.accountType || "patient",
        };
        applyLoadedProfile(mergedProfile, mergedProfile.displayName);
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

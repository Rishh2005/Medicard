"use client";

import { User } from "firebase/auth";
import {
  Activity,
  ArrowUpRight,
  Database,
  Fingerprint,
  LockKeyhole,
  Mail,
  ShieldAlert,
  UserPlus,
} from "lucide-react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import {
  Component,
  createContext,
  ErrorInfo,
  FormEvent,
  ReactNode,
  useCallback,
  useContext,
  useEffect,
  useRef,
  useState,
} from "react";
import {
  AuthAccountSummary,
  getAuthStatus,
  healthCheck,
  RoutingResult,
  signInAccount,
  signInWithCredential,
  signUpAccount,
} from "@/lib/api";
import {
  CareWorkflowRecord,
  createCareWorkflow,
  createWorkspaceLink,
  emailSignIn,
  emailSignUp,
  ensureUserProfile,
  googleSignIn,
  initAuth,
  listCareWorkflows,
  listWorkspaceLinks,
  logout,
  removeCareWorkflow,
  removeWorkspaceLink,
  updateCareWorkflowStatus,
  WorkspaceLinkRecord,
} from "@/lib/firebase";
import { AppShell } from "./AppShell";
import { SelectedFacility } from "./CareNetworkMapPanel";
import { ConfirmActionModal, ConfirmActionRequest } from "./ConfirmActionModal";
import { OfflineBanner } from "./OfflineBanner";
import { PWAInstallButton } from "./PWAInstallButton";
import { QuotaBanner } from "./QuotaBanner";
import { ServiceWorkerRegister } from "./ServiceWorkerRegister";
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

type AuthMode = "signin" | "signup";
type SignInMethod = "sql" | "firebase-email" | "credential";
type SignUpMethod = "sql" | "firebase-email";

function SignedOutLanding({
  onGoogleSignIn,
  onAccountSuccess,
  onFirebaseEmailAuth,
  isSigningIn,
  notice,
}: {
  onGoogleSignIn: () => Promise<void>;
  onAccountSuccess: (token: string, user: AuthAccountSummary) => void;
  onFirebaseEmailAuth: (user: User, idToken: string, infoNotice?: string) => Promise<void>;
  isSigningIn: boolean;
  notice: string | null;
}) {
  const [authMode, setAuthMode] = useState<AuthMode>("signin");
  const [signInMethod, setSignInMethod] = useState<SignInMethod>("sql");
  const [signUpMethod, setSignUpMethod] = useState<SignUpMethod>("sql");
  const [hasAccounts, setHasAccounts] = useState(true);
  const [trustedIssuer, setTrustedIssuer] = useState("trusted-clinic");

  // Shared SQL / Email inputs
  const [username, setUsername] = useState("");
  const [displayName, setDisplayName] = useState("");
  const [password, setPassword] = useState("");
  const [confirmPassword, setConfirmPassword] = useState("");
  const [role, setRole] = useState<"clinician" | "coordinator" | "admin">("clinician");
  const [credentialText, setCredentialText] = useState("");
  const [formError, setFormError] = useState("");
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    void getAuthStatus().then((status) => {
      setHasAccounts(status.hasAccounts);
      setTrustedIssuer(status.trustedIssuer);
      if (!status.hasAccounts) {
        setRole("admin");
      }
    });
  }, []);

  async function handleSqlSignIn(event: FormEvent) {
    event.preventDefault();
    setBusy(true);
    setFormError("");
    try {
      const { accessToken, user } = await signInAccount(username, password);
      onAccountSuccess(accessToken, user);
    } catch (reason) {
      setFormError(reason instanceof Error ? reason.message : "Sign-in failed");
    } finally {
      setBusy(false);
    }
  }

  async function handleSqlSignUp(event: FormEvent) {
    event.preventDefault();
    setFormError("");
    if (password !== confirmPassword) {
      setFormError("Passwords do not match.");
      return;
    }
    setBusy(true);
    try {
      const { accessToken, user } = await signUpAccount({
        username,
        password,
        displayName,
        role,
      });
      onAccountSuccess(accessToken, user);
    } catch (reason) {
      setFormError(reason instanceof Error ? reason.message : "Sign-up failed");
    } finally {
      setBusy(false);
    }
  }

  async function handleFirebaseEmailSignIn(event: FormEvent) {
    event.preventDefault();
    setBusy(true);
    setFormError("");
    try {
      const { user, idToken } = await emailSignIn(username, password);
      await onFirebaseEmailAuth(
        user,
        idToken,
        user.emailVerified
          ? undefined
          : "Verify your email address to unlock cloud workflow sync."
      );
    } catch (reason) {
      setFormError(reason instanceof Error ? reason.message : "Firebase email sign-in failed");
    } finally {
      setBusy(false);
    }
  }

  async function handleFirebaseEmailSignUp(event: FormEvent) {
    event.preventDefault();
    setFormError("");
    if (password !== confirmPassword) {
      setFormError("Passwords do not match.");
      return;
    }
    setBusy(true);
    try {
      const { user, idToken, verificationSent } = await emailSignUp(
        username,
        password,
        displayName
      );
      await onFirebaseEmailAuth(
        user,
        idToken,
        verificationSent
          ? "Account created. Check your inbox for the verification email to unlock cloud workflow sync."
          : "Account created."
      );
    } catch (reason) {
      setFormError(reason instanceof Error ? reason.message : "Firebase sign-up failed");
    } finally {
      setBusy(false);
    }
  }

  async function handleCredentialLogin(event: FormEvent) {
    event.preventDefault();
    setBusy(true);
    setFormError("");
    try {
      const parsed = JSON.parse(credentialText);
      const { accessToken, user } = await signInWithCredential(parsed);
      onAccountSuccess(accessToken, user);
    } catch (reason) {
      setFormError(reason instanceof Error ? reason.message : "Invalid signed credential");
    } finally {
      setBusy(false);
    }
  }

  return (
    <main className="login-shell">
      <section className="login-hero-pane" aria-label="MediCard overview">
        <img
          src="/images/medicard-signin-hero.jpg"
          alt="Modern clinical coordination atrium at dusk"
          className="login-hero-img"
          referrerPolicy="no-referrer"
        />
        <div className="login-hero-scrim" aria-hidden="true" />
        <div className="login-hero-brand">
          <span className="brand-mark" aria-hidden="true">
            <Activity size={17} />
          </span>
          <span>MediCard</span>
        </div>
        <div className="login-hero-copy">
          <h2>Clinical coordination, built for clarity.</h2>
          <p>
            One workspace for encrypted records, facility routing, scheduling, data search, and a guarded AI operations assistant.
          </p>
          <div className="login-hero-list">
            <div>
              <b>Multi-engine data fabric</b>
              <span>SQL · MongoDB · Redis · Cassandra · Search · Graph</span>
            </div>
            <div>
              <b>Verified access &amp; guardrails</b>
              <span>Google SSO · SQL scrypt · Identity keys · PII masking</span>
            </div>
            <div>
              <b>Human-in-the-loop actions</b>
              <span>Tickets, refunds, and scheduling always require approval</span>
            </div>
          </div>
        </div>
      </section>

      <section className="login-form-pane">
        <div className="login-card">
          <p className="eyebrow">Welcome to MediCard</p>
          <h1>{authMode === "signin" ? "Sign in to your workspace" : "Create your account"}</h1>
          <p className="muted">
            Continue with Google SSO or choose an account option below. Databases start clean and empty.
          </p>

        {notice && (
          <p className="error-message" role="alert">
            {notice}
          </p>
        )}

        <button
          type="button"
          className="gsi-material-button"
          onClick={() => void onGoogleSignIn()}
          disabled={isSigningIn || busy}
        >
          <div className="gsi-material-button-state" />
          <div className="gsi-material-button-content-wrapper">
            <div className="gsi-material-button-icon">
              <svg
                version="1.1"
                xmlns="http://www.w3.org/2000/svg"
                viewBox="0 0 48 48"
                style={{ display: "block" }}
              >
                <path
                  fill="#EA4335"
                  d="M24 9.5c3.54 0 6.71 1.22 9.21 3.6l6.85-6.85C35.9 2.38 30.47 0 24 0 14.62 0 6.51 5.38 2.56 13.22l7.98 6.19C12.43 13.72 17.74 9.5 24 9.5z"
                />
                <path
                  fill="#4285F4"
                  d="M46.98 24.55c0-1.57-.15-3.09-.38-4.55H24v9.02h12.94c-.58 2.96-2.26 5.48-4.78 7.18l7.73 6c4.51-4.18 7.09-10.36 7.09-17.65z"
                />
                <path
                  fill="#FBBC05"
                  d="M10.53 28.59c-.48-1.45-.76-2.99-.76-4.59s.27-3.14.76-4.59l-7.98-6.19C.92 16.46 0 20.12 0 24c0 3.88.92 7.54 2.56 10.78l7.97-6.19z"
                />
                <path
                  fill="#34A853"
                  d="M24 48c6.48 0 11.93-2.13 15.89-5.81l-7.73-6c-2.15 1.45-4.92 2.3-8.16 2.3-6.26 0-11.57-4.22-13.47-9.91l-7.98 6.19C6.51 42.62 14.62 48 24 48z"
                />
                <path fill="none" d="M0 0h48v48H0z" />
              </svg>
            </div>
            <span className="gsi-material-button-contents">
              {isSigningIn ? "Connecting Google…" : authMode === "signin" ? "Continue with Google" : "Sign up with Google"}
            </span>
          </div>
        </button>

        <div className="auth-divider">
          <span>OR USE ACCOUNT OPTIONS</span>
        </div>

        <div className="auth-mode-tabs" role="tablist">
          <button
            type="button"
            role="tab"
            aria-selected={authMode === "signin"}
            className={`auth-mode-tab ${authMode === "signin" ? "active" : ""}`}
            onClick={() => {
              setAuthMode("signin");
              setFormError("");
            }}
          >
            Sign In
          </button>
          <button
            type="button"
            role="tab"
            aria-selected={authMode === "signup"}
            className={`auth-mode-tab ${authMode === "signup" ? "active" : ""}`}
            onClick={() => {
              setAuthMode("signup");
              setFormError("");
            }}
          >
            <UserPlus size={13} /> Create Account
          </button>
        </div>

        {authMode === "signin" ? (
          <>
            <div className="chip-row">
              <button
                type="button"
                className={`filter-chip ${signInMethod === "sql" ? "active" : ""}`}
                onClick={() => {
                  setSignInMethod("sql");
                  setFormError("");
                }}
              >
                <Database size={12} /> MediCard SQL
              </button>
              <button
                type="button"
                className={`filter-chip ${signInMethod === "firebase-email" ? "active" : ""}`}
                onClick={() => {
                  setSignInMethod("firebase-email");
                  setFormError("");
                }}
              >
                <Mail size={12} /> Email &amp; Password
              </button>
              <button
                type="button"
                className={`filter-chip ${signInMethod === "credential" ? "active" : ""}`}
                onClick={() => {
                  setSignInMethod("credential");
                  setFormError("");
                }}
              >
                <Fingerprint size={12} /> Identity Key
              </button>
            </div>

            {signInMethod === "sql" && (
              <form className="login-form" onSubmit={handleSqlSignIn}>
                {!hasAccounts && (
                  <small className="auth-hint">
                    Database is empty. Switch to Create Account to register the first workspace administrator.
                  </small>
                )}
                <label>
                  Username or Email
                  <input
                    autoComplete="username"
                    placeholder="clinician@hospital.org"
                    value={username}
                    onChange={(event) => setUsername(event.target.value)}
                    required
                  />
                </label>
                <label>
                  Password
                  <input
                    type="password"
                    autoComplete="current-password"
                    placeholder="Enter password"
                    value={password}
                    onChange={(event) => setPassword(event.target.value)}
                    required
                  />
                </label>
                {formError && (
                  <p className="error-message" role="alert">
                    {formError}
                  </p>
                )}
                <button className="primary-button full-width" disabled={busy}>
                  {busy ? "Verifying…" : "Sign in to MediCard"}
                  <ArrowUpRight size={15} />
                </button>
              </form>
            )}

            {signInMethod === "firebase-email" && (
              <form className="login-form" onSubmit={handleFirebaseEmailSignIn}>
                <label>
                  Email address
                  <input
                    type="email"
                    autoComplete="email"
                    placeholder="you@clinic.org"
                    value={username}
                    onChange={(event) => setUsername(event.target.value)}
                    required
                  />
                </label>
                <label>
                  Password
                  <input
                    type="password"
                    autoComplete="current-password"
                    placeholder="Firebase password"
                    value={password}
                    onChange={(event) => setPassword(event.target.value)}
                    required
                  />
                </label>
                {formError && (
                  <p className="error-message" role="alert">
                    {formError}
                  </p>
                )}
                <button className="primary-button full-width" disabled={busy}>
                  {busy ? "Signing in…" : "Sign in with Email"}
                  <ArrowUpRight size={15} />
                </button>
              </form>
            )}

            {signInMethod === "credential" && (
              <form className="login-form" onSubmit={handleCredentialLogin}>
                <label>
                  Signed Credential JSON (issuer: {trustedIssuer})
                  <textarea
                    className="credential-input"
                    placeholder='{"issuer":"trusted-clinic","subject":"clinician","expires_at":...,"signature":"..."}'
                    value={credentialText}
                    onChange={(e) => setCredentialText(e.target.value)}
                    required
                  />
                </label>
                {formError && (
                  <p className="error-message" role="alert">
                    {formError}
                  </p>
                )}
                <button className="primary-button full-width" disabled={busy}>
                  {busy ? "Verifying signature…" : "Verify & Sign in"}
                  <ArrowUpRight size={15} />
                </button>
              </form>
            )}
          </>
        ) : (
          <>
            <div className="chip-row">
              <button
                type="button"
                className={`filter-chip ${signUpMethod === "sql" ? "active" : ""}`}
                onClick={() => {
                  setSignUpMethod("sql");
                  setFormError("");
                }}
              >
                <Database size={12} /> MediCard SQL Account
              </button>
              <button
                type="button"
                className={`filter-chip ${signUpMethod === "firebase-email" ? "active" : ""}`}
                onClick={() => {
                  setSignUpMethod("firebase-email");
                  setFormError("");
                }}
              >
                <Mail size={12} /> Email Account (Firebase)
              </button>
            </div>

            {signUpMethod === "sql" ? (
              <form className="login-form" onSubmit={handleSqlSignUp}>
                <label>
                  Full Name
                  <input
                    placeholder="Dr. Jordan Ellis"
                    value={displayName}
                    onChange={(e) => setDisplayName(e.target.value)}
                    required
                  />
                </label>
                <label>
                  Username or Email
                  <input
                    autoComplete="username"
                    placeholder="jordan.ellis"
                    value={username}
                    onChange={(e) => setUsername(e.target.value)}
                    required
                  />
                </label>
                <label>
                  Role
                  <select
                    className="ws-select"
                    value={role}
                    onChange={(e) =>
                      setRole(e.target.value as "clinician" | "coordinator" | "admin")
                    }
                  >
                    {!hasAccounts && (
                      <option value="admin">First-Run Administrator (Full access)</option>
                    )}
                    <option value="clinician">Clinician</option>
                    <option value="coordinator">Care Coordinator</option>
                  </select>
                </label>
                <label>
                  Password (min 8 chars)
                  <input
                    type="password"
                    autoComplete="new-password"
                    minLength={8}
                    value={password}
                    onChange={(e) => setPassword(e.target.value)}
                    required
                  />
                </label>
                <label>
                  Confirm Password
                  <input
                    type="password"
                    autoComplete="new-password"
                    minLength={8}
                    value={confirmPassword}
                    onChange={(e) => setConfirmPassword(e.target.value)}
                    required
                  />
                </label>
                {formError && (
                  <p className="error-message" role="alert">
                    {formError}
                  </p>
                )}
                <button className="primary-button full-width" disabled={busy}>
                  {busy ? "Creating SQL account…" : "Create Account & Enter"}
                  <ArrowUpRight size={15} />
                </button>
              </form>
            ) : (
              <form className="login-form" onSubmit={handleFirebaseEmailSignUp}>
                <label>
                  Full Name
                  <input
                    placeholder="Dr. Jordan Ellis"
                    value={displayName}
                    onChange={(e) => setDisplayName(e.target.value)}
                    required
                  />
                </label>
                <label>
                  Email address
                  <input
                    type="email"
                    autoComplete="email"
                    placeholder="you@clinic.org"
                    value={username}
                    onChange={(e) => setUsername(eventValueOr(e.target.value))}
                    required
                  />
                </label>
                <label>
                  Password (min 8 chars)
                  <input
                    type="password"
                    autoComplete="new-password"
                    minLength={8}
                    value={password}
                    onChange={(e) => setPassword(e.target.value)}
                    required
                  />
                </label>
                <label>
                  Confirm Password
                  <input
                    type="password"
                    autoComplete="new-password"
                    minLength={8}
                    value={confirmPassword}
                    onChange={(e) => setConfirmPassword(e.target.value)}
                    required
                  />
                </label>
                {formError && (
                  <p className="error-message" role="alert">
                    {formError}
                  </p>
                )}
                <button className="primary-button full-width" disabled={busy}>
                  {busy ? "Creating Firebase account…" : "Create Email Account"}
                  <ArrowUpRight size={15} />
                </button>
              </form>
            )}
          </>
        )}

          <div className="signed-out-offline-row">
            <Link href="/travel-kit" className="secondary-button">
              <ShieldAlert size={14} /> Open Traveler aid offline
            </Link>
            <PWAInstallButton />
          </div>

          <div className="login-foot">
            <LockKeyhole size={13} /> Server keys auto-managed · Tokens held in memory only
          </div>
        </div>
      </section>
    </main>
  );
}

function eventValueOr(v: string): string {
  return v;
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
  const [preferredLanguage, setPreferredLanguageState] = useState<TravelerLang>("en");
  const [destinationCountry, setDestinationCountryState] = useState<string>("JP");

  useEffect(() => {
    setPendingSyncCount(getOfflineQueue().length);
  }, []);

  useEffect(() => {
    try {
      const savedLang = window.localStorage.getItem("medicard:lang");
      if (savedLang && ["en", "es", "fr", "de", "ja", "hi"].includes(savedLang)) {
        setPreferredLanguageState(savedLang as TravelerLang);
      }
      const savedDest = window.localStorage.getItem("medicard:dest");
      if (savedDest && savedDest.length === 2) {
        setDestinationCountryState(savedDest);
      }
    } catch {
      // Ignore storage access errors
    }
  }, []);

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

  useEffect(() => {
    const unsubscribe = initAuth(
      (signedInUser, accessToken) => {
        setFirebaseUser(signedInUser);
        setWorkspaceToken(accessToken);
        setNeedsAuth(false);
        setIsCheckingAuth(false);
        if (signedInUser.emailVerified) {
          void ensureUserProfile(signedInUser)
            .then(() => loadFirestoreData(signedInUser.uid))
            .catch((reason) => {
              setGlobalError(reason instanceof Error ? reason.message : "Failed to sync clinician profile.");
            });
        }
      },
      () => {
        setFirebaseUser(null);
        setWorkspaceToken(null);
        setNeedsAuth(!clinicalTokenRef.current);
        setIsCheckingAuth(false);
      }
    );
    return unsubscribe;
  }, [loadFirestoreData]);

  const exchangeFirebaseToken = useCallback(async (idToken: string) => {
    const exchangeRes = await fetch("/api/v1/auth/firebase", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ idToken }),
      cache: "no-store",
    });
    if (exchangeRes.ok) {
      const tokenData = (await exchangeRes.json()) as { access_token?: string };
      if (tokenData.access_token) setClinicalToken(tokenData.access_token);
    }
  }, []);

  const handleGoogleLogin = useCallback(async () => {
    setIsSigningIn(true);
    setAuthNotice(null);
    setGlobalError("");
    try {
      const res = await googleSignIn();
      if (!res) return;
      setFirebaseUser(res.user);
      setAccountUser(null);
      setWorkspaceToken(res.accessToken);
      setNeedsAuth(false);

      await exchangeFirebaseToken(res.idToken);

      if (res.user.emailVerified) {
        await ensureUserProfile(res.user);
        await loadFirestoreData(res.user.uid);
      }
    } catch (err) {
      console.error("Google sign-in failed:", err);
      const message =
        err instanceof Error && err.message.includes("Missing or insufficient permissions")
          ? err.message
          : "Sign-in was cancelled or blocked. Please allow pop-ups and try again.";
      setAuthNotice(message);
    } finally {
      setIsSigningIn(false);
    }
  }, [exchangeFirebaseToken, loadFirestoreData]);

  const handleFirebaseEmailAuth = useCallback(
    async (user: User, idToken: string, infoNotice?: string) => {
      setFirebaseUser(user);
      setAccountUser({
        username: user.email || user.uid,
        displayName: user.displayName || user.email || "Clinician",
        role: "clinician",
        scopes: [],
      });
      setWorkspaceToken(null);
      setNeedsAuth(false);
      setIsCheckingAuth(false);
      if (infoNotice) setGlobalError(infoNotice);
      await exchangeFirebaseToken(idToken);
      if (user.emailVerified) {
        await ensureUserProfile(user);
        await loadFirestoreData(user.uid);
      }
    },
    [exchangeFirebaseToken, loadFirestoreData]
  );

  function handleAccountSuccess(token: string, user: AuthAccountSummary) {
    setAccountUser(user);
    setClinicalToken(token);
    setNeedsAuth(false);
    setIsCheckingAuth(false);
    setAuthNotice(null);
    setGlobalError("");
  }

  const handleWorkspaceAuthExpired = useCallback(() => {
    setAuthNotice("Your Google Workspace session expired. Sign in again to refresh access.");
    setWorkspaceToken(null);
    setNeedsAuth(true);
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
        throw new Error("Google Workspace session expired. Please sign in again.");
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
    setPendingSyncCount(0);
    setSyncMessage("");
    setFirebaseUser(null);
    setAccountUser(null);
    setWorkspaceToken(null);
    setClinicalToken("");
    setNeedsAuth(true);
    setWorkflows([]);
    setWorkspaceLinks([]);
    setSelectedFacility(null);
    setActiveRoute(null);
    setAiTurns([]);
    setAiInteractionId(null);
    setGlobalError("");
  }, []);

  const isPublicOfflineRoute = pathname === "/offline" || pathname === "/travel-kit";

  const contextValue: MediCardContextValue = {
    mapsApiKey,
    firebaseUser,
    accountUser,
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
    saveWorkflow,
    advanceWorkflow,
    deleteWorkflow,
    pinLink,
    deleteLink,
    requestConfirm: setConfirmRequest,
    workspaceFetch,
    handleWorkspaceAuthExpired,
    reconnectGoogle: handleGoogleLogin,
    signOut,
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
        <SignedOutLanding
          onGoogleSignIn={handleGoogleLogin}
          onAccountSuccess={handleAccountSuccess}
          onFirebaseEmailAuth={handleFirebaseEmailAuth}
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
        <ConfirmActionModal
          request={confirmRequest}
          busy={confirmBusy}
          onCancel={() => {
            if (!confirmBusy) setConfirmRequest(null);
          }}
          onConfirm={() => void handleConfirmModalExecute()}
        />
      </WorkspaceErrorBoundary>
    </MediCardContext.Provider>
  );
}

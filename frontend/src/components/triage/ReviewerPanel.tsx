"use client";

import { LogOut, ShieldCheck, UserRound } from "lucide-react";
import { useState } from "react";
import { getSupabaseBrowserClient } from "@/lib/supabase/client";
import type { TriageSession } from "@/lib/triage/types";

interface ReviewerPanelProps {
  session: TriageSession | null;
  loading: boolean;
  authError: boolean;
  onSessionChange: () => Promise<unknown> | void;
}

type Mode = "signin" | "signup";

const ROLE_OPTIONS = [
  { value: "doctor", label: "Clinician (doctor or nurse)", hint: "Can review and correct triage dispositions." },
  { value: "hospital", label: "Care coordinator (hospital staff)", hint: "Can review and correct triage dispositions." },
  { value: "patient", label: "Patient", hint: "Can use triage and create care handoffs." },
];

export function ReviewerPanel({ session, loading, authError, onSessionChange }: ReviewerPanelProps) {
  const [mode, setMode] = useState<Mode>("signin");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [displayName, setDisplayName] = useState("");
  const [accountType, setAccountType] = useState("doctor");
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);

  async function handleSignIn(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setSubmitting(true);
    setError(null);
    setNotice(null);
    try {
      const supabase = getSupabaseBrowserClient();
      const { error: signInError } = await supabase.auth.signInWithPassword({
        email: email.trim().toLowerCase(),
        password,
      });
      if (signInError) throw new Error(signInError.message);
      setPassword("");
      await onSessionChange();
    } catch (reason) {
      setError(reason instanceof Error ? reason.message : "Could not sign in.");
    } finally {
      setSubmitting(false);
    }
  }

  async function handleSignUp(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setSubmitting(true);
    setError(null);
    setNotice(null);
    try {
      const supabase = getSupabaseBrowserClient();
      const emailRedirectTo =
        process.env.NEXT_PUBLIC_DEV_SUPABASE_REDIRECT_URL || `${window.location.origin}/auth/callback`;
      const { data, error: signUpError } = await supabase.auth.signUp({
        email: email.trim().toLowerCase(),
        password,
        options: {
          emailRedirectTo,
          data: {
            display_name: displayName.trim() || email.trim().toLowerCase(),
            account_type: accountType,
          },
        },
      });
      if (signUpError) throw new Error(signUpError.message);
      setPassword("");
      if (data.session) {
        await onSessionChange();
      } else {
        setNotice("Check your inbox for the confirmation link, then come back and sign in.");
        setMode("signin");
      }
    } catch (reason) {
      setError(reason instanceof Error ? reason.message : "Could not create the account.");
    } finally {
      setSubmitting(false);
    }
  }

  async function handleSignOut() {
    setSubmitting(true);
    setError(null);
    try {
      await getSupabaseBrowserClient().auth.signOut();
      await onSessionChange();
    } catch (reason) {
      setError(reason instanceof Error ? reason.message : "Could not sign out.");
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <section className="panel">
      <div className="panel-heading">
        <div className="icon-tile">
          <UserRound size={17} aria-hidden="true" />
        </div>
        <div>
          <h3>Reviewer access</h3>
          <p>Sign in with a clinician or care-coordinator account to review dispositions and send care handoffs.</p>
        </div>
      </div>

      {authError && (
        <p className="triage-inline-error" role="alert">
          That sign-in link is invalid or has expired. Request a new one and try again.
        </p>
      )}

      {loading ? (
        <p className="triage-feedback-caption">Checking your session…</p>
      ) : !session?.configured ? (
        <p className="triage-inline-error" role="alert">
          Supabase auth is not configured for this environment yet.
        </p>
      ) : session.user ? (
        <div className="triage-session-card">
          <div className="triage-session-identity">
            <span className="avatar" aria-hidden="true">
              {(session.user.displayName || session.user.email).slice(0, 2).toUpperCase()}
            </span>
            <div>
              <b>{session.user.displayName || session.user.email}</b>
              <small>{session.user.email}</small>
            </div>
            <span className={`triage-priority-pill tone-${session.user.canReview ? "ok" : "info"}`}>
              {session.user.role}
            </span>
          </div>

          {session.user.canReview ? (
            session.user.emailVerified ? (
              <p className="triage-verified-line">
                <ShieldCheck size={15} aria-hidden="true" /> Verified reviewer — corrections are enabled.
              </p>
            ) : (
              <p className="triage-feedback-caption">
                Confirm your email address from the link sent at sign-up before submitting clinical corrections.
              </p>
            )
          ) : (
            <p className="triage-feedback-caption">
              This account can run triage and create handoffs. Clinical review needs a clinician or coordinator account.
            </p>
          )}

          <button type="button" className="secondary-button" disabled={submitting} onClick={() => void handleSignOut()}>
            <LogOut size={15} aria-hidden="true" />
            <span>Sign out</span>
          </button>
        </div>
      ) : (
        <>
          <div className="tab-strip triage-auth-tabs" role="tablist" aria-label="Reviewer access mode">
            <button
              type="button"
              role="tab"
              aria-selected={mode === "signin"}
              className={`tab-pill ${mode === "signin" ? "active" : ""}`}
              onClick={() => {
                setMode("signin");
                setError(null);
              }}
            >
              Sign in
            </button>
            <button
              type="button"
              role="tab"
              aria-selected={mode === "signup"}
              className={`tab-pill ${mode === "signup" ? "active" : ""}`}
              onClick={() => {
                setMode("signup");
                setError(null);
              }}
            >
              Create account
            </button>
          </div>

          {mode === "signin" ? (
            <form className="triage-auth-form" onSubmit={handleSignIn}>
              <div className="triage-field">
                <label htmlFor="reviewer-email">Work email</label>
                <input
                  id="reviewer-email"
                  type="email"
                  autoComplete="email"
                  required
                  value={email}
                  disabled={submitting}
                  onChange={(event) => setEmail(event.target.value)}
                />
              </div>
              <div className="triage-field">
                <label htmlFor="reviewer-password">Password</label>
                <input
                  id="reviewer-password"
                  type="password"
                  autoComplete="current-password"
                  required
                  value={password}
                  disabled={submitting}
                  onChange={(event) => setPassword(event.target.value)}
                />
              </div>
              <button type="submit" className="primary-button" disabled={submitting}>
                {submitting ? "Signing in…" : "Sign in"}
              </button>
            </form>
          ) : (
            <form className="triage-auth-form" onSubmit={handleSignUp}>
              <div className="triage-field">
                <label htmlFor="reviewer-name">Full name</label>
                <input
                  id="reviewer-name"
                  type="text"
                  autoComplete="name"
                  maxLength={120}
                  value={displayName}
                  disabled={submitting}
                  onChange={(event) => setDisplayName(event.target.value)}
                />
              </div>
              <div className="triage-field">
                <label htmlFor="reviewer-signup-email">Email</label>
                <input
                  id="reviewer-signup-email"
                  type="email"
                  autoComplete="email"
                  required
                  value={email}
                  disabled={submitting}
                  onChange={(event) => setEmail(event.target.value)}
                />
              </div>
              <div className="triage-field">
                <label htmlFor="reviewer-signup-password">Password (8 characters or more)</label>
                <input
                  id="reviewer-signup-password"
                  type="password"
                  autoComplete="new-password"
                  required
                  minLength={8}
                  value={password}
                  disabled={submitting}
                  onChange={(event) => setPassword(event.target.value)}
                />
              </div>
              <div className="triage-field">
                <label htmlFor="reviewer-role">Account type</label>
                <select
                  id="reviewer-role"
                  className="ws-select"
                  value={accountType}
                  disabled={submitting}
                  onChange={(event) => setAccountType(event.target.value)}
                >
                  {ROLE_OPTIONS.map((option) => (
                    <option key={option.value} value={option.value}>
                      {option.label}
                    </option>
                  ))}
                </select>
                <small className="triage-field-hint">
                  {ROLE_OPTIONS.find((option) => option.value === accountType)?.hint}
                </small>
              </div>
              <button type="submit" className="primary-button" disabled={submitting}>
                {submitting ? "Creating account…" : "Create account"}
              </button>
            </form>
          )}

          {notice && (
            <p className="triage-notice" role="status">
              {notice}
            </p>
          )}
        </>
      )}

      {error && (
        <p className="triage-inline-error" role="alert">
          {error}
        </p>
      )}
    </section>
  );
}

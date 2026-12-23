"use client";

import {
  Activity,
  ArrowUpRight,
  BadgeCheck,
  Bot,
  CalendarClock,
  CheckCircle2,
  ClipboardList,
  Database,
  ExternalLink,
  Fingerprint,
  Layers,
  MapPin,
  Pin,
  ShieldAlert,
  ShieldCheck,
  Trash2,
  UserRound,
  UsersRound,
  Waypoints,
} from "lucide-react";
import Link from "next/link";
import { useEffect, useState } from "react";
import { useMediCard } from "@/components/MediCardProvider";
import { getTranslations } from "@/lib/i18n/translations";
import { safeExternalUrl } from "@/lib/safeUrl";

export default function OverviewPage() {
  const {
    firebaseUser,
    accountType,
    workspaceToken,
    serviceStatus,
    workflows,
    workspaceLinks,
    selectedFacility,
    preferredLanguage,
    workspaceFetch,
    advanceWorkflow,
    deleteWorkflow,
    deleteLink,
  } = useMediCard();
  const t = getTranslations(preferredLanguage);

  const [upcomingCount, setUpcomingCount] = useState<number | null>(null);
  const [openTasksCount, setOpenTasksCount] = useState<number | null>(null);

  useEffect(() => {
    if (!workspaceToken) {
      setUpcomingCount(null);
      setOpenTasksCount(null);
      return;
    }
    let active = true;
    void Promise.all([
      workspaceFetch<{ events: unknown[] }>("/api/workspace/calendar?maxResults=10").catch(() => null),
      workspaceFetch<{ tasks: Array<{ status?: string }> }>("/api/workspace/tasks").catch(() => null),
    ]).then(([cal, tasksRes]) => {
      if (!active) return;
      if (cal?.events) setUpcomingCount(cal.events.length);
      if (tasksRes?.tasks) {
        setOpenTasksCount(tasksRes.tasks.filter((t) => t.status !== "completed").length);
      }
    });
    return () => {
      active = false;
    };
  }, [workspaceToken, workspaceFetch]);

  const openWorkflows = workflows.filter((w) => w.status !== "completed");

  return (
    <div>
      <div className="welcome-row">
        <div>
          <p className="eyebrow">
            {t.overview.eyebrow} ·{" "}
            {accountType === "patient"
              ? "Patient Portal"
              : accountType === "hospital"
              ? t.status.hospitalPortal
              : t.status.doctorPortal}
          </p>
          <h1>{t.overview.title}</h1>
          <p className="muted">{t.overview.subtitle}</p>
        </div>
        <div className="status-summary-text">
          <span className={`service-dot ${serviceStatus}`} aria-hidden="true" />
          {serviceStatus === "checking"
            ? t.status.checking
            : serviceStatus === "operational"
            ? t.status.operational
            : t.status.unavailable}
        </div>
      </div>

      <div className="notice-banner">
        <ShieldCheck size={18} />
        <p>
          <b>{t.overview.bannerTitle}.</b> {t.overview.bannerBody}
        </p>
        <BadgeCheck size={17} className="notice-check" />
      </div>

      <div className="overview-grid">
        <article className="metric-card">
          <div className="metric-top">
            <span className="metric-label">{t.overview.scheduling}</span>
            <div className="icon-tile green" aria-hidden="true">
              <CalendarClock size={17} />
            </div>
          </div>
          <div className="metric-value tabular-nums">
            {upcomingCount !== null ? `${upcomingCount} events` : "Ready"}
          </div>
          <div className="metric-caption">
            {openTasksCount !== null
              ? `${openTasksCount} open follow-up task${openTasksCount === 1 ? "" : "s"}`
              : "Calendar, Meet, Tasks, and travel estimates"}
          </div>
          <div className="metric-foot">
            <Link href="/scheduling" className="overview-card-link">
              {t.overview.openScheduling} <ArrowUpRight size={13} />
            </Link>
          </div>
        </article>

        <article className="metric-card">
          <div className="metric-top">
            <span className="metric-label">
              {accountType === "patient" ? "Health Profile" : t.overview.careWorkflows}
            </span>
            <div className="icon-tile" aria-hidden="true">
              <UsersRound size={17} />
            </div>
          </div>
          <div className="metric-value tabular-nums">
            {accountType === "patient"
              ? "Personal"
              : firebaseUser
              ? `${openWorkflows.length} active`
              : "Local mode"}
          </div>
          <div className="metric-caption">
            {accountType === "patient"
              ? "Baseline health survey & emergency contact"
              : selectedFacility
              ? `Attached: ${selectedFacility.name}`
              : "Clinician-reviewed coordination queues"}
          </div>
          <div className="metric-foot">
            <Link
              href={accountType === "patient" ? "/profile" : "/clinical"}
              className="overview-card-link"
            >
              {accountType === "patient" ? "Open health profile" : t.overview.openClinical}{" "}
              <ArrowUpRight size={13} />
            </Link>
          </div>
        </article>

        <article className="metric-card">
          <div className="metric-top">
            <span className="metric-label">{t.overview.aiAssistant}</span>
            <div className="icon-tile violet" aria-hidden="true">
              <Fingerprint size={17} />
            </div>
          </div>
          <div className="metric-value tabular-nums">
            {workspaceToken ? `${workspaceLinks.length} pinned` : "22 languages"}
          </div>
          <div className="metric-caption">Grounded docs, approvals, cache, and model routing</div>
          <div className="metric-foot">
            <Link href="/assistant" className="overview-card-link">
              {t.overview.launchAssistant} <ArrowUpRight size={13} />
            </Link>
          </div>
        </article>
      </div>

      <div className="section-heading">
        <div>
          <p className="eyebrow">{t.overview.navEyebrow}</p>
          <h2>{t.overview.navTitle}</h2>
        </div>
      </div>

      <div className="module-nav-grid">
        <Link href="/profile" className="module-card">
          <div className="icon-tile">
            <UserRound size={18} />
          </div>
          <div>
            <h3>{t.nav.profile}</h3>
            <p>
              Manage your{" "}
              {accountType === "patient"
                ? "basic health survey, allergies, daily medications, blood group, and emergency contact"
                : accountType === "hospital"
                ? "hospital capacity, departments, verification invite codes, and 24×7 desk"
                : "medical credentials, specialty, OPD hours, and fees"}{" "}
              plus spoken languages.
            </p>
          </div>
          <ArrowUpRight size={16} className="module-arrow" />
        </Link>

        <Link href="/travel-kit" className="module-card">
          <div className="icon-tile">
            <ShieldAlert size={18} />
          </div>
          <div>
            <h3>{t.nav.travelAid}</h3>
            <p>
              Emergency numbers, dual timezone clock, show-to-doctor phrasebook across all 22 Indian languages, and offline medical card.
            </p>
          </div>
          <ArrowUpRight size={16} className="module-arrow" />
        </Link>

        <Link href="/scheduling" className="module-card">
          <div className="icon-tile green">
            <CalendarClock size={18} />
          </div>
          <div>
            <h3>Scheduling Hub</h3>
            <p>
              Coordinate Calendar appointments, Google Meet links, Tasks checklists, Gmail notices, Sheets logs, Docs briefs, and clinic travel estimates.
            </p>
          </div>
          <ArrowUpRight size={16} className="module-arrow" />
        </Link>

        <Link href="/care-network" className="module-card">
          <div className="icon-tile">
            <MapPin size={18} />
          </div>
          <div>
            <h3>Care Network Map</h3>
            <p>
              Search clinics, hospitals, pharmacies, and rehab centers via Google Maps and send selected facilities straight into scheduling or workflows.
            </p>
          </div>
          <ArrowUpRight size={16} className="module-arrow" />
        </Link>

        {accountType !== "patient" && (
          <>
            <Link href="/clinical" className="module-card">
              <div className="icon-tile violet">
                <ClipboardList size={18} />
              </div>
              <div>
                <h3>Clinical &amp; Identity</h3>
                <p>
                  FHIR record lookup, sovereign identity QR encryption and scanning, deterministic clinical review routing, and care workflows.
                </p>
              </div>
              <ArrowUpRight size={16} className="module-arrow" />
            </Link>

            <Link href="/data-fabric" className="module-card">
              <div className="icon-tile green">
                <Database size={18} />
              </div>
              <div>
                <h3>Data &amp; Search</h3>
                <p>
                  PostgreSQL transactions, MongoDB flexible schemas, Redis fast cache, Cassandra heavy writes, Elasticsearch search, and Neo4j relationships.
                </p>
              </div>
              <ArrowUpRight size={16} className="module-arrow" />
            </Link>
          </>
        )}

        <Link href="/assistant" className="module-card">
          <div className="icon-tile violet">
            <Bot size={18} />
          </div>
          <div>
            <h3>AI Assistant</h3>
            <p>
              Grounded RAG chatbot with no-competitor policy, ticket &amp; refund MCP tools, guardrails, Redis cache, easy/hard model routing, and evals.
            </p>
          </div>
          <ArrowUpRight size={16} className="module-arrow" />
        </Link>

        {workspaceToken && (
          <Link href="/workspace" className="module-card">
            <div className="icon-tile">
              <Layers size={18} />
            </div>
            <div>
              <h3>Google Workspace Hub</h3>
              <p>
                Full-screen Gmail inbox &amp; compose, Calendar, Tasks, Meet rooms, dynamic Google Sheets inspector, and Google Docs editor.
              </p>
            </div>
            <ArrowUpRight size={16} className="module-arrow" />
          </Link>
        )}
      </div>

      {firebaseUser && (
        <div className="workspace-grid mt-section">
          <article className="panel">
            <div className="panel-heading">
              <div className="icon-tile">
                <Waypoints size={18} />
              </div>
              <div>
                <h3>Recent Care Workflows</h3>
                <p>Saved in Firestore and ready to attach to scheduled sessions.</p>
              </div>
            </div>
            {workflows.length === 0 ? (
              <div className="empty-state-box">
                <Activity size={16} />
                <p>No saved workflows yet. Create one in Clinical &amp; Identity.</p>
              </div>
            ) : (
              <ul className="ws-list">
                {workflows.slice(0, 5).map((wf) => (
                  <li key={wf.id} className="ws-item compact">
                    <div className="ws-item-head">
                      <b>{wf.title}</b>
                      <small>
                        {wf.priority} · {wf.status.replace("_", " ")}
                      </small>
                    </div>
                    {wf.facilityName && <p>Facility: {wf.facilityName}</p>}
                    <div className="ws-item-actions">
                      {wf.status !== "completed" && (
                        <button
                          type="button"
                          className="secondary-button"
                          onClick={() => void advanceWorkflow(wf)}
                        >
                          <CheckCircle2 size={12} />
                          {wf.status === "open" ? "Start" : "Complete"}
                        </button>
                      )}
                      <Link href="/scheduling" className="text-button">
                        Schedule
                      </Link>
                      <button
                        type="button"
                        className="text-button danger-text"
                        onClick={() => void deleteWorkflow(wf.id)}
                      >
                        <Trash2 size={12} /> Remove
                      </button>
                    </div>
                  </li>
                ))}
              </ul>
            )}
          </article>

          <article className="panel">
            <div className="panel-heading">
              <div className="icon-tile green">
                <Pin size={18} />
              </div>
              <div>
                <h3>Pinned Workspace Items</h3>
                <p>Quick access to linked Calendar events, Meet rooms, Docs, Sheets, and Tasks.</p>
              </div>
            </div>
            {workspaceLinks.length === 0 ? (
              <div className="empty-state-box">
                <Pin size={16} />
                <p>Pin items from Scheduling Hub or Workspace Hub to see them here.</p>
              </div>
            ) : (
              <ul className="ws-list">
                {workspaceLinks.slice(0, 6).map((link) => (
                  <li key={link.id} className="ws-item compact">
                    <div className="ws-item-head">
                      <b>{link.title}</b>
                      <small>{link.kind.toUpperCase()}</small>
                    </div>
                    <div className="ws-item-actions">
                      {safeExternalUrl(link.externalUrl) && (
                        <a
                          href={safeExternalUrl(link.externalUrl)}
                          target="_blank"
                          rel="noopener noreferrer"
                          className="text-button"
                        >
                          <ExternalLink size={12} /> Open
                        </a>
                      )}
                      <button
                        type="button"
                        className="text-button danger-text"
                        onClick={() => void deleteLink(link.id)}
                      >
                        <Trash2 size={12} /> Unpin
                      </button>
                    </div>
                  </li>
                ))}
              </ul>
            )}
          </article>
        </div>
      )}
    </div>
  );
}

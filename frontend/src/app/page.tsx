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
  ShieldCheck,
  Trash2,
  UsersRound,
  Waypoints,
} from "lucide-react";
import Link from "next/link";
import { useEffect, useState } from "react";
import { useMediCard } from "@/components/MediCardProvider";

export default function OverviewPage() {
  const {
    firebaseUser,
    workspaceToken,
    serviceStatus,
    workflows,
    workspaceLinks,
    selectedFacility,
    workspaceFetch,
    advanceWorkflow,
    deleteWorkflow,
    deleteLink,
  } = useMediCard();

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
          <p className="eyebrow">CLINICAL COORDINATION SUITE</p>
          <h1>Clinical command overview</h1>
          <p className="muted">
            Navigate dedicated pages for care scheduling, facility mapping, clinical routing, Google Workspace, and AI operations.
          </p>
        </div>
        <div className="date-chip">
          <span className={`service-dot ${serviceStatus}`} />
          {serviceStatus === "checking"
            ? "Checking services"
            : serviceStatus === "operational"
            ? "Services operational"
            : "Service unavailable"}
        </div>
      </div>

      <div className="notice-banner">
        <ShieldCheck size={18} />
        <p>
          <b>Clinician-reviewed decision support.</b> Routing is administrative only and does not provide a diagnosis or treatment recommendation.
        </p>
        <BadgeCheck size={17} className="notice-check" />
      </div>

      <div className="overview-grid">
        <article className="metric-card">
          <div className="metric-top">
            <div className="icon-tile green">
              <CalendarClock size={18} />
            </div>
            <span className="metric-tag">SCHEDULING</span>
          </div>
          <div className="metric-value">
            {upcomingCount !== null ? `${upcomingCount} Events` : "Connect Google"}
          </div>
          <div className="metric-caption">
            {openTasksCount !== null
              ? `${openTasksCount} open follow-up task${openTasksCount === 1 ? "" : "s"}`
              : "Calendar, Meet, Tasks & Travel Buffer"}
          </div>
          <div className="metric-foot">
            <Link href="/scheduling" className="overview-card-link">
              Open Scheduling Hub <ArrowUpRight size={13} />
            </Link>
          </div>
        </article>

        <article className="metric-card">
          <div className="metric-top">
            <div className="icon-tile">
              <UsersRound size={18} />
            </div>
            <span className="metric-tag">WORKFLOWS</span>
          </div>
          <div className="metric-value">
            {firebaseUser ? `${openWorkflows.length} Active` : "Local Mode"}
          </div>
          <div className="metric-caption">
            {selectedFacility
              ? `Attached: ${selectedFacility.name}`
              : "Synced care coordination queues"}
          </div>
          <div className="metric-foot">
            <Link href="/clinical" className="overview-card-link">
              Open Clinical &amp; Workflows <ArrowUpRight size={13} />
            </Link>
          </div>
        </article>

        <article className="metric-card">
          <div className="metric-top">
            <div className="icon-tile violet">
              <Fingerprint size={18} />
            </div>
            <span className="metric-tag">WORKSPACE &amp; AI</span>
          </div>
          <div className="metric-value">
            {workspaceToken ? `${workspaceLinks.length} Pinned` : "Protected"}
          </div>
          <div className="metric-caption">Gmail, Docs, Sheets, Meet &amp; Gemini Coordinator</div>
          <div className="metric-foot">
            <Link href={workspaceToken ? "/assistant" : "/clinical"} className="overview-card-link">
              {workspaceToken ? "Launch AI Coordinator" : "Open Clinical Tools"}{" "}
              <ArrowUpRight size={13} />
            </Link>
          </div>
        </article>
      </div>

      <div className="section-heading">
        <div>
          <p className="eyebrow">APPLICATION MODULES</p>
          <h2>Dedicated workspaces</h2>
        </div>
      </div>

      <div className="module-nav-grid">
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

        {workspaceToken && (
          <>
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

            <Link href="/assistant" className="module-card">
              <div className="icon-tile violet">
                <Bot size={18} />
              </div>
              <div>
                <h3>AI Operations Coordinator</h3>
                <p>
                  Query live Workspace resources and clinical routing rules through Gemini tool calling with confirmation-gated proposals.
                </p>
              </div>
              <ArrowUpRight size={16} className="module-arrow" />
            </Link>
          </>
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
                      {link.externalUrl && (
                        <a
                          href={link.externalUrl}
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

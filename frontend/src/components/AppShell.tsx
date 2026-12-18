"use client";

import {
  Activity,
  Bot,
  CalendarClock,
  CircleHelp,
  ClipboardList,
  Database,
  Layers,
  LogOut,
  MapPin,
  X,
} from "lucide-react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { ReactNode } from "react";
import { useMediCard } from "./MediCardProvider";

const NAV_ITEMS = [
  { href: "/", label: "Overview", icon: Activity, requiresWorkspace: false },
  { href: "/scheduling", label: "Scheduling hub", icon: CalendarClock, requiresWorkspace: false },
  { href: "/care-network", label: "Care network map", icon: MapPin, requiresWorkspace: false },
  { href: "/clinical", label: "Clinical & identity", icon: ClipboardList, requiresWorkspace: false },
  { href: "/data-fabric", label: "Data & search", icon: Database, requiresWorkspace: false },
  { href: "/workspace", label: "Workspace hub", icon: Layers, requiresWorkspace: true },
  { href: "/assistant", label: "AI coordinator", icon: Bot, requiresWorkspace: true },
] as const;

export function AppShell({ children }: { children: ReactNode }) {
  const pathname = usePathname() || "/";
  const {
    firebaseUser,
    accountUser,
    workspaceToken,
    serviceStatus,
    globalError,
    setGlobalError,
    selectedFacility,
    workflows,
    signOut,
  } = useMediCard();

  const activeNav =
    NAV_ITEMS.find((item) => (item.href === "/" ? pathname === "/" : pathname.startsWith(item.href))) ??
    NAV_ITEMS[0];

  const userDisplay =
    firebaseUser?.displayName ||
    firebaseUser?.email ||
    accountUser?.displayName ||
    accountUser?.username ||
    "Clinician";

  const initials =
    userDisplay
      .split(/\s+/)
      .slice(0, 2)
      .map((p) => p[0]?.toUpperCase() || "")
      .join("") || "MC";

  const openWorkflowCount = workflows.filter((w) => w.status !== "completed").length;

  return (
    <main className="app-shell">
      <aside className="sidebar">
        <Link className="brand" href="/">
          <span className="brand-mark">
            <Activity size={20} />
          </span>
          <span>
            MediCard<small>CARE NETWORK</small>
          </span>
        </Link>
        <div className="workspace-label">WORKSPACE</div>
        <nav className="nav-links" aria-label="Main navigation">
          {NAV_ITEMS.map((item) => {
            if (item.requiresWorkspace && !workspaceToken) return null;
            const Icon = item.icon;
            const isActive =
              item.href === "/" ? pathname === "/" : pathname.startsWith(item.href);
            return (
              <Link
                key={item.href}
                href={item.href}
                className={`nav-link ${isActive ? "active" : ""}`}
              >
                <Icon size={17} />
                <span>{item.label}</span>
                {item.href === "/scheduling" && openWorkflowCount > 0 && (
                  <span className="nav-badge">{openWorkflowCount}</span>
                )}
              </Link>
            );
          })}
        </nav>

        <div className="sidebar-bottom">
          <div className="security-status">
            <span className="status-dot" />
            <span>
              <b>Secure session</b>
              <small>{firebaseUser?.email || accountUser?.username || "Token held in memory"}</small>
            </span>
          </div>
          <button type="button" className="nav-link logout" onClick={() => void signOut()}>
            <LogOut size={17} />
            <span>Sign out</span>
          </button>
          <div className="sidebar-help">
            <CircleHelp size={16} />
            <span>
              Need assistance?<small>Contact your administrator</small>
            </span>
          </div>
        </div>
      </aside>

      <section className="main-content">
        <header className="topbar">
          <div className="breadcrumbs">
            Workspace <span>/</span> <b>{activeNav.label}</b>
          </div>
          <div className="topbar-actions">
            {selectedFacility && (
              <Link href="/scheduling" className="facility-header-pill" title="Schedule with attached facility">
                <MapPin size={12} />
                <span>{selectedFacility.name}</span>
              </Link>
            )}
            <span className="environment-pill">
              <span />
              {workspaceToken ? "Workspace connected" : "Protected environment"}
            </span>
            <div className="date-chip topbar-status-chip">
              <span className={`service-dot ${serviceStatus}`} />
              {serviceStatus === "checking"
                ? "Checking"
                : serviceStatus === "operational"
                ? "Operational"
                : "Offline"}
            </div>
            <div className="avatar" title={firebaseUser?.email || "MediCard Clinician"}>
              {initials}
            </div>
          </div>
        </header>

        <div className="content-wrap">
          {globalError && (
            <div className="error-banner workspace-error" role="alert">
              <span>{globalError}</span>
              <button
                type="button"
                className="text-button"
                onClick={() => setGlobalError("")}
                aria-label="Dismiss error"
              >
                <X size={14} />
              </button>
            </div>
          )}

          {children}

          <footer className="page-footer">
            <span>MEDICARD · SECURE CARE COORDINATION</span>
            <span>For authorized clinical operations only</span>
          </footer>
        </div>
      </section>
    </main>
  );
}

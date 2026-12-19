"use client";

import {
  Activity,
  Bot,
  CalendarClock,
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
  { href: "/scheduling", label: "Scheduling", icon: CalendarClock, requiresWorkspace: false },
  { href: "/care-network", label: "Care network", icon: MapPin, requiresWorkspace: false },
  { href: "/clinical", label: "Clinical & identity", icon: ClipboardList, requiresWorkspace: false },
  { href: "/data-fabric", label: "Data & search", icon: Database, requiresWorkspace: false },
  { href: "/workspace", label: "Workspace", icon: Layers, requiresWorkspace: true },
  { href: "/assistant", label: "AI assistant", icon: Bot, requiresWorkspace: false },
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

  const userSubtext = firebaseUser?.email || accountUser?.username || "Memory-only session";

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
          <span className="brand-mark" aria-hidden="true">
            <Activity size={17} />
          </span>
          <span>MediCard</span>
        </Link>

        <div className="workspace-label">Workspace</div>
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
                aria-current={isActive ? "page" : undefined}
              >
                <Icon size={16} />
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
            <b>{userDisplay}</b>
            <small>{userSubtext}</small>
          </div>
          <button type="button" className="nav-link logout" onClick={() => void signOut()}>
            <LogOut size={16} />
            <span>Sign out</span>
          </button>
        </div>
      </aside>

      <section className="main-content">
        <header className="topbar">
          <div className="breadcrumbs" aria-label="Breadcrumb">
            MediCard <span>/</span> <b>{activeNav.label}</b>
          </div>

          <div className="topbar-actions">
            {selectedFacility && (
              <Link
                href="/scheduling"
                className="facility-header-link"
                title="Open Scheduling with attached facility"
              >
                <MapPin size={13} />
                <span>{selectedFacility.name}</span>
              </Link>
            )}
            <span className="topbar-meta-text">
              {workspaceToken ? "Workspace connected" : "Protected session"}
              {" · "}
              {serviceStatus === "checking"
                ? "Checking"
                : serviceStatus === "operational"
                ? "Operational"
                : "Offline"}
            </span>
            <div className="avatar" title={userSubtext} aria-label={userDisplay}>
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
            <span>MediCard clinical coordination</span>
            <span>Authorized operations only</span>
          </footer>
        </div>
      </section>
    </main>
  );
}

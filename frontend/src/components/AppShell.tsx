"use client";

import {
  Activity,
  Bot,
  CalendarClock,
  ClipboardList,
  Database,
  Globe,
  Layers,
  LogOut,
  MapPin,
  ShieldAlert,
  X,
} from "lucide-react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { ReactNode } from "react";
import { SUPPORTED_LANGUAGES, TravelerLang, UI_LABELS } from "@/lib/travelerData";
import { useMediCard } from "./MediCardProvider";
import { OfflineBanner } from "./OfflineBanner";
import { PWAInstallButton } from "./PWAInstallButton";

export function AppShell({ children }: { children: ReactNode }) {
  const pathname = usePathname() || "/";
  const {
    firebaseUser,
    accountUser,
    workspaceToken,
    serviceStatus,
    isOnline,
    pendingSyncCount,
    syncMessage,
    globalError,
    setGlobalError,
    selectedFacility,
    workflows,
    preferredLanguage,
    setPreferredLanguage,
    signOut,
  } = useMediCard();

  const labels = UI_LABELS[preferredLanguage] ?? UI_LABELS.en;

  const navItems = [
    { href: "/", label: labels.overview, icon: Activity, requiresWorkspace: false },
    { href: "/travel-kit", label: labels.travelAid, icon: ShieldAlert, requiresWorkspace: false },
    { href: "/scheduling", label: labels.scheduling, icon: CalendarClock, requiresWorkspace: false },
    { href: "/care-network", label: labels.careNetwork, icon: MapPin, requiresWorkspace: false },
    { href: "/clinical", label: labels.clinical, icon: ClipboardList, requiresWorkspace: false },
    { href: "/data-fabric", label: labels.dataSearch, icon: Database, requiresWorkspace: false },
    { href: "/workspace", label: labels.workspace, icon: Layers, requiresWorkspace: true },
    { href: "/assistant", label: labels.aiAssistant, icon: Bot, requiresWorkspace: false },
  ] as const;

  const activeNav =
    navItems.find((item) => (item.href === "/" ? pathname === "/" : pathname.startsWith(item.href))) ??
    navItems[0];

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
          {navItems.map((item) => {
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
            <span>{labels.signOut}</span>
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
            <label className="topbar-lang-wrap" title="Interface and AI reply language">
              <Globe size={13} aria-hidden="true" />
              <select
                className="topbar-lang-select"
                aria-label="Language"
                value={preferredLanguage}
                onChange={(e) => setPreferredLanguage(e.target.value as TravelerLang)}
              >
                {SUPPORTED_LANGUAGES.map((l) => (
                  <option key={l.code} value={l.code}>
                    {l.nativeLabel}
                  </option>
                ))}
              </select>
            </label>
            <PWAInstallButton compact />
            <span className="topbar-meta-text">
              {!isOnline
                ? "Offline"
                : serviceStatus === "checking"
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
            <span>MediCard clinical &amp; traveler coordination</span>
            <span>Authorized operations only</span>
          </footer>
        </div>
      </section>
      <OfflineBanner
        pendingSyncCount={pendingSyncCount}
        syncMessage={syncMessage}
        showTravelerLink={pathname !== "/travel-kit"}
      />
    </main>
  );
}

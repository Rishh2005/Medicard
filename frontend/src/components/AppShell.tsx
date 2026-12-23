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
  UserRound,
  X,
} from "lucide-react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { ReactNode } from "react";
import {
  type AppLanguage,
  ENGLISH_LANGUAGE,
  INDIAN_LANGUAGES,
  INTL_LANGUAGES,
} from "@/lib/i18n/languages";
import { getTranslations } from "@/lib/i18n/translations";
import { useMediCard } from "./MediCardProvider";
import { OfflineBanner } from "./OfflineBanner";
import { PWAInstallButton } from "./PWAInstallButton";

export function AppShell({ children }: { children: ReactNode }) {
  const pathname = usePathname() || "/";
  const {
    firebaseUser,
    accountUser,
    accountType,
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

  const t = getTranslations(preferredLanguage);

  const navItems = [
    { href: "/", label: t.nav.overview, icon: Activity, requiresWorkspace: false, staffOnly: false },
    { href: "/profile", label: t.nav.profile, icon: UserRound, requiresWorkspace: false, staffOnly: false },
    { href: "/travel-kit", label: t.nav.travelAid, icon: ShieldAlert, requiresWorkspace: false, staffOnly: false },
    { href: "/scheduling", label: t.nav.scheduling, icon: CalendarClock, requiresWorkspace: false, staffOnly: false },
    { href: "/care-network", label: t.nav.careNetwork, icon: MapPin, requiresWorkspace: false, staffOnly: false },
    { href: "/clinical", label: t.nav.clinical, icon: ClipboardList, requiresWorkspace: false, staffOnly: true },
    { href: "/data-fabric", label: t.nav.dataSearch, icon: Database, requiresWorkspace: false, staffOnly: true },
    { href: "/workspace", label: t.nav.workspace, icon: Layers, requiresWorkspace: true, staffOnly: false },
    { href: "/assistant", label: t.nav.aiAssistant, icon: Bot, requiresWorkspace: false, staffOnly: false },
  ] as const;

  const activeNav =
    navItems.find((item) => (item.href === "/" ? pathname === "/" : pathname.startsWith(item.href))) ??
    navItems[0];

  const userDisplay =
    accountUser?.displayName ||
    firebaseUser?.displayName ||
    firebaseUser?.email ||
    accountUser?.username ||
    "MediCard User";

  const portalLabel =
    accountType === "patient"
      ? "Patient Portal"
      : accountType === "hospital"
      ? t.status.hospitalPortal
      : t.status.doctorPortal;

  const userSubtext = `${portalLabel} · ${firebaseUser?.email || accountUser?.username || "Active session"}`;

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

        <div className="workspace-label">{t.nav.workspaceLabel}</div>
        <nav className="nav-links" aria-label="Main navigation">
          {navItems.map((item) => {
            if (item.requiresWorkspace && !workspaceToken) return null;
            if (item.staffOnly && accountType === "patient") return null;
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
          <Link href="/profile" className="security-status security-status-link">
            <b>{userDisplay}</b>
            <small>{userSubtext}</small>
          </Link>
          <button type="button" className="nav-link logout" onClick={() => void signOut()}>
            <LogOut size={16} />
            <span>{t.nav.signOut}</span>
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
            <label className="topbar-lang-wrap" title={t.status.language}>
              <Globe size={13} aria-hidden="true" />
              <select
                className="topbar-lang-select"
                aria-label={t.status.language}
                value={preferredLanguage}
                onChange={(e) => setPreferredLanguage(e.target.value as AppLanguage)}
              >
                <option value={ENGLISH_LANGUAGE.code}>English</option>
                <optgroup label="Indian Languages (22)">
                  {INDIAN_LANGUAGES.map((l) => (
                    <option key={l.code} value={l.code}>
                      {l.nativeLabel} — {l.label}
                    </option>
                  ))}
                </optgroup>
                <optgroup label="International">
                  {INTL_LANGUAGES.map((l) => (
                    <option key={l.code} value={l.code}>
                      {l.nativeLabel} — {l.label}
                    </option>
                  ))}
                </optgroup>
              </select>
            </label>
            <PWAInstallButton compact />
            <span className="topbar-meta-text">
              {!isOnline
                ? t.status.offline
                : serviceStatus === "checking"
                ? t.status.checking
                : serviceStatus === "operational"
                ? t.status.online
                : t.status.offline}
            </span>
            <Link
              href="/profile"
              className="avatar"
              title={`${userDisplay} (${portalLabel})`}
              aria-label={`${t.nav.profile}: ${userDisplay}`}
            >
              {initials}
            </Link>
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
            <span>MediCard · {portalLabel} workspace</span>
            <span>All 22 Indian languages supported</span>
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

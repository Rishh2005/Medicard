"use client";

import {
  Activity,
  CalendarClock,
  ClipboardList,
  Globe,
  Layers,
  LogOut,
  MapPin,
  ShieldAlert,
  Sparkles,
  UserRound,
  UsersRound,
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

  const navItems =
    accountType === "patient"
      ? [
          { href: "/", label: "Home", icon: Activity },
          { href: "/assistant", label: "Voice & Assistant", icon: Sparkles },
          { href: "/profile", label: "My Health", icon: UserRound },
          { href: "/travel-kit", label: "Emergency Card", icon: ShieldAlert },
          { href: "/scheduling", label: "Appointments", icon: CalendarClock },
          { href: "/care-network", label: "Find Hospitals", icon: MapPin },
          ...(workspaceToken ? [{ href: "/workspace", label: "My Calendar & Docs", icon: Layers }] : []),
        ]
      : accountType === "hospital"
      ? [
          { href: "/", label: "Hospital Center", icon: Activity },
          { href: "/assistant", label: "Voice & Assistant", icon: Sparkles },
          { href: "/patients", label: "Patients", icon: UsersRound },
          { href: "/scheduling", label: "Appointments", icon: CalendarClock },
          { href: "/clinical", label: "Records & Check-in", icon: ClipboardList },
          { href: "/care-network", label: "Care Network", icon: MapPin },
          { href: "/profile", label: "Facility Profile", icon: UserRound },
          ...(workspaceToken ? [{ href: "/workspace", label: "Staff Calendar & Docs", icon: Layers }] : []),
        ]
      : [
          { href: "/", label: "Doctor Desk", icon: Activity },
          { href: "/assistant", label: "Voice & Assistant", icon: Sparkles },
          { href: "/patients", label: "Patients", icon: UsersRound },
          { href: "/scheduling", label: "Appointments", icon: CalendarClock },
          { href: "/clinical", label: "Medical Records", icon: ClipboardList },
          { href: "/care-network", label: "Find Hospitals", icon: MapPin },
          { href: "/profile", label: "My Profile", icon: UserRound },
          ...(workspaceToken ? [{ href: "/workspace", label: "Calendar & Docs", icon: Layers }] : []),
        ];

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
      ? "Patient Care"
      : accountType === "hospital"
      ? "Hospital Center"
      : "Doctor Desk";

  const userSubtext = `${portalLabel} · ${firebaseUser?.email || accountUser?.username || "Active"}`;

  const initials =
    userDisplay
      .split(/\s+/)
      .slice(0, 2)
      .map((p) => p[0]?.toUpperCase() || "")
      .join("") || "MC";

  const openWorkflowCount = workflows.filter((w) => w.status !== "completed").length;

  return (
    <main className="app-shell" data-portal={accountType}>
      <aside className="sidebar">
        <Link className="brand" href="/">
          <span className="brand-mark" aria-hidden="true">
            <Activity size={17} />
          </span>
          <span className="brand-text-stack">
            <span>MediCard</span>
            <small className="brand-portal-sub">{portalLabel}</small>
          </span>
        </Link>

        <div className="workspace-label">
          {accountType === "patient"
            ? "Your Care"
            : accountType === "hospital"
            ? "Facility Desk"
            : "Clinical Desk"}
        </div>
        <nav className="nav-links" aria-label="Main navigation">
          {navItems.map((item) => {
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

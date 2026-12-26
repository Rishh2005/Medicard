"use client";

import {
  Activity,
  CalendarClock,
  ClipboardList,
  FileText,
  Globe,
  Layers,
  LogOut,
  MapPin,
  Menu,
  Mic,
  QrCode,
  ShieldAlert,
  ShieldCheck,
  Trash2,
  UserRound,
  UsersRound,
  X,
} from "lucide-react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { ReactNode, useEffect, useRef, useState } from "react";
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
    requestConfirm,
    signOut,
    deleteAccount,
  } = useMediCard();

  const t = getTranslations(preferredLanguage);
  const [avatarOpen, setAvatarOpen] = useState(false);
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
  const avatarMenuRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    setAvatarOpen(false);
    setMobileMenuOpen(false);
  }, [pathname]);

  useEffect(() => {
    if (!avatarOpen) return;
    function handleOutside(e: MouseEvent) {
      if (avatarMenuRef.current && !avatarMenuRef.current.contains(e.target as Node)) {
        setAvatarOpen(false);
      }
    }
    function handleKey(e: KeyboardEvent) {
      if (e.key === "Escape") setAvatarOpen(false);
    }
    document.addEventListener("mousedown", handleOutside);
    document.addEventListener("keydown", handleKey);
    return () => {
      document.removeEventListener("mousedown", handleOutside);
      document.removeEventListener("keydown", handleKey);
    };
  }, [avatarOpen]);

  const navItems =
    accountType === "patient"
      ? [
          { href: "/", label: t.nav.overview || "Home", icon: Activity },
          { href: "/health-card", label: "QR Health Card", icon: QrCode },
          { href: "/assistant", label: t.nav.aiAssistant || "Voice & Assistant", icon: Mic },
          { href: "/profile", label: t.nav.profile || "My Health", icon: UserRound },
          { href: "/travel-kit", label: t.nav.travelAid || "Emergency Card", icon: ShieldAlert },
          { href: "/scheduling", label: t.nav.scheduling || "Appointments", icon: CalendarClock },
          { href: "/care-network", label: t.nav.careNetwork || "Find Hospitals", icon: MapPin },
          ...(workspaceToken ? [{ href: "/workspace", label: t.nav.workspace || "Calendar & Docs", icon: Layers }] : []),
        ]
      : accountType === "hospital"
      ? [
          { href: "/", label: t.nav.overview || "Hospital Center", icon: Activity },
          { href: "/assistant", label: t.nav.aiAssistant || "Voice & Assistant", icon: Mic },
          { href: "/patients", label: "Patients", icon: UsersRound },
          { href: "/scheduling", label: t.nav.scheduling || "Appointments", icon: CalendarClock },
          { href: "/clinical", label: t.nav.clinical || "Records & Check-in", icon: ClipboardList },
          { href: "/care-network", label: t.nav.careNetwork || "Care Network", icon: MapPin },
          { href: "/health-card", label: "QR Health Card", icon: QrCode },
          { href: "/profile", label: t.nav.profile || "Facility Profile", icon: UserRound },
          ...(workspaceToken ? [{ href: "/workspace", label: t.nav.workspace || "Staff Calendar & Docs", icon: Layers }] : []),
        ]
      : [
          { href: "/", label: t.nav.overview || "Doctor Desk", icon: Activity },
          { href: "/assistant", label: t.nav.aiAssistant || "Voice & Assistant", icon: Mic },
          { href: "/patients", label: "Patients", icon: UsersRound },
          { href: "/scheduling", label: t.nav.scheduling || "Appointments", icon: CalendarClock },
          { href: "/clinical", label: t.nav.clinical || "Medical Records", icon: ClipboardList },
          { href: "/care-network", label: t.nav.careNetwork || "Find Hospitals", icon: MapPin },
          { href: "/health-card", label: "QR Health Card", icon: QrCode },
          { href: "/profile", label: t.nav.profile || "My Profile", icon: UserRound },
          ...(workspaceToken ? [{ href: "/workspace", label: t.nav.workspace || "Calendar & Docs", icon: Layers }] : []),
        ];

  const mobileTabItems =
    accountType === "patient"
      ? [
          { href: "/", label: "Home", icon: Activity },
          { href: "/health-card", label: "Card QR", icon: QrCode },
          { href: "/assistant", label: "Voice", icon: Mic },
          { href: "/care-network", label: "Hospitals", icon: MapPin },
          { href: "/profile", label: "Profile", icon: UserRound },
        ]
      : [
          { href: "/", label: "Home", icon: Activity },
          { href: "/patients", label: "Patients", icon: UsersRound },
          { href: "/assistant", label: "Voice", icon: Mic },
          { href: "/scheduling", label: "Visits", icon: CalendarClock },
          { href: "/profile", label: "Profile", icon: UserRound },
        ];

  const activeNav =
    navItems.find((item) => (item.href === "/" ? pathname === "/" : pathname.startsWith(item.href))) ??
    (pathname.startsWith("/legal") ? { href: "/legal", label: "Policies", icon: FileText } : navItems[0]);

  const userDisplay =
    accountUser?.displayName ||
    firebaseUser?.displayName ||
    firebaseUser?.email ||
    accountUser?.username ||
    "MediCard User";

  const userEmail = firebaseUser?.email || accountUser?.username || "Signed in";

  const portalLabel =
    accountType === "patient"
      ? "Patient Care"
      : accountType === "hospital"
      ? t.status.hospitalPortal || "Hospital Center"
      : t.status.doctorPortal || "Doctor Desk";

  const userSubtext = `${portalLabel} · ${userEmail}`;

  const initials =
    userDisplay
      .split(/\s+/)
      .slice(0, 2)
      .map((p) => p[0]?.toUpperCase() || "")
      .join("") || "MC";

  const openWorkflowCount = workflows.filter((w) => w.status !== "completed").length;

  function promptDeleteAccount() {
    setAvatarOpen(false);
    requestConfirm({
      title: "Delete your MediCard account?",
      description:
        "This permanently removes your profile, health survey, saved chat history, and offline records on this device. This action cannot be undone.",
      details: [],
      confirmLabel: "Delete Account",
      destructive: true,
      onConfirm: async () => {
        await deleteAccount();
      },
    });
  }

  return (
    <main className="app-shell" data-portal={accountType}>
      {mobileMenuOpen && (
        <div
          className="mobile-drawer-backdrop"
          onClick={() => setMobileMenuOpen(false)}
          aria-hidden="true"
        />
      )}

      <aside className={`sidebar ${mobileMenuOpen ? "mobile-open" : ""}`}>
        <div className="sidebar-brand-row">
          <Link className="brand" href="/">
            <span className="brand-mark" aria-hidden="true">
              <Activity size={17} />
            </span>
            <span className="brand-text-stack">
              <span>MediCard</span>
              <small className="brand-portal-sub">{portalLabel}</small>
            </span>
          </Link>
          <button
            type="button"
            className="mobile-drawer-close"
            onClick={() => setMobileMenuOpen(false)}
            aria-label="Close navigation menu"
          >
            <X size={18} />
          </button>
        </div>

        <div className="workspace-label">{t.nav.workspaceLabel || "Your Care"}</div>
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
          <div className="sidebar-legal-links">
            <Link href="/legal?tab=terms">Terms</Link>
            <span>·</span>
            <Link href="/legal?tab=privacy">Privacy</Link>
          </div>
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
          <div className="topbar-left">
            <button
              type="button"
              className="mobile-menu-btn"
              onClick={() => setMobileMenuOpen(true)}
              aria-label="Open navigation menu"
            >
              <Menu size={20} />
            </button>
            <div className="breadcrumbs" aria-label="Breadcrumb">
              MediCard <span>/</span> <b>{activeNav.label}</b>
            </div>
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

            {/* Google-style Profile Avatar Menu */}
            <div className="avatar-menu-wrap" ref={avatarMenuRef}>
              <button
                type="button"
                className={`avatar avatar-btn ${avatarOpen ? "open" : ""}`}
                title={`${userDisplay} (${portalLabel})`}
                aria-label={`${t.nav.profile}: ${userDisplay}`}
                aria-expanded={avatarOpen}
                aria-haspopup="menu"
                onClick={() => setAvatarOpen((o) => !o)}
              >
                {initials}
              </button>

              {avatarOpen && (
                <div className="avatar-popover" role="menu" aria-label="Account menu">
                  <div className="avatar-pop-header">
                    <div className="avatar-pop-circle" aria-hidden="true">
                      {initials}
                    </div>
                    <div className="avatar-pop-identity">
                      <b>{userDisplay}</b>
                      <small>{userEmail}</small>
                      <span className="avatar-role-pill">{portalLabel}</span>
                    </div>
                  </div>

                  <div className="avatar-pop-group">
                    <Link
                      href="/health-card"
                      className="avatar-pop-item"
                      role="menuitem"
                      onClick={() => setAvatarOpen(false)}
                    >
                      <QrCode size={16} />
                      <span>My QR Health Card</span>
                    </Link>
                    <Link
                      href="/profile"
                      className="avatar-pop-item"
                      role="menuitem"
                      onClick={() => setAvatarOpen(false)}
                    >
                      <UserRound size={16} />
                      <span>{t.nav.profile || "Manage Profile & Health"}</span>
                    </Link>
                    <Link
                      href="/assistant"
                      className="avatar-pop-item"
                      role="menuitem"
                      onClick={() => setAvatarOpen(false)}
                    >
                      <Mic size={16} />
                      <span>Voice &amp; Assistant</span>
                    </Link>
                  </div>

                  <div className="avatar-pop-group">
                    <Link
                      href="/legal?tab=terms"
                      className="avatar-pop-item"
                      role="menuitem"
                      onClick={() => setAvatarOpen(false)}
                    >
                      <FileText size={16} />
                      <span>Terms of Service</span>
                    </Link>
                    <Link
                      href="/legal?tab=privacy"
                      className="avatar-pop-item"
                      role="menuitem"
                      onClick={() => setAvatarOpen(false)}
                    >
                      <ShieldCheck size={16} />
                      <span>Privacy Policy</span>
                    </Link>
                  </div>

                  <div className="avatar-pop-group avatar-pop-actions">
                    <button
                      type="button"
                      className="avatar-pop-item"
                      role="menuitem"
                      onClick={() => {
                        setAvatarOpen(false);
                        void signOut();
                      }}
                    >
                      <LogOut size={16} />
                      <span>{t.nav.signOut}</span>
                    </button>
                    <button
                      type="button"
                      className="avatar-pop-item danger"
                      role="menuitem"
                      onClick={promptDeleteAccount}
                    >
                      <Trash2 size={16} />
                      <span>Delete Account</span>
                    </button>
                  </div>
                </div>
              )}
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
            <span>MediCard · {portalLabel}</span>
            <span className="footer-links-row">
              <Link href="/legal?tab=terms">Terms</Link>
              <span>·</span>
              <Link href="/legal?tab=privacy">Privacy</Link>
              <span>·</span>
              <span>22 Indian languages</span>
              <a
                href="https://groq.com"
                target="_blank"
                rel="noopener noreferrer"
                className="groq-attribution-link"
                aria-label="Powered by Groq for fast inference."
              >
                {/* eslint-disable-next-line @next/next/no-img-element */}
                <img
                  src="https://console.groq.com/powered-by-groq-dark.svg"
                  alt="Powered by Groq for fast inference."
                  className="groq-attribution-img"
                />
              </a>
            </span>
          </footer>
        </div>
      </section>

      {/* Sticky Mobile Bottom Tab Bar */}
      <nav className="mobile-bottom-nav" aria-label="Quick mobile navigation">
        {mobileTabItems.map((item) => {
          const Icon = item.icon;
          const isActive =
            item.href === "/" ? pathname === "/" : pathname.startsWith(item.href);
          return (
            <Link
              key={item.href}
              href={item.href}
              className={`mobile-tab-link ${isActive ? "active" : ""}`}
              aria-current={isActive ? "page" : undefined}
            >
              <Icon size={19} />
              <span>{item.label}</span>
            </Link>
          );
        })}
      </nav>

      <OfflineBanner
        pendingSyncCount={pendingSyncCount}
        syncMessage={syncMessage}
        showTravelerLink={pathname !== "/travel-kit"}
      />
    </main>
  );
}

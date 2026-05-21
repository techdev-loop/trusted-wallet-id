import type { ReactNode } from "react";
import { Link } from "react-router-dom";
import { Loader2, LogOut } from "lucide-react";
import "@/styles/fiulink-landing.css";
import "@/styles/fiulink-app.css";
import { FIUlinkUtilityBar } from "./FIUlinkSiteChrome";
import FIUlinkBrandMark from "./FIUlinkBrandMark";

export type FIUlinkAppShellProps = {
  children: ReactNode;
  title: string;
  subtitle: string;
  eyebrow?: string;
  roleLabel?: "User" | "Admin";
  userEmail?: string;
  showAdminLink?: boolean;
  showDashboardLink?: boolean;
  headerExtra?: ReactNode;
  introExtra?: ReactNode;
  loading?: boolean;
  loadingMessage?: string;
  onLogout?: () => void;
};

export default function FIUlinkAppShell({
  children,
  title,
  subtitle,
  eyebrow,
  roleLabel = "User",
  userEmail,
  showAdminLink = false,
  showDashboardLink = false,
  headerExtra,
  introExtra,
  loading = false,
  loadingMessage = "Loading…",
  onLogout,
}: FIUlinkAppShellProps) {
  return (
    <div className="fiulink-root fiulink-app-root">
      <FIUlinkUtilityBar />

      <header className="fl-app-header">
        <div className="fl-container fl-app-header-inner">
          <Link to="/" className="fl-brand">
            <FIUlinkBrandMark />
            FIUlink<span className="fl-brand-suffix">SG</span>
            {roleLabel === "Admin" ? <span className="fl-app-role-badge">Admin</span> : null}
          </Link>

          <nav className="fl-app-nav" aria-label="App navigation">
            {showDashboardLink ? (
              <Link to="/dashboard" className="fl-app-nav-link">
                Dashboard
              </Link>
            ) : null}
            {showAdminLink ? (
              <Link to="/admin" className="fl-app-nav-link">
                Admin panel
              </Link>
            ) : null}
            <Link to="/contact" className="fl-app-nav-link fl-app-nav-link-muted">
              Help
            </Link>
          </nav>

          <div className="fl-app-header-actions">
            {userEmail ? (
              <div className="fl-app-user" title={userEmail}>
                <span className="fl-app-user-label">Signed in</span>
                <span className="fl-app-user-email">{userEmail}</span>
              </div>
            ) : null}
            {headerExtra}
            {onLogout ? (
              <button type="button" className="fl-app-logout" onClick={onLogout} title="Sign out">
                <LogOut className="fl-app-logout-icon" aria-hidden />
                <span className="fl-app-logout-text">Sign out</span>
              </button>
            ) : (
              <Link to="/auth" className="fl-app-logout" title="Sign in">
                Sign in
              </Link>
            )}
          </div>
        </div>
      </header>

      <main className="fl-app-main">
        <div className="fl-container fl-app-container">
          <header className="fl-app-intro">
            {eyebrow ? <div className="fl-eyebrow">{eyebrow}</div> : null}
            <h1>{title}</h1>
            <p>{subtitle}</p>
            {introExtra}
          </header>

          {loading ? (
            <div className="fl-app-loading" role="status" aria-live="polite">
              <Loader2 className="fl-app-loading-spinner" aria-hidden />
              <p>{loadingMessage}</p>
              <div className="fl-app-loading-lines">
                <span />
                <span />
                <span />
              </div>
            </div>
          ) : (
            children
          )}
        </div>
      </main>

      <footer className="fl-app-footer">
        <div className="fl-container fl-app-footer-inner">
          <span>FIUlink · Institutional identity registry</span>
          <div className="fl-app-footer-links">
            <Link to="/privacy">Privacy</Link>
            <Link to="/terms">Terms</Link>
            <Link to="/status">Status</Link>
            <Link to="/">Home</Link>
          </div>
        </div>
      </footer>
    </div>
  );
}

import type { ReactNode } from "react";
import { Link } from "react-router-dom";
import "@/styles/fiulink-landing.css";
import FIUlinkSiteChrome from "./FIUlinkSiteChrome";

type FIUlinkAuthLayoutProps = {
  title: string;
  subtitle: string;
  sideTitle: string;
  sideBody: string;
  children: ReactNode;
  footerLink?: { label: string; to: string };
};

export default function FIUlinkAuthLayout({
  title,
  subtitle,
  sideTitle,
  sideBody,
  children,
  footerLink,
}: FIUlinkAuthLayoutProps) {
  return (
    <FIUlinkSiteChrome>
      <main className="fl-auth-page">
        <div className="fl-auth-grid">
          <aside className="fl-auth-side">
            <div className="fl-eyebrow on-ink">Institutional access</div>
            <h2>{sideTitle}</h2>
            <p>{sideBody}</p>
            <div className="fl-auth-side-meta">
              <div>
                Entity<strong>FIUlink Pte. Ltd.</strong>
              </div>
              <div>
                Registry<strong>Verified identity · on-chain</strong>
              </div>
            </div>
          </aside>
          <div className="fl-auth-main">
            <Link to="/" className="fl-back-link">
              ← Back to overview
            </Link>
            <div className="fl-auth-card">
              <header className="fl-auth-card-head">
                <h1>{title}</h1>
                <p>{subtitle}</p>
              </header>
              {children}
              {footerLink ? (
                <p className="fl-auth-footer-link">
                  <Link to={footerLink.to}>{footerLink.label}</Link>
                </p>
              ) : null}
            </div>
          </div>
        </div>
      </main>
    </FIUlinkSiteChrome>
  );
}

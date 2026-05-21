import type { ReactNode } from "react";
import { Link } from "react-router-dom";
import "@/styles/fiulink-landing.css";
import FIUlinkSiteChrome from "./FIUlinkSiteChrome";
import type { FIUlinkNavKey } from "./FIUlinkSiteChrome";

type FIUlinkPageLayoutProps = {
  eyebrow: string;
  title: string;
  description?: string;
  updatedAt?: string;
  children: ReactNode;
  navActive?: FIUlinkNavKey;
  wide?: boolean;
};

export default function FIUlinkPageLayout({
  eyebrow,
  title,
  description,
  updatedAt,
  children,
  navActive,
  wide = false,
}: FIUlinkPageLayoutProps) {
  return (
    <FIUlinkSiteChrome navActive={navActive}>
      <main className={`fl-page ${wide ? "fl-page-wide" : ""}`}>
        <div className="fl-container">
          <Link to="/" className="fl-back-link">
            ← Back to overview
          </Link>
          <header className="fl-page-head">
            <div className="fl-eyebrow">{eyebrow}</div>
            <h1>{title}</h1>
            {description ? <p className="fl-page-lede">{description}</p> : null}
            {updatedAt ? <p className="fl-page-meta">Last updated: {updatedAt}</p> : null}
          </header>
          <div className="fl-page-panel">{children}</div>
        </div>
      </main>
    </FIUlinkSiteChrome>
  );
}

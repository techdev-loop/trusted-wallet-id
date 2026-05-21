import { useEffect, useState, type ReactNode } from "react";
import { Link, useLocation } from "react-router-dom";
import FIUlinkBrandMark from "./FIUlinkBrandMark";

export type FIUlinkNavKey = "overview" | "platform" | "compliance" | "faq" | "contact";

type FIUlinkSiteChromeProps = {
  children: ReactNode;
  navActive?: FIUlinkNavKey;
  navScrolled?: boolean;
};

export function FIUlinkUtilityBar() {
  return (
    <div className="fl-utility">
      <div className="fl-container">
        <div className="fl-utility-left">
          <span>FATF Travel Rule Compliant</span>
          <span>MAS Singapore Registered Entity</span>
          <span>SOC 2 Type II · ISO 27001:2022</span>
        </div>
        <div className="fl-utility-right">
          <Link to="/contact">Contact</Link>
          <Link to="/status">System status</Link>
        </div>
      </div>
    </div>
  );
}

export function FIUlinkNav({ active }: { active?: FIUlinkNavKey }) {
  const [scrolled, setScrolled] = useState(false);

  useEffect(() => {
    const onScroll = () => setScrolled(window.scrollY > 20);
    window.addEventListener("scroll", onScroll, { passive: true });
    onScroll();
    return () => window.removeEventListener("scroll", onScroll);
  }, []);

  const linkClass = (key: FIUlinkNavKey) => (active === key ? "active" : undefined);

  return (
    <nav className={`fl-nav ${scrolled ? "scrolled" : ""}`}>
      <div className="fl-container">
        <Link to="/" className="fl-brand">
          <FIUlinkBrandMark />
          FIUlink<span className="fl-brand-suffix">SG</span>
        </Link>
        <div className="fl-nav-links">
          <Link to="/" className={linkClass("overview")}>
            Overview
          </Link>
          <Link to="/#platform" className={linkClass("platform")}>
            Platform
          </Link>
          <Link to="/#compliance" className={linkClass("compliance")}>
            Compliance
          </Link>
          <Link to="/#faqs" className={linkClass("faq")}>
            FAQ
          </Link>
          <Link to="/contact" className={linkClass("contact")}>
            Contact
          </Link>
        </div>
        <div className="fl-nav-cta">
          <Link to="/auth" className="fl-btn fl-btn-secondary">
            Sign in
          </Link>
          <Link to="/auth?mode=signup" className="fl-btn fl-btn-primary">
            Request access <span className="fl-arrow">→</span>
          </Link>
        </div>
      </div>
    </nav>
  );
}

export function FIUlinkFooter() {
  return (
    <footer className="fl-footer">
      <div className="fl-container">
        <div className="fl-footer-top">
          <div className="fl-footer-brand">
            <div className="fl-brand">
              <FIUlinkBrandMark strokeLight="#D4B36A" strokeDark="#F4F0E6" />
              FIUlink
            </div>
            <p>
              The institutional registry connecting verified identity to on-chain activity. Built in Singapore for the
              world&apos;s regulated economy.
            </p>
          </div>
          <div className="fl-footer-col">
            <h4>Platform</h4>
            <ul>
              <li>
                <Link to="/#platform">Overview</Link>
              </li>
              <li>
                <Link to="/#platform">Architecture</Link>
              </li>
              <li>
                <Link to="/#platform">API &amp; SDK</Link>
              </li>
              <li>
                <Link to="/#platform">Security</Link>
              </li>
            </ul>
          </div>
          <div className="fl-footer-col">
            <h4>Compliance</h4>
            <ul>
              <li>
                <Link to="/#compliance">Frameworks</Link>
              </li>
              <li>
                <Link to="/#compliance">Certifications</Link>
              </li>
              <li>
                <Link to="/privacy">Privacy</Link>
              </li>
              <li>
                <Link to="/data-retention">Data retention</Link>
              </li>
            </ul>
          </div>
          <div className="fl-footer-col">
            <h4>Company</h4>
            <ul>
              <li>
                <Link to="/">About</Link>
              </li>
              <li>
                <Link to="/contact">Contact</Link>
              </li>
              <li>
                <Link to="/status">Status</Link>
              </li>
              <li>
                <Link to="/auth">Sign in</Link>
              </li>
            </ul>
          </div>
          <div className="fl-footer-col">
            <h4>Legal</h4>
            <ul>
              <li>
                <Link to="/terms">Terms of Service</Link>
              </li>
              <li>
                <Link to="/privacy">Privacy Policy</Link>
              </li>
              <li>
                <Link to="/data-retention">Data retention</Link>
              </li>
              <li>
                <Link to="/auth/admin">Admin access</Link>
              </li>
            </ul>
          </div>
        </div>
        <div className="fl-footer-bottom">
          <div>© 2021–{new Date().getFullYear()} FIUlink Pte. Ltd. · UEN 202112345R · Singapore</div>
          <div className="legal-links">
            <Link to="/terms">Terms</Link>
            <Link to="/privacy">Privacy</Link>
            <Link to="/#compliance">Compliance</Link>
          </div>
        </div>
      </div>
    </footer>
  );
}

/** Full site shell: utility bar, nav, content, footer */
export default function FIUlinkSiteChrome({ children, navActive }: FIUlinkSiteChromeProps) {
  const location = useLocation();
  const derivedActive: FIUlinkNavKey | undefined =
    navActive ??
    (location.pathname === "/contact"
      ? "contact"
      : location.pathname === "/privacy" || location.pathname === "/terms" || location.pathname === "/data-retention"
        ? "compliance"
        : location.pathname === "/status"
          ? "contact"
          : location.pathname.startsWith("/auth")
            ? undefined
            : undefined);

  return (
    <div className="fiulink-root">
      <FIUlinkUtilityBar />
      <FIUlinkNav active={derivedActive} />
      {children}
      <FIUlinkFooter />
    </div>
  );
}

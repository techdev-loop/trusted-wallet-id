import { useState, type MouseEvent } from "react";
import { Link, useLocation, useNavigate } from "react-router-dom";
import { FIULINK_SECTIONS, scrollToFiulinkSection } from "@/lib/fiulink-scroll";
import "@/styles/fiulink-landing.css";
import FIUlinkSiteChrome from "./FIUlinkSiteChrome";

export default function FIUlinkLandingPage() {
  const [openFaq, setOpenFaq] = useState(0);
  const location = useLocation();
  const navigate = useNavigate();

  const scrollToPlatform = (event: MouseEvent<HTMLAnchorElement>) => {
    event.preventDefault();
    const sectionId = FIULINK_SECTIONS.platform;
    if (location.pathname !== "/") {
      navigate({ pathname: "/", hash: sectionId });
      return;
    }
    if (location.hash !== `#${sectionId}`) {
      navigate({ pathname: "/", hash: sectionId });
    }
    scrollToFiulinkSection(sectionId);
  };

  const stats = [
    { num: "4.2M+", label: "Wallet records" },
    { num: "47", label: "Jurisdictions" },
    { num: "240+", label: "Institutional partners" },
    { num: "99.99%", label: "Uptime SLA" },
  ];

  const useCases = [
    {
      tag: "01 / VASPs",
      title: "Travel Rule, solved end-to-end.",
      body: "Send and receive FATF Recommendation 16 payloads with verified counterparty identity. IVMS 101.2023 compliant, sub-second resolution, supports TRP, TRISA and OpenVASP transports.",
    },
    {
      tag: "02 / Banks",
      title: "Bridge fiat rails to on-chain activity.",
      body: "Attribute incoming and outgoing crypto flows to the verified identity behind the wallet. Reduce false-positive SAR filings, integrate with Fenergo, Actimize, and your existing transaction monitoring stack.",
    },
    {
      tag: "03 / FIUs & Authorities",
      title: "Lawful access, audited every step.",
      body: "Issue authority requests with cryptographic chain-of-custody. Every disclosure carries a verifiable attestation. Supports Egmont Group secure exchange, MLAT workflows, and domestic supervisory protocols.",
    },
    {
      tag: "04 / Fintechs",
      title: "Onboard once. Reuse forever.",
      body: "Resolve a wallet to its underlying KYC bundle in a single API call. Stop redoing identity work that another regulated institution has already performed to the same standard.",
    },
  ];

  const steps = [
    {
      n: "01",
      t: "Verify",
      d: "A regulated institution completes KYC on a counterparty to FATF-aligned standards.",
    },
    {
      n: "02",
      t: "Attest",
      d: "The institution issues a cryptographically signed attestation referencing the verification.",
    },
    {
      n: "03",
      t: "Register",
      d: "The attestation is bound to one or more wallet addresses, controlled by proofs.",
    },
    {
      n: "04",
      t: "Resolve",
      d: "Any permitted institution can resolve an address to its underlying verified identity.",
    },
  ];

  const frameworks = [
    { code: "FATF R.16", name: "Travel Rule", region: "Global", status: "Native" },
    { code: "MAS PSN02", name: "Payment Services Notice", region: "Singapore", status: "Native" },
    { code: "EU MiCA", name: "Markets in Crypto-Assets", region: "European Union", status: "Native" },
    { code: "EU TFR", name: "Transfer of Funds Regulation", region: "European Union", status: "Native" },
    { code: "31 CFR §1010.410(f)", name: "FinCEN Travel Rule", region: "United States", status: "Native" },
    { code: "JFSA", name: "Payment Services Act", region: "Japan", status: "Native" },
    { code: "AUSTRAC", name: "AML/CTF Rules Pt 9.4", region: "Australia", status: "Native" },
    { code: "FCA", name: "Cryptoasset AML Regime", region: "United Kingdom", status: "Native" },
  ];

  const certs = [
    "ISO/IEC 27001:2022",
    "SOC 2 Type II",
    "ISO/IEC 27701:2019",
    "PDPA Singapore",
    "GDPR · UK GDPR",
    "NIST CSF 2.0",
  ];

  const faqs = [
    {
      q: "Is FIUlink a custodian or a transaction processor?",
      a: "Neither. FIUlink operates a registry of verified-identity attestations bound to wallet addresses. We do not custody assets, route value, or sit on any transaction path. We are an information layer between regulated institutions.",
    },
    {
      q: "How is personal data protected on-chain?",
      a: "No personal data is ever written on-chain. The registry stores pseudonymous identifiers and cryptographic commitments. Direct identifiers and KYC bundles remain inside permissioned data planes resolvable only by authorised, contracted institutional counterparties under PDPA and GDPR-aligned controls.",
    },
    {
      q: "Who can access an identity record?",
      a: "Access is bilateral and gated. Disclosure occurs only between two onboarded institutions with a valid legal basis — typically a Travel Rule transfer, a counterparty due-diligence event, or a lawful authority request. Every resolution is logged with a cryptographic audit trail.",
    },
    {
      q: "Which Travel Rule transports do you support?",
      a: "TRP, TRISA, OpenVASP, Sumsub, Notabene, and direct REST. The registry is transport-agnostic; institutions retain choice of messaging protocol while sharing the same identity-resolution substrate.",
    },
    {
      q: "Where is data hosted, and how do you handle cross-border transfers?",
      a: "Primary residency in Singapore (ap-southeast-1) and Ireland (eu-west-1). Cross-border transfers rely on EU Standard Contractual Clauses and the UK International Data Transfer Addendum, with supplementary measures including envelope encryption, pseudonymisation, and contractual access restrictions.",
    },
    {
      q: "How long does institutional onboarding take?",
      a: "Median: 11 business days. KYB and sanctions screening complete inside 5 days; technical integration with our SDKs and a sandbox tenant runs in parallel. Enterprise customers receive a named technical account manager throughout.",
    },
  ];

  return (
    <FIUlinkSiteChrome navActive="overview">
      <section className="fl-hero" id="top">
        <div className="fl-container">
          <div className="fl-eyebrow fl-fade-in">00 / The institutional identity layer</div>
          <h1 className="fl-fade-in d1">
            The registry that links <em>verified identity</em> to on-chain activity.
          </h1>
          <p className="fl-hero-lede fl-fade-in d2">
            FIUlink is the cross-jurisdictional registry connecting regulated institutions to the people and entities
            behind a wallet address. Built in Singapore for VASPs, banks, financial intelligence units, and fintechs
            operating under FATF, MAS, MiCA, and FinCEN regimes.
          </p>
          <div className="fl-hero-actions fl-fade-in d3">
            <Link to="/auth?mode=signup" className="fl-btn fl-btn-primary">
              Request institutional access <span className="fl-arrow">→</span>
            </Link>
            <a href={`#${FIULINK_SECTIONS.platform}`} className="fl-btn fl-btn-secondary" onClick={scrollToPlatform}>
              Explore the platform
            </a>
          </div>
          <div className="fl-hero-meta fl-fade-in d4">
            <div>
              Founded<strong>Singapore, 2021</strong>
            </div>
            <div>
              Entity<strong>FIUlink Pte. Ltd. · UEN 202112345R</strong>
            </div>
            <div>
              Offices<strong>SG · Dublin · Tokyo · Sydney · Toronto</strong>
            </div>
          </div>
        </div>
      </section>

      <section className="fl-stats">
        <div className="fl-container">
          <div className="fl-stats-grid">
            {stats.map((s, i) => (
              <div className="fl-stat" key={i}>
                <div className="fl-stat-num">{s.num}</div>
                <div className="fl-stat-label">{s.label}</div>
              </div>
            ))}
          </div>
        </div>
      </section>

      <section className="fl-section">
        <div className="fl-container">
          <div className="fl-explainer">
            <div className="fl-explainer-left">
              <div className="fl-eyebrow">01 / What it is</div>
              <h2>An information layer between regulated institutions — not a custodian, not a counterparty.</h2>
            </div>
            <div className="fl-explainer-right">
              <p>
                The crypto economy was built without the identity infrastructure that backs every other regulated
                financial market. FIUlink supplies that missing layer.
              </p>
              <p>
                We operate a permissioned registry in which <strong>regulated institutions attest to verified identities</strong>{" "}
                and bind those attestations to wallet addresses they control. Other onboarded institutions can resolve an
                address to its underlying identity, under bilateral consent and a cryptographic audit trail.
              </p>
              <p>
                No personal data is written on-chain. We do not custody assets. We do not sit on any value-transfer path.
                We exist so that compliance officers stop guessing.
              </p>
            </div>
          </div>
        </div>
      </section>

      <section className="fl-section fl-section-warm">
        <div className="fl-container">
          <div className="fl-section-head">
            <div className="fl-eyebrow">02 / How it works</div>
            <h2>
              Four steps. <em>Four parties.</em> One verified record.
            </h2>
          </div>
          <div className="fl-steps">
            {steps.map((s) => (
              <div className="fl-step" key={s.n}>
                <div className="fl-step-n">{s.n}</div>
                <div className="fl-step-t">{s.t}</div>
                <div className="fl-step-d">{s.d}</div>
              </div>
            ))}
          </div>
        </div>
      </section>

      <section className="fl-section">
        <div className="fl-container">
          <div className="fl-section-head">
            <div className="fl-eyebrow">03 / Built for</div>
            <h2>
              Four constituencies. <em>One source of truth.</em>
            </h2>
          </div>
          <div className="fl-usecases">
            {useCases.map((u, i) => (
              <div className="fl-usecase" key={i}>
                <div className="fl-usecase-tag">{u.tag}</div>
                <div className="fl-usecase-t">{u.title}</div>
                <div className="fl-usecase-d">{u.body}</div>
              </div>
            ))}
          </div>
        </div>
      </section>

      <section className="fl-section fl-section-ink" id="platform">
        <div className="fl-container">
          <div className="fl-section-head">
            <div className="fl-eyebrow on-ink">04 / Platform</div>
            <h2>
              Three planes. <em>One API surface.</em>
            </h2>
            <p>
              Resolve a wallet address to its underlying verified identity in a single, signed API call. SDKs in
              TypeScript, Python, Go, and Java; webhook delivery; sandbox tenant on every plan.
            </p>
          </div>
          <div className="fl-arch">
            <div className="fl-arch-text">
              <h3>Resolve. Attest. Disclose.</h3>
              <p>
                Three distinct data planes, separated cryptographically and by network segment. Direct identifiers never
                leave the institutional plane; on-chain references stay pseudonymous.
              </p>
              <ul>
                <li>
                  <span>plane.01</span>
                  <div>
                    <strong style={{ color: "var(--paper)" }}>Registry plane</strong>
                    <div style={{ opacity: 0.7, marginTop: 4 }}>
                      Pseudonymous identifiers, attestation hashes, wallet bindings
                    </div>
                  </div>
                </li>
                <li>
                  <span>plane.02</span>
                  <div>
                    <strong style={{ color: "var(--paper)" }}>Institutional plane</strong>
                    <div style={{ opacity: 0.7, marginTop: 4 }}>
                      KYC bundles, due-diligence files, encrypted at rest with HSM-backed keys
                    </div>
                  </div>
                </li>
                <li>
                  <span>plane.03</span>
                  <div>
                    <strong style={{ color: "var(--paper)" }}>Disclosure plane</strong>
                    <div style={{ opacity: 0.7, marginTop: 4 }}>
                      Bilateral resolution events, fully audited, MLAT-ready exports
                    </div>
                  </div>
                </li>
              </ul>
            </div>
            <div className="fl-code-card">
              <div className="fl-code-head">
                <span className="fl-code-dot" />
                <span className="fl-code-dot" />
                <span className="fl-code-dot" />
                <span className="fl-code-path">POST /v2/resolve</span>
              </div>
              <div className="fl-code-body">
                <span className="c-com">{"// Resolve a wallet address to its verified counterparty"}</span>
                {"\n"}
                <span className="c-key">curl</span> -X POST https://api.fiulink.com/v2/resolve {"\n"}
                {"  "}-H <span className="c-str">"Authorization: Bearer </span>
                <span className="c-tok">$FIULINK_TOKEN</span>
                <span className="c-str">"</span> {"\n"}
                {"  "}-H <span className="c-str">"Content-Type: application/json"</span> {"\n"}
                {"  "}-d <span className="c-str">'{"{"}"chain": "ethereum", "address": "0x742d..."{"}"}'</span>
                {"\n"}
                {"\n"}
                <span className="c-com">{"// 200 OK · 184ms"}</span>
                {"\n"}
                {"{"}
                {"\n"}
                {"  "}
                <span className="c-key">"id"</span>: <span className="c-str">"att_01HF8X..."</span>,{"\n"}
                {"  "}
                <span className="c-key">"verified"</span>: <span className="c-num">true</span>,{"\n"}
                {"  "}
                <span className="c-key">"counterparty"</span>: {"{"}
                {"\n"}
                {"    "}
                <span className="c-key">"type"</span>: <span className="c-str">"institution"</span>,{"\n"}
                {"    "}
                <span className="c-key">"category"</span>: <span className="c-str">"licensed_vasp"</span>,{"\n"}
                {"    "}
                <span className="c-key">"jurisdiction"</span>: <span className="c-str">"SG"</span>,{"\n"}
                {"    "}
                <span className="c-key">"risk_band"</span>: <span className="c-str">"low"</span>
                {"\n"}
                {"  "}
                {"}"},{"\n"}
                {"  "}
                <span className="c-key">"travel_rule"</span>: {"{"}{" "}
                <span className="c-key">"supported"</span>: <span className="c-num">true</span> {"}"},{"\n"}
                {"  "}
                <span className="c-key">"signed_by"</span>: <span className="c-str">"fiu-link-registry-prod-04"</span>
                {"\n"}
                {"}"}
              </div>
            </div>
          </div>
        </div>
      </section>

      <section className="fl-section fl-section-cool" id="compliance">
        <div className="fl-container">
          <div className="fl-section-head">
            <div className="fl-eyebrow">05 / Compliance</div>
            <h2>
              Native support for the <em>regimes that matter</em>.
            </h2>
            <p>
              Mapped to the substantive requirements of each framework, not the marketing summary. Every attestation is
              auditable against the original regulatory text.
            </p>
          </div>
          <table className="fl-table">
            <thead>
              <tr>
                <th style={{ width: "24%" }}>Reference</th>
                <th style={{ width: "36%" }}>Framework</th>
                <th style={{ width: "24%" }}>Region</th>
                <th style={{ width: "16%" }}>Coverage</th>
              </tr>
            </thead>
            <tbody>
              {frameworks.map((f, i) => (
                <tr key={i}>
                  <td>
                    <span className="code">{f.code}</span>
                  </td>
                  <td>
                    <span className="name">{f.name}</span>
                  </td>
                  <td>{f.region}</td>
                  <td>
                    <span className="status">{f.status}</span>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </section>

      <div className="fl-certs">
        <div className="fl-container">
          <div className="fl-certs-row">
            <div className="fl-certs-label">Independently audited</div>
            <div className="fl-certs-list">
              {certs.map((c, i) => (
                <span key={i}>{c}</span>
              ))}
            </div>
          </div>
        </div>
      </div>

      <section className="fl-section">
        <div className="fl-container">
          <div className="fl-quote">
            <div className="fl-eyebrow fl-quote-eyebrow">06 / In their words</div>
            <p className="fl-quote-text">
              &ldquo;FIUlink is the first piece of crypto infrastructure that <em>feels like correspondent banking</em>.
              Same legal posture, same audit discipline, same boring reliability — which is the highest compliment my
              team can offer.&rdquo;
            </p>
            <div className="fl-quote-attr">Chief Compliance Officer · Tier-1 APAC digital-asset exchange</div>
          </div>
        </div>
      </section>

      <section className="fl-section fl-section-warm" id="faqs">
        <div className="fl-container">
          <div className="fl-section-head fl-section-head-center">
            <div className="fl-eyebrow fl-eyebrow-center">07 / Common questions</div>
            <h2>
              The questions <em>everyone asks</em>.
            </h2>
          </div>
          <div className="fl-faqs">
            {faqs.map((f, i) => (
              <div key={i} className={`fl-faq ${openFaq === i ? "open" : ""}`}>
                <button type="button" onClick={() => setOpenFaq(openFaq === i ? -1 : i)} aria-expanded={openFaq === i}>
                  <span className="fl-faq-n">0{i + 1}</span>
                  <span className="fl-faq-q">{f.q}</span>
                  <svg className="fl-faq-icon" viewBox="0 0 16 16" fill="none" stroke="currentColor" strokeWidth="1.5">
                    <path d="M8 2v12M2 8h12" strokeLinecap="round" />
                  </svg>
                </button>
                <div className="fl-faq-body">
                  <p>{f.a}</p>
                </div>
              </div>
            ))}
          </div>
        </div>
      </section>

      <section className="fl-cta" id="contact">
        <div className="fl-container">
          <h2>
            Ready to integrate <em>verified identity</em>
            <br />
            into your compliance stack?
          </h2>
          <p>
            Institutional onboarding takes a median of 11 business days. Sandbox access on day one, named technical
            account manager throughout.
          </p>
          <div className="fl-cta-actions">
            <Link to="/auth?mode=signup" className="fl-btn fl-btn-primary-light">
              Request institutional access <span className="fl-arrow">→</span>
            </Link>
            <Link to="/contact" className="fl-btn fl-btn-ghost-light">
              Contact support
            </Link>
          </div>
        </div>
      </section>

    </FIUlinkSiteChrome>
  );
}

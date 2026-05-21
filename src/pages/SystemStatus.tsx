import { Link } from "react-router-dom";
import MarketingPageLayout from "@/components/MarketingPageLayout";

const services = [
  { name: "Registry & resolve API", status: "Operational", detail: "Identity resolution and attestation substrate" },
  { name: "Institutional plane", status: "Operational", detail: "KYC bundles and permissioned data planes" },
  { name: "Disclosure & audit", status: "Operational", detail: "Bilateral resolution events and audit trails" },
  { name: "Travel Rule transports", status: "Operational", detail: "TRP, TRISA, OpenVASP, and direct REST" },
];

const SystemStatus = () => (
  <MarketingPageLayout
    eyebrow="09 / Operations"
    title="System status"
    description="Current status of major FIUlink platform components. Informational — not a real-time incident feed."
    navActive="contact"
  >
    <div className="fl-status-banner">
      <span className="fl-status-dot" aria-hidden />
      <div>
        <strong>All systems operational</strong>
        <span>Target uptime SLA: 99.99%. Last checked: live page display.</span>
      </div>
    </div>

    <div className="fl-status-list">
      {services.map((s) => (
        <div className="fl-status-row" key={s.name}>
          <div>
            <h3>{s.name}</h3>
            <p>{s.detail}</p>
          </div>
          <span className="fl-status-pill">{s.status}</span>
        </div>
      ))}
    </div>

    <p style={{ marginTop: 24, fontSize: 13 }}>
      For urgent issues, use the <Link to="/contact">Contact</Link> page. Enterprise status subscriptions may be
      offered separately to onboarded institutions.
    </p>
  </MarketingPageLayout>
);

export default SystemStatus;

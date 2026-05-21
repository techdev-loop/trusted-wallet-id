import { useEffect, useState } from "react";
import { Link } from "react-router-dom";
import MarketingPageLayout from "@/components/MarketingPageLayout";
import { apiRequest } from "@/lib/api";

interface LegalNoticeResponse {
  dataRetentionPolicy: {
    retentionDays: number;
    statement: string;
  };
}

const DataRetention = () => {
  const [notice, setNotice] = useState<LegalNoticeResponse | null>(null);

  useEffect(() => {
    void (async () => {
      try {
        const response = await apiRequest<LegalNoticeResponse>("/legal/notices");
        setNotice(response);
      } catch {
        setNotice(null);
      }
    })();
  }, []);

  const days = notice?.dataRetentionPolicy.retentionDays;
  const statement = notice?.dataRetentionPolicy.statement;

  return (
    <MarketingPageLayout
      eyebrow="05 / Legal"
      title="Data retention"
      description="How long FIUlink retains registry, institutional, and disclosure plane data — and why."
      navActive="compliance"
    >
      {days != null ? (
        <div className="fl-callout">
          <strong>Configured retention window: </strong>
          <span className="fl-page-meta" style={{ display: "inline", margin: 0 }}>
            {days} days (live policy)
          </span>
        </div>
      ) : (
        <div className="fl-callout">
          Live retention parameters appear when connected to the deployment API. Principles below apply regardless.
        </div>
      )}

      {statement ? (
        <section>
          <h2>Policy statement</h2>
          <p style={{ whiteSpace: "pre-wrap" }}>{statement}</p>
        </section>
      ) : null}

      <section>
        <h2>Registry plane</h2>
        <p>
          Pseudonymous identifiers, attestation hashes, and wallet bindings are retained as long as needed to honour
          bilateral resolutions, audit obligations, and institutional contracts.
        </p>
      </section>
      <section>
        <h2>Institutional plane</h2>
        <p>
          KYC bundles and due-diligence files remain encrypted at rest. Retention aligns with AML/CTF requirements,
          dispute resolution, and the frameworks listed on our <Link to="/#compliance">Compliance</Link> overview.
        </p>
      </section>
      <section>
        <h2>Disclosure plane</h2>
        <p>
          Resolution events and authority-request exports may be kept longer where required for MLAT workflows, Egmont
          Group exchange, or domestic supervisory protocols. Every disclosure carries a verifiable audit trail.
        </p>
      </section>
      <section>
        <h2>Deletion</h2>
        <p>
          When retention periods end or applicable deletion rights are exercised, we delete or anonymize data consistent
          with technical and legal obligations. Contact us via the <Link to="/contact">Contact</Link> page for requests.
        </p>
      </section>
    </MarketingPageLayout>
  );
};

export default DataRetention;

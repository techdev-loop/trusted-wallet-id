import { Link } from "react-router-dom";
import MarketingPageLayout from "@/components/MarketingPageLayout";

const PrivacyPolicy = () => (
  <MarketingPageLayout
    eyebrow="05 / Legal"
    title="Privacy Policy"
    description="How FIUlink collects, uses, and protects information across registry, institutional, and disclosure planes."
    navActive="compliance"
    updatedAt="May 2026"
  >
    <section>
      <h2>Overview</h2>
      <p>
        FIUlink Pte. Ltd. operates a permissioned registry connecting verified identity to on-chain activity. This
        Privacy Policy describes how we handle personal information when institutions and users interact with our
        services, including identity verification, wallet binding, and bilateral resolution.
      </p>
    </section>
    <section>
      <h2>Information we collect</h2>
      <ul>
        <li>Institutional and user account identifiers, including email used for authentication.</li>
        <li>KYC bundles and due-diligence files within the institutional plane, encrypted at rest.</li>
        <li>Pseudonymous registry identifiers, attestation hashes, and wallet bindings on the registry plane.</li>
        <li>Disclosure and resolution event metadata within the disclosure plane, fully audited.</li>
        <li>Technical logs for security, fraud prevention, and service reliability.</li>
      </ul>
    </section>
    <section>
      <h2>On-chain commitment</h2>
      <p>
        No personal data is ever written on-chain. Direct identifiers remain inside permissioned data planes
        resolvable only by authorised, contracted institutional counterparties under PDPA and GDPR-aligned controls.
      </p>
    </section>
    <section>
      <h2>How we use information</h2>
      <p>
        We use information to operate the registry, support Travel Rule and counterparty due diligence, comply with law,
        enforce our terms, and improve security. We do not sell personal information.
      </p>
    </section>
    <section>
      <h2>Retention & cross-border transfers</h2>
      <p>
        Primary residency in Singapore (ap-southeast-1) and Ireland (eu-west-1). See our{" "}
        <Link to="/data-retention">Data Retention</Link> page. Cross-border transfers rely on EU Standard Contractual
        Clauses and supplementary measures including envelope encryption and pseudonymisation.
      </p>
    </section>
    <section>
      <h2>Your choices</h2>
      <p>
        Depending on your region, you may have rights to access, correct, or delete certain personal data. Contact us
        through the <Link to="/contact">Contact</Link> page for requests.
      </p>
    </section>
    <p style={{ fontSize: 12, marginTop: 8, paddingTop: 16, borderTop: "1px solid var(--line)" }}>
      Your use of FIUlink is also governed by our <Link to="/terms">Terms of Service</Link>.
    </p>
  </MarketingPageLayout>
);

export default PrivacyPolicy;

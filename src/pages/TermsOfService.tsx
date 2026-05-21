import { Link } from "react-router-dom";
import MarketingPageLayout from "@/components/MarketingPageLayout";

const TermsOfService = () => (
  <MarketingPageLayout
    eyebrow="05 / Legal"
    title="Terms of Service"
    description="Rules and conditions for institutions and users accessing the FIUlink registry."
    navActive="compliance"
    updatedAt="May 2026"
  >
    <section>
      <h2>Agreement</h2>
      <p>
        By requesting access, creating an account, or using FIUlink, you agree to these Terms of Service and our{" "}
        <Link to="/privacy">Privacy Policy</Link>. If you do not agree, do not use the service.
      </p>
    </section>
    <section>
      <h2>Service description</h2>
      <p>
        FIUlink provides an information layer between regulated institutions — a registry of verified-identity
        attestations bound to wallet addresses. We are not a custodian, transaction processor, or counterparty on any
        value-transfer path.
      </p>
    </section>
    <section>
      <h2>Institutional onboarding</h2>
      <p>
        Institutional access requires KYB, sanctions screening, and technical integration. Median onboarding is 11
        business days. Enterprise customers receive a named technical account manager throughout.
      </p>
    </section>
    <section>
      <h2>Accounts & security</h2>
      <p>
        You are responsible for credential confidentiality and activity under your account. Notify us promptly of
        unauthorised use. Admin and compliance roles are governed by capability-based access controls.
      </p>
    </section>
    <section>
      <h2>Prohibited use</h2>
      <p>
        You may not misuse the platform, attempt unauthorised access, interfere with other institutions, or use FIUlink
        to violate applicable laws. We may suspend access for violations.
      </p>
    </section>
    <section>
      <h2>Disclaimer</h2>
      <p>
        The service is provided &ldquo;as is&rdquo; to the extent permitted by law. FIUlink is operated by FIUlink Pte.
        Ltd. in Singapore unless otherwise stated in writing for a specific program.
      </p>
    </section>
    <section>
      <h2>Contact</h2>
      <p>
        For questions about these terms, use the <Link to="/contact">Contact</Link> page or email support channels listed
        there.
      </p>
    </section>
  </MarketingPageLayout>
);

export default TermsOfService;

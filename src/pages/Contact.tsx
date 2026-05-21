import { useState } from "react";
import { Link } from "react-router-dom";
import MarketingPageLayout from "@/components/MarketingPageLayout";
import { toast } from "sonner";

const SUPPORT_EMAIL =
  (import.meta.env.VITE_SUPPORT_EMAIL as string | undefined)?.trim() || "support@fiulink.com";

const Contact = () => {
  const [subject, setSubject] = useState("");
  const [body, setBody] = useState("");

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const sub = subject.trim() || "FIUlink institutional inquiry";
    const text = body.trim();
    if (!text) {
      toast.error("Please enter a message.");
      return;
    }
    const mailto = `mailto:${SUPPORT_EMAIL}?subject=${encodeURIComponent(sub)}&body=${encodeURIComponent(text)}`;
    window.location.href = mailto;
    toast.success("Opening your email client…");
  };

  return (
    <MarketingPageLayout
      eyebrow="08 / Contact"
      title="Singapore office & institutional support"
      description="Reach FIUlink for product questions, privacy requests, authority workflows, or technical integration."
      navActive="contact"
    >
      <div className="fl-callout">
        <p className="fl-page-meta" style={{ margin: "0 0 8px" }}>
          Singapore headquarters
        </p>
        <strong>FIUlink Pte. Ltd. · UEN 202112345R</strong>
        <p style={{ marginTop: 8 }}>
          Offices: SG · Dublin · Tokyo · Sydney · Toronto. For institutional onboarding, median completion is 11
          business days with sandbox access on day one.
        </p>
      </div>

      <div className="fl-callout">
        <p className="fl-page-meta" style={{ margin: "0 0 8px" }}>
          Email
        </p>
        <a href={`mailto:${SUPPORT_EMAIL}`}>{SUPPORT_EMAIL}</a>
      </div>

      <form onSubmit={handleSubmit} className="fl-form">
        <div className="fl-field">
          <label htmlFor="contact-subject">Subject</label>
          <input
            id="contact-subject"
            value={subject}
            onChange={(e) => setSubject(e.target.value)}
            placeholder="Travel Rule integration, KYB, technical API…"
            autoComplete="off"
          />
        </div>
        <div className="fl-field">
          <label htmlFor="contact-body">Message</label>
          <textarea
            id="contact-body"
            value={body}
            onChange={(e) => setBody(e.target.value)}
            placeholder="Describe your institution and request…"
          />
        </div>
        <button type="submit" className="fl-btn fl-btn-primary">
          Open in email app <span className="fl-arrow">→</span>
        </button>
        <p className="fl-form-note">
          This opens your default mail client. For urgent operational issues, see{" "}
          <Link to="/status">System status</Link>.
        </p>
      </form>
    </MarketingPageLayout>
  );
};

export default Contact;

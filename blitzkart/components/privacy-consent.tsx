import Link from "next/link";

export function PrivacyConsent({ id, notice }: { id: string; notice: string }) {
  return <div className="privacy-consent-block">
    <p className="privacy-form-notice"><strong>Privacy notice.</strong> {notice} Read the <Link href="/privacy">BlitzKart Privacy Policy</Link> for how requests are handled and how to ask about your data.</p>
    <label className="privacy-consent-check" htmlFor={id}>
      <input id={id} name="privacy_consent" type="checkbox" value="true" required />
      <span>I have read and understood the Privacy Notice and consent to BlitzKart processing the personal information I provided only to handle this request.</span>
    </label>
  </div>;
}

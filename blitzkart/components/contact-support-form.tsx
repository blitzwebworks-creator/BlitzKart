"use client";

import { useState, type FormEvent } from "react";
import { PrivacyConsent } from "@/components/privacy-consent";

type FormState = { type: "success" | "error"; message: string } | null;
type FormVariant = "contact" | "privacy";

export function ContactSupportForm({ variant = "contact" }: { variant?: FormVariant }) {
  const [state, setState] = useState<FormState>(null);
  const [submitting, setSubmitting] = useState(false);
  const isPrivacy = variant === "privacy";

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setSubmitting(true);
    setState(null);
    const form = event.currentTarget;
    const data = new FormData(form);
    try {
      const response = await fetch("/api/support", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(Object.fromEntries(data.entries())),
      });
      const body = await response.json() as { error?: string };
      if (!response.ok) {
        setState({ type: "error", message: body.error || "Your request could not be sent. Please try again." });
        return;
      }
      form.reset();
      setState({
        type: "success",
        message: isPrivacy
          ? "Your privacy request was sent to the BlitzKart support queue for review. This message does not mean your consent has already been withdrawn."
          : "Your message has been received. The support team will review it.",
      });
    } catch {
      setState({ type: "error", message: "Your request could not be sent. Check your connection and try again." });
    } finally {
      setSubmitting(false);
    }
  }

  return <form className={`panel contact-support-form${isPrivacy ? " privacy-request-form" : ""}`} onSubmit={submit}>
    <h2>{isPrivacy ? "Send a privacy request" : "Send a support request"}</h2>
    <p className="muted">{isPrivacy
      ? "Use this form to ask about your personal information or request withdrawal of consent. The team will review the request; sending it does not change a consent setting automatically."
      : "You can contact us without signing in. Include your order number in the message if your question is about an order."}</p>
    <input type="hidden" name="request_kind" value={isPrivacy ? "privacy_request" : "contact"}/>
    <div className="form-grid">
      <label className="field"><span>Your name</span><input name="name" autoComplete="name" required minLength={2} maxLength={100}/></label>
      <label className="field"><span>Email</span><input name="email" type="email" autoComplete="email" required maxLength={254}/></label>
      {!isPrivacy ? <label className="field"><span>Phone <small>Optional</small></span><input name="phone" type="tel" inputMode="tel" autoComplete="tel" maxLength={20}/></label> : null}
      {isPrivacy ? <label className="field"><span>What would you like us to review?</span><select name="privacy_topic" defaultValue="consent_withdrawal" required>
        <option value="consent_withdrawal">Request withdrawal of consent</option>
        <option value="data_access">Ask about my personal information</option>
        <option value="data_correction">Request a correction</option>
        <option value="data_erasure">Request erasure</option>
        <option value="privacy_grievance">Raise a privacy concern</option>
        <option value="other">Other privacy question</option>
      </select></label> : <label className="field"><span>Subject</span><input name="subject" required minLength={3} maxLength={120}/></label>}
      <label className="field" style={{ gridColumn: "1/-1" }}><span>{isPrivacy ? "Request details" : "How can we help?"}</span><textarea name="message" required minLength={10} maxLength={3000} rows={6} placeholder={isPrivacy ? "Tell us which consent or personal information request you mean. Do not include passwords, OTPs or payment credentials." : undefined}/></label>
    </div>
    <label className="contact-honeypot" aria-hidden="true">Leave this field empty<input name="website" tabIndex={-1} autoComplete="off"/></label>
    <PrivacyConsent id={isPrivacy ? "privacy-request-consent" : "contact-request-consent"} notice={isPrivacy
      ? "We collect your name, email address, selected privacy request and message so BlitzKart can verify, respond to and manage this request. These details are not used for marketing."
      : "We collect your name, email address, optional phone number, subject and message to respond to, process and manage this enquiry. These details are not used for marketing."}/>
    {state ? <p className={state.type === "success" ? "notice" : "error"} role={state.type === "success" ? "status" : "alert"}>{state.message}</p> : null}
    <button className="btn" type="submit" disabled={submitting}>{submitting ? "Sending…" : isPrivacy ? "Send privacy request" : "Send request"}</button>
  </form>;
}

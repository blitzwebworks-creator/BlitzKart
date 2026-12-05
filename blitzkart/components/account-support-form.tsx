"use client";

import { useState, type FormEvent } from "react";
import { PrivacyConsent } from "@/components/privacy-consent";

type CustomerOrder = { id: string; order_number: string };
type FormState = { type: "success" | "error"; message: string } | null;

export function AccountSupportForm({ orders }: { orders: CustomerOrder[] }) {
  const [state, setState] = useState<FormState>(null);
  const [submitting, setSubmitting] = useState(false);

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setSubmitting(true);
    setState(null);
    const form = event.currentTarget;
    try {
      const response = await fetch("/api/support", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ ...Object.fromEntries(new FormData(form).entries()), request_kind: "account_support" }),
      });
      const body = await response.json() as { error?: string };
      if (!response.ok) {
        setState({ type: "error", message: body.error || "Your request could not be sent. Please try again." });
        return;
      }
      form.reset();
      setState({ type: "success", message: "Your support request was sent and is linked to your account." });
    } catch {
      setState({ type: "error", message: "Your request could not be sent. Check your connection and try again." });
    } finally {
      setSubmitting(false);
    }
  }

  return <form className="account-card support-form" onSubmit={submit}>
    <input type="hidden" name="request_kind" value="account_support"/>
    <div className="account-card-heading"><div><h2>Contact support</h2><p>Your request stays connected to your account.</p></div></div>
    <label className="field"><span>Order <small>Optional</small></span><select name="order_id" defaultValue=""><option value="">General question</option>{orders.map((order) => <option key={order.id} value={order.id}>{order.order_number}</option>)}</select></label>
    <label className="field"><span>Subject</span><input name="subject" required minLength={3} maxLength={120}/></label>
    <label className="field"><span>Message</span><textarea name="message" required minLength={10} maxLength={3000} rows={6}/></label>
    <PrivacyConsent id="account-support-consent" notice="We use your account contact details, selected order (if any), subject and message to respond to and manage this support request. The details remain linked to your account and are not used for marketing."/>
    {state ? <p className={state.type === "success" ? "notice" : "error"} role={state.type === "success" ? "status" : "alert"}>{state.message}</p> : null}
    <button className="btn" type="submit" disabled={submitting}>{submitting ? "Sending…" : "Send support request"}</button>
  </form>;
}

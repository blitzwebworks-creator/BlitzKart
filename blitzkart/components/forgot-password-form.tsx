"use client";

import { useState } from "react";
import Link from "next/link";
import { ArrowLeft, LoaderCircle, Mail, ShieldCheck } from "lucide-react";
import { createSupabaseBrowserClient } from "@/lib/supabase/client";

function getRecoveryErrorMessage(error: unknown) {
  const value = typeof error === "object" && error !== null ? error as { code?: unknown; message?: unknown; status?: unknown } : {};
  const code = typeof value.code === "string" ? value.code.toLowerCase() : "";
  const detail = typeof value.message === "string" ? value.message.toLowerCase() : error instanceof Error ? error.message.toLowerCase() : "";
  const status = typeof value.status === "number" ? value.status : undefined;

  if (code.includes("redirect") || detail.includes("redirect") && (detail.includes("allow") || detail.includes("url"))) {
    return "The password reset address isn’t allowed in Supabase yet. Add https://www.blitzkart.store/reset-password under Authentication → URL Configuration → Redirect URLs.";
  }
  if (status === 429 || code.includes("rate_limit") || detail.includes("rate limit") || detail.includes("too many requests")) {
    return "Too many reset requests were made. Wait a few minutes, then try again.";
  }
  if (code === "unexpected_failure" || detail.includes("recovery email") || detail.includes("sending email") || detail.includes("smtp") || detail.includes("email service")) {
    return "Supabase couldn’t deliver the reset email. If this keeps happening, the site owner should check the Supabase email delivery settings. You can also contact BlitzKart support.";
  }
  if (detail.includes("public configuration is missing")) {
    return "Account recovery is not configured for this site yet. Please try again later or contact BlitzKart support.";
  }
  if (detail.includes("fetch") || detail.includes("network")) {
    return "We couldn’t reach the account service. Check your connection and try again.";
  }
  return "We couldn’t request a reset link right now. Check the address and try again shortly.";
}

export function ForgotPasswordForm() {
  const [email, setEmail] = useState("");
  const [busy, setBusy] = useState(false);
  const [sent, setSent] = useState(false);
  const [error, setError] = useState("");

  async function submit(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault(); setBusy(true); setError("");
    try {
      const supabase = createSupabaseBrowserClient();
      const recoveryOrigin = process.env.NODE_ENV === "production" ? "https://www.blitzkart.store" : window.location.origin;
      const recoveryUrl = new URL("/reset-password", recoveryOrigin).toString();
      const { error: requestError } = await supabase.auth.resetPasswordForEmail(email.trim(), { redirectTo: recoveryUrl });
      if (requestError) throw requestError;
      setSent(true);
    } catch (requestError) {
      setError(getRecoveryErrorMessage(requestError));
    } finally { setBusy(false); }
  }

  return <section className="form-card recovery-card">
    <span className="recovery-icon"><Mail size={23}/></span>
    <span className="section-kicker">ACCOUNT RECOVERY</span>
    <h1>Forgot your password?</h1>
    <p className="muted">Enter the email you use for BlitzKart. We’ll send a secure reset link if an account matches.</p>
    {sent ? <div className="notice recovery-alert" role="status"><ShieldCheck size={18}/><span>If an account exists for that email, a password reset link is on its way. Check your inbox and spam folder.</span></div> : <form onSubmit={submit}>
      {error ? <p className="error" role="alert">{error}</p> : null}
      <label className="field"><span>Email address</span><input type="email" autoComplete="email" value={email} onChange={(event) => setEmail(event.target.value)} required maxLength={254}/></label>
      <button className="btn recovery-submit" type="submit" disabled={busy}>{busy ? <LoaderCircle size={17} className="spin"/> : <Mail size={17}/>} {busy ? "Sending link…" : "Send reset link"}</button>
    </form>}
    <Link className="recovery-back-link" href="/login"><ArrowLeft size={16}/> Back to sign in</Link>
  </section>;
}

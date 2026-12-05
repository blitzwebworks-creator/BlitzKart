import type { Metadata } from "next";
import Image from "next/image";
import Link from "next/link";
import { AlertCircle, ArrowRight, Check } from "lucide-react";
import { resendConfirmationAction } from "@/lib/actions/auth";
import { createSupabaseServerClient } from "@/lib/supabase/server";

export const metadata: Metadata = {
  title: "Email confirmation",
  robots: { index: false, follow: false },
};

export default async function EmailVerifiedPage({ searchParams }: { searchParams: Promise<{ status?: string }> }) {
  const { status } = await searchParams;
  const supabase = await createSupabaseServerClient().catch(() => null);
  const { data: { user } = { user: null } } = supabase ? await supabase.auth.getUser() : { data: { user: null } };
  const isVerified = status === "success" && Boolean(user?.email_confirmed_at);

  return <section className="email-verification-page">
    <div className="email-verification-card">
      <Link href="/" className="email-verification-logo" aria-label="BlitzKart home">
        <Image src="/blitzkart-logo-transparent.png" alt="BlitzKart" width={2172} height={724} priority/>
      </Link>
      <span className={`email-verification-icon${isVerified ? " is-success" : " is-error"}`} aria-hidden="true">
        {isVerified ? <Check size={28} strokeWidth={3}/> : <AlertCircle size={27}/>}
      </span>
      <p className="email-verification-eyebrow">{isVerified ? "EMAIL CONFIRMATION COMPLETE" : "CONFIRMATION LINK ISSUE"}</p>
      <h1>{isVerified ? "Email Verified Successfully! ⚡" : "This link is invalid or expired"}</h1>
      <p className="email-verification-copy">{isVerified
        ? "Your BlitzKart account is now activated. You can sign in and start shopping."
        : "We couldn’t verify this email link. It may have already been used or expired. Return to sign in and request a fresh confirmation link if needed."}</p>
      <Link className="email-verification-button" href={isVerified ? "/login?message=Your+email+is+verified.+Sign+in+to+BlitzKart." : "/login"}>
        {isVerified ? "Go to Sign In" : "Back to Sign In"}<ArrowRight size={18} aria-hidden="true"/>
      </Link>
      {!isVerified ? <form className="email-verification-resend" action={resendConfirmationAction}>
        <label htmlFor="confirmation-resend-email">Request a fresh confirmation link</label>
        <input id="confirmation-resend-email" name="email" type="email" autoComplete="email" inputMode="email" maxLength={254} placeholder="Your email address" required/>
        <button type="submit">Resend confirmation email</button>
      </form> : null}
      <p className="email-verification-footnote">A Blitz of Convenience.</p>
    </div>
  </section>;
}

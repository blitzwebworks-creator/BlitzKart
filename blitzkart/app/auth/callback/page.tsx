import type { Metadata } from "next";
import Image from "next/image";
import Link from "next/link";
import { ArrowRight, MailCheck } from "lucide-react";
import { verifyEmailConfirmationAction } from "@/lib/actions/auth";
import { redirect } from "next/navigation";

export const metadata: Metadata = {
  title: "Confirm your email",
  robots: { index: false, follow: false },
  referrer: "no-referrer",
};

export default async function EmailConfirmationPage({ searchParams }: { searchParams: Promise<{ token_hash?: string; type?: string }> }) {
  const { token_hash: tokenHash, type } = await searchParams;
  if (!tokenHash || tokenHash.length > 512 || type !== "email") redirect("/auth/verified?status=invalid");

  return <section className="email-verification-page">
    <div className="email-verification-card">
      <Link href="/" className="email-verification-logo" aria-label="BlitzKart home">
        <Image src="/blitzkart-logo-transparent.png" alt="BlitzKart" width={2172} height={724} priority/>
      </Link>
      <span className="email-verification-icon is-success" aria-hidden="true"><MailCheck size={28}/></span>
      <p className="email-verification-eyebrow">ONE LAST STEP</p>
      <h1>Confirm your email</h1>
      <p className="email-verification-copy">Press the button below to verify your email address and activate your BlitzKart account.</p>
      <form className="email-confirmation-form" action={verifyEmailConfirmationAction}>
        <input type="hidden" name="token_hash" value={tokenHash}/>
        <button className="email-verification-button" type="submit">Confirm My Email<ArrowRight size={18} aria-hidden="true"/></button>
      </form>
      <p className="email-verification-footnote">A Blitz of Convenience.</p>
    </div>
  </section>;
}

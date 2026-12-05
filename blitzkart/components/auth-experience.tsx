"use client";

import { useState } from "react";
import Image from "next/image";
import Link from "next/link";
import { useFormStatus } from "react-dom";
import {
  Eye,
  EyeOff,
  LoaderCircle,
  LockKeyhole,
  Mail,
  MapPin,
  PackageCheck,
  ShieldCheck,
  UserRound,
  Zap,
} from "lucide-react";
import { loginAction, registerAction, resendConfirmationAction } from "@/lib/actions/auth";

type AuthTab = "signin" | "signup";

function AuthSubmitButton({ tab }: { tab: AuthTab }) {
  const { pending } = useFormStatus();
  const signingIn = tab === "signin";

  return <button className="auth-submit" type="submit" disabled={pending}>
    {pending ? <><LoaderCircle size={18} className="auth-spinner" aria-hidden="true"/>{signingIn ? "Signing in…" : "Creating account…"}</> : signingIn ? "Sign In" : "Create Account"}
  </button>;
}

export function AuthExperience({
  initialTab,
  error,
  message,
  next,
  showResend = false,
}: {
  initialTab: AuthTab;
  error?: string;
  message?: string;
  next?: string;
  showResend?: boolean;
}) {
  const [activeTab, setActiveTab] = useState<AuthTab>(initialTab);
  const [showPassword, setShowPassword] = useState(false);
  const [showConfirmPassword, setShowConfirmPassword] = useState(false);
  const nextPath = next || "/account";

  function selectTab(tab: AuthTab) {
    setActiveTab(tab);
    setShowPassword(false);
    setShowConfirmPassword(false);
    const url = new URL(window.location.href);
    url.pathname = tab === "signup" ? "/register" : "/login";
    url.searchParams.delete("error");
    url.searchParams.delete("message");
    if (nextPath !== "/account") url.searchParams.set("next", nextPath);
    else url.searchParams.delete("next");
    window.history.replaceState(null, "", `${url.pathname}${url.search}`);
  }

  return <div className="auth-experience">
    <section className="auth-brand-panel" aria-label="About BlitzKart">
      <div className="auth-partner-label"><span className="auth-partner-icon"><MapPin size={17}/></span><span>Your Delhi<br/>Shopping Partner</span></div>
      <div className="auth-brand-copy">
        <h1>A Blitz of <span>Convenience.</span></h1>
        <span className="auth-brand-underline" aria-hidden="true"/>
      </div>
      <div className="auth-brand-highlights">
        <div className="auth-feature"><span className="auth-feature-icon"><Zap size={24} fill="currentColor"/></span><span><strong>Same Day Delivery</strong><small>Fast delivery on serviceable Delhi PIN codes.</small></span></div>
        <div className="auth-feature"><span className="auth-feature-icon"><ShieldCheck size={24}/></span><span><strong>Secure &amp; Private</strong><small>Your account details stay protected.</small></span></div>
        <div className="auth-feature"><span className="auth-feature-icon"><PackageCheck size={24}/></span><span><strong>Wide Selection</strong><small>Stationery, games, gifts and more.</small></span></div>
      </div>
      <Image className="auth-package-art" src="/brand/about-shopping-bag-transparent.png" alt="BlitzKart yellow shopping bag with a lightning symbol" width={1462} height={1076} priority sizes="(max-width: 760px) 150px, 340px"/>
    </section>

    <section className="auth-form-side" aria-label="Customer account access">
      <div className="auth-card">
        <header className="auth-card-heading">
          <Link href="/" className="auth-logo-link" aria-label="BlitzKart home"><Image src="/blitzkart-logo-transparent.png" alt="BlitzKart" width={2172} height={724} priority sizes="(max-width: 760px) 220px, 310px"/></Link>
          <p>A Blitz of Convenience.</p>
        </header>

        <div className="auth-tabs" role="tablist" aria-label="Choose sign in or sign up" data-active={activeTab} onKeyDown={(event) => {
          if (event.key === "ArrowRight" || event.key === "ArrowLeft") {
            event.preventDefault();
            const nextTab = activeTab === "signin" ? "signup" : "signin";
            selectTab(nextTab);
            document.getElementById(nextTab === "signin" ? "auth-signin-tab" : "auth-signup-tab")?.focus();
          }
        }}>
          <button id="auth-signin-tab" role="tab" type="button" tabIndex={activeTab === "signin" ? 0 : -1} aria-selected={activeTab === "signin"} aria-controls="auth-form-panel" onClick={() => selectTab("signin")}>Sign In</button>
          <button id="auth-signup-tab" role="tab" type="button" tabIndex={activeTab === "signup" ? 0 : -1} aria-selected={activeTab === "signup"} aria-controls="auth-form-panel" onClick={() => selectTab("signup")}>Sign Up</button>
        </div>

        <div className="auth-panel-transition" key={activeTab} id="auth-form-panel" role="tabpanel" aria-labelledby={activeTab === "signin" ? "auth-signin-tab" : "auth-signup-tab"}>
          {activeTab === "signin" ? <form action={loginAction} className="auth-form">
            <input type="hidden" name="next" value={nextPath}/>
            {initialTab === "signin" && message ? <p className="auth-message" role="status">{message}</p> : null}
            {initialTab === "signin" && error ? <p className="auth-error" role="alert">{error}</p> : null}
            {initialTab === "signin" && showResend ? <div className="auth-resend-panel"><p>Need a fresh email confirmation link?</p><button type="submit" formAction={resendConfirmationAction} formNoValidate>Resend confirmation email</button></div> : null}
            <label className="auth-field" htmlFor="auth-signin-email"><span>Email Address</span><span className="auth-input-wrap"><Mail size={19} aria-hidden="true"/><input id="auth-signin-email" name="email" type="email" autoComplete="email" inputMode="email" maxLength={254} placeholder="Enter your email address" required/></span></label>
            <label className="auth-field" htmlFor="auth-signin-password"><span>Password</span><span className="auth-input-wrap"><LockKeyhole size={19} aria-hidden="true"/><input id="auth-signin-password" name="password" type={showPassword ? "text" : "password"} autoComplete="current-password" maxLength={128} placeholder="Enter your password" required/><button className="auth-password-toggle" type="button" aria-label={showPassword ? "Hide password" : "Show password"} aria-pressed={showPassword} onClick={() => setShowPassword((visible) => !visible)}>{showPassword ? <EyeOff size={19}/> : <Eye size={19}/>}</button></span></label>
            <div className="auth-forgot-row"><Link href="/forgot-password">Forgot Password?</Link></div>
            <AuthSubmitButton tab="signin"/>
            <p className="auth-switch-copy">New to BlitzKart? <button type="button" onClick={() => selectTab("signup")}>Create an Account</button></p>
            <p className="auth-signin-privacy">By signing in, your account is handled under the <Link href="/privacy">Privacy Policy</Link> and <Link href="/terms">Terms of Service</Link>.</p>
          </form> : <form action={registerAction} className="auth-form auth-signup-form">
            <input type="hidden" name="next" value={nextPath}/>
            {initialTab === "signup" && error ? <p className="auth-error" role="alert">{error}</p> : null}
            <label className="auth-field" htmlFor="auth-signup-name"><span>Full Name</span><span className="auth-input-wrap"><UserRound size={19} aria-hidden="true"/><input id="auth-signup-name" name="full_name" type="text" autoComplete="name" maxLength={100} placeholder="Enter your full name" required minLength={2}/></span></label>
            <label className="auth-field" htmlFor="auth-signup-email"><span>Email Address</span><span className="auth-input-wrap"><Mail size={19} aria-hidden="true"/><input id="auth-signup-email" name="email" type="email" autoComplete="email" inputMode="email" maxLength={254} placeholder="Enter your email address" required/></span></label>
            <label className="auth-field" htmlFor="auth-signup-password"><span>Password <small>At least 10 characters</small></span><span className="auth-input-wrap"><LockKeyhole size={19} aria-hidden="true"/><input id="auth-signup-password" name="password" type={showPassword ? "text" : "password"} autoComplete="new-password" minLength={10} maxLength={128} placeholder="Create a password" required/><button className="auth-password-toggle" type="button" aria-label={showPassword ? "Hide password" : "Show password"} aria-pressed={showPassword} onClick={() => setShowPassword((visible) => !visible)}>{showPassword ? <EyeOff size={19}/> : <Eye size={19}/>}</button></span></label>
            <label className="auth-field" htmlFor="auth-signup-confirm"><span>Confirm Password</span><span className="auth-input-wrap"><LockKeyhole size={19} aria-hidden="true"/><input id="auth-signup-confirm" name="confirm_password" type={showConfirmPassword ? "text" : "password"} autoComplete="new-password" minLength={10} maxLength={128} placeholder="Re-enter your password" required/><button className="auth-password-toggle" type="button" aria-label={showConfirmPassword ? "Hide confirmation password" : "Show confirmation password"} aria-pressed={showConfirmPassword} onClick={() => setShowConfirmPassword((visible) => !visible)}>{showConfirmPassword ? <EyeOff size={19}/> : <Eye size={19}/>}</button></span></label>

            <div className="auth-privacy-notice"><strong>Privacy notice</strong><p>We use your name and email to create and secure your account, manage orders, and send account or service updates. Your password is handled by BlitzKart’s sign-in provider. This does not sign you up for marketing.</p><p>You can request withdrawal where applicable through the <Link href="/privacy#privacy-requests">Privacy Policy privacy request form</Link>. Some account processing is needed to provide the service.</p></div>
            <label className="auth-consent-check" htmlFor="auth-privacy-consent"><input id="auth-privacy-consent" name="privacy_consent" type="checkbox" value="true" required/><span className="auth-checkbox-box" aria-hidden="true"><svg viewBox="0 0 20 20"><path d="m4 10 4 4 8-9"/></svg></span><span className="auth-consent-copy">I agree to the <Link href="/privacy">Privacy Policy</Link> and <Link href="/terms">Terms of Service</Link> and consent to BlitzKart processing my personal data under the Digital Personal Data Protection (DPDP) Act, 2023.</span></label>
            <AuthSubmitButton tab="signup"/>
            <p className="auth-switch-copy">Already have an account? <button type="button" onClick={() => selectTab("signin")}>Sign In</button></p>
          </form>}
        </div>
      </div>
    </section>
  </div>;
}

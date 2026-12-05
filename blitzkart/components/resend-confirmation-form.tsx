"use client";

import { useActionState } from "react";
import { resendConfirmationAction, type ResendConfirmationState } from "@/lib/actions/auth";

const initialResendConfirmationState: ResendConfirmationState = { status: "idle", message: "" };

export function InlineResendConfirmationButton() {
  const [state, action, pending] = useActionState(resendConfirmationAction, initialResendConfirmationState);

  return <div className="auth-resend-panel">
    <p>Need a fresh email confirmation link?</p>
    <button type="submit" formAction={action} formNoValidate disabled={pending}>
      {pending ? "Sending…" : "Resend confirmation email"}
    </button>
    {state.message ? <p className={state.status === "success" ? "auth-message" : "auth-error"} role={state.status === "success" ? "status" : "alert"}>{state.message}</p> : null}
  </div>;
}

export function ResendConfirmationForm() {
  const [state, action, pending] = useActionState(resendConfirmationAction, initialResendConfirmationState);

  return <form className="email-verification-resend" action={action}>
    <label htmlFor="confirmation-resend-email">Request a fresh confirmation link</label>
    <input id="confirmation-resend-email" name="email" type="email" autoComplete="email" inputMode="email" maxLength={254} placeholder="Your email address" required/>
    <button type="submit" disabled={pending}>{pending ? "Sending…" : "Resend confirmation email"}</button>
    {state.message ? <p className={state.status === "success" ? "auth-message" : "auth-error"} role={state.status === "success" ? "status" : "alert"}>{state.message}</p> : null}
  </form>;
}

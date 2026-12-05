import Link from "next/link";
import { ArrowRight, ShieldAlert, ShieldCheck } from "lucide-react";
import { redirect } from "next/navigation";
import { AccountLayout } from "@/components/account-layout";
import { ConfirmSubmitButton } from "@/components/confirm-submit-button";
import { PrivacyConsent } from "@/components/privacy-consent";
import { createCustomerRequestAction } from "@/lib/actions/admin";
import { getSupabaseUserSession } from "@/lib/supabase/session";
import { formatDateTime } from "@/lib/datetime";

type Query = { message?: string; error?: string };

export default async function AccountPrivacyPage({ searchParams }: { searchParams: Promise<Query> }) {
  const query = await searchParams;
  if (!process.env.NEXT_PUBLIC_SUPABASE_URL || !process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY) return <div className="wrap"><div className="notice">Privacy settings become available after Supabase is configured.</div></div>;
  const { supabase, user } = await getSupabaseUserSession();
  if (!user) redirect("/login?next=%2Faccount%2Fprivacy");
  const { data: requests, error: requestsError } = await supabase.from("customer_requests")
    .select("id,reason,details,status,created_at,processed_at")
    .eq("customer_id", user.id).eq("request_type", "account_deletion").is("deleted_at", null)
    .order("created_at", { ascending: false }).limit(20);
  const pending = (requests ?? []).find((request) => ["open", "in_progress", "approved"].includes(request.status));
  const previousRequests = (requests ?? []).filter((request) => request.id !== pending?.id);

  return <AccountLayout active="privacy"><div className="account-privacy-page">
    <header className="account-subpage-heading"><div><span className="section-kicker">ACCOUNT SETTINGS</span><h1>Privacy & data rights</h1><p>Manage your account information and privacy requests.</p></div><span className="account-heading-icon"><ShieldCheck size={20}/></span></header>
    {query.message ? <p className="notice account-message" role="status">{query.message}</p> : null}
    {query.error ? <p className="error account-message" role="alert">{query.error}</p> : null}
    <section className="account-card account-privacy-card"><div className="account-card-heading"><div><h2>Your information</h2><p>BlitzKart uses account details to provide shopping, delivery, payment updates and support.</p></div><ShieldCheck size={19}/></div><p>For details about information handling, sharing, retention and your choices, read the <Link href="/privacy">BlitzKart Privacy Policy <ArrowRight size={14}/></Link>.</p></section>
    <section className="account-card account-deletion-card"><span className="account-deletion-icon"><ShieldAlert size={20}/></span><div><span className="section-kicker">ACCOUNT CONTROL</span><h2>Request account deletion</h2><p>Send a deletion request for review by the BlitzKart team. Your account remains active while the request is reviewed. Some order, payment or legally required records may need to be retained.</p>
      {requestsError ? <p className="error">Your request status couldn’t be loaded. Please try again later.</p> : pending ? <div className="account-deletion-status"><strong>Request in review</strong><span className={`status status-${pending.status}`}>{pending.status.replaceAll("_", " ")}</span><small>Submitted {formatDateTime(pending.created_at)}</small>{pending.details ? <p>{pending.details}</p> : null}</div> : <form action={createCustomerRequestAction}><input type="hidden" name="request_type" value="account_deletion"/><input type="hidden" name="reason" value="Account deletion request"/><input type="hidden" name="order_id" value=""/><label className="field"><span>Message <small>Optional</small></span><textarea name="details" maxLength={2000} rows={3} placeholder="Add any context for your request"/></label><PrivacyConsent id="account-deletion-consent" notice="We use your account details and optional message to verify and review this account deletion request. Some order or payment records may need to be kept for a period that BlitzKart still needs to confirm; see the Privacy Policy."/><ConfirmSubmitButton className="btn btn-outline" message="Send an account deletion request to BlitzKart? Your account will remain active until the team reviews it.">Request account deletion</ConfirmSubmitButton></form>}
      {requestsError || !previousRequests.length ? null : <div className="account-deletion-history"><h3>Previous requests</h3>{previousRequests.map((request) => <article key={request.id}><span className={`status status-${request.status}`}>{request.status.replaceAll("_", " ")}</span><time>{formatDateTime(request.created_at)}</time>{request.reason ? <small>{request.reason}</small> : null}</article>)}</div>}
    </div></section>
    <p className="account-support-back"><Link href="/account">Back to my account <ArrowRight size={15}/></Link></p>
  </div></AccountLayout>;
}

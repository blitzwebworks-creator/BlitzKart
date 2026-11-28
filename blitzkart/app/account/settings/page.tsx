import Link from "next/link";
import { ArrowRight, ShieldCheck, UserRound } from "lucide-react";
import { redirect } from "next/navigation";
import { AccountLayout } from "@/components/account-layout";
import { ProfileEditor } from "@/components/profile-editor";
import { createSupabaseServerClient } from "@/lib/supabase/server";

type Query = { message?: string; error?: string };

export default async function AccountSettingsPage({ searchParams }: { searchParams: Promise<Query> }) {
  const query = await searchParams;
  if (!process.env.NEXT_PUBLIC_SUPABASE_URL || !process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY) return <div className="wrap"><h1 className="page-title">Account Settings</h1><div className="notice">Supabase is not configured.</div></div>;
  const supabase = await createSupabaseServerClient();
  const { data: { user } } = await supabase.auth.getUser();
  if (!user) redirect("/login?next=%2Faccount%2Fsettings");
  const { data: profile, error } = await supabase.from("profiles").select("full_name,phone,created_at").eq("id", user.id).maybeSingle();
  const fullName = profile?.full_name?.trim() || "";

  return <AccountLayout active="settings"><div className="account-settings-page">
    <header className="account-subpage-heading"><div><span className="section-kicker">YOUR PROFILE</span><h1>Account Settings</h1><p>Manage the contact details used for your BlitzKart orders.</p></div><span className="account-heading-icon"><UserRound size={20}/></span></header>
    {query.message ? <p className="notice account-message" role="status">{query.message}</p> : null}
    {query.error ? <p className="error account-message" role="alert">{query.error}</p> : null}
    {error ? <p className="error account-message" role="alert">Your profile couldn’t be loaded. Please refresh and try again.</p> : <section className="account-card account-settings-card">
      <div className="account-card-heading"><div><h2>Personal information</h2><p>Keep these details current for delivery updates.</p></div><UserRound size={19}/></div>
      <dl className="personal-information-list">
        <div><dt>Full name</dt><dd>{fullName || <span className="muted">Not provided</span>}</dd></div>
        <div><dt>Email</dt><dd>{user.email || <span className="muted">Not provided</span>}{user.email ? <span className={`verification-pill${user.email_confirmed_at ? " is-verified" : ""}`}>{user.email_confirmed_at ? "Verified" : "Not verified"}</span> : null}</dd></div>
        <div><dt>Mobile</dt><dd>{profile?.phone || <span className="muted">Not provided</span>}</dd></div>
      </dl>
      <ProfileEditor fullName={fullName} phone={profile?.phone || ""}/>
    </section>}
    <section className="account-card account-settings-privacy"><span className="account-action-icon"><ShieldCheck size={19}/></span><div><strong>Privacy & data rights</strong><p>Review your information or send an account deletion request.</p></div><Link className="btn btn-outline btn-small" href="/account/privacy">Manage <ArrowRight size={14}/></Link></section>
  </div></AccountLayout>;
}

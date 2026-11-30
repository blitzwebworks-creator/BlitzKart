import Link from "next/link";
import { Bell, ClipboardList, LifeBuoy, LogOut, MapPin, PackageCheck, ShieldCheck, Heart, Settings } from "lucide-react";
import { signOutAction } from "@/lib/actions/auth";
import { getSupabaseUserSession } from "@/lib/supabase/session";
import { ProfileEditor } from "@/components/profile-editor";

const links = [
  { id: "orders", label: "My Orders", href: "/account/orders", icon: ClipboardList },
  { id: "wishlist", label: "Wishlist", href: "/account/wishlist", icon: Heart },
  { id: "addresses", label: "Saved Addresses", href: "/account/addresses", icon: MapPin },
  { id: "settings", label: "Account Settings", href: "/account/settings", icon: Settings },
  { id: "support", label: "Help & Support", href: "/account/support", icon: LifeBuoy },
] as const;

const serviceLinks = [
  { id: "notifications", label: "Notifications", href: "/account/notifications", icon: Bell },
  { id: "requests", label: "Returns & requests", href: "/account/requests", icon: PackageCheck },
  { id: "privacy", label: "Privacy & deletion", href: "/account/privacy", icon: ShieldCheck },
] as const;

export type AccountSection = (typeof links)[number]["id"] | (typeof serviceLinks)[number]["id"] | "profile";

export type AccountIdentity = { fullName: string; phone: string; profileFullName: string; profilePhone: string };

export async function AccountLayout({ active, children, identity }: { active: AccountSection; children: React.ReactNode; identity?: AccountIdentity }) {
  const session = identity ? null : await getSupabaseUserSession();
  const supabase = session?.supabase ?? null;
  const user = session?.user ?? null;
  const { data: profile } = user && supabase
    ? await supabase.from("profiles").select("full_name,phone").eq("id", user.id).maybeSingle()
    : { data: null };
  const name = identity?.fullName || profile?.full_name?.trim() || user?.user_metadata?.full_name || user?.email || "BlitzKart customer";
  const phone = identity?.phone || profile?.phone || user?.user_metadata?.phone || "Add a mobile number";
  const profileFullName = identity?.profileFullName ?? profile?.full_name ?? user?.user_metadata?.full_name ?? "";
  const profilePhone = identity?.profilePhone ?? profile?.phone ?? user?.user_metadata?.phone ?? "";
  const initials = String(name).split(/[\s@.]+/).filter(Boolean).slice(0, 2).map((part: string) => part[0].toUpperCase()).join("") || "B";

  return <div className="wrap customer-account-layout">
    <aside className="customer-account-sidebar">
      <div className="customer-account-profile">
        <div className="account-avatar" aria-hidden="true">{initials}</div>
        <div className="customer-account-identity"><strong>{name}</strong><span>{phone}</span></div>
        <ProfileEditor fullName={profileFullName} phone={profilePhone}/>
      </div>
      <nav aria-label="Account navigation">{links.map(({ id, label, href, icon: Icon }) => <Link className={active === id ? "is-current" : ""} aria-current={active === id ? "page" : undefined} href={href} key={id}><Icon size={18}/><span>{label}</span></Link>)}</nav>
      <div className="account-service-links"><span className="account-nav-caption">More account services</span>{serviceLinks.map(({ id, label, href, icon: Icon }) => <Link className={active === id ? "is-current" : ""} aria-current={active === id ? "page" : undefined} href={href} key={id}><Icon size={17}/><span>{label}</span></Link>)}</div>
      <form action={signOutAction} className="account-signout"><button type="submit"><LogOut size={17}/><span>Log out</span></button></form>
    </aside>
    <section className="customer-account-content">{children}</section>
  </div>;
}

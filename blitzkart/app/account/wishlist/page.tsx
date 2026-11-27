import Link from "next/link";
import { ArrowRight, Heart } from "lucide-react";
import { redirect } from "next/navigation";
import { AccountLayout } from "@/components/account-layout";
import { createSupabaseServerClient } from "@/lib/supabase/server";

export default async function WishlistPage() {
  if (!process.env.NEXT_PUBLIC_SUPABASE_URL || !process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY) return <div className="wrap"><h1 className="page-title">Wishlist</h1><div className="notice">Supabase is not configured.</div></div>;
  const supabase = await createSupabaseServerClient();
  const { data: { user } } = await supabase.auth.getUser();
  if (!user) redirect("/login?next=%2Faccount%2Fwishlist");
  return <AccountLayout active="wishlist"><div className="account-wishlist-page">
    <header className="account-subpage-heading"><div><span className="section-kicker">YOUR BLITZKART ACCOUNT</span><h1>Wishlist</h1><p>Keep your favourite products close by.</p></div><span className="account-heading-icon"><Heart size={20}/></span></header>
    <section className="account-orders-empty"><span className="account-orders-empty-icon"><Heart size={23}/></span><h2>Wishlist isn’t available yet</h2><p>BlitzKart doesn’t have a saved-products feature yet. Browse the catalogue to find something you like.</p><Link className="btn" href="/products">Browse products <ArrowRight size={15}/></Link></section>
  </div></AccountLayout>;
}

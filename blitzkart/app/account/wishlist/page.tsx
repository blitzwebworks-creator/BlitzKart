import { Heart } from "lucide-react";
import { redirect } from "next/navigation";
import { AccountLayout } from "@/components/account-layout";
import { WishlistContent } from "@/components/wishlist-content";
import { createSupabaseServerClient } from "@/lib/supabase/server";
import type { Product } from "@/lib/types";

export default async function WishlistPage() {
  if (!process.env.NEXT_PUBLIC_SUPABASE_URL || !process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY) return <div className="wrap"><h1 className="page-title">Wishlist</h1><div className="notice">Supabase is not configured.</div></div>;
  const supabase = await createSupabaseServerClient();
  const { data: { user } } = await supabase.auth.getUser();
  if (!user) redirect("/login?next=%2Faccount%2Fwishlist");
  const { data, error } = await supabase.from("wishlist_items")
    .select("created_at,products(id,name,slug,description,specifications,sku,selling_price,original_price,is_featured,category_id,categories(name,slug),product_images(image_url,alt_text,position),inventory(quantity,reserved_quantity,low_stock_threshold))")
    .eq("customer_id", user.id).order("created_at", { ascending: false });
  const products = (data ?? []).flatMap((row: any) => {
    const product = Array.isArray(row.products) ? row.products[0] : row.products;
    return product ? [{ ...product, product_images: [...(product.product_images ?? [])].sort((a: any, b: any) => a.position - b.position) } as Product] : [];
  });
  return <AccountLayout active="wishlist"><div className="account-wishlist-page">
    <header className="account-subpage-heading"><div><span className="section-kicker">YOUR BLITZKART ACCOUNT</span><h1>Wishlist</h1><p>Keep your favourite products close by.</p></div><span className="account-heading-icon"><Heart size={20}/></span></header>
    <WishlistContent products={products} loadError={Boolean(error)}/>
  </div></AccountLayout>;
}

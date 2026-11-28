import { NextResponse } from "next/server";
import { createSupabaseAdminClient } from "@/lib/supabase/admin";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function GET(request: Request) {
  if (!process.env.SUPABASE_SERVICE_ROLE_KEY) {
    return NextResponse.json({ coupons: [], recommendations: [], error: "Cart suggestions are temporarily unavailable." }, { status: 503, headers: { "Cache-Control": "no-store" } });
  }
  try {
    const admin = createSupabaseAdminClient();
    const url = new URL(request.url);
    const exclude = (url.searchParams.get("exclude") ?? "").split(",").filter((id) => /^[0-9a-f-]{36}$/i.test(id)).slice(0, 50);
    const [couponResult, productResult] = await Promise.all([
      admin.from("coupons").select("code,discount_type,discount_value,minimum_order_value,usage_limit,usage_count,expires_at").eq("is_active", true).order("created_at", { ascending: false }).limit(12),
      admin.from("products").select("id,name,slug,description,sku,selling_price,original_price,is_featured,category_id,categories(name,slug),product_images(image_url,alt_text,position),inventory(quantity,reserved_quantity,low_stock_threshold)").eq("is_active", true).order("created_at", { ascending: false }).limit(24),
    ]);
    if (couponResult.error || productResult.error) {
      console.error("[BlitzKart] Cart suggestions could not be loaded", { couponCode: couponResult.error?.code, productCode: productResult.error?.code });
      return NextResponse.json({ coupons: [], recommendations: [], error: "Cart suggestions are temporarily unavailable." }, { status: 503, headers: { "Cache-Control": "no-store" } });
    }
    const now = Date.now();
    const coupons = (couponResult.data ?? []).filter((coupon) =>
      (!coupon.expires_at || new Date(coupon.expires_at).getTime() > now) &&
      (coupon.usage_limit === null || Number(coupon.usage_count) < Number(coupon.usage_limit))
    ).map(({ code, discount_type, discount_value, minimum_order_value }) => ({ code, discount_type, discount_value: Number(discount_value), minimum_order_value: Number(minimum_order_value) }));
    const recommendations = (productResult.data ?? []).filter((product: any) => {
      if (exclude.includes(product.id)) return false;
      const stock = Array.isArray(product.inventory) ? product.inventory[0] : product.inventory;
      return Boolean(stock && Number(stock.quantity) - Number(stock.reserved_quantity) > 0);
    }).slice(0, 4).map((product: any) => ({
      id: product.id,
      name: product.name,
      slug: product.slug,
      description: product.description,
      sku: product.sku,
      selling_price: Number(product.selling_price),
      original_price: product.original_price === null ? null : Number(product.original_price),
      is_featured: Boolean(product.is_featured),
      category_id: product.category_id,
      categories: product.categories,
      product_images: (product.product_images ?? []).sort((a: any, b: any) => a.position - b.position),
      inventory: Array.isArray(product.inventory) ? product.inventory[0] : product.inventory,
    }));
    return NextResponse.json({ coupons, recommendations }, { headers: { "Cache-Control": "no-store" } });
  } catch {
    return NextResponse.json({ coupons: [], recommendations: [], error: "Cart suggestions are temporarily unavailable." }, { status: 503, headers: { "Cache-Control": "no-store" } });
  }
}

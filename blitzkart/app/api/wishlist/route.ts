import { NextResponse } from "next/server";
import { z } from "zod";
import { createSupabaseServerClient } from "@/lib/supabase/server";

export const dynamic = "force-dynamic";
export const runtime = "nodejs";
const toggleSchema = z.object({ product_id: z.string().uuid(), action: z.enum(["add", "remove"]) });
const noStore = { "Cache-Control": "no-store" };

export async function GET() {
  try {
    const supabase = await createSupabaseServerClient();
    const { data: { user } } = await supabase.auth.getUser();
    if (!user) return NextResponse.json({ authenticated: false, productIds: [] }, { headers: noStore });
    const { data, error } = await supabase.from("wishlist_items").select("product_id").eq("customer_id", user.id).order("created_at", { ascending: false }).limit(500);
    if (error) {
      console.error("[BlitzKart] Wishlist could not be read", { code: error.code });
      return NextResponse.json({ error: "Wishlist is temporarily unavailable." }, { status: 503, headers: noStore });
    }
    return NextResponse.json({ authenticated: true, productIds: (data ?? []).map((item) => item.product_id) }, { headers: noStore });
  } catch {
    return NextResponse.json({ error: "Wishlist is temporarily unavailable." }, { status: 503, headers: noStore });
  }
}

export async function POST(request: Request) {
  try {
    const input = toggleSchema.parse(await request.json());
    const supabase = await createSupabaseServerClient();
    const { data: { user } } = await supabase.auth.getUser();
    if (!user) return NextResponse.json({ error: "Sign in to save products." }, { status: 401, headers: noStore });

    if (input.action === "add") {
      const { data: product, error: productError } = await supabase.from("products").select("id").eq("id", input.product_id).eq("is_active", true).maybeSingle();
      if (productError) return NextResponse.json({ error: "Product could not be checked." }, { status: 503, headers: noStore });
      if (!product) return NextResponse.json({ error: "This product is no longer available." }, { status: 404, headers: noStore });
      const { error } = await supabase.from("wishlist_items").upsert({ customer_id: user.id, product_id: input.product_id }, { onConflict: "customer_id,product_id", ignoreDuplicates: true });
      if (error) {
        console.error("[BlitzKart] Wishlist item could not be saved", { code: error.code });
        return NextResponse.json({ error: "Wishlist is temporarily unavailable." }, { status: 503, headers: noStore });
      }
      return NextResponse.json({ saved: true, productId: input.product_id }, { headers: noStore });
    }

    const { error } = await supabase.from("wishlist_items").delete().eq("customer_id", user.id).eq("product_id", input.product_id);
    if (error) {
      console.error("[BlitzKart] Wishlist item could not be removed", { code: error.code });
      return NextResponse.json({ error: "Wishlist is temporarily unavailable." }, { status: 503, headers: noStore });
    }
    return NextResponse.json({ saved: false, productId: input.product_id }, { headers: noStore });
  } catch (error) {
    const invalid = error instanceof z.ZodError;
    return NextResponse.json({ error: invalid ? "Invalid product reference." : "Wishlist could not be updated." }, { status: invalid ? 400 : 500, headers: noStore });
  }
}

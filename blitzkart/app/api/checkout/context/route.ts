import { NextResponse } from "next/server";
import { createSupabaseServerClient } from "@/lib/supabase/server";

export const dynamic = "force-dynamic";
export const runtime = "nodejs";
const noStore = { "Cache-Control": "no-store" };

export async function GET() {
  try {
    const supabase = await createSupabaseServerClient();
    const { data: { user } } = await supabase.auth.getUser();
    if (!user) return NextResponse.json({ authenticated: false }, { status: 401, headers: noStore });

    const [profileResult, addressResult] = await Promise.all([
      supabase.from("profiles").select("full_name,phone").eq("id", user.id).maybeSingle(),
      supabase.from("addresses").select("id,recipient_name,phone,address_line1,address_line2,locality,city,state,postal_code,landmark,is_default").eq("customer_id", user.id).order("is_default", { ascending: false }).order("created_at", { ascending: false }),
    ]);
    const enabledProviders = process.env.RAZORPAY_KEY_ID && process.env.RAZORPAY_KEY_SECRET && process.env.RAZORPAY_WEBHOOK_SECRET ? ["razorpay"] : [];
    const razorpaySetupHint = !process.env.RAZORPAY_KEY_ID || !process.env.RAZORPAY_KEY_SECRET
      ? "Add the Razorpay key ID and secret in Vercel to enable."
      : !process.env.RAZORPAY_WEBHOOK_SECRET
        ? "Add the Razorpay webhook secret in Vercel to enable reliable payment updates."
        : "Razorpay is temporarily unavailable.";

    return NextResponse.json({
      authenticated: true,
      email: user.email ?? "",
      fullName: profileResult.data?.full_name || String(user.user_metadata?.full_name ?? ""),
      phone: profileResult.data?.phone ?? "",
      addresses: addressResult.data ?? [],
      addressLoadError: Boolean(addressResult.error),
      enabledProviders,
      razorpaySetupHint: enabledProviders.length ? "" : razorpaySetupHint,
    }, { headers: noStore });
  } catch {
    return NextResponse.json({ error: "Secure checkout could not be prepared. Please try again." }, { status: 503, headers: noStore });
  }
}

import { createHmac } from "node:crypto";
import { after, NextResponse } from "next/server";
import { z } from "zod";
import { normalizeIndianMobile } from "@/lib/india";
import { PRIVACY_NOTICE_VERSION } from "@/lib/privacy";
import { createSupabaseServerClient } from "@/lib/supabase/server";
import { createSupabaseAdminClient } from "@/lib/supabase/admin";
import { sendAdminPush } from "@/lib/web-push";

export const runtime = "nodejs";

const schema = z.object({
  name: z.string().trim().min(2).max(100).optional(),
  email: z.string().trim().email().max(254).optional(),
  phone: z.string().trim().max(20).optional().default(""),
  subject: z.string().trim().min(3).max(120).optional(),
  message: z.string().trim().min(10).max(3000),
  website: z.string().max(200).optional().default(""),
  request_kind: z.enum(["contact", "privacy_request", "account_support"]).default("contact"),
  privacy_topic: z.enum(["consent_withdrawal", "data_access", "data_correction", "data_erasure", "privacy_grievance", "other"]).optional(),
  order_id: z.string().trim().max(64).optional().default(""),
  privacy_consent: z.literal("true"),
});

const privacyTopics = {
  consent_withdrawal: "Request to withdraw consent",
  data_access: "Question about personal information",
  data_correction: "Request to correct personal information",
  data_erasure: "Request to erase personal information",
  privacy_grievance: "Privacy concern",
  other: "Other privacy question",
} as const;

export async function POST(request: Request) {
  if (Number(request.headers.get("content-length") || 0) > 20000) return NextResponse.json({ error: "The message is too large." }, { status: 413 });
  const requestOrigin = request.headers.get("origin");
  let expectedOrigin: string;
  try { expectedOrigin = new URL(request.url).origin; }
  catch { return NextResponse.json({ error: "Support is not available right now." }, { status: 503 }); }
  if (requestOrigin && requestOrigin !== expectedOrigin) return NextResponse.json({ error: "This request could not be accepted." }, { status: 403 });

  try {
    const rawInput = await request.json() as Record<string, unknown>;
    if (rawInput.privacy_consent !== "true") return NextResponse.json({ error: "Please read the Privacy Notice and check the consent box before sending." }, { status: 400 });
    const input = schema.parse(rawInput);
    if (input.website) return NextResponse.json({ received: true }, { headers: { "Cache-Control": "no-store" } });
    if (!process.env.NEXT_PUBLIC_SUPABASE_URL || !process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY || !process.env.SUPABASE_SERVICE_ROLE_KEY) {
      return NextResponse.json({ error: "Support messaging is not configured yet." }, { status: 503 });
    }

    const supabase = await createSupabaseServerClient();
    const { data: { user } } = await supabase.auth.getUser();
    if (input.request_kind === "account_support" && !user) return NextResponse.json({ error: "Sign in to send an account support request." }, { status: 401 });
    if (input.request_kind === "account_support" && user && !user.email_confirmed_at) return NextResponse.json({ error: "Confirm your email before sending an account support request." }, { status: 403, headers: { "Cache-Control": "no-store" } });
    if (input.order_id && input.request_kind !== "account_support") return NextResponse.json({ error: "Choose an order from your signed-in account support form." }, { status: 400 });
    if (input.order_id && !/^[0-9a-f-]{36}$/i.test(input.order_id)) return NextResponse.json({ error: "Choose a valid order." }, { status: 400 });

    let name = input.name?.trim() ?? "";
    let email = input.email?.trim().toLowerCase() ?? "";
    let phone: string | null = null;
    if (input.request_kind === "account_support" && user) {
      const { data: profile } = await supabase.from("profiles").select("full_name,phone").eq("id", user.id).maybeSingle();
      name = profile?.full_name?.trim() || String(user.user_metadata?.full_name || "").trim() || "Customer";
      email = (user.email || "").trim().toLowerCase();
      phone = profile?.phone ? normalizeIndianMobile(profile.phone) : null;
      if (!email) return NextResponse.json({ error: "Your account does not have an email address for support to reply to." }, { status: 400 });
      if (input.order_id) {
        const { data: ownedOrder, error: orderError } = await supabase.from("orders").select("id").eq("id", input.order_id).eq("customer_id", user.id).maybeSingle();
        if (orderError || !ownedOrder) return NextResponse.json({ error: "Choose one of your own orders or send a general request." }, { status: 400 });
      }
    } else {
      if (name.length < 2 || name.length > 100 || !email || email.length > 254) return NextResponse.json({ error: "Enter your name and a valid email address." }, { status: 400 });
      if (input.phone) {
        phone = normalizeIndianMobile(input.phone);
        if (!phone) return NextResponse.json({ error: "Enter a valid Indian mobile number or leave the phone field blank." }, { status: 400 });
      }
    }

    const subject = input.request_kind === "privacy_request"
      ? `Privacy request: ${privacyTopics[input.privacy_topic ?? "consent_withdrawal"]}`
      : input.subject?.trim() ?? "";
    if (subject.length < 3 || subject.length > 120) return NextResponse.json({ error: "Enter a subject of 3 to 120 characters." }, { status: 400 });
    const purpose = input.request_kind === "privacy_request" ? "privacy_request" : input.request_kind === "account_support" ? "account_support" : "public_contact";

    const admin = createSupabaseAdminClient();
    const forwarded = request.headers.get("x-forwarded-for");
    const ip = request.headers.get("x-real-ip") || forwarded?.split(",").at(-1)?.trim() || "unknown";
    const rateKey = createHmac("sha256", process.env.SUPABASE_SERVICE_ROLE_KEY).update(ip).digest("hex");
    const { data: requestId, error } = await admin.rpc("submit_support_request_with_consent", {
      p_rate_key: rateKey,
      p_customer_id: user?.id ?? null,
      p_order_id: input.order_id || null,
      p_contact_name: name,
      p_contact_email: email,
      p_contact_phone: phone,
      p_subject: subject,
      p_message: input.message.trim(),
      p_privacy_notice_version: PRIVACY_NOTICE_VERSION,
      p_privacy_consent_purpose: purpose,
    });
    if (error) return NextResponse.json({ error: "Your request could not be saved. Please try again later." }, { status: 503 });
    if (!requestId) return NextResponse.json({ error: "Too many support requests were sent from this connection. Please try again later." }, { status: 429 });
    after(() => sendAdminPush({ title: input.request_kind === "privacy_request" ? "New privacy request" : "New support request", body: "A customer sent a request. Open the support queue to review it.", url: "/admin/support", tag: `support-${requestId}` }));
    return NextResponse.json({ received: true }, { status: 201, headers: { "Cache-Control": "no-store" } });
  } catch (error) {
    if (error instanceof z.ZodError) return NextResponse.json({ error: "Check the contact details, request type and message, then try again." }, { status: 400 });
    return NextResponse.json({ error: "Your request could not be sent. Please try again later." }, { status: 400 });
  }
}

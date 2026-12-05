import { NextRequest, NextResponse } from "next/server";
import { createSupabaseServerClient } from "@/lib/supabase/server";

function redirectResult(request: NextRequest, status: "success" | "invalid") {
  const destination = new URL(`/auth/verified?status=${status}`, request.url);
  const response = NextResponse.redirect(destination);
  response.headers.set("Cache-Control", "no-store, max-age=0");
  response.headers.set("Referrer-Policy", "no-referrer");
  return response;
}

export async function GET(request: NextRequest) {
  const tokenHash = request.nextUrl.searchParams.get("token_hash");
  const type = request.nextUrl.searchParams.get("type");

  if (!tokenHash || tokenHash.length > 512 || type !== "email") {
    return redirectResult(request, "invalid");
  }

  try {
    const supabase = await createSupabaseServerClient();
    const { data, error } = await supabase.auth.verifyOtp({ token_hash: tokenHash, type: "email" });
    if (error || !data.user?.email_confirmed_at || !data.session) {
      return redirectResult(request, "invalid");
    }
    return redirectResult(request, "success");
  } catch {
    return redirectResult(request, "invalid");
  }
}

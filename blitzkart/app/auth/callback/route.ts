import { NextRequest, NextResponse } from "next/server";
import { createSupabaseServerClient } from "@/lib/supabase/server";

function callbackRedirect(request: NextRequest, status: "success" | "invalid") {
  const destination = new URL(`/auth/verified?status=${status}`, request.url);
  const response = NextResponse.redirect(destination);
  response.headers.set("Cache-Control", "no-store, max-age=0");
  response.headers.set("Referrer-Policy", "no-referrer");
  return response;
}

export async function GET(request: NextRequest) {
  const code = request.nextUrl.searchParams.get("code");
  if (!code || code.length > 2048) return callbackRedirect(request, "invalid");

  try {
    const supabase = await createSupabaseServerClient();
    const { data, error } = await supabase.auth.exchangeCodeForSession(code);
    if (error || !data.session || !data.user?.email_confirmed_at) {
      if (!error && data.session) await supabase.auth.signOut({ scope: "local" });
      return callbackRedirect(request, "invalid");
    }

    // The one-use PKCE code is exchanged server-side; it is never rendered into the page.
    return callbackRedirect(request, "success");
  } catch {
    // Invalid, expired, reused codes, or missing PKCE cookies all arrive at the same safe state.
    return callbackRedirect(request, "invalid");
  }
}

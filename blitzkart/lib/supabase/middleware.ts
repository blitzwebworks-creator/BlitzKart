import { createServerClient, type SetAllCookies } from "@supabase/ssr";
import { NextResponse, type NextRequest } from "next/server";

export async function refreshSession(request: NextRequest) {
  let response = NextResponse.next({ request });
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const key = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY;
  if (!url || !key) return response;
  const supabase = createServerClient(url, key, {
    auth: { flowType: "pkce" },
    cookieOptions: process.env.NODE_ENV === "production"
      ? { domain: ".blitzkart.store", path: "/", secure: true, sameSite: "lax" }
      : undefined,
    cookies: {
      getAll: () => request.cookies.getAll(),
      setAll: (values: Parameters<SetAllCookies>[0]) => {
        values.forEach(({ name, value }) => request.cookies.set(name, value));
        response = NextResponse.next({ request });
        values.forEach(({ name, value, options }) => response.cookies.set(name, value, options));
      },
    },
  });
  const { data: { user } } = await supabase.auth.getUser();
  const pathname = request.nextUrl.pathname;
  const isProtectedCustomerPage = pathname.startsWith("/account") || pathname.startsWith("/checkout") || pathname.startsWith("/admin");
  const protectedCustomerApiPrefixes = [
    "/api/account",
    "/api/admin",
    "/api/checkout",
    "/api/payments",
    "/api/push/subscribe",
    "/api/wishlist",
  ];
  const isProtectedCustomerApi = pathname === "/api/cart" || protectedCustomerApiPrefixes.some((prefix) => pathname === prefix || pathname.startsWith(`${prefix}/`));
  if (user && !user.email_confirmed_at && (isProtectedCustomerPage || isProtectedCustomerApi)) {
    if (isProtectedCustomerApi) {
      return NextResponse.json({ error: "Confirm your email before using customer account features." }, { status: 403, headers: { "Cache-Control": "no-store" } });
    }
    const loginUrl = new URL("/login", request.url);
    loginUrl.searchParams.set("error", "Confirm your email before using customer account features.");
    loginUrl.searchParams.set("next", `${pathname}${request.nextUrl.search}`);
    return NextResponse.redirect(loginUrl);
  }
  if (user && (pathname.startsWith("/account") || pathname.startsWith("/checkout") || pathname.startsWith("/admin"))) {
    const { data: profile } = await supabase.from("profiles").select("account_status").eq("id",user.id).maybeSingle();
    if (!profile || profile.account_status !== "active") return NextResponse.redirect(new URL("/login?error=Account+is+disabled",request.url));
  }
  if (pathname === "/auth/callback") {
    response.headers.set("Cache-Control", "no-store, max-age=0");
    response.headers.set("Referrer-Policy", "no-referrer");
  }
  return response;
}

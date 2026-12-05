import { createServerClient, type SetAllCookies } from "@supabase/ssr";
import { cookies } from "next/headers";

export async function createSupabaseServerClient() {
  const cookieStore = await cookies();
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const key = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY;
  if (!url || !key) throw new Error("Supabase is not configured. Set the public Supabase URL and anon key.");

  return createServerClient(url, key, {
    auth: { flowType: "pkce" },
    cookieOptions: process.env.NODE_ENV === "production"
      ? { domain: ".blitzkart.store", path: "/", secure: true, sameSite: "lax" }
      : undefined,
    cookies: {
      getAll: () => cookieStore.getAll(),
      setAll: (values: Parameters<SetAllCookies>[0]) => {
        try { values.forEach(({ name, value, options }) => cookieStore.set(name, value, options)); }
        catch { /* Server components cannot write cookies; middleware refreshes the session. */ }
      },
    },
  });
}

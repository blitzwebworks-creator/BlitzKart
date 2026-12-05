import { cache } from "react";
import { createSupabaseServerClient } from "@/lib/supabase/server";

/** Reuse the authenticated Supabase request within one server render. */
export const getSupabaseUserSession = cache(async () => {
  const supabase = await createSupabaseServerClient();
  const { data: { user } } = await supabase.auth.getUser();
  return { supabase, user };
});

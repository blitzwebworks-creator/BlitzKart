"use server";
import { redirect } from "next/navigation";
import { revalidatePath } from "next/cache";
import { createSupabaseServerClient } from "@/lib/supabase/server";
import { DELHI_STATE, isDelhiState, isNewDelhiCity, NEW_DELHI_CITY, normalizeIndianMobile } from "@/lib/india";

function safeNext(value: FormDataEntryValue | null) {
  const path = String(value ?? "/account");
  if (!path.startsWith("/") || path.startsWith("//") || path.includes("\\") || /[\r\n]/.test(path)) return "/account";
  try {
    const target = new URL(path, "https://blitzkart.invalid");
    return target.origin === "https://blitzkart.invalid" ? `${target.pathname}${target.search}${target.hash}` : "/account";
  } catch {
    return "/account";
  }
}

function validEmail(value: string) {
  return value.length <= 254 && /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(value);
}

function emailConfirmationRedirectUrl() {
  if (process.env.NODE_ENV === "production") return "https://blitzkart.store/auth/callback";
  const configuredSiteUrl = process.env.NEXT_PUBLIC_SITE_URL || "http://localhost:3000";
  try {
    const siteUrl = new URL(configuredSiteUrl);
    if (siteUrl.protocol !== "https:" && siteUrl.protocol !== "http:") throw new Error("Unsupported site URL protocol");
    return new URL("/auth/callback", siteUrl).toString();
  } catch {
    return "http://localhost:3000/auth/callback";
  }
}

export async function loginAction(formData: FormData) {
  const email = String(formData.get("email") ?? "").trim().toLowerCase(); const password = String(formData.get("password") ?? ""); const next = safeNext(formData.get("next"));
  if (!validEmail(email) || !password) redirect(`/login?error=${encodeURIComponent("Enter a valid email address and password.")}&next=${encodeURIComponent(next)}`);
  const supabase = await createSupabaseServerClient(); const { data, error } = await supabase.auth.signInWithPassword({ email, password });
  if (error) {
    const needsConfirmation = error.code === "email_not_confirmed" || error.message.toLowerCase().includes("email not confirmed");
    // A failed sign-in must never leave a provisional local session behind.
    if (needsConfirmation) await supabase.auth.signOut({ scope: "local" }).catch(() => undefined);
    const message = needsConfirmation
      ? "Confirm your email using the link we sent before signing in. If it expired, request a new confirmation email."
      : "We couldn’t sign you in. Check your email and password, or reset your password.";
    redirect(`/login?error=${encodeURIComponent(message)}${needsConfirmation ? "&resend=1" : ""}&next=${encodeURIComponent(next)}`);
  }
  if (!data.user?.email_confirmed_at) {
    await supabase.auth.signOut({ scope: "local" });
    redirect(`/login?error=${encodeURIComponent("Confirm your email using the link we sent before signing in.")}&resend=1&next=${encodeURIComponent(next)}`);
  }
  redirect(next);
}

const AUTH_PRIVACY_NOTICE_VERSION = "auth-registration-v1";
const AUTH_TERMS_VERSION = "terms-v1";

export async function registerAction(formData: FormData) {
  const full_name = String(formData.get("full_name") ?? "").trim();
  const email = String(formData.get("email") ?? "").trim().toLowerCase();
  const password = String(formData.get("password") ?? "");
  const confirmPassword = String(formData.get("confirm_password") ?? "");
  const next = safeNext(formData.get("next"));

  if (full_name.length < 2 || full_name.length > 100 || !validEmail(email) || password.length < 10 || password.length > 128) {
    redirect(`/register?error=${encodeURIComponent("Enter your name and a valid email, then choose a password with 10–128 characters.")}&next=${encodeURIComponent(next)}`);
  }
  if (password !== confirmPassword) {
    redirect(`/register?error=${encodeURIComponent("The password fields do not match.")}&next=${encodeURIComponent(next)}`);
  }
  if (String(formData.get("privacy_consent") ?? "") !== "true") {
    redirect(`/register?error=${encodeURIComponent("Please read the Privacy Notice and agree before creating your account.")}&next=${encodeURIComponent(next)}`);
  }

  const supabase = await createSupabaseServerClient().catch(() => null);
  if (!supabase) redirect(`/register?error=${encodeURIComponent("Account creation is temporarily unavailable. Please try again shortly.")}&next=${encodeURIComponent(next)}`);
  const signupResult = await supabase.auth.signUp({
    email,
    password,
    options: {
      emailRedirectTo: emailConfirmationRedirectUrl(),
      data: {
        full_name,
        privacy_consent: "true",
        privacy_notice_version: AUTH_PRIVACY_NOTICE_VERSION,
        terms_accepted: "true",
        terms_version: AUTH_TERMS_VERSION,
      },
    },
  }).catch(() => null);
  if (!signupResult) redirect(`/register?error=${encodeURIComponent("We couldn’t reach the account service. Check your connection and try again shortly.")}&next=${encodeURIComponent(next)}`);
  const { data, error } = signupResult;
  if (error) {
    const code = error.code?.toLowerCase() ?? "";
    const detail = error.message.toLowerCase();
    const signupMessage = code.includes("rate_limit") || detail.includes("rate limit") || detail.includes("too many requests")
      ? "Too many signup or email requests. Wait a few minutes, then try again."
      : code.includes("weak_password") || (detail.includes("password") && detail.includes("weak"))
        ? "Choose a stronger password and try again."
        : code.includes("email_exists") || code.includes("user_already_exists") || detail.includes("already registered")
          ? "If you already have a BlitzKart account with this email, sign in and use Forgot Password or Resend confirmation email. Otherwise, check the form and try again."
          : "We couldn’t start email confirmation. Check your details and try again shortly. If you already signed up, go to Sign In and request a fresh confirmation email.";
    // Record only the provider's non-personal error code; never log the email or credentials.
    console.error("[auth] signup rejected", { code: error.code ?? "unknown" });
    redirect(`/register?error=${encodeURIComponent(signupMessage)}&next=${encodeURIComponent(next)}`);
  }
  if (!data.user?.email_confirmed_at || !data.session) {
    if (data.session && !data.user?.email_confirmed_at) await supabase.auth.signOut({ scope: "local" });
    redirect(`/login?message=${encodeURIComponent("We sent a confirmation link to your email. Confirm your address, then sign in to BlitzKart.")}&next=${encodeURIComponent(next)}`);
  }
  redirect(next);
}

export type ResendConfirmationState = { status: "idle" | "success" | "error"; message: string };

export async function resendConfirmationAction(_previousState: ResendConfirmationState, formData: FormData): Promise<ResendConfirmationState> {
  const email = String(formData.get("email") ?? "").trim().toLowerCase();
  if (!validEmail(email)) return { status: "error", message: "Enter a valid email address to request a new confirmation link." };
  try {
    const supabase = await createSupabaseServerClient();
    const { error } = await supabase.auth.resend({
      type: "signup",
      email,
      options: { emailRedirectTo: emailConfirmationRedirectUrl() },
    });
    if (error) {
      const code = error.code?.toLowerCase() ?? "";
      const detail = error.message.toLowerCase();
      if (code.includes("rate_limit") || detail.includes("rate limit") || detail.includes("too many requests")) {
        return { status: "error", message: "Too many confirmation requests. Wait a few minutes, then try again." };
      }
      return { status: "error", message: "We couldn’t send a confirmation link right now. Check the address and try again shortly." };
    }
    // Keep account existence private while confirming that Supabase accepted the request.
    return { status: "success", message: "If this address has an unconfirmed BlitzKart account, Supabase has accepted a fresh confirmation email request. Check your inbox and spam folder." };
  } catch {
    return { status: "error", message: "We couldn’t send a confirmation link right now. Please try again shortly." };
  }
}

export async function signOutAction() {
  const supabase = await createSupabaseServerClient(); await supabase.auth.signOut(); redirect("/");
}

export async function updateProfileAction(formData: FormData) {
  const fullName = String(formData.get("full_name") ?? "").trim();
  const phone = normalizeIndianMobile(String(formData.get("phone") ?? ""));
  if (fullName.length < 1 || fullName.length > 100) redirect(`/account/settings?error=${encodeURIComponent("Enter a name between 1 and 100 characters.")}`);
  if (!phone) redirect(`/account/settings?error=${encodeURIComponent("Enter a valid 10-digit Indian mobile number.")}`);

  const supabase = await createSupabaseServerClient();
  const { data: { user } } = await supabase.auth.getUser();
  if (!user) redirect("/login?next=%2Faccount%2Fsettings");
  const { error } = await supabase.from("profiles").update({ full_name: fullName, phone }).eq("id", user.id);
  if (error) redirect(`/account/settings?error=${encodeURIComponent("Your profile couldn’t be updated. Please try again.")}`);
  revalidatePath("/account");
  revalidatePath("/account/settings");
  redirect(`/account/settings?message=${encodeURIComponent("Profile updated.")}`);
}

function addressValues(formData: FormData) {
  return {
    recipient_name: String(formData.get("recipient_name") ?? "").trim(),
    phone: String(formData.get("phone") ?? "").trim(),
    address_line1: String(formData.get("address_line1") ?? "").trim(),
    address_line2: String(formData.get("address_line2") ?? "").trim(),
    locality: String(formData.get("locality") ?? "").trim(),
    city: NEW_DELHI_CITY,
    state: DELHI_STATE,
    postal_code: String(formData.get("postal_code") ?? "").trim(),
    landmark: String(formData.get("landmark") ?? "").trim(),
  };
}

function validAddress(value: ReturnType<typeof addressValues>) {
  return value.recipient_name.length >= 1 && value.recipient_name.length <= 100
    && normalizeIndianMobile(value.phone) !== null
    && value.address_line1.length >= 1 && value.address_line1.length <= 200
    && value.address_line2.length <= 200
    && value.locality.length >= 1 && value.locality.length <= 100
    && isNewDelhiCity(value.city) && isDelhiState(value.state)
    && /^110\d{3}$/.test(value.postal_code)
    && value.landmark.length <= 100;
}

async function isDeliveryZoneConfigured(supabase: Awaited<ReturnType<typeof createSupabaseServerClient>>, postalCode: string) {
  const { data, error } = await supabase.from("delivery_zones").select("postal_code").eq("postal_code", postalCode).eq("city", NEW_DELHI_CITY).eq("is_active", true).maybeSingle();
  return error ? null : Boolean(data);
}

export async function createAddressAction(formData: FormData) {
  const address = addressValues(formData);
  if (!validAddress(address)) redirect(`/account/addresses?error=${encodeURIComponent("Check the required address fields and PIN code.")}`);
  const supabase = await createSupabaseServerClient();
  const { data: { user } } = await supabase.auth.getUser();
  if (!user) redirect("/login?next=%2Faccount%2Faddresses");
  const createZoneAvailable = await isDeliveryZoneConfigured(supabase, address.postal_code);
  if (createZoneAvailable === null) redirect(`/account/addresses?error=${encodeURIComponent("Delivery availability couldn’t be checked. Please try again.")}`);
  if (!createZoneAvailable) redirect(`/account/addresses?error=${encodeURIComponent("Delivery is available only in a New Delhi PIN code currently enabled by BlitzKart.")}`);
  const { count, error: countError } = await supabase.from("addresses").select("id", { count: "exact", head: true }).eq("customer_id", user.id);
  if (countError) redirect(`/account/addresses?error=${encodeURIComponent("Saved addresses couldn’t be checked.")}`);
  const { error } = await supabase.from("addresses").insert({
    customer_id: user.id, recipient_name: address.recipient_name, phone: normalizeIndianMobile(address.phone)!,
    address_line1: address.address_line1, address_line2: address.address_line2 || null,
    locality: address.locality, city: address.city, state: address.state,
    postal_code: address.postal_code, landmark: address.landmark || null, is_default: count === 0,
  });
  if (error) redirect(`/account/addresses?error=${encodeURIComponent(error.code === "23505" ? "This address is already saved." : "Address couldn’t be saved. Please try again.")}`);
  revalidatePath("/account");
  revalidatePath("/account/addresses");
  redirect(`/account/addresses?message=${encodeURIComponent("Address saved.")}`);
}

export async function updateAddressAction(formData: FormData) {
  const id = String(formData.get("address_id") ?? "").trim();
  const address = addressValues(formData);
  if (!/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(id) || !validAddress(address)) redirect(`/account/addresses?error=${encodeURIComponent("Check the address details and try again.")}`);
  const supabase = await createSupabaseServerClient();
  const { data: { user } } = await supabase.auth.getUser();
  if (!user) redirect("/login?next=%2Faccount%2Faddresses");
  const updateZoneAvailable = await isDeliveryZoneConfigured(supabase, address.postal_code);
  if (updateZoneAvailable === null) redirect(`/account/addresses?error=${encodeURIComponent("Delivery availability couldn’t be checked. Please try again.")}`);
  if (!updateZoneAvailable) redirect(`/account/addresses?error=${encodeURIComponent("Delivery is available only in a New Delhi PIN code currently enabled by BlitzKart.")}`);
  const { data, error } = await supabase.from("addresses").update({
    recipient_name: address.recipient_name, phone: normalizeIndianMobile(address.phone)!,
    address_line1: address.address_line1, address_line2: address.address_line2 || null,
    locality: address.locality, city: address.city, state: address.state,
    postal_code: address.postal_code, landmark: address.landmark || null,
  }).eq("id", id).eq("customer_id", user.id).select("id").maybeSingle();
  if (error || !data) redirect(`/account/addresses?error=${encodeURIComponent("Address couldn’t be updated. Please try again.")}`);
  revalidatePath("/account");
  revalidatePath("/account/addresses");
  redirect(`/account/addresses?message=${encodeURIComponent("Address updated.")}`);
}

export async function setDefaultAddressAction(formData: FormData) {
  const id = String(formData.get("address_id") ?? "").trim();
  if (!/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(id)) redirect(`/account/addresses?error=${encodeURIComponent("Choose a valid saved address.")}`);
  const supabase = await createSupabaseServerClient();
  const { data: { user } } = await supabase.auth.getUser();
  if (!user) redirect("/login?next=%2Faccount%2Faddresses");
  const { error } = await supabase.rpc("set_customer_default_address", { p_address_id: id });
  if (error) redirect(`/account/addresses?error=${encodeURIComponent("Default address couldn’t be updated. Apply the latest database migration and try again.")}`);
  revalidatePath("/account"); revalidatePath("/account/addresses"); revalidatePath("/checkout");
  redirect(`/account/addresses?message=${encodeURIComponent("Default delivery address updated.")}`);
}

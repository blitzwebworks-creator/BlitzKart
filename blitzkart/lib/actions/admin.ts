"use server";
import { randomUUID } from "node:crypto";
import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { after } from "next/server";
import { createSupabaseServerClient } from "@/lib/supabase/server";
import { createSupabaseAdminClient } from "@/lib/supabase/admin";
import { createRazorpayRefund, fetchRazorpayRefund, findRazorpayRefundByReceipt, RazorpayApiError } from "@/lib/payments/razorpay";
import { removeCustomerImages, uploadCustomerImages, validateCustomerImageFiles } from "@/lib/uploads/customer-images";
import { DELIVERY_DAYS, DELIVERY_TIMEZONE, type DeliveryWeeklySchedule } from "@/lib/delivery-operating-hours";
import { sendAdminPush } from "@/lib/web-push";
import { PRIVACY_NOTICE_VERSION } from "@/lib/privacy";

async function adminContext() {
  const supabase = await createSupabaseServerClient(); const { data: { user } } = await supabase.auth.getUser();
  if (!user) redirect("/login?next=%2Fadmin");
  const { data } = await supabase.from("admin_users").select("active").eq("user_id", user.id).maybeSingle();
  if (!data?.active) throw new Error("Administrator access required.");
  return { supabase, user };
}
function str(form: FormData, key: string) { return String(form.get(key) ?? "").trim(); }
function num(form: FormData, key: string, fallback = 0) { const raw = str(form,key); const value = raw === "" ? fallback : Number(raw); if (!Number.isFinite(value)) throw new Error(`Enter a valid ${key.replaceAll("_"," ")}.`); return value; }
function parseCsvLine(line: string) {
  const values: string[] = []; let value = ""; let quoted = false;
  for (let i = 0; i < line.length; i += 1) {
    const char = line[i];
    if (char === '"') {
      if (quoted && line[i + 1] === '"') { value += '"'; i += 1; }
      else quoted = !quoted;
    } else if (char === "," && !quoted) { values.push(value); value = ""; }
    else value += char;
  }
  if (quoted) throw new Error("CSV contains an unfinished quoted value.");
  values.push(value);
  return values;
}
function parseDeliveryWeeklySchedule(raw: string, label: string): DeliveryWeeklySchedule {
  if (raw.length > 5000) throw new Error(`${label} is too large.`);
  let value: unknown;
  try { value = JSON.parse(raw); } catch { throw new Error(`${label} must be valid schedule data.`); }
  if (!value || typeof value !== "object" || Array.isArray(value)) throw new Error(`${label} must include a weekly schedule.`);
  const schedule = value as Record<string, unknown>;
  const timePattern = /^(?:[01]\d|2[0-3]):[0-5]\d$/;
  for (const day of DELIVERY_DAYS) {
    const entry = schedule[day] as Partial<DeliveryWeeklySchedule[typeof day]> | null;
    if (!entry || typeof entry.enabled !== "boolean" || typeof entry.all_day !== "boolean" || typeof entry.open !== "string" || typeof entry.close !== "string") {
      throw new Error(`${label} has an invalid ${day} setting.`);
    }
    if (!timePattern.test(entry.open) || !(timePattern.test(entry.close) || entry.close === "24:00") || (!entry.all_day && entry.open === entry.close)) {
      throw new Error(`${label} has invalid ${day} hours.`);
    }
  }
  if (Object.keys(schedule).some((day) => !DELIVERY_DAYS.includes(day as typeof DELIVERY_DAYS[number]))) throw new Error(`${label} contains an unknown day.`);
  return schedule as DeliveryWeeklySchedule;
}
function slugify(value: string) { return value.toLowerCase().normalize("NFKD").replace(/[\u0300-\u036f]/g, "").replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "").slice(0, 80); }
function productSpecifications(form: FormData) {
  const raw = str(form, "specifications");
  if (!raw) return {};
  if (raw.length > 5000) throw new Error("Specifications must be 5,000 characters or fewer.");
  let value: unknown;
  try { value = JSON.parse(raw); } catch { throw new Error("Specifications must be valid JSON."); }
  if (!value || typeof value !== "object" || Array.isArray(value)) throw new Error("Specifications must be a JSON object.");
  return value as Record<string, unknown>;
}

export async function updateOrderStatusAction(form: FormData) {
  const { supabase, user } = await adminContext(); const orderId = str(form,"order_id"); const status = str(form,"status"); const note = str(form,"note");
  const allowed = ["pending","confirmed","sourcing","packed","ready_for_pickup","out_for_delivery","delivered","cancelled"];
  if (!orderId || !allowed.includes(status)) throw new Error("Invalid order status update.");
  const { error } = await supabase.rpc("admin_update_order_status", { p_order_id: orderId, p_status: status, p_note: null });
  if (error) redirect(`/admin/orders/${orderId}?error=${encodeURIComponent(error.message)}`);
  if (note) { const { error: noteError } = await supabase.from("internal_order_notes").insert({ order_id: orderId, admin_id: user.id, note: note.slice(0,1000) }); if (noteError) redirect(`/admin/orders/${orderId}?error=${encodeURIComponent(noteError.message)}`); }
  revalidatePath("/admin/orders"); revalidatePath(`/admin/orders/${orderId}`); revalidatePath("/account/orders"); revalidatePath(`/account/orders/${orderId}`); redirect(`/admin/orders?message=${encodeURIComponent("Order updated.")}`);
}
export async function updateDeliveryAction(form: FormData) {
  const { supabase } = await adminContext(); const allowed = ["pending","booked","picked_up","in_transit","out_for_delivery","delivered","exception","cancelled"];
  const orderId = str(form,"order_id"); const status = str(form,"status"); const mode = "manual";
  if (!orderId || !allowed.includes(status)) throw new Error("Invalid delivery update.");
  let deliveryError: { code?: string; message?: string } | null = null;
  try {
    const { error } = await supabase.rpc("admin_update_delivery", { p_order_id: orderId, p_status: status, p_tracking: str(form,"tracking_reference"), p_notes: str(form,"notes"), p_mode: mode });
    deliveryError = error;
  } catch (error) {
    console.error("Admin delivery update request failed", error);
    redirect(`/admin/orders/${orderId}?error=${encodeURIComponent("Delivery tracking could not be saved. Check the order status and database configuration, then retry.")}`);
  }
  if (deliveryError) {
    console.error("Admin delivery update failed", { code: deliveryError.code, message: deliveryError.message });
    redirect(`/admin/orders/${orderId}?error=${encodeURIComponent("Delivery tracking could not be saved. Check the order status and database configuration, then retry.")}`);
  }
  revalidatePath("/admin/deliveries"); revalidatePath("/admin/orders"); revalidatePath(`/admin/orders/${orderId}`); revalidatePath(`/account/orders/${orderId}`);
  redirect(`/admin/orders/${orderId}?message=Delivery+tracking+updated`);
}
export async function adjustInventoryAction(form: FormData) {
  const { supabase } = await adminContext(); const productId = str(form,"product_id"); const quantity = Math.floor(num(form,"quantity")); const reason = str(form,"reason");
  if (!productId || quantity < 0 || reason.length < 3) throw new Error("Provide a valid stock quantity and adjustment reason.");
  const { error } = await supabase.rpc("admin_adjust_inventory", { p_product_id: productId, p_new_quantity: quantity, p_reason: reason });
  if (error) throw new Error(error.message);
  revalidatePath("/admin/inventory"); revalidatePath("/products"); redirect("/admin/inventory?message=Inventory+updated");
}
export async function createProductAction(form: FormData): Promise<string> {
  const { supabase } = await adminContext(); const name = str(form,"name"); const sku = `BK-${randomUUID().replaceAll("-", "").slice(0, 18).toUpperCase()}`; const price = num(form,"selling_price",NaN); const original = str(form,"original_price");
  if (name.length < 2 || !Number.isFinite(price) || price < 0) throw new Error("Enter a product name and valid selling price.");
  const originalPrice = original ? num(form,"original_price") : null;
  const deliveryRaw = str(form,"product_delivery_charge"); const productDeliveryCharge = deliveryRaw ? num(form,"product_delivery_charge",NaN) : null;
  if (productDeliveryCharge !== null && (!Number.isFinite(productDeliveryCharge) || productDeliveryCharge < 0 || productDeliveryCharge > 9999999999.99 || Math.abs(productDeliveryCharge * 100 - Math.round(productDeliveryCharge * 100)) > 1e-8)) throw new Error("Enter a valid product delivery charge with no more than two decimal places.");
  if (originalPrice !== null && originalPrice < price) throw new Error("Original price must be at least the selling price.");
  const product = { name, slug: slugify(str(form,"slug") || name), description: str(form,"description"), category_id: str(form,"category_id"), sku, selling_price: price, original_price: originalPrice, product_delivery_charge: productDeliveryCharge, is_featured: form.get("is_featured") === "on", is_active: form.get("is_active") === "on", specifications: productSpecifications(form) };
  const { data: productId, error } = await supabase.rpc("admin_create_product", { p_product: product, p_quantity: Math.floor(num(form,"quantity")), p_low_stock: Math.floor(num(form,"low_stock_threshold",5)) });
  if (error || !productId) throw new Error(error?.message || "Product could not be created.");
  revalidatePath("/"); revalidatePath("/products"); revalidatePath("/admin/products");
  return productId;
}
export async function updateProductAction(form: FormData) {
  const { supabase } = await adminContext(); const id = str(form,"product_id"); const name = str(form,"name"); const selling = num(form,"selling_price",NaN); const original = str(form,"original_price");
  if (!id || name.length < 2 || !Number.isFinite(selling)) throw new Error("Check the product details.");
  const { data: existingProduct, error: lookupError } = await supabase.from("products").select("sku").eq("id", id).maybeSingle();
  if (lookupError || !existingProduct) throw new Error("The existing product could not be loaded.");
  const originalPrice = original ? num(form,"original_price") : null;
  const deliveryRaw = str(form,"product_delivery_charge"); const productDeliveryCharge = deliveryRaw ? num(form,"product_delivery_charge",NaN) : null;
  if (productDeliveryCharge !== null && (!Number.isFinite(productDeliveryCharge) || productDeliveryCharge < 0 || productDeliveryCharge > 9999999999.99 || Math.abs(productDeliveryCharge * 100 - Math.round(productDeliveryCharge * 100)) > 1e-8)) throw new Error("Enter a valid product delivery charge with no more than two decimal places.");
  if (originalPrice !== null && originalPrice < selling) throw new Error("Original price must be at least the selling price.");
  const { error } = await supabase.rpc("admin_update_product", { p_product_id: id, p_product: { name, slug: slugify(str(form,"slug") || name), description: str(form,"description"), category_id: str(form,"category_id"), sku: existingProduct.sku, selling_price: selling, original_price: originalPrice, product_delivery_charge: productDeliveryCharge, is_featured: form.get("is_featured") === "on", is_active: form.get("is_active") === "on", specifications: productSpecifications(form) } });
  if (error) throw new Error(error.message);
  revalidatePath("/"); revalidatePath("/products"); redirect("/admin/products?message=Product+updated");
}
export async function deleteProductAction(form: FormData) {
  const { supabase } = await adminContext(); const id = str(form,"product_id");
  if (!/^[0-9a-f-]{36}$/i.test(id)) throw new Error("Invalid product reference.");
  const { data: images, error: imageQueryError } = await supabase.from("product_images").select("image_url").eq("product_id", id);
  if (imageQueryError) redirect(`/admin/products?error=${encodeURIComponent("Product images could not be checked; no deletion was made.")}`);
  const { error } = await supabase.rpc("admin_delete_product", { p_product_id: id });
  if (error) {
    const deletionBlockedByHistory = /cannot be deleted|clear the product stock/i.test(error.message);
    if (!deletionBlockedByHistory) redirect(`/admin/products?error=${encodeURIComponent(error.message)}`);

    const currentColumns = "name,slug,description,category_id,sku,selling_price,original_price,product_delivery_charge,specifications,is_featured,is_active";
    let currentProduct = await supabase.from("products").select(currentColumns).eq("id", id).maybeSingle();
    if (currentProduct.error?.message.toLowerCase().includes("product_delivery_charge")) {
      currentProduct = await supabase.from("products").select(currentColumns.replace("product_delivery_charge,", "")).eq("id", id).maybeSingle();
    }
    if (currentProduct.error || !currentProduct.data) redirect(`/admin/products?error=${encodeURIComponent("The product could not be deactivated. No records were removed.")}`);

    const savedProduct = currentProduct.data as Record<string, unknown>;
    const { error: deactivateError } = await supabase.rpc("admin_update_product", {
      p_product_id: id,
      p_product: { ...savedProduct, is_active: false },
    });
    if (deactivateError) redirect(`/admin/products?error=${encodeURIComponent("The product could not be deactivated. No records were removed.")}`);
    revalidatePath("/"); revalidatePath("/products"); revalidatePath("/admin/products");
    redirect(`/admin/products?message=${encodeURIComponent("Product deactivated to preserve its stock and order history.")}`);
  }
  const storagePrefix = `${process.env.NEXT_PUBLIC_SUPABASE_URL?.replace(/\/$/, "")}/storage/v1/object/public/product-images/`;
  const paths = (images ?? []).flatMap(({ image_url }) => {
    if (!image_url.startsWith(storagePrefix)) return [];
    try { return [decodeURIComponent(new URL(image_url).pathname.slice(new URL(storagePrefix).pathname.length))]; }
    catch { return []; }
  });
  if (paths.length) {
    const { error: cleanupError } = await supabase.storage.from("product-images").remove(paths);
    if (cleanupError) redirect(`/admin/products?error=${encodeURIComponent("Product deleted; one or more stored images need manual cleanup.")}`);
  }
  revalidatePath("/"); revalidatePath("/products"); revalidatePath("/admin/products");
  redirect("/admin/products?message=Product+deleted");
}
export async function createCategoryAction(form: FormData): Promise<{ id: string }> {
  const { supabase } = await adminContext(); const name = str(form,"name"); if (name.length < 2) throw new Error("Enter a category name.");
  const { data, error } = await supabase.from("categories").insert({ name, slug: slugify(str(form,"slug") || name), description: str(form,"description") || null, is_active: true }).select("id").single();
  if (error || !data) throw new Error(error?.message || "Category could not be created.");
  revalidatePath("/"); revalidatePath("/products");
  return { id: data.id };
}
export async function updateCategoryAction(form: FormData) {
  const { supabase } = await adminContext();
  const id = str(form, "category_id");
  const name = str(form, "name");
  const slugInput = str(form, "slug");
  const slug = slugify(slugInput || name);
  const description = str(form, "description");
  if (!/^[0-9a-f-]{36}$/i.test(id)) throw new Error("Choose a valid category.");
  if (name.length < 2 || name.length > 100) throw new Error("Category names must be 2–100 characters.");
  if (!slug || slug.length > 80 || !/^[a-z0-9]+(?:-[a-z0-9]+)*$/.test(slug)) throw new Error("Enter a valid category URL slug.");
  if (description.length > 500) throw new Error("Category descriptions can be up to 500 characters.");

  const { data: existing, error: lookupError } = await supabase.from("categories").select("slug").eq("id", id).maybeSingle();
  if (lookupError) throw new Error("Category could not be loaded for editing.");
  if (!existing) throw new Error("Category not found.");
  const { data, error } = await supabase.from("categories").update({
    name,
    slug,
    description: description || null,
    is_active: form.get("is_active") === "on",
  }).eq("id", id).select("id").maybeSingle();
  if (error) throw new Error(error.code === "23505" ? "That category URL slug is already in use." : "Category details could not be saved.");
  if (!data) throw new Error("Category not found.");
  revalidatePath("/");
  revalidatePath("/products");
  revalidatePath("/categories");
  revalidatePath("/categories/[slug]", "page");
  revalidatePath(`/categories/${existing.slug}`);
  revalidatePath(`/categories/${slug}`);
  revalidatePath("/admin/categories");
}
export async function createCouponAction(form: FormData) {
  const { supabase } = await adminContext(); const code = str(form,"code").toUpperCase(); const type = str(form,"discount_type"); const value = num(form,"discount_value",NaN); const minimum = num(form,"minimum_order_value"); const limit = str(form,"usage_limit"); const expiry = str(form,"expires_at");
  if (!/^[A-Z0-9_-]{3,32}$/.test(code) || !["fixed","percentage"].includes(type) || !Number.isFinite(value) || value <= 0 || (type === "percentage" && value > 100)) throw new Error("Check the coupon code and discount values.");
  const { error } = await supabase.from("coupons").insert({ code, discount_type: type, discount_value: value, minimum_order_value: minimum, usage_limit: limit ? Math.floor(Number(limit)) : null, expires_at: expiry ? new Date(expiry).toISOString() : null, is_active: true });
  if (error) throw new Error(error.message); revalidatePath("/admin/coupons"); redirect("/admin/coupons?message=Coupon+created");
}
export async function toggleCouponAction(form: FormData) {
  const { supabase } = await adminContext(); const id = str(form,"coupon_id"); const active = str(form,"is_active") === "true";
  const { error } = await supabase.from("coupons").update({ is_active: !active }).eq("id",id);
  if (error) throw new Error(error.message); revalidatePath("/admin/coupons"); redirect("/admin/coupons?message=Coupon+updated");
}
export async function updateCouponAction(form: FormData) {
  const { supabase } = await adminContext(); const id = str(form,"coupon_id"); const code = str(form,"code").toUpperCase(); const type = str(form,"discount_type"); const value = num(form,"discount_value",NaN); const minimum = num(form,"minimum_order_value"); const limit = str(form,"usage_limit"); const expiry = str(form,"expires_at");
  if (!id || !/^[A-Z0-9_-]{3,32}$/.test(code) || !["fixed","percentage"].includes(type) || !Number.isFinite(value) || value <= 0 || (type === "percentage" && value > 100)) throw new Error("Check the coupon details.");
  const { error } = await supabase.from("coupons").update({ code, discount_type: type, discount_value: value, minimum_order_value: minimum, usage_limit: limit ? Math.floor(Number(limit)) : null, expires_at: expiry ? new Date(expiry).toISOString() : null, is_active: form.get("is_active") === "on" }).eq("id",id);
  if (error) throw new Error(error.message); revalidatePath("/admin/coupons"); redirect("/admin/coupons?message=Coupon+updated");
}
export async function toggleCategoryAction(form: FormData) {
  const { supabase } = await adminContext(); const id = str(form,"category_id"); const active = str(form,"is_active") === "true";
  const { error } = await supabase.from("categories").update({ is_active: !active }).eq("id",id);
  if (error) throw new Error(error.message); revalidatePath("/"); revalidatePath("/admin/categories"); redirect("/admin/categories?message=Category+updated");
}
export async function setCustomerStatusAction(form: FormData) {
  const { supabase } = await adminContext(); const { error } = await supabase.rpc("admin_set_customer_status", { p_user_id: str(form,"customer_id"), p_status: str(form,"status") });
  if (error) throw new Error(error.message); revalidatePath("/admin/customers"); redirect("/admin/customers?message=Customer+status+updated");
}
export async function createSupplierAction(form: FormData) {
  const { supabase } = await adminContext(); const name = str(form,"name"); if (name.length < 2) throw new Error("Enter a supplier name.");
  const { error } = await supabase.from("suppliers").insert({ name, reference: str(form,"reference") || null, phone: str(form,"phone") || null, email: str(form,"email") || null, notes: str(form,"notes") || null, is_active: true });
  if (error) throw new Error(error.message); revalidatePath("/admin/suppliers"); redirect("/admin/suppliers?message=Supplier+recorded");
}
export async function toggleSupplierAction(form: FormData) {
  const { supabase } = await adminContext(); const id = str(form,"supplier_id"); const active = str(form,"is_active") === "true";
  const { error } = await supabase.from("suppliers").update({ is_active: !active }).eq("id",id);
  if (error) throw new Error(error.message); revalidatePath("/admin/suppliers"); redirect("/admin/suppliers?message=Supplier+updated");
}
export async function createSourcingRecordAction(form: FormData) {
  const { supabase, user } = await adminContext(); const productName = str(form,"product_name"); const quantity = Math.floor(num(form,"quantity")); const cost = num(form,"purchase_cost",NaN);
  if (productName.length < 2 || quantity < 1 || !Number.isFinite(cost) || cost < 0) throw new Error("Enter valid sourcing details.");
  const { error } = await supabase.from("sourcing_records").insert({ supplier_id: str(form,"supplier_id") || null, order_id: str(form,"order_id") || null, product_id: str(form,"product_id") || null, product_name: productName, quantity, purchase_cost: cost, purchase_date: str(form,"purchase_date") || null, status: str(form,"status") || "pending", notes: str(form,"notes") || null, created_by: user.id });
  if (error) throw new Error(error.message); revalidatePath("/admin/sourcing"); redirect("/admin/sourcing?message=Sourcing+record+added");
}
export async function updateSourcingRecordAction(form: FormData) {
  const { supabase } = await adminContext(); const id = str(form,"record_id"); const status = str(form,"status");
  if (!["pending","ordered","received","cancelled"].includes(status)) throw new Error("Invalid sourcing status.");
  const { error } = await supabase.from("sourcing_records").update({ status, notes: str(form,"notes") || null }).eq("id",id);
  if (error) throw new Error(error.message); revalidatePath("/admin/sourcing"); redirect("/admin/sourcing?message=Sourcing+record+updated");
}
export async function updateDeliveryPincodeAction(form: FormData) {
  const { supabase } = await adminContext();
  const id = str(form, "pincode_id");
  const aliasesText = str(form, "locality_aliases");
  const aliases = aliasesText ? [...new Set(aliasesText.split(",").map((alias) => alias.trim()).filter(Boolean))] : [];
  const deliveryCharge = num(form, "delivery_charge", NaN);
  const minimumOrder = num(form, "minimum_order_amount", NaN);
  const etaRaw = str(form, "estimated_delivery_minutes");
  const eta = etaRaw ? Number(etaRaw) : null;
  const blitzPrice = num(form, "blitz_price", NaN);
  const standardPrice = num(form, "standard_price", NaN);
  const blitzEta = str(form, "blitz_eta");
  const standardEta = str(form, "standard_eta");
  if (!/^[0-9a-f-]{36}$/i.test(id) || aliases.length > 20 || aliases.some((alias) => alias.length > 100)
    || !Number.isFinite(deliveryCharge) || deliveryCharge < 0 || deliveryCharge > 9999999999.99
    || !Number.isFinite(blitzPrice) || blitzPrice < 0 || blitzPrice > 9999999999.99
    || !Number.isFinite(standardPrice) || standardPrice < 0 || standardPrice > 9999999999.99
    || blitzEta.length < 1 || blitzEta.length > 80 || standardEta.length < 1 || standardEta.length > 80
    || !Number.isFinite(minimumOrder) || minimumOrder < 0 || minimumOrder > 9999999999.99
    || (eta !== null && (!Number.isInteger(eta) || eta < 1 || eta > 10080))) {
    throw new Error("Check the PIN code aliases, fee, minimum order and delivery estimate.");
  }
  const { data, error } = await supabase.from("delivery_zones").update({
    locality_aliases: aliases,
    delivery_charge: deliveryCharge,
    minimum_order_amount: minimumOrder,
    estimated_delivery_minutes: eta,
    blitz_enabled: form.get("blitz_enabled") === "on",
    standard_enabled: form.get("standard_enabled") === "on",
    blitz_price: blitzPrice,
    standard_price: standardPrice,
    blitz_eta: blitzEta,
    standard_eta: standardEta,
    is_active: form.get("is_active") === "on",
  }).eq("id", id).eq("is_directory_verified", true).select("postal_code").maybeSingle();
  if (error || !data) throw new Error("Verified PIN code could not be updated. Apply migration 0010 and try again.");
  revalidatePath("/"); revalidatePath("/admin/pincodes"); revalidatePath("/admin/settings"); revalidatePath("/checkout"); revalidatePath("/products");
  redirect("/admin/pincodes?message=PIN+code+updated");
}

export async function updateDeliveryOperatingHoursAction(form: FormData) {
  const { supabase } = await adminContext();
  const blitzSchedule = parseDeliveryWeeklySchedule(str(form, "blitz_weekly_schedule"), "Blitz schedule");
  const standardSchedule = parseDeliveryWeeklySchedule(str(form, "standard_weekly_schedule"), "Standard schedule");
  const { data, error } = await supabase.from("delivery_operating_settings").update({
    timezone: DELIVERY_TIMEZONE,
    blitz_enabled: form.get("blitz_enabled") === "on",
    standard_enabled: form.get("standard_enabled") === "on",
    automatic_scheduling: form.get("automatic_scheduling") === "on",
    blitz_paused: form.get("blitz_paused") === "on",
    standard_paused: form.get("standard_paused") === "on",
    blitz_weekly_schedule: blitzSchedule,
    standard_weekly_schedule: standardSchedule,
    updated_at: new Date().toISOString(),
  }).eq("id", 1).select("id").maybeSingle();
  if (error || !data) redirect(`/admin/delivery-hours?error=${encodeURIComponent("Operating hours could not be saved. Apply migration 0012 and try again.")}`);
  revalidatePath("/"); revalidatePath("/admin/delivery-hours"); revalidatePath("/admin/pincodes"); revalidatePath("/checkout");
  redirect("/admin/delivery-hours?message=Delivery+schedule+saved");
}

export async function updateDeliveryScheduleOverrideAction(form: FormData) {
  const { supabase } = await adminContext();
  const postalCode = str(form, "postal_code");
  if (!/^110\d{3}$/.test(postalCode)) throw new Error("Choose a verified Delhi PIN code.");
  const blitzSchedule = form.get("blitz_override_enabled") === "on"
    ? parseDeliveryWeeklySchedule(str(form, "blitz_weekly_schedule"), "Blitz PIN override") : null;
  const standardSchedule = form.get("standard_override_enabled") === "on"
    ? parseDeliveryWeeklySchedule(str(form, "standard_weekly_schedule"), "Standard PIN override") : null;
  const { data, error } = await supabase.from("delivery_zones").update({
    blitz_schedule_override: blitzSchedule,
    standard_schedule_override: standardSchedule,
  }).eq("postal_code", postalCode).eq("city", "New Delhi").eq("state", "Delhi").eq("is_directory_verified", true).select("id").maybeSingle();
  if (error || !data) redirect(`/admin/delivery-hours?error=${encodeURIComponent("PIN schedule could not be saved. Confirm the PIN directory and apply migration 0012.")}`);
  revalidatePath("/"); revalidatePath("/admin/delivery-hours"); revalidatePath("/admin/pincodes"); revalidatePath("/checkout");
  redirect(`/admin/delivery-hours?message=${encodeURIComponent(`Schedule overrides saved for ${postalCode}.` )}`);
}

export async function resetDeliveryOperatingHoursAction() {
  const { supabase } = await adminContext();
  const { error } = await supabase.rpc("admin_reset_delivery_operating_hours");
  if (error) redirect(`/admin/delivery-hours?error=${encodeURIComponent("Default delivery hours could not be restored. Apply migration 0012 and try again.")}`);
  revalidatePath("/"); revalidatePath("/admin/delivery-hours"); revalidatePath("/admin/pincodes"); revalidatePath("/checkout");
  redirect("/admin/delivery-hours?message=Default+delivery+hours+restored");
}

export async function bulkUpdateDeliveryPincodesAction(form: FormData) {
  const { supabase } = await adminContext();
  const ids = [...new Set(form.getAll("pincode_id").map((value) => String(value)).filter((value) => /^[0-9a-f-]{36}$/i.test(value)))];
  if (!ids.length || ids.length > 76) throw new Error("Select at least one verified PIN code.");
  const field = str(form, "delivery_field");
  if (!(["is_active", "blitz_enabled", "standard_enabled"] as const).includes(field as "is_active" | "blitz_enabled" | "standard_enabled")) throw new Error("Choose which delivery availability setting to update.");
  const enabled = str(form, "enabled") === "true";
  const { data, error } = await supabase.from("delivery_zones").update({ [field]: enabled })
    .in("id", ids).eq("is_directory_verified", true).select("id");
  if (error) throw new Error("PIN codes could not be updated. Apply migration 0010 and try again.");
  const count = data?.length ?? 0;
  revalidatePath("/"); revalidatePath("/admin/pincodes"); revalidatePath("/admin/settings"); revalidatePath("/checkout"); revalidatePath("/products");
  redirect(`/admin/pincodes?message=${encodeURIComponent(`${count} PIN codes updated.`)}`);
}

export async function importDeliveryPincodeSettingsAction(form: FormData) {
  const { supabase } = await adminContext();
  const file = form.get("pincode_csv");
  if (!(file instanceof File) || file.size < 1 || file.size > 1_000_000) throw new Error("Choose a CSV file up to 1 MB.");
  const lines = (await file.text()).replace(/^\uFEFF/, "").split(/\r?\n/).filter((line) => line.trim());
  if (lines.length < 2 || lines.length > 301) throw new Error("CSV must contain a header and no more than 300 PIN rows.");
  const headers = parseCsvLine(lines[0]).map((value) => value.trim());
  const expected = ["postal_code", "is_active", "blitz_enabled", "standard_enabled", "blitz_price", "standard_price", "blitz_eta", "standard_eta", "minimum_order_amount"];
  if (expected.some((name) => !headers.includes(name))) throw new Error(`CSV needs these columns: ${expected.join(", ")}.`);
  const index = (name: string) => headers.indexOf(name);
  const parseBool = (value: string) => { if (["true", "1", "on", "yes"].includes(value.trim().toLowerCase())) return true; if (["false", "0", "off", "no"].includes(value.trim().toLowerCase())) return false; throw new Error("Use true or false for CSV delivery switches."); };
  let updated = 0;
  for (const line of lines.slice(1)) {
    const values = parseCsvLine(line);
    if (values.length !== headers.length) throw new Error("A CSV row has a different number of values than its header.");
    const value = (name: string) => values[index(name)]?.trim() ?? "";
    const postalCode = value("postal_code");
    const price = (name: string) => { const amount = Number(value(name)); if (!Number.isFinite(amount) || amount < 0 || amount > 9999999999.99) throw new Error(`Invalid ${name} for PIN ${postalCode}.`); return amount; };
    const blitzEta = value("blitz_eta"); const standardEta = value("standard_eta");
    if (!/^110\d{3}$/.test(postalCode) || blitzEta.length < 1 || blitzEta.length > 80 || standardEta.length < 1 || standardEta.length > 80) throw new Error(`Invalid verified Delhi PIN settings for ${postalCode}.`);
    const { data, error } = await supabase.from("delivery_zones").update({
      is_active: parseBool(value("is_active")),
      blitz_enabled: parseBool(value("blitz_enabled")), standard_enabled: parseBool(value("standard_enabled")),
      blitz_price: price("blitz_price"), standard_price: price("standard_price"), blitz_eta: blitzEta, standard_eta: standardEta,
      minimum_order_amount: price("minimum_order_amount"),
    }).eq("postal_code", postalCode).eq("is_directory_verified", true).select("id").maybeSingle();
    if (error || !data) throw new Error(`PIN ${postalCode} is not in the verified Delhi directory or its settings could not be updated.`);
    updated += 1;
  }
  revalidatePath("/"); revalidatePath("/admin/pincodes"); revalidatePath("/checkout"); revalidatePath("/products");
  redirect(`/admin/pincodes?message=${encodeURIComponent(`${updated} verified PIN settings imported.`)}`);
}
export async function createBannerAction(form: FormData) {
  const { supabase } = await adminContext();
  const payload = parsePromotionBanner(form);
  const { data: last, error: orderError } = await supabase.from("promotional_banners").select("display_order").order("display_order", { ascending: false }).limit(1).maybeSingle();
  if (orderError) redirect(`/admin/settings?error=${encodeURIComponent("Promotion ordering is unavailable. Apply migration 0020 and retry.")}`);
  const { error } = await supabase.from("promotional_banners").insert({ ...payload, display_order: Number(last?.display_order ?? -1) + 1 });
  if (error) redirect(`/admin/settings?error=${encodeURIComponent("Promotion could not be saved.")}`);
  revalidatePromotions(); redirect("/admin/settings?message=Promotion+saved");
}

export async function updateBannerAction(form: FormData) {
  const { supabase } = await adminContext();
  const id = str(form, "banner_id");
  if (!isUuid(id)) redirect(`/admin/settings?error=${encodeURIComponent("Select a valid promotion.")}`);
  const payload = parsePromotionBanner(form);
  const { data: current, error: readError } = await supabase.from("promotional_banners").select("image_url").eq("id", id).maybeSingle();
  if (readError || !current) redirect(`/admin/settings?error=${encodeURIComponent("Promotion could not be found.")}`);
  const { error } = await supabase.from("promotional_banners").update({ ...payload, updated_at: new Date().toISOString() }).eq("id", id);
  if (error) redirect(`/admin/settings?error=${encodeURIComponent("Promotion could not be updated.")}`);
  if (current.image_url && current.image_url !== payload.image_url) await removePromotionImage(supabase, current.image_url);
  revalidatePromotions(); redirect("/admin/settings?message=Promotion+updated");
}

export async function deleteBannerAction(form: FormData) {
  const { supabase } = await adminContext();
  const id = str(form, "banner_id");
  if (!isUuid(id)) redirect(`/admin/settings?error=${encodeURIComponent("Select a valid promotion.")}`);
  const { data: current, error: readError } = await supabase.from("promotional_banners").select("image_url").eq("id", id).maybeSingle();
  if (readError || !current) redirect(`/admin/settings?error=${encodeURIComponent("Promotion could not be found.")}`);
  const { error } = await supabase.from("promotional_banners").delete().eq("id", id);
  if (error) redirect(`/admin/settings?error=${encodeURIComponent("Promotion could not be deleted.")}`);
  if (current.image_url) await removePromotionImage(supabase, current.image_url);
  revalidatePromotions(); redirect("/admin/settings?message=Promotion+deleted");
}

export async function moveBannerAction(form: FormData) {
  const { supabase } = await adminContext();
  const id = str(form, "banner_id"); const direction = Number(str(form, "direction"));
  if (!isUuid(id) || ![-1, 1].includes(direction)) redirect(`/admin/settings?error=${encodeURIComponent("Select a valid promotion order.")}`);
  const { error } = await supabase.rpc("admin_move_promotional_banner", { p_banner_id: id, p_direction: direction });
  if (error) redirect(`/admin/settings?error=${encodeURIComponent("Promotion order could not be changed. Apply migration 0020 and retry.")}`);
  revalidatePromotions(); redirect("/admin/settings?message=Promotion+order+updated");
}

export async function toggleBannerAction(form: FormData) {
  const { supabase } = await adminContext(); const id = str(form,"banner_id"); const active = str(form,"is_active") === "true";
  if (!isUuid(id)) redirect(`/admin/settings?error=${encodeURIComponent("Select a valid promotion.")}`);
  const { error } = await supabase.from("promotional_banners").update({ is_active: !active }).eq("id",id);
  if (error) redirect(`/admin/settings?error=${encodeURIComponent("Promotion status could not be updated.")}`); revalidatePromotions(); redirect("/admin/settings?message=Promotion+updated");
}

function isUuid(value: string) { return /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(value); }
function parsePromotionBanner(form: FormData) {
  const title = str(form, "title"); const body = str(form, "body"); const href = str(form, "href"); const ctaText = str(form, "cta_text");
  const starts = str(form, "starts_at"); const ends = str(form, "ends_at"); const imageUrl = str(form, "image_url");
  if (title.length < 2 || title.length > 120) throw new Error("Promotion titles must contain 2–120 characters.");
  if (body.length > 500) throw new Error("Promotion messages must be 500 characters or fewer.");
  if (ctaText.length < 1 || ctaText.length > 40) throw new Error("Enter a call-to-action label of 1–40 characters.");
  if (href && (!href.startsWith("/") || href.startsWith("//") || href.length > 300)) throw new Error("Use an internal destination beginning with one slash.");
  const parseDate = (value: string, label: string) => {
    if (!value) return null;
    const date = new Date(value);
    if (Number.isNaN(date.getTime())) throw new Error(`Enter a valid ${label} date.`);
    return date.toISOString();
  };
  const startsAt = parseDate(starts, "start"); const endsAt = parseDate(ends, "end");
  if (startsAt && endsAt && new Date(endsAt) <= new Date(startsAt)) throw new Error("The end date must be after the start date.");
  if (imageUrl && !isPromotionImageUrl(imageUrl)) throw new Error("Upload the promotion image using the secure image uploader.");
  return { title, body: body || null, href: href || null, cta_text: ctaText, image_url: imageUrl || null, is_active: form.get("is_active") === "on", starts_at: startsAt, ends_at: endsAt };
}
function isPromotionImageUrl(value: string) {
  const base = process.env.NEXT_PUBLIC_SUPABASE_URL?.replace(/\/$/, "");
  if (!base) return false;
  try {
    const url = new URL(value); const origin = new URL(base).origin;
    return url.origin === origin && url.pathname.startsWith("/storage/v1/object/public/promotional-banners/banners/") && /\.(jpg|png|webp|avif)$/i.test(url.pathname);
  } catch { return false; }
}
async function removePromotionImage(supabase: Awaited<ReturnType<typeof createSupabaseServerClient>>, imageUrl: string) {
  if (!isPromotionImageUrl(imageUrl)) return;
  try {
    const url = new URL(imageUrl);
    const path = decodeURIComponent(url.pathname.slice("/storage/v1/object/public/promotional-banners/".length));
    await supabase.storage.from("promotional-banners").remove([path]);
  } catch { /* The record is already updated; failed cleanup can be retried from Storage. */ }
}
function revalidatePromotions() { revalidatePath("/"); revalidatePath("/admin/settings"); }

export async function updateCheckoutFeeAction(form: FormData) {
  const { supabase } = await adminContext();
  const feeType = str(form, "fee_type");
  if (!["packaging", "platform", "handling"].includes(feeType)) {
    redirect("/admin/checkout-fees?error=Choose+a+valid+checkout+fee");
  }
  const amountRaw = str(form, "amount");
  const amount = amountRaw === "" ? NaN : Number(amountRaw);
  if (!Number.isFinite(amount) || amount < 0 || amount > 9_999_999_999.99 || !Number.isSafeInteger(Math.round(amount * 100)) || Math.abs(amount * 100 - Math.round(amount * 100)) > 0.00001) {
    redirect("/admin/checkout-fees?error=Enter+a+non-negative+amount+with+up+to+two+decimal+places");
  }
  const enabled = form.get("enabled") === "on";
  const prefix = feeType as "packaging" | "platform" | "handling";
  const { data, error } = await supabase.from("checkout_fee_settings")
    .update({ [`${prefix}_enabled`]: enabled, [`${prefix}_amount`]: amount, updated_at: new Date().toISOString() })
    .eq("id", 1).select("id").maybeSingle();
  if (error || !data) {
    console.error("Checkout fee settings update failed", { code: error?.code, message: error?.message });
    redirect("/admin/checkout-fees?error=Fee+settings+could+not+be+saved.+Apply+database+migration+0011.");
  }
  revalidatePath("/checkout");
  revalidatePath("/admin/checkout-fees");
  revalidatePath("/admin/orders");
  redirect("/admin/checkout-fees?message=Checkout+fee+settings+saved");
}
export async function createSupportRequestAction(form: FormData) {
  const supabase = await createSupabaseServerClient(); const { data: { user } } = await supabase.auth.getUser();
  if (!user) redirect("/login?next=%2Faccount%2Fsupport");
  if (str(form,"privacy_consent") !== "true") redirect("/account/support?error=Please+read+the+Privacy+Notice+and+check+the+consent+box");
  const orderId = str(form,"order_id") || null;
  const subject = str(form,"subject");
  const message = str(form,"message");
  if (subject.length < 3 || subject.length > 120 || message.length < 10 || message.length > 3000) throw new Error("Check the subject and message length.");
  if (orderId) {
    if (!/^[0-9a-f-]{36}$/i.test(orderId)) throw new Error("Choose a valid order.");
    const { data: ownedOrder, error: orderError } = await supabase.from("orders").select("id").eq("id",orderId).eq("customer_id",user.id).maybeSingle();
    if (orderError || !ownedOrder) throw new Error("Choose one of your own orders or send a general request.");
  }
  if (orderId) {
    if (!/^[0-9a-f-]{36}$/i.test(orderId)) throw new Error("Choose a valid order.");
    const { data: ownedOrder } = await supabase.from("orders").select("id").eq("id",orderId).eq("customer_id",user.id).maybeSingle();
    if (!ownedOrder) throw new Error("Choose one of your own orders or send a general request.");
  }
  const { data: savedRequest, error } = await supabase.from("support_requests").insert({ customer_id: user.id, order_id: orderId, subject, message, privacy_consent_at: new Date().toISOString(), privacy_notice_version: PRIVACY_NOTICE_VERSION, privacy_consent_purpose: "account_support" }).select("id").single();
  if (error) throw new Error(error.message);
  after(() => sendAdminPush({ title: "New support request", body: "A customer sent a support request. Open the support queue to review it.", url: "/admin/support", tag: `support-${savedRequest.id}` }));
  revalidatePath("/account/support"); redirect("/account/support?message=Your+request+was+sent");
}
export async function updateSupportRequestAction(form: FormData) {
  const { supabase } = await adminContext(); const id = str(form,"request_id"); const status = str(form,"status");
  if (!["open","in_progress","resolved"].includes(status)) throw new Error("Invalid request status.");
  const { error } = await supabase.rpc("admin_update_support_status", { p_request_id: id, p_status: status });
  if (error) throw new Error(error.message); revalidatePath("/admin/support"); redirect("/admin/support?message=Support+request+updated");
}

export async function createCustomerRequestAction(form: FormData) {
  const requestType = str(form,"request_type");
  const requestPath = requestType === "account_deletion" ? "/account/privacy" : "/account/requests";
  const supabase = await createSupabaseServerClient();
  const { data: { user } } = await supabase.auth.getUser();
  if (!user) redirect(`/login?next=${encodeURIComponent(requestPath)}`);
  if (str(form,"privacy_consent") !== "true") redirect(`${requestPath}?error=Please+read+the+Privacy+Notice+and+check+the+consent+box`);
  const orderId = str(form,"order_id") || null;
  const reason = str(form,"reason");
  const details = str(form,"details");
  let images;
  try { images = await validateCustomerImageFiles(form.getAll("request_images")); }
  catch (error) { redirect(`${requestPath}?error=${encodeURIComponent(error instanceof Error ? error.message : "Images could not be checked")}`); }
  if (!["cancel","return","exchange","account_deletion"].includes(requestType) || reason.length < 3 || reason.length > 120 || details.length > 2000) {
    redirect(`${requestPath}?error=${encodeURIComponent("Check the request type, reason and details.")}`);
  }
  if (images.length && !["return","exchange"].includes(requestType)) redirect(`${requestPath}?error=Images+can+only+be+attached+to+return+or+exchange+requests`);
  if (orderId && !/^[0-9a-f-]{36}$/i.test(orderId)) redirect(`${requestPath}?error=Choose+a+valid+order`);
  let requestImagePaths: string[] = [];
  if (images.length) {
    try { requestImagePaths = await uploadCustomerImages("customer-request-images", user.id, images); }
    catch (error) { redirect(`${requestPath}?error=${encodeURIComponent(error instanceof Error ? error.message : "Images could not be uploaded")}`); }
  }
  const requestArgs = {
    p_request_type: requestType,
    p_order_id: orderId,
    p_reason: reason,
    p_details: details || null,
    p_request_images: requestImagePaths,
    p_privacy_notice_version: PRIVACY_NOTICE_VERSION,
    p_privacy_consent_purpose: requestType === "account_deletion" ? "account_deletion" : "order_request",
  };
  const { data: customerRequestId, error } = await supabase.rpc("create_customer_request_with_consent", requestArgs);
  if (error) {
    if (requestImagePaths.length) await removeCustomerImages("customer-request-images", requestImagePaths);
    console.error("Customer request could not be saved", { code: error.code, message: error.message });
    const message = error.message.toLowerCase();
    const customerMessage = message.includes("out for delivery")
      ? "This order can no longer be cancelled."
      : message.includes("after delivery")
        ? "Returns and exchanges can be requested after delivery."
        : message.includes("not available on this account")
          ? "This order is no longer available for a request from this account. Refresh and choose an eligible order."
          : message.includes("request reason")
            ? "Enter a reason of at least three characters."
            : error.code === "PGRST202" || message.includes("schema cache")
              ? "The request service is updating. Please try again shortly."
              : "Your request could not be submitted. Check the order and try again.";
    redirect(`${requestPath}?error=${encodeURIComponent(customerMessage)}`);
  }
  const requestLabel = ({ cancel: "cancellation", return: "return", exchange: "exchange", account_deletion: "account deletion" } as const)[requestType as "cancel" | "return" | "exchange" | "account_deletion"];
  after(() => sendAdminPush({ title: `New ${requestLabel} request`, body: "A customer submitted a request. Open the customer request queue to review it.", url: "/admin/requests", tag: `customer-request-${customerRequestId || randomUUID()}` }));
  revalidatePath("/account/requests");
  revalidatePath("/account/privacy");
  revalidatePath("/admin/requests");
  redirect(`${requestPath}?message=Request+sent+to+BlitzKart`);
}

export async function markCustomerNotificationReadAction(form: FormData) {
  const supabase = await createSupabaseServerClient();
  const { data: { user } } = await supabase.auth.getUser();
  if (!user) redirect("/login?next=%2Faccount%2Fnotifications");
  const id = str(form,"notification_id");
  if (!/^[0-9a-f-]{36}$/i.test(id)) redirect("/account/notifications?error=Invalid+notification");
  const { error } = await supabase.rpc("mark_customer_notification_read", { p_notification_id: id });
  if (error) redirect("/account/notifications?error=Notification+could+not+be+updated");
  revalidatePath("/account/notifications");
  redirect("/account/notifications?message=Notification+marked+as+read");
}

export async function updateCustomerRequestAction(form: FormData) {
  const { supabase } = await adminContext();
  const id = str(form,"request_id");
  const status = str(form,"status");
  if (!/^[0-9a-f-]{36}$/i.test(id) || !["open","in_progress","approved","rejected","completed"].includes(status)) {
    redirect("/admin/requests?error=Invalid+request+update");
  }
  const { error } = await supabase.rpc("admin_update_customer_request", { p_request_id: id, p_status: status });
  if (error) {
    console.error("Customer request update failed", { code: error.code, message: error.message });
    redirect(`/admin/requests?error=${encodeURIComponent(error.message.includes("refund") ? "Paid orders need a refund workflow before cancellation can be approved." : error.message.includes("out for delivery") || error.message.includes("cancelled") ? "This order can no longer be cancelled." : error.message.includes("delivered") ? "Return or exchange approval requires a delivered order." : "The request could not be updated. Review its current order status and try again.")}`);
  }
  revalidatePath("/admin/requests");
  revalidatePath("/admin/orders");
  revalidatePath("/account/requests");
  revalidatePath("/account/notifications");
  redirect("/admin/requests?message=Request+updated");
}

export async function updateReturnStatusAction(form: FormData) {
  const { supabase } = await adminContext();
  const orderId = str(form,"order_id");
  const status = str(form,"return_status");
  const note = str(form,"note").slice(0,500);
  if (!/^[0-9a-f-]{36}$/i.test(orderId) || !["out_for_pickup","returned_successfully"].includes(status)) {
    redirect(`/admin/orders/${encodeURIComponent(orderId)}?error=Invalid+return+status+update`);
  }
  const { error } = await supabase.rpc("admin_update_return_status", { p_order_id: orderId, p_status: status, p_note: note || null });
  if (error) {
    console.error("Admin return status update failed", { code: error.code, message: error.message });
    redirect(`/admin/orders/${orderId}?error=Return+status+must+follow+the+recorded+workflow`);
  }
  revalidatePath(`/admin/orders/${orderId}`);
  revalidatePath(`/account/orders/${orderId}`);
  revalidatePath("/admin/requests");
  redirect(`/admin/orders/${orderId}?message=Return+status+updated`);
}

export async function deleteCustomerRequestAction(form: FormData) {
  const { supabase } = await adminContext();
  const id = str(form, "request_id");
  if (!/^[0-9a-f-]{36}$/i.test(id)) redirect("/admin/requests?error=Invalid+customer+request");
  const { data: request, error: lookupError } = await supabase.from("customer_requests").select("request_images").eq("id", id).maybeSingle();
  if (lookupError || !request) redirect("/admin/requests?error=Customer+request+could+not+be+found");
  const { error } = await supabase.rpc("admin_delete_customer_request", { p_request_id: id });
  if (error) redirect(`/admin/requests?error=${encodeURIComponent(error.message.includes("schema cache") ? "Apply database migration 0017, then try again." : "Customer request could not be deleted.")}`);
  if (request.request_images?.length) {
    const { error: storageError } = await createSupabaseAdminClient().storage.from("customer-request-images").remove(request.request_images);
    if (storageError) console.error("Archived request image cleanup failed", { requestId: id, message: storageError.message });
  }
  revalidatePath("/admin/requests"); revalidatePath("/account/requests");
  redirect("/admin/requests?message=Customer+request+deleted+from+the+active+queue");
}

export async function deleteSupportRequestAction(form: FormData) {
  const { supabase } = await adminContext();
  const id = str(form, "request_id");
  if (!/^[0-9a-f-]{36}$/i.test(id)) redirect("/admin/support?error=Invalid+support+request");
  const { error } = await supabase.rpc("admin_delete_support_request", { p_request_id: id });
  if (error) redirect(`/admin/support?error=${encodeURIComponent(error.message.includes("schema cache") ? "Apply database migration 0017, then try again." : "Support request could not be deleted.")}`);
  revalidatePath("/admin/support");
  redirect("/admin/support?message=Support+request+deleted+from+the+active+queue");
}

export async function createAdminOrderAction(form: FormData): Promise<string> {
  const { supabase } = await adminContext();
  const email = str(form, "customer_email").toLowerCase();
  const addressId = str(form, "address_id");
  const method = str(form, "delivery_method");
  const orderStatus = str(form, "order_status") || "pending";
  const rawLines = str(form, "lines");
  const discount = num(form, "discount", 0);
  const note = str(form, "admin_note");
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email) || !/^[0-9a-f-]{36}$/i.test(addressId) || !["blitz", "standard"].includes(method)) {
    throw new Error("Choose a registered customer, saved address and available delivery method.");
  }
  if (discount < 0 || discount > 9999999999.99 || note.length > 1000 || rawLines.length > 20000) throw new Error("Check the discount and admin note values.");
  let lines: unknown;
  try { lines = JSON.parse(rawLines); } catch { throw new Error("The selected products could not be read. Refresh and try again."); }
  if (!Array.isArray(lines) || !lines.length || lines.length > 50) throw new Error("Add at least one product to the order.");
  const { data, error } = await supabase.rpc("admin_create_order", {
    p_customer_email: email, p_address_id: addressId, p_lines: lines,
    p_delivery_method: method, p_discount: discount, p_order_status: orderStatus, p_admin_note: note || null,
  });
  if (error || !data) {
    console.error("Admin-created order failed", { code: error?.code, message: error?.message });
    const message = error?.code === "PGRST202" || error?.message.toLowerCase().includes("schema cache")
      ? "Apply database migration 0017, then retry."
      : error?.message || "Order could not be created.";
    throw new Error(message);
  }
  revalidatePath("/admin/orders"); revalidatePath("/admin/analytics"); revalidatePath("/account/orders"); revalidatePath("/account/notifications");
  return String(data);
}

export async function createAdminReturnAction(form: FormData): Promise<string> {
  const { supabase } = await adminContext();
  const orderId = str(form, "order_id");
  const email = str(form, "customer_email").toLowerCase();
  const reason = str(form, "reason");
  const notes = str(form, "admin_notes");
  const initialStatus = str(form, "initial_status") || "return_requested";
  const rawItems = str(form, "items");
  if (!/^[0-9a-f-]{36}$/i.test(orderId) || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email) || reason.length < 3 || reason.length > 120 || notes.length > 2000 || rawItems.length > 10000) {
    throw new Error("Check the order, customer email, reason and notes.");
  }
  let items: unknown;
  try { items = JSON.parse(rawItems); } catch { throw new Error("The selected return items could not be read."); }
  if (!Array.isArray(items) || !items.length || items.length > 50) throw new Error("Select at least one product and quantity.");
  const { data, error } = await supabase.rpc("admin_create_return", {
    p_order_id: orderId, p_customer_email: email, p_items: items, p_reason: reason,
    p_admin_notes: notes || null, p_initial_status: initialStatus,
  });
  if (error || !data) {
    console.error("Admin-created return failed", { code: error?.code, message: error?.message });
    const message = error?.code === "PGRST202" || error?.message.toLowerCase().includes("schema cache")
      ? "Apply database migration 0017, then retry."
      : error?.message || "Return could not be created.";
    throw new Error(message);
  }
  revalidatePath("/admin/requests"); revalidatePath("/account/requests"); revalidatePath(`/account/orders/${orderId}`); revalidatePath("/account/notifications");
  return String(data);
}

export async function updateAdminCreatedReturnAction(form: FormData) {
  const { supabase } = await adminContext();
  const requestId = str(form, "request_id");
  const status = str(form, "return_status");
  const note = str(form, "note").slice(0, 500);
  if (!/^[0-9a-f-]{36}$/i.test(requestId) || !["return_requested","return_approved","return_pickup_scheduled","item_received","refund_initiated","refunded","return_rejected"].includes(status)) {
    redirect("/admin/requests?error=Invalid+return+status+update");
  }
  const { data: request } = await supabase.from("customer_requests").select("order_id").eq("id", requestId).maybeSingle();
  const { error } = await supabase.rpc("admin_update_created_return", { p_request_id: requestId, p_status: status, p_note: note || null });
  if (error) redirect(`/admin/requests?error=${encodeURIComponent(error.message.includes("schema cache") ? "Apply database migration 0017, then try again." : error.message)}`);
  revalidatePath("/admin/requests"); revalidatePath("/account/requests"); revalidatePath("/account/notifications");
  if (request?.order_id) revalidatePath(`/account/orders/${request.order_id}`);
  redirect("/admin/requests?message=Return+status+updated");
}

export async function initiateOrderRefundAction(form: FormData) {
  const { supabase } = await adminContext();
  const orderId = str(form,"order_id");
  if (!/^[0-9a-f-]{36}$/i.test(orderId)) redirect("/admin/orders?error=Choose+a+valid+order");
  const { data, error } = await supabase.rpc("admin_prepare_order_refund", { p_order_id: orderId });
  const prepared = Array.isArray(data) ? data[0] : null;
  if (error || !prepared) {
    redirect(`/admin/orders/${orderId}?error=${encodeURIComponent(error?.message.includes("already active") ? "A refund is already pending or has been completed for this order." : "Only a live, paid Razorpay order can be refunded.")}`);
  }
  const admin = createSupabaseAdminClient();
  let refund;
  try {
    refund = await findRazorpayRefundByReceipt(prepared.payment_id, Number(prepared.amount_paise), prepared.receipt)
      ?? await createRazorpayRefund({ paymentId: prepared.payment_id, amountPaise: Number(prepared.amount_paise), receipt: prepared.receipt, orderId, orderNumber: prepared.order_number });
    if (refund.status === "processed") {
      // Confirm terminal completion with a fresh Razorpay GET before recording it as refunded.
      refund = await fetchRazorpayRefund(refund.id, { paymentId: prepared.payment_id, amountPaise: Number(prepared.amount_paise), receipt: prepared.receipt });
    }
    const { error: saveError } = await admin.rpc("record_razorpay_refund_response", {
      p_refund_record_id: prepared.refund_record_id,
      p_refund_id: refund.id,
      p_payment_id: refund.paymentId,
      p_amount_paise: refund.amountPaise,
      p_status: refund.status,
      p_failure_details: refund.failureReason,
    });
    if (saveError) throw new Error("Razorpay confirmed the refund, but BlitzKart could not save its status. The webhook will reconcile it.");
  } catch (error) {
    if (error instanceof RazorpayApiError && error.definitiveRejection) {
      await admin.rpc("fail_razorpay_refund_attempt", { p_refund_record_id: prepared.refund_record_id, p_failure_details: "Razorpay rejected the refund request. Review the payment in Razorpay and contact support if needed." });
      redirect(`/admin/orders/${orderId}?error=Razorpay+rejected+the+refund+request`);
    }
    console.error("Razorpay refund response needs reconciliation", { orderId, message: error instanceof Error ? error.message : "Unknown provider error" });
    redirect(`/admin/orders/${orderId}?error=Refund+submission+is+being+confirmed.+Check+the+refund+status+again+shortly`);
  }
  revalidatePath(`/admin/orders/${orderId}`);
  revalidatePath("/admin/orders");
  revalidatePath(`/account/orders/${orderId}`);
  revalidatePath("/account/notifications");
  redirect(`/admin/orders/${orderId}?message=${encodeURIComponent(refund.status === "processed" ? "Razorpay confirmed the refund." : refund.status === "failed" ? "Razorpay reported a refund failure." : "Refund initiated with Razorpay.")}`);
}

export async function deleteCustomerAccountAction(form: FormData) {
  const { supabase } = await adminContext();
  const requestId = str(form,"request_id");
  if (!/^[0-9a-f-]{36}$/i.test(requestId)) redirect("/admin/requests?error=Invalid+deletion+request");
  const { error } = await supabase.rpc("admin_delete_customer_account", { p_request_id: requestId });
  if (error) {
    console.error("Customer account deletion failed", { code: error.code, message: error.message });
    redirect("/admin/requests?error=The account was not removed. Check that an active customer deletion request exists.");
  }
  revalidatePath("/admin/requests");
  revalidatePath("/admin/customers");
  revalidatePath("/admin/orders");
  revalidatePath("/admin");
  redirect("/admin/requests?message=Account+removed.+Order+records+were+retained+with+personal+delivery+details+erased.");
}

export async function deleteOrderAction(form: FormData) {
  const { supabase } = await adminContext();
  const id = str(form,"order_id");
  if (!/^[0-9a-f-]{36}$/i.test(id)) redirect("/admin/orders?error=Invalid+order+reference");
  const { error } = await supabase.rpc("admin_delete_order", { p_order_id: id });
  if (error) {
    console.error("Admin order deletion failed", { code: error.code, message: error.message });
    redirect("/admin/orders?error=The order could not be removed. Check its current status and try again.");
  }
  revalidatePath("/admin/orders");
  revalidatePath("/admin/deliveries");
  revalidatePath("/admin/sourcing");
  revalidatePath("/admin/analytics");
  revalidatePath("/account/orders");
  revalidatePath("/admin");
  redirect("/admin/orders?message=Order+and+its+tracking+record+deleted");
}

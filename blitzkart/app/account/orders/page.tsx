import { redirect } from "next/navigation";
import { AccountLayout, type AccountIdentity } from "@/components/account-layout";
import { CustomerOrderHistory, type CustomerOrderHistoryOrder, type CustomerOrderHistoryItem } from "@/components/customer-order-history";
import { getSupabaseUserSession } from "@/lib/supabase/session";
import { formatDateTime } from "@/lib/datetime";
import type { Product } from "@/lib/types";

export default async function OrderHistoryPage() {
  if (!process.env.NEXT_PUBLIC_SUPABASE_URL || !process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY) return <div className="wrap"><h1 className="page-title">My Orders</h1><div className="notice">Supabase is not configured.</div></div>;
  const { supabase, user } = await getSupabaseUserSession();
  if (!user) redirect("/login?next=%2Faccount%2Forders");

  const [{ data: rows, error }, { data: profile }] = await Promise.all([
    supabase.from("orders")
      .select("id,order_number,status,payment_status,payment_environment,total,created_at,order_source")
      .eq("customer_id", user.id).order("created_at", { ascending: false }),
    supabase.from("profiles").select("full_name,phone").eq("id", user.id).maybeSingle(),
  ]);
  const metadataName = typeof user.user_metadata?.full_name === "string" ? user.user_metadata.full_name : "";
  const metadataPhone = typeof user.user_metadata?.phone === "string" ? user.user_metadata.phone : "";
  const identity: AccountIdentity = {
    fullName: profile?.full_name?.trim() || metadataName || user.email || "BlitzKart customer",
    phone: profile?.phone || metadataPhone || "Add a mobile number",
    profileFullName: profile?.full_name || metadataName,
    profilePhone: profile?.phone || metadataPhone,
  };
  const orders = rows ?? [];
  const orderIds = orders.map((order) => order.id);
  const { data: rawItems } = orderIds.length
    ? await supabase.from("order_items").select("order_id,product_id,product_name,quantity,product:products!order_items_product_id_fkey(id,name,slug,description,sku,selling_price,original_price,is_featured,category_id,product_images(image_url,alt_text,position),inventory(quantity,reserved_quantity,low_stock_threshold))").in("order_id", orderIds)
    : { data: [] };
  type JoinedOrderItem = { order_id: string; product_id: string | null; product_name: string; quantity: number; product: Product | Product[] | null };
  const itemsByOrder = new Map<string, CustomerOrderHistoryItem[]>();
  for (const item of (rawItems ?? []) as unknown as JoinedOrderItem[]) {
    const current = itemsByOrder.get(item.order_id) ?? [];
    const joinedProduct = Array.isArray(item.product) ? item.product[0] : item.product;
    const product = joinedProduct ? {
      ...joinedProduct,
      product_images: (joinedProduct.product_images ?? []).slice().sort((a, b) => a.position - b.position),
      product_delivery_charge: joinedProduct.product_delivery_charge ?? null,
    } : null;
    current.push({ product_id: item.product_id, product_name: item.product_name, quantity: Number(item.quantity) || 0, product });
    itemsByOrder.set(item.order_id, current);
  }
  const orderCards: CustomerOrderHistoryOrder[] = orders.map((order) => ({
    id: order.id,
    order_number: order.order_number,
    status: order.status,
    payment_status: order.payment_status,
    payment_environment: order.payment_environment,
    order_source: order.order_source,
    total: Number(order.total),
    created_label: formatDateTime(order.created_at),
    items: itemsByOrder.get(order.id) ?? [],
  }));

  return <AccountLayout active="orders" identity={identity}><CustomerOrderHistory orders={orderCards} error={Boolean(error)}/></AccountLayout>;
}

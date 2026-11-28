import { redirect } from "next/navigation";
import { AccountLayout } from "@/components/account-layout";
import { CustomerOrderHistory, type CustomerOrderHistoryOrder, type CustomerOrderHistoryItem } from "@/components/customer-order-history";
import { createSupabaseServerClient } from "@/lib/supabase/server";
import { formatDateTime } from "@/lib/datetime";
import type { Product } from "@/lib/types";

export default async function OrderHistoryPage() {
  if (!process.env.NEXT_PUBLIC_SUPABASE_URL || !process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY) return <div className="wrap"><h1 className="page-title">My Orders</h1><div className="notice">Supabase is not configured.</div></div>;
  const supabase = await createSupabaseServerClient();
  const { data: { user } } = await supabase.auth.getUser();
  if (!user) redirect("/login?next=%2Faccount%2Forders");

  const { data: rows, error } = await supabase.from("orders")
    .select("id,order_number,status,payment_status,payment_environment,total,created_at,order_source")
    .eq("customer_id", user.id).order("created_at", { ascending: false });
  const orders = rows ?? [];
  const orderIds = orders.map((order) => order.id);
  const { data: rawItems } = orderIds.length
    ? await supabase.from("order_items").select("order_id,product_id,product_name,quantity").in("order_id", orderIds)
    : { data: [] };
  const productIds = [...new Set((rawItems ?? []).map((item) => item.product_id).filter((id): id is string => Boolean(id)))];
  const { data: rawProducts } = productIds.length
    ? await supabase.from("products").select("id,name,slug,description,specifications,sku,selling_price,original_price,is_featured,category_id,categories(name,slug),product_images(image_url,alt_text,position),inventory(quantity,reserved_quantity,low_stock_threshold)").in("id", productIds)
    : { data: [] };
  const products = new Map<string, Product>((rawProducts ?? []).map((product: any) => [product.id, {
    ...product,
    product_images: (product.product_images ?? []).slice().sort((a: any, b: any) => a.position - b.position),
  } as Product] as [string, Product]));
  const itemsByOrder = new Map<string, CustomerOrderHistoryItem[]>();
  for (const item of rawItems ?? []) {
    const current = itemsByOrder.get(item.order_id) ?? [];
    current.push({ product_id: item.product_id, product_name: item.product_name, quantity: Number(item.quantity) || 0, product: item.product_id ? products.get(item.product_id) ?? null : null });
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

  return <AccountLayout active="orders"><CustomerOrderHistory orders={orderCards} error={Boolean(error)}/></AccountLayout>;
}

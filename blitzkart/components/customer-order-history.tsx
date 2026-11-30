"use client";

import Image from "next/image";
import Link from "next/link";
import { useState } from "react";
import { ArrowRight, CheckCircle2, Clock3, Package, Truck } from "lucide-react";
import { useCart } from "@/components/cart-provider";
import { availableStock, type Product } from "@/lib/types";

export type CustomerOrderHistoryItem = { product_id: string | null; product_name: string; quantity: number; product: Product | null };
export type CustomerOrderHistoryOrder = {
  id: string;
  order_number: string;
  status: string;
  payment_status: string;
  payment_environment: string | null;
  order_source: string | null;
  total: number;
  created_label: string;
  items: CustomerOrderHistoryItem[];
};

const filterOptions = [
  { id: "all", label: "All Orders" },
  { id: "ongoing", label: "Ongoing" },
  { id: "delivered", label: "Delivered" },
  { id: "cancelled", label: "Cancelled" },
] as const;
type Filter = typeof filterOptions[number]["id"];

function orderIsInFilter(order: CustomerOrderHistoryOrder, filter: Filter) {
  if (filter === "all") return true;
  if (filter === "delivered" || filter === "cancelled") return order.status === filter;
  return !["delivered", "cancelled"].includes(order.status);
}

function StatusBadge({ status }: { status: string }) {
  const label = status.replaceAll("_", " ").replace(/\b\w/g, (letter) => letter.toUpperCase());
  const icon = status === "delivered" ? <CheckCircle2 size={15}/> : status === "out_for_delivery" ? <Truck size={15}/> : <Clock3 size={15}/>;
  return <span className={`account-order-badge account-order-badge--${status}`}>{icon}{label}</span>;
}

function OrderAgainButton({ items }: { items: CustomerOrderHistoryItem[] }) {
  const { lines, add, openDrawer } = useCart();
  const [message, setMessage] = useState("");
  const availableItems = items.flatMap((item) => {
    if (!item.product) return [];
    const alreadyInCart = lines.find((line) => line.product.id === item.product!.id)?.quantity ?? 0;
    const amount = Math.max(0, Math.min(item.quantity, availableStock(item.product) - alreadyInCart, 50 - alreadyInCart));
    return amount > 0 ? [{ product: item.product, quantity: amount }] : [];
  });

  function reorder() {
    if (!availableItems.length) {
      setMessage("These products are currently unavailable.");
      return;
    }
    for (const item of availableItems) for (let count = 0; count < item.quantity; count += 1) add(item.product);
    setMessage("Available items added to your cart.");
    openDrawer();
  }

  return <div className="account-order-action-wrap">
    <button className="btn btn-outline account-order-action account-order-action--again" type="button" onClick={reorder} disabled={!availableItems.length}>Order Again <ArrowRight size={15}/></button>
    {message ? <span className="account-order-action-message" role="status">{message}</span> : !availableItems.length ? <span className="account-order-action-message">Currently unavailable</span> : null}
  </div>;
}

export function CustomerOrderHistory({ orders, error }: { orders: CustomerOrderHistoryOrder[]; error?: boolean }) {
  const [filter, setFilter] = useState<Filter>("all");
  const counts: Record<Filter, number> = {
    all: orders.length,
    ongoing: orders.filter((order) => orderIsInFilter(order, "ongoing")).length,
    delivered: orders.filter((order) => order.status === "delivered").length,
    cancelled: orders.filter((order) => order.status === "cancelled").length,
  };
  const visibleOrders = orders.filter((order) => orderIsInFilter(order, filter));

  return <div className="order-history-page account-orders-dashboard">
    <header className="account-orders-heading"><div><span className="section-kicker">YOUR BLITZKART ACCOUNT</span><h1>My Orders</h1><p>Track, manage and view your past orders.</p><p className="account-orders-contact">Order help: <a href="mailto:orders@blitzkart.store">orders@blitzkart.store</a></p></div><Link className="btn btn-outline account-shop-link" href="/products">Shop products <ArrowRight size={15}/></Link></header>
    <div className="account-order-filters" role="tablist" aria-label="Filter orders">
      {filterOptions.map((option) => <button key={option.id} className={filter === option.id ? "is-active" : ""} type="button" role="tab" aria-selected={filter === option.id} onClick={() => setFilter(option.id)}>{option.label}<span>{counts[option.id]}</span></button>)}
    </div>
    {error ? <div className="error account-orders-error" role="alert">Order history couldn’t be loaded. Please try again.</div> : visibleOrders.length ? <div className="account-orders-list">
      {visibleOrders.map((order) => {
        const firstItem = order.items[0];
        const itemCount = order.items.reduce((sum, item) => sum + Number(item.quantity || 0), 0);
        const productNames = order.items.length > 1 ? `${firstItem?.product_name || "Order"} and ${order.items.length - 1} more ${order.items.length - 1 === 1 ? "item" : "items"}` : firstItem?.product_name || "Order details";
        const productImage = firstItem?.product?.product_images?.slice().sort((a, b) => a.position - b.position)[0];
        const link = `/account/orders/${order.id}`;
        return <article className="account-order-card" key={order.id}>
          <Link className="account-order-product" href={link} aria-label={`View ${productNames}`}>
            <span className="account-order-image">{productImage ? <Image src={productImage.image_url} alt={productImage.alt_text || firstItem?.product_name || ""} fill sizes="(max-width: 700px) 68px, 84px"/> : <Package size={27}/>}</span>
            <span className="account-order-copy"><StatusBadge status={order.status}/><strong>{productNames}</strong><small>{itemCount} {itemCount === 1 ? "item" : "items"} · Placed {order.created_label}</small>{order.payment_environment === "sandbox" || order.order_source === "admin" ? <span className="account-order-notes">{order.payment_environment === "sandbox" ? "Test order" : "Created by BlitzKart"}</span> : null}</span>
          </Link>
          <div className="account-order-summary"><strong>{new Intl.NumberFormat("en-IN", { style: "currency", currency: "INR", maximumFractionDigits: 2 }).format(order.total)}</strong><Link href={link} className="account-order-details">View details <ArrowRight size={15}/></Link>{order.status === "delivered" ? <OrderAgainButton items={order.items}/> : order.status === "out_for_delivery" ? <Link className="btn account-order-action account-order-action--track" href={link}><Truck size={15}/> Track Order</Link> : <Link className="btn btn-outline account-order-action" href={link}>View Details</Link>}</div>
        </article>;
      })}
    </div> : <section className="account-orders-empty"><span className="account-orders-empty-icon"><Package size={23}/></span><h2>{orders.length ? `No ${filter === "ongoing" ? "ongoing" : filter} orders` : "No orders yet"}</h2><p>{orders.length ? "Try another filter to see more of your order history." : "Your orders and delivery updates will appear here after checkout."}</p>{orders.length ? <button type="button" className="btn btn-outline" onClick={() => setFilter("all")}>Show all orders</button> : <Link className="btn" href="/products">Browse products <ArrowRight size={15}/></Link>}</section>}
  </div>;
}

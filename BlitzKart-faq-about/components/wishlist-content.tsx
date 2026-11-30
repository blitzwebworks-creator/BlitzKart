"use client";

import Link from "next/link";
import { ArrowRight, Heart } from "lucide-react";
import { ProductCard } from "@/components/product-card";
import { useWishlist } from "@/components/wishlist-provider";
import type { Product } from "@/lib/types";

export function WishlistContent({ products, loadError }: { products: Product[]; loadError: boolean }) {
  const { productIds, ready } = useWishlist();
  if (loadError) return <div className="notice" role="status">Your wishlist couldn’t be loaded. Please try again later.</div>;
  if (!ready) return <div className="wishlist-loading" role="status">Loading your saved products…</div>;
  const savedProducts = products.filter((product) => productIds.includes(product.id));
  if (!savedProducts.length) return <section className="account-orders-empty"><span className="account-orders-empty-icon"><Heart size={23}/></span><h2>Your wishlist is empty</h2><p>Save products you like with the heart button and find them here later.</p><Link className="btn" href="/products">Browse products <ArrowRight size={15}/></Link></section>;
  return <div className="product-grid wishlist-product-grid">{savedProducts.map((product) => <ProductCard key={product.id} product={product}/>)}</div>;
}

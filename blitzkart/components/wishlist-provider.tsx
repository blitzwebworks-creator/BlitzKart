"use client";

import { createContext, useCallback, useContext, useEffect, useMemo, useState, type ReactNode } from "react";

type WishlistValue = {
  productIds: string[];
  ready: boolean;
  isSaved: (productId: string) => boolean;
  toggle: (productId: string) => Promise<boolean>;
};
const WishlistContext = createContext<WishlistValue | null>(null);

export function WishlistProvider({ children }: { children: ReactNode }) {
  const [productIds, setProductIds] = useState<string[]>([]);
  const [ready, setReady] = useState(false);

  const refresh = useCallback(async () => {
    try {
      const response = await fetch("/api/wishlist", { cache: "no-store" });
      const value = await response.json() as { authenticated?: boolean; productIds?: string[] };
      if (!response.ok) return;
      setProductIds(value.authenticated ? value.productIds ?? [] : []);
    } finally {
      setReady(true);
    }
  }, []);

  useEffect(() => {
    let active = true;
    const load = () => { if (active) void refresh().catch(() => setReady(true)); };
    load();
    const interval = window.setInterval(load, 30_000);
    window.addEventListener("focus", load);
    window.addEventListener("blitzkart:session-changed", load);
    document.addEventListener("visibilitychange", load);
    return () => { active = false; window.clearInterval(interval); window.removeEventListener("focus", load); window.removeEventListener("blitzkart:session-changed", load); document.removeEventListener("visibilitychange", load); };
  }, [refresh]);

  const isSaved = useCallback((productId: string) => productIds.includes(productId), [productIds]);
  const toggle = useCallback(async (productId: string) => {
    const action = productIds.includes(productId) ? "remove" : "add";
    const response = await fetch("/api/wishlist", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ product_id: productId, action }),
    });
    const value = await response.json() as { saved?: boolean; error?: string };
    if (!response.ok) {
      const error = new Error(value.error || "Wishlist could not be updated.") as Error & { status?: number };
      error.status = response.status;
      throw error;
    }
    setProductIds((current) => value.saved ? current.includes(productId) ? current : [...current, productId] : current.filter((id) => id !== productId));
    return Boolean(value.saved);
  }, [productIds]);

  const value = useMemo(() => ({ productIds, ready, isSaved, toggle }), [productIds, ready, isSaved, toggle]);
  return <WishlistContext.Provider value={value}>{children}</WishlistContext.Provider>;
}

export function useWishlist() {
  const value = useContext(WishlistContext);
  if (!value) throw new Error("WishlistProvider is missing");
  return value;
}

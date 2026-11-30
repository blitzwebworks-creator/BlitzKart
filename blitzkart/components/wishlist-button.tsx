"use client";

import { useState } from "react";
import { usePathname, useRouter } from "next/navigation";
import { Heart } from "lucide-react";
import { useWishlist } from "@/components/wishlist-provider";

export function WishlistButton({ productId, className = "" }: { productId: string; className?: string }) {
  const { isSaved, ready, toggle } = useWishlist();
  const router = useRouter();
  const pathname = usePathname() || "/products";
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const saved = isSaved(productId);

  async function onClick(event: React.MouseEvent<HTMLButtonElement>) {
    event.preventDefault();
    event.stopPropagation();
    if (!ready || busy) return;
    setBusy(true);
    setError("");
    try {
      await toggle(productId);
    } catch (reason) {
      const failure = reason as Error & { status?: number };
      if (failure.status === 401) {
        const next = `${pathname}${window.location.search}`;
        router.push(`/login?next=${encodeURIComponent(next)}`);
      } else setError(failure.message || "Wishlist could not be updated.");
    } finally {
      setBusy(false);
    }
  }

  return <span className={`wishlist-control ${className}`}>
    <button type="button" className={`wishlist-toggle${saved ? " is-saved" : ""}`} onClick={onClick} disabled={!ready || busy} aria-label={saved ? "Remove from wishlist" : "Add to wishlist"} aria-pressed={saved} title={saved ? "Remove from wishlist" : "Add to wishlist"}>
      <Heart size={18} fill={saved ? "currentColor" : "none"} aria-hidden="true"/>
    </button>
    {error ? <span className="wishlist-inline-error" role="status">{error}</span> : null}
  </span>;
}

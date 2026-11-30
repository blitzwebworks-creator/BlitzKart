"use client";

import { useEffect, useState } from "react";
import { MapPin, Zap } from "lucide-react";

type SavedLocation = { postal_code?: string; locality?: string } | null;
type Availability = { known?: boolean; delivery_methods?: { id: string }[]; error?: string };

export function HomeDeliveryStatus() {
  const [location, setLocation] = useState<SavedLocation>(null);
  const [blitzAvailable, setBlitzAvailable] = useState<boolean | null>(null);

  useEffect(() => {
    let active = true;
    const load = async () => {
      let saved: SavedLocation = null;
      try {
        saved = JSON.parse(localStorage.getItem("blitzkart-location") || "null") as SavedLocation;
        if (!saved || !/^\d{6}$/.test(saved.postal_code || "")) saved = null;
      } catch { saved = null; }
      if (!active) return;
      setLocation(saved);
      if (!saved?.postal_code) { setBlitzAvailable(null); return; }
      setBlitzAvailable(null);
      try {
        const response = await fetch("/api/delivery-availability", {
          method: "POST", headers: { "Content-Type": "application/json" }, cache: "no-store",
          body: JSON.stringify({ postal_code: saved.postal_code }),
        });
        const data = await response.json() as Availability;
        if (active) setBlitzAvailable(Boolean(response.ok && data.known && data.delivery_methods?.some((method) => method.id === "blitz")));
      } catch { if (active) setBlitzAvailable(null); }
    };
    void load();
    window.addEventListener("blitzkart:location-changed", load);
    window.addEventListener("storage", load);
    return () => { active = false; window.removeEventListener("blitzkart:location-changed", load); window.removeEventListener("storage", load); };
  }, []);

  return <div className="home-delivery-badges" aria-live="polite">
    <span className={`home-delivery-badge${blitzAvailable === true ? " is-available" : ""}`}><Zap size={18} fill="currentColor" aria-hidden="true"/><span><strong>{blitzAvailable === true ? "Same Day Delivery" : blitzAvailable === false ? "Blitz Delivery" : "Same Day Delivery"}</strong><small>{blitzAvailable === true ? "Available for your PIN" : blitzAvailable === false ? "Not available for this PIN" : "For supported PIN codes"}</small></span></span>
    <span className="home-delivery-badge home-delivery-area"><MapPin size={18} aria-hidden="true"/><span><strong>{location?.locality ? `Deliver to ${location.locality}` : "Delhi service area"}</strong><small>{location?.postal_code ? `PIN ${location.postal_code}` : "Check your PIN at checkout"}</small></span></span>
  </div>;
}

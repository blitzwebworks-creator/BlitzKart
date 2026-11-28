"use client";

import { useCallback, useEffect, useState } from "react";
import { Check, ChevronDown, LoaderCircle, LocateFixed, MapPin, Zap } from "lucide-react";

type Location = { postal_code: string; city: string; locality: string; delivery_charge: number; estimated_delivery_minutes: number | null; source?: "manual" | "saved-address" | "detected" };
type Lookup = { known?: boolean; available?: boolean; postal_code?: string; locality?: string; locality_options?: string[]; district?: string; state?: string; delivery_charge?: number; minimum_order_amount?: number; estimated_delivery_minutes?: number | null; delivery_methods?: { id: string; price: number; eta: string }[]; delivery_notice?: string; error?: string };
type DetectedLocation = { formatted_address: string; locality: string; city: string; state: string; postal_code: string; country: string };

export function LocationSelector() {
  const [location, setLocation] = useState<Location | null>(null);
  const [open, setOpen] = useState(false);
  const [postal, setPostal] = useState("");
  const [message, setMessage] = useState("");
  const [busy, setBusy] = useState(false);
  const [detecting, setDetecting] = useState(false);
  const [confirmingDetected, setConfirmingDetected] = useState(false);
  const [lookup, setLookup] = useState<Lookup | null>(null);
  const [locality, setLocality] = useState("");
  const [detectedLocation, setDetectedLocation] = useState<DetectedLocation | null>(null);
  const [blitzAvailability, setBlitzAvailability] = useState<"checking" | "available" | "unavailable" | "unknown">("unknown");

  const syncDefaultAddress = useCallback(async () => {
    try {
      const response = await fetch("/api/account/default-address", { cache: "no-store" });
      if (!response.ok) return;
      const result = await response.json() as { authenticated?: boolean; address?: { locality?: string; city?: string; postal_code?: string } | null };
      if (!result.authenticated) {
        setLocation((current) => {
          if (current?.source !== "saved-address") return current;
          localStorage.removeItem("blitzkart-location"); return null;
        });
        return;
      }
      const address = result.address;
      if (!address || address.city !== "New Delhi" || !/^110\d{3}$/.test(address.postal_code || "")) {
        setLocation((current) => {
          if (current?.source !== "saved-address") return current;
          localStorage.removeItem("blitzkart-location"); return null;
        });
        return;
      }
      try {
        const saved = JSON.parse(localStorage.getItem("blitzkart-location") || "null") as Location | null;
        if (saved && saved.source !== "saved-address") return;
      } catch { /* Continue with the saved account address when location storage is invalid. */ }
      const value: Location = { postal_code: address.postal_code!, city: "New Delhi", locality: address.locality || "Delhi", delivery_charge: 0, estimated_delivery_minutes: null, source: "saved-address" };
      setLocation(value);
      setPostal(value.postal_code);
      localStorage.setItem("blitzkart-location", JSON.stringify(value));
      window.dispatchEvent(new Event("blitzkart:location-changed"));
    } catch { /* Keep the last saved location if this request is temporarily unavailable. */ }
  }, []);

  useEffect(() => {
    try {
      const saved = localStorage.getItem("blitzkart-location");
      if (saved) {
        const parsed = JSON.parse(saved) as Location;
        if (parsed.city !== "New Delhi" || !/^\d{6}$/.test(parsed.postal_code) || typeof parsed.locality !== "string") { localStorage.removeItem("blitzkart-location"); return; }
        setLocation(parsed);
        setPostal(parsed.postal_code);
      }
    } catch { localStorage.removeItem("blitzkart-location"); }
    void syncDefaultAddress();
    const interval = window.setInterval(() => { void syncDefaultAddress(); }, 30_000);
    const focus = () => { void syncDefaultAddress(); };
    const openLocation = () => { setOpen(true); setMessage(""); };
    window.addEventListener("focus", focus);
    window.addEventListener("blitzkart:open-location", openLocation);
    return () => { window.clearInterval(interval); window.removeEventListener("focus", focus); window.removeEventListener("blitzkart:open-location", openLocation); };
  }, [syncDefaultAddress]);

  useEffect(() => {
    if (!location?.postal_code) { setBlitzAvailability("unknown"); return; }
    let active = true;
    setBlitzAvailability("checking");
    void fetch("/api/delivery-availability", {
      method: "POST", headers: { "Content-Type": "application/json" }, cache: "no-store",
      body: JSON.stringify({ postal_code: location.postal_code }),
    }).then(async (response) => {
      const data = await response.json() as Lookup;
      if (active) setBlitzAvailability(response.ok && data.known && data.delivery_methods?.some((method) => method.id === "blitz") ? "available" : response.ok && data.known ? "unavailable" : "unknown");
    }).catch(() => { if (active) setBlitzAvailability("unknown"); });
    return () => { active = false; };
  }, [location?.postal_code]);

  async function submit(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setMessage("");
    setLookup(null);
    setBusy(true);
    try {
      const response = await fetch("/api/delivery-availability", {
        method: "POST", headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ postal_code: postal.trim() }),
      });
      const data = await response.json();
      if (!response.ok) throw new Error(data.error || "Could not check this PIN code.");
      const result = data as Lookup;
      setLookup(result);
      if (!result.known) {
        setLocation(null);
        localStorage.removeItem("blitzkart-location");
        setMessage(result.error || "Sorry! BlitzKart is not available in your area yet.");
        return;
      }
      setLocality(result.locality_options?.includes(locality) ? locality : result.locality || "");
      if (!result.available) {
        setLocation(null);
        localStorage.removeItem("blitzkart-location");
        setMessage(result.error || "Sorry! BlitzKart is not available in your area yet.");
      }
    } catch (error) {
      setMessage(error instanceof Error ? error.message : "Could not check this PIN code.");
    } finally { setBusy(false); }
  }

  async function detectMyLocation() {
    setMessage("");
    setDetectedLocation(null);
    setLookup(null);
    if (!navigator.geolocation) {
      setMessage("Your browser does not support location detection. Enter your six-digit PIN code instead.");
      return;
    }

    setDetecting(true);
    try {
      const position = await new Promise<GeolocationPosition>((resolve, reject) => {
        navigator.geolocation.getCurrentPosition(resolve, reject, {
          enableHighAccuracy: true,
          timeout: 15000,
          maximumAge: 0,
        });
      });
      const response = await fetch("/api/location/reverse-geocode", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        cache: "no-store",
        body: JSON.stringify({ latitude: position.coords.latitude, longitude: position.coords.longitude }),
      });
      const data = await response.json() as { location?: DetectedLocation; error?: string };
      if (!response.ok || !data.location) throw new Error(data.error || "We could not identify your PIN code. Enter it manually.");
      setDetectedLocation(data.location);
      setPostal(data.location.postal_code);
    } catch (error) {
      const errorCode = typeof error === "object" && error !== null && "code" in error
        ? Number((error as { code?: unknown }).code)
        : null;
      if (errorCode !== null) {
        const geolocationMessage = errorCode === 1
          ? "Location permission was denied. You can still enter your PIN code manually."
          : errorCode === 3
            ? "Location detection took too long. Try again or enter your PIN code manually."
            : "Your device could not determine the location. Try again or enter your PIN code manually.";
        setMessage(geolocationMessage);
      } else {
        setMessage(error instanceof Error ? error.message : "Location lookup failed. Enter your PIN code manually.");
      }
    } finally {
      setDetecting(false);
    }
  }

  async function confirmDetectedLocation() {
    if (!detectedLocation || !/^\d{6}$/.test(detectedLocation.postal_code)) return;
    setMessage("");
    setConfirmingDetected(true);
    try {
      const response = await fetch("/api/delivery-availability", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        cache: "no-store",
        body: JSON.stringify({ postal_code: detectedLocation.postal_code }),
      });
      const data = await response.json() as Lookup;
      if (!response.ok) throw new Error(data.error || "We could not check delivery for this PIN code.");
      setLookup(data);
      if (!data.known || !data.available) {
        setMessage(data.error || "Delivery is not currently available for this PIN code. You can enter a different PIN code.");
        return;
      }
      const detectedName = detectedLocation.locality.trim().toLocaleLowerCase();
      const selectedLocality = data.locality_options?.find((name) => name.trim().toLocaleLowerCase() === detectedName) || data.locality || "";
      if (!selectedLocality) {
        setMessage("We could not match this address to a delivery locality. Please enter your PIN code manually.");
        return;
      }
      const value: Location = {
        postal_code: data.postal_code || detectedLocation.postal_code,
        city: "New Delhi",
        locality: selectedLocality,
        delivery_charge: Number(data.delivery_charge ?? 0),
        estimated_delivery_minutes: data.estimated_delivery_minutes ?? null,
        source: "detected",
      };
      setLocation(value);
      setPostal(value.postal_code);
      localStorage.setItem("blitzkart-location", JSON.stringify(value));
      window.dispatchEvent(new Event("blitzkart:location-changed"));
      window.dispatchEvent(new CustomEvent("blitzkart:location-confirmed", { detail: { postal_code: value.postal_code, city: value.city, locality: value.locality } }));
      setOpen(false);
      setDetectedLocation(null);
    } catch (error) {
      setMessage(error instanceof Error ? error.message : "Delivery availability could not be checked. Please try again.");
    } finally {
      setConfirmingDetected(false);
    }
  }

  function confirmLocation() {
    if (!lookup?.available || !lookup.postal_code || !locality) return;
    const value: Location = { postal_code: lookup.postal_code, city: "New Delhi", locality, delivery_charge: Number(lookup.delivery_charge), estimated_delivery_minutes: lookup.estimated_delivery_minutes ?? null, source: "manual" };
    setLocation(value);
    localStorage.setItem("blitzkart-location", JSON.stringify(value));
    window.dispatchEvent(new Event("blitzkart:location-changed"));
    setOpen(false);
    setMessage("");
    setLookup(null);
  }

  return <div className={`location${location?.estimated_delivery_minutes ? " has-estimate" : ""}`}>
    <MapPin className="location-mobile-pin" size={17} aria-hidden="true"/>
    <span>DELIVER TO</span>
    <strong>{location ? `${location.locality} · ${location.postal_code}` : "Choose your location"}</strong>
    {location ? <span className={`location-blitz-status${blitzAvailability === "available" ? " is-available" : blitzAvailability === "unavailable" ? " is-unavailable" : ""}`}><Zap size={12} fill="currentColor" aria-hidden="true"/>{blitzAvailability === "available" ? "Same day available" : blitzAvailability === "unavailable" ? "Blitz unavailable" : blitzAvailability === "checking" ? "Checking delivery" : "PIN based delivery"}</span> : null}
    {location?.estimated_delivery_minutes ? <span className="location-estimate"><Zap size={14} fill="currentColor" aria-hidden="true"/>{location.estimated_delivery_minutes} min</span> : null}
    <button className="location-trigger" type="button" aria-label={location ? "Change delivery location" : "Check delivery availability"} onClick={() => { setOpen((value) => !value); setMessage(""); }} aria-expanded={open} aria-controls="location-form">
      <ChevronDown size={16}/><span className="location-trigger-label">{location ? "Change location" : "Check availability"}</span>
    </button>
    {open ? <div className="location-popover" id="location-form" data-navigation-feedback="false">
      <button className="location-detect-button" type="button" onClick={detectMyLocation} disabled={detecting || confirmingDetected}>
        {detecting ? <LoaderCircle size={16} className="spin"/> : <LocateFixed size={16}/>} {detecting ? "Detecting location…" : "Detect my location"}
      </button>
      {detectedLocation ? <section className="location-detected-card" aria-live="polite">
        <div className="location-detected-heading"><span><Check size={15}/></span><strong>Location detected</strong></div>
        <p>{detectedLocation.locality}, {detectedLocation.city}</p>
        <p>{detectedLocation.state}, {detectedLocation.country}</p>
        {detectedLocation.formatted_address ? <small>{detectedLocation.formatted_address}</small> : null}
        <div className="location-detected-pin"><span>PIN CODE</span><strong>{detectedLocation.postal_code}</strong></div>
        <div className="location-detected-actions">
          <button className="btn btn-small" type="button" onClick={confirmDetectedLocation} disabled={confirmingDetected || detecting}>
            {confirmingDetected ? <><LoaderCircle size={14} className="spin"/> Checking delivery…</> : "Confirm location"}
          </button>
          <button className="location-change-button" type="button" onClick={() => { setDetectedLocation(null); setLookup(null); setMessage(""); document.getElementById("location-pin")?.focus(); }}>Change</button>
        </div>
      </section> : null}
      <form onSubmit={submit}><label htmlFor="location-pin">Enter your six-digit PIN code</label>
        <div><input id="location-pin" value={postal} onChange={(event) => { setPostal(event.target.value.replace(/\D/g, "").slice(0, 6)); setLookup(null); setMessage(""); }} inputMode="numeric" pattern="[0-9]{6}" maxLength={6} autoComplete="postal-code" required/><button className="btn btn-small" disabled={busy}>{busy ? <><LoaderCircle size={14} className="spin"/> Checking</> : "Check"}</button></div>
      </form>
      {!detectedLocation && lookup?.known && location?.postal_code === lookup.postal_code ? <div className="location-lookup-result location-confirmed-result" aria-live="polite">
        <p><strong>Delivery availability</strong><span>{lookup.locality}, {lookup.district} · PIN {lookup.postal_code}</span></p>
        {(["blitz", "standard"] as const).map((method) => {
          const available = lookup.delivery_methods?.some((option) => option.id === method) ?? false;
          return <div className="location-delivery-status" key={method}><span>{method === "blitz" ? "⚡ Blitz Delivery" : "🚚 Standard Delivery"}</span><strong className={available ? "is-available" : "is-unavailable"}>{available ? "Available" : "Unavailable"}</strong></div>;
        })}
        {lookup.delivery_notice ? <small>{lookup.delivery_notice}</small> : null}
      </div> : !detectedLocation && lookup?.known ? <div className="location-lookup-result"><p><strong>{lookup.district}, {lookup.state}</strong><span>{lookup.available ? "Delivery is available for this PIN code." : "Sorry! BlitzKart is not available in your area yet."}</span></p>
        {lookup.locality_options && lookup.locality_options.length > 1 ? <label className="field"><span>Select postal locality</span><select value={locality} onChange={(event) => setLocality(event.target.value)}>{lookup.locality_options.map((name) => <option key={name} value={name}>{name}</option>)}</select></label> : <p className="location-locality">{lookup.locality}</p>}
        {lookup.available ? <><p className="location-charge">Delivery fee: ₹{Number(lookup.delivery_charge).toFixed(2)}{lookup.estimated_delivery_minutes ? ` · Estimated ${lookup.estimated_delivery_minutes} minutes` : " · Delivery estimate not configured"}{lookup.minimum_order_amount ? ` · Minimum order ₹${Number(lookup.minimum_order_amount).toFixed(2)}` : ""}</p><button className="btn btn-small" type="button" onClick={confirmLocation}>Confirm location</button></> : null}
      </div> : null}
      {message ? <small className="location-message" role="status">{message}</small> : null}
    </div> : null}
  </div>;
}

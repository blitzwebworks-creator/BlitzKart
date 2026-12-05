"use client";

import { useEffect, useMemo, useState } from "react";
import { useRouter } from "next/navigation";
import Image from "next/image";
import { ArrowRight, Check, Clock3, LoaderCircle, LockKeyhole, MapPin, PackageCheck, Plus, ShieldCheck, Tag, Truck, Zap } from "lucide-react";
import { useCart } from "@/components/cart-provider";
import { money } from "@/lib/types";
import { DELHI_STATE, NEW_DELHI_CITY } from "@/lib/india";

type Provider = "razorpay";
type AddressForm = {
  recipient_name: string;
  phone: string;
  address_line1: string;
  address_line2: string;
  locality: string;
  city: string;
  state: string;
  postal_code: string;
  landmark: string;
};
export type CheckoutSavedAddress = Omit<AddressForm, "address_line2" | "landmark"> & {
  id: string;
  address_line2: string | null;
  landmark: string | null;
  is_default: boolean;
};
type Quote = {
  items: { product_id: string; name: string; quantity: number; unit_price: number; line_total: number }[];
  subtotal: number;
  discount: number;
  packaging_fee: number;
  platform_fee: number;
  handling_fee: number;
  delivery_charge: number | null;
  delivery_method: "blitz" | "standard" | null;
  estimated_delivery: string | null;
  delivery_methods: DeliveryMethod[];
  estimated_delivery_minutes: number | null;
  product_delivery_charge: number;
  total: number;
  coupon_code: string | null;
  coupon_error: string | null;
  delivery_notice?: string;
  timezone?: string;
};
type DeliveryMethod = { id: "blitz" | "standard"; name: string; description: string; price: number; eta: string };
type PostalLookup = { known?: boolean; available?: boolean; postal_code?: string; locality?: string; locality_options?: string[]; delivery_methods?: DeliveryMethod[]; delivery_notice?: string; timezone?: string; error?: string };
type RazorpayResult = { razorpay_payment_id: string; razorpay_order_id: string; razorpay_signature: string };
type RazorpayOptions = {
  key: string; order_id: string; amount: number; currency: string; name: string; description: string;
  prefill: { name: string; email: string; contact: string }; theme: { color: string };
  handler: (result: RazorpayResult) => void; modal: { ondismiss: () => void };
};
type RazorpayInstance = { open: () => void; on: (event: string, callback: (result: { error?: { description?: string } }) => void) => void };
type RazorpayWindow = Window & { Razorpay?: new (options: RazorpayOptions) => RazorpayInstance };
type CheckoutResult = {
  provider: Provider; orderId: string; orderNumber: string;
  keyId?: string; razorpayOrderId?: string; amount?: number; currency?: string;
  customer?: { name: string; email: string; phone: string };
};

function blankAddress(fullName: string, phone: string, postalCode = ""): AddressForm {
  return { recipient_name: fullName, phone, address_line1: "", address_line2: "", locality: "", city: NEW_DELHI_CITY, state: DELHI_STATE, postal_code: postalCode, landmark: "" };
}

function addressFromSaved(address: CheckoutSavedAddress): AddressForm {
  return {
    recipient_name: address.recipient_name,
    phone: address.phone,
    address_line1: address.address_line1,
    address_line2: address.address_line2 ?? "",
    locality: address.locality,
    city: address.city,
    state: address.state,
    postal_code: address.postal_code,
    landmark: address.landmark ?? "",
  };
}

function loadRazorpay() {
  const browser = window as RazorpayWindow;
  if (browser.Razorpay) return Promise.resolve(browser.Razorpay);
  return new Promise<NonNullable<RazorpayWindow["Razorpay"]>>((resolve, reject) => {
    const existing = document.querySelector<HTMLScriptElement>('script[data-razorpay-checkout="true"]');
    const script = existing ?? document.createElement("script");
    const finish = () => browser.Razorpay ? resolve(browser.Razorpay) : reject(new Error("Razorpay Checkout did not load. Check your connection and try again."));
    script.addEventListener("load", finish, { once: true });
    script.addEventListener("error", () => reject(new Error("Razorpay Checkout could not load. Try again.")), { once: true });
    if (!existing) { script.src = "https://checkout.razorpay.com/v1/checkout.js"; script.async = true; script.dataset.razorpayCheckout = "true"; document.body.appendChild(script); }
  });
}

export function CheckoutForm({
  email, fullName, phone, addresses, addressLoadError, razorpaySetupHint, enabledProviders, embedded = false, defaultAddressId = null, onPaymentResult, onAddressChange,
}: {
  email: string;
  fullName: string;
  phone: string;
  addresses: CheckoutSavedAddress[];
  addressLoadError: boolean;
  razorpaySetupHint: string;
  enabledProviders: Provider[];
  embedded?: boolean;
  defaultAddressId?: string | null;
  onPaymentResult?: () => void;
  onAddressChange?: (address: { id: string | null; postal_code: string; city: string; locality: string }) => void;
}) {
  const { lines, clear, closeDrawer, couponCode: savedCouponCode, setCouponCode: persistCouponCode, deliveryMethod: savedDeliveryMethod, setDeliveryMethod: persistDeliveryMethod } = useCart();
  const router = useRouter();
  const defaultAddress = addresses.find((address) => address.id === defaultAddressId) ?? addresses.find((address) => address.is_default) ?? addresses[0] ?? null;
  const [selectedAddressId, setSelectedAddressId] = useState<string | null>(defaultAddress?.id ?? null);
  const [address, setAddress] = useState<AddressForm>(() => defaultAddress ? addressFromSaved(defaultAddress) : blankAddress(fullName, phone));
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [quoteError, setQuoteError] = useState("");
  const [quote, setQuote] = useState<Quote | null>(null);
  const [quoteState, setQuoteState] = useState<"idle" | "loading" | "ready" | "error">("idle");
  const [couponInput, setCouponInput] = useState(savedCouponCode);
  const [appliedCoupon, setAppliedCoupon] = useState(savedCouponCode);
  const [quoteRefresh, setQuoteRefresh] = useState(0);
  const [provider, setProvider] = useState<Provider>(enabledProviders[0] || "razorpay");
  const activeProvider: Provider = embedded ? "razorpay" : provider;
  const [postalLookup, setPostalLookup] = useState<PostalLookup | null>(null);
  const [deliveryMethod, setDeliveryMethod] = useState<DeliveryMethod["id"] | null>(null);
  const [availabilityRefresh, setAvailabilityRefresh] = useState(0);

  useEffect(() => {
    if (!savedCouponCode) return;
    setCouponInput(savedCouponCode);
    setAppliedCoupon(savedCouponCode);
  }, [savedCouponCode]);

  const quoteLines = useMemo(() => lines.map(({ product, quantity }) => ({ product_id: product.id, quantity })), [lines]);

  useEffect(() => {
    if (!address.postal_code) {
      try {
        const saved = localStorage.getItem("blitzkart-location");
        const value = saved ? JSON.parse(saved) as { postal_code?: string; city?: string; locality?: string } : null;
        if (value?.city === NEW_DELHI_CITY && value.postal_code && /^110\d{3}$/.test(value.postal_code)) {
          setAddress((current) => current.postal_code ? current : { ...current, postal_code: value.postal_code!, ...(value.locality ? { locality: value.locality } : {}) });
        }
      } catch { localStorage.removeItem("blitzkart-location"); }
    }
  }, [address.postal_code]);

  useEffect(() => {
    try {
      const value = JSON.parse(localStorage.getItem("blitzkart-location") || "null") as { source?: string; postal_code?: string; city?: string; locality?: string } | null;
      if (value?.source !== "detected" || value.city !== NEW_DELHI_CITY || !/^110\d{3}$/.test(value.postal_code ?? "")) return;
      const next = { ...blankAddress(fullName || address.recipient_name, phone || address.phone, value.postal_code), locality: value.locality || "" };
      setSelectedAddressId(null);
      setAddress(next);
      onAddressChange?.({ id: null, postal_code: next.postal_code, city: next.city, locality: next.locality });
    } catch { /* Keep checkout usable if location storage cannot be read. */ }
  }, [fullName, phone, address.recipient_name, address.phone, onAddressChange]);

  useEffect(() => {
    const applyDetectedLocation = (event: Event) => {
      const detail = (event as CustomEvent<{ postal_code?: string; city?: string; locality?: string }>).detail;
      if (!detail || !/^110\d{3}$/.test(detail.postal_code ?? "") || detail.city !== NEW_DELHI_CITY) return;
      const next = selectedAddressId !== null
        ? { ...blankAddress(fullName || address.recipient_name, phone || address.phone, detail.postal_code), locality: detail.locality || "" }
        : { ...address, postal_code: detail.postal_code!, locality: detail.locality || address.locality, city: NEW_DELHI_CITY, state: DELHI_STATE };
      setSelectedAddressId(null);
      setAddress(next);
      setDeliveryMethod(null);
      persistDeliveryMethod(null);
      setQuote(null);
      setQuoteState("idle");
      onAddressChange?.({ id: null, postal_code: next.postal_code, city: next.city, locality: next.locality });
      setError("");
    };
    window.addEventListener("blitzkart:location-confirmed", applyDetectedLocation);
    return () => window.removeEventListener("blitzkart:location-confirmed", applyDetectedLocation);
  }, [selectedAddressId, fullName, phone, address, onAddressChange, persistDeliveryMethod]);

  useEffect(() => {
    const postalCode = address.postal_code.trim();
    if (!/^\d{6}$/.test(postalCode)) { setPostalLookup(null); return; }
    const controller = new AbortController();
    const timer = window.setTimeout(async () => {
      try {
        const response = await fetch("/api/delivery-availability", { method: "POST", headers: { "Content-Type": "application/json" }, cache: "no-store", signal: controller.signal, body: JSON.stringify({ postal_code: postalCode }) });
        const result = await response.json() as PostalLookup;
        if (!controller.signal.aborted && result.known && result.postal_code === postalCode) {
          setPostalLookup(result);
          const choices = result.locality_options ?? [];
          if (!choices.includes(address.locality) && result.locality) {
            setAddress((current) => current.postal_code === postalCode ? { ...current, locality: result.locality! } : current);
          }
        } else if (!controller.signal.aborted && result.postal_code === postalCode) setPostalLookup(result);
      } catch { if (!controller.signal.aborted) setPostalLookup(null); }
    }, 100);
    return () => { window.clearTimeout(timer); controller.abort(); };
  }, [address.postal_code, address.locality, availabilityRefresh]);

  useEffect(() => {
    if (!/^\d{6}$/.test(address.postal_code.trim())) return;
    const refresh = () => setAvailabilityRefresh((value) => value + 1);
    const interval = window.setInterval(refresh, 15_000);
    const onVisible = () => { if (document.visibilityState === "visible") refresh(); };
    document.addEventListener("visibilitychange", onVisible);
    return () => { window.clearInterval(interval); document.removeEventListener("visibilitychange", onVisible); };
  }, [address.postal_code]);

  useEffect(() => {
    if (postalLookup?.known !== true || postalLookup.postal_code !== address.postal_code) return;
    const methods = postalLookup.delivery_methods ?? [];
    if (savedDeliveryMethod && methods.some((method) => method.id === savedDeliveryMethod) && deliveryMethod !== savedDeliveryMethod) {
      setDeliveryMethod(savedDeliveryMethod);
      setQuote(null);
      setQuoteState("idle");
      setQuoteRefresh((value) => value + 1);
    } else if (deliveryMethod && !methods.some((method) => method.id === deliveryMethod)) {
      const next = methods[0]?.id ?? null;
      setDeliveryMethod(next);
      persistDeliveryMethod(next);
      setQuote(null);
      setQuoteState("idle");
      setQuoteRefresh((value) => value + 1);
    }
  }, [postalLookup, address.postal_code, deliveryMethod, savedDeliveryMethod, persistDeliveryMethod]);

  useEffect(() => {
    const postalCode = address.postal_code.trim();
    if (!quoteLines.length || !/^\d{6}$/.test(postalCode)) {
      setQuote(null);
      setQuoteState("idle");
      setQuoteError("");
      return;
    }

    const controller = new AbortController();
    const timeout = window.setTimeout(async () => {
      setQuoteState("loading");
      setQuoteError("");
      try {
        const response = await fetch("/api/checkout/quote", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          cache: "no-store",
          signal: controller.signal,
          body: JSON.stringify({ lines: quoteLines, postal_code: postalCode, locality: address.locality, coupon_code: appliedCoupon, ...(deliveryMethod ? { delivery_method: deliveryMethod } : {}) }),
        });
        const result = await response.json() as Quote & { error?: string };
        if (!response.ok) throw new Error(result.error || "Checkout totals could not be calculated.");
        setQuote(result);
        setQuoteState("ready");
      } catch (reason) {
        if (controller.signal.aborted) return;
        setQuote(null);
        setQuoteError(reason instanceof Error ? reason.message : "Checkout totals could not be calculated.");
        setQuoteState("error");
      }
    }, 180);

    return () => { window.clearTimeout(timeout); controller.abort(); };
  }, [address.postal_code, address.locality, appliedCoupon, deliveryMethod, quoteLines, quoteRefresh, availabilityRefresh]);

  function selectSavedAddress(saved: CheckoutSavedAddress) {
    setSelectedAddressId(saved.id);
    setAddress(addressFromSaved(saved));
    setDeliveryMethod(null);
    persistDeliveryMethod(null);
    setQuote(null);
    setQuoteState("idle");
    setError("");
    onAddressChange?.({ id: saved.id, postal_code: saved.postal_code, city: saved.city, locality: saved.locality });
  }

  function startNewAddress() {
    setSelectedAddressId(null);
    const next = blankAddress(fullName || address.recipient_name, phone || address.phone, address.postal_code);
    setAddress(next);
    setDeliveryMethod(null);
    persistDeliveryMethod(null);
    setError("");
    onAddressChange?.({ id: null, postal_code: next.postal_code, city: next.city, locality: next.locality });
  }

  function updateAddress(field: keyof AddressForm, value: string) {
    setSelectedAddressId(null);
    const next = { ...address, [field]: value };
    setAddress(next);
    onAddressChange?.({ id: null, postal_code: next.postal_code, city: next.city, locality: next.locality });
    if (field === "postal_code") { setDeliveryMethod(null); persistDeliveryMethod(null); setQuote(null); setQuoteState("idle"); setQuoteError(""); setPostalLookup(null); }
  }

  function applyCoupon() {
    const code = couponInput.trim().toUpperCase();
    if (!code) { persistCouponCode(""); setAppliedCoupon(""); setQuote(null); setQuoteState("idle"); setQuoteRefresh((value) => value + 1); return; }
    persistCouponCode(code);
    setAppliedCoupon(code);
    setQuote(null);
    setQuoteState("idle");
    setQuoteRefresh((value) => value + 1);
  }

  async function submit(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setError("");
    if (!lines.length) { setError("Your cart is empty."); return; }
    if (!enabledProviders.includes(activeProvider)) { setError("Razorpay is not configured for online payments yet."); return; }
    if (!deliveryMethod) { setError("Choose an available delivery method to continue."); return; }
    if (!quote || quoteState !== "ready" || quote.coupon_error || quote.delivery_method !== deliveryMethod || quote.delivery_charge === null) { setError(quote?.coupon_error || quoteError || "Check the delivery PIN and order total before continuing."); return; }

    setBusy(true);
    try {
      const response = await fetch("/api/checkout", {
        method: "POST", headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          payment_provider: activeProvider,
          delivery_method: deliveryMethod,
          lines: quoteLines,
          address,
          saved_address_id: selectedAddressId,
          coupon_code: appliedCoupon,
          expected_total: quote.total,
        }),
      });
      const result = await response.json() as CheckoutResult & { error?: string };
      if (!response.ok) {
        if (response.status === 409) { setQuote(null); setQuoteState("idle"); setQuoteRefresh((value) => value + 1); }
        throw new Error(result.error || "Checkout could not be started.");
      }
      if (!result.keyId || !result.razorpayOrderId || !result.amount || !result.currency || !result.customer) throw new Error("Razorpay did not return a complete checkout session.");
      const Razorpay = await loadRazorpay();
      const checkout = new Razorpay({
        key: result.keyId, order_id: result.razorpayOrderId, amount: result.amount, currency: result.currency,
        name: "BlitzKart", description: `Order ${result.orderNumber}`,
        prefill: { name: result.customer.name, email: result.customer.email, contact: result.customer.phone },
        theme: { color: "#ffd21f" },
        handler: async (payment) => {
          if (embedded) { onPaymentResult?.(); closeDrawer(); }
          try {
            const verify = await fetch("/api/payments/razorpay/verify", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ order_id: result.orderId, ...payment }) });
            clear();
            router.replace(`/checkout/confirmed?order_id=${encodeURIComponent(result.orderId)}${verify.ok ? "" : "&payment=pending"}`);
          } catch {
            clear(); router.replace(`/checkout/confirmed?order_id=${encodeURIComponent(result.orderId)}&payment=pending`);
          }
        },
        modal: { ondismiss: () => setBusy(false) },
      });
      checkout.on("payment.failed", ({ error: failure }) => { setError(failure?.description || "Payment was not completed. You can try again."); setBusy(false); });
      checkout.open();
    } catch (reason) {
      setError(reason instanceof Error ? reason.message : "Checkout could not be started."); setBusy(false);
    }
  }

  if (!lines.length) return <div className="wrap"><h1 className="page-title">Checkout</h1><div className="empty"><strong>Your cart is empty</strong><span>Add products before checkout.</span><p><button className="btn btn-outline btn-small" onClick={() => router.push("/products")}>Browse products</button></p></div></div>;

  const quotedItems = new Map<string, Quote["items"][number]>((quote?.items ?? []).map((item) => [item.product_id, item] as const));
  const quoteIsPayable = quoteState === "ready" && Boolean(quote) && quote?.delivery_method === deliveryMethod && quote?.delivery_charge !== null && Boolean(deliveryMethod) && !quote?.coupon_error;
  const canPay = quoteIsPayable && enabledProviders.includes(activeProvider) && !busy;
  const usesSavedAddress = addresses.some((saved) => saved.id === selectedAddressId);

  const availableDeliveryMethods = postalLookup?.postal_code === address.postal_code ? (postalLookup.delivery_methods ?? []) : [];

  return <div className={embedded ? "wrap checkout-page is-cart-embedded" : "wrap checkout-page"}>
    <div className="checkout-heading"><div><span className="section-kicker">SECURE CHECKOUT</span><h1>Checkout</h1><p>Choose a delivery address and the delivery option that works for you.</p></div><div className="checkout-steps checkout-steps-four" aria-label="Checkout progress"><span><i><Check size={14}/></i> Cart</span><b aria-hidden="true"/><span><i><Check size={14}/></i> Address</span><b aria-hidden="true"/><span className="is-current"><i>3</i> Delivery</span><b aria-hidden="true"/><span><i>4</i> Payment</span></div></div>
    {error ? <div className="error checkout-error" role="alert">{error}</div> : null}
    <div className="checkout-layout">
      <form className="checkout-form panel" onSubmit={submit} data-navigation-feedback="false">
        <section className="checkout-form-section">
          <div className="checkout-section-title"><span className="checkout-section-icon"><MapPin size={19}/></span><div><h2>Delivery address</h2><p>Your saved details are ready to use at checkout.</p></div></div>
          {addressLoadError ? <p className="notice checkout-address-notice" role="status">Saved addresses couldn’t be loaded. You can enter the delivery address below.</p> : null}
          {addresses.length ? <div className="checkout-address-list" role="radiogroup" aria-label="Choose a saved delivery address">
            {addresses.map((saved) => <label className={`checkout-address-option${selectedAddressId === saved.id ? " is-selected" : ""}`} key={saved.id}>
              <input type="radio" name="saved_address_choice" checked={selectedAddressId === saved.id} onChange={() => selectSavedAddress(saved)}/>
              <span className="checkout-address-radio" aria-hidden="true">{selectedAddressId === saved.id ? <Check size={13}/> : null}</span>
              <span className="checkout-address-copy"><strong>{saved.recipient_name}{saved.is_default ? <em>Default</em> : null}</strong><small>{saved.phone}</small><span>{saved.address_line1}{saved.address_line2 ? `, ${saved.address_line2}` : ""}, {saved.locality}, {saved.city} · {saved.postal_code}</span>{saved.landmark ? <small>Landmark: {saved.landmark}</small> : null}</span>
            </label>)}
            <button type="button" className={`checkout-new-address${selectedAddressId === null ? " is-selected" : ""}`} onClick={startNewAddress}><Plus size={17}/><span>Enter a different address</span></button>
          </div> : null}
          <div className={`form-grid checkout-fields${usesSavedAddress ? " is-saved-address" : ""}`}>
            <Field name="recipient_name" label="Full name" autoComplete="name" value={address.recipient_name} onChange={(value) => updateAddress("recipient_name", value)} required/>
            <Field name="phone" label="Phone number · required for delivery" type="tel" autoComplete="tel" inputMode="tel" pattern="[+]91[ -]?[6-9][0-9]{9}|[6-9][0-9]{9}" maxLength={14} value={address.phone} onChange={(value) => updateAddress("phone", value)} required/>
            <Field name="address_line1" label="Flat, house no. and building" autoComplete="address-line1" value={address.address_line1} onChange={(value) => updateAddress("address_line1", value)} required/>
            <Field name="address_line2" label="Street and area (optional)" autoComplete="address-line2" value={address.address_line2} onChange={(value) => updateAddress("address_line2", value)}/>
            {postalLookup?.known && postalLookup.postal_code === address.postal_code && postalLookup.locality_options?.length ? <label className="field"><span>Postal locality</span><select autoComplete="address-level3" value={address.locality} onChange={(event) => updateAddress("locality", event.target.value)} required>{postalLookup.locality_options.map((locality) => <option key={locality} value={locality}>{locality}</option>)}</select></label> : <Field name="locality" label="Locality" autoComplete="address-level3" value={address.locality} onChange={(value) => updateAddress("locality", value)} required/>}
            <Field name="landmark" label="Landmark (optional)" value={address.landmark} onChange={(value) => updateAddress("landmark", value)}/>
            <Field name="city" label="City" autoComplete="address-level2" value={address.city} onChange={(value) => updateAddress("city", value)} readOnly required/>
            <Field name="state" label="State / UT" autoComplete="address-level1" value={address.state} onChange={(value) => updateAddress("state", value)} readOnly required/>
            <Field name="postal_code" label="Delhi PIN code" inputMode="numeric" pattern="[0-9]{6}" maxLength={6} autoComplete="postal-code" value={address.postal_code} onChange={(value) => updateAddress("postal_code", value.replace(/\D/g, "").slice(0, 6))} required/>
          </div>
          <label className={`field checkout-email${usesSavedAddress ? " is-saved-address" : ""}`}><span>Order updates will be sent to</span><input value={email} readOnly aria-label="Email for order updates"/></label>
          <div className="checkout-coupon-row">
          <label className="field checkout-coupon"><span>Coupon code <small>Optional</small></span><input value={couponInput} onChange={(event) => { const next = event.target.value.toUpperCase(); setCouponInput(next); if (appliedCoupon) { setAppliedCoupon(""); persistCouponCode(""); setQuote(null); setQuoteState("idle"); } }} maxLength={64} autoCapitalize="characters" placeholder="Enter a coupon code"/></label>
            <button className="btn btn-outline checkout-coupon-button" type="button" onClick={applyCoupon} disabled={quoteState === "loading"}>{appliedCoupon && quote?.discount ? <><Check size={16}/> Applied</> : <><Tag size={16}/> Apply code</>}</button>
          </div>
          {quote?.coupon_error ? <p className="checkout-coupon-message is-error" role="alert">{quote.coupon_error}</p> : appliedCoupon && quote?.discount ? <p className="checkout-coupon-message"><Check size={14}/> {appliedCoupon} applied · you save {money(quote.discount)}</p> : null}
        </section>
        <section className="checkout-form-section checkout-delivery-mode-section">
          <div className="checkout-section-title"><span className="checkout-section-icon"><Truck size={20}/></span><div><h2>Choose delivery mode</h2><p>Select how you want to receive this order. Charges and availability are checked again before payment.</p></div></div>
          {!/^110\d{3}$/.test(address.postal_code) ? <p className="checkout-delivery-hint">Enter a six-digit Delhi PIN code to check which delivery options are available.</p> : postalLookup?.known !== true || postalLookup.postal_code !== address.postal_code ? <p className="checkout-delivery-hint">{postalLookup?.error || "Checking delivery availability for this PIN code…"}</p> : availableDeliveryMethods.length ? <>
            <div className="delivery-mode-options" role="radiogroup" aria-label="Choose a delivery mode">
            {availableDeliveryMethods.map((method) => {
              const selected = deliveryMethod === method.id;
              const BlitzIcon = method.id === "blitz" ? Zap : Truck;
              return <label key={method.id} className={`delivery-mode-card${selected ? " is-selected" : ""}${quoteState === "loading" && selected ? " is-updating" : ""}`}>
                <input type="radio" name="delivery_method_choice" value={method.id} checked={selected} onChange={() => { setError(""); setQuote(null); setQuoteState("idle"); setDeliveryMethod(method.id); persistDeliveryMethod(method.id); }}/>
                <span className={`delivery-mode-icon delivery-mode-icon-${method.id}`}><BlitzIcon size={25} fill={method.id === "blitz" ? "currentColor" : "none"}/></span>
                <span className="delivery-mode-copy"><strong>{method.name}<em>{method.eta}</em></strong><span>{method.description}</span><small><Clock3 size={14}/>{method.eta}</small></span>
                <strong className="delivery-mode-price">{money(method.price)}</strong><span className="delivery-mode-radio" aria-hidden="true">{selected ? <Check size={13}/> : null}</span>
              </label>;
            })}
            </div>
            {postalLookup.delivery_notice ? <p className="checkout-delivery-hint" role="status">{postalLookup.delivery_notice}</p> : null}
          </> : <p className="notice checkout-delivery-unavailable" role="status">{postalLookup?.delivery_notice || postalLookup?.error || "Sorry! Delivery is currently unavailable at your location."}</p>}
          {postalLookup?.known && postalLookup.postal_code === address.postal_code && availableDeliveryMethods.length ? <div className="checkout-delivery-location"><MapPin size={20}/><span><strong>Delivering in {postalLookup.locality || "Delhi"}</strong><small>PIN {address.postal_code} · {availableDeliveryMethods.length === 2 ? "Both delivery options are available" : `${availableDeliveryMethods[0].name} is available`} at this location.</small></span></div> : null}
        </section>
        <section className="checkout-form-section checkout-payment-section">
          <div className="checkout-section-title"><span className="checkout-section-icon"><LockKeyhole size={19}/></span><div><h2>Secure payment</h2><p>{embedded ? "Your total is checked securely before payment." : "Choose a payment provider; the final total is verified by BlitzKart before charging."}</p></div></div>
          {!embedded ? <div className="payment-provider-options">
            {enabledProviders.includes("razorpay") ? <label className={`payment-provider-option${provider === "razorpay" ? " is-selected" : ""}`}>
              <input type="radio" name="payment_provider" value="razorpay" checked={provider === "razorpay"} onChange={() => setProvider("razorpay")}/>
              <span className="payment-provider-mark payment-provider-razorpay">R</span>
              <span className="payment-provider-copy"><strong>Razorpay</strong><small>UPI, cards and netbanking</small></span>
              <span className="payment-provider-safe"><ShieldCheck size={16}/> Secure</span>
            </label> : <div className="payment-provider-option is-unavailable" aria-disabled="true">
              <span className="payment-provider-mark payment-provider-razorpay">R</span>
              <span className="payment-provider-copy"><strong>Razorpay</strong><small>{razorpaySetupHint}</small></span>
              <span className="payment-provider-status">Setup needed</span>
            </div>}
          </div> : null}
          {!enabledProviders.includes(activeProvider) ? <p className="notice" role="status">{embedded ? `Razorpay payment is unavailable right now. ${razorpaySetupHint}` : "Online payment isn’t configured yet. Add a provider’s server credentials in Vercel to accept payments."}</p> : null}
        </section>
        <button className="btn checkout-pay-button" type="submit" disabled={!canPay} aria-busy={busy || quoteState === "loading"} aria-label={busy ? "Opening Razorpay checkout" : !enabledProviders.includes(activeProvider) ? "Online payment unavailable" : quoteIsPayable ? `Continue to payment: ${money(quote!.total)}` : "Choose delivery to continue"}>
          {enabledProviders.includes(activeProvider) ? <span className="checkout-pay-logo-strip"><Image src="/payment-methods-strip.png" alt="UPI, Visa, Mastercard and RuPay" fill sizes="(max-width: 700px) 110px, 250px"/></span> : <span className="checkout-pay-unavailable-mark" aria-hidden="true"><LockKeyhole size={22}/></span>}
          <span className="checkout-pay-divider" aria-hidden="true"/>
          <span className="checkout-pay-copy"><strong>{busy ? "Opening Razorpay…" : quoteState === "loading" ? "Updating total…" : !enabledProviders.includes(activeProvider) ? "Payment unavailable" : quoteIsPayable ? `Continue to Payment · ${money(quote!.total)}` : "Choose delivery to continue"}</strong><small>{busy ? "Please keep this window open" : !enabledProviders.includes(activeProvider) ? "Please try again later" : quoteIsPayable ? "UPI, Cards, Netbanking & more" : "Select a delivery option to see your total"}</small></span>
          <span className="checkout-pay-divider checkout-pay-divider-secondary" aria-hidden="true"/>
          <span className="checkout-pay-secure"><ShieldCheck size={18}/> <span>Secure & Encrypted by Razorpay</span></span>
          <span className="checkout-pay-round">{busy || quoteState === "loading" ? <LoaderCircle size={20} className="spin" aria-hidden="true"/> : <ArrowRight size={24} aria-hidden="true"/>}</span>
        </button>
        <div className="checkout-secure-note"><span aria-hidden="true"/><p><ShieldCheck size={18}/> Payment credentials stay on <strong>BlitzKart’s server.</strong></p><span aria-hidden="true"/></div>
      </form>
      <aside className="checkout-summary panel" aria-live="polite">
        <div className="checkout-summary-heading"><div><span className="section-kicker">YOUR ORDER</span><h2>Order summary</h2></div><PackageCheck size={22}/></div>
        <div className="checkout-item-list">{lines.map(({ product, quantity }) => {
          const item = quotedItems.get(product.id);
          return <div className="checkout-item" key={product.id}><div className="checkout-item-image">{product.product_images?.[0] ? <Image fill sizes="48px" src={product.product_images[0].image_url} alt=""/> : <span>—</span>}<small>{quantity}</small></div><span>{item?.name ?? product.name}<small className="checkout-unit-price">{money(item?.unit_price ?? Number(product.selling_price))} each</small></span><strong>{money(item?.line_total ?? Number(product.selling_price) * quantity)}</strong></div>;
        })}</div>
        <div className="checkout-charge-list">
          <div><span>Items subtotal</span><strong>{quote ? money(quote.subtotal) : "—"}</strong></div>
          <div><span>Packaging fee</span><strong>{quote ? quote.packaging_fee > 0 ? money(quote.packaging_fee) : "FREE" : "—"}</strong></div>
          <div><span>Platform fee</span><strong>{quote ? quote.platform_fee > 0 ? money(quote.platform_fee) : "FREE" : "—"}</strong></div>
          <div><span>Handling fee</span><strong>{quote ? quote.handling_fee > 0 ? money(quote.handling_fee) : "FREE" : "—"}</strong></div>
          {quote?.discount ? <div className="checkout-discount-row"><span>Coupon discount</span><strong>−{money(quote.discount)}</strong></div> : appliedCoupon && quoteState === "loading" ? <div><span>Coupon</span><strong>Checking…</strong></div> : null}
          <div><span>Delivery{quote?.estimated_delivery ? <small>{quote.delivery_method === "blitz" ? "⚡ " : "🚚 "}{quote.estimated_delivery}</small> : deliveryMethod ? <small>Rechecking selected option</small> : <small>Select Blitz or Standard delivery</small>}</span><strong>{quote?.delivery_charge !== null && quote?.delivery_charge !== undefined ? money(quote.delivery_charge) : deliveryMethod && quoteState === "loading" ? "Checking…" : postalLookup?.known && availableDeliveryMethods.length ? "Choose an option" : "—"}</strong></div>
          {quote?.product_delivery_charge ? <div><span>Product delivery charge</span><strong>{money(quote.product_delivery_charge)}</strong></div> : null}
        </div>
        <div className="checkout-summary-total"><span>Total to pay</span><strong>{quote?.delivery_charge !== null && quote?.delivery_charge !== undefined ? money(quote.total) : "Select delivery"}</strong></div>
        {quoteError ? <p className="checkout-summary-note is-error" role="status">{quoteError}</p> : quoteState === "idle" ? <p className="checkout-summary-note">Choose an available delivery method to see the complete payable total.</p> : <p className="checkout-summary-note">Product prices include applicable taxes. Delivery and coupon savings come from current store records and are checked again before payment.</p>}
      </aside>
    </div>
  </div>;
}

function Field({ name, label, type = "text", autoComplete, inputMode, pattern, value, onChange, readOnly = false, maxLength, required = false }: {
  name: keyof AddressForm;
  label: string;
  type?: string;
  autoComplete?: string;
  inputMode?: "text" | "tel" | "numeric";
  pattern?: string;
  value: string;
  onChange: (value: string) => void;
  readOnly?: boolean;
  maxLength?: number;
  required?: boolean;
}) {
  return <label className="field"><span>{label}{required ? <i aria-hidden="true"> *</i> : null}</span><input name={name} type={type} autoComplete={autoComplete} inputMode={inputMode} pattern={pattern} value={value} onChange={(event) => onChange(event.target.value)} readOnly={readOnly} required={required} maxLength={maxLength ?? (name === "address_line1" ? 200 : 100)}/></label>;
}

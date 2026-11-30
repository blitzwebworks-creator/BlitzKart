"use client";

import Image from "next/image";
import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { ArrowRight, Check, Clock3, Gift, LoaderCircle, MapPin, Minus, Plus, ShieldCheck, ShoppingBag, Tag, Trash2, Truck, X, Zap } from "lucide-react";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { useCart } from "@/components/cart-provider";
import { CheckoutForm, type CheckoutSavedAddress } from "@/components/checkout-form";
import { WishlistButton } from "@/components/wishlist-button";
import { availableStock, money, type Product } from "@/lib/types";

type DeliveryMethod = { id: "blitz" | "standard"; name: string; description: string; price: number; eta: string };
type Location = { postal_code: string; city: string; locality: string };
type Coupon = { code: string; discount_type: "fixed" | "percentage"; discount_value: number; minimum_order_value: number };
type Quote = { subtotal: number; discount: number; packaging_fee: number; platform_fee: number; handling_fee: number; delivery_charge: number | null; delivery_method: "blitz" | "standard" | null; product_delivery_charge: number; total: number; coupon_code: string | null; coupon_error: string | null; delivery_methods?: DeliveryMethod[] };
type Experience = { coupons: Coupon[]; recommendations: Product[]; error?: string };
type Availability = { known?: boolean; available?: boolean; postal_code?: string; locality?: string; locality_options?: string[]; delivery_methods?: DeliveryMethod[]; delivery_notice?: string; error?: string };
type CheckoutContext = { authenticated: true; email: string; fullName: string; phone: string; addresses: CheckoutSavedAddress[]; addressLoadError: boolean; enabledProviders: ("razorpay")[]; razorpaySetupHint: string };
type CheckoutContextState = "idle" | "loading" | "ready" | "sign-in" | "error";

const numberFormat = (value: number) => money(Number.isFinite(value) ? value : 0);

export function CartDrawer() {
  const { lines, count, drawerOpen, openDrawer, closeDrawer, add, setQuantity, remove, couponCode, setCouponCode, deliveryMethod, setDeliveryMethod } = useCart();
  const router = useRouter();
  const pathname = usePathname() || "/";
  const drawerRef = useRef<HTMLElement>(null);
  const drawerScrollRef = useRef<HTMLDivElement>(null);
  const [rendered, setRendered] = useState(false);
  const [entered, setEntered] = useState(false);
  const [drawerStep, setDrawerStep] = useState<"cart" | "checkout">("cart");
  const [checkoutContext, setCheckoutContext] = useState<CheckoutContext | null>(null);
  const [checkoutContextState, setCheckoutContextState] = useState<CheckoutContextState>("idle");
  const [checkoutContextError, setCheckoutContextError] = useState("");
  const [selectedAddressId, setSelectedAddressId] = useState<string | null>(null);
  const [contextRetry, setContextRetry] = useState(0);
  const [reopenAfterLocation, setReopenAfterLocation] = useState(false);
  const [location, setLocation] = useState<Location | null>(null);
  const [availability, setAvailability] = useState<Availability | null>(null);
  const [experience, setExperience] = useState<Experience>({ coupons: [], recommendations: [] });
  const [quote, setQuote] = useState<Quote | null>(null);
  const [quoteError, setQuoteError] = useState("");
  const [quoteState, setQuoteState] = useState<"idle" | "loading" | "ready" | "error">("idle");
  const [couponInput, setCouponInput] = useState(couponCode);
  const [couponMessage, setCouponMessage] = useState("");
  const quoteLines = useMemo(() => lines.map(({ product, quantity }) => ({ product_id: product.id, quantity })), [lines]);
  const lineKey = useMemo(() => quoteLines.map((line) => `${line.product_id}:${line.quantity}`).join("|"), [quoteLines]);
  const subtotal = lines.reduce((sum, line) => sum + Number(line.product.selling_price) * line.quantity, 0);
  const productSavings = lines.reduce((sum, line) => sum + Math.max(0, Number(line.product.original_price ?? 0) - Number(line.product.selling_price)) * line.quantity, 0);
  const couponSavings = quote?.discount ?? 0;
  const totalSavings = productSavings + couponSavings;
  const selectedMethod = availability?.delivery_methods?.find((method) => method.id === deliveryMethod) ?? null;
  const verifiedQuote = Boolean(quoteState === "ready" && quote && selectedMethod && quote.delivery_method === selectedMethod.id && quote.delivery_charge !== null);
  const itemCountLabel = `${count} ${count === 1 ? "item" : "items"}`;

  const persistAddressLocation = useCallback((next: { id: string | null; postal_code: string; city: string; locality: string }) => {
    setSelectedAddressId(next.id);
    if (next.id) localStorage.setItem("blitzkart-cart-address-id", next.id);
    const valid = next.city === "New Delhi" && /^110\d{3}$/.test(next.postal_code) && Boolean(next.locality.trim());
    if (!valid) {
      setLocation(null);
      localStorage.removeItem("blitzkart-location");
      if (!next.id) localStorage.removeItem("blitzkart-cart-address-id");
      window.dispatchEvent(new Event("blitzkart:location-changed"));
      return;
    }
    const nextLocation = { postal_code: next.postal_code, city: next.city, locality: next.locality };
    setLocation(nextLocation);
    localStorage.setItem("blitzkart-location", JSON.stringify(nextLocation));
    if (next.id) localStorage.setItem("blitzkart-cart-address-id", next.id);
    else localStorage.removeItem("blitzkart-cart-address-id");
    window.dispatchEvent(new Event("blitzkart:location-changed"));
  }, []);

  useEffect(() => { setCouponInput(couponCode); }, [couponCode]);

  useEffect(() => {
    if (!drawerOpen) return;
    const controller = new AbortController();
    setCheckoutContextState("loading");
    setCheckoutContextError("");
    void fetch("/api/checkout/context", { cache: "no-store", signal: controller.signal })
      .then(async (response) => {
        const value = await response.json() as Omit<CheckoutContext, "authenticated"> & { authenticated?: boolean; error?: string };
        if (response.status === 401 || value.authenticated === false) {
          setCheckoutContext(null);
          setCheckoutContextState("sign-in");
          return;
        }
        if (!response.ok || !value.authenticated) throw new Error(value.error || "Secure checkout could not be prepared.");
        if (controller.signal.aborted) return;
        setCheckoutContext({ ...value, authenticated: true });
        setCheckoutContextState("ready");
        const current = (() => { try { return JSON.parse(localStorage.getItem("blitzkart-location") || "null") as Location | null; } catch { return null; } })();
        const rememberedId = localStorage.getItem("blitzkart-cart-address-id");
        const eligibleAddresses = value.addresses.filter((item) => item.city === "New Delhi" && item.state === "Delhi" && /^110\d{3}$/.test(item.postal_code));
        const address = eligibleAddresses.find((item) => item.id === rememberedId)
          ?? eligibleAddresses.find((item) => item.postal_code === current?.postal_code && item.locality === current?.locality)
          ?? eligibleAddresses.find((item) => item.is_default)
          ?? eligibleAddresses[0];
        if (address) persistAddressLocation({ id: address.id, postal_code: address.postal_code, city: address.city, locality: address.locality });
      })
      .catch((reason) => {
        if (controller.signal.aborted) return;
        setCheckoutContextError(reason instanceof Error ? reason.message : "Secure checkout could not be prepared.");
        setCheckoutContextState("error");
      });
    return () => controller.abort();
  }, [drawerOpen, contextRetry, persistAddressLocation]);

  useEffect(() => {
    if (pathname === "/login" || pathname === "/register") return;
    if (sessionStorage.getItem("blitzkart-reopen-cart-after-login") === "1") {
      sessionStorage.removeItem("blitzkart-reopen-cart-after-login");
      openDrawer();
      setDrawerStep("checkout");
      setCheckoutContextState("idle");
      setContextRetry((value) => value + 1);
    }
  }, [pathname, openDrawer]);

  useEffect(() => {
    if (!reopenAfterLocation) return;
    const reopen = () => {
      setReopenAfterLocation(false);
      setDrawerStep("cart");
      openDrawer();
    };
    window.addEventListener("blitzkart:location-changed", reopen, { once: true });
    return () => window.removeEventListener("blitzkart:location-changed", reopen);
  }, [reopenAfterLocation, openDrawer]);

  useEffect(() => {
    if (drawerOpen) {
      setRendered(true);
      let enterFrame = 0;
      const mountFrame = window.requestAnimationFrame(() => {
        enterFrame = window.requestAnimationFrame(() => setEntered(true));
      });
      return () => {
        window.cancelAnimationFrame(mountFrame);
        if (enterFrame) window.cancelAnimationFrame(enterFrame);
      };
    }
    setEntered(false);
    const exitDelay = window.matchMedia("(prefers-reduced-motion: reduce)").matches ? 0 : 330;
    const timer = window.setTimeout(() => setRendered(false), exitDelay);
    return () => window.clearTimeout(timer);
  }, [drawerOpen]);

  useEffect(() => {
    const resetScroll = () => {
      if (drawerScrollRef.current) drawerScrollRef.current.scrollTop = 0;
    };
    resetScroll();
    const frame = window.requestAnimationFrame(resetScroll);
    return () => window.cancelAnimationFrame(frame);
  }, [drawerStep, drawerOpen, checkoutContextState]);

  useEffect(() => {
    if (!drawerOpen || !rendered) return;
    const previousFocus = document.activeElement instanceof HTMLElement ? document.activeElement : null;
    const previousOverflow = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    drawerRef.current?.focus();
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === "Escape") closeDrawer();
      if (event.key !== "Tab" || !drawerRef.current) return;
      const focusable = [...drawerRef.current.querySelectorAll<HTMLElement>('a[href], button:not([disabled]), input:not([disabled]), [tabindex]:not([tabindex="-1"])')].filter((element) => element.offsetParent !== null);
      if (!focusable.length) return;
      const first = focusable[0];
      const last = focusable[focusable.length - 1];
      if (event.shiftKey && document.activeElement === first) { event.preventDefault(); last.focus(); }
      else if (!event.shiftKey && document.activeElement === last) { event.preventDefault(); first.focus(); }
    };
    window.addEventListener("keydown", onKeyDown);
    return () => { document.body.style.overflow = previousOverflow; window.removeEventListener("keydown", onKeyDown); previousFocus?.focus(); };
  }, [drawerOpen, rendered, closeDrawer]);

  useEffect(() => {
    if (!drawerOpen) return;
    const readLocation = () => {
      try {
        const raw = localStorage.getItem("blitzkart-location");
        const value = raw ? JSON.parse(raw) as Location : null;
        setLocation(value && value.city === "New Delhi" && /^110\d{3}$/.test(value.postal_code) && value.locality ? value : null);
      } catch { setLocation(null); }
    };
    readLocation();
    window.addEventListener("storage", readLocation);
    window.addEventListener("blitzkart:location-changed", readLocation);
    return () => { window.removeEventListener("storage", readLocation); window.removeEventListener("blitzkart:location-changed", readLocation); };
  }, [drawerOpen]);

  useEffect(() => {
    if (!drawerOpen) return;
    const controller = new AbortController();
    const query = new URLSearchParams({ exclude: lines.map((line) => line.product.id).join(",") });
    void fetch(`/api/cart/experience?${query}`, { cache: "no-store", signal: controller.signal })
      .then(async (response) => response.ok ? await response.json() as Experience : { coupons: [], recommendations: [] })
      .then((data) => { if (!controller.signal.aborted) setExperience(data); })
      .catch(() => { if (!controller.signal.aborted) setExperience({ coupons: [], recommendations: [] }); });
    return () => controller.abort();
  }, [drawerOpen, lineKey, lines]);

  useEffect(() => {
    if (!drawerOpen || !location) { setAvailability(null); return; }
    let active = true;
    let controller: AbortController | null = null;
    const check = async () => {
      controller?.abort();
      const activeController = new AbortController();
      controller = activeController;
      try {
        const response = await fetch("/api/delivery-availability", { method: "POST", headers: { "Content-Type": "application/json" }, cache: "no-store", signal: activeController.signal, body: JSON.stringify({ postal_code: location.postal_code }) });
        const value = await response.json() as Availability;
        if (active && !activeController.signal.aborted) setAvailability(value);
      } catch { if (active && !activeController.signal.aborted) setAvailability({ error: "Delivery availability could not be checked. Try again shortly." }); }
    };
    void check();
    const interval = window.setInterval(() => { void check(); }, 20_000);
    return () => { active = false; controller?.abort(); window.clearInterval(interval); };
  }, [drawerOpen, location]);

  useEffect(() => {
    if (!drawerOpen || drawerStep !== "cart" || !lines.length || !location || !/^110\d{3}$/.test(location.postal_code) || !location.locality) {
      setQuote(null); setQuoteError(""); setQuoteState("idle"); return;
    }
    const controller = new AbortController();
    setQuote(null);
    setQuoteState("loading");
    setQuoteError("");
    const timeout = window.setTimeout(async () => {
      try {
        const response = await fetch("/api/checkout/quote", { method: "POST", headers: { "Content-Type": "application/json" }, cache: "no-store", signal: controller.signal, body: JSON.stringify({ lines: quoteLines, postal_code: location.postal_code, locality: location.locality, coupon_code: couponCode, ...(deliveryMethod ? { delivery_method: deliveryMethod } : {}) }) });
        const result = await response.json() as Quote & { error?: string };
        if (!response.ok) throw new Error(result.error || "The current cart quote could not be calculated.");
        if (controller.signal.aborted) return;
        setQuote(result); setQuoteState("ready");
        if (result.coupon_error) setCouponMessage(result.coupon_error);
        else if (result.coupon_code) setCouponMessage(`${result.coupon_code} is applied to this cart.`);
        else if (couponCode) setCouponMessage("This coupon does not currently reduce the order total.");
        else setCouponMessage("");
      } catch (error) {
        if (controller.signal.aborted) return;
        const message = error instanceof Error ? error.message : "The current cart quote could not be calculated.";
        setQuote(null); setQuoteError(message); setQuoteState("error");
        if (couponCode) setCouponMessage(message.includes("Sign in") ? "Sign in to check this coupon against your order." : "Coupon eligibility could not be checked. Try again shortly.");
      }
    }, 160);
    return () => { window.clearTimeout(timeout); controller.abort(); };
  }, [drawerOpen, drawerStep, lines.length, lineKey, location, couponCode, deliveryMethod, quoteLines, availability]);

  useEffect(() => {
    if (!availability?.known || availability.postal_code !== location?.postal_code) return;
    const methods = availability.delivery_methods ?? [];
    if (deliveryMethod && !methods.some((method) => method.id === deliveryMethod)) setDeliveryMethod(null);
  }, [availability, deliveryMethod, location?.postal_code, setDeliveryMethod]);

  function openLocationSelector() {
    setReopenAfterLocation(true);
    closeDrawer();
    window.setTimeout(() => window.dispatchEvent(new Event("blitzkart:open-location")), 260);
  }

  function applyCoupon(code = couponInput) {
    const next = code.trim().toUpperCase();
    setCouponInput(next);
    setCouponCode(next);
    setCouponMessage(next ? location ? "Checking this code against your current order…" : "Confirm a delivery location to check coupon eligibility." : "Coupon removed.");
  }

  function beginCheckout() {
    setDrawerStep("checkout");
    if (checkoutContextState === "idle") setContextRetry((value) => value + 1);
  }

  function selectDrawerAddress(id: string) {
    const address = checkoutContext?.addresses.find((item) => item.id === id);
    if (!address) return;
    persistAddressLocation({ id: address.id, postal_code: address.postal_code, city: address.city, locality: address.locality });
    setDeliveryMethod(null);
  }

  if (!rendered) return null;

  return <div className={`cart-drawer-layer${entered ? " is-entered" : ""}`} data-navigation-feedback="false">
    <button className="cart-drawer-backdrop" type="button" aria-label="Close cart" aria-hidden={!drawerOpen} tabIndex={drawerOpen ? 0 : -1} onClick={closeDrawer}/>
    <aside className="cart-drawer" role="dialog" aria-modal={drawerOpen} aria-hidden={!drawerOpen} aria-labelledby="cart-drawer-title" aria-describedby="cart-drawer-description" ref={drawerRef} tabIndex={-1}>
      <header className="cart-drawer-header">
        <button className="cart-drawer-close" type="button" onClick={closeDrawer} aria-label="Close cart"><X size={20}/></button>
        {drawerStep === "checkout" ? <button className="cart-drawer-back" type="button" onClick={() => setDrawerStep("cart")}><ArrowRight size={15}/> Back to cart</button> : null}
        <div className="cart-drawer-heading"><div><span className="cart-drawer-kicker">{drawerStep === "checkout" ? "SECURE PAYMENT" : "YOUR SELECTION"}</span><h2 id="cart-drawer-title">{drawerStep === "checkout" ? "Secure payment" : <>Your Cart <small>({itemCountLabel})</small></>}</h2></div><Image src="/blitzkart-logo-transparent.png" alt="BlitzKart" width={175} height={58} sizes="105px"/></div>
        <p id="cart-drawer-description" className="cart-drawer-location"><MapPin size={16}/><span>{location ? <>Deliver to <strong>{location.locality}, Delhi · {location.postal_code}</strong></> : <strong>Choose a delivery location to check availability</strong>}</span><button type="button" onClick={openLocationSelector}>{location ? "Change" : "Choose"}</button></p>
        {drawerStep === "cart" && checkoutContext?.addresses.some((address) => address.city === "New Delhi" && address.state === "Delhi" && /^110\d{3}$/.test(address.postal_code)) ? <label className="cart-saved-address-picker"><span>Deliver to saved address</span><select aria-label="Choose a saved delivery address" value={selectedAddressId ?? ""} onChange={(event) => selectDrawerAddress(event.target.value)}><option value="" disabled>Select an address</option>{checkoutContext.addresses.filter((address) => address.city === "New Delhi" && address.state === "Delhi" && /^110\d{3}$/.test(address.postal_code)).map((address) => <option key={address.id} value={address.id}>{address.recipient_name} · {address.locality}, {address.postal_code}{address.is_default ? " · Default" : ""}</option>)}</select></label> : null}
      </header>

      <div className="cart-drawer-scroll" ref={drawerScrollRef}>
        {drawerStep === "checkout" ? checkoutContextState === "loading" || checkoutContextState === "idle" ? <section className="cart-checkout-state"><LoaderCircle size={22} className="spin"/><strong>Preparing secure checkout…</strong></section> : checkoutContextState === "sign-in" ? <section className="cart-checkout-state"><span className="cart-checkout-lock"><ShieldCheck size={24}/></span><h3>Sign in to continue</h3><p>Your saved addresses and secure payment are available after sign in.</p><button className="cart-primary-button" type="button" onClick={() => { sessionStorage.setItem("blitzkart-reopen-cart-after-login", "1"); closeDrawer(); router.push(`/login?next=${encodeURIComponent(pathname)}`); }}>Sign in securely <ArrowRight size={16}/></button><button type="button" className="cart-text-button" onClick={() => setDrawerStep("cart")}>Return to cart</button></section> : checkoutContextState === "error" || !checkoutContext ? <section className="cart-checkout-state"><p className="error" role="alert">{checkoutContextError || "Secure checkout could not be prepared."}</p><button className="cart-primary-button" type="button" onClick={() => { setCheckoutContextState("loading"); setContextRetry((value) => value + 1); }}>Try again</button></section> : <CheckoutForm email={checkoutContext.email} fullName={checkoutContext.fullName} phone={checkoutContext.phone} addresses={checkoutContext.addresses.filter((address) => address.city === "New Delhi" && address.state === "Delhi" && /^110\d{3}$/.test(address.postal_code))} addressLoadError={checkoutContext.addressLoadError} razorpaySetupHint={checkoutContext.razorpaySetupHint} enabledProviders={checkoutContext.enabledProviders} embedded defaultAddressId={selectedAddressId} onPaymentResult={() => { setDrawerStep("cart"); setEntered(false); setRendered(false); }} onAddressChange={persistAddressLocation}/> : !lines.length ? <section className="cart-drawer-empty"><span><ShoppingBag size={25}/></span><h3>Your cart is waiting</h3><p>Browse the current BlitzKart catalogue and add the things you need.</p><button type="button" className="cart-primary-button" onClick={() => { closeDrawer(); router.push("/products"); }}>Browse products <ArrowRight size={16}/></button></section> : <>
          {totalSavings > 0 ? <div className="cart-savings-banner"><span className="cart-savings-mark"><Zap size={18} fill="currentColor"/></span><span><strong>You’re saving {numberFormat(totalSavings)} on this order</strong><small>Based on current product prices and applied coupon</small></span><Tag className="cart-savings-decoration" size={21}/></div> : null}

          <section className="cart-drawer-section cart-coupon-section">
            <div className="cart-drawer-section-heading"><span><Tag size={17}/><strong>Coupons & offers</strong></span><Link href="/account" onClick={closeDrawer}>Account <ArrowRight size={13}/></Link></div>
            {experience.coupons.length ? <div className="cart-coupon-list">{experience.coupons.map((coupon) => {
              const remaining = Math.max(0, Number(coupon.minimum_order_value) - subtotal);
              const locked = remaining > 0;
              const discountLabel = coupon.discount_type === "percentage" ? `${coupon.discount_value}% off` : `${numberFormat(coupon.discount_value)} off`;
              return <article className={`cart-coupon-card${locked ? " is-locked" : ""}`} key={coupon.code}><span className="cart-coupon-icon"><Gift size={17}/></span><div className="cart-coupon-copy"><strong>{coupon.code}</strong><span>{discountLabel} · {coupon.minimum_order_value > 0 ? `Min. order ${numberFormat(coupon.minimum_order_value)}` : "No minimum order"}</span>{locked ? <small>Add {numberFormat(remaining)} more to unlock</small> : null}</div><button type="button" disabled={locked} onClick={() => applyCoupon(coupon.code)}>{couponCode === coupon.code ? <><Check size={14}/> Applied</> : locked ? "Locked" : "Apply"}</button></article>;
            })}</div> : <p className="cart-drawer-muted">No active coupon offers are available right now.</p>}
            <form className="cart-coupon-entry" onSubmit={(event) => { event.preventDefault(); applyCoupon(); }}><input value={couponInput} onChange={(event) => setCouponInput(event.target.value.toUpperCase())} maxLength={64} autoCapitalize="characters" aria-label="Coupon code" placeholder="Enter a coupon code"/><button type="submit" disabled={!couponInput.trim() && !couponCode}>{couponCode && !couponInput.trim() ? "Remove coupon" : "Apply code"}</button></form>
            {couponMessage ? <p className={`cart-coupon-message${quote?.coupon_error ? " is-error" : quote?.coupon_code ? " is-success" : ""}`} role="status">{couponMessage}</p> : null}
          </section>

          <section className="cart-delivery-card">
            <div className="cart-delivery-title"><span><Truck size={19}/></span><div><strong>Delivery options</strong><small>{location ? `${location.locality} · PIN ${location.postal_code}` : "Confirm your PIN to see available services"}</small></div><button type="button" onClick={openLocationSelector}>{location ? "Change" : "Set location"}</button></div>
            {!location ? <p className="cart-drawer-muted">Delivery availability and charges depend on your confirmed PIN code.</p> : availability?.known && availability.postal_code === location.postal_code && availability.delivery_methods?.length ? <div className="cart-delivery-options" role="radiogroup" aria-label="Choose a delivery method">
              {availability.delivery_methods.map((method) => { const active = deliveryMethod === method.id; const Icon = method.id === "blitz" ? Zap : Truck; return <label key={method.id} className={`cart-delivery-option${active ? " is-selected" : ""}`}><input type="radio" name="cart_delivery_method" checked={active} onChange={() => setDeliveryMethod(method.id)}/><span className={`cart-delivery-method-icon is-${method.id}`}><Icon size={18}/></span><span className="cart-delivery-method-copy"><strong>{method.name}</strong><small><Clock3 size={12}/>{method.eta}</small></span><strong className="cart-delivery-price">{numberFormat(method.price)}</strong></label>; })}
              {availability.delivery_notice ? <p className="cart-delivery-notice" role="status">{availability.delivery_notice}</p> : null}
            </div> : availability?.known && availability.postal_code === location.postal_code ? <p className="cart-delivery-notice is-error" role="status">{availability.delivery_notice || availability.error || "Sorry! Delivery is currently unavailable at your location."}</p> : <p className="cart-drawer-muted" role="status">{availability?.error || "Checking service availability for this PIN…"}</p>}
          </section>

          <section className="cart-drawer-section cart-lines-section" aria-label="Cart products">
            <div className="cart-drawer-section-heading"><span><ShoppingBag size={17}/><strong>Items in your cart</strong></span><small>{itemCountLabel}</small></div>
            <div className="cart-drawer-lines">{lines.map(({ product, quantity }) => {
              const image = product.product_images?.[0];
              const stock = availableStock(product);
              const hasDiscount = Number(product.original_price ?? 0) > Number(product.selling_price);
              return <article className="cart-drawer-line" key={product.id}>
                <Link className="cart-drawer-product-image" href={`/products/${product.slug}`} onClick={closeDrawer}>{image ? <Image src={image.image_url} alt={image.alt_text || product.name} fill sizes="72px"/> : <span><ShoppingBag size={18}/></span>}</Link>
                <div className="cart-drawer-product-copy"><Link href={`/products/${product.slug}`} onClick={closeDrawer}><strong>{product.name}</strong></Link>{product.description?.trim() || product.categories?.name ? <small>{product.description?.trim() || product.categories?.name}</small> : null}<span>{numberFormat(product.selling_price)} each{hasDiscount ? <del>{numberFormat(Number(product.original_price))}</del> : null}</span></div>
                <div className="cart-drawer-line-side"><div className="cart-line-actions"><WishlistButton productId={product.id} className="cart-line-wishlist"/><button className="cart-drawer-remove" type="button" onClick={() => remove(product.id)} aria-label={`Remove ${product.name} from cart`}><Trash2 size={15}/></button></div><div className="cart-drawer-quantity" aria-label={`Quantity ${quantity}`}><button type="button" onClick={() => setQuantity(product.id, quantity - 1)} aria-label={`Remove one ${product.name}`}><Minus size={13}/></button><span aria-live="polite">{quantity}</span><button type="button" disabled={quantity >= Math.min(50, stock)} onClick={() => setQuantity(product.id, quantity + 1)} aria-label={`Add one ${product.name}`}><Plus size={13}/></button></div><strong>{numberFormat(Number(product.selling_price) * quantity)}</strong></div>
              </article>;
            })}</div>
            <button className="cart-add-more" type="button" onClick={() => { closeDrawer(); router.push("/products"); }}>Forgot something? <strong>Add more items</strong><ArrowRight size={15}/></button>
          </section>

          <div className="cart-drawer-summary-grid">
            <section className="cart-bill-card"><div className="cart-drawer-section-heading"><span><ShoppingBag size={17}/><strong>Bill summary</strong></span></div>
              <div className="cart-bill-row"><span>Item total</span><strong>{numberFormat(quote?.subtotal ?? subtotal)}</strong></div>
              {productSavings > 0 ? <div className="cart-bill-row is-savings"><span>Product savings <small>included in item prices</small></span><strong>−{numberFormat(productSavings)}</strong></div> : null}
              {quote?.discount ? <div className="cart-bill-row is-savings"><span>Coupon discount</span><strong>−{numberFormat(quote.discount)}</strong></div> : null}
              {quoteState === "ready" && quote ? <>
                <div className="cart-bill-row"><span>Packaging fee</span><strong>{quote.packaging_fee ? numberFormat(quote.packaging_fee) : "FREE"}</strong></div>
                <div className="cart-bill-row"><span>Platform fee</span><strong>{quote.platform_fee ? numberFormat(quote.platform_fee) : "FREE"}</strong></div>
                <div className="cart-bill-row"><span>Handling fee</span><strong>{quote.handling_fee ? numberFormat(quote.handling_fee) : "FREE"}</strong></div>
                {quote.product_delivery_charge > 0 ? <div className="cart-bill-row"><span>Product delivery charge</span><strong>{numberFormat(quote.product_delivery_charge)}</strong></div> : null}
              </> : null}
              <div className="cart-bill-row"><span>Delivery fee</span><strong>{verifiedQuote ? numberFormat(quote?.delivery_charge ?? 0) : selectedMethod ? quoteState === "loading" ? "Checking…" : "Checking total" : "Choose a mode"}</strong></div>
              {verifiedQuote ? <div className="cart-bill-total"><span>Total payable</span><strong>{numberFormat(quote?.total ?? 0)}</strong></div> : <p className="cart-bill-hint">Select a delivery option and confirm your address to see the verified total.</p>}
              {quoteState === "loading" ? <p className="cart-drawer-loading"><LoaderCircle size={14} className="spin"/> Updating verified cart total</p> : null}
              {quoteError ? <p className="cart-quote-error" role="status">{quoteError.includes("Sign in") ? "Sign in and confirm your address to see the complete verified total." : quoteError}</p> : null}
            </section>
            <section className="cart-savings-card"><div className="cart-drawer-section-heading"><span><Zap size={17}/><strong>Your savings</strong></span><strong>{numberFormat(totalSavings)}</strong></div>
              {productSavings > 0 ? <div><span>Discount on product prices</span><strong>{numberFormat(productSavings)}</strong></div> : null}
              {couponSavings > 0 ? <div><span>Coupon savings</span><strong>{numberFormat(couponSavings)}</strong></div> : null}
              {!totalSavings ? <p>Add products with a listed offer or apply an eligible coupon to see savings here.</p> : null}
            </section>
          </div>

          {experience.recommendations.length ? <section className="cart-drawer-section cart-recommendations"><div className="cart-drawer-section-heading"><span><Zap size={17}/><strong>You might also like</strong></span><Link href="/products" onClick={closeDrawer}>View all <ArrowRight size={13}/></Link></div><div className="cart-recommendation-list">{experience.recommendations.map((product) => { const inCart = lines.find((line) => line.product.id === product.id)?.quantity ?? 0; const soldOutInCart = inCart >= availableStock(product) || inCart >= 50; return <RecommendationCard product={product} key={product.id} disabled={soldOutInCart} onAdd={() => add(product)}/>; })}</div></section> : null}
        </>}
      </div>

      {drawerStep === "cart" && lines.length ? <footer className="cart-drawer-footer"><div className="cart-footer-total"><span>{verifiedQuote ? "Total including all fees" : "Items subtotal"}</span><strong>{verifiedQuote ? numberFormat(quote?.total ?? 0) : numberFormat(subtotal)}</strong></div><button className="cart-checkout-cta" type="button" onClick={beginCheckout}><span><ShieldCheck size={17}/> {checkoutContextState === "sign-in" ? "Sign in to continue" : verifiedQuote ? `Continue to checkout · ${numberFormat(quote?.total ?? 0)}` : "Continue to checkout"}</span><span className="cart-checkout-arrow"><ArrowRight size={19}/></span></button><small>Your address, delivery and final total are confirmed before payment.</small></footer> : null}
    </aside>
  </div>;
}

function RecommendationCard({ product, onAdd, disabled }: { product: Product; onAdd: () => void; disabled: boolean }) {
  const { closeDrawer } = useCart();
  const image = product.product_images?.[0];
  const hasDiscount = Number(product.original_price ?? 0) > Number(product.selling_price);
  return <article className="cart-recommendation-card"><Link className="cart-recommendation-image" href={`/products/${product.slug}`} onClick={closeDrawer}>{image ? <Image src={image.image_url} alt={image.alt_text || product.name} fill sizes="112px"/> : <ShoppingBag size={22}/>}</Link><WishlistButton productId={product.id} className="cart-recommendation-wishlist"/><Link className="cart-recommendation-name" href={`/products/${product.slug}`} onClick={closeDrawer}>{product.name}</Link><div className="cart-recommendation-price"><strong>{numberFormat(product.selling_price)}</strong>{hasDiscount ? <del>{numberFormat(Number(product.original_price))}</del> : null}</div><button type="button" disabled={disabled} onClick={onAdd}>{disabled ? "In cart" : <><Plus size={14}/> Add</>}</button></article>;
}

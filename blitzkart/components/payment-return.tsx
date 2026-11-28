"use client";

import Image from "next/image";
import Link from "next/link";
import { useEffect, useState } from "react";
import { ArrowRight, Check, Clock3, MapPin, PackageCheck, ShieldCheck, ShoppingBag, Zap } from "lucide-react";
import { money } from "@/lib/types";

type Result = {
  orderNumber: string;
  status: string;
  paymentStatus: string;
  paymentEnvironment: "live" | "sandbox";
  total: number;
  createdAt: string;
  deliveryMethod: "blitz" | "standard" | null;
  estimatedDelivery: string | null;
  deliveryPincode: string | null;
  deliveryLocation: string | null;
};

function dateTime(value: string) {
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return "—";
  return new Intl.DateTimeFormat("en-IN", { dateStyle: "medium", timeStyle: "short", timeZone: "Asia/Kolkata" }).format(date);
}

function deliveryName(method: Result["deliveryMethod"]) {
  if (method === "blitz") return "Blitz Delivery";
  if (method === "standard") return "Standard Delivery";
  return "Delivery method not recorded";
}

export function PaymentReturn({ orderId }: { orderId: string }) {
  const [result, setResult] = useState<Result | null>(null);
  const [error, setError] = useState("");
  const [checking, setChecking] = useState(true);
  const [retry, setRetry] = useState(0);
  const [revealed, setRevealed] = useState(false);
  const [frame, setFrame] = useState(0);
  const [assetFailed, setAssetFailed] = useState(false);

  useEffect(() => {
    let active = true;
    let pollTimer: number | undefined;
    let revealTimer: number | undefined;
    let frameTimer: number | undefined;

    const check = async (attempt: number) => {
      try {
        const response = await fetch("/api/payments/sync", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ order_id: orderId }),
          cache: "no-store",
        });
        const data = await response.json();
        if (!response.ok) throw new Error(data.error || "Payment status could not be checked.");
        if (!active) return;

        const verified = data as Result;
        setResult(verified);
        setError("");
        if (verified.paymentStatus === "paid") {
          setChecking(false);
          if (verified.paymentEnvironment === "sandbox") {
            setRevealed(true);
            return;
          }

          let alreadyPlayed = false;
          let reducedMotion = false;
          try {
            alreadyPlayed = window.sessionStorage.getItem(`blitzkart-confirmation:${orderId}`) === "played";
            reducedMotion = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
            if (!alreadyPlayed) window.sessionStorage.setItem(`blitzkart-confirmation:${orderId}`, "played");
          } catch {
            // Storage can be unavailable in private browsing; the order remains accessible.
          }

          if (alreadyPlayed || reducedMotion) {
            setRevealed(true);
            setFrame(verified.deliveryMethod === "blitz" ? 2 : 0);
            return;
          }

          setRevealed(false);
          setFrame(0);
          if (verified.deliveryMethod === "blitz") {
            frameTimer = window.setInterval(() => {
              setFrame((current) => {
                if (current >= 4) {
                  if (frameTimer) window.clearInterval(frameTimer);
                  return 4;
                }
                return current + 1;
              });
            }, 250);
          }
          revealTimer = window.setTimeout(() => {
            if (frameTimer) window.clearInterval(frameTimer);
            if (active) setRevealed(true);
          }, 2250);
          return;
        }

        if (verified.paymentStatus === "failed" || attempt >= 9) {
          setChecking(false);
          return;
        }
        pollTimer = window.setTimeout(() => void check(attempt + 1), 2500);
      } catch (reason) {
        if (!active) return;
        setError(reason instanceof Error ? reason.message : "Payment status could not be checked.");
        setChecking(false);
      }
    };

    setChecking(true);
    void check(0);
    return () => {
      active = false;
      if (pollTimer) window.clearTimeout(pollTimer);
      if (revealTimer) window.clearTimeout(revealTimer);
      if (frameTimer) window.clearInterval(frameTimer);
    };
  }, [orderId, retry]);

  const paidLive = result?.paymentStatus === "paid" && result.paymentEnvironment !== "sandbox";
  const isBlitz = result?.deliveryMethod === "blitz";
  const showPending = result?.paymentStatus !== "paid";

  return <div className="order-confirmation-page">
    <div className="order-confirmation-content">
      {showPending ? <section className="order-confirmation-pending" aria-live="polite">
        <span className="order-confirmation-pending-icon"><Clock3 size={25}/></span>
        <p className="order-confirmation-eyebrow">PAYMENT UPDATE</p>
        <h1>{checking ? "Confirming your payment" : result?.paymentStatus === "failed" ? "Payment was not confirmed" : "Payment is still processing"}</h1>
        <p className="order-confirmation-muted">{checking
          ? "We are checking the payment directly with the payment provider. This page will confirm your order only after verification."
          : error || (result?.paymentStatus === "failed" ? "The payment provider did not confirm this payment. You can open your order to see its current status. If money was deducted, contact support with your order number." : "We have not received a final confirmation yet. Please check again in a moment; you do not need to place another order.")}</p>
        {result ? <div className="order-confirmation-pending-details"><span>Order <strong>{result.orderNumber}</strong></span><span>Payment status <strong>{result.paymentStatus}</strong></span></div> : null}
        <div className="order-confirmation-actions">
          <button className="btn" disabled={checking} onClick={() => { setError(""); setRetry((value) => value + 1); }}>{checking ? "Checking…" : "Check payment again"}</button>
          {result ? <Link className="btn btn-outline" href={`/account/orders/${orderId}`}>Open order details</Link> : <Link className="btn btn-outline" href="/cart">Return to cart</Link>}
        </div>
      </section> : result?.paymentEnvironment === "sandbox" ? <section className="order-confirmation-test" aria-live="polite">
        <span className="order-confirmation-pending-icon"><ShieldCheck size={26}/></span>
        <p className="order-confirmation-eyebrow">TEST PAYMENT</p>
        <h1>Test payment verified</h1>
        <p>This is a sandbox order. No real payment was made.</p>
        <p className="order-confirmation-test-order">Order <strong>{result.orderNumber}</strong> · {money(result.total)}</p>
        <Link className="btn" href={`/account/orders/${orderId}`}>View test order <ArrowRight size={17}/></Link>
      </section> : result ? <section className="order-confirmation-success" aria-live="polite">
        <div className="order-confirmation-visual" aria-label={isBlitz ? "BlitzKart lightning order confirmation" : "Order confirmation checkmark"}>
          {isBlitz && !assetFailed ? <Image
            className="order-confirmation-gif-frame"
            src={`/order-confirmation/blitz-frame-${Math.min(frame, 4)}.png`}
            width={478}
            height={358}
            sizes="(max-width: 600px) 72vw, 340px"
            alt="BlitzKart lightning strike and electric ring"
            unoptimized
            onError={() => setAssetFailed(true)}
            priority
          /> : isBlitz ? <div className="order-confirmation-lightning-fallback"><span><Zap size={47} fill="currentColor"/></span></div> : <div className={`order-confirmation-check ${paidLive && !revealed ? "is-animating" : ""}`}><Check size={56} strokeWidth={3.2}/></div>}
        </div>

        <div className={`order-confirmation-reveal ${revealed ? "is-visible" : ""}`} aria-hidden={!revealed} inert={!revealed}>
          <span className={`order-confirmation-delivery-badge ${isBlitz ? "is-blitz" : "is-standard"}`}>
            {isBlitz ? <Zap size={17} fill="currentColor"/> : <PackageCheck size={17}/>} {deliveryName(result.deliveryMethod)}
          </span>
          <p className="order-confirmation-eyebrow">PAYMENT VERIFIED</p>
          <h1>Order Confirmed!</h1>
          <p className="order-confirmation-muted">Your order has been placed successfully.</p>

          <div className="order-confirmation-details">
            <div className="order-confirmation-details-heading"><ShoppingBag size={19}/><strong>Order details</strong></div>
            <div className="order-confirmation-detail-row"><span>Order number</span><strong>{result.orderNumber}</strong></div>
            <div className="order-confirmation-detail-row"><span>Payment</span><strong className="order-confirmation-paid"><Check size={15}/> Paid · verified</strong></div>
            <div className="order-confirmation-detail-row"><span>Delivery</span><strong>{deliveryName(result.deliveryMethod)}</strong></div>
            {result.estimatedDelivery ? <div className="order-confirmation-detail-row"><span>Estimated delivery</span><strong>{result.estimatedDelivery}</strong></div> : null}
            {result.deliveryLocation || result.deliveryPincode ? <div className="order-confirmation-detail-row"><span><MapPin size={14}/> Delivering to</span><strong>{[result.deliveryLocation, result.deliveryPincode].filter(Boolean).join(" · ")}</strong></div> : null}
            <div className="order-confirmation-detail-row"><span>Order placed</span><strong>{dateTime(result.createdAt)}</strong></div>
            <div className="order-confirmation-total"><span>Amount paid</span><strong>{money(result.total)}</strong></div>
          </div>

          <div className="order-confirmation-actions">
            <Link className="btn" href={`/account/orders/${orderId}`}>Track Order <ArrowRight size={17}/></Link>
            <Link className="btn btn-outline" href="/products">Continue Shopping</Link>
          </div>
        </div>
      </section> : null}
    </div>
  </div>;
}

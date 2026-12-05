import type { Metadata } from "next";
import Link from "next/link";
import { ArrowRight, ClipboardList, LifeBuoy, PackageSearch, Truck } from "lucide-react";
import { ContactSupportForm } from "@/components/contact-support-form";
import { SupportContactDetails } from "@/components/support-contact-details";

export const metadata: Metadata = { title: "Contact BlitzKart" };

export default function ContactPage() {
  return <div className="wrap contact-page">
    <header className="contact-page-heading"><span className="contact-heading-icon"><LifeBuoy size={24}/></span><div><span className="section-kicker">BLITZKART CUSTOMER CARE</span><h1 className="page-title">How can we help?</h1><p className="muted">Get clear help with an order, payment, delivery, return, or anything else you need.</p></div></header>
    <div className="contact-help-links" aria-label="Popular help pages">
      <Link href="/account/orders"><ClipboardList size={18}/><span><strong>My orders</strong><small>Review recent purchases</small></span><ArrowRight size={16}/></Link>
      <Link href="/track"><Truck size={18}/><span><strong>Track an order</strong><small>See recorded delivery updates</small></span><ArrowRight size={16}/></Link>
      <Link href="/products"><PackageSearch size={18}/><span><strong>Browse products</strong><small>Return to the live catalogue</small></span><ArrowRight size={16}/></Link>
    </div>
    <div className="contact-page-grid"><ContactSupportForm/><div className="contact-page-aside"><SupportContactDetails/><div className="contact-response-note"><strong>Already have an account?</strong><p>Send a support request from your account to connect it to your order history.</p><Link href="/account/support">Open account support <ArrowRight size={15}/></Link></div></div></div>
    <p className="contact-privacy-link">For a privacy question or to request withdrawal of consent, use the <Link href="/privacy#privacy-requests">privacy request form</Link>.</p>
    <p className="contact-track-link">For order updates, you can also <Link href="/account/orders">view your orders and tracking</Link>.</p>
  </div>;
}

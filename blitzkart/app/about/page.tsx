import type { Metadata } from "next";
import Image from "next/image";
import Link from "next/link";
import { ArrowRight, Check, ShieldCheck, ShoppingCart, Tag, Zap } from "lucide-react";
import { AboutBagIllustration, DeliveryRiderIllustration, SupportHeadsetIllustration } from "@/components/brand-page-illustrations";

export const metadata: Metadata = {
  title: "About BlitzKart",
  description: "Learn about BlitzKart and our promise to make everyday shopping simpler.",
};

const benefits = [
  { title: "Fast & Reliable", description: "Get your orders delivered quickly and on time.", icon: Zap },
  { title: "Trusted & Secure", description: "Shop with confidence, always.", icon: ShieldCheck },
  { title: "Great Deals", description: "More value, more savings.", icon: Tag },
  { title: "Shop Your Way", description: "From essentials to extras, all in one place.", icon: ShoppingCart },
];

export default function AboutPage() {
  return <div className="wrap about-page">
    <section className="about-hero" aria-labelledby="about-title">
      <div className="about-hero-copy">
        <span className="about-badge">About BlitzKart</span>
        <h1 id="about-title">A <em>Blitz</em> of Convenience.</h1>
        <p>BlitzKart is your one-stop destination for fast, reliable and hassle-free shopping, designed to make your life easier.</p>
        <span className="about-heading-rule" aria-hidden="true"/>
      </div>
      <div className="about-hero-art"><AboutBagIllustration/></div>
    </section>

    <section className="about-story" aria-labelledby="about-story-title">
      <div className="about-story-art"><DeliveryRiderIllustration/></div>
      <div className="about-story-copy">
        <span className="about-badge">Our Story</span>
        <h2 id="about-story-title">Built to Bring More to Your Everyday</h2>
        <p>BlitzKart was born with a simple mission — to deliver convenience at your fingertips. Whether it’s daily essentials, stationery, or your favourite products, we’re here to make shopping faster, easier and more enjoyable for everyone.</p>
        <p>With BlitzKart, you get quality products, great deals and reliable delivery — all in just a few clicks.</p>
      </div>
    </section>

    <section className="about-benefits" aria-labelledby="about-benefits-title">
      <div className="about-section-heading"><span aria-hidden="true"><Zap size={22} fill="currentColor"/></span><h2 id="about-benefits-title">Why Choose <em>BlitzKart</em>?</h2><span aria-hidden="true"><Zap size={22} fill="currentColor"/></span></div>
      <div className="about-benefit-grid">{benefits.map(({ title, description, icon: Icon }) => <article className="about-benefit-card" key={title}>
        <span className="about-benefit-icon"><Icon size={28} strokeWidth={2.1}/></span><h3>{title}</h3><p>{description}</p>
      </article>)}</div>
    </section>

    <section className="about-commitment" aria-labelledby="about-commitment-title">
      <div className="about-commitment-copy">
        <span className="about-badge">Our Commitment</span>
        <h2 id="about-commitment-title">Always Here for You</h2>
        <p>At BlitzKart, customer satisfaction is our top priority. From seamless shopping to dedicated support, we’re committed to providing the best experience, every time.</p>
        <Link className="btn" href="/contact">Contact Support <ArrowRight size={17}/></Link>
      </div>
      <div className="about-commitment-art"><SupportHeadsetIllustration/></div>
    </section>

    <section className="about-final-cta" aria-label="Start shopping with BlitzKart">
      <div className="about-cta-brand"><Image src="/blitzkart-logo.png" alt="BlitzKart" width={2172} height={724} sizes="155px"/><span>A Blitz of Convenience.</span></div>
      <strong>Shop Smarter. Live Better.</strong>
      <Link href="/products" className="about-cta-button"><Check size={17}/> Start Shopping <ArrowRight size={17}/></Link>
    </section>
  </div>;
}

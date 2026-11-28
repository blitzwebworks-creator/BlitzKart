import Link from "next/link";
import Image from "next/image";
import { ArrowRight, Check, Gamepad2, Gift, Headset, HeartPulse, House, LayoutGrid, PackageCheck, Pencil, ShieldCheck, ShoppingBasket, Smartphone, Tag, Zap } from "lucide-react";
import type { LucideIcon } from "lucide-react";
import { getBestsellers, getCategories, getProducts, getPromotionalBanners } from "@/lib/data";
import { ProductCard } from "@/components/product-card";
import { EmptyState } from "@/components/empty-state";
import { HomeDeliveryStatus } from "@/components/home-delivery-status";
import type { Category, Product } from "@/lib/types";

function ProductShelf({ title, products, href, id, className = "" }: { title: string; products: Product[]; href?: string; id?: string; className?: string }) {
  if (!products.length) return null;
  return <section className={`section product-shelf ${className}`} id={id}>
    <div className="section-head"><div><h2>{title}</h2></div>{href ? <Link href={href}>View all <ArrowRight size={15}/></Link> : null}</div>
    <div className="product-grid">{products.map((product) => <ProductCard key={product.id} product={product}/>)}</div>
  </section>;
}

const categoryIcons: Array<[RegExp, LucideIcon]> = [
  [/grocer|food|daily/, ShoppingBasket], [/electronic|mobile|gadget/, Smartphone], [/station|book|art/, Pencil],
  [/gaming|game/, Gamepad2], [/sport|fitness/, PackageCheck], [/gift/, Gift], [/home|living/, House], [/health|care/, HeartPulse], [/deal|offer/, Tag],
];
function categoryIcon(category: Category) {
  return categoryIcons.find(([pattern]) => pattern.test(`${category.name} ${category.slug}`))?.[1] ?? PackageCheck;
}

function ShoppingBagIllustration() {
  return <svg className="hero-shopping-illustration" viewBox="0 0 620 430" role="img" aria-label="A yellow BlitzKart shopping bag filled with everyday essentials">
    <defs>
      <filter id="bag-shadow" x="-30%" y="-30%" width="160%" height="170%"><feDropShadow dx="0" dy="18" stdDeviation="15" floodColor="#685000" floodOpacity=".18"/></filter>
      <linearGradient id="bag-yellow" x1="0" x2="1" y1="0" y2="1"><stop stopColor="#ffe45e"/><stop offset="1" stopColor="#ffc900"/></linearGradient>
    </defs>
    <circle cx="315" cy="220" r="180" fill="#fff5cf"/>
    <path d="M120 102 74 65m30 100-70-4m465-71 52-37m-30 115 65-14" stroke="#e7b400" strokeWidth="9" strokeLinecap="round"/>
    <g filter="url(#bag-shadow)">
      <path d="M180 172c0-76 42-120 118-120s118 44 118 120" fill="none" stroke="#232323" strokeWidth="15" strokeLinecap="round"/>
      <path d="M133 170h334l-29 220H162z" fill="url(#bag-yellow)" stroke="#d8a600" strokeWidth="5"/>
      <path d="m133 170 27 31h279l28-31" fill="#ffe678" stroke="#d8a600" strokeWidth="4"/>
      <path d="M171 200v167m258-167v167" stroke="#e7b700" strokeWidth="5" opacity=".65"/>
      <path d="m285 252 29-52-4 38h37l-57 71 10-49h-33z" fill="#111"/>
      <text x="300" y="343" textAnchor="middle" fill="#171717" fontFamily="Arial,sans-serif" fontSize="33" fontWeight="800" fontStyle="italic">BlitzKart</text>
      <path d="M206 192c0 30-3 63-13 93" fill="none" stroke="#171717" strokeWidth="9" strokeLinecap="round"/>
      <path d="M394 192c0 30 3 63 13 93" fill="none" stroke="#171717" strokeWidth="9" strokeLinecap="round"/>
    </g>
    <g stroke="#222" strokeWidth="7" strokeLinecap="round" strokeLinejoin="round">
      <path d="M223 126c0-37 25-64 59-64s59 27 59 64v32h-20v-32c0-25-16-43-39-43s-39 18-39 43v32h-20z" fill="#282828"/>
      <rect x="216" y="119" width="23" height="49" rx="10" fill="#f2c500"/><rect x="347" y="119" width="23" height="49" rx="10" fill="#f2c500"/>
      <path d="m361 134 13-48 26 8-11 48" fill="#e84b35" stroke="#222"/><path d="m373 103 22-9m-27 24 24-10" fill="none" stroke="#ffde49" strokeWidth="5"/>
      <path d="M424 133h55l-7 31h-41z" fill="#f8f8f8"/><circle cx="439" cy="146" r="4" fill="#111"/><circle cx="462" cy="146" r="4" fill="#111"/>
      <path d="M117 311h34v43h-34z" fill="#fff"/><path d="m125 321 18 0m-18 10 18 0m-18 10 18 0" fill="none" stroke="#e1ae00" strokeWidth="4"/>
    </g>
    <path d="m102 385 26-25 19 16m332-6 30-28 16 13" fill="none" stroke="#efc100" strokeWidth="10" strokeLinecap="round" strokeLinejoin="round"/>
  </svg>;
}

const benefits = [
  { icon: Zap, title: "Same Day Delivery", detail: "For supported PIN codes" },
  { icon: ShieldCheck, title: "100% Secure Payments", detail: "UPI, cards & netbanking" },
  { icon: Headset, title: "Dedicated Support", detail: "We’re here to help", href: "/contact" },
  { icon: Check, title: "Easy Returns", detail: "Hassle-free requests", href: "/return-exchange" },
];

export default async function HomePage() {
  const [categoryResult, catalogueResult, bannerResult, bestsellerResult, trendingResult] = await Promise.all([
    getCategories(), getProducts({ limit: 20 }), getPromotionalBanners(), getBestsellers(undefined, 5), getBestsellers(30, 5),
  ]);
  const { categories, error: categoryError } = categoryResult;
  const { products: catalogue, error: catalogueError } = catalogueResult;
  const featured = catalogue.filter((product) => product.is_featured).slice(0, 5);
  const offers = catalogue.filter((product) => product.original_price !== null && product.original_price > product.selling_price).slice(0, 5);
  const hasSales = bestsellerResult.products.length > 0 || trendingResult.products.length > 0;

  return <>
    {categories.length ? <nav className="home-category-navigation" aria-label="Shop categories"><div className="home-category-navigation-inner wrap">
      <Link className="home-category-all" href="/categories"><LayoutGrid size={17}/>All Categories</Link>
      <div className="home-category-links">{categories.map((category) => {
        const Icon = categoryIcon(category);
        return <Link href={`/categories/${category.slug}`} key={category.id}><Icon size={18} aria-hidden="true"/><span>{category.name}</span></Link>;
      })}</div>
      <Link className="home-category-deals" href="/#deals"><Tag size={17}/>Deals</Link>
    </div></nav> : null}

    <div className="wrap home-page">
      <section className="home-hero" aria-label="BlitzKart shopping">
        <div className="home-hero-copy">
          <span className="home-hero-eyebrow"><Zap size={15} fill="currentColor"/> DAILY NEEDS, DELIVERED</span>
          <h1>A Blitz of<br/><span>Convenience.</span></h1>
          <p>Daily essentials, gadgets, sports, gifts and more — at your doorstep in Delhi.</p>
          <div className="home-hero-actions"><Link className="home-shop-button" href="/products">Shop Now <ArrowRight size={19}/></Link><span className="home-hero-local-note">Browse the live BlitzKart catalogue</span></div>
        </div>
        <div className="home-hero-art"><span className="home-art-lightning home-art-lightning-one" aria-hidden="true">ϟ</span><ShoppingBagIllustration/><span className="home-art-lightning home-art-lightning-two" aria-hidden="true">ϟ</span></div>
        <HomeDeliveryStatus/>
      </section>

      <section className="home-benefits" aria-label="BlitzKart service benefits">{benefits.map(({ icon: Icon, title, detail, href }) => {
        const content = <><span className="home-benefit-icon"><Icon size={23} aria-hidden="true"/></span><span><strong>{title}</strong><small>{detail}</small></span></>;
        return href ? <Link className="home-benefit" href={href} key={title}>{content}</Link> : <div className="home-benefit" key={title}>{content}</div>;
      })}</section>

      {categoryError ? <p className="notice home-notice">Categories couldn’t be loaded right now.</p> : categories.length ? <section id="categories" className="section home-categories-section">
        <div className="section-head"><div><span className="section-kicker">FIND YOUR FAVOURITES</span><h2>Shop by Category</h2></div><Link href="/categories">View All Categories <ArrowRight size={15}/></Link></div>
        <div className="home-category-grid">{categories.slice(0, 8).map((category) => {
          const Icon = categoryIcon(category);
          return <Link className="home-category-card" href={`/categories/${category.slug}`} key={category.id}>
            <span className="home-category-image">{category.image_url ? <Image src={category.image_url} alt="" fill sizes="(max-width: 600px) 34vw, (max-width: 900px) 22vw, 130px"/> : <Icon size={42} strokeWidth={1.7} aria-hidden="true"/>}</span>
            <strong>{category.name}</strong>
          </Link>;
        })}{categories.length > 8 ? <Link className="home-category-card home-category-more" href="/categories"><span className="home-category-image"><LayoutGrid size={39}/></span><strong>More</strong></Link> : null}</div>
      </section> : null}

      {catalogueError ? <p className="error home-notice" role="status">Products couldn’t be loaded. Please try again in a moment.</p> : null}
      {!catalogue.length && !catalogueError ? <div className="catalogue-empty"><EmptyState title="The catalogue is getting ready" body="Products will appear here as soon as they’re added to the live BlitzKart catalogue." action="Browse products" href="/products"/></div> : null}

      <span id="offers" className="home-section-anchor" aria-hidden="true"/>
      <ProductShelf title="Special offers" products={offers} href="/products" className="offers-shelf"/>

      {!bannerResult.error && bannerResult.banners.length ? <section className="home-promotions section" id="deals" aria-label="Current promotions">
        <div className="section-head"><div><span className="section-kicker">SELECTED FOR YOU</span><h2>Deals & Offers</h2></div></div>
        <div className="home-promotion-grid">{bannerResult.banners.map((banner) => <article className="home-promotion-card" key={banner.id}>
          {banner.image_url ? <Image className="home-promotion-image" src={banner.image_url} alt="" fill sizes="(max-width: 700px) 92vw, (max-width: 1100px) 45vw, 390px"/> : <span className="home-promotion-mark"><Zap size={25} fill="currentColor"/></span>}
          <div className="home-promotion-copy"><strong>{banner.title}</strong>{banner.body ? <p>{banner.body}</p> : null}{banner.href ? <Link href={banner.href}>{banner.cta_text || "Explore"}<ArrowRight size={15}/></Link> : null}</div>
        </article>)}</div>
      </section> : null}

      <span id="bestsellers" className="home-section-anchor" aria-hidden="true"/>
      <span id="trending" className="home-section-anchor" aria-hidden="true"/>
      {hasSales ? <div className="home-sales-grid"><ProductShelf title="Bestselling products" products={bestsellerResult.products} href="/products" className="sales-grid-shelf"/><ProductShelf title="Trending this month" products={trendingResult.products} href="/products" className="sales-grid-shelf"/></div> : null}
      <span id="new-arrivals" className="home-section-anchor" aria-hidden="true"/>
      <ProductShelf title="New arrivals" products={catalogue.slice(0, 5)} href="/products"/>
      <ProductShelf title="Featured products" products={featured} href="/products"/>
      {catalogue.length ? <ProductShelf title="Explore the catalogue" products={catalogue.slice(5, 15)} href="/products"/> : null}
    </div>
  </>;
}

import Link from "next/link";
import Image from "next/image";
import { ArrowRight, Gamepad2, Gift, HeartPulse, House, LayoutGrid, PackageCheck, Pencil, ShoppingBasket, Smartphone, Tag, Zap } from "lucide-react";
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

const benefits = [
  { art: "lightning", title: "Lightning Fast Delivery", detail: "Same day on serviceable PIN codes" },
  { art: "security", title: "100% Secure Payments", detail: "UPI, cards & netbanking" },
  { art: "support", title: "Dedicated Support", detail: "We’re here to help", href: "/contact" },
  { art: "returns", title: "Easy Returns", detail: "Hassle-free requests", href: "/return-exchange" },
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
      <Link className="home-category-all" href="/categories" aria-label="All categories"><LayoutGrid size={17}/><span className="home-category-all-full">All Categories</span><span className="home-category-all-short">All</span></Link>
      <div className="home-category-links">{categories.map((category) => {
        const Icon = categoryIcon(category);
        return <Link href={`/categories/${category.slug}`} key={category.id}><Icon size={18} aria-hidden="true"/><span>{category.name}</span></Link>;
      })}</div>
      <Link className="home-category-deals" href="/#deals"><Tag size={17}/>Deals</Link>
    </div></nav> : null}

    <div className="wrap home-page">
      <section className="home-hero home-hero-image" aria-label="A Blitz of Convenience from BlitzKart">
        <div className="home-hero-artwork">
          <Image src="/blitzkart-home-hero.png" alt="A Blitz of Convenience. Daily essentials, gadgets, sports, gifts and more, delivered across Delhi. Same Day Delivery for supported PIN codes." fill priority sizes="(max-width: 700px) 100vw, (max-width: 1500px) 94vw, 1420px" />
        </div>
        <div className="home-hero-footer">
          <div className="home-hero-actions"><Link className="home-shop-button" href="/products">Shop Now <ArrowRight size={19}/></Link><span className="home-hero-local-note">Delivery options are confirmed for your PIN code.</span></div>
          <HomeDeliveryStatus/>
        </div>
      </section>

      <section className="home-benefits" aria-label="BlitzKart service benefits">{benefits.map(({ art, title, detail, href }) => {
        const content = <><span className={`home-benefit-icon home-benefit-icon-${art}`} aria-hidden="true"/><span><strong>{title}</strong><small>{detail}</small></span></>;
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

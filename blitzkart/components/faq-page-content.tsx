"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import Link from "next/link";
import Image from "next/image";
import { ArrowRight, ChevronDown, CreditCard, HelpCircle, RefreshCw, Search, ShoppingBag, Truck, UserRound, X, Zap } from "lucide-react";

const categories = [
  { id: "orders", label: "Orders & Shopping", icon: ShoppingBag },
  { id: "delivery", label: "Delivery", icon: Truck },
  { id: "payments", label: "Payments", icon: CreditCard },
  { id: "returns", label: "Returns & Refunds", icon: RefreshCw },
  { id: "account", label: "Account", icon: UserRound },
  { id: "about", label: "About BlitzKart", icon: Zap },
] as const;
type CategoryId = typeof categories[number]["id"];
type Faq = { id: string; question: string; answer: string; action?: { href: string; label: string } };

const faqData: Record<CategoryId, Faq[]> = {
  orders: [
    { id: "place-order", question: "How do I place an order on BlitzKart?", answer: "Browse or search the catalogue, add products to your cart, then continue to checkout. Sign in or create an account, enter a delivery address and serviceable PIN code, choose an available delivery option, and complete payment using a method shown at checkout.", action: { href: "/products", label: "Browse products" } },
    { id: "cancel-order", question: "Can I cancel my order?", answer: "You can request cancellation before dispatch through your order request options. Once an order has been dispatched, cancellation may not be possible through the normal process; contact support for help. Any eligible refund follows the Refund Policy.", action: { href: "/account/requests", label: "Manage order requests" } },
    { id: "modify-order", question: "Can I modify my order after placing it?", answer: "Orders cannot be edited directly after placement. Contact support as soon as possible; whether a change can be made depends on the order’s processing and dispatch status.", action: { href: "/contact", label: "Contact support" } },
    { id: "track-order", question: "How can I track my order?", answer: "Sign in and open My Orders. Select an order to see its current status and any delivery updates recorded for it.", action: { href: "/account/orders", label: "Open My Orders" } },
    { id: "cancelled-order", question: "What happens if my order is cancelled?", answer: "If a paid order is cancelled and qualifies for a refund, the refund is handled under the Refund Policy and normally goes to the original payment method. The payment provider or bank controls how quickly the credit appears.", action: { href: "/refund-policy", label: "Read the Refund Policy" } },
  ],
  delivery: [
    { id: "delivery-options", question: "What delivery options does BlitzKart offer?", answer: "BlitzKart offers Blitz Delivery and Standard Delivery where each option is serviceable for the selected PIN code and items. Available choices and charges are confirmed at checkout." },
    { id: "blitz-delivery", question: "What is Blitz Delivery?", answer: "Blitz Delivery is the same-day option for supported PIN codes and operating hours. It may not be available for every address, item, or time of day." },
    { id: "standard-delivery", question: "What is Standard Delivery?", answer: "Standard Delivery is the regular delivery option. The current estimate is 2–4 business days for supported locations; actual timing can vary." },
    { id: "delivery-time", question: "How long does delivery take?", answer: "Blitz Delivery is same day when available. Standard Delivery is estimated at 2–4 business days. The delivery options shown for your PIN code at checkout are the most relevant for your order." },
    { id: "delivery-charges", question: "What are the delivery charges?", answer: "Delivery charges depend on the PIN code, delivery option, and current store settings. The applicable charge is shown in the cart or checkout before you pay." },
    { id: "delivery-location", question: "Does BlitzKart deliver to my location?", answer: "Delivery is available only for PIN codes currently marked serviceable. Enter your six-digit PIN code using the location selector to check delivery options." },
  ],
  payments: [
    { id: "accepted-payments", question: "What payment methods are accepted?", answer: "New online checkout uses Razorpay. The available options, such as UPI, cards, or netbanking, are displayed by the payment provider at checkout and may depend on provider availability." },
    { id: "upi-payment", question: "Can I pay using UPI?", answer: "UPI is available when it is offered by Razorpay in the checkout flow. Choose the UPI option in the provider’s secure payment window." },
    { id: "payment-security", question: "Is online payment secure?", answer: "Payments are processed by the payment provider, and BlitzKart checks payment status before confirming an order. BlitzKart does not store complete card or UPI credentials." },
    { id: "payment-fails", question: "What happens if my payment fails?", answer: "Check My Orders for the latest payment and order status before trying again. If money was deducted or the status is unclear, contact support with the order number and payment reference. Never share an OTP, card PIN, or UPI PIN." , action: { href: "/contact", label: "Contact support" } },
    { id: "deducted-unconfirmed", question: "What should I do if money is deducted but my order isn't confirmed?", answer: "Check My Orders first. If no confirmed order appears, contact support with the payment reference so the transaction can be checked. Do not send passwords, OTPs, or payment PINs.", action: { href: "/contact", label: "Contact support" } },
  ],
  returns: [
    { id: "return-product", question: "Can I return a product?", answer: "A return or exchange may be available for an incorrect, damaged, defective, or significantly misdescribed product, subject to review, product-specific restrictions, and applicable consumer rights.", action: { href: "/return-exchange", label: "Read the Return & Exchange Policy" } },
    { id: "request-return", question: "How can I request a return?", answer: "Sign in and submit a return or exchange request for the relevant order. Include the product, reason, and any requested photos so the team can review it.", action: { href: "/account/requests", label: "Start a return request" } },
    { id: "eligible-returns", question: "What products are eligible for returns?", answer: "Eligibility depends on the issue and the product. Personal-use, hygiene-sensitive, customised, and customer-damaged products may have restrictions. These restrictions do not remove rights that apply by law.", action: { href: "/return-exchange", label: "See return conditions" } },
    { id: "wrong-damaged", question: "What happens if I receive a damaged or incorrect product?", answer: "Report the issue through your order request or customer support. The policy asks customers to report damaged, defective, or incorrect items within 48 hours of delivery, and to include clear photos where relevant.", action: { href: "/account/requests", label: "Submit a request" } },
    { id: "refund-time", question: "How long do refunds take?", answer: "The Refund Policy says eligible refunds are generally initiated within 2–3 business days after approval. The time for the credit to appear depends on the original payment provider and bank.", action: { href: "/refund-policy", label: "Read the Refund Policy" } },
  ],
  account: [
    { id: "create-account", question: "How do I create an account?", answer: "Open the Account area and choose Create an account. Complete the registration form and sign in to manage orders and delivery updates.", action: { href: "/register", label: "Create an account" } },
    { id: "update-account", question: "How can I update my account information?", answer: "Sign in, open Account Settings, and use the profile controls to update the information available for your account.", action: { href: "/account/settings", label: "Open Account Settings" } },
    { id: "cannot-login", question: "What should I do if I cannot log in?", answer: "Check that you are using the email and password for your account. If you forgot your password, use the password recovery option on the sign-in page.", action: { href: "/forgot-password", label: "Reset your password" } },
    { id: "guest-checkout", question: "Can I place an order without an account?", answer: "Checkout currently requires you to sign in or create a BlitzKart account before placing an order." },
  ],
  about: [
    { id: "what-is-blitzkart", question: "What is BlitzKart?", answer: "BlitzKart is an online shopping service with a live catalogue, PIN-code based delivery availability, account order tracking, and customer support." },
    { id: "where-operates", question: "Where does BlitzKart currently operate?", answer: "BlitzKart currently serves supported locations in Delhi. Enter your PIN code in the location selector to check the delivery options available for your address." },
    { id: "contact-blitzkart", question: "How can I contact BlitzKart?", answer: "For questions about orders or the website, contact the customer support team. For returns and refunds, use the dedicated returns contact shown on the Contact page.", action: { href: "/contact", label: "Contact BlitzKart" } },
    { id: "what-different", question: "What makes BlitzKart different?", answer: "BlitzKart brings shopping, PIN-code checked delivery choices, verified online payments, order updates, and customer support together in one place." },
  ],
};

export function FaqPageContent() {
  const [selectedCategory, setSelectedCategory] = useState<CategoryId>("orders");
  const [expandedId, setExpandedId] = useState<string | null>("place-order");
  const [query, setQuery] = useState("");
  const scrollAfterUpdate = useRef<string | null>(null);
  const normalizedQuery = query.trim().toLocaleLowerCase();
  const activeCategory = categories.find((category) => category.id === selectedCategory)!;
  const ActiveIcon = activeCategory.icon;
  const results = useMemo(() => {
    if (!normalizedQuery) return faqData[selectedCategory].map((faq) => ({ categoryId: selectedCategory, faq }));
    return categories.flatMap((category) => faqData[category.id]
      .filter((faq) => `${faq.question} ${faq.answer}`.toLocaleLowerCase().includes(normalizedQuery))
      .map((faq) => ({ categoryId: category.id, faq })));
  }, [normalizedQuery, selectedCategory]);

  useEffect(() => {
    const faqId = scrollAfterUpdate.current;
    if (!faqId) return;
    document.getElementById(`faq-${faqId}`)?.scrollIntoView({ behavior: "smooth", block: "nearest" });
    scrollAfterUpdate.current = null;
  }, [expandedId, query]);

  function selectCategory(categoryId: CategoryId) {
    setSelectedCategory(categoryId);
    setQuery("");
    setExpandedId(faqData[categoryId][0]?.id ?? null);
  }

  function openSearchResult(categoryId: CategoryId, faqId: string) {
    scrollAfterUpdate.current = faqId;
    setSelectedCategory(categoryId);
    setQuery("");
    setExpandedId(faqId);
  }

  const categoryLabel = (id: CategoryId) => categories.find((category) => category.id === id)!.label;

  return <div className="faq-page">
    <section className="faq-hero">
      <div className="wrap faq-hero-inner">
        <div className="faq-hero-copy">
          <span className="faq-eyebrow">BLITZKART CUSTOMER CARE</span>
          <h1>Help &amp; <span>FAQs</span></h1>
          <p>Find answers to common questions about orders, delivery, payments and more.</p>
          <form className="faq-search" role="search" onSubmit={(event) => event.preventDefault()}>
            <Search size={21} aria-hidden="true"/>
            <label className="sr-only" htmlFor="faq-search-input">Search questions and answers</label>
            <input id="faq-search-input" type="search" value={query} onChange={(event) => setQuery(event.target.value)} placeholder="Search for a question (e.g. ‘delivery time’, ‘cancellation’)"/>
            {query ? <button className="faq-search-clear" type="button" onClick={() => setQuery("")} aria-label="Clear search"><X size={18}/></button> : null}
            <button className="faq-search-submit" type="submit">Search</button>
          </form>
        </div>
        <div className="faq-hero-art"><Image className="faq-reference-image" src="/brand/faq-help-box-clean.png" alt="An open yellow BlitzKart parcel with question and message bubbles" width={198} height={177} priority sizes="(max-width: 700px) 220px, 340px"/></div>
      </div>
    </section>

    <nav className="wrap faq-category-cards" aria-label="FAQ categories">
      {categories.map(({ id, label, icon: Icon }) => <button key={id} type="button" className={`faq-category-card${selectedCategory === id && !normalizedQuery ? " is-active" : ""}`} onClick={() => selectCategory(id)} aria-pressed={selectedCategory === id && !normalizedQuery}>
        <span className="faq-category-icon"><Icon size={25} strokeWidth={2}/></span><span>{label}</span>
      </button>)}
    </nav>

    <section className="wrap faq-content-layout">
      <aside className="faq-sidebar" aria-label="FAQ category navigation">
        <h2>Categories</h2>
        <div>{categories.map(({ id, label, icon: Icon }) => <button type="button" key={id} className={`faq-sidebar-link${selectedCategory === id && !normalizedQuery ? " is-active" : ""}`} onClick={() => selectCategory(id)} aria-pressed={selectedCategory === id && !normalizedQuery}>
          <Icon size={19}/><span>{label}</span><ChevronDown className="faq-sidebar-chevron" size={15}/>
        </button>)}</div>
      </aside>
      <div className="faq-results" aria-live="polite">
        <header className="faq-results-heading">
          <span className="faq-results-icon">{normalizedQuery ? <Search size={23}/> : <ActiveIcon size={23}/>}</span>
          <div><span className="section-kicker">{normalizedQuery ? "SEARCH RESULTS" : "BLITZKART HELP"}</span><h2>{normalizedQuery ? `Results for “${query.trim()}”` : activeCategory.label}</h2></div>
          {normalizedQuery ? <span className="faq-result-count">{results.length} {results.length === 1 ? "answer" : "answers"}</span> : null}
        </header>
        {results.length ? <div className="faq-accordion-list">{results.map(({ categoryId, faq }) => {
          const isExpanded = expandedId === faq.id;
          const CategoryIcon = categories.find((category) => category.id === categoryId)!.icon;
          return <article id={`faq-${faq.id}`} className={`faq-accordion-item${isExpanded ? " is-expanded" : ""}`} key={faq.id}>
            <button type="button" className="faq-question" onClick={() => normalizedQuery ? openSearchResult(categoryId, faq.id) : setExpandedId(isExpanded ? null : faq.id)} aria-expanded={isExpanded} aria-controls={`faq-answer-${faq.id}`}>
              <span className="faq-question-copy">{normalizedQuery ? <span className="faq-question-category"><CategoryIcon size={14}/>{categoryLabel(categoryId)}</span> : null}<strong>{faq.question}</strong></span>
              <ChevronDown className="faq-question-chevron" size={20}/>
            </button>
            <div id={`faq-answer-${faq.id}`} className="faq-answer" data-open={isExpanded} aria-hidden={!isExpanded}>
              <div className="faq-answer-inner"><p>{faq.answer}</p>{faq.action ? <Link href={faq.action.href} className="faq-answer-link" tabIndex={isExpanded ? 0 : -1}>{faq.action.label}<ArrowRight size={15}/></Link> : null}</div>
            </div>
          </article>;
        })}</div> : <div className="faq-no-results"><span><HelpCircle size={24}/></span><h3>No results found</h3><p>Try a different word or browse one of the categories above.</p><button type="button" className="btn btn-outline" onClick={() => setQuery("")}>Clear search</button></div>}
      </div>
    </section>

    <section className="wrap faq-support-banner">
      <div className="faq-support-art"><Image className="faq-support-reference-image" src="/brand/faq-support-agent.png" alt="Customer support team member wearing a headset" width={122} height={91} sizes="(max-width: 700px) 140px, 190px"/></div>
      <div className="faq-support-copy"><span className="section-kicker">HERE WHEN YOU NEED US</span><h2>Still need help?</h2><p>Our support team is here to assist you with your orders, delivery, payments or any other queries.</p></div>
      <Link className="btn faq-support-button" href="/contact">Contact Support <ArrowRight size={18}/></Link>
    </section>
  </div>;
}

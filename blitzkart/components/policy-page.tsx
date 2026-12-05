import Link from "next/link";
import { ContactSupportForm } from "@/components/contact-support-form";

type PolicySection = {
  heading: string;
  paragraphs?: string[];
  bullets?: string[];
  closing?: string[];
};

type PolicyDocument = {
  title: string;
  lastUpdated?: string;
  introduction?: string;
  sections: PolicySection[];
  contactHeading: string;
};

const lastUpdated = "30 November 2026";

const policies: Record<string, PolicyDocument> = {
  privacy: {
    title: "Privacy Policy",
    lastUpdated: "30 November 2026",
    introduction: "This page explains, in plain language, what BlitzKart collects when you shop or contact us, why it is used, and how to ask about it. Form data is used to handle the request you submit; it is not used to sign you up for marketing.",
    sections: [
      { heading: "1. Information collected", paragraphs: ["The information collected depends on how you use BlitzKart. Forms ask only for details needed for the request shown on that form."], bullets: ["Account registration: your name, email address, and password handled by the existing authentication provider. A consent record stores the time and versions of the privacy notice and terms accepted when the account was created.", "Account and order details: name, email, mobile number, delivery address and PIN code, order contents, delivery choices, and payment status or transaction references.", "Contact form: name, email address, optional phone number, subject and message.", "Signed-in support form: account contact details, optional selected order, subject and message.", "Order request forms: account and selected order, request type and reason, optional details, and optional photos for a return or exchange.", "Consent record: when you submit a support or order request, the server records the consent time, notice version and request purpose.", "Abuse prevention: the public contact form uses a keyed hash of the request IP as a rate-limit key. The support request itself does not store that IP as a raw address."] },
      { heading: "2. Why information is used", paragraphs: ["BlitzKart uses these details to create and manage your account and orders, check delivery, coordinate payment and fulfilment, respond to the enquiry or request you submit, keep its request status, protect the forms from misuse, and meet applicable record-keeping requirements. Contact and support form details are not used to send marketing or add you to promotional mailing lists or WhatsApp groups."] },
      { heading: "3. How information is processed", paragraphs: ["Account, support and request records are stored in BlitzKart's website database and account systems. A selected order may be linked to a support request so the team can review the right order. Payment details are handled by the payment provider shown at checkout; BlitzKart receives payment status and transaction references needed to manage the order. Delivery details are shared with the delivery service as needed to fulfil an order. Optional return or exchange photos are stored with the related request and are available to the team reviewing it."] },
      { heading: "4. Service providers and sharing", paragraphs: ["Website infrastructure providers process information for account, database and website operation. Payment and delivery providers receive the information they need for the payment or delivery service. Information may also be disclosed where required by law. This policy does not claim that every provider receives every category of data."] },
      { heading: "5. Cookies and account sessions", paragraphs: ["The website uses the session and preference mechanisms needed to sign in, keep your account secure and remember choices such as delivery location. Browser settings can manage cookies, but blocking essential session cookies can prevent sign-in and checkout from working."] },
      { heading: "6. Retention", paragraphs: ["Support and customer requests are stored in the website database so the team can review and manage them. Some order and payment records may need to remain available for service, accounting, disputes or legal obligations. A specific retention schedule and automatic deletion period have not been confirmed in the current BlitzKart configuration. [BlitzKart owner: set and publish retention periods for account, order, payment, support, request, image and rate-limit records, then update this section.]"] },
      { heading: "7. Your privacy requests", paragraphs: ["You can ask BlitzKart about personal information linked to you, request a correction or erasure, raise a privacy concern, or request withdrawal of consent where consent is the basis for that processing. Use the form below; signed-in customers can also request account deletion from Account → Privacy & data rights. BlitzKart may need to verify the account before acting. Do not include passwords, one-time codes, card details or UPI PINs.", "The withdrawal form sends your request to the existing support queue for review. Sending the form does not automatically change a consent setting or mean that the request has already been processed. The team will review the request and tell you what action is taken."] },
      { heading: "8. Privacy contact", paragraphs: ["Privacy requests submitted through the form are routed to BlitzKart's existing customer support queue. You can also contact support@blitzkart.store. No designated privacy officer or named privacy contact has been provided for this website. [BlitzKart owner: add the designated privacy contact's name or role and direct contact details, if applicable.]"] },
      { heading: "9. Children's information", paragraphs: ["[BlitzKart owner/legal reviewer: confirm how age-related information and requests involving children are handled before publishing a final policy for this topic.] "] },
      { heading: "10. Policy updates", paragraphs: ["This policy was updated on 30 November 2026. BlitzKart will update this page when its information practices or confirmed policy details change."] },
    ],
    contactHeading: "11. Contact Us",
  },
  terms: {
    title: "Terms & Conditions",
    introduction: "Welcome to BlitzKart. By accessing or purchasing from our website, you agree to the following Terms & Conditions.",
    sections: [
      { heading: "1. General", paragraphs: ["BlitzKart operates as an online shopping platform offering products across various categories.", "By using our website, you agree to comply with these terms and applicable Indian laws."] },
      { heading: "2. Account Registration", paragraphs: ["Customers are responsible for:"], bullets: ["Providing accurate registration information.", "Maintaining account security.", "Keeping their login credentials confidential.", "Ensuring that their account information remains updated."] },
      { heading: "3. Product Information", paragraphs: ["We make reasonable efforts to display accurate product descriptions, images, specifications and prices.", "Minor variations in product appearance, packaging or availability may occur."] },
      { heading: "4. Pricing and Payments", bullets: ["All prices are displayed in Indian Rupees (INR).", "Applicable taxes and additional charges will be displayed where required.", "Payments must be completed through available payment methods.", "Orders are subject to successful payment verification."] },
      { heading: "5. Order Acceptance", paragraphs: ["Placing an order does not automatically guarantee acceptance.", "BlitzKart reserves the right to cancel orders in cases involving:"], bullets: ["Product unavailability.", "Pricing or listing errors.", "Suspected fraudulent activity.", "Incorrect customer information.", "Operational or delivery restrictions."], closing: ["Any eligible refund will be processed according to our Refund Policy."] },
      { heading: "6. Delivery", paragraphs: ["Delivery services depend on the customer's PIN code and service availability.", "BlitzKart may offer Blitz Delivery (same-day delivery) and Standard Delivery (estimated 2–4 days). Actual delivery timelines may vary."] },
      { heading: "7. Customer Responsibilities", paragraphs: ["Customers must provide accurate contact and delivery details and ensure that someone is available to receive the order."] },
      { heading: "8. Intellectual Property", paragraphs: ["All website content, branding, logos, graphics and original materials belonging to BlitzKart may not be reproduced without permission."] },
      { heading: "9. Limitation of Liability", paragraphs: ["BlitzKart shall not be responsible for delays or service interruptions beyond its reasonable control, subject to applicable consumer protection laws.", "Nothing in these terms excludes rights or remedies that cannot legally be excluded."] },
      { heading: "10. Changes to Terms", paragraphs: ["BlitzKart may update these terms from time to time. Updated terms will be published on this page."] },
      { heading: "11. Governing Law", paragraphs: ["These terms are governed by the laws of India, subject to applicable consumer protection legislation."] },
    ],
    contactHeading: "12. Contact Us",
  },
  refund: {
    title: "Refund Policy",
    introduction: "At BlitzKart, customer satisfaction is important to us. This policy explains how refunds are handled.",
    sections: [
      { heading: "1. Refund Eligibility", paragraphs: ["Customers may be eligible for a refund in situations including:"], bullets: ["Order cancellation before dispatch.", "Order cancellation by BlitzKart.", "Product unavailable after payment.", "Wrong product delivered.", "Product received in damaged condition.", "Approved returns under our Return & Exchange Policy.", "Payment deducted without successful order confirmation."] },
      { heading: "2. Refund Approval", paragraphs: ["All refund requests are reviewed by our support team.", "Customers may be asked to provide:"], bullets: ["Order ID.", "Registered mobile number.", "Payment reference or transaction ID.", "Product photographs or other supporting information, where relevant."] },
      { heading: "3. Refund Processing Time", paragraphs: ["Once approved:"], bullets: ["Refunds will generally be initiated within 2–3 business days.", "Actual credit time depends on the payment provider and customer's bank.", "Refunds will normally be sent to the original payment method."] },
      { heading: "4. Failed Transactions", paragraphs: ["If payment is deducted but the order is not successfully created, customers should contact our support team.", "We will verify the transaction and assist with the refund where applicable."] },
      { heading: "5. Refund Limitations", paragraphs: ["Refunds will be assessed according to the product condition, reason for the request and applicable consumer protection requirements.", "Nothing in this policy limits statutory consumer rights."] },
      { heading: "6. Delivery Charges", paragraphs: ["Delivery and other additional charges will be reviewed according to the reason for the refund and applicable consumer protection requirements."] },
      { heading: "7. Refund Status", paragraphs: ["Customers can contact support to check their refund status."] },
    ],
    contactHeading: "8. Contact Us",
  },
  returns: {
    title: "Return & Exchange Policy",
    introduction: "BlitzKart aims to ensure that customers receive the products they ordered in satisfactory condition.",
    sections: [
      { heading: "1. Return Eligibility", paragraphs: ["Customers may request a return or exchange if:"], bullets: ["The wrong product was delivered.", "The product arrived damaged.", "The product has a manufacturing defect.", "The product received significantly differs from its description.", "Another legally recognised return ground applies."] },
      { heading: "2. Return Request Period", paragraphs: ["Customers should report damaged, defective or incorrect products within 48 hours of delivery.", "This reporting period helps us investigate the issue. It does not remove any statutory consumer rights."] },
      { heading: "3. Required Information", paragraphs: ["Customers may need to provide:"], bullets: ["Order ID.", "Product name.", "Description of the issue.", "Photographs or videos showing the issue.", "Registered mobile number."] },
      { heading: "4. Exchange", paragraphs: ["Where an exchange is approved:"], bullets: ["A replacement may be arranged subject to stock availability.", "If the replacement is unavailable, an appropriate refund may be provided.", "Customers will be informed about the next steps."] },
      { heading: "5. Non-Returnable Products", paragraphs: ["Certain products may have category-specific return restrictions, particularly:"], bullets: ["Personal-use products.", "Hygiene-sensitive products.", "Products specifically customised for customers.", "Products damaged due to customer misuse."], closing: ["These restrictions do not apply where a return, replacement or refund is required by law."] },
      { heading: "6. Return Pickup", paragraphs: ["Where applicable, BlitzKart may arrange a return pickup through an available delivery partner.", "Customers may also be provided with alternative return instructions."] },
      { heading: "7. Inspection", paragraphs: ["Returned products may be inspected to verify the reported issue."] },
      { heading: "8. Refunds", paragraphs: ["Approved refunds will be handled according to our Refund Policy."] },
    ],
    contactHeading: "9. Contact Us",
  },
  shipping: {
    title: "Shipping & Delivery Policy",
    introduction: "BlitzKart offers delivery services depending on customer location, PIN code and operational availability.",
    sections: [
      { heading: "1. Available Delivery Services", paragraphs: ["A. Blitz Delivery", "Same-day delivery.", "Available only in supported locations and PIN codes.", "Operating hours: 10:00 AM – 10:00 PM.", "Orders placed outside operating hours may be eligible for Standard Delivery.", "B. Standard Delivery", "Estimated delivery: 2–4 business days.", "Available in supported serviceable locations.", "Delivery timelines may vary depending on destination and logistics availability."] },
      { heading: "2. Delivery Availability", paragraphs: ["Delivery availability depends on:"], bullets: ["Customer PIN code.", "Product availability.", "Delivery partner availability.", "Operational hours.", "Weather and other unforeseen circumstances."], closing: ["BlitzKart may enable or disable specific delivery services for selected PIN codes."] },
      { heading: "3. Shipping Charges", paragraphs: ["Applicable shipping charges will be displayed during checkout.", "Additional charges, if any, such as packaging or handling fees, will be disclosed before order confirmation."] },
      { heading: "4. Order Processing", paragraphs: ["Orders are processed after successful payment verification or confirmation through an available payment method.", "Processing times may vary depending on order volume and product availability."] },
      { heading: "5. Tracking", paragraphs: ["Where tracking is available, customers may receive tracking information through available communication channels."] },
      { heading: "6. Delivery Attempts", paragraphs: ["Customers should provide accurate delivery information and remain available to receive their orders.", "If delivery cannot be completed, another attempt or further instructions may be arranged."] },
      { heading: "7. Delivery Delays", paragraphs: ["Delivery estimates are not guaranteed. Delays may occur due to:"], bullets: ["Weather conditions.", "Traffic restrictions.", "Logistics disruptions.", "Incorrect delivery details.", "Unforeseen operational circumstances."] },
      { heading: "8. Incorrect Address", paragraphs: ["Customers should contact support immediately if they identify an incorrect delivery address.", "Address changes may not be possible once an order has been dispatched."] },
    ],
    contactHeading: "9. Contact Us",
  },
  cancellation: {
    title: "Cancellation Policy",
    introduction: "BlitzKart understands that customers may occasionally need to cancel their orders.",
    sections: [
      { heading: "1. Customer Cancellation", paragraphs: ["Customers may request cancellation before their order is dispatched.", "Cancellation requests can be submitted through:"], bullets: ["Customer support email.", "Available website support channels.", "Official customer support phone number."] },
      { heading: "2. Orders Already Dispatched", paragraphs: ["Once an order has been dispatched, cancellation may not be possible through the normal cancellation process.", "Customers should contact support for assistance.", "This does not affect any applicable statutory cancellation or return rights."] },
      { heading: "3. Cancellation by BlitzKart", paragraphs: ["BlitzKart may cancel an order in situations such as:"], bullets: ["Product unavailability.", "Incorrect product pricing.", "Payment verification failure.", "Suspected fraudulent transactions.", "Delivery service unavailability.", "Other legitimate operational reasons."] },
      { heading: "4. Refund for Cancelled Orders", paragraphs: ["If an order is successfully cancelled after payment:"], bullets: ["The refund will generally be initiated within 2–3 business days.", "Refunds will normally be processed through the original payment method.", "Actual credit time depends on the payment provider and bank."] },
      { heading: "5. Partial Cancellation", paragraphs: ["If an order contains multiple products, customers may request cancellation of individual items before dispatch, subject to order-processing limitations."] },
      { heading: "6. Failed Delivery", paragraphs: ["If an order cannot be delivered, BlitzKart may contact the customer to arrange another delivery attempt or resolve the issue.", "Any RTO-related charges or deductions will be handled transparently and in accordance with applicable law. No automatic deduction will override statutory consumer rights."] },
    ],
    contactHeading: "7. Contact Us",
  },
};

export function PolicyPage({ policy }: { policy: keyof typeof policies }) {
  const document = policies[policy];
  return <div className="wrap policy-wrap">
    <header className="policy-heading">
      <span className="section-kicker">BLITZKART · LEGAL</span>
      <h1 className="page-title">{document.title}</h1>
      <p className="policy-updated">Last Updated: {document.lastUpdated ?? lastUpdated}</p>
    </header>
    <article className="panel policy-document">
      {document.introduction ? <p className="policy-introduction">{document.introduction}</p> : null}
      {document.sections.map((section) => <section className="policy-section" key={section.heading}>
        <h2>{section.heading}</h2>
        {section.paragraphs?.map((paragraph, index) => <p key={`${section.heading}-p-${index}`}>{paragraph}</p>)}
        {section.bullets ? <ul>{section.bullets.map((bullet) => <li key={bullet}>{bullet}</li>)}</ul> : null}
        {section.closing?.map((paragraph, index) => <p key={`${section.heading}-closing-${index}`}>{paragraph}</p>)}
        {policy === "privacy" && section.heading.startsWith("7.") ? <div id="privacy-requests" className="privacy-request-embed"><h3>Make a privacy request</h3><p>Use this form to request withdrawal of consent or ask about your personal information. It creates a support request for the team to review.</p><ContactSupportForm variant="privacy"/></div> : null}
      </section>)}
      <section className="policy-section policy-contact">
        <h2>{document.contactHeading}</h2>
        {policy === "privacy" ? <p><strong>Privacy requests:</strong> Use the form above or <Link href="/contact">contact BlitzKart</Link>. Signed-in customers can <Link href="/account/privacy">request account deletion</Link>.</p> : null}
        <p><strong>Business:</strong> BlitzKart</p>
        {policy === "refund" || policy === "returns"
          ? <p>For return or refund assistance, contact us at <a href="mailto:returns@blitzkart.store">returns@blitzkart.store</a>.</p>
          : <p>Contact us at <a href="mailto:support@blitzkart.store">support@blitzkart.store</a> for any questions or concerns regarding this policy.</p>}
        <p><strong>Phone:</strong> <a href="tel:+918506006599">+91 8506006599</a></p>
        <p><strong>Website:</strong> <a href="https://www.blitzkart.store">blitzkart.store</a></p>
      </section>
    </article>
  </div>;
}

export type { PolicyDocument, PolicySection };

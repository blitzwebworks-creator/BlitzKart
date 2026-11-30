import Link from "next/link";
import { Mail, MessageCircle, Phone } from "lucide-react";

export function SupportContactDetails({ showBusinessInquiries = true }: { showBusinessInquiries?: boolean } = {}) {
  return <aside className="support-contact-details" aria-label="BlitzKart contact information">
    <h2>Contact BlitzKart</h2>
    <p>For help with your order, contact the support team using the details below.</p>
    <div className="support-contact-method"><span className="support-contact-method-icon"><Phone size={17}/></span><span><small>Call our support team</small><a href="tel:+919870423636">+91 9870423636</a></span></div>
    <div className="support-contact-method"><span className="support-contact-method-icon"><Phone size={17}/></span><span><small>Alternate phone</small><a href="tel:+918506006599">+91 8506006599</a></span></div>
    <div className="support-contact-method"><span className="support-contact-method-icon"><Mail size={17}/></span><span><small>Customer Support</small><a href="mailto:support@blitzkart.store">support@blitzkart.store</a></span></div>
    <div className="support-contact-method"><span className="support-contact-method-icon"><Mail size={17}/></span><span><small>Returns & Refunds</small><a href="mailto:returns@blitzkart.store">returns@blitzkart.store</a></span></div>
    {showBusinessInquiries ? <div className="support-contact-method"><span className="support-contact-method-icon"><Mail size={17}/></span><span><small>Business Inquiries</small><a href="mailto:business@blitzkart.store">business@blitzkart.store</a></span></div> : null}
    <Link className="btn btn-outline support-whatsapp-link" href="https://wa.me/918506006599?text=Hello%20BlitzKart%2C%20I%20need%20help%20with%20a%20return%20or%20exchange." target="_blank" rel="noreferrer"><MessageCircle size={17}/> Returns & exchanges on WhatsApp</Link>
    <small>WhatsApp return and exchange messages go to +91 8506006599.</small>
  </aside>;
}

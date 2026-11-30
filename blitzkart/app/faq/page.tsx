import type { Metadata } from "next";
import { FaqPageContent } from "@/components/faq-page-content";

export const metadata: Metadata = {
  title: "Help & FAQs",
  description: "Answers about BlitzKart orders, delivery, payments, returns, and your account.",
};

export default function FaqPage() {
  return <FaqPageContent/>;
}

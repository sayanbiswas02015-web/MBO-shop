import React from "react";
import PolicyFaqLayout from "@/components/PolicyFaqLayout";
import { STORE_INFO } from "@/data/policies";

export const metadata = {
  title: "Terms & Conditions | THE MYSTERY & BEAUTY OF THE OCEAN (MBO)",
};

export default function TermsAndConditionsPage() {
  return (
    <PolicyFaqLayout
      title="Terms & Conditions"
      subtitle="Governing retail & wholesale purchases from THE MYSTERY & BEAUTY OF THE OCEAN (MBO)."
    >
      <section>
        <h2 className="font-[family-name:var(--font-outfit)] text-lg font-extrabold text-[#0F172A]">
          1. Store &amp; Livestock Accuracy
        </h2>
        <p className="mt-2">
          All ornamental fish, shrimp, snails, crayfish, and aquatic plants are living organisms; natural variations in pattern, fin spread, and size within listed inch ranges may occur.
        </p>
      </section>
      <section className="rounded-xl border border-red-200 bg-red-50/70 p-4">
        <h2 className="font-[family-name:var(--font-outfit)] text-lg font-extrabold text-[#DC2626]">
          2. Delivery Charges, COD Terms &amp; 7-Day Maximum Delivery Time
        </h2>
        <ul className="mt-2 list-disc space-y-1.5 pl-5 text-sm">
          <li className="font-bold text-[#DC2626]">
            Delivery charges will apply to all orders and will be discussed and informed through a phone call before order confirmation.
          </li>
          <li>
            <strong>Cash on Delivery (COD):</strong> 50% of the product bill must be pre-paid via BharatPe UPI/QR at checkout. The remaining 50% balance and applicable delivery charge will be collected before shipment.
          </li>
          <li>
            <strong>Maximum Delivery Time:</strong> All confirmed orders are delivered within a maximum of <strong>7 days</strong>.
          </li>
          <li>
            Live livestock is conditioned and dispatched Monday through Thursday within our 30 km Kanchrapara delivery radius.
          </li>
        </ul>
      </section>
      <section>
        <h2 className="font-[family-name:var(--font-outfit)] text-lg font-extrabold text-[#0F172A]">
          3. DOA Policy &amp; Governing Jurisdiction
        </h2>
        <p className="mt-2">
          Dead-on-Arrival (DOA) replacement claims require a continuous, uninterrupted unboxing video submitted within 3 hours of delivery to {STORE_INFO.phoneDisplay} or {STORE_INFO.email}. Any disputes are subject to jurisdiction in West Bengal, India.
        </p>
      </section>
    </PolicyFaqLayout>
  );
}

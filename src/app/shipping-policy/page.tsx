import React from "react";
import PolicyFaqLayout from "@/components/PolicyFaqLayout";
import { STORE_INFO } from "@/data/policies";

export const metadata = {
  title: "Shipping Policy | THE MYSTERY & BEAUTY OF THE OCEAN (MBO)",
};

export default function ShippingPolicyPage() {
  return (
    <PolicyFaqLayout
      title="Shipping Policy"
      subtitle="Transparent delivery terms engineered for 100% safe live ornamental fish & aquatic plant transit."
    >
      <section className="rounded-xl border border-red-200 bg-red-50/70 p-5">
        <h2 className="font-[family-name:var(--font-outfit)] text-lg font-extrabold text-[#DC2626]">
          1. Delivery Charges &amp; 30 km Delivery Radius
        </h2>
        <p className="mt-2 font-semibold text-[#DC2626]">
          Delivery charges will apply and will be discussed and informed over a phone call before order confirmation.
        </p>
        <p className="mt-2 text-slate-700">
          THE MYSTERY &amp; BEAUTY OF THE OCEAN (MBO) delivers live aquatic livestock and supplies within a <strong>30 km radius of Milannagar, Rathtala, Kanchrapara (PIN - 743145)</strong>. There is <strong>no minimum order amount</strong> required for delivery.
        </p>
        <p className="mt-2 text-slate-700">
          Your delivery fee covers insulated packaging, pure medical oxygen refilling, double-sealed breather/poly bags, and cushioning.
        </p>
      </section>

      <section>
        <h2 className="font-[family-name:var(--font-outfit)] text-lg font-extrabold text-[#0F172A]">
          2. Maximum Delivery Time &amp; Live Dispatch Schedule
        </h2>
        <p className="mt-2">
          <strong>Maximum Delivery Time:</strong> Orders are delivered within a maximum of <strong>7 days</strong> from order confirmation.
        </p>
        <p className="mt-2">
          To prevent live fish, shrimp, snails, crayfish, and aquatic plants from sitting in closed courier hubs over Sundays, <strong>live orders are dispatched Monday through Thursday</strong> from our Kanchrapara hub ({STORE_INFO.address}). Orders placed Thursday afternoon through Sunday are conditioned and shipped on the following Monday.
        </p>
      </section>

      <section>
        <h2 className="font-[family-name:var(--font-outfit)] text-lg font-extrabold text-[#0F172A]">
          3. Cash on Delivery (COD) Pre-Payment Policy
        </h2>
        <p className="mt-2">
          For <strong>Cash on Delivery (COD)</strong> orders, <strong>50% of the bill amount</strong> must be pre-paid upfront via BharatPe UPI / QR at checkout. The <strong>remaining 50% balance along with confirmed delivery charges will be collected before shipment</strong>.
        </p>
      </section>
    </PolicyFaqLayout>
  );
}

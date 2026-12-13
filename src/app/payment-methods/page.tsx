import React from "react";
import QRCode from "qrcode";
import PolicyFaqLayout from "@/components/PolicyFaqLayout";
import { PAYMENT_UPI_CONFIG } from "@/data/policies";

export const metadata = {
  title: "Payment Methods | THE MYSTERY & BEAUTY OF THE OCEAN (MBO)",
};

export default async function PaymentMethodsPage() {
  const upiUri = `upi://pay?pa=${encodeURIComponent(
    PAYMENT_UPI_CONFIG.upiId
  )}&pn=${encodeURIComponent(PAYMENT_UPI_CONFIG.merchantName)}&cu=INR`;
  const qrDataUrl = await QRCode.toDataURL(upiUri, { width: 220, margin: 1 });

  return (
    <PolicyFaqLayout
      title="Payment Methods"
      subtitle="Flexible Indian payment options including Instant UPI QR, UPI ID, Cards, NetBanking & Cash on Delivery (COD)."
    >
      <div className="grid grid-cols-1 gap-6 md:grid-cols-12">
        <section className="rounded-3xl border border-slate-200/80 bg-gradient-to-br from-[#F8FAFC] to-[#F0F7FF]/60 p-6 shadow-xs md:col-span-7">
          <div className="flex items-center justify-between gap-2">
            <h2 className="font-[family-name:var(--font-outfit)] text-xl font-extrabold text-[#0F172A]">
              Accepted Payment Options (INR ₹)
            </h2>
            <span className="inline-flex items-center gap-1 rounded-full bg-emerald-50 px-2.5 py-1 text-[10px] font-bold uppercase tracking-wider text-[#16A34A] ring-1 ring-emerald-200">
              256-Bit SSL
            </span>
          </div>
          <div className="mt-4 space-y-3 text-sm">
            <div className="rounded-2xl border border-slate-200/80 bg-white p-4 shadow-2xs">
              <div className="font-bold text-[#0F172A]">Pay by UPI QR Code</div>
              <p className="mt-1 text-xs leading-relaxed text-slate-600">
                Scan the exact-amount dynamic UPI QR directly at checkout using Google Pay, PhonePe, Paytm, or BHIM.
              </p>
              <div className="mt-2.5 flex flex-wrap items-center justify-between gap-2 rounded-xl border border-slate-100 bg-[#F8FAFC] px-3 py-2 text-xs">
                <span>
                  Merchant: <strong className="text-[#0F172A]">{PAYMENT_UPI_CONFIG.merchantName}</strong> ({PAYMENT_UPI_CONFIG.providerLabel})
                </span>
                <code className="break-all rounded bg-white px-2 py-0.5 font-mono font-bold text-[#1E3A8A] ring-1 ring-slate-200">
                  {PAYMENT_UPI_CONFIG.upiId}
                </code>
              </div>
            </div>

            <div className="rounded-2xl border border-slate-200/80 bg-white p-4 shadow-2xs">
              <div className="font-bold text-[#0F172A]">UPI Instant Pay &amp; RuPay Credit Card on UPI</div>
              <p className="mt-1 text-xs leading-relaxed text-slate-600">
                Pay seamlessly to{" "}
                <code className="break-all font-mono font-semibold text-[#1E3A8A]">
                  {PAYMENT_UPI_CONFIG.upiId}
                </code>{" "}
                via Google Pay, PhonePe, Paytm, BHIM &amp; all bank UPI apps. Credit Card on UPI carries a 3% processing surcharge.
              </p>
            </div>

            <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
              <div className="rounded-2xl border border-slate-200/80 bg-white p-4 shadow-2xs">
                <div className="font-bold text-[#0F172A]">Credit &amp; Debit Cards</div>
                <p className="mt-1 text-xs leading-relaxed text-slate-600">
                  Visa, Mastercard, RuPay &amp; Amex via Razorpay (Debit: 0% fee · Credit: +3% card surcharge).
                </p>
              </div>
              <div className="rounded-2xl border border-slate-200/80 bg-white p-4 shadow-2xs">
                <div className="font-bold text-[#0F172A]">NetBanking &amp; EMI</div>
                <p className="mt-1 text-xs leading-relaxed text-slate-600">
                  SBI, HDFC, ICICI, Axis, Kotak, Bandhan &amp; 50+ banks (EMI available on orders ₹3,000+).
                </p>
              </div>
            </div>

            <div className="rounded-2xl border border-amber-200/80 bg-amber-50/70 p-4 shadow-2xs">
              <div className="font-bold text-amber-950">Cash on Delivery (COD · 50% Advance)</div>
              <p className="mt-1 text-xs leading-relaxed text-amber-900">
                Pre-pay <strong>50% of the bill amount</strong> upfront via Razorpay at checkout. The{" "}
                <strong>remaining 50% balance (plus applicable delivery charge informed via phone call) will be collected before shipment</strong>.
              </p>
            </div>
          </div>
        </section>

        <section className="flex flex-col items-center justify-center rounded-3xl border border-slate-200/80 bg-white p-6 text-center shadow-sm md:col-span-5">
          <span className="inline-flex items-center gap-1.5 rounded-full bg-[#EFF6FF] px-3 py-1 text-[10px] font-extrabold uppercase tracking-wider text-[#1E3A8A]">
            Official Store QR
          </span>
          <h3 className="mt-3 font-[family-name:var(--font-outfit)] text-base font-extrabold uppercase tracking-wider text-[#0F172A]">
            Instant UPI Payment QR
          </h3>
          <p className="mt-1 text-xs text-slate-500">
            Scan with any UPI app (Paytm / GPay / PhonePe / BHIM)
          </p>
          <div className="mt-4 rounded-2xl border border-slate-200 bg-gradient-to-b from-white to-slate-50 p-3 shadow-sm">
            <img
              src={qrDataUrl}
              alt={`UPI QR Code - ${PAYMENT_UPI_CONFIG.merchantName}`}
              className="h-48 w-48 rounded-xl bg-white p-1"
            />
          </div>
          <div className="mt-4 text-xs font-extrabold text-[#0F172A]">
            {PAYMENT_UPI_CONFIG.merchantName}
          </div>
          <code className="mt-1.5 break-all rounded-full border border-slate-200 bg-[#F8FAFC] px-3 py-1 font-mono text-[11px] font-bold text-[#1E3A8A]">
            {PAYMENT_UPI_CONFIG.upiId}
          </code>
        </section>
      </div>
    </PolicyFaqLayout>
  );
}

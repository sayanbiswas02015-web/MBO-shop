"use client";

import React, { useState } from "react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { ArrowUpRight, Mail, MapPin, Phone, User } from "lucide-react";
import FacebookIcon from "./FacebookIcon";
import { STORE_INFO } from "@/data/policies";
import { useStore } from "@/context/StoreContext";

export default function Footer() {
  const pathname = usePathname();
  const { showToast } = useStore();
  const [email, setEmail] = useState("");

  if (pathname.startsWith("/mbo-control")) {
    return null;
  }

  const handleSubscribe = (e: React.FormEvent) => {
    e.preventDefault();
    if (!email.trim() || !email.includes("@")) {
      showToast("Please enter a valid email address.");
      return;
    }
    showToast("Subscribed to MBO ocean restocks & care alerts!");
    setEmail("");
  };

  return (
    <footer className="relative overflow-hidden border-t border-slate-200/80 bg-gradient-to-b from-[#F8FAFC] to-[#EEF3F9] pb-20 text-slate-700 md:pb-0">
      <div className="mx-auto max-w-[1400px] px-4 py-12 md:py-16">
        <div className="grid grid-cols-1 gap-10 md:grid-cols-2 lg:grid-cols-4">
          {/* Col 1: Brand & Contact */}
          <div className="space-y-4">
            <div>
              <div className="flex items-center gap-2.5">
                <img
                  src={STORE_INFO.logoUrl}
                  alt="MBO Aquarium Shop Logo"
                  className="h-10 w-14 shrink-0 rounded-lg border border-slate-200 object-cover shadow-sm"
                />
                <span className="font-[family-name:var(--font-outfit)] text-base font-extrabold text-[#0F172A]">
                  THE MYSTERY &amp; BEAUTY OF THE OCEAN
                </span>
              </div>
              <p className="mt-1.5 text-xs font-medium italic text-[#1E3A8A]">
                &ldquo;{STORE_INFO.tagline}&rdquo;
              </p>
            </div>

            <div className="space-y-2.5 text-sm">
              <div className="flex items-center gap-2.5">
                <User className="h-4 w-4 shrink-0 text-[#1E3A8A]" />
                <p className="text-xs font-bold text-[#0F172A]">
                  Owner: {STORE_INFO.ownerName}
                </p>
              </div>

              <div className="flex items-start gap-2.5">
                <MapPin className="mt-0.5 h-4 w-4 shrink-0 text-[#1E3A8A]" />
                <div>
                  <p className="text-slate-700">{STORE_INFO.address}</p>
                  <a
                    href={STORE_INFO.mapsUrl}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="mt-0.5 inline-flex items-center gap-1 text-xs font-bold text-[#1E3A8A] hover:underline"
                  >
                    Get Directions <ArrowUpRight className="h-3.5 w-3.5" />
                  </a>
                </div>
              </div>

              <div className="flex items-center gap-2.5">
                <Mail className="h-4 w-4 shrink-0 text-[#1E3A8A]" />
                <a
                  href={`mailto:${STORE_INFO.email}`}
                  className="break-all text-xs font-medium hover:text-[#111111] hover:underline"
                >
                  {STORE_INFO.email}
                </a>
              </div>

              <div className="flex items-center gap-2.5">
                <Phone className="h-4 w-4 shrink-0 text-[#1E3A8A]" />
                <a
                  href={`tel:${STORE_INFO.phoneRaw}`}
                  className="text-sm font-semibold text-[#111111] hover:underline"
                >
                  {STORE_INFO.phoneDisplay}
                </a>
              </div>
            </div>

            <div className="flex items-center gap-3 pt-1">
              <a
                href={STORE_INFO.facebookUrl}
                target="_blank"
                rel="noopener noreferrer"
                aria-label="MBO Facebook Page"
                className="inline-flex items-center gap-2 rounded-lg border border-slate-200 bg-white px-3 py-1.5 text-xs font-semibold text-[#0F172A] shadow-xs transition hover:border-[#1E3A8A] hover:text-[#1E3A8A]"
              >
                <FacebookIcon className="h-4 w-4 text-[#1E3A8A]" />
                Facebook Community
              </a>
            </div>
          </div>

          {/* Col 2: Help */}
          <div>
            <h3 className="font-[family-name:var(--font-outfit)] text-sm font-bold uppercase tracking-wider text-[#0F172A]">
              Help
            </h3>
            <ul className="mt-4 space-y-2.5 text-sm">
              <li>
                <Link href="/privacy-policy" className="hover:text-[#111111] hover:underline">
                  Privacy Policy
                </Link>
              </li>
              <li>
                <Link href="/refund-replacement-policy" className="hover:text-[#111111] hover:underline">
                  Refund &amp; Replacement Policy
                </Link>
              </li>
              <li>
                <Link href="/shipping-policy" className="hover:text-[#111111] hover:underline">
                  Shipping Policy (Chargeable Delivery)
                </Link>
              </li>
              <li>
                <Link href="/terms-and-conditions" className="hover:text-[#111111] hover:underline">
                  Terms &amp; Conditions
                </Link>
              </li>
              <li>
                <Link href="/faqs" className="hover:text-[#111111] hover:underline">
                  FAQs
                </Link>
              </li>
            </ul>
          </div>

          {/* Col 3: Useful Links */}
          <div>
            <h3 className="font-[family-name:var(--font-outfit)] text-sm font-bold uppercase tracking-wider text-[#0F172A]">
              Useful Links
            </h3>
            <ul className="mt-4 space-y-2.5 text-sm">
              <li>
                <Link href="/shop" className="hover:text-[#111111] hover:underline">
                  Our Store
                </Link>
              </li>
              <li>
                <Link href="/payment-methods" className="hover:text-[#111111] hover:underline">
                  Payment Methods
                </Link>
              </li>
              <li>
                <Link href="/wholesale-order" className="hover:text-[#111111] hover:underline">
                  Wholesale Order
                </Link>
              </li>
              <li>
                <Link href="/track-order" className="hover:text-[#111111] hover:underline">
                  Track Order
                </Link>
              </li>
              <li>
                <Link href="/about-us" className="hover:text-[#111111] hover:underline">
                  About Us
                </Link>
              </li>
              <li>
                <Link href="/contact-us" className="hover:text-[#111111] hover:underline">
                  Contact Us
                </Link>
              </li>
            </ul>
          </div>

          {/* Col 4: Sign Up for Email */}
          <div>
            <h3 className="font-[family-name:var(--font-outfit)] text-sm font-bold uppercase tracking-wider text-[#0F172A]">
              Sign Up for Email
            </h3>
            <p className="mt-3 text-xs leading-relaxed text-slate-600">
              Get weekly rare livestock arrival lists, aquascaping guides &amp; first-order offers.
            </p>
            <form onSubmit={handleSubscribe} className="mt-4 flex flex-col gap-2.5">
              <input
                type="email"
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                placeholder="Enter your email address"
                className="w-full rounded-lg border border-slate-300 bg-white px-3.5 py-2.5 text-sm text-[#111111] outline-none focus:border-[#0F172A]"
              />
              <button
                type="submit"
                className="inline-flex items-center justify-center gap-1.5 rounded-lg bg-[#111111] px-4 py-2.5 text-sm font-semibold text-white transition hover:bg-[#1E3A8A]"
              >
                Subscribe <ArrowUpRight className="h-4 w-4" />
              </button>
            </form>
            <p className="mt-3 text-[11px] text-slate-500">
              Use code <span className="font-bold text-[#DC2626]">MBO10</span> for 10% OFF your first order.
            </p>
          </div>
        </div>
      </div>

      {/* Bottom Copyright & Payment Icons */}
      <div className="border-t border-slate-200/80 bg-white/80 backdrop-blur-sm">
        <div className="mx-auto flex max-w-[1400px] flex-col items-center justify-between gap-3 px-4 py-4 text-xs text-slate-600 sm:flex-row">
          <p className="text-center font-medium sm:text-left">
            &copy; 2026 THE MYSTERY &amp; BEAUTY OF THE OCEAN (MBO). All Rights Reserved.
          </p>
          <div className="flex flex-wrap items-center justify-center gap-2">
            {["UPI QR", "VISA", "Mastercard", "RuPay", "NetBanking"].map((method) => (
              <span
                key={method}
                className="rounded-md border border-slate-200 bg-[#F8FAFC] px-2.5 py-1 text-[10px] font-bold tracking-wider text-slate-700 shadow-2xs"
              >
                {method}
              </span>
            ))}
          </div>
        </div>
      </div>
    </footer>
  );
}

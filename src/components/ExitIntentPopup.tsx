"use client";

import React, { useState } from "react";
import Link from "next/link";
import { Check, Copy, Sparkles, X } from "lucide-react";
import { useStore } from "@/context/StoreContext";
import { formatINR } from "@/data/catalog";

export default function ExitIntentPopup() {
  const { products, isExitPopupOpen, closeExitPopup, addToCart, showToast } = useStore();
  const [copied, setCopied] = useState(false);

  if (!isExitPopupOpen) return null;

  const recommended = products.filter((p) => p.stock > 0 && p.isPopular).slice(0, 5);

  const handleCopy = async () => {
    try {
      await navigator.clipboard.writeText("MBO10");
      setCopied(true);
      showToast("Coupon MBO10 copied! Apply it in Cart or Checkout for 10% OFF.");
      setTimeout(() => setCopied(false), 2500);
    } catch {
      showToast("Use code MBO10 at checkout for 10% OFF!");
    }
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/65 p-4 backdrop-blur-xs">
      <div className="fixed inset-0" onClick={closeExitPopup} />
      <div className="animate-modal-pop relative z-10 grid w-full max-w-3xl overflow-hidden rounded-2xl border border-slate-200/80 bg-white shadow-2xl md:grid-cols-2">
        <button
          type="button"
          onClick={closeExitPopup}
          aria-label="Close offer popup"
          className="absolute right-3 top-3 z-20 flex h-8 w-8 items-center justify-center rounded-full bg-white/90 text-slate-700 shadow hover:bg-[#111111] hover:text-white"
        >
          <X className="h-4 w-4" />
        </button>

        {/* Left Column: Authentic Aquarium Visual + Offer */}
        <div className="relative flex flex-col justify-between bg-[#0F172A] p-6 text-white">
          <img
            src="/images/banners/hero-1.jpg"
            alt="MBO Planted Aquarium"
            className="absolute inset-0 h-full w-full object-cover opacity-35"
          />
          <div className="relative z-10">
            <span className="inline-flex items-center gap-1 rounded-full bg-[#DC2626] px-2.5 py-1 text-[11px] font-bold uppercase tracking-wider text-white">
              <Sparkles className="h-3 w-3" /> First Order Exclusive
            </span>
            <h2 className="mt-4 font-[family-name:var(--font-outfit)] text-2xl font-extrabold leading-tight">
              Wait! Before You Dive Out...
            </h2>
            <p className="mt-2 text-sm text-slate-200">
              Get <strong className="text-[#FACC15]">10% OFF</strong> your first aquarium order of farm-conditioned live fish, shrimp &amp; aquatic plants.
            </p>
          </div>

          <div className="relative z-10 mt-6 rounded-xl border border-white/20 bg-white/10 p-4 backdrop-blur-md">
            <div className="text-[11px] font-semibold uppercase tracking-wider text-slate-200">
              One-Click Coupon Code
            </div>
            <div className="mt-2 flex items-center justify-between gap-2 rounded-lg bg-white px-3 py-2 text-[#111111]">
              <span className="font-mono text-base font-extrabold tracking-widest">MBO10</span>
              <button
                type="button"
                onClick={handleCopy}
                className="inline-flex items-center gap-1 rounded-md bg-[#111111] px-3 py-1.5 text-xs font-bold text-white transition hover:bg-[#1E3A8A]"
              >
                {copied ? <Check className="h-3.5 w-3.5 text-[#16A34A]" /> : <Copy className="h-3.5 w-3.5" />}
                {copied ? "Copied" : "Copy"}
              </button>
            </div>
            <p className="mt-2 text-[11px] text-slate-300">
              Live arrival guarantee · Chargeable Pan-India shipping
            </p>
          </div>
        </div>

        {/* Right Column: Scrollable Recommended Products */}
        <div className="flex max-h-[420px] flex-col bg-white p-5">
          <h3 className="font-[family-name:var(--font-outfit)] text-sm font-bold uppercase tracking-wider text-[#0F172A]">
            Recommended Products
          </h3>
          <div className="mt-3 flex-1 space-y-2.5 overflow-y-auto pr-1">
            {recommended.map((p) => (
              <div
                key={p.id}
                className="flex items-center gap-3 rounded-xl border border-slate-100 bg-[#F5F7FA] p-2.5"
              >
                <Link
                  href={`/product/${p.slug}`}
                  onClick={closeExitPopup}
                  className="h-16 w-12 shrink-0 overflow-hidden rounded-lg bg-white"
                >
                  <img src={p.images[0]} alt={p.name} className="h-full w-full object-cover" />
                </Link>
                <div className="min-w-0 flex-1">
                  <Link
                    href={`/product/${p.slug}`}
                    onClick={closeExitPopup}
                    className="line-clamp-1 text-xs font-bold text-[#111111] hover:text-[#1E3A8A]"
                  >
                    {p.name}
                  </Link>
                  <div className="mt-0.5 flex items-center gap-2">
                    <span className="text-xs font-bold text-[#DC2626]">{formatINR(p.salePrice)}</span>
                    <span className="text-[11px] text-slate-400 line-through">
                      {formatINR(p.regularPrice)}
                    </span>
                  </div>
                </div>
                <button
                  type="button"
                  onClick={() => {
                    addToCart(p.id, 1, true);
                    closeExitPopup();
                  }}
                  className="shrink-0 rounded-lg bg-[#111111] px-2.5 py-1.5 text-[11px] font-bold text-white hover:bg-[#1E3A8A]"
                >
                  Add
                </button>
              </div>
            ))}
          </div>
          <Link
            href="/shop"
            onClick={closeExitPopup}
            className="mt-4 block w-full rounded-lg border border-slate-300 py-2 text-center text-xs font-bold text-[#111111] hover:bg-[#F5F7FA]"
          >
            Explore All Ocean Wonders →
          </Link>
        </div>
      </div>
    </div>
  );
}

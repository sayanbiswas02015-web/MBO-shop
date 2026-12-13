"use client";

import React, { useEffect, useState } from "react";
import Link from "next/link";
import { CheckCircle2, Heart, Play, ShoppingBag, X } from "lucide-react";
import { useStore } from "@/context/StoreContext";
import { discountPercent, formatINR } from "@/data/catalog";
import ProductVideoPlayer from "./ProductVideoPlayer";

export default function QuickViewModal() {
  const { quickViewProduct, closeQuickView, addToCart, toggleWishlist, isInWishlist } = useStore();
  const [showVideo, setShowVideo] = useState(false);

  useEffect(() => {
    setShowVideo(false);
  }, [quickViewProduct?.id]);

  if (!quickViewProduct) return null;

  const p = quickViewProduct;
  const pct = discountPercent(p.regularPrice, p.salePrice);
  const wished = isInWishlist(p.id);
  const soldOut = p.stock <= 0;

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/60 p-4 backdrop-blur-xs">
      <div className="fixed inset-0" onClick={closeQuickView} />
      <div className="animate-modal-pop relative z-10 grid max-h-[92vh] w-full max-w-2xl overflow-y-auto rounded-2xl border border-slate-200/80 bg-white shadow-2xl md:grid-cols-2 md:overflow-hidden">
        <button
          type="button"
          onClick={closeQuickView}
          aria-label="Close quick view"
          className="absolute right-3 top-3 z-20 rounded-full bg-white/90 p-1.5 text-slate-700 shadow hover:bg-[#111111] hover:text-white"
        >
          <X className="h-4 w-4" />
        </button>

        <div className="relative aspect-[4/3] w-full bg-slate-100 md:aspect-[2/3]">
          {showVideo && p.videoUrl ? (
            <ProductVideoPlayer
              url={p.videoUrl}
              title={p.name}
              poster={p.images[0]}
              className="h-full w-full"
              autoPlay
            />
          ) : (
            <img src={p.images[0]} alt={p.name} className="h-full w-full object-cover" />
          )}
          {p.videoUrl && (
            <button
              type="button"
              onClick={() => setShowVideo((v) => !v)}
              className="absolute bottom-3 left-3 inline-flex items-center gap-1.5 rounded-full bg-[#0F172A]/90 px-3 py-1.5 text-[11px] font-bold text-white shadow-md backdrop-blur-sm transition hover:bg-[#1E3A8A]"
            >
              <Play className="h-3 w-3 fill-current" />
              {showVideo ? "View Photo" : "Watch Video"}
            </button>
          )}
        </div>

        <div className="flex flex-col justify-between p-6">
          <div>
            <span className="text-[11px] font-bold uppercase tracking-wider text-[#1E3A8A]">
              {p.categoryName}
            </span>
            <h2 className="mt-1 font-[family-name:var(--font-outfit)] text-xl font-extrabold text-[#111111]">
              {p.name}
            </h2>
            <p className="mt-1 text-xs font-medium text-slate-500">{p.unitLabel}</p>

            <div className="mt-3 flex items-center gap-2.5">
              <span className="text-xl font-extrabold text-[#16A34A]">{formatINR(p.salePrice)}</span>
              {p.regularPrice > p.salePrice && (
                <>
                  <span className="text-sm text-slate-400 line-through">
                    {formatINR(p.regularPrice)}
                  </span>
                  <span className="rounded-full bg-[#DC2626] px-2 py-0.5 text-[11px] font-bold text-white">
                    {pct}% OFF
                  </span>
                </>
              )}
            </div>

            <p className="mt-3 text-xs leading-relaxed text-slate-600">{p.shortDescription}</p>

            <div className="mt-4 grid grid-cols-2 gap-2 rounded-xl bg-[#F5F7FA] p-3 text-[11px]">
              <div>
                <span className="text-slate-400">pH Range:</span>{" "}
                <strong className="text-[#111111]">{p.careGuide.ph}</strong>
              </div>
              <div>
                <span className="text-slate-400">Temp:</span>{" "}
                <strong className="text-[#111111]">{p.careGuide.temperature}</strong>
              </div>
              <div className="col-span-2">
                <span className="text-slate-400">Tank Size:</span>{" "}
                <strong className="text-[#111111]">{p.careGuide.tankSize}</strong>
              </div>
            </div>

            <div className="mt-3 flex items-center gap-1.5 text-xs font-semibold text-[#16A34A]">
              <CheckCircle2 className="h-4 w-4" />
              {soldOut ? "Currently Sold Out" : `${p.stock} available · Mon–Thu Live Dispatch`}
            </div>
          </div>

          <div className="mt-6 space-y-2.5">
            <div className="flex gap-2">
              <button
                type="button"
                disabled={soldOut}
                onClick={() => {
                  addToCart(p.id, 1, true);
                  closeQuickView();
                }}
                className="flex flex-1 items-center justify-center gap-2 rounded-lg bg-[#111111] py-3 text-xs font-bold text-white transition hover:bg-[#1E3A8A] disabled:cursor-not-allowed disabled:bg-slate-300"
              >
                <ShoppingBag className="h-4 w-4" />
                {soldOut ? "Sold Out" : `Add to Cart - ${formatINR(p.salePrice)}`}
              </button>
              <button
                type="button"
                onClick={() => toggleWishlist(p.id)}
                aria-label="Toggle wishlist"
                className={`flex h-11 w-11 items-center justify-center rounded-lg border ${
                  wished ? "border-[#DC2626] text-[#DC2626]" : "border-slate-300 text-slate-700"
                }`}
              >
                <Heart className="h-4 w-4" fill={wished ? "currentColor" : "none"} />
              </button>
            </div>
            <Link
              href={`/product/${p.slug}`}
              onClick={closeQuickView}
              className="block w-full rounded-lg border border-slate-200 py-2 text-center text-xs font-bold text-slate-700 hover:bg-[#F5F7FA]"
            >
              View Full Care Guide &amp; Details →
            </Link>
          </div>
        </div>
      </div>
    </div>
  );
}

"use client";

import React from "react";
import Link from "next/link";
import { Eye, Heart, Play, ShoppingBag } from "lucide-react";
import { Product } from "@/types/store";
import { discountPercent, formatINR } from "@/data/catalog";
import { useStore } from "@/context/StoreContext";

interface ProductCardProps {
  product: Product;
  className?: string;
}

export default function ProductCard({ product, className = "" }: ProductCardProps) {
  const { addToCart, toggleWishlist, isInWishlist, openQuickView } = useStore();
  const isSoldOut = product.stock <= 0;
  const pct = discountPercent(product.regularPrice, product.salePrice);
  const wished = isInWishlist(product.id);

  return (
    <article
      className={`group flex h-full flex-col justify-between rounded-2xl border border-slate-200/75 bg-white p-2 shadow-2xs transition-all duration-300 hover:-translate-y-1 hover:border-sky-200 hover:shadow-[0_18px_36px_-16px_rgba(15,23,42,0.22)] ${className}`}
    >
      <div>
        <div className="relative aspect-[2/3] w-full overflow-hidden rounded-xl bg-slate-100">
          <Link href={`/product/${product.slug}`} className="block h-full w-full">
            <img
              src={product.images[0]}
              alt={product.name}
              loading="lazy"
              className={`h-full w-full object-cover transition-transform duration-500 group-hover:scale-[1.06] ${
                isSoldOut ? "opacity-65 grayscale-[25%]" : ""
              }`}
            />
          </Link>

          {/* Top-left Status / Discount Pill */}
          <div className="pointer-events-none absolute left-2 top-2 flex flex-col gap-1.5 sm:left-2.5 sm:top-2.5">
            {isSoldOut ? (
              <span className="rounded-full bg-[#0F172A]/90 px-2.5 py-1 text-[10px] font-bold uppercase tracking-wide text-white shadow-sm backdrop-blur-sm sm:text-[11px]">
                Sold Out
              </span>
            ) : pct > 0 ? (
              <span className="rounded-full bg-gradient-to-r from-[#DC2626] to-rose-500 px-2.5 py-0.5 text-[10px] font-extrabold tracking-wide text-white shadow-sm sm:text-[11px]">
                -{pct}% OFF
              </span>
            ) : null}
            {product.videoUrl && (
              <span className="inline-flex w-fit items-center gap-1 rounded-full bg-[#0F172A]/85 px-2 py-0.5 text-[10px] font-bold text-white shadow-sm backdrop-blur-md">
                <Play className="h-2.5 w-2.5 fill-current" />
                Video
              </span>
            )}
          </div>

          {/* Top-right Wishlist + Quick View */}
          <div className="absolute right-2 top-2 flex flex-col gap-1.5 sm:right-2.5 sm:top-2.5">
            <button
              type="button"
              onClick={() => toggleWishlist(product.id)}
              aria-label={wished ? "Remove from wishlist" : "Add to wishlist"}
              className={`flex h-7 w-7 items-center justify-center rounded-full bg-white/95 shadow-sm backdrop-blur-sm transition hover:scale-110 sm:h-8 sm:w-8 ${
                wished ? "text-[#DC2626]" : "text-slate-700 hover:text-[#DC2626]"
              }`}
            >
              <Heart className="h-3.5 w-3.5 sm:h-4 sm:w-4" fill={wished ? "currentColor" : "none"} />
            </button>
            <button
              type="button"
              onClick={() => openQuickView(product)}
              aria-label={`Quick view ${product.name}`}
              className="flex h-7 w-7 items-center justify-center rounded-full bg-white/95 text-slate-700 opacity-95 shadow-sm backdrop-blur-sm transition hover:scale-110 hover:bg-[#0F172A] hover:text-white sm:h-8 sm:w-8 md:opacity-0 md:group-hover:opacity-100"
            >
              <Eye className="h-3.5 w-3.5 sm:h-4 sm:w-4" />
            </button>
          </div>

          {/* Desktop Hover Quick Add to Cart Bar */}
          {!isSoldOut && (
            <div className="absolute inset-x-2.5 bottom-2.5 hidden translate-y-2 opacity-0 transition-all duration-300 group-hover:translate-y-0 group-hover:opacity-100 md:block">
              <button
                type="button"
                onClick={() => addToCart(product.id, 1, true)}
                className="flex w-full items-center justify-center gap-1.5 rounded-xl bg-[#0F172A]/95 py-2 text-xs font-bold text-white shadow-lg backdrop-blur-md transition hover:bg-[#1E3A8A]"
              >
                <ShoppingBag className="h-3.5 w-3.5" />
                Add to Cart
              </button>
            </div>
          )}
        </div>

        {/* Clean Text Stack */}
        <div className="mt-2.5 flex flex-col gap-1 px-1 pb-1">
          <span className="truncate text-[10px] font-bold uppercase tracking-wider text-slate-400">
            {product.categoryName}
          </span>
          <Link
            href={`/product/${product.slug}`}
            className="line-clamp-2 text-xs font-semibold leading-snug text-[#0F172A] transition hover:text-[#1E3A8A] sm:text-sm"
          >
            {product.name}
          </Link>
          <div className="mt-0.5 flex items-baseline gap-2 tabular-nums">
            <span className="text-xs font-extrabold text-[#DC2626] sm:text-sm">
              {formatINR(product.salePrice)}
            </span>
            {product.regularPrice > product.salePrice && (
              <span className="text-[11px] text-slate-400 line-through sm:text-xs">
                {formatINR(product.regularPrice)}
              </span>
            )}
          </div>
        </div>
      </div>

      {/* Mobile One-Tap Add to Cart */}
      <button
        type="button"
        disabled={isSoldOut}
        onClick={() => addToCart(product.id, 1, true)}
        className="mt-2 flex w-full items-center justify-center gap-1.5 rounded-xl bg-[#0F172A] py-2 text-[11px] font-bold text-white transition hover:bg-[#1E3A8A] disabled:bg-slate-200 disabled:text-slate-500 md:hidden"
      >
        <ShoppingBag className="h-3.5 w-3.5" />
        {isSoldOut ? "Sold Out" : "Add to Cart"}
      </button>
    </article>
  );
}

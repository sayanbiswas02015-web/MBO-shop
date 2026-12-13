"use client";

import React from "react";
import Link from "next/link";
import { Heart, ShoppingBag, Trash2 } from "lucide-react";
import { useStore } from "@/context/StoreContext";
import CustomerLoginGate from "@/components/CustomerLoginGate";
import { formatINR } from "@/data/catalog";

export default function WishlistPage() {
  const { user, authChecked, wishlist, toggleWishlist, addToCart, getProduct } = useStore();
  const items = wishlist.map((id) => getProduct(id)).filter((p): p is NonNullable<typeof p> => Boolean(p));

  return (
    <div className="bg-white pb-16">
      <div className="border-b border-slate-100 bg-[#F5F7FA]">
        <div className="mx-auto max-w-[1400px] px-4 py-6">
          <h1 className="font-[family-name:var(--font-outfit)] text-2xl font-extrabold text-[#0F172A] sm:text-3xl">
            My Wishlist ({user ? items.length : 0})
          </h1>
          <p className="mt-1 text-xs text-slate-500">
            Save your favorite ornamental fish, shrimp &amp; planted tank selections for your next order.
          </p>
        </div>
      </div>

      <div className="mx-auto max-w-[1400px] px-4 py-8">
        {!authChecked ? (
          <div className="py-12 text-center text-xs text-slate-500">Checking account session...</div>
        ) : !user ? (
          <CustomerLoginGate
            title="Customer Login Required"
            description="Please sign in or create an MBO customer account to save products and view your wishlist."
            nextPath="/wishlist"
          />
        ) : items.length === 0 ? (
          <div className="rounded-2xl border border-slate-200 bg-[#F5F7FA] p-12 text-center">
            <Heart className="mx-auto h-10 w-10 text-slate-400" />
            <h2 className="mt-3 font-[family-name:var(--font-outfit)] text-lg font-bold text-[#111111]">
              Your wishlist is empty
            </h2>
            <Link
              href="/shop"
              className="mt-4 inline-block rounded-lg bg-[#111111] px-6 py-2.5 text-xs font-bold text-white"
            >
              Explore Our Store
            </Link>
          </div>
        ) : (
          <div className="grid grid-cols-2 gap-4 sm:grid-cols-3 md:grid-cols-4 lg:grid-cols-5">
            {items.map((p) => {
              const soldOut = p.stock <= 0;
              return (
                <div
                  key={p.id}
                  className="flex flex-col justify-between rounded-xl border border-slate-200 p-3"
                >
                  <div>
                    <Link
                      href={`/product/${p.slug}`}
                      className="block aspect-[2/3] overflow-hidden rounded-lg bg-slate-100"
                    >
                      <img src={p.images[0]} alt={p.name} className="h-full w-full object-cover" />
                    </Link>
                    <Link
                      href={`/product/${p.slug}`}
                      className="mt-2.5 block line-clamp-2 text-sm font-bold text-[#111111] hover:text-[#1E3A8A]"
                    >
                      {p.name}
                    </Link>
                    <div className="mt-1 flex items-center gap-2">
                      <span className="text-sm font-bold text-[#DC2626]">{formatINR(p.salePrice)}</span>
                      {p.regularPrice > p.salePrice && (
                        <span className="text-xs text-slate-400 line-through">
                          {formatINR(p.regularPrice)}
                        </span>
                      )}
                    </div>
                  </div>

                  <div className="mt-3 flex gap-2">
                    <button
                      type="button"
                      disabled={soldOut}
                      onClick={() => addToCart(p.id, 1, true)}
                      className="flex flex-1 items-center justify-center gap-1.5 rounded-lg bg-[#111111] py-2 text-xs font-bold text-white hover:bg-[#1E3A8A] disabled:bg-slate-300"
                    >
                      <ShoppingBag className="h-3.5 w-3.5" />
                      {soldOut ? "Sold Out" : "Add to Cart"}
                    </button>
                    <button
                      type="button"
                      onClick={() => toggleWishlist(p.id)}
                      aria-label={`Remove ${p.name} from wishlist`}
                      className="flex h-9 w-9 items-center justify-center rounded-lg border border-slate-200 text-slate-500 hover:text-[#DC2626]"
                    >
                      <Trash2 className="h-4 w-4" />
                    </button>
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </div>
    </div>
  );
}

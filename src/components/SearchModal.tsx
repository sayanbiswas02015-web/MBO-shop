"use client";

import React, { useMemo, useState } from "react";
import Link from "next/link";
import { ArrowRight, Search, X } from "lucide-react";
import { useStore } from "@/context/StoreContext";
import { CATEGORIES, formatINR } from "@/data/catalog";

export default function SearchModal() {
  const { products, isSearchOpen, closeSearch } = useStore();
  const [query, setQuery] = useState("");

  const results = useMemo(() => {
    const q = query.trim().toLowerCase();
    if (!q) {
      return {
        categories: CATEGORIES.filter((c) => c.isStoryVisible).slice(0, 6),
        products: products.filter((p) => p.isPopular).slice(0, 6),
      };
    }
    return {
      categories: CATEGORIES.filter((c) => c.name.toLowerCase().includes(q)).slice(0, 4),
      products: products
        .filter(
          (p) =>
            p.name.toLowerCase().includes(q) ||
            p.categoryName.toLowerCase().includes(q) ||
            p.shortDescription.toLowerCase().includes(q)
        )
        .slice(0, 8),
    };
  }, [products, query]);

  if (!isSearchOpen) return null;

  return (
    <div className="fixed inset-0 z-50 flex items-start justify-center bg-slate-950/60 px-4 pt-16 backdrop-blur-xs">
      <div className="fixed inset-0" onClick={closeSearch} />
      <div className="animate-modal-pop relative z-10 w-full max-w-2xl overflow-hidden rounded-2xl border border-slate-200/80 bg-white shadow-2xl">
        <div className="flex items-center gap-3 border-b border-slate-200 px-4 py-3.5">
          <Search className="h-5 w-5 text-slate-400" />
          <input
            type="text"
            autoFocus
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="Search Guppy, Betta, Cherry Shrimp, Anubias, Discus, Fish Food..."
            className="flex-1 text-sm text-[#111111] outline-none placeholder:text-slate-400"
          />
          <button
            type="button"
            onClick={closeSearch}
            aria-label="Close search"
            className="rounded-lg p-1.5 text-slate-500 hover:bg-slate-100"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        <div className="max-h-[70vh] overflow-y-auto p-5">
          {results.categories.length > 0 && (
            <div className="mb-5">
              <div className="mb-2 text-[11px] font-bold uppercase tracking-wider text-slate-400">
                Categories
              </div>
              <div className="flex flex-wrap gap-2">
                {results.categories.map((cat) => (
                  <Link
                    key={cat.slug}
                    href={`/product-category/${cat.slug}`}
                    onClick={closeSearch}
                    className="inline-flex items-center gap-1.5 rounded-full border border-slate-200 bg-[#F5F7FA] px-3 py-1 text-xs font-semibold text-[#0F172A] hover:border-[#1E3A8A]"
                  >
                    {cat.name}
                  </Link>
                ))}
              </div>
            </div>
          )}

          <div>
            <div className="mb-2.5 flex items-center justify-between">
              <span className="text-[11px] font-bold uppercase tracking-wider text-slate-400">
                {query.trim() ? "Matching Products" : "Popular Searches"}
              </span>
              <Link
                href="/shop"
                onClick={closeSearch}
                className="inline-flex items-center gap-1 text-xs font-bold text-[#1E3A8A] hover:underline"
              >
                View Full Store <ArrowRight className="h-3.5 w-3.5" />
              </Link>
            </div>

            {results.products.length === 0 ? (
              <p className="py-8 text-center text-sm text-slate-500">
                No aquatic species or supplies found for &ldquo;{query}&rdquo;.
              </p>
            ) : (
              <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-2">
                {results.products.map((p) => (
                  <Link
                    key={p.id}
                    href={`/product/${p.slug}`}
                    onClick={closeSearch}
                    className="flex items-center gap-3 rounded-xl border border-slate-100 p-2 transition hover:border-slate-300 hover:bg-[#F5F7FA]"
                  >
                    <img
                      src={p.images[0]}
                      alt={p.name}
                      className="h-16 w-12 shrink-0 rounded-lg object-cover"
                    />
                    <div className="min-w-0 flex-1">
                      <p className="truncate text-xs font-bold text-[#111111]">{p.name}</p>
                      <p className="text-[11px] text-slate-500">{p.categoryName}</p>
                      <div className="mt-1 flex items-center gap-2">
                        <span className="text-xs font-bold text-[#DC2626]">{formatINR(p.salePrice)}</span>
                        {p.regularPrice > p.salePrice && (
                          <span className="text-[11px] text-slate-400 line-through">
                            {formatINR(p.regularPrice)}
                          </span>
                        )}
                      </div>
                    </div>
                  </Link>
                ))}
              </div>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}

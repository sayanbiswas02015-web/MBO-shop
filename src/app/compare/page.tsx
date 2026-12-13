"use client";

import React from "react";
import Link from "next/link";
import { Scale, ShoppingBag, X } from "lucide-react";
import { useStore } from "@/context/StoreContext";
import CustomerLoginGate from "@/components/CustomerLoginGate";
import { PRODUCTS, formatINR, getProductById } from "@/data/catalog";

export default function ComparePage() {
  const { user, authChecked, compareIds, toggleCompare, addToCart } = useStore();
  const items = compareIds
    .map((id) => getProductById(id))
    .filter((p): p is NonNullable<typeof p> => Boolean(p));

  return (
    <div className="bg-white pb-16">
      <div className="border-b border-slate-100 bg-[#F5F7FA]">
        <div className="mx-auto max-w-[1400px] px-4 py-6">
          <h1 className="font-[family-name:var(--font-outfit)] text-2xl font-extrabold text-[#0F172A] sm:text-3xl">
            Compare Species &amp; Supplies
          </h1>
          <p className="mt-1 text-xs text-slate-500">
            Compare water parameters, tank size, temperament, and pricing side by side before ordering.
          </p>
        </div>
      </div>

      <div className="mx-auto max-w-[1400px] px-4 py-8">
        {!authChecked ? (
          <div className="py-12 text-center text-xs text-slate-500">Checking account session...</div>
        ) : !user ? (
          <CustomerLoginGate
            title="Customer Login Required"
            description="Sign in or create an MBO account to compare species and add items directly to your cart."
            nextPath="/compare"
          />
        ) : items.length === 0 ? (
          <div className="rounded-2xl border border-slate-200 bg-[#F5F7FA] p-12 text-center">
            <Scale className="mx-auto h-10 w-10 text-slate-400" />
            <h2 className="mt-3 font-[family-name:var(--font-outfit)] text-lg font-bold text-[#111111]">
              No products selected to compare
            </h2>
            <p className="mt-1 text-xs text-slate-500">
              Click the scale icon on any product page to add up to 4 items here.
            </p>
            <Link
              href="/shop"
              className="mt-4 inline-block rounded-lg bg-[#111111] px-6 py-2.5 text-xs font-bold text-white"
            >
              Browse Products
            </Link>
          </div>
        ) : (
          <div className="overflow-x-auto rounded-xl border border-slate-200">
            <table className="w-full min-w-[680px] text-left text-sm">
              <thead>
                <tr className="border-b border-slate-200 bg-[#F5F7FA]">
                  <th className="w-44 p-4 text-xs font-extrabold uppercase text-slate-500">Feature</th>
                  {items.map((p) => (
                    <th key={p.id} className="p-4 align-top">
                      <div className="relative">
                        <button
                          type="button"
                          onClick={() => toggleCompare(p.id)}
                          aria-label={`Remove ${p.name} from compare`}
                          className="absolute right-0 top-0 rounded-full bg-white p-1 text-slate-500 shadow hover:text-[#DC2626]"
                        >
                          <X className="h-3.5 w-3.5" />
                        </button>
                        <Link href={`/product/${p.slug}`} className="block w-28 overflow-hidden rounded-lg">
                          <img src={p.images[0]} alt={p.name} className="aspect-[2/3] w-full object-cover" />
                        </Link>
                        <Link
                          href={`/product/${p.slug}`}
                          className="mt-2 block text-sm font-bold text-[#111111] hover:text-[#1E3A8A]"
                        >
                          {p.name}
                        </Link>
                      </div>
                    </th>
                  ))}
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 text-xs sm:text-sm">
                <tr>
                  <td className="bg-[#F5F7FA] p-4 font-bold text-slate-700">Sale Price</td>
                  {items.map((p) => (
                    <td key={p.id} className="p-4 font-extrabold text-[#16A34A]">
                      {formatINR(p.salePrice)}{" "}
                      {p.regularPrice > p.salePrice && (
                        <span className="ml-1 text-xs font-normal text-slate-400 line-through">
                          {formatINR(p.regularPrice)}
                        </span>
                      )}
                    </td>
                  ))}
                </tr>
                <tr>
                  <td className="bg-[#F5F7FA] p-4 font-bold text-slate-700">Pack / Unit</td>
                  {items.map((p) => (
                    <td key={p.id} className="p-4 text-slate-700">{p.unitLabel}</td>
                  ))}
                </tr>
                <tr>
                  <td className="bg-[#F5F7FA] p-4 font-bold text-slate-700">Availability</td>
                  {items.map((p) => (
                    <td key={p.id} className="p-4 font-semibold">
                      {p.stock > 0 ? (
                        <span className="text-[#16A34A]">In Stock ({p.stock})</span>
                      ) : (
                        <span className="text-[#DC2626]">Sold Out</span>
                      )}
                    </td>
                  ))}
                </tr>
                <tr>
                  <td className="bg-[#F5F7FA] p-4 font-bold text-slate-700">pH Range</td>
                  {items.map((p) => (
                    <td key={p.id} className="p-4 text-slate-700">{p.careGuide.ph}</td>
                  ))}
                </tr>
                <tr>
                  <td className="bg-[#F5F7FA] p-4 font-bold text-slate-700">Temperature</td>
                  {items.map((p) => (
                    <td key={p.id} className="p-4 text-slate-700">{p.careGuide.temperature}</td>
                  ))}
                </tr>
                <tr>
                  <td className="bg-[#F5F7FA] p-4 font-bold text-slate-700">Tank Size</td>
                  {items.map((p) => (
                    <td key={p.id} className="p-4 text-slate-700">{p.careGuide.tankSize}</td>
                  ))}
                </tr>
                <tr>
                  <td className="bg-[#F5F7FA] p-4 font-bold text-slate-700">Temperament</td>
                  {items.map((p) => (
                    <td key={p.id} className="p-4 text-slate-700">{p.careGuide.temperament}</td>
                  ))}
                </tr>
                <tr>
                  <td className="bg-[#F5F7FA] p-4 font-bold text-slate-700">Action</td>
                  {items.map((p) => (
                    <td key={p.id} className="p-4">
                      <button
                        type="button"
                        disabled={p.stock <= 0}
                        onClick={() => addToCart(p.id, 1, true)}
                        className="inline-flex items-center gap-1.5 rounded-lg bg-[#111111] px-4 py-2 text-xs font-bold text-white hover:bg-[#1E3A8A] disabled:bg-slate-300"
                      >
                        <ShoppingBag className="h-3.5 w-3.5" />
                        {p.stock > 0 ? "Add to Cart" : "Sold Out"}
                      </button>
                    </td>
                  ))}
                </tr>
              </tbody>
            </table>
          </div>
        )}

        <div className="mt-8 flex flex-wrap items-center justify-between gap-4 rounded-xl bg-[#F5F7FA] p-5">
          <div>
            <h3 className="text-sm font-bold text-[#111111]">Add more species to compare</h3>
            <p className="text-xs text-slate-500">Quick-add popular livestock to your side-by-side table:</p>
          </div>
          <div className="flex flex-wrap gap-2">
            {PRODUCTS.slice(0, 6).map((p) => (
              <button
                key={p.id}
                type="button"
                onClick={() => toggleCompare(p.id)}
                className={`rounded-full border px-3 py-1 text-xs font-semibold transition ${
                  compareIds.includes(p.id)
                    ? "border-[#1E3A8A] bg-[#1E3A8A] text-white"
                    : "border-slate-300 bg-white text-slate-700 hover:border-[#111111]"
                }`}
              >
                {compareIds.includes(p.id) ? "✓ " : "+ "}
                {p.categoryName}
              </button>
            ))}
          </div>
        </div>
      </div>
    </div>
  );
}

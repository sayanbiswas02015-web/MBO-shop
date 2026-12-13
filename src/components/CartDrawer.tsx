"use client";

import React from "react";
import Link from "next/link";
import { Minus, Plus, ShieldCheck, ShoppingBag, Trash2, Truck, X } from "lucide-react";
import { useStore } from "@/context/StoreContext";
import { formatINR } from "@/data/catalog";

export default function CartDrawer() {
  const {
    user,
    products,
    getProduct,
    cart,
    cartCount,
    cartSubtotal,
    cartSavings,
    isCartDrawerOpen,
    closeCartDrawer,
    updateCartQty,
    removeFromCart,
    addToCart,
  } = useStore();

  if (!isCartDrawerOpen) return null;

  const cartIds = new Set(cart.map((c) => c.productId));
  const upsells = products.filter((p) => !cartIds.has(p.id) && p.stock > 0).slice(0, 6);

  return (
    <div className="fixed inset-0 z-50 flex justify-end">
      <div className="fixed inset-0 bg-slate-950/55 backdrop-blur-xs" onClick={closeCartDrawer} />
      <aside
        aria-label="Shopping Cart Drawer"
        className="animate-drawer-in relative z-10 flex h-full w-full max-w-md flex-col bg-white shadow-2xl"
      >
        {/* Header */}
        <div className="flex items-center justify-between border-b border-slate-200 px-5 py-4">
          <div className="flex items-center gap-2">
            <ShoppingBag className="h-5 w-5 text-[#0F172A]" />
            <h2 className="font-[family-name:var(--font-outfit)] text-lg font-bold text-[#111111]">
              Your Aquarium Cart ({cartCount})
            </h2>
          </div>
          <button
            type="button"
            onClick={closeCartDrawer}
            aria-label="Close cart drawer"
            className="rounded-lg p-1.5 text-slate-500 transition hover:bg-slate-100 hover:text-[#111111]"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        {/* Delivery Notice Banner */}
        <div className="flex items-center gap-2 border-b border-red-200 bg-red-50 px-5 py-2.5 text-xs font-semibold text-[#DC2626]">
          <Truck className="h-4 w-4 shrink-0 text-[#DC2626]" />
          <span>
            Delivery charges will apply and will be informed before order confirmation (Max delivery: 7 days).
          </span>
        </div>

        {/* Body */}
        <div className="flex-1 overflow-y-auto px-5 py-4">
          {!user ? (
            <div className="flex flex-col items-center justify-center py-14 text-center">
              <div className="flex h-16 w-16 items-center justify-center rounded-full bg-[#F5F7FA] text-slate-400">
                <ShoppingBag className="h-8 w-8" />
              </div>
              <p className="mt-4 font-[family-name:var(--font-outfit)] text-base font-bold text-[#111111]">
                Customer Login Required
              </p>
              <p className="mt-1 max-w-xs text-xs text-slate-500">
                Sign in or create an MBO account to add products to your cart and place orders.
              </p>
              <Link
                href="/my-account?next=%2Fcart"
                onClick={closeCartDrawer}
                className="mt-5 rounded-lg bg-[#111111] px-5 py-2.5 text-xs font-bold text-white transition hover:bg-[#1E3A8A]"
              >
                Sign In / Register
              </Link>
            </div>
          ) : cart.length === 0 ? (
            <div className="flex flex-col items-center justify-center py-14 text-center">
              <div className="flex h-16 w-16 items-center justify-center rounded-full bg-[#F5F7FA] text-slate-400">
                <ShoppingBag className="h-8 w-8" />
              </div>
              <p className="mt-4 font-[family-name:var(--font-outfit)] text-base font-bold text-[#111111]">
                Your tank cart is empty
              </p>
              <p className="mt-1 max-w-xs text-xs text-slate-500">
                Explore farm-conditioned Guppies, Bettas, Shrimp, Aquatic Plants &amp; curated starter combos.
              </p>
              <Link
                href="/shop"
                onClick={closeCartDrawer}
                className="mt-5 rounded-lg bg-[#111111] px-5 py-2.5 text-xs font-bold text-white transition hover:bg-[#1E3A8A]"
              >
                Browse Our Store
              </Link>
            </div>
          ) : (
            <ul className="divide-y divide-slate-100">
              {cart.map((item) => {
                const product = getProduct(item.productId);
                if (!product) return null;
                const chosenVar = item.variationId
                  ? product.variations?.find((v) => v.id === item.variationId)
                  : undefined;
                const unitPrice = chosenVar ? chosenVar.sellingPrice : product.salePrice;
                const rowKey = `${item.productId}-${item.variationId || "base"}`;
                return (
                  <li key={rowKey} className="flex gap-3.5 py-4">
                    <Link
                      href={`/product/${product.slug}`}
                      onClick={closeCartDrawer}
                      className="h-24 w-16 shrink-0 overflow-hidden rounded-lg bg-slate-100"
                    >
                      <img
                        src={product.images[0]}
                        alt={product.name}
                        className="h-full w-full object-cover"
                      />
                    </Link>
                    <div className="flex flex-1 flex-col justify-between">
                      <div>
                        <Link
                          href={`/product/${product.slug}`}
                          onClick={closeCartDrawer}
                          className="line-clamp-2 text-sm font-semibold text-[#111111] hover:text-[#1E3A8A]"
                        >
                          {product.name}
                        </Link>
                        <p className="mt-0.5 text-[11px] text-slate-500">
                          {chosenVar ? chosenVar.label : item.variationLabel || product.unitLabel}
                        </p>
                      </div>
                      <div className="mt-2 flex items-center justify-between">
                        <div className="inline-flex items-center rounded-lg border border-slate-200">
                          <button
                            type="button"
                            onClick={() =>
                              updateCartQty(item.productId, item.quantity - 1, item.variationId)
                            }
                            aria-label="Decrease quantity"
                            className="p-1.5 text-slate-600 hover:bg-slate-100"
                          >
                            <Minus className="h-3 w-3" />
                          </button>
                          <span className="px-2.5 text-xs font-bold">{item.quantity}</span>
                          <button
                            type="button"
                            onClick={() =>
                              updateCartQty(item.productId, item.quantity + 1, item.variationId)
                            }
                            aria-label="Increase quantity"
                            className="p-1.5 text-slate-600 hover:bg-slate-100"
                          >
                            <Plus className="h-3 w-3" />
                          </button>
                        </div>

                        <div className="flex items-center gap-2.5">
                          <span className="text-sm font-bold text-[#111111]">
                            {formatINR(unitPrice * item.quantity)}
                          </span>
                          <button
                            type="button"
                            onClick={() => removeFromCart(item.productId, item.variationId)}
                            aria-label={`Remove ${product.name}`}
                            className="text-slate-400 transition hover:text-[#DC2626]"
                          >
                            <Trash2 className="h-4 w-4" />
                          </button>
                        </div>
                      </div>
                    </div>
                  </li>
                );
              })}
            </ul>
          )}

          {/* Customers Also Bought Upsell */}
          <div className="mt-6 border-t border-slate-200 pt-5">
            <h3 className="font-[family-name:var(--font-outfit)] text-xs font-bold uppercase tracking-wider text-slate-500">
              Customers Also Bought
            </h3>
            <div className="no-scrollbar mt-3 flex gap-3 overflow-x-auto pb-2">
              {upsells.map((p) => (
                <div
                  key={p.id}
                  className="flex w-36 shrink-0 flex-col rounded-xl border border-slate-200 bg-[#F5F7FA] p-2"
                >
                  <Link
                    href={`/product/${p.slug}`}
                    onClick={closeCartDrawer}
                    className="aspect-[2/3] w-full overflow-hidden rounded-lg bg-white"
                  >
                    <img src={p.images[0]} alt={p.name} className="h-full w-full object-cover" />
                  </Link>
                  <Link
                    href={`/product/${p.slug}`}
                    onClick={closeCartDrawer}
                    className="mt-2 line-clamp-2 text-xs font-semibold text-[#111111]"
                  >
                    {p.name}
                  </Link>
                  <div className="mt-1 flex items-center justify-between gap-1">
                    <span className="text-xs font-bold text-[#DC2626]">{formatINR(p.salePrice)}</span>
                    <button
                      type="button"
                      onClick={() => addToCart(p.id, 1, false)}
                      className="rounded bg-[#111111] px-2 py-1 text-[10px] font-bold text-white hover:bg-[#1E3A8A]"
                    >
                      + Add
                    </button>
                  </div>
                </div>
              ))}
            </div>
          </div>
        </div>

        {/* Footer */}
        <div className="border-t border-slate-200 bg-[#F5F7FA] px-5 py-4">
          <div className="flex items-center justify-between">
            <span className="text-sm font-semibold text-slate-700">Subtotal</span>
            <div className="flex items-center gap-2">
              {cartSavings > 0 && (
                <span className="rounded bg-[#16A34A]/15 px-2 py-0.5 text-[11px] font-bold text-[#16A34A]">
                  SAVE: {formatINR(cartSavings)}
                </span>
              )}
              <span className="font-[family-name:var(--font-outfit)] text-lg font-extrabold text-[#111111]">
                {formatINR(cartSubtotal)}
              </span>
            </div>
          </div>

          <p className="mt-1 flex items-center gap-1.5 text-xs font-bold text-[#DC2626]">
            <ShieldCheck className="h-3.5 w-3.5 shrink-0 text-[#DC2626]" />
            Delivery charges apply &amp; will be informed before confirmation. No minimum order amount.
          </p>

          <div className="mt-4 grid grid-cols-2 gap-3">
            <Link
              href="/cart"
              onClick={closeCartDrawer}
              className="flex items-center justify-center rounded-lg border border-[#111111] bg-white py-2.5 text-xs font-bold text-[#111111] transition hover:bg-slate-100"
            >
              View Cart
            </Link>
            <Link
              href="/checkout"
              onClick={closeCartDrawer}
              className="flex items-center justify-center rounded-lg bg-[#111111] py-2.5 text-xs font-bold text-white transition hover:bg-[#1E3A8A]"
            >
              Checkout
            </Link>
          </div>
        </div>
      </aside>
    </div>
  );
}

"use client";

import React, { useState } from "react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import {
  ChevronDown,
  Heart,
  Menu,
  Search,
  ShoppingBag,
  Store,
  User,
  Waves,
  X,
} from "lucide-react";
import { useStore } from "@/context/StoreContext";
import { STORE_INFO } from "@/data/policies";
import AmbientOceanAudio from "./AmbientOceanAudio";

export default function Header() {
  const pathname = usePathname();
  const { categories, cartCount, wishlist, compareIds, openCartDrawer, openSearch, user } = useStore();
  const [marqueeVisible, setMarqueeVisible] = useState(true);
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
  const [shopDropdownOpen, setShopDropdownOpen] = useState(false);

  // Hide storefront chrome inside private /mbo-control admin portal
  if (pathname.startsWith("/mbo-control")) {
    return null;
  }

  const navCategories = categories.filter((c) => !c.parentSlug && c.slug !== "sale");
  const plantSubCategories = categories.filter((c) => c.parentSlug === "aquatic-plants");

  return (
    <>
      <header className="sticky top-0 z-40 w-full bg-white/90 backdrop-blur-xl shadow-[0_6px_28px_-14px_rgba(15,23,42,0.16)]">
        {/* Top Announcement Marquee */}
        {marqueeVisible && (
          <div className="relative flex h-9 items-center overflow-hidden bg-gradient-to-r from-[#070D19] via-[#0F172A] to-[#1E3A8A] pr-8 text-white">
            <div className="animate-marquee flex items-center gap-10 whitespace-nowrap pr-10 text-[10px] font-semibold tracking-[0.14em] uppercase sm:text-[11px]">
              <span>{STORE_INFO.marqueeText}</span>
              <span aria-hidden="true" className="text-sky-400">✦</span>
              <span>{STORE_INFO.marqueeText}</span>
              <span aria-hidden="true" className="text-sky-400">✦</span>
              <span>{STORE_INFO.marqueeText}</span>
            </div>
            <button
              type="button"
              onClick={() => setMarqueeVisible(false)}
              aria-label="Close announcement bar"
              className="absolute right-2 top-1/2 z-10 -translate-y-1/2 rounded-full bg-white/10 p-1 text-slate-300 backdrop-blur-sm transition hover:bg-white/20 hover:text-white"
            >
              <X className="h-3.5 w-3.5" />
            </button>
          </div>
        )}

        {/* Row 1: Responsive Mobile Flex / Centered Desktop 3-Column Header */}
        <div className="border-b border-slate-200/70 bg-white/85">
          <div className="mx-auto flex max-w-[1400px] items-center justify-between gap-2 px-3 py-2.5 sm:px-4 md:grid md:grid-cols-3 md:py-3.5">
            {/* Left Slot: Mobile Hamburger / Desktop Shipping Pill */}
            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={() => setMobileMenuOpen(true)}
                aria-label="Open menu"
                className="flex h-9 w-9 items-center justify-center rounded-xl border border-slate-200 bg-white text-[#111111] shadow-2xs transition hover:border-slate-300 hover:bg-slate-50 md:hidden"
              >
                <Menu className="h-5 w-5" />
              </button>
              <div className="hidden items-center gap-2 text-xs text-slate-500 md:flex">
                <span className="inline-flex items-center gap-2 rounded-full border border-sky-200/80 bg-gradient-to-r from-[#F0F7FF] to-[#F5F7FA] px-3 py-1.5 font-semibold text-[#0F172A] shadow-2xs">
                  <span className="h-2 w-2 rounded-full bg-emerald-500 animate-pulse" />
                  <Waves className="h-3.5 w-3.5 text-[#0284C7]" />
                  <span className="hidden lg:inline">Chargeable Pan-India Live Dispatch</span>
                  <span className="lg:hidden">Pan-India Dispatch</span>
                </span>
              </div>
            </div>

            {/* Center Slot: MBO Wordmark + Tagline */}
            <div className="flex min-w-0 flex-1 justify-center md:flex-initial">
              <Link href="/" className="group flex max-w-full flex-col items-center text-center">
                <div className="flex max-w-full items-center gap-2.5">
                  <img
                    src={STORE_INFO.logoUrl}
                    alt="MBO Aquarium Shop Logo"
                    className="h-9 w-12 shrink-0 rounded-xl border border-slate-200/80 object-cover shadow-sm ring-1 ring-sky-500/10 transition-transform duration-300 group-hover:scale-105 sm:h-10 sm:w-14"
                  />
                  <div className="flex min-w-0 max-w-[140px] flex-col items-start sm:max-w-[260px] md:max-w-none">
                    <span className="w-full truncate font-[family-name:var(--font-outfit)] text-sm font-extrabold leading-none tracking-tight text-[#0F172A] sm:text-base lg:text-lg">
                      MBO
                      <span className="hidden font-semibold text-slate-600 xl:inline">
                        {" "}
                        — The Mystery &amp; Beauty of the Ocean
                      </span>
                    </span>
                    <span className="w-full truncate text-[9px] font-semibold italic tracking-wide text-[#0284C7] sm:text-[10px]">
                      {STORE_INFO.tagline}
                    </span>
                  </div>
                </div>
              </Link>
            </div>

            {/* Right Slot: Utility Icons (No public admin link) */}
            <div className="flex items-center justify-end gap-1 sm:gap-2">
              <button
                type="button"
                onClick={openSearch}
                aria-label="Search products"
                className="flex h-9 w-9 items-center justify-center rounded-full border border-transparent text-slate-700 transition hover:border-slate-200 hover:bg-slate-100/80 hover:text-[#0F172A]"
              >
                <Search className="h-[18px] w-[18px]" />
              </button>

              <Link
                href="/my-account"
                aria-label="My Account"
                className="hidden h-9 w-9 items-center justify-center rounded-full border border-transparent text-slate-700 transition hover:border-slate-200 hover:bg-slate-100/80 hover:text-[#0F172A] sm:flex"
                title={user ? user.name : "My Account"}
              >
                <User className="h-[18px] w-[18px]" />
              </Link>

              <Link
                href="/wishlist"
                aria-label="Wishlist"
                className="relative hidden h-9 w-9 items-center justify-center rounded-full border border-transparent text-slate-700 transition hover:border-slate-200 hover:bg-slate-100/80 hover:text-[#0F172A] sm:flex"
              >
                <Heart className="h-[18px] w-[18px]" />
                {wishlist.length > 0 && (
                  <span className="absolute -right-0.5 -top-0.5 flex h-4 min-w-4 items-center justify-center rounded-full bg-[#DC2626] px-1 text-[10px] font-bold text-white shadow-xs">
                    {wishlist.length}
                  </span>
                )}
              </Link>

              <button
                type="button"
                onClick={openCartDrawer}
                aria-label="Open shopping cart"
                className="relative flex h-9 items-center gap-1.5 rounded-full border border-slate-200/80 bg-[#F8FAFC] px-3 text-slate-800 shadow-2xs transition hover:border-[#0F172A] hover:bg-[#0F172A] hover:text-white"
              >
                <ShoppingBag className="h-4 w-4" />
                <span className="hidden text-xs font-bold sm:inline">Cart</span>
                <span className="flex h-5 min-w-5 items-center justify-center rounded-full bg-[#DC2626] px-1 text-[11px] font-bold text-white tabular-nums">
                  {cartCount}
                </span>
              </button>

              <AmbientOceanAudio />
            </div>
          </div>
        </div>

        {/* Row 2: Centered Single-Line Desktop/Tablet Nav */}
        <nav className="hidden border-b border-slate-200/60 bg-white/80 md:block" aria-label="Main navigation">
          <div className="no-scrollbar mx-auto flex max-w-[1400px] items-center justify-center gap-4 overflow-x-auto whitespace-nowrap px-4 py-2 text-[13px] font-semibold text-slate-600 lg:gap-7">
            <Link
              href="/"
              className={`rounded-full px-3 py-1 transition hover:bg-slate-100 hover:text-[#0F172A] ${pathname === "/" ? "bg-[#F0F7FF] font-bold text-[#1E3A8A]" : ""}`}
            >
              Home
            </Link>

            <div
              className="relative"
              onMouseEnter={() => setShopDropdownOpen(true)}
              onMouseLeave={() => setShopDropdownOpen(false)}
            >
              <Link
                href="/shop"
                className={`flex items-center gap-1 rounded-full px-3 py-1 transition hover:bg-slate-100 hover:text-[#0F172A] ${
                  pathname.startsWith("/shop") || pathname.startsWith("/product-category")
                    ? "bg-[#F0F7FF] font-bold text-[#1E3A8A]"
                    : ""
                }`}
              >
                Shop <ChevronDown className="h-3.5 w-3.5" />
              </Link>

              {shopDropdownOpen && (
                <div className="animate-modal-pop fixed left-1/2 z-50 w-[580px] -translate-x-1/2 rounded-2xl border border-slate-200/90 bg-white/95 p-5 shadow-2xl backdrop-blur-xl">
                  <div className="grid grid-cols-3 gap-x-4 gap-y-2.5">
                    {navCategories.map((cat) => (
                      <Link
                        key={cat.slug}
                        href={`/product-category/${cat.slug}`}
                        onClick={() => setShopDropdownOpen(false)}
                        className="group flex items-center gap-2.5 rounded-xl border border-transparent p-1.5 text-xs font-semibold text-slate-700 transition hover:border-sky-100 hover:bg-[#F0F7FF] hover:text-[#1E3A8A]"
                      >
                        <img
                          src={cat.image}
                          alt={cat.name}
                          className="h-8 w-8 rounded-full object-cover ring-1 ring-slate-200 transition group-hover:ring-[#0284C7]"
                        />
                        <span className="truncate">{cat.name}</span>
                      </Link>
                    ))}
                  </div>
                  <div className="mt-3.5 flex items-center justify-between border-t border-slate-100 pt-3 text-xs">
                    <div className="flex items-center gap-3 text-slate-500">
                      <span className="font-bold text-slate-700">Aquatic Plants:</span>
                      {plantSubCategories.map((sub) => (
                        <Link
                          key={sub.slug}
                          href={`/product-category/${sub.slug}`}
                          onClick={() => setShopDropdownOpen(false)}
                          className="underline-offset-2 hover:text-[#1E3A8A] hover:underline"
                        >
                          {sub.name}
                        </Link>
                      ))}
                    </div>
                    <Link
                      href="/product-category/sale"
                      onClick={() => setShopDropdownOpen(false)}
                      className="rounded-full bg-red-50 px-3 py-1 font-bold text-[#DC2626] transition hover:bg-[#DC2626] hover:text-white"
                    >
                      Sale Deals →
                    </Link>
                  </div>
                </div>
              )}
            </div>

            <Link
              href="/wholesale-order"
              className={`rounded-full px-3 py-1 transition hover:bg-slate-100 hover:text-[#0F172A] ${pathname === "/wholesale-order" ? "bg-[#F0F7FF] font-bold text-[#1E3A8A]" : ""}`}
            >
              Wholesale Order
            </Link>
            <Link
              href="/wishlist"
              className={`rounded-full px-3 py-1 transition hover:bg-slate-100 hover:text-[#0F172A] ${pathname === "/wishlist" ? "bg-[#F0F7FF] font-bold text-[#1E3A8A]" : ""}`}
            >
              Wishlist
            </Link>
            <Link
              href="/compare"
              className={`flex items-center gap-1 rounded-full px-3 py-1 transition hover:bg-slate-100 hover:text-[#0F172A] ${
                pathname === "/compare" ? "bg-[#F0F7FF] font-bold text-[#1E3A8A]" : ""
              }`}
            >
              Compare
              {compareIds.length > 0 && (
                <span className="rounded-full bg-[#1E3A8A] px-1.5 py-0.5 text-[10px] font-bold text-white">
                  {compareIds.length}
                </span>
              )}
            </Link>
            <Link
              href="/track-order"
              className={`rounded-full px-3 py-1 transition hover:bg-slate-100 hover:text-[#0F172A] ${pathname === "/track-order" ? "bg-[#F0F7FF] font-bold text-[#1E3A8A]" : ""}`}
            >
              Track Order
            </Link>
            <Link
              href="/about-us"
              className={`rounded-full px-3 py-1 transition hover:bg-slate-100 hover:text-[#0F172A] ${pathname === "/about-us" ? "bg-[#F0F7FF] font-bold text-[#1E3A8A]" : ""}`}
            >
              About Us
            </Link>
            <Link
              href="/contact-us"
              className={`rounded-full px-3 py-1 transition hover:bg-slate-100 hover:text-[#0F172A] ${pathname === "/contact-us" ? "bg-[#F0F7FF] font-bold text-[#1E3A8A]" : ""}`}
            >
              Contact Us
            </Link>
          </div>
        </nav>
      </header>

      {/* Mobile Slide-Out Navigation Drawer */}
      {mobileMenuOpen && (
        <div className="fixed inset-0 z-50 flex md:hidden">
          <div className="fixed inset-0 bg-black/50" onClick={() => setMobileMenuOpen(false)} />
          <div className="relative z-10 flex h-full w-80 max-w-[85vw] flex-col bg-white shadow-2xl">
            <div className="flex items-center justify-between border-b border-slate-100 bg-[#0F172A] px-4 py-4 text-white">
              <div className="flex items-center gap-2.5">
                <img
                  src={STORE_INFO.logoUrl}
                  alt="MBO Aquarium Shop Logo"
                  className="h-9 w-12 shrink-0 rounded-lg border border-white/20 object-cover"
                />
                <div>
                  <div className="font-extrabold tracking-tight">MBO Aquatics</div>
                  <div className="text-[11px] text-slate-300">{STORE_INFO.tagline}</div>
                </div>
              </div>
              <button
                type="button"
                onClick={() => setMobileMenuOpen(false)}
                aria-label="Close mobile menu"
                className="rounded-lg p-1.5 text-slate-300 hover:bg-white/10 hover:text-white"
              >
                <X className="h-5 w-5" />
              </button>
            </div>

            <div className="flex-1 overflow-y-auto px-4 py-4">
              <div className="flex flex-col gap-1 text-sm font-semibold text-slate-800">
                {[
                  { label: "Home", href: "/" },
                  { label: "Shop All Products", href: "/shop" },
                  { label: "Wholesale Order", href: "/wholesale-order" },
                  { label: `Wishlist (${wishlist.length})`, href: "/wishlist" },
                  { label: `Compare (${compareIds.length})`, href: "/compare" },
                  { label: "Track Order", href: "/track-order" },
                  { label: "About Us", href: "/about-us" },
                  { label: "Contact Us", href: "/contact-us" },
                  { label: "My Account", href: "/my-account" },
                ].map((item) => (
                  <Link
                    key={item.href}
                    href={item.href}
                    onClick={() => setMobileMenuOpen(false)}
                    className="rounded-lg px-3 py-2.5 transition hover:bg-[#F5F7FA]"
                  >
                    {item.label}
                  </Link>
                ))}
              </div>

              <div className="mt-5 border-t border-slate-100 pt-4">
                <div className="mb-2 px-3 text-xs font-bold uppercase tracking-wider text-slate-400">
                  Browse Categories
                </div>
                <div className="grid grid-cols-2 gap-1.5">
                  {categories
                    .filter((c) => !c.parentSlug)
                    .map((cat) => (
                      <Link
                        key={cat.slug}
                        href={`/product-category/${cat.slug}`}
                        onClick={() => setMobileMenuOpen(false)}
                        className="rounded-lg px-3 py-2 text-xs font-medium text-slate-700 hover:bg-[#F5F7FA]"
                      >
                        {cat.name}
                      </Link>
                    ))}
                </div>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* Mobile Sticky Bottom 5-Action Bar */}
      <div className="fixed inset-x-0 bottom-0 z-40 grid grid-cols-5 border-t border-slate-200 bg-white/95 py-1.5 backdrop-blur-md md:hidden">
        <Link
          href="/shop"
          className="flex flex-col items-center justify-center gap-0.5 text-[10px] font-semibold text-slate-700"
        >
          <Store className="h-4 w-4" />
          <span>Shop</span>
        </Link>
        <button
          type="button"
          onClick={openSearch}
          className="flex flex-col items-center justify-center gap-0.5 text-[10px] font-semibold text-slate-700"
        >
          <Search className="h-4 w-4" />
          <span>Search</span>
        </button>
        <Link
          href="/my-account"
          className="flex flex-col items-center justify-center gap-0.5 text-[10px] font-semibold text-slate-700"
        >
          <User className="h-4 w-4" />
          <span>Account</span>
        </Link>
        <Link
          href="/wishlist"
          className="relative flex flex-col items-center justify-center gap-0.5 text-[10px] font-semibold text-slate-700"
        >
          <div className="relative">
            <Heart className="h-4 w-4" />
            {wishlist.length > 0 && (
              <span className="absolute -right-2 -top-1 flex h-3.5 min-w-3.5 items-center justify-center rounded-full bg-[#DC2626] px-1 text-[9px] font-bold text-white">
                {wishlist.length}
              </span>
            )}
          </div>
          <span>Wishlist</span>
        </Link>
        <button
          type="button"
          onClick={openCartDrawer}
          className="relative flex flex-col items-center justify-center gap-0.5 text-[10px] font-semibold text-slate-700"
        >
          <div className="relative">
            <ShoppingBag className="h-4 w-4" />
            <span className="absolute -right-2 -top-1 flex h-3.5 min-w-3.5 items-center justify-center rounded-full bg-[#DC2626] px-1 text-[9px] font-bold text-white">
              {cartCount}
            </span>
          </div>
          <span>Cart</span>
        </button>
      </div>
    </>
  );
}

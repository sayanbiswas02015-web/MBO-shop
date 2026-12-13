"use client";

import React, { useEffect, useRef, useState } from "react";
import Link from "next/link";
import {
  ArrowRight,
  ChevronLeft,
  ChevronRight,
  MessageCircle,
  PackageCheck,
  ShieldCheck,
  Truck,
} from "lucide-react";
import CategoryStoryStrip from "@/components/CategoryStoryStrip";
import ProductRailSection from "@/components/ProductRailSection";
import { HAPPY_CUSTOMERS } from "@/data/catalog";
import { STORE_INFO } from "@/data/policies";
import { useStore } from "@/context/StoreContext";

const HERO_SLIDES = [
  {
    badge: "MBO · Kanchrapara Retail & Pan-India Dispatch",
    title: "THE MYSTERY & BEAUTY OF THE OCEAN (MBO)",
    subtitle:
      "A world of underwater wonders — healthy farm-conditioned ornamental fish, dwarf shrimp & submerged aquatic plants delivered in oxygenated insulated boxes.",
    ctaLabel: "Explore Live Fish & Plants",
    ctaHref: "/shop",
    secondaryLabel: "Use Code MBO10 for 10% OFF",
    image: "/images/banners/hero-1.jpg",
  },
  {
    badge: "Curated Ecosystem Bundles",
    title: "Curated Aquarium Combos & Starter Packs",
    subtitle:
      "Peaceful schooling Neon Tetras, algae-eating Cherry Shrimp & hardy Anubias/Java Moss paired for effortless planted tanks.",
    ctaLabel: "Shop Starter Combos",
    ctaHref: "/product-category/combos",
    secondaryLabel: "Save Up to 30% on Combos",
    image: "/images/banners/hero-2.jpg",
  },
  {
    badge: "B2B Aquarium Supply Partner",
    title: "Wholesale Ornamental Fish & Plant Supply",
    subtitle:
      "Direct Kanchrapara farm conditioning & Mon–Thu priority air dispatch for pet shops, breeders, and aquascaping studios across India.",
    ctaLabel: "Request Wholesale Stocklist",
    ctaHref: "/wholesale-order",
    secondaryLabel: "Call / WhatsApp +91 8240087372",
    image: "/images/banners/hero-3.jpg",
  },
];

export default function HomePage() {
  const { products, categories } = useStore();
  const [slideIdx, setSlideIdx] = useState(0);
  const catRailRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const timer = setInterval(() => {
      setSlideIdx((prev) => (prev + 1) % HERO_SLIDES.length);
    }, 6500);
    return () => clearInterval(timer);
  }, []);

  const popularRow1 = products.filter((p) => p.isPopular).slice(0, 6);
  const popularRow2 = [...products.filter((p) => p.isPopular).slice(6), ...products.slice(0, 6)].slice(0, 6);

  const trendingRow1 = products.filter((p) => p.isTrending).slice(0, 6);
  const trendingRow2 = [...products.filter((p) => p.isTrending).slice(6), ...products.slice(8, 16)].slice(0, 6);

  const newRow1 = products.filter((p) => p.isNew).slice(0, 6);
  const newRow2 = [...products].reverse().slice(0, 6);

  const carouselCategories = categories.filter((c) => !c.parentSlug && c.slug !== "sale" && c.isVisible !== false);
  const slide = HERO_SLIDES[slideIdx];

  return (
    <div className="bg-white">
      {/* Band 1: Circular Story Category Strip */}
      <CategoryStoryStrip />

      {/* Band 2: Full-Width Hero Banner / Slider */}
      <section className="relative overflow-hidden bg-[#070D19] text-white">
        <div className="relative mx-auto min-h-[360px] max-w-[1400px] sm:min-h-[450px] md:min-h-[520px]">
          <img
            src={slide.image}
            alt={slide.title}
            className="absolute inset-0 h-full w-full scale-[1.02] object-cover opacity-55 transition-all duration-700"
          />
          <div className="absolute inset-0 bg-gradient-to-r from-[#070D19] via-[#0F172A]/80 to-[#0284C7]/20" />
          <div className="pointer-events-none absolute -right-24 -top-24 h-80 w-80 rounded-full bg-sky-500/20 blur-3xl" />

          <div className="relative z-10 flex min-h-[360px] max-w-2xl flex-col justify-center px-4 py-8 pb-20 sm:min-h-[450px] sm:px-8 sm:py-10 md:min-h-[520px] md:px-14 md:py-12">
            <div className="flex flex-wrap items-center gap-2">
              <span className="w-fit rounded-full border border-sky-300/30 bg-sky-400/10 px-3.5 py-1 text-[10px] font-bold uppercase tracking-wider text-sky-200 backdrop-blur-md sm:text-[11px]">
                {slide.badge}
              </span>
              <span className="w-fit rounded-full border border-[#FACC15]/40 bg-[#FACC15]/15 px-3.5 py-1 text-[10px] font-bold uppercase tracking-wider text-[#FACC15] backdrop-blur-md sm:text-[11px]">
                Owner: {STORE_INFO.ownerName}
              </span>
            </div>
            <h1 className="mt-3.5 font-[family-name:var(--font-outfit)] text-2xl font-extrabold leading-[1.08] tracking-tight text-white drop-shadow-sm sm:mt-4 sm:text-4xl md:text-5xl">
              {slide.title}
            </h1>
            <p className="mt-3 text-xs leading-relaxed text-slate-200/95 sm:mt-4 sm:text-base">
              {slide.subtitle}
            </p>
            <div className="mt-6 flex flex-wrap items-center gap-3">
              <Link
                href={slide.ctaHref}
                className="group inline-flex items-center gap-2 rounded-xl bg-gradient-to-r from-[#FACC15] to-[#FDE047] px-5 py-3 text-xs font-extrabold text-[#0F172A] shadow-[0_12px_28px_-6px_rgba(250,204,21,0.5)] transition-all hover:-translate-y-0.5 hover:shadow-[0_16px_34px_-6px_rgba(250,204,21,0.65)] sm:px-6 sm:py-3.5 sm:text-sm"
              >
                {slide.ctaLabel} <ArrowRight className="h-4 w-4 transition-transform group-hover:translate-x-0.5" />
              </Link>
              <Link
                href="/shipping-policy"
                className="inline-flex items-center gap-2 rounded-xl border border-white/25 bg-white/10 px-4 py-3 text-[11px] font-bold text-white backdrop-blur-md transition hover:border-white/40 hover:bg-white/20 sm:px-5 sm:py-3.5 sm:text-xs"
              >
                {slide.secondaryLabel}
              </Link>
            </div>
          </div>

          {/* Slider Arrows & Dots */}
          <div className="absolute bottom-4 right-4 z-20 flex items-center gap-2 md:hidden">
            <button
              type="button"
              onClick={() => setSlideIdx((prev) => (prev - 1 + HERO_SLIDES.length) % HERO_SLIDES.length)}
              aria-label="Previous slide"
              className="rounded-full bg-black/55 p-2 text-white backdrop-blur-sm"
            >
              <ChevronLeft className="h-4 w-4" />
            </button>
            <button
              type="button"
              onClick={() => setSlideIdx((prev) => (prev + 1) % HERO_SLIDES.length)}
              aria-label="Next slide"
              className="rounded-full bg-black/55 p-2 text-white backdrop-blur-sm"
            >
              <ChevronRight className="h-4 w-4" />
            </button>
          </div>
          <button
            type="button"
            onClick={() => setSlideIdx((prev) => (prev - 1 + HERO_SLIDES.length) % HERO_SLIDES.length)}
            aria-label="Previous slide"
            className="absolute left-3 top-1/2 z-20 hidden -translate-y-1/2 rounded-full bg-black/40 p-2 text-white backdrop-blur-sm transition hover:bg-black/70 md:block"
          >
            <ChevronLeft className="h-5 w-5" />
          </button>
          <button
            type="button"
            onClick={() => setSlideIdx((prev) => (prev + 1) % HERO_SLIDES.length)}
            aria-label="Next slide"
            className="absolute right-3 top-1/2 z-20 hidden -translate-y-1/2 rounded-full bg-black/40 p-2 text-white backdrop-blur-sm transition hover:bg-black/70 md:block"
          >
            <ChevronRight className="h-5 w-5" />
          </button>
          <div className="absolute bottom-5 left-5 z-20 flex gap-2 md:left-1/2 md:-translate-x-1/2">
            {HERO_SLIDES.map((s, idx) => (
              <button
                key={s.title}
                type="button"
                onClick={() => setSlideIdx(idx)}
                aria-label={`Go to slide ${idx + 1}`}
                className={`h-2.5 rounded-full transition-all ${
                  idx === slideIdx ? "w-7 bg-[#FACC15]" : "w-2.5 bg-white/50 hover:bg-white"
                }`}
              />
            ))}
          </div>
        </div>
      </section>

      {/* Band 3: Shop by Categories Carousel */}
      <section className="mx-auto max-w-[1400px] px-4 py-10 md:py-12">
        <div className="mb-6 flex items-center justify-between gap-3">
          <div>
            <h2 className="font-[family-name:var(--font-outfit)] text-2xl font-extrabold tracking-tight text-[#111111] sm:text-3xl">
              Shop by Categories
            </h2>
            <p className="mt-1 text-sm text-slate-500">
              Hand-picked ornamental species, submerged plants &amp; scaping essentials
            </p>
          </div>
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={() => catRailRef.current?.scrollBy({ left: -400, behavior: "smooth" })}
              aria-label="Previous categories"
              className="hidden h-9 w-9 items-center justify-center rounded-full border border-slate-200 bg-white text-[#111111] hover:bg-[#111111] hover:text-white sm:flex"
            >
              <ChevronLeft className="h-4 w-4" />
            </button>
            <button
              type="button"
              onClick={() => catRailRef.current?.scrollBy({ left: 400, behavior: "smooth" })}
              aria-label="Next categories"
              className="hidden h-9 w-9 items-center justify-center rounded-full border border-slate-200 bg-white text-[#111111] hover:bg-[#111111] hover:text-white sm:flex"
            >
              <ChevronRight className="h-4 w-4" />
            </button>
            <Link
              href="/shop"
              className="ml-2 inline-flex items-center gap-1 text-sm font-bold text-[#1E3A8A] hover:underline"
            >
              Discover All Items <ArrowRight className="h-4 w-4" />
            </Link>
          </div>
        </div>

        <div
          ref={catRailRef}
          className="no-scrollbar flex gap-4 overflow-x-auto pb-2 snap-x snap-mandatory"
        >
          {carouselCategories.map((cat) => (
            <Link
              key={cat.slug}
              href={`/product-category/${cat.slug}`}
              className="group relative w-[44%] shrink-0 snap-start overflow-hidden rounded-2xl border border-slate-200/80 bg-slate-100 shadow-xs transition-all duration-300 hover:-translate-y-1 hover:border-sky-300/80 hover:shadow-xl sm:w-[29%] md:w-[19%] lg:w-[15.5%]"
            >
              <div className="aspect-[2/3] w-full overflow-hidden">
                <img
                  src={cat.image}
                  alt={cat.name}
                  className="h-full w-full object-cover transition-transform duration-500 group-hover:scale-105"
                />
              </div>
              <div className="absolute inset-x-0 bottom-0 bg-gradient-to-t from-[#070D19] via-[#0F172A]/65 to-transparent p-3.5 text-white">
                <h3 className="font-[family-name:var(--font-outfit)] text-sm font-bold">
                  {cat.name}
                </h3>
                <span className="mt-0.5 inline-flex items-center gap-1 text-[11px] font-semibold text-sky-300 transition-transform group-hover:translate-x-0.5">
                  Explore →
                </span>
              </div>
            </Link>
          ))}
        </div>
      </section>

      {/* Band 4: Customer Most Loved (Two Stacked Carousels) */}
      <div className="border-t border-slate-100">
        <ProductRailSection
          title="Customer Most Loved"
          subtitle="Top-rated ornamental fish, shrimp & hardy plants verified by Indian aquarists"
          seeAllHref="/shop?sort=popular"
          rowOne={popularRow1}
          rowTwo={popularRow2}
        />
      </div>

      {/* Band 5: Trending Products (Two Stacked Carousels) */}
      <div className="border-t border-slate-100 bg-white">
        <ProductRailSection
          title="Trending Products"
          subtitle="Fast-moving weekly restocks conditioned for Mon–Thu live dispatch"
          seeAllHref="/shop?sort=trending"
          rowOne={trendingRow1}
          rowTwo={trendingRow2}
        />
      </div>

      {/* Band 6: Mid-Page Promotional Banner */}
      <section className="mx-auto max-w-[1400px] px-4 py-6">
        <div className="relative overflow-hidden rounded-3xl border border-sky-900/30 bg-[#070D19] text-white shadow-2xl">
          <img
            src="/images/banners/promo-mid.jpg"
            alt="Exotic Betta & Planted Aquarium Combo Deals"
            className="absolute inset-0 h-full w-full object-cover opacity-45"
          />
          <div className="relative z-10 grid items-center gap-6 bg-gradient-to-r from-[#070D19]/95 via-[#0F172A]/80 to-[#0284C7]/20 p-8 md:grid-cols-2 md:p-12">
            <div>
              <span className="inline-block rounded-full bg-gradient-to-r from-[#DC2626] to-rose-500 px-3.5 py-1 text-[11px] font-bold uppercase tracking-wider shadow-sm">
                Planted Tank &amp; Exotic Combos
              </span>
              <h2 className="mt-3 font-[family-name:var(--font-outfit)] text-2xl font-extrabold tracking-tight sm:text-4xl">
                Build Your Living Underwater Ecosystem
              </h2>
              <p className="mt-2.5 max-w-lg text-sm leading-relaxed text-slate-200">
                Pair show-grade Koi Bettas, Cherry Shrimp, and snail-free Anubias &amp; Java Moss. Flat chargeable insulated shipping across India—zero compromise on livestock safety.
              </p>
              <div className="mt-6 flex flex-wrap gap-3">
                <Link
                  href="/product-category/combos"
                  className="rounded-xl bg-[#FACC15] px-5 py-2.5 text-sm font-extrabold text-[#0F172A] shadow-lg transition hover:-translate-y-0.5 hover:bg-yellow-300"
                >
                  Shop Combo Deals
                </Link>
                <Link
                  href="/product-category/aquatic-plants"
                  className="rounded-xl border border-white/30 bg-white/10 px-5 py-2.5 text-sm font-bold text-white backdrop-blur-sm transition hover:bg-white/20"
                >
                  Browse Live Plants
                </Link>
              </div>
            </div>
          </div>
        </div>
      </section>

      {/* Band 7: Happy Customers (Testimonials Carousel) */}
      <section className="mt-6 border-y border-slate-200/70 bg-gradient-to-b from-[#F8FAFC] to-[#F1F5F9] py-12 md:py-16">
        <div className="mx-auto max-w-[1400px] px-4">
          <div className="mb-7 flex flex-wrap items-end justify-between gap-3">
            <div>
              <span className="text-[11px] font-extrabold uppercase tracking-widest text-[#0284C7]">
                Verified Aquarium Deliveries
              </span>
              <h2 className="mt-0.5 font-[family-name:var(--font-outfit)] text-2xl font-extrabold text-[#0F172A] sm:text-3xl">
                Happy Customers
              </h2>
              <p className="mt-1 text-sm text-slate-600">
                Real live-arrival feedback from hobbyists &amp; retail shops across India
              </p>
            </div>
            <Link
              href="/about-us#reviews"
              className="inline-flex items-center gap-1 rounded-full border border-slate-200 bg-white px-4 py-1.5 text-xs font-bold text-[#1E3A8A] shadow-2xs transition hover:border-[#1E3A8A] hover:bg-[#1E3A8A] hover:text-white"
            >
              See All Reviews <ArrowRight className="h-3.5 w-3.5" />
            </Link>
          </div>

          <div className="grid grid-cols-1 gap-5 md:grid-cols-3">
            {HAPPY_CUSTOMERS.slice(0, 3).map((t) => (
              <div
                key={t.id}
                className="flex flex-col justify-between rounded-2xl border border-slate-200/80 bg-white p-6 shadow-xs transition-all duration-300 hover:-translate-y-1 hover:shadow-lg"
              >
                <div>
                  <span className="font-[family-name:var(--font-outfit)] text-3xl leading-none text-sky-400">
                    &ldquo;
                  </span>
                  <h3 className="mt-1 font-[family-name:var(--font-outfit)] text-base font-bold text-[#0F172A]">
                    {t.title}
                  </h3>
                  <p className="mt-2.5 text-sm leading-relaxed text-slate-600">{t.quote}</p>
                </div>
                <div className="mt-5 flex items-center justify-between border-t border-slate-100 pt-3.5 text-xs">
                  <span className="font-bold text-[#0F172A]">{t.author}</span>
                  <span className="rounded-full bg-rose-50 px-2.5 py-0.5 font-bold text-[#DC2626]">
                    {t.city}
                  </span>
                </div>
              </div>
            ))}
          </div>
        </div>
      </section>

      {/* Band 8: New Arrivals (Two Stacked Carousels) */}
      <ProductRailSection
        title="New Arrivals"
        subtitle="Freshly quarantined batches ready for Monday–Thursday dispatch"
        seeAllHref="/shop?sort=latest"
        rowOne={newRow1}
        rowTwo={newRow2}
      />

      {/* Band 9: MBO Ocean Promise / Trust Section */}
      <section className="border-t border-slate-100 bg-gradient-to-b from-white to-[#F8FAFC] py-12 md:py-14">
        <div className="mx-auto max-w-[1400px] px-4">
          <div className="mb-8 text-center">
            <span className="inline-block rounded-full bg-sky-50 px-3.5 py-1 text-[11px] font-extrabold uppercase tracking-widest text-[#0284C7]">
              The MBO Ocean Promise
            </span>
            <h2 className="mt-2 font-[family-name:var(--font-outfit)] text-2xl font-extrabold text-[#0F172A] sm:text-3xl">
              Why Hobbyists &amp; Wholesalers Trust MBO
            </h2>
          </div>

          <div className="grid grid-cols-1 gap-5 sm:grid-cols-2 lg:grid-cols-4">
            <div className="group rounded-2xl border border-slate-200/80 bg-white p-6 shadow-xs transition-all duration-300 hover:-translate-y-1 hover:border-sky-200 hover:shadow-lg">
              <div className="flex h-12 w-12 items-center justify-center rounded-2xl bg-gradient-to-br from-[#0F172A] to-[#1E3A8A] text-white shadow-sm">
                <ShieldCheck className="h-5 w-5" />
              </div>
              <h3 className="mt-4 font-[family-name:var(--font-outfit)] text-base font-bold text-[#0F172A]">
                Healthy Farm-Conditioned Livestock
              </h3>
              <p className="mt-1.5 text-xs leading-relaxed text-slate-600">
                Every fish, shrimp &amp; snail undergoes 48-hour quarantine and purging at our Kanchrapara facility before shipping.
              </p>
            </div>

            <div className="group rounded-2xl border border-slate-200/80 bg-white p-6 shadow-xs transition-all duration-300 hover:-translate-y-1 hover:border-sky-200 hover:shadow-lg">
              <div className="flex h-12 w-12 items-center justify-center rounded-2xl bg-gradient-to-br from-[#1E3A8A] to-[#0284C7] text-white shadow-sm">
                <PackageCheck className="h-5 w-5" />
              </div>
              <h3 className="mt-4 font-[family-name:var(--font-outfit)] text-base font-bold text-[#0F172A]">
                Insulated Oxygenated Live Packaging
              </h3>
              <p className="mt-1.5 text-xs leading-relaxed text-slate-600">
                Double-sealed pure medical oxygen bags inside thick thermal boxes protect livestock against temperature swings.
              </p>
            </div>

            <div className="group rounded-2xl border border-slate-200/80 bg-white p-6 shadow-xs transition-all duration-300 hover:-translate-y-1 hover:border-sky-200 hover:shadow-lg">
              <div className="flex h-12 w-12 items-center justify-center rounded-2xl bg-gradient-to-br from-slate-800 to-[#0F172A] text-white shadow-sm">
                <Truck className="h-5 w-5" />
              </div>
              <h3 className="mt-4 font-[family-name:var(--font-outfit)] text-base font-bold text-[#0F172A]">
                Chargeable Pan-India Express Delivery
              </h3>
              <p className="mt-1.5 text-xs leading-relaxed text-slate-600">
                Transparent state/PIN-based shipping rates calculated in Cart &amp; Checkout with Mon–Thu dispatch for 1–4 day arrival.
              </p>
            </div>

            <div className="group rounded-2xl border border-slate-200/80 bg-white p-6 shadow-xs transition-all duration-300 hover:-translate-y-1 hover:border-emerald-200 hover:shadow-lg">
              <div className="flex h-12 w-12 items-center justify-center rounded-2xl bg-gradient-to-br from-[#16A34A] to-[#15803D] text-white shadow-sm">
                <MessageCircle className="h-5 w-5" />
              </div>
              <h3 className="mt-4 font-[family-name:var(--font-outfit)] text-base font-bold text-[#0F172A]">
                WhatsApp Expert Support ({STORE_INFO.phoneRaw})
              </h3>
              <p className="mt-1.5 text-xs leading-relaxed text-slate-600">
                Get tank-mate advice, water parameter tips &amp; fast DOA video support directly from our aquarists.
              </p>
            </div>
          </div>
        </div>
      </section>
    </div>
  );
}

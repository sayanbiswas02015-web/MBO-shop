"use client";

import React, { useRef } from "react";
import Link from "next/link";
import { ArrowRight, ChevronLeft, ChevronRight } from "lucide-react";
import { Product } from "@/types/store";
import ProductCard from "./ProductCard";

interface ProductRailSectionProps {
  title: string;
  subtitle?: string;
  seeAllHref: string;
  seeAllLabel?: string;
  rowOne: Product[];
  rowTwo: Product[];
}

function HorizontalRow({ items }: { items: Product[] }) {
  const railRef = useRef<HTMLDivElement>(null);

  const scrollByAmount = (dir: -1 | 1) => {
    if (!railRef.current) return;
    railRef.current.scrollBy({ left: dir * 560, behavior: "smooth" });
  };

  return (
    <div className="relative">
      <button
        type="button"
        onClick={() => scrollByAmount(-1)}
        aria-label="Scroll products left"
        className="absolute -left-2 top-[38%] z-10 hidden h-9 w-9 items-center justify-center rounded-full border border-slate-200 bg-white/95 text-[#111111] shadow-md transition hover:bg-[#111111] hover:text-white md:flex"
      >
        <ChevronLeft className="h-4 w-4" />
      </button>

      <div
        ref={railRef}
        className="no-scrollbar flex gap-4 overflow-x-auto pb-2 snap-x snap-mandatory"
      >
        {items.map((product) => (
          <div
            key={product.id}
            className="w-[46%] shrink-0 snap-start sm:w-[31%] md:w-[23.5%] lg:w-[15.6%]"
          >
            <ProductCard product={product} />
          </div>
        ))}
      </div>

      <button
        type="button"
        onClick={() => scrollByAmount(1)}
        aria-label="Scroll products right"
        className="absolute -right-2 top-[38%] z-10 hidden h-9 w-9 items-center justify-center rounded-full border border-slate-200 bg-white/95 text-[#111111] shadow-md transition hover:bg-[#111111] hover:text-white md:flex"
      >
        <ChevronRight className="h-4 w-4" />
      </button>
    </div>
  );
}

export default function ProductRailSection({
  title,
  subtitle,
  seeAllHref,
  seeAllLabel = "See All Products",
  rowOne,
  rowTwo,
}: ProductRailSectionProps) {
  return (
    <section className="mx-auto max-w-[1400px] px-4 py-10 md:py-12">
      <div className="mb-6 flex flex-wrap items-end justify-between gap-3">
        <div>
          <h2 className="font-[family-name:var(--font-outfit)] text-2xl font-extrabold tracking-tight text-[#111111] sm:text-3xl">
            {title}
          </h2>
          {subtitle && <p className="mt-1 text-sm text-slate-500">{subtitle}</p>}
        </div>
        <Link
          href={seeAllHref}
          className="inline-flex items-center gap-1.5 rounded-full border border-slate-200 bg-white px-4 py-1.5 text-xs font-bold text-[#1E3A8A] shadow-2xs transition hover:border-[#1E3A8A] hover:bg-[#1E3A8A] hover:text-white"
        >
          {seeAllLabel} <ArrowRight className="h-3.5 w-3.5" />
        </Link>
      </div>

      <div className="space-y-8">
        <HorizontalRow items={rowOne} />
        <HorizontalRow items={rowTwo} />
      </div>
    </section>
  );
}

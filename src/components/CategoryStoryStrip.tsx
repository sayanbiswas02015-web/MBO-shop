"use client";

import React from "react";
import Link from "next/link";
import { useStore } from "@/context/StoreContext";

interface CategoryStoryStripProps {
  activeSlug?: string;
}

export default function CategoryStoryStrip({ activeSlug }: CategoryStoryStripProps) {
  const { categories } = useStore();
  const stories = categories.filter((c) => c.isStoryVisible !== false && c.isVisible !== false && !c.parentSlug);

  return (
    <section className="border-b border-slate-200/70 bg-gradient-to-b from-[#F8FAFC] to-white">
      <div className="mx-auto max-w-[1400px] px-4 py-4">
        <div className="no-scrollbar flex items-start gap-4 overflow-x-auto pb-1 sm:gap-5 md:justify-between">
          {stories.map((cat) => {
            const isActive = activeSlug === cat.slug;
            const isSale = cat.slug === "sale";
            return (
              <Link
                key={cat.slug}
                href={`/product-category/${cat.slug}`}
                className="group flex shrink-0 flex-col items-center gap-1.5 text-center"
              >
                <div
                  className={`relative h-16 w-16 overflow-hidden rounded-full p-[2.5px] shadow-xs transition-all duration-300 group-hover:-translate-y-0.5 group-hover:scale-105 group-hover:shadow-md sm:h-[74px] sm:w-[74px] ${
                    isActive
                      ? "bg-gradient-to-tr from-[#DC2626] via-[#1E3A8A] to-[#0EA5E9] ring-2 ring-[#0284C7]/40"
                      : isSale
                      ? "bg-gradient-to-tr from-[#DC2626] via-orange-500 to-[#FACC15]"
                      : "bg-gradient-to-tr from-[#0F172A] via-[#1E3A8A] to-[#38BDF8]"
                  }`}
                >
                  <div className="h-full w-full overflow-hidden rounded-full bg-white p-[2px]">
                    <img
                      src={cat.image}
                      alt={cat.name}
                      className="h-full w-full rounded-full object-cover transition-transform duration-500 group-hover:scale-110"
                    />
                  </div>
                </div>
                <span
                  className={`whitespace-nowrap rounded-full px-2 py-0.5 text-[11px] font-semibold tracking-tight transition sm:text-xs ${
                    isActive
                      ? "bg-[#EFF6FF] font-bold text-[#1E3A8A]"
                      : isSale
                      ? "font-bold text-[#DC2626]"
                      : "text-slate-700 group-hover:text-[#0F172A]"
                  }`}
                >
                  {cat.name}
                </span>
              </Link>
            );
          })}
        </div>
      </div>
    </section>
  );
}

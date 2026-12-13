"use client";

import React, { useMemo, useState } from "react";
import Link from "next/link";
import { useSearchParams } from "next/navigation";
import { ChevronDown, ChevronRight, SlidersHorizontal, Truck, X } from "lucide-react";
import { formatINR } from "@/data/catalog";
import { useStore } from "@/context/StoreContext";
import CategoryStoryStrip from "./CategoryStoryStrip";
import ProductCard from "./ProductCard";

interface ShopViewProps {
  initialCategorySlug?: string;
}

type SortKey = "default" | "popular" | "latest" | "price-asc" | "price-desc";

export default function ShopView({ initialCategorySlug }: ShopViewProps) {
  const { products, categories } = useStore();
  const searchParams = useSearchParams();
  const initialSort = (searchParams.get("sort") as SortKey) || "default";

  const [selectedCategory, setSelectedCategory] = useState<string>(initialCategorySlug || "all");
  const [plantsExpanded, setPlantsExpanded] = useState(true);
  const [filterOnSale, setFilterOnSale] = useState(initialCategorySlug === "sale");
  const [filterInStock, setFilterInStock] = useState(false);
  const [filterOutOfStock, setFilterOutOfStock] = useState(false);
  const [minPrice, setMinPrice] = useState(0);
  const [maxPrice, setMaxPrice] = useState(3000);
  const [sortBy, setSortBy] = useState<SortKey>(initialSort);
  const [desktopCols, setDesktopCols] = useState<2 | 3 | 4 | 6>(4);
  const [currentPage, setCurrentPage] = useState(1);
  const [drawerOpen, setDrawerOpen] = useState(false);

  const perPage = desktopCols === 6 ? 12 : 8;

  const parentCategories = categories.filter((c) => !c.parentSlug && c.slug !== "sale" && c.isVisible !== false);
  const plantSubs = categories.filter((c) => c.parentSlug === "aquatic-plants" && c.isVisible !== false);

  const getCategoryCount = (slug: string) => {
    if (slug === "sale") return products.filter((p) => p.salePrice < p.regularPrice).length;
    return products.filter((p) => p.categorySlug === slug || p.subcategorySlug === slug).length;
  };

  const filteredProducts = useMemo(() => {
    let list = [...products];

    if (selectedCategory !== "all") {
      if (selectedCategory === "sale") {
        list = list.filter((p) => p.salePrice < p.regularPrice);
      } else {
        list = list.filter(
          (p) => p.categorySlug === selectedCategory || p.subcategorySlug === selectedCategory
        );
      }
    }

    if (filterOnSale) {
      list = list.filter((p) => p.salePrice < p.regularPrice);
    }

    if (filterInStock && !filterOutOfStock) {
      list = list.filter((p) => p.stock > 0);
    } else if (!filterInStock && filterOutOfStock) {
      list = list.filter((p) => p.stock <= 0);
    }

    list = list.filter((p) => p.salePrice >= minPrice && p.salePrice <= maxPrice);

    switch (sortBy) {
      case "popular":
        list.sort((a, b) => b.soldRecently - a.soldRecently);
        break;
      case "latest":
        list.sort((a, b) => (b.isNew ? 1 : 0) - (a.isNew ? 1 : 0));
        break;
      case "price-asc":
        list.sort((a, b) => a.salePrice - b.salePrice);
        break;
      case "price-desc":
        list.sort((a, b) => b.salePrice - a.salePrice);
        break;
      default:
        break;
    }

    return list;
  }, [products, selectedCategory, filterOnSale, filterInStock, filterOutOfStock, minPrice, maxPrice, sortBy]);

  const totalPages = Math.max(1, Math.ceil(filteredProducts.length / perPage));
  const safePage = Math.min(currentPage, totalPages);
  const paginated = filteredProducts.slice((safePage - 1) * perPage, safePage * perPage);

  const activeCategoryObj = categories.find((c) => c.slug === selectedCategory);
  const recentProducts = products.slice(0, 4);

  const colGridClass = {
    2: "grid-cols-2 md:grid-cols-2",
    3: "grid-cols-2 md:grid-cols-3",
    4: "grid-cols-2 md:grid-cols-4",
    6: "grid-cols-2 md:grid-cols-3 lg:grid-cols-6",
  }[desktopCols];

  const resetFilters = () => {
    setSelectedCategory(initialCategorySlug || "all");
    setFilterOnSale(initialCategorySlug === "sale");
    setFilterInStock(false);
    setFilterOutOfStock(false);
    setMinPrice(0);
    setMaxPrice(3000);
    setSortBy("default");
    setCurrentPage(1);
  };

  const SidebarContent = () => (
    <div className="space-y-6">
      {/* Categories */}
      <div>
        <h3 className="font-[family-name:var(--font-outfit)] text-sm font-extrabold uppercase tracking-wider text-[#0F172A]">
          Product Categories
        </h3>
        <ul className="mt-3 space-y-1 text-sm">
          <li>
            <button
              type="button"
              onClick={() => {
                setSelectedCategory("all");
                setCurrentPage(1);
              }}
              className={`flex w-full items-center justify-between rounded-lg px-2.5 py-1.5 text-left transition ${
                selectedCategory === "all"
                  ? "bg-[#0F172A] font-bold text-white"
                  : "text-slate-700 hover:bg-[#F5F7FA]"
              }`}
            >
              <span>All Products</span>
              <span className="text-xs opacity-75">{products.length}</span>
            </button>
          </li>

          {parentCategories.map((cat) => {
            const isPlants = cat.slug === "aquatic-plants";
            const isActive = selectedCategory === cat.slug;
            return (
              <li key={cat.slug}>
                <div className="flex items-center">
                  <button
                    type="button"
                    onClick={() => {
                      setSelectedCategory(cat.slug);
                      setCurrentPage(1);
                    }}
                    className={`flex flex-1 items-center justify-between rounded-lg px-2.5 py-1.5 text-left transition ${
                      isActive
                        ? "bg-[#0F172A] font-bold text-white"
                        : "text-slate-700 hover:bg-[#F5F7FA]"
                    }`}
                  >
                    <span>{cat.name}</span>
                    <span className="text-xs opacity-75">{getCategoryCount(cat.slug)}</span>
                  </button>
                  {isPlants && (
                    <button
                      type="button"
                      onClick={() => setPlantsExpanded((p) => !p)}
                      aria-label="Toggle aquatic plant subcategories"
                      className="ml-1 rounded p-1 text-slate-500 hover:bg-slate-100"
                    >
                      {plantsExpanded ? (
                        <ChevronDown className="h-4 w-4" />
                      ) : (
                        <ChevronRight className="h-4 w-4" />
                      )}
                    </button>
                  )}
                </div>

                {isPlants && plantsExpanded && (
                  <ul className="ml-4 mt-1 space-y-1 border-l border-slate-200 pl-2.5">
                    {plantSubs.map((sub) => (
                      <li key={sub.slug}>
                        <button
                          type="button"
                          onClick={() => {
                            setSelectedCategory(sub.slug);
                            setCurrentPage(1);
                          }}
                          className={`flex w-full items-center justify-between rounded-md px-2 py-1 text-xs transition ${
                            selectedCategory === sub.slug
                              ? "bg-[#1E3A8A] font-bold text-white"
                              : "text-slate-600 hover:bg-[#F5F7FA]"
                          }`}
                        >
                          <span>{sub.name}</span>
                          <span>{getCategoryCount(sub.slug)}</span>
                        </button>
                      </li>
                    ))}
                  </ul>
                )}
              </li>
            );
          })}
        </ul>
      </div>

      {/* Availability */}
      <div className="border-t border-slate-200 pt-5">
        <h3 className="font-[family-name:var(--font-outfit)] text-sm font-extrabold uppercase tracking-wider text-[#0F172A]">
          Availability
        </h3>
        <div className="mt-3 space-y-2 text-sm text-slate-700">
          <label className="flex cursor-pointer items-center gap-2.5">
            <input
              type="checkbox"
              checked={filterOnSale}
              onChange={(e) => {
                setFilterOnSale(e.target.checked);
                setCurrentPage(1);
              }}
              className="h-4 w-4 accent-[#111111]"
            />
            <span>On Sale</span>
          </label>
          <label className="flex cursor-pointer items-center gap-2.5">
            <input
              type="checkbox"
              checked={filterInStock}
              onChange={(e) => {
                setFilterInStock(e.target.checked);
                setCurrentPage(1);
              }}
              className="h-4 w-4 accent-[#111111]"
            />
            <span>In Stock</span>
          </label>
          <label className="flex cursor-pointer items-center gap-2.5">
            <input
              type="checkbox"
              checked={filterOutOfStock}
              onChange={(e) => {
                setFilterOutOfStock(e.target.checked);
                setCurrentPage(1);
              }}
              className="h-4 w-4 accent-[#111111]"
            />
            <span>Out of Stock</span>
          </label>
        </div>
      </div>

      {/* Dual-Handle Price Range Slider */}
      <div className="border-t border-slate-200 pt-5">
        <h3 className="font-[family-name:var(--font-outfit)] text-sm font-extrabold uppercase tracking-wider text-[#0F172A]">
          Filter by Price (₹)
        </h3>
        <div className="mt-3 space-y-3">
          <div className="flex items-center justify-between text-xs font-bold text-[#111111]">
            <span>Min: {formatINR(minPrice)}</span>
            <span>Max: {formatINR(maxPrice)}</span>
          </div>
          <div className="space-y-2">
            <input
              type="range"
              min={0}
              max={2500}
              step={50}
              value={minPrice}
              aria-label="Minimum price"
              onChange={(e) => {
                const val = Number(e.target.value);
                setMinPrice(Math.min(val, maxPrice - 100));
                setCurrentPage(1);
              }}
              className="w-full accent-[#111111]"
            />
            <input
              type="range"
              min={100}
              max={3000}
              step={50}
              value={maxPrice}
              aria-label="Maximum price"
              onChange={(e) => {
                const val = Number(e.target.value);
                setMaxPrice(Math.max(val, minPrice + 100));
                setCurrentPage(1);
              }}
              className="w-full accent-[#1E3A8A]"
            />
          </div>
        </div>
      </div>

      {/* Chargeable Shipping Info Card */}
      <div className="rounded-xl border border-slate-200 bg-[#F5F7FA] p-4">
        <div className="flex items-center gap-2 text-xs font-extrabold uppercase tracking-wider text-[#0F172A]">
          <Truck className="h-4 w-4 text-[#1E3A8A]" />
          Live Dispatch &amp; Shipping
        </div>
        <p className="mt-2 text-xs leading-relaxed text-slate-600">
          All MBO orders feature <strong>chargeable Pan-India shipping</strong> with insulated oxygenated live-fish boxes. Live livestock ships Mon–Thu only.
        </p>
        <Link
          href="/shipping-policy"
          className="mt-2 inline-block text-xs font-bold text-[#1E3A8A] hover:underline"
        >
          Read Shipping Policy →
        </Link>
      </div>

      {/* Recent Products */}
      <div className="border-t border-slate-200 pt-5">
        <h3 className="font-[family-name:var(--font-outfit)] text-sm font-extrabold uppercase tracking-wider text-[#0F172A]">
          Recent Products
        </h3>
        <div className="mt-3 space-y-3">
          {recentProducts.map((p) => (
            <Link
              key={p.id}
              href={`/product/${p.slug}`}
              className="flex items-center gap-3 rounded-lg p-1 transition hover:bg-[#F5F7FA]"
            >
              <img
                src={p.images[0]}
                alt={p.name}
                className="h-14 w-10 shrink-0 rounded object-cover"
              />
              <div className="min-w-0">
                <p className="truncate text-xs font-semibold text-[#111111]">{p.name}</p>
                <p className="text-xs font-bold text-[#DC2626]">{formatINR(p.salePrice)}</p>
              </div>
            </Link>
          ))}
        </div>
      </div>
    </div>
  );

  return (
    <div className="bg-white">
      <CategoryStoryStrip activeSlug={selectedCategory !== "all" ? selectedCategory : undefined} />

      {/* Page Header */}
      <div className="border-b border-slate-200/70 bg-gradient-to-r from-[#F0F7FF] via-[#F8FAFC] to-white">
        <div className="mx-auto max-w-[1400px] px-4 py-7">
          <div className="flex flex-wrap items-center gap-2 text-xs text-slate-500">
            <Link href="/" className="hover:text-[#0F172A]">
              Home
            </Link>
            <span>/</span>
            <span className="font-bold text-[#0F172A]">
              {activeCategoryObj ? activeCategoryObj.name : "Our Store"}
            </span>
          </div>
          <h1 className="mt-2 font-[family-name:var(--font-outfit)] text-2xl font-extrabold tracking-tight text-[#0F172A] sm:text-3xl">
            {activeCategoryObj ? activeCategoryObj.name : "MBO Aquarium Store"}
          </h1>
          <p className="mt-1.5 max-w-2xl text-sm text-slate-600">
            {activeCategoryObj
              ? activeCategoryObj.description
              : "Explore healthy farm-conditioned ornamental fish, shrimp, snails, crayfish, submerged aquatic plants, fish food & supplies."}
          </p>
        </div>
      </div>

      {/* Main Content */}
      <div className="mx-auto max-w-[1400px] px-4 py-8">
        {/* Filter & View Toolbar */}
        <div className="mb-6 flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-slate-200/80 bg-white px-4 py-3 shadow-xs">
          <div className="flex items-center gap-3">
            <button
              type="button"
              onClick={() => setDrawerOpen(true)}
              className="inline-flex items-center gap-1.5 rounded-lg border border-slate-300 bg-[#F5F7FA] px-3.5 py-2 text-xs font-bold text-[#111111] transition hover:bg-slate-200"
            >
              <SlidersHorizontal className="h-3.5 w-3.5" />
              Filter
            </button>
            <span className="text-xs font-medium text-slate-500">
              Showing <strong>{filteredProducts.length}</strong> results
            </span>
          </div>

          <div className="flex flex-wrap items-center gap-3">
            {/* Desktop Column Switcher */}
            <div className="hidden items-center gap-1 rounded-lg border border-slate-200 p-1 md:flex">
              {([2, 3, 4, 6] as const).map((cols) => (
                <button
                  key={cols}
                  type="button"
                  onClick={() => {
                    setDesktopCols(cols);
                    setCurrentPage(1);
                  }}
                  aria-label={`${cols} column grid`}
                  className={`rounded px-2 py-1 text-xs font-bold transition ${
                    desktopCols === cols
                      ? "bg-[#111111] text-white"
                      : "text-slate-600 hover:bg-slate-100"
                  }`}
                >
                  {cols}
                </button>
              ))}
            </div>

            {/* Sort Dropdown */}
            <select
              value={sortBy}
              onChange={(e) => setSortBy(e.target.value as SortKey)}
              aria-label="Sort products"
              className="rounded-lg border border-slate-300 bg-white px-3 py-2 text-xs font-semibold text-[#111111] outline-none focus:border-[#0F172A]"
            >
              <option value="default">Sort by: Default</option>
              <option value="popular">Sort by: Popularity</option>
              <option value="latest">Sort by: Latest</option>
              <option value="price-asc">Price: Low to High</option>
              <option value="price-desc">Price: High to Low</option>
            </select>
          </div>
        </div>

        <div className="flex gap-8">
          {/* Persistent Desktop Sidebar */}
          <aside className="hidden w-64 shrink-0 lg:block">
            <SidebarContent />
          </aside>

          {/* Product Grid */}
          <div className="flex-1">
            {paginated.length === 0 ? (
              <div className="rounded-2xl border border-slate-200 bg-[#F5F7FA] p-12 text-center">
                <h2 className="font-[family-name:var(--font-outfit)] text-lg font-bold text-[#111111]">
                  No products match your selected filters
                </h2>
                <p className="mt-1 text-sm text-slate-500">
                  Try widening your price range or resetting the category filter.
                </p>
                <button
                  type="button"
                  onClick={resetFilters}
                  className="mt-4 rounded-lg bg-[#111111] px-5 py-2.5 text-xs font-bold text-white hover:bg-[#1E3A8A]"
                >
                  Reset All Filters
                </button>
              </div>
            ) : (
              <div className={`grid gap-4 sm:gap-5 ${colGridClass}`}>
                {paginated.map((product) => (
                  <ProductCard key={product.id} product={product} />
                ))}
              </div>
            )}

            {/* Numbered Pagination */}
            {totalPages > 1 && (
              <div className="mt-10 flex items-center justify-center gap-2">
                {Array.from({ length: totalPages }, (_, i) => i + 1).map((page) => (
                  <button
                    key={page}
                    type="button"
                    onClick={() => {
                      setCurrentPage(page);
                      window.scrollTo({ top: 0, behavior: "smooth" });
                    }}
                    className={`flex h-9 w-9 items-center justify-center rounded-lg text-xs font-bold transition ${
                      safePage === page
                        ? "bg-[#111111] text-white"
                        : "border border-slate-200 bg-white text-slate-700 hover:bg-[#F5F7FA]"
                    }`}
                  >
                    {page}
                  </button>
                ))}
              </div>
            )}
          </div>
        </div>
      </div>

      {/* Slide-Out Off-Canvas Filter Drawer */}
      {drawerOpen && (
        <div className="fixed inset-0 z-50 flex">
          <div className="fixed inset-0 bg-black/50" onClick={() => setDrawerOpen(false)} />
          <aside className="relative z-10 flex h-full w-80 max-w-[85vw] flex-col bg-white shadow-2xl">
            <div className="flex items-center justify-between border-b border-slate-200 px-5 py-4">
              <span className="font-[family-name:var(--font-outfit)] text-base font-extrabold text-[#111111]">
                Filter Products
              </span>
              <button
                type="button"
                onClick={() => setDrawerOpen(false)}
                aria-label="Close filter drawer"
                className="rounded-lg p-1 text-slate-500 hover:bg-slate-100"
              >
                <X className="h-5 w-5" />
              </button>
            </div>
            <div className="flex-1 overflow-y-auto p-5">
              <SidebarContent />
            </div>
            <div className="grid grid-cols-2 gap-2 border-t border-slate-200 p-4">
              <button
                type="button"
                onClick={resetFilters}
                className="rounded-lg border border-slate-300 py-2 text-xs font-bold text-[#111111]"
              >
                Reset
              </button>
              <button
                type="button"
                onClick={() => setDrawerOpen(false)}
                className="rounded-lg bg-[#111111] py-2 text-xs font-bold text-white"
              >
                Apply Filters
              </button>
            </div>
          </aside>
        </div>
      )}
    </div>
  );
}

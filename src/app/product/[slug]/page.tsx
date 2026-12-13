import React from "react";
import { notFound } from "next/navigation";
import { listPublicProducts } from "@/lib/store-service";
import ProductDetailClient from "@/components/ProductDetailClient";

export const dynamic = "force-dynamic";

export default async function ProductDetailPage({
  params,
}: {
  params: Promise<{ slug: string }>;
}) {
  const { slug } = await params;
  const products = listPublicProducts();
  const idx = products.findIndex((p) => p.slug === slug);
  if (idx === -1) {
    notFound();
  }

  const product = products[idx];
  const prevProduct = products[(idx - 1 + products.length) % products.length];
  const nextProduct = products[(idx + 1) % products.length];

  return (
    <ProductDetailClient
      product={product}
      prevProduct={prevProduct}
      nextProduct={nextProduct}
    />
  );
}

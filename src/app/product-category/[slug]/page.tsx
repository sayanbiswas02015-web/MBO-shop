import React, { Suspense } from "react";
import { notFound } from "next/navigation";
import ShopView from "@/components/ShopView";
import { listCategories } from "@/lib/store-service";

export const dynamic = "force-dynamic";

export default async function CategoryPage({
  params,
}: {
  params: Promise<{ slug: string }>;
}) {
  const { slug } = await params;
  const categories = listCategories(false);
  const cat = categories.find((c) => c.slug === slug);
  if (!cat) {
    notFound();
  }

  return (
    <Suspense fallback={<div className="p-12 text-center text-sm text-slate-500">Loading category...</div>}>
      <ShopView initialCategorySlug={cat.slug} />
    </Suspense>
  );
}

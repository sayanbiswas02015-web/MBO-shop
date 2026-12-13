import { NextRequest, NextResponse } from "next/server";
import { requireAdmin } from "@/lib/auth";
import {
  SaveProductInput,
  deleteProductSoft,
  listAdminProducts,
  saveProduct,
} from "@/lib/store-service";

export async function PATCH(
  req: NextRequest,
  context: { params: Promise<{ id: string }> }
) {
  const auth = await requireAdmin(["super_admin", "manager"]);
  if ("error" in auth) return auth.error;

  try {
    const { id } = await context.params;
    const existing = listAdminProducts().find((p) => p.id === id);
    if (!existing) {
      return NextResponse.json({ error: "Product not found." }, { status: 404 });
    }

    const body = (await req.json()) as Partial<SaveProductInput>;
    const merged: SaveProductInput = {
      id,
      name: body.name ?? existing.name,
      slug: body.slug ?? existing.slug,
      sku: body.sku ?? existing.sku,
      categoryId: body.categoryId ?? existing.categoryId ?? "cat-guppy",
      subcategoryId: body.subcategoryId !== undefined ? body.subcategoryId : null,
      unitLabel: body.unitLabel ?? existing.unitLabel,
      productType: body.productType ?? existing.productType ?? "Live Fish",
      shortDescription: body.shortDescription ?? existing.shortDescription,
      description: body.description ?? existing.description,
      regularPrice: body.regularPrice ?? existing.regularPrice,
      salePrice: body.salePrice ?? existing.salePrice,
      purchasePrice: body.purchasePrice ?? existing.purchasePrice,
      stock: body.stock ?? existing.stock,
      sizeDetails: body.sizeDetails ?? existing.sizeDetails,
      weightGrams: body.weightGrams ?? existing.weightGrams,
      deliveryCharge: body.deliveryCharge !== undefined ? body.deliveryCharge : existing.deliveryCharge,
      isAvailable: body.isAvailable !== undefined ? body.isAvailable : Boolean(existing.isAvailable),
      isFeatured: body.isFeatured !== undefined ? body.isFeatured : Boolean(existing.isFeatured),
      status: body.status ?? existing.status ?? "published",
      shippingInfo: body.shippingInfo ?? existing.shippingInfo,
      careGuide: body.careGuide ?? existing.careGuide,
      images: body.images ?? existing.images,
      videoUrl: body.videoUrl !== undefined ? body.videoUrl : existing.videoUrl,
      variations: body.variations ?? existing.variations,
    };

    const updated = saveProduct(merged, auth.admin.name);
    return NextResponse.json({ product: updated });
  } catch (err) {
    const msg = err instanceof Error ? err.message : "Failed to update product.";
    return NextResponse.json({ error: msg }, { status: 400 });
  }
}

export async function DELETE(
  _req: NextRequest,
  context: { params: Promise<{ id: string }> }
) {
  const auth = await requireAdmin(["super_admin", "manager"]);
  if ("error" in auth) return auth.error;

  const { id } = await context.params;
  deleteProductSoft(id);
  return NextResponse.json({ ok: true });
}

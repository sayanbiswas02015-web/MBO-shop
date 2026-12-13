import crypto from "node:crypto";
import { getDb, makeId } from "./db";
import { syncCatalogProductToBillingItem } from "@/lib/billing/stockSync";
import { type CouponRule, evaluateCoupon } from "@/data/shipping";
import type { CheckoutPaymentMethodKey, StoreOriginConfig } from "@/data/delivery-radius";
import {
  STORE_ORIGIN,
  calculateCodPrepayBreakdown,
  calculateCreditCardSurcharge,
  checkDeliveryRadius,
  isCreditCardMethodKey,
} from "@/data/delivery-radius";
import {
  createRazorpayOrder,
  fetchAndEnsureRazorpayPaymentCaptured,
  isRazorpayConfigured,
  isRazorpayCreditCardPayment,
  verifyRazorpayPaymentSignature,
} from "@/lib/razorpay";
import type {
  AdminCouponRecord,
  AdminCustomerRecord,
  AdminOrderRecord,
  AdminProduct,
  AdminProductVariation,
  Category,
  ContactMessage,
  InventoryMovementRecord,
  NotificationRecord,
  OrderRecord,
  OrderStatus,
  PaymentStatus,
  Product,
  ProductStatus,
  ProductType,
  ProfitLossReport,
  PublicProductVariation,
  StockRequestRecord,
  WastedStockRecord,
  WholesaleInquiry,
} from "@/types/store";

interface RawCategoryRow {
  id: string;
  slug: string;
  name: string;
  description: string;
  image: string;
  parent_id: string | null;
  is_visible: number;
  is_story_visible: number;
  sort_order: number;
}

interface RawProductRow {
  id: string;
  slug: string;
  sku: string;
  name: string;
  unit_label: string;
  product_type: string;
  category_id: string;
  subcategory_id: string | null;
  short_description: string;
  description: string;
  regular_price: number;
  sale_price: number;
  purchase_price: number;
  stock: number;
  size_details: string;
  weight_grams: number;
  delivery_charge: number | null;
  is_available: number;
  is_featured: number;
  status: ProductStatus;
  is_live_stock: number;
  is_popular: number;
  is_trending: number;
  is_new: number;
  sold_recently: number;
  shipping_info: string;
  video_url?: string;
  care_guide_json: string;
  reviews_json: string;
  is_deleted: number;
  created_at: string;
  updated_at: string;
}

export function slugify(input: string): string {
  return input
    .toLowerCase()
    .trim()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/(^-|-$)/g, "");
}

function parseJsonSafe<T>(raw: string, fallback: T): T {
  try {
    return JSON.parse(raw) as T;
  } catch {
    return fallback;
  }
}

export function listCategories(includeHidden = false): Category[] {
  const db = getDb();
  const rows = db
    .prepare(
      `SELECT id, slug, name, description, image, parent_id, is_visible, is_story_visible, sort_order
       FROM categories
       ${includeHidden ? "" : "WHERE is_visible = 1"}
       ORDER BY sort_order ASC, name ASC`
    )
    .all() as unknown as RawCategoryRow[];

  const idToSlug = new Map(rows.map((r) => [r.id, r.slug]));
  const counts = db
    .prepare(
      `SELECT category_id, subcategory_id, COUNT(*) as cnt
       FROM products
       WHERE is_deleted = 0 ${includeHidden ? "" : "AND status = 'published'"}
       GROUP BY category_id, subcategory_id`
    )
    .all() as { category_id: string; subcategory_id: string | null; cnt: number }[];

  const countMap = new Map<string, number>();
  for (const c of counts) {
    countMap.set(c.category_id, (countMap.get(c.category_id) || 0) + c.cnt);
    if (c.subcategory_id) {
      countMap.set(c.subcategory_id, (countMap.get(c.subcategory_id) || 0) + c.cnt);
    }
  }

  return rows.map((r) => ({
    id: r.id,
    slug: r.slug,
    name: r.name,
    description: r.description,
    image: r.image,
    parentId: r.parent_id,
    parentSlug: r.parent_id ? idToSlug.get(r.parent_id) : undefined,
    isVisible: Boolean(r.is_visible),
    isStoryVisible: Boolean(r.is_story_visible),
    sortOrder: r.sort_order,
    productCount: countMap.get(r.id) || 0,
  }));
}

function hydrateProducts(includeDrafts: boolean, includePurchasePrice: boolean): (Product | AdminProduct)[] {
  const db = getDb();
  const catRows = db.prepare("SELECT id, slug, name FROM categories").all() as {
    id: string;
    slug: string;
    name: string;
  }[];
  const catMap = new Map(catRows.map((c) => [c.id, c]));

  const rows = db
    .prepare(
      `SELECT * FROM products
       WHERE is_deleted = 0 ${includeDrafts ? "" : "AND status = 'published'"}
       ORDER BY created_at DESC`
    )
    .all() as unknown as RawProductRow[];

  const imagesRows = db
    .prepare("SELECT product_id, url FROM product_images ORDER BY sort_order ASC, id ASC")
    .all() as { product_id: string; url: string }[];
  const imagesMap = new Map<string, string[]>();
  for (const im of imagesRows) {
    const arr = imagesMap.get(im.product_id) || [];
    arr.push(im.url);
    imagesMap.set(im.product_id, arr);
  }

  const varRows = db
    .prepare("SELECT * FROM product_variations ORDER BY sort_order ASC, id ASC")
    .all() as {
    id: string;
    product_id: string;
    label: string;
    size_detail: string;
    regular_price: number;
    selling_price: number;
    purchase_price: number;
    stock: number;
    sku: string;
  }[];
  const varMap = new Map<string, (PublicProductVariation | AdminProductVariation)[]>();
  for (const v of varRows) {
    const arr = varMap.get(v.product_id) || [];
    const base: PublicProductVariation = {
      id: v.id,
      label: v.label,
      sizeDetail: v.size_detail,
      regularPrice: v.regular_price,
      sellingPrice: v.selling_price,
      stock: v.stock,
      sku: v.sku,
    };
    if (includePurchasePrice) {
      arr.push({ ...base, purchasePrice: v.purchase_price });
    } else {
      arr.push(base);
    }
    varMap.set(v.product_id, arr);
  }

  return rows.map((r) => {
    const cat = catMap.get(r.category_id);
    const sub = r.subcategory_id ? catMap.get(r.subcategory_id) : undefined;
    const imgs = imagesMap.get(r.id);
    const vars = varMap.get(r.id) || [];
    const effectiveStock =
      vars.length > 0 ? vars.reduce((sum, v) => sum + v.stock, 0) : r.stock;

    const baseProduct: Product = {
      id: r.id,
      slug: r.slug,
      sku: r.sku,
      name: r.name,
      unitLabel: r.unit_label,
      productType: (r.product_type as ProductType) || "Live Fish",
      categoryId: r.category_id,
      categorySlug: cat?.slug || "guppy",
      subcategorySlug: sub?.slug,
      categoryName: cat?.name || "Guppy",
      regularPrice: r.regular_price,
      salePrice: r.sale_price,
      stock: r.is_available ? effectiveStock : 0,
      soldRecently: r.sold_recently,
      sizeDetails: r.size_details,
      weightGrams: r.weight_grams,
      deliveryCharge: r.delivery_charge !== undefined ? r.delivery_charge : null,
      isAvailable: Boolean(r.is_available),
      isFeatured: Boolean(r.is_featured),
      status: r.status,
      shippingInfo: r.shipping_info,
      isLiveStock: Boolean(r.is_live_stock),
      isPopular: Boolean(r.is_popular),
      isTrending: Boolean(r.is_trending),
      isNew: Boolean(r.is_new),
      images: imgs && imgs.length > 0 ? imgs : ["/images/products/guppy.jpg"],
      videoUrl: r.video_url?.trim() || undefined,
      variations: vars as PublicProductVariation[],
      shortDescription: r.short_description,
      description: r.description,
      careGuide: parseJsonSafe(r.care_guide_json, {
        ph: "6.6 – 7.6",
        temperature: "24°C – 28°C",
        tankSize: "10+ Gallons",
        temperament: "Community",
        diet: "MBO Micro Pellets",
        originOrType: cat?.name || "Aquarium Species",
        acclimatization: ["Float bag 15-20 mins, drip-acclimatize 30 mins before netting."],
      }),
      reviews: parseJsonSafe(r.reviews_json, []),
    };

    if (includePurchasePrice) {
      const adminProd: AdminProduct = {
        ...baseProduct,
        stock: effectiveStock,
        purchasePrice: r.purchase_price,
        variations: vars as AdminProductVariation[],
        createdAt: r.created_at,
        updatedAt: r.updated_at,
      };
      return adminProd;
    }

    return baseProduct;
  });
}

export function listPublicProducts(): Product[] {
  return hydrateProducts(false, false) as Product[];
}

export function getPublicProductBySlug(slug: string): Product | undefined {
  return listPublicProducts().find((p) => p.slug === slug);
}

export function listAdminProducts(): AdminProduct[] {
  return hydrateProducts(true, true) as AdminProduct[];
}

export interface UpsertCategoryInput {
  id?: string;
  name: string;
  slug?: string;
  description?: string;
  image?: string;
  parentId?: string | null;
  isVisible?: boolean;
  isStoryVisible?: boolean;
}

export function saveCategory(input: UpsertCategoryInput): Category {
  const db = getDb();
  const now = new Date().toISOString();
  const baseSlug = slugify(input.slug || input.name);

  if (input.id) {
    const existing = db.prepare("SELECT id, slug FROM categories WHERE id = ?").get(input.id) as
      | { id: string; slug: string }
      | undefined;
    if (!existing) throw new Error("Category not found");

    db.prepare(
      `UPDATE categories
       SET name = ?, slug = ?, description = ?, image = ?, parent_id = ?, is_visible = ?, is_story_visible = ?, updated_at = ?
       WHERE id = ?`
    ).run(
      input.name.trim(),
      baseSlug || existing.slug,
      input.description?.trim() || "",
      input.image || "/images/products/guppy.jpg",
      input.parentId || null,
      input.isVisible !== false ? 1 : 0,
      input.isStoryVisible !== false ? 1 : 0,
      now,
      input.id
    );
    return listCategories(true).find((c) => c.id === input.id)!;
  }

  let finalSlug = baseSlug || `cat-${Date.now()}`;
  const conflict = db.prepare("SELECT id FROM categories WHERE slug = ?").get(finalSlug);
  if (conflict) finalSlug = `${finalSlug}-${Date.now().toString().slice(-4)}`;

  const newId = `cat-${finalSlug}`;
  const maxOrder = db.prepare("SELECT COALESCE(MAX(sort_order), 0) as m FROM categories").get() as {
    m: number;
  };

  db.prepare(
    `INSERT INTO categories (id, slug, name, description, image, parent_id, is_visible, is_story_visible, sort_order, created_at, updated_at)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`
  ).run(
    newId,
    finalSlug,
    input.name.trim(),
    input.description?.trim() || "",
    input.image || "/images/products/guppy.jpg",
    input.parentId || null,
    input.isVisible !== false ? 1 : 0,
    input.isStoryVisible !== false ? 1 : 0,
    maxOrder.m + 1,
    now,
    now
  );

  return listCategories(true).find((c) => c.id === newId)!;
}

export function deleteCategorySafely(categoryId: string): { ok: boolean; error?: string } {
  const db = getDb();
  const prodCount = db
    .prepare(
      "SELECT COUNT(*) as cnt FROM products WHERE is_deleted = 0 AND (category_id = ? OR subcategory_id = ?)"
    )
    .get(categoryId, categoryId) as { cnt: number };

  if (prodCount.cnt > 0) {
    return {
      ok: false,
      error: `Cannot delete category: ${prodCount.cnt} active product(s) are assigned to it. Please reassign those products to another category first.`,
    };
  }

  const subCount = db
    .prepare("SELECT COUNT(*) as cnt FROM categories WHERE parent_id = ?")
    .get(categoryId) as { cnt: number };
  if (subCount.cnt > 0) {
    return {
      ok: false,
      error: "Cannot delete parent category while subcategories still exist under it.",
    };
  }

  // Clear references from soft-deleted archive products before removing the category
  db.prepare("UPDATE products SET subcategory_id = NULL WHERE subcategory_id = ? AND is_deleted = 1").run(
    categoryId
  );
  const fallbackCat = db
    .prepare("SELECT id FROM categories WHERE id != ? LIMIT 1")
    .get(categoryId) as { id: string } | undefined;
  if (fallbackCat) {
    db.prepare("UPDATE products SET category_id = ? WHERE category_id = ? AND is_deleted = 1").run(
      fallbackCat.id,
      categoryId
    );
  }

  db.prepare("DELETE FROM categories WHERE id = ?").run(categoryId);
  return { ok: true };
}

export interface SaveProductInput {
  id?: string;
  name: string;
  slug?: string;
  sku?: string;
  categoryId: string;
  subcategoryId?: string | null;
  unitLabel?: string;
  productType: ProductType;
  shortDescription?: string;
  description: string;
  regularPrice: number;
  salePrice: number;
  purchasePrice: number;
  stock: number;
  sizeDetails?: string;
  weightGrams?: number;
  deliveryCharge?: number | null;
  isAvailable: boolean;
  isFeatured: boolean;
  status: ProductStatus;
  shippingInfo?: string;
  careGuide?: Product["careGuide"];
  images: string[];
  videoUrl?: string;
  variations?: {
    id?: string;
    label: string;
    sizeDetail?: string;
    regularPrice: number;
    sellingPrice: number;
    purchasePrice: number;
    stock: number;
    sku?: string;
  }[];
}

export function saveProduct(input: SaveProductInput, actorName = "Admin"): AdminProduct {
  const db = getDb();
  const now = new Date().toISOString();
  const isLive = ["Live Fish", "Shrimp", "Snails", "Plants", "Combo", "Crayfish"].includes(
    input.productType
  );
  const variations = (input.variations || []).filter((v) => v.label.trim().length > 0);
  const totalStock =
    variations.length > 0
      ? variations.reduce((sum, v) => sum + Math.max(0, Number(v.stock) || 0), 0)
      : Math.max(0, Number(input.stock) || 0);

  const images =
    input.images.length > 0 ? input.images : ["/images/products/guppy.jpg"];
  const rawVideoUrl = (input.videoUrl || "").trim();
  const safeVideoUrl =
    rawVideoUrl &&
    (rawVideoUrl.startsWith("/") ||
      rawVideoUrl.startsWith("https://") ||
      rawVideoUrl.startsWith("http://"))
      ? rawVideoUrl
      : "";

  db.exec("BEGIN IMMEDIATE");
  try {
    let productId = input.id;

    const deliveryChargeVal =
      input.deliveryCharge !== undefined &&
      input.deliveryCharge !== null &&
      String(input.deliveryCharge) !== ""
        ? Math.max(0, Number(input.deliveryCharge))
        : null;

    if (productId) {
      const existing = db
        .prepare("SELECT id, stock, sku, slug FROM products WHERE id = ?")
        .get(productId) as { id: string; stock: number; sku: string; slug: string } | undefined;
      if (!existing) throw new Error("Product not found");

      db.prepare(
        `UPDATE products
         SET name = ?, sku = ?, unit_label = ?, product_type = ?, category_id = ?, subcategory_id = ?,
             short_description = ?, description = ?, regular_price = ?, sale_price = ?, purchase_price = ?,
             stock = ?, size_details = ?, weight_grams = ?, delivery_charge = ?, is_available = ?, is_featured = ?, status = ?,
             is_live_stock = ?, is_popular = ?, shipping_info = ?, video_url = ?, care_guide_json = ?, updated_at = ?
         WHERE id = ?`
      ).run(
        input.name.trim(),
        input.sku?.trim() || existing.sku,
        input.unitLabel?.trim() || input.sizeDetails?.trim() || "1 Piece",
        input.productType,
        input.categoryId,
        input.subcategoryId || null,
        input.shortDescription?.trim() || input.description.trim().slice(0, 140),
        input.description.trim(),
        Number(input.regularPrice),
        Number(input.salePrice),
        Number(input.purchasePrice),
        totalStock,
        input.sizeDetails?.trim() || "",
        Number(input.weightGrams) || 200,
        deliveryChargeVal,
        input.isAvailable ? 1 : 0,
        input.isFeatured ? 1 : 0,
        input.status,
        isLive ? 1 : 0,
        input.isFeatured ? 1 : 0,
        input.shippingInfo?.trim() ||
          "Chargeable Pan-India insulated oxygenated packaging. Mon-Thu live dispatch.",
        safeVideoUrl,
        JSON.stringify(
          input.careGuide || {
            ph: "6.6 – 7.6",
            temperature: "24°C – 28°C",
            tankSize: "10+ Gallons",
            temperament: "Community",
            diet: "MBO Micro Pellets",
            originOrType: input.productType,
            acclimatization: ["Float bag 15-20 mins, drip-acclimatize 30 mins before netting."],
          }
        ),
        now,
        productId
      );

      if (existing.stock !== totalStock) {
        db.prepare(
          `INSERT INTO inventory_movements (id, product_id, variation_id, change_qty, previous_stock, new_stock, reason, reference_id, actor, created_at)
           VALUES (?, ?, NULL, ?, ?, ?, 'Admin Product Edit', ?, ?, ?)`
        ).run(
          makeId("mov"),
          productId,
          totalStock - existing.stock,
          existing.stock,
          totalStock,
          productId,
          actorName,
          now
        );
      }

      db.prepare("DELETE FROM product_images WHERE product_id = ?").run(productId);
      db.prepare("DELETE FROM product_variations WHERE product_id = ?").run(productId);
    } else {
      productId = makeId("mbo");
      let slug = slugify(input.slug || input.name) || productId;
      if (db.prepare("SELECT id FROM products WHERE slug = ?").get(slug)) {
        slug = `${slug}-${Date.now().toString().slice(-4)}`;
      }
      const sku = input.sku?.trim() || `MBO-${Date.now().toString().slice(-5)}`;

      db.prepare(
        `INSERT INTO products (
          id, slug, sku, name, unit_label, product_type, category_id, subcategory_id,
          short_description, description, regular_price, sale_price, purchase_price,
          stock, size_details, weight_grams, delivery_charge, is_available, is_featured, status,
          is_live_stock, is_popular, is_trending, is_new, sold_recently,
          shipping_info, video_url, care_guide_json, reviews_json, is_deleted, created_at, updated_at
        ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 1, 1, 1, ?, ?, ?, '[]', 0, ?, ?)`
      ).run(
        productId,
        slug,
        sku,
        input.name.trim(),
        input.unitLabel?.trim() || input.sizeDetails?.trim() || "1 Piece",
        input.productType,
        input.categoryId,
        input.subcategoryId || null,
        input.shortDescription?.trim() || input.description.trim().slice(0, 140),
        input.description.trim(),
        Number(input.regularPrice),
        Number(input.salePrice),
        Number(input.purchasePrice),
        totalStock,
        input.sizeDetails?.trim() || "",
        Number(input.weightGrams) || 200,
        deliveryChargeVal,
        input.isAvailable ? 1 : 0,
        input.isFeatured ? 1 : 0,
        input.status,
        isLive ? 1 : 0,
        input.isFeatured ? 1 : 0,
        input.shippingInfo?.trim() ||
          "Chargeable Pan-India insulated oxygenated packaging. Mon-Thu live dispatch.",
        safeVideoUrl,
        JSON.stringify(
          input.careGuide || {
            ph: "6.6 – 7.6",
            temperature: "24°C – 28°C",
            tankSize: "10+ Gallons",
            temperament: "Community",
            diet: "MBO Micro Pellets",
            originOrType: input.productType,
            acclimatization: ["Float bag 15-20 mins, drip-acclimatize 30 mins before netting."],
          }
        ),
        now,
        now
      );

      db.prepare(
        `INSERT INTO inventory_movements (id, product_id, variation_id, change_qty, previous_stock, new_stock, reason, reference_id, actor, created_at)
         VALUES (?, ?, NULL, ?, 0, ?, 'New Product Created', ?, ?, ?)`
      ).run(makeId("mov"), productId, totalStock, totalStock, productId, actorName, now);
    }

    const insertImg = db.prepare(
      `INSERT INTO product_images (id, product_id, url, storage_provider, sort_order, created_at)
       VALUES (?, ?, ?, ?, ?, ?)`
    );
    images.forEach((url, idx) => {
      const provider = url.includes("cloudinary.com") ? "cloudinary" : "local";
      insertImg.run(makeId("img"), productId!, url, provider, idx, now);
    });

    const insertVar = db.prepare(
      `INSERT INTO product_variations (id, product_id, label, size_detail, regular_price, selling_price, purchase_price, stock, sku, sort_order)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`
    );
    variations.forEach((v, idx) => {
      insertVar.run(
        v.id && v.id.startsWith("var-") ? v.id : makeId("var"),
        productId!,
        v.label.trim(),
        v.sizeDetail?.trim() || v.label.trim(),
        Number(v.regularPrice) || Number(input.regularPrice),
        Number(v.sellingPrice) || Number(input.salePrice),
        Number(v.purchasePrice) || Number(input.purchasePrice),
        Math.max(0, Number(v.stock) || 0),
        v.sku?.trim() || `${input.sku || "VAR"}-${idx + 1}`,
        idx
      );
    });

    syncCatalogProductToBillingItem(db, productId!);

    db.exec("COMMIT");
    return listAdminProducts().find((p) => p.id === productId)!;
  } catch (err) {
    db.exec("ROLLBACK");
    throw err;
  }
}

export function deleteProductSoft(productId: string) {
  const db = getDb();
  // Soft delete preserves historical order_items records intact!
  db.prepare(
    "UPDATE products SET is_deleted = 1, status = 'draft', is_available = 0, updated_at = ? WHERE id = ?"
  ).run(new Date().toISOString(), productId);
  syncCatalogProductToBillingItem(db, productId);
}

export function adjustStockManual(
  productId: string,
  newStock: number,
  reason: string,
  actorName: string,
  variationId?: string | null,
  mode: "set" | "add" = "set",
  recordedAt?: string
) {
  const db = getDb();
  const now = new Date().toISOString();
  const effectiveTime =
    recordedAt && !Number.isNaN(Date.parse(recordedAt))
      ? new Date(recordedAt).toISOString()
      : now;
  const safeInput = Math.max(0, Math.floor(newStock));

  db.exec("BEGIN IMMEDIATE");
  try {
    if (variationId) {
      const v = db
        .prepare("SELECT stock FROM product_variations WHERE id = ? AND product_id = ?")
        .get(variationId, productId) as { stock: number } | undefined;
      if (!v) throw new Error("Variation not found");
      const safeStock = mode === "add" ? v.stock + safeInput : safeInput;
      db.prepare("UPDATE product_variations SET stock = ? WHERE id = ?").run(safeStock, variationId);
      const sumRow = db
        .prepare("SELECT COALESCE(SUM(stock), 0) as s FROM product_variations WHERE product_id = ?")
        .get(productId) as { s: number };
      db.prepare("UPDATE products SET stock = ?, is_available = ?, updated_at = ? WHERE id = ?").run(
        sumRow.s,
        sumRow.s > 0 ? 1 : 0,
        now,
        productId
      );
      db.prepare(
        `INSERT INTO inventory_movements (id, product_id, variation_id, change_qty, previous_stock, new_stock, reason, reference_id, actor, created_at)
         VALUES (?, ?, ?, ?, ?, ?, ?, NULL, ?, ?)`
      ).run(
        makeId("mov"),
        productId,
        variationId,
        safeStock - v.stock,
        v.stock,
        safeStock,
        reason || (mode === "add" ? "Add Stock (Variation Restock)" : "Manual Variation Stock Adjustment"),
        actorName,
        effectiveTime
      );
    } else {
      const p = db.prepare("SELECT stock FROM products WHERE id = ?").get(productId) as
        | { stock: number }
        | undefined;
      if (!p) throw new Error("Product not found");
      const safeStock = mode === "add" ? p.stock + safeInput : safeInput;
      db.prepare("UPDATE products SET stock = ?, is_available = ?, updated_at = ? WHERE id = ?").run(
        safeStock,
        safeStock > 0 ? 1 : 0,
        now,
        productId
      );
      db.prepare(
        `INSERT INTO inventory_movements (id, product_id, variation_id, change_qty, previous_stock, new_stock, reason, reference_id, actor, created_at)
         VALUES (?, ?, NULL, ?, ?, ?, ?, NULL, ?, ?)`
      ).run(
        makeId("mov"),
        productId,
        safeStock - p.stock,
        p.stock,
        safeStock,
        reason || (mode === "add" ? "Add Stock (Restock)" : "Manual Stock Adjustment"),
        actorName,
        effectiveTime
      );
    }
    syncCatalogProductToBillingItem(db, productId);
    db.exec("COMMIT");
  } catch (err) {
    db.exec("ROLLBACK");
    throw err;
  }
}

function getPaymentVerifySecret(): string {
  return process.env.ADMIN_SESSION_SECRET || "mbo-fallback-dev-session-secret-change-in-prod";
}

function signPaymentVerification(id: string, txRef: string, amount: number): string {
  return crypto
    .createHmac("sha256", getPaymentVerifySecret())
    .update(`${id}:${txRef.trim().toLowerCase()}:${Math.round(amount * 100)}`)
    .digest("hex");
}

function computeAuthoritativeCartPayable(input: {
  items: { productId: string; variationId?: string; quantity: number }[];
  couponCode?: string;
  paymentMethodKey: CheckoutPaymentMethodKey;
  codCreditCard?: boolean;
}): {
  verifiedAmount: number;
  fullOrderSubtotal: number;
  creditCardSurcharge: number;
} {
  const db = getDb();
  if (!Array.isArray(input.items) || input.items.length === 0) {
    throw new Error("Order items are required for payment verification.");
  }

  let subtotal = 0;
  for (const reqItem of input.items) {
    const qty = Math.max(1, Math.floor(Number(reqItem.quantity) || 1));
    const prod = db
      .prepare("SELECT * FROM products WHERE id = ? AND is_deleted = 0 AND status = 'published'")
      .get(reqItem.productId) as RawProductRow | undefined;
    if (!prod || !prod.is_available) {
      throw new Error(`Product "${reqItem.productId}" is unavailable.`);
    }
    let sellingPrice = prod.sale_price;
    if (reqItem.variationId) {
      const v = db
        .prepare("SELECT selling_price, stock FROM product_variations WHERE id = ? AND product_id = ?")
        .get(reqItem.variationId, prod.id) as { selling_price: number; stock: number } | undefined;
      if (!v) throw new Error(`Selected variation not found for "${prod.name}".`);
      if (v.stock < qty) throw new Error(`Insufficient stock for "${prod.name}".`);
      sellingPrice = v.selling_price;
    } else {
      const vars = db
        .prepare("SELECT selling_price, stock FROM product_variations WHERE product_id = ? ORDER BY sort_order ASC")
        .all(prod.id) as { selling_price: number; stock: number }[];
      if (vars.length > 0) {
        const totalVarStock = vars.reduce((s, v) => s + v.stock, 0);
        if (totalVarStock < qty) {
          throw new Error(`Insufficient stock for "${prod.name}". Available: ${totalVarStock}.`);
        }
        const picked = vars.find((v) => v.stock >= qty) || vars[0];
        if (picked.stock < qty) {
          throw new Error(`Insufficient stock in a single size for "${prod.name}". Please select size.`);
        }
        sellingPrice = picked.selling_price;
      } else if (prod.stock < qty) {
        throw new Error(`Insufficient stock for "${prod.name}".`);
      }
    }
    subtotal += sellingPrice * qty;
  }

  const couponEval = input.couponCode ? evaluateCouponFromDb(input.couponCode, subtotal) : { valid: false, discount: 0 };
  const discount = couponEval.valid ? couponEval.discount : 0;
  const billAfterDiscount = Math.max(0, subtotal - discount);
  const basePayable =
    input.paymentMethodKey === "cod"
      ? calculateCodPrepayBreakdown(billAfterDiscount, 0).advancePrepay
      : billAfterDiscount;

  const applyCcSurcharge = isCreditCardMethodKey(input.paymentMethodKey, input.codCreditCard);
  const { surcharge: creditCardSurcharge, finalAmount: verifiedAmount } = calculateCreditCardSurcharge(
    basePayable,
    applyCcSurcharge
  );

  if (verifiedAmount <= 0) {
    throw new Error("Payable amount must be greater than zero.");
  }

  return { verifiedAmount, fullOrderSubtotal: billAfterDiscount, creditCardSurcharge };
}

export async function createRazorpayOrderSession(input: {
  items: { productId: string; variationId?: string; quantity: number }[];
  couponCode?: string;
  paymentMethodKey: CheckoutPaymentMethodKey;
  codCreditCard?: boolean;
  customerEmail?: string;
}): Promise<{
  razorpayOrderId: string;
  amountInPaise: number;
  amountInInr: number;
  fullOrderSubtotal: number;
  creditCardSurcharge: number;
  currency: string;
  keyId: string;
}> {
  if (!isRazorpayConfigured()) {
    throw new Error(
      "Razorpay is not configured yet. Please add Razorpay Key ID and Key Secret in Admin Settings -> Payment Gateway or .env.local."
    );
  }

  const { verifiedAmount, fullOrderSubtotal, creditCardSurcharge } = computeAuthoritativeCartPayable(input);
  const receipt = `mbo_${Date.now()}`;
  const { order, keyId } = await createRazorpayOrder({
    amountInInr: verifiedAmount,
    receipt,
    notes: {
      paymentMethodKey: input.paymentMethodKey,
      codCreditCard: input.codCreditCard ? "1" : "0",
      creditCardSurcharge: String(creditCardSurcharge),
      customerEmail: (input.customerEmail || "").trim().toLowerCase(),
      fullOrderSubtotal: String(fullOrderSubtotal),
    },
  });

  return {
    razorpayOrderId: order.id,
    amountInPaise: order.amount,
    amountInInr: verifiedAmount,
    fullOrderSubtotal,
    creditCardSurcharge,
    currency: order.currency || "INR",
    keyId,
  };
}

export async function verifyCustomerPaymentServer(input: {
  items: { productId: string; variationId?: string; quantity: number }[];
  couponCode?: string;
  paymentMethodKey: CheckoutPaymentMethodKey;
  codCreditCard?: boolean;
  razorpayOrderId: string;
  razorpayPaymentId: string;
  razorpaySignature: string;
  customerEmail?: string;
}): Promise<{
  verificationId: string;
  verificationToken: string;
  verifiedAmount: number;
  fullOrderSubtotal: number;
  creditCardSurcharge: number;
  transactionRef: string;
  payerUpiId?: string;
}> {
  const db = getDb();
  if (!isRazorpayConfigured()) {
    throw new Error(
      "Razorpay is not configured yet. Online payment cannot be verified until Razorpay Key ID and Key Secret are added."
    );
  }

  const rzpOrderId = (input.razorpayOrderId || "").trim();
  const rzpPaymentId = (input.razorpayPaymentId || "").trim();
  const rzpSignature = (input.razorpaySignature || "").trim();

  if (!rzpOrderId || !rzpPaymentId || !rzpSignature) {
    throw new Error(
      "Incomplete Razorpay payment proof. Complete payment via Razorpay checkout first."
    );
  }

  if (
    !verifyRazorpayPaymentSignature({
      orderId: rzpOrderId,
      paymentId: rzpPaymentId,
      signature: rzpSignature,
    })
  ) {
    throw new Error("Invalid Razorpay payment signature. Payment rejected.");
  }

  // Prevent duplicate payment ID reuse
  const usedInPayments = db
    .prepare("SELECT id FROM payments WHERE lower(transaction_ref) = lower(?)")
    .get(rzpPaymentId) as { id: string } | undefined;
  if (usedInPayments) {
    throw new Error(`Payment "${rzpPaymentId}" has already been used for another order.`);
  }
  const usedInVerify = db
    .prepare(
      "SELECT id FROM payment_verifications WHERE lower(transaction_ref) = lower(?) AND status = 'consumed'"
    )
    .get(rzpPaymentId) as { id: string } | undefined;
  if (usedInVerify) {
    throw new Error(`Payment "${rzpPaymentId}" has already been verified and consumed.`);
  }

  const { verifiedAmount, fullOrderSubtotal, creditCardSurcharge } = computeAuthoritativeCartPayable(input);

  // Confirm live capture status and exact amount with Razorpay Servers
  const rzpPayment = await fetchAndEnsureRazorpayPaymentCaptured({
    paymentId: rzpPaymentId,
    expectedOrderId: rzpOrderId,
    expectedAmountInInr: verifiedAmount,
  });

  const usedCreditCard = isRazorpayCreditCardPayment(rzpPayment);
  const surchargeApplied = isCreditCardMethodKey(input.paymentMethodKey, input.codCreditCard);
  if (usedCreditCard && !surchargeApplied) {
    throw new Error(
      "Credit Card payment detected (via Card or Credit Card on UPI). Credit card payments carry a 3% surcharge — please select the Credit Card (+3% Fee) option and retry."
    );
  }

  const payerUpi = (rzpPayment.vpa || "").trim().toLowerCase();
  const now = new Date();
  const expires = new Date(now.getTime() + 30 * 60 * 1000);
  const id = makeId("pver");

  db.prepare(
    `INSERT INTO payment_verifications (
      id, payment_method, transaction_ref, payer_upi_id, verified_amount, customer_email, status, used_order_id, created_at, expires_at
    ) VALUES (?, ?, ?, ?, ?, ?, 'verified', NULL, ?, ?)`
  ).run(
    id,
    surchargeApplied && input.paymentMethodKey === "cod" ? "cod_credit_card" : input.paymentMethodKey,
    rzpPaymentId,
    payerUpi,
    verifiedAmount,
    (input.customerEmail || rzpPayment.email || "").trim().toLowerCase(),
    now.toISOString(),
    expires.toISOString()
  );

  return {
    verificationId: id,
    verificationToken: signPaymentVerification(id, rzpPaymentId, verifiedAmount),
    verifiedAmount,
    fullOrderSubtotal,
    creditCardSurcharge,
    transactionRef: rzpPaymentId,
    payerUpiId: payerUpi || undefined,
  };
}

export interface CreateOrderInput {
  customerName: string;
  email: string;
  phone: string;
  whatsapp?: string;
  address: string;
  city: string;
  state: string;
  pinCode: string;
  items: {
    productId: string;
    variationId?: string;
    quantity: number;
  }[];
  couponCode?: string;
  paymentMethod: string;
  paymentMethodKey?: CheckoutPaymentMethodKey;
  codCreditCard?: boolean;
  paymentStatus?: PaymentStatus;
  paymentVerificationId?: string;
  paymentVerificationToken?: string;
  transactionRef?: string;
  payerUpiId?: string;
  orderNotes?: string;
  deliveryCoordinates?: { lat: number; lng: number };
  saleChannel?: "online" | "offline";
  createdAt?: string;
  customDeliveryCharge?: number;
}

export function getStoreLocationConfig(): Required<StoreOriginConfig> {
  const db = getDb();
  const rows = db
    .prepare(
      "SELECT key, value FROM store_settings WHERE key IN ('store_lat', 'store_lng', 'store_location_label', 'store_pin_code', 'delivery_radius_km')"
    )
    .all() as { key: string; value: string }[];
  const map = Object.fromEntries(rows.map((r) => [r.key, r.value]));
  const parsedLat = Number(map.store_lat);
  const parsedLng = Number(map.store_lng);
  const parsedRadius = Number(map.delivery_radius_km);

  return {
    lat:
      Number.isFinite(parsedLat) && Math.abs(parsedLat) <= 90 && map.store_lat?.trim()
        ? parsedLat
        : STORE_ORIGIN.lat,
    lng:
      Number.isFinite(parsedLng) && Math.abs(parsedLng) <= 180 && map.store_lng?.trim()
        ? parsedLng
        : STORE_ORIGIN.lng,
    name: map.store_location_label?.trim() || STORE_ORIGIN.name,
    pinCode: map.store_pin_code?.trim() || STORE_ORIGIN.pinCode,
    maxRadiusKm:
      Number.isFinite(parsedRadius) && parsedRadius > 0
        ? parsedRadius
        : STORE_ORIGIN.maxRadiusKm,
  };
}

export function createOrderTransactionally(input: CreateOrderInput): {
  publicOrder: OrderRecord;
  orderDbId: string;
  whatsappPayload: {
    orderDbId: string;
    orderCode: string;
    customerName: string;
    customerPhone: string;
    items: { name: string; variationLabel: string; quantity: number }[];
    subtotal: number;
    shippingCharge: number;
    totalAmount: number;
    paymentStatus: string;
  };
} {
  const db = getDb();
  const now = new Date().toISOString();
  const saleChannel: "online" | "offline" = input.saleChannel === "offline" ? "offline" : "online";
  const isOffline = saleChannel === "offline";
  const effectiveTime =
    input.createdAt && !Number.isNaN(Date.parse(input.createdAt))
      ? new Date(input.createdAt).toISOString()
      : now;

  if (!input.items || input.items.length === 0) {
    throw new Error("Order must contain at least one item.");
  }

  const storeOrigin = getStoreLocationConfig();
  let maxRadiusKm = storeOrigin.maxRadiusKm;
  let radiusCheck = checkDeliveryRadius(
    storeOrigin.pinCode,
    maxRadiusKm,
    undefined,
    undefined,
    storeOrigin
  );
  if (!isOffline) {
    if (
      !input.deliveryCoordinates ||
      !Number.isFinite(input.deliveryCoordinates.lat) ||
      !Number.isFinite(input.deliveryCoordinates.lng) ||
      Math.abs(input.deliveryCoordinates.lat) > 90 ||
      Math.abs(input.deliveryCoordinates.lng) > 180
    ) {
      throw new Error("Please select your delivery location on the map before placing an order.");
    }
    radiusCheck = checkDeliveryRadius(
      input.pinCode,
      maxRadiusKm,
      input.deliveryCoordinates,
      undefined,
      storeOrigin
    );
  }

  const orderDbId = makeId("ord");
  const orderNum = Math.floor(1050 + Math.random() * 8900);
  const orderCode = `MBO${orderNum}`;
  const trackingNumber = isOffline ? `COUNTER-${orderNum}` : `MBOIN${orderNum}WB`;
  const movementReason = isOffline
    ? `Offline Sale (#${orderCode})`
    : `Online Sale (#${orderCode})`;

  db.exec("BEGIN IMMEDIATE");
  try {
    let subtotal = 0;
    let totalPurchaseCost = 0;
    const manualDeliveryCharges: number[] = [];
    const preparedItems: {
      productId: string;
      variationId: string | null;
      name: string;
      image: string;
      variationLabel: string;
      unitLabel: string;
      quantity: number;
      sellingPrice: number;
      purchasePrice: number;
      lineTotal: number;
    }[] = [];

    for (const reqItem of input.items) {
      const qty = Math.max(1, Math.floor(Number(reqItem.quantity) || 1));
      const prod = db
        .prepare("SELECT * FROM products WHERE id = ? AND is_deleted = 0 AND status = 'published'")
        .get(reqItem.productId) as RawProductRow | undefined;

      if (!prod || !prod.is_available) {
        throw new Error(`Product "${reqItem.productId}" is unavailable.`);
      }

      const imgRow = db
        .prepare("SELECT url FROM product_images WHERE product_id = ? ORDER BY sort_order ASC LIMIT 1")
        .get(prod.id) as { url: string } | undefined;

      let sellingPrice = prod.sale_price;
      let purchasePrice = prod.purchase_price;
      let variationLabel = prod.unit_label;
      let variationId: string | null = null;

      if (reqItem.variationId) {
        const varRow = db
          .prepare("SELECT * FROM product_variations WHERE id = ? AND product_id = ?")
          .get(reqItem.variationId, prod.id) as
          | { id: string; label: string; selling_price: number; purchase_price: number; stock: number }
          | undefined;
        if (!varRow) {
          throw new Error(`Selected variation not found for "${prod.name}".`);
        }
        if (varRow.stock < qty) {
          throw new Error(`Insufficient stock for "${prod.name}" (${varRow.label}). Available: ${varRow.stock}.`);
        }
        variationId = varRow.id;
        variationLabel = varRow.label;
        sellingPrice = varRow.selling_price;
        purchasePrice = varRow.purchase_price;

        const nextVarStock = varRow.stock - qty;
        db.prepare("UPDATE product_variations SET stock = ? WHERE id = ?").run(nextVarStock, varRow.id);

        const sumRow = db
          .prepare("SELECT COALESCE(SUM(stock), 0) as s FROM product_variations WHERE product_id = ?")
          .get(prod.id) as { s: number };
        db.prepare("UPDATE products SET stock = ?, is_available = ?, sold_recently = sold_recently + ?, updated_at = ? WHERE id = ?").run(
          sumRow.s,
          sumRow.s > 0 ? 1 : 0,
          qty,
          now,
          prod.id
        );

        db.prepare(
          `INSERT INTO inventory_movements (id, product_id, variation_id, change_qty, previous_stock, new_stock, reason, reference_id, actor, created_at)
           VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`
        ).run(makeId("mov"), prod.id, varRow.id, -qty, varRow.stock, nextVarStock, movementReason, orderDbId, input.customerName, effectiveTime);
      } else {
        // Check if product has variations; if so and none specified, deduct from first available variation
        const vars = db
          .prepare("SELECT id, label, selling_price, purchase_price, stock FROM product_variations WHERE product_id = ? ORDER BY sort_order ASC")
          .all(prod.id) as { id: string; label: string; selling_price: number; purchase_price: number; stock: number }[];

        if (vars.length > 0) {
          const totalVarStock = vars.reduce((s, v) => s + v.stock, 0);
          if (totalVarStock < qty) {
            throw new Error(`Insufficient stock for "${prod.name}". Available: ${totalVarStock}.`);
          }
          const picked = vars.find((v) => v.stock >= qty) || vars[0];
          if (picked.stock >= qty) {
            variationId = picked.id;
            variationLabel = picked.label;
            sellingPrice = picked.selling_price;
            purchasePrice = picked.purchase_price;
            const nextVarStock = picked.stock - qty;
            db.prepare("UPDATE product_variations SET stock = ? WHERE id = ?").run(nextVarStock, picked.id);
            const nextTotal = totalVarStock - qty;
            db.prepare("UPDATE products SET stock = ?, is_available = ?, sold_recently = sold_recently + ?, updated_at = ? WHERE id = ?").run(
              nextTotal,
              nextTotal > 0 ? 1 : 0,
              qty,
              now,
              prod.id
            );
            db.prepare(
              `INSERT INTO inventory_movements (id, product_id, variation_id, change_qty, previous_stock, new_stock, reason, reference_id, actor, created_at)
               VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`
            ).run(makeId("mov"), prod.id, picked.id, -qty, picked.stock, nextVarStock, movementReason, orderDbId, input.customerName, effectiveTime);
          } else {
            throw new Error(`Insufficient stock in a single size for "${prod.name}". Please select size.`);
          }
        } else {
          if (prod.stock < qty) {
            throw new Error(`Insufficient stock for "${prod.name}". Available: ${prod.stock}.`);
          }
          const nextStock = prod.stock - qty;
          db.prepare("UPDATE products SET stock = ?, is_available = ?, sold_recently = sold_recently + ?, updated_at = ? WHERE id = ?").run(
            nextStock,
            nextStock > 0 ? 1 : 0,
            qty,
            now,
            prod.id
          );
          db.prepare(
            `INSERT INTO inventory_movements (id, product_id, variation_id, change_qty, previous_stock, new_stock, reason, reference_id, actor, created_at)
             VALUES (?, ?, NULL, ?, ?, ?, ?, ?, ?, ?)`
          ).run(makeId("mov"), prod.id, -qty, prod.stock, nextStock, movementReason, orderDbId, input.customerName, effectiveTime);
        }
      }

      const lineTotal = sellingPrice * qty;
      subtotal += lineTotal;
      totalPurchaseCost += purchasePrice * qty;
      if (prod.delivery_charge !== null && prod.delivery_charge !== undefined) {
        manualDeliveryCharges.push(Number(prod.delivery_charge));
      } else if (!isOffline) {
        manualDeliveryCharges.push(radiusCheck.baseCharge);
      }
      preparedItems.push({
        productId: prod.id,
        variationId,
        name: prod.name,
        image: imgRow?.url || "/images/products/guppy.jpg",
        variationLabel,
        unitLabel: prod.unit_label,
        quantity: qty,
        sellingPrice,
        purchasePrice,
        lineTotal,
      });
      syncCatalogProductToBillingItem(db, prod.id);
    }

    const calculatedShippingFee =
      typeof input.customDeliveryCharge === "number" && !Number.isNaN(input.customDeliveryCharge)
        ? Math.max(0, Math.round(input.customDeliveryCharge))
        : 0;
    const couponEval: ReturnType<typeof evaluateCouponFromDb> = input.couponCode
      ? evaluateCouponFromDb(input.couponCode, subtotal)
      : { valid: false, discount: 0, message: "" };
    const discount = couponEval.valid ? couponEval.discount : 0;
    const billAfterDiscount = Math.max(0, subtotal - discount);

    if (!isOffline) {
      radiusCheck = checkDeliveryRadius(
        input.pinCode,
        maxRadiusKm,
        input.deliveryCoordinates,
        billAfterDiscount,
        storeOrigin
      );
      if (!radiusCheck.eligible) {
        throw new Error(radiusCheck.message);
      }
    }
    const isCodOrder =
      !isOffline &&
      (input.paymentMethod.toLowerCase().includes("cod") ||
        input.paymentMethod.toLowerCase().includes("cash on delivery"));
    const codBreakdown = calculateCodPrepayBreakdown(billAfterDiscount, calculatedShippingFee);
    const applyCcFee =
      !isOffline &&
      isCreditCardMethodKey(
        input.paymentMethodKey ||
          (input.paymentMethod.toLowerCase().includes("credit card") ? "credit_card" : undefined),
        input.codCreditCard
      );
    const ccBaseAmount = isCodOrder ? codBreakdown.advancePrepay : billAfterDiscount;
    const { surcharge: creditCardSurcharge } = calculateCreditCardSurcharge(ccBaseAmount, applyCcFee);
    const totalAmount = Number(
      Math.max(0, billAfterDiscount + calculatedShippingFee + creditCardSurcharge).toFixed(2)
    );
    const codAdvanceWithFee = Number((codBreakdown.advancePrepay + creditCardSurcharge).toFixed(2));
    const expectedUpfrontPayment = isCodOrder ? codAdvanceWithFee : totalAmount;

    let verifiedTxRef = `TXN-${orderCode}`;
    if (!isOffline) {
      if (!input.paymentVerificationId || !input.paymentVerificationToken) {
        throw new Error(
          "Server payment verification is required before placing an order. Please verify your payment first."
        );
      }
      const pVer = db
        .prepare("SELECT * FROM payment_verifications WHERE id = ?")
        .get(input.paymentVerificationId) as
        | {
            id: string;
            transaction_ref: string;
            verified_amount: number;
            status: string;
            expires_at: string;
          }
        | undefined;
      if (!pVer) {
        throw new Error("Payment verification record not found on server.");
      }
      if (pVer.status !== "verified") {
        throw new Error("This payment verification has already been used.");
      }
      if (new Date(pVer.expires_at).getTime() < Date.now()) {
        throw new Error("Payment verification session expired. Please verify payment again.");
      }
      const expectedSig = signPaymentVerification(pVer.id, pVer.transaction_ref, pVer.verified_amount);
      if (
        expectedSig.length !== input.paymentVerificationToken.length ||
        !crypto.timingSafeEqual(
          Buffer.from(expectedSig, "utf8"),
          Buffer.from(input.paymentVerificationToken, "utf8")
        )
      ) {
        throw new Error("Invalid server payment verification signature.");
      }
      if (Math.round(pVer.verified_amount * 100) !== Math.round(expectedUpfrontPayment * 100)) {
        throw new Error(
          `Verified payment amount (Rs. ${pVer.verified_amount}) does not match expected payable (Rs. ${expectedUpfrontPayment}).`
        );
      }
      verifiedTxRef = pVer.transaction_ref;
      db.prepare("UPDATE payment_verifications SET status = 'consumed', used_order_id = ? WHERE id = ?").run(
        orderCode,
        pVer.id
      );
    }

    const advancePaid = isCodOrder
      ? codAdvanceWithFee
      : !isOffline || (input.paymentStatus || "Paid") === "Paid"
      ? totalAmount
      : 0;
    const codBalanceDue = isCodOrder
      ? Number(Math.max(0, totalAmount - advancePaid).toFixed(2))
      : 0;

    const pkgSetting = db
      .prepare("SELECT value FROM store_settings WHERE key = 'default_packaging_cost'")
      .get() as { value: string } | undefined;
    const packagingExpense = isOffline ? 0 : Number(pkgSetting?.value || "35");
    const shippingExpenseActual = isOffline ? 0 : Math.round(calculatedShippingFee * 0.85);

    // Upsert Customer
    const existingCust = db
      .prepare("SELECT id FROM customers WHERE lower(email) = lower(?)")
      .get(input.email.trim()) as { id: string } | undefined;
    const custId = existingCust?.id || makeId("cust");
    if (existingCust) {
      db.prepare(
        `UPDATE customers SET name = ?, phone = ?, whatsapp = ?, address = ?, city = ?, state = ?, pin_code = ?, updated_at = ?
         WHERE id = ?`
      ).run(
        input.customerName.trim(),
        input.phone.trim(),
        (input.whatsapp || input.phone).trim(),
        input.address.trim(),
        input.city.trim(),
        input.state.trim(),
        input.pinCode.trim(),
        now,
        custId
      );
    } else {
      db.prepare(
        `INSERT INTO customers (id, name, email, phone, whatsapp, address, city, state, pin_code, created_at, updated_at)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`
      ).run(
        custId,
        input.customerName.trim(),
        input.email.trim().toLowerCase(),
        input.phone.trim(),
        (input.whatsapp || input.phone).trim(),
        input.address.trim(),
        input.city.trim(),
        input.state.trim(),
        input.pinCode.trim(),
        now,
        now
      );
    }

    const paymentStatus: PaymentStatus = input.paymentStatus || (isCodOrder ? "Pending" : "Paid");
    const initialStatus: OrderStatus = isOffline ? "Completed" : "Pending";
    const dispatchLabel = isOffline
      ? "Direct Counter Pickup (Offline)"
      : "Next Mon–Thu Live Dispatch Window";
    const courierLabel = isOffline
      ? "In-Store Counter Sale"
      : "MBO Express Insulated Priority";

    const mapPinNote =
      input.deliveryCoordinates &&
      Number.isFinite(input.deliveryCoordinates.lat) &&
      Number.isFinite(input.deliveryCoordinates.lng)
        ? `Map Pin: https://www.google.com/maps?q=${input.deliveryCoordinates.lat.toFixed(
            6
          )},${input.deliveryCoordinates.lng.toFixed(6)} (${
            radiusCheck.distanceKm ?? "?"
          } km from store)`
        : "";
    const ccNote =
      creditCardSurcharge > 0 ? `Credit Card 3% Surcharge: ₹${creditCardSurcharge}` : "";
    const combinedOrderNotes = [input.orderNotes?.trim() || "", mapPinNote, ccNote]
      .filter(Boolean)
      .join(" | ");

    db.prepare(
      `INSERT INTO orders (
        id, order_id, customer_id, customer_name, email, phone, whatsapp, address, city, state, pin_code,
        subtotal, shipping_charge, shipping_expense_actual, packaging_expense, discount, coupon_code,
        refund_amount, advance_paid, cod_balance_due, total_amount, total_purchase_cost, payment_method, payment_status, status, sale_channel,
        dispatch_date, courier_partner, tracking_number, order_notes, is_unread_admin, stock_restored, created_at, updated_at
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 0, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 0, ?, ?)`
    ).run(
      orderDbId,
      orderCode,
      custId,
      input.customerName.trim(),
      input.email.trim().toLowerCase(),
      input.phone.trim(),
      (input.whatsapp || input.phone).trim(),
      input.address.trim(),
      input.city.trim(),
      input.state.trim(),
      input.pinCode.trim(),
      subtotal,
      calculatedShippingFee,
      shippingExpenseActual,
      packagingExpense,
      discount,
      couponEval.valid ? couponEval.normalizedCode || input.couponCode?.trim().toUpperCase() || null : null,
      advancePaid,
      codBalanceDue,
      totalAmount,
      totalPurchaseCost,
      input.paymentMethod,
      paymentStatus,
      initialStatus,
      saleChannel,
      dispatchLabel,
      courierLabel,
      trackingNumber,
      combinedOrderNotes,
      isOffline ? 0 : 1,
      effectiveTime,
      effectiveTime
    );

    if (couponEval.valid && couponEval.normalizedCode) {
      db.prepare("UPDATE coupons SET usage_count = usage_count + 1, updated_at = ? WHERE upper(code) = ?").run(
        now,
        couponEval.normalizedCode
      );
    }

    const insertOrderItem = db.prepare(
      `INSERT INTO order_items (id, order_db_id, product_id, variation_id, product_name, product_image, variation_label, unit_label, quantity, selling_price, purchase_price, line_total)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`
    );
    for (const it of preparedItems) {
      insertOrderItem.run(
        makeId("oi"),
        orderDbId,
        it.productId,
        it.variationId,
        it.name,
        it.image,
        it.variationLabel,
        it.unitLabel,
        it.quantity,
        it.sellingPrice,
        it.purchasePrice,
        it.lineTotal
      );
    }

    db.prepare(
      `INSERT INTO order_status_history (id, order_db_id, from_status, to_status, note, changed_by, created_at)
       VALUES (?, ?, NULL, ?, ?, ?, ?)`
    ).run(
      makeId("osh"),
      orderDbId,
      initialStatus,
      isOffline
        ? "Offline sale recorded via Admin Sales Report"
        : isCodOrder
        ? `Order placed with COD (50% advance pre-paid: Rs. ${advancePaid}, Balance due before shipment: Rs. ${codBalanceDue})`
        : "Order placed via MBO Storefront Checkout (Payment verified on server)",
      input.customerName.trim(),
      effectiveTime
    );

    db.prepare(
      `INSERT INTO payments (id, order_db_id, gateway, transaction_ref, amount, status, created_at)
       VALUES (?, ?, ?, ?, ?, ?, ?)`
    ).run(
      makeId("pay"),
      orderDbId,
      input.paymentMethod,
      verifiedTxRef,
      isCodOrder ? advancePaid : totalAmount,
      paymentStatus,
      effectiveTime
    );

    if (packagingExpense > 0) {
      db.prepare(
        `INSERT INTO expenses (id, order_db_id, category, description, amount, expense_date, created_at)
         VALUES (?, ?, 'Packaging & Oxygen', ?, ?, ?, ?)`
      ).run(
        makeId("exp"),
        orderDbId,
        `Insulated packaging for #${orderCode}`,
        packagingExpense,
        effectiveTime.slice(0, 10),
        effectiveTime
      );
    }

    if (!isOffline) {
      db.prepare(
        `INSERT INTO notifications (id, order_db_id, order_code, channel, recipient, template_name, payload_json, status, provider_message_id, error_message, attempts, created_at, updated_at)
         VALUES (?, ?, ?, 'admin_alert', 'MBO Admin Dashboard', 'dashboard_new_order', ?, 'sent', NULL, NULL, 1, ?, ?)`
      ).run(
        makeId("notif"),
        orderDbId,
        orderCode,
        JSON.stringify({ orderCode, customerName: input.customerName.trim(), totalAmount }),
        effectiveTime,
        effectiveTime
      );
    }

    db.exec("COMMIT");

    return {
      orderDbId,
      publicOrder: {
        orderId: orderCode,
        email: input.email.trim().toLowerCase(),
        customerName: input.customerName.trim(),
        phone: input.phone.trim(),
        whatsapp: (input.whatsapp || input.phone).trim(),
        address: input.address.trim(),
        city: input.city.trim(),
        state: input.state.trim(),
        pinCode: input.pinCode.trim(),
        items: preparedItems.map((it) => ({
          productId: it.productId,
          variationId: it.variationId || undefined,
          variationLabel: it.variationLabel,
          name: it.name,
          unitLabel: it.unitLabel,
          price: it.sellingPrice,
          quantity: it.quantity,
          image: it.image,
        })),
        subtotal,
        shippingFee: calculatedShippingFee,
        discount,
        couponCode: couponEval.valid ? input.couponCode?.trim().toUpperCase() : undefined,
        refundAmount: 0,
        advancePaid,
        codBalanceDue,
        total: totalAmount,
        paymentMethod: input.paymentMethod,
        paymentStatus,
        status: initialStatus,
        saleChannel,
        dispatchDate: dispatchLabel,
        courierPartner: courierLabel,
        trackingNumber,
        orderNotes: combinedOrderNotes,
        createdAt: effectiveTime,
      },
      whatsappPayload: {
        orderDbId,
        orderCode,
        customerName: input.customerName.trim(),
        customerPhone: input.phone.trim(),
        items: preparedItems.map((it) => ({
          name: it.name,
          variationLabel: it.variationLabel,
          quantity: it.quantity,
        })),
        subtotal,
        shippingCharge: calculatedShippingFee,
        totalAmount,
        paymentStatus,
      },
    };
  } catch (err) {
    db.exec("ROLLBACK");
    throw err;
  }
}

interface RawPublicOrderRow {
  id: string;
  order_id: string;
  customer_name: string;
  email: string;
  phone: string;
  address: string;
  city: string;
  state: string;
  pin_code: string;
  subtotal: number;
  shipping_charge: number;
  discount: number;
  coupon_code: string | null;
  refund_amount: number;
  advance_paid?: number;
  cod_balance_due?: number;
  total_amount: number;
  payment_method: string;
  payment_status: PaymentStatus;
  status: OrderStatus;
  order_notes: string;
  sale_channel?: "online" | "offline";
  dispatch_date: string;
  courier_partner: string;
  tracking_number: string;
  created_at: string;
  updated_at?: string;
}

function buildPublicOrderDto(db: ReturnType<typeof getDb>, row: RawPublicOrderRow): OrderRecord {
  const items = db
    .prepare(
      "SELECT product_id, variation_id, variation_label, product_name, unit_label, selling_price, quantity, product_image FROM order_items WHERE order_db_id = ?"
    )
    .all(row.id) as {
    product_id: string;
    variation_id: string | null;
    variation_label: string;
    product_name: string;
    unit_label: string;
    selling_price: number;
    quantity: number;
    product_image: string;
  }[];

  const history = db
    .prepare(
      "SELECT id, from_status as fromStatus, to_status as toStatus, note, changed_by as changedBy, created_at as createdAt FROM order_status_history WHERE order_db_id = ? ORDER BY created_at DESC"
    )
    .all(row.id) as {
    id: string;
    fromStatus: string | null;
    toStatus: string;
    note: string;
    changedBy: string;
    createdAt: string;
  }[];

  // Strictly public DTO — zero purchasePrice or expense fields!
  return {
    orderId: row.order_id,
    email: row.email,
    customerName: row.customer_name,
    phone: row.phone,
    address: row.address,
    city: row.city,
    state: row.state,
    pinCode: row.pin_code,
    items: items.map((it) => ({
      productId: it.product_id || "",
      variationId: it.variation_id || undefined,
      variationLabel: it.variation_label,
      name: it.product_name,
      unitLabel: it.unit_label,
      price: it.selling_price,
      quantity: it.quantity,
      image: it.product_image,
    })),
    subtotal: row.subtotal,
    shippingFee: row.shipping_charge,
    discount: row.discount,
    couponCode: row.coupon_code || undefined,
    refundAmount: row.refund_amount || 0,
    advancePaid: row.advance_paid || 0,
    codBalanceDue: row.cod_balance_due || 0,
    total: row.total_amount,
    paymentMethod: row.payment_method,
    paymentStatus: row.payment_status,
    status: row.status,
    orderNotes: row.order_notes || "",
    saleChannel: row.sale_channel === "offline" ? "offline" : "online",
    dispatchDate: row.dispatch_date,
    courierPartner: row.courier_partner,
    trackingNumber: row.tracking_number,
    statusHistory: history,
    createdAt: row.created_at,
    updatedAt: row.updated_at || row.created_at,
  };
}

export function trackPublicOrder(orderId: string, email: string): OrderRecord | null {
  const db = getDb();
  const row = db
    .prepare("SELECT * FROM orders WHERE lower(order_id) = lower(?) AND lower(email) = lower(?)")
    .get(orderId.trim().replace(/^#/, ""), email.trim()) as RawPublicOrderRow | undefined;

  if (!row) return null;
  return buildPublicOrderDto(db, row);
}

export function syncCustomerOrders(input: {
  email?: string;
  refs?: { orderId: string; email: string }[];
}): OrderRecord[] {
  const db = getDb();
  const rowMap = new Map<string, RawPublicOrderRow>();

  const cleanEmail = input.email?.trim().toLowerCase();
  if (cleanEmail && cleanEmail !== "offline-counter@mboaquarium.local") {
    const byEmail = db
      .prepare("SELECT * FROM orders WHERE lower(email) = lower(?) ORDER BY created_at DESC LIMIT 50")
      .all(cleanEmail) as unknown as RawPublicOrderRow[];
    for (const r of byEmail) {
      rowMap.set(r.id, r);
    }
  }

  if (Array.isArray(input.refs)) {
    const findRef = db.prepare(
      "SELECT * FROM orders WHERE lower(order_id) = lower(?) AND lower(email) = lower(?)"
    );
    for (const ref of input.refs.slice(0, 50)) {
      if (!ref?.orderId || !ref?.email) continue;
      const r = findRef.get(
        ref.orderId.trim().replace(/^#/, ""),
        ref.email.trim().toLowerCase()
      ) as RawPublicOrderRow | undefined;
      if (r) rowMap.set(r.id, r);
    }
  }

  return Array.from(rowMap.values())
    .sort((a, b) => b.created_at.localeCompare(a.created_at))
    .map((r) => buildPublicOrderDto(db, r));
}

export function listAdminOrders(): AdminOrderRecord[] {
  const db = getDb();
  const rows = db.prepare("SELECT * FROM orders ORDER BY created_at DESC").all() as {
    id: string;
    order_id: string;
    customer_name: string;
    email: string;
    phone: string;
    whatsapp: string;
    address: string;
    city: string;
    state: string;
    pin_code: string;
    subtotal: number;
    shipping_charge: number;
    shipping_expense_actual: number;
    packaging_expense: number;
    discount: number;
    coupon_code: string | null;
    refund_amount: number;
    advance_paid?: number;
    cod_balance_due?: number;
    total_amount: number;
    total_purchase_cost: number;
    payment_method: string;
    payment_status: PaymentStatus;
    status: OrderStatus;
    sale_channel?: "online" | "offline";
    dispatch_date: string;
    courier_partner: string;
    tracking_number: string;
    order_notes: string;
    is_unread_admin: number;
    created_at: string;
  }[];

  const itemsAll = db.prepare("SELECT * FROM order_items").all() as {
    id: string;
    order_db_id: string;
    product_id: string | null;
    variation_id: string | null;
    product_name: string;
    product_image: string;
    variation_label: string;
    unit_label: string;
    quantity: number;
    selling_price: number;
    purchase_price: number;
    line_total: number;
  }[];
  const histAll = db
    .prepare("SELECT * FROM order_status_history ORDER BY created_at DESC")
    .all() as {
    id: string;
    order_db_id: string;
    from_status: string | null;
    to_status: string;
    note: string;
    changed_by: string;
    created_at: string;
  }[];

  return rows.map((r) => {
    const oItems = itemsAll
      .filter((it) => it.order_db_id === r.id)
      .map((it) => ({
        id: it.id,
        productId: it.product_id || "",
        variationId: it.variation_id || undefined,
        variationLabel: it.variation_label,
        name: it.product_name,
        unitLabel: it.unit_label,
        price: it.selling_price,
        purchasePrice: it.purchase_price,
        quantity: it.quantity,
        image: it.product_image,
        lineTotal: it.line_total,
        lineProfit: (it.selling_price - it.purchase_price) * it.quantity,
      }));

    const oHist = histAll
      .filter((h) => h.order_db_id === r.id)
      .map((h) => ({
        id: h.id,
        fromStatus: h.from_status,
        toStatus: h.to_status,
        note: h.note,
        changedBy: h.changed_by,
        createdAt: h.created_at,
      }));

    const netRevenue = r.total_amount - r.refund_amount;
    const estimatedProfit =
      netRevenue - r.total_purchase_cost - r.shipping_expense_actual - r.packaging_expense;

    return {
      dbId: r.id,
      orderId: r.order_id,
      email: r.email,
      customerName: r.customer_name,
      phone: r.phone,
      whatsapp: r.whatsapp,
      address: r.address,
      city: r.city,
      state: r.state,
      pinCode: r.pin_code,
      items: oItems,
      subtotal: r.subtotal,
      shippingFee: r.shipping_charge,
      shippingExpenseActual: r.shipping_expense_actual,
      packagingExpense: r.packaging_expense,
      discount: r.discount,
      couponCode: r.coupon_code || undefined,
      refundAmount: r.refund_amount,
      advancePaid: r.advance_paid || 0,
      codBalanceDue: r.cod_balance_due || 0,
      total: r.total_amount,
      totalPurchaseCost: r.total_purchase_cost,
      estimatedProfit,
      paymentMethod: r.payment_method,
      paymentStatus: r.payment_status,
      status: r.status,
      saleChannel: r.sale_channel === "offline" ? "offline" : "online",
      dispatchDate: r.dispatch_date,
      courierPartner: r.courier_partner,
      trackingNumber: r.tracking_number,
      orderNotes: r.order_notes,
      isUnreadAdmin: Boolean(r.is_unread_admin),
      history: oHist,
      createdAt: r.created_at,
    };
  });
}

export function updateOrderAdmin(
  orderDbId: string,
  patch: {
    status?: OrderStatus;
    paymentStatus?: PaymentStatus;
    trackingNumber?: string;
    courierPartner?: string;
    shippingFee?: number;
    refundAmount?: number;
    note?: string;
    markRead?: boolean;
    markUnread?: boolean;
  },
  actorName: string
) {
  const db = getDb();
  const now = new Date().toISOString();

  db.exec("BEGIN IMMEDIATE");
  try {
    const order = db.prepare("SELECT * FROM orders WHERE id = ? OR order_id = ?").get(orderDbId, orderDbId) as
      | {
          id: string;
          order_id: string;
          status: OrderStatus;
          payment_status: PaymentStatus;
          tracking_number: string;
          courier_partner: string;
          subtotal: number;
          discount: number;
          shipping_charge: number;
          shipping_expense_actual: number;
          refund_amount: number;
          advance_paid?: number;
          cod_balance_due?: number;
          total_amount: number;
          stock_restored: number;
          is_unread_admin: number;
        }
      | undefined;

    if (!order) throw new Error("Order not found");

    const nextShippingCharge =
      patch.shippingFee !== undefined && !Number.isNaN(Number(patch.shippingFee))
        ? Math.max(0, Math.round(Number(patch.shippingFee)))
        : order.shipping_charge;
    const nextShippingExpenseActual =
      patch.shippingFee !== undefined
        ? Math.round(nextShippingCharge * 0.85)
        : order.shipping_expense_actual;
    const nextTotalAmount =
      patch.shippingFee !== undefined
        ? Math.max(0, Math.round(order.subtotal - order.discount + nextShippingCharge))
        : order.total_amount;

    const advancePrepaid = Number(order.advance_paid || 0);
    const nextCodBalanceDue =
      patch.shippingFee !== undefined && Number(order.cod_balance_due || 0) > 0
        ? Math.max(0, nextTotalAmount - advancePrepaid)
        : Number(order.cod_balance_due || 0);
    const hasCodPendingAdvance = advancePrepaid > 0 && order.payment_status === "Pending";
    const defaultRefundable = hasCodPendingAdvance ? advancePrepaid : nextTotalAmount;

    const nextStatus = patch.status || order.status;
    let nextPayment = patch.paymentStatus;
    if (!nextPayment) {
      if (nextStatus === "Refunded") {
        nextPayment = "Refunded";
      } else if (
        nextStatus === "Cancelled" &&
        (order.payment_status === "Paid" || advancePrepaid > 0)
      ) {
        nextPayment = "Refunded";
      } else if (
        (nextStatus === "Delivered" || nextStatus === "Completed") &&
        order.payment_status === "Pending"
      ) {
        nextPayment = "Paid";
      } else {
        nextPayment = order.payment_status;
      }
    }
    const nextTracking = patch.trackingNumber !== undefined ? patch.trackingNumber : order.tracking_number;
    const nextCourier = patch.courierPartner !== undefined ? patch.courierPartner : order.courier_partner;
    const nextRefund =
      patch.refundAmount !== undefined
        ? Math.max(0, patch.refundAmount)
        : nextStatus === "Refunded" && order.refund_amount === 0
        ? defaultRefundable
        : nextStatus === "Cancelled" &&
          (order.payment_status === "Paid" || advancePrepaid > 0) &&
          order.refund_amount === 0
        ? defaultRefundable
        : order.refund_amount;
    const nextUnread = patch.markUnread ? 1 : patch.markRead ? 0 : order.is_unread_admin;

    let stockRestored = order.stock_restored;

    // Automatically restore stock once when order moves to Cancelled or Refunded
    if ((nextStatus === "Cancelled" || nextStatus === "Refunded") && order.stock_restored === 0) {
      const items = db
        .prepare("SELECT product_id, variation_id, quantity FROM order_items WHERE order_db_id = ?")
        .all(order.id) as { product_id: string | null; variation_id: string | null; quantity: number }[];

      for (const it of items) {
        if (!it.product_id) continue;
        if (it.variation_id) {
          const v = db.prepare("SELECT stock FROM product_variations WHERE id = ?").get(it.variation_id) as
            | { stock: number }
            | undefined;
          if (v) {
            const newVarStock = v.stock + it.quantity;
            db.prepare("UPDATE product_variations SET stock = ? WHERE id = ?").run(newVarStock, it.variation_id);
            const sumRow = db
              .prepare("SELECT COALESCE(SUM(stock), 0) as s FROM product_variations WHERE product_id = ?")
              .get(it.product_id) as { s: number };
            db.prepare("UPDATE products SET stock = ?, is_available = 1, updated_at = ? WHERE id = ?").run(
              sumRow.s,
              now,
              it.product_id
            );
            db.prepare(
              `INSERT INTO inventory_movements (id, product_id, variation_id, change_qty, previous_stock, new_stock, reason, reference_id, actor, created_at)
               VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`
            ).run(
              makeId("mov"),
              it.product_id,
              it.variation_id,
              it.quantity,
              v.stock,
              newVarStock,
              `Stock Restored (${nextStatus})`,
              order.order_id,
              actorName,
              now
            );
          }
        } else {
          const p = db.prepare("SELECT stock FROM products WHERE id = ?").get(it.product_id) as
            | { stock: number }
            | undefined;
          if (p) {
            const newProdStock = p.stock + it.quantity;
            db.prepare("UPDATE products SET stock = ?, is_available = 1, updated_at = ? WHERE id = ?").run(
              newProdStock,
              now,
              it.product_id
            );
            db.prepare(
              `INSERT INTO inventory_movements (id, product_id, variation_id, change_qty, previous_stock, new_stock, reason, reference_id, actor, created_at)
               VALUES (?, ?, NULL, ?, ?, ?, ?, ?, ?, ?)`
            ).run(
              makeId("mov"),
              it.product_id,
              it.quantity,
              p.stock,
              newProdStock,
              `Stock Restored (${nextStatus})`,
              order.order_id,
              actorName,
              now
            );
          }
        }
        syncCatalogProductToBillingItem(db, it.product_id);
      }
      stockRestored = 1;
    }

    db.prepare(
      `UPDATE orders
       SET status = ?, payment_status = ?, tracking_number = ?, courier_partner = ?,
           shipping_charge = ?, shipping_expense_actual = ?, total_amount = ?, cod_balance_due = ?,
           refund_amount = ?, is_unread_admin = ?, stock_restored = ?, updated_at = ?
       WHERE id = ?`
    ).run(
      nextStatus,
      nextPayment,
      nextTracking,
      nextCourier,
      nextShippingCharge,
      nextShippingExpenseActual,
      nextTotalAmount,
      nextCodBalanceDue,
      nextRefund,
      nextUnread,
      stockRestored,
      now,
      order.id
    );

    if (nextStatus !== order.status || patch.note) {
      db.prepare(
        `INSERT INTO order_status_history (id, order_db_id, from_status, to_status, note, changed_by, created_at)
         VALUES (?, ?, ?, ?, ?, ?, ?)`
      ).run(
        makeId("osh"),
        order.id,
        order.status,
        nextStatus,
        patch.note || `Updated status to ${nextStatus}`,
        actorName,
        now
      );
    }

    if (nextPayment !== order.payment_status) {
      db.prepare("UPDATE payments SET status = ? WHERE order_db_id = ?").run(nextPayment, order.id);
    }

    db.exec("COMMIT");
  } catch (err) {
    db.exec("ROLLBACK");
    throw err;
  }
}

export function applyCustomerOrderAction(input: {
  orderId: string;
  email: string;
  action: "cancel" | "confirm_delivered" | "request_refund";
  note?: string;
}): OrderRecord {
  const db = getDb();
  const cleanId = input.orderId.trim().replace(/^#/, "");
  const cleanEmail = input.email.trim().toLowerCase();
  const order = db
    .prepare("SELECT * FROM orders WHERE lower(order_id) = lower(?) AND lower(email) = lower(?)")
    .get(cleanId, cleanEmail) as
    | {
        id: string;
        order_id: string;
        customer_name: string;
        status: OrderStatus;
        payment_status: PaymentStatus;
        total_amount: number;
      }
    | undefined;

  if (!order) {
    throw new Error("Order not found for this Order ID and Billing Email.");
  }

  const now = new Date().toISOString();

  if (input.action === "cancel") {
    if (order.status !== "Pending" && order.status !== "Confirmed") {
      throw new Error(`Order #${order.order_id} cannot be cancelled after shipping/completion (current status: ${order.status}).`);
    }
    const reasonText = input.note?.trim() || "Cancelled by customer from Customer Portal";
    updateOrderAdmin(
      order.id,
      {
        status: "Cancelled",
        markUnread: true,
        note: reasonText,
      },
      order.customer_name
    );
    db.prepare(
      `INSERT INTO notifications (id, order_db_id, order_code, channel, recipient, template_name, payload_json, status, provider_message_id, error_message, attempts, created_at, updated_at)
       VALUES (?, ?, ?, 'admin_alert', 'MBO Admin Dashboard', 'customer_order_cancelled', ?, 'sent', NULL, NULL, 1, ?, ?)`
    ).run(
      makeId("notif"),
      order.id,
      order.order_id,
      JSON.stringify({ orderCode: order.order_id, customerName: order.customer_name, reason: reasonText }),
      now,
      now
    );
  } else if (input.action === "confirm_delivered") {
    if (order.status !== "Shipped") {
      throw new Error(`Order #${order.order_id} can only be marked Delivered when Shipped.`);
    }
    updateOrderAdmin(
      order.id,
      {
        status: "Delivered",
        markUnread: true,
        note: input.note?.trim() || "Delivery confirmed by customer from Customer Portal",
      },
      order.customer_name
    );
  } else if (input.action === "request_refund") {
    if (order.status !== "Delivered" && order.status !== "Completed") {
      throw new Error("Refund request from portal is only available for Delivered orders.");
    }
    const reasonText = input.note?.trim() || "DOA / Refund request submitted by customer from portal";
    db.prepare("UPDATE orders SET is_unread_admin = 1, updated_at = ? WHERE id = ?").run(now, order.id);
    db.prepare(
      `INSERT INTO order_status_history (id, order_db_id, from_status, to_status, note, changed_by, created_at)
       VALUES (?, ?, ?, ?, ?, ?, ?)`
    ).run(
      makeId("osh"),
      order.id,
      order.status,
      order.status,
      `Customer Refund Request: ${reasonText}`,
      order.customer_name,
      now
    );
    db.prepare(
      `INSERT INTO notifications (id, order_db_id, order_code, channel, recipient, template_name, payload_json, status, provider_message_id, error_message, attempts, created_at, updated_at)
       VALUES (?, ?, ?, 'admin_alert', 'MBO Admin Dashboard', 'customer_refund_request', ?, 'sent', NULL, NULL, 1, ?, ?)`
    ).run(
      makeId("notif"),
      order.id,
      order.order_id,
      JSON.stringify({ orderCode: order.order_id, customerName: order.customer_name, reason: reasonText }),
      now,
      now
    );
  } else {
    throw new Error("Unsupported customer order action.");
  }

  const fresh = trackPublicOrder(order.order_id, cleanEmail);
  if (!fresh) throw new Error("Could not reload updated order.");
  return fresh;
}

export function computeProfitLossReport(): ProfitLossReport {
  const orders = listAdminOrders();
  const products = listAdminProducts();
  const db = getDb();

  let totalSales = 0;
  let totalPurchaseCost = 0;
  let shippingChargesCollected = 0;
  let shippingExpenses = 0;
  let packagingExpenses = 0;
  let discounts = 0;
  let refunds = 0;

  const prodMap = new Map<
    string,
    { productId: string; name: string; unitsSold: number; salesRevenue: number; purchaseCost: number; profit: number }
  >();

  for (const o of orders) {
    if (o.status === "Cancelled") continue;
    totalSales += o.subtotal;
    totalPurchaseCost += o.totalPurchaseCost;
    shippingChargesCollected += o.shippingFee;
    shippingExpenses += o.shippingExpenseActual;
    packagingExpenses += o.packagingExpense;
    discounts += o.discount;
    refunds += o.refundAmount;

    for (const it of o.items) {
      const key = it.productId || it.name;
      const cur = prodMap.get(key) || {
        productId: key,
        name: it.name,
        unitsSold: 0,
        salesRevenue: 0,
        purchaseCost: 0,
        profit: 0,
      };
      cur.unitsSold += it.quantity;
      cur.salesRevenue += it.lineTotal;
      cur.purchaseCost += it.purchasePrice * it.quantity;
      cur.profit += it.lineProfit;
      prodMap.set(key, cur);
    }
  }

  const extraExpRow = db
    .prepare("SELECT COALESCE(SUM(amount), 0) as s FROM expenses WHERE order_db_id IS NULL")
    .get() as { s: number };
  const otherExpenses = extraExpRow.s;

  const wastedRow = db
    .prepare("SELECT COALESCE(SUM(total_loss_amount), 0) as s FROM wasted_stock")
    .get() as { s: number };
  const wastedStockLoss = wastedRow.s;

  const grossProfit = totalSales - discounts - totalPurchaseCost;
  const netProfitLoss =
    totalSales +
    shippingChargesCollected -
    discounts -
    refunds -
    totalPurchaseCost -
    shippingExpenses -
    packagingExpenses -
    otherExpenses -
    wastedStockLoss;

  let stockValueAtCost = 0;
  let stockValueAtRetail = 0;
  for (const p of products) {
    if (p.variations && p.variations.length > 0) {
      for (const v of p.variations) {
        stockValueAtCost += v.purchasePrice * v.stock;
        stockValueAtRetail += v.sellingPrice * v.stock;
      }
    } else {
      stockValueAtCost += p.purchasePrice * p.stock;
      stockValueAtRetail += p.salePrice * p.stock;
    }
  }

  return {
    totalSales,
    totalPurchaseCost,
    grossProfit,
    shippingChargesCollected,
    shippingExpenses,
    packagingExpenses,
    otherExpenses,
    discounts,
    refunds,
    wastedStockLoss,
    netProfitLoss,
    stockValueAtCost,
    stockValueAtRetail,
    byProduct: Array.from(prodMap.values()).sort((a, b) => b.profit - a.profit),
  };
}

export function listInventoryMovements(limit = 60): InventoryMovementRecord[] {
  const db = getDb();
  return db
    .prepare(
      `SELECT m.id, m.product_id as productId, COALESCE(p.name, m.product_id) as productName,
              m.variation_id as variationId, v.label as variationLabel,
              m.change_qty as changeQty, m.previous_stock as previousStock, m.new_stock as newStock,
              m.reason, m.reference_id as referenceId, m.actor, m.created_at as createdAt
       FROM inventory_movements m
       LEFT JOIN products p ON p.id = m.product_id
       LEFT JOIN product_variations v ON v.id = m.variation_id
       ORDER BY m.created_at DESC
       LIMIT ?`
    )
    .all(limit) as unknown as InventoryMovementRecord[];
}

export function listAdminCustomers(): AdminCustomerRecord[] {
  const db = getDb();
  return db
    .prepare(
      `SELECT c.id, c.name, c.email, c.phone, c.whatsapp, c.address, c.city, c.state, c.pin_code as pinCode,
              COUNT(o.id) as orderCount,
              COALESCE(SUM(CASE WHEN o.status != 'Cancelled' THEN o.total_amount ELSE 0 END), 0) as totalSpent,
              MAX(o.created_at) as lastOrderAt,
              CASE WHEN EXISTS (
                SELECT 1 FROM customer_accounts ca
                WHERE ca.customer_id = c.id OR lower(ca.email) = lower(c.email)
              ) THEN 1 ELSE 0 END as hasAccount
       FROM customers c
       LEFT JOIN orders o ON o.customer_id = c.id
       GROUP BY c.id
       ORDER BY totalSpent DESC, c.created_at DESC`
    )
    .all() as unknown as AdminCustomerRecord[];
}

export function listNotifications(limit = 60): NotificationRecord[] {
  const db = getDb();
  return db
    .prepare(
      `SELECT id, order_db_id as orderDbId, order_code as orderCode, channel, recipient,
              template_name as templateName, payload_json as payloadJson, status,
              provider_message_id as providerMessageId, error_message as errorMessage,
              attempts, created_at as createdAt, updated_at as updatedAt
       FROM notifications
       ORDER BY created_at DESC
       LIMIT ?`
    )
    .all(limit) as unknown as NotificationRecord[];
}

export function listWholesaleInquiries(): WholesaleInquiry[] {
  const db = getDb();
  return db
    .prepare(
      `SELECT id, full_name as fullName, email, mobile, buyer_type as buyerType,
              address_pin as addressPin, requirements, created_at as createdAt
       FROM wholesale_inquiries ORDER BY created_at DESC`
    )
    .all() as unknown as WholesaleInquiry[];
}

export function createWholesaleInquiry(input: Omit<WholesaleInquiry, "id" | "createdAt">): WholesaleInquiry {
  const db = getDb();
  const id = makeId("wh");
  const now = new Date().toISOString();
  db.prepare(
    `INSERT INTO wholesale_inquiries (id, full_name, email, mobile, buyer_type, address_pin, requirements, created_at)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?)`
  ).run(id, input.fullName, input.email, input.mobile, input.buyerType, input.addressPin, input.requirements, now);
  return { id, ...input, createdAt: now };
}

export function listContactMessages(): ContactMessage[] {
  const db = getDb();
  return db
    .prepare(
      `SELECT id, name, email, phone, message, created_at as createdAt
       FROM contact_messages ORDER BY created_at DESC`
    )
    .all() as unknown as ContactMessage[];
}

export function createContactMessage(input: Omit<ContactMessage, "id" | "createdAt">): ContactMessage {
  const db = getDb();
  const id = makeId("msg");
  const now = new Date().toISOString();
  db.prepare(
    `INSERT INTO contact_messages (id, name, email, phone, message, created_at)
     VALUES (?, ?, ?, ?, ?, ?)`
  ).run(id, input.name, input.email, input.phone || "", input.message, now);
  return { id, ...input, createdAt: now };
}

export function registerWastedStock(
  input: {
    productId: string;
    variationId?: string | null;
    quantity: number;
    reason?: string;
    recordedAt?: string;
    skipStockDeduction?: boolean;
  },
  actorName: string
): WastedStockRecord {
  const db = getDb();
  const qty = Math.max(1, Math.floor(Number(input.quantity) || 0));
  if (qty <= 0) throw new Error("Wasted quantity must be greater than zero.");

  const now = new Date().toISOString();
  const effectiveTime =
    input.recordedAt && !Number.isNaN(Date.parse(input.recordedAt))
      ? new Date(input.recordedAt).toISOString()
      : now;
  const reason = (input.reason || "Fish Died / Tank Mortality").trim();
  const skipDeduction = Boolean(input.skipStockDeduction);

  db.exec("BEGIN IMMEDIATE");
  try {
    const prod = db
      .prepare("SELECT id, name, purchase_price, stock FROM products WHERE id = ? AND is_deleted = 0")
      .get(input.productId) as
      | { id: string; name: string; purchase_price: number; stock: number }
      | undefined;
    if (!prod) throw new Error("Product not found.");

    let variationLabel: string | null = null;
    let unitCost = prod.purchase_price;
    const varId = input.variationId || null;

    if (varId) {
      const v = db
        .prepare("SELECT id, label, purchase_price, stock FROM product_variations WHERE id = ? AND product_id = ?")
        .get(varId, prod.id) as
        | { id: string; label: string; purchase_price: number; stock: number }
        | undefined;
      if (!v) throw new Error("Selected size variation not found.");
      variationLabel = v.label;
      unitCost = v.purchase_price;
      if (!skipDeduction) {
        const nextVarStock = Math.max(0, v.stock - qty);
        db.prepare("UPDATE product_variations SET stock = ? WHERE id = ?").run(nextVarStock, v.id);
        const sumRow = db
          .prepare("SELECT COALESCE(SUM(stock), 0) as s FROM product_variations WHERE product_id = ?")
          .get(prod.id) as { s: number };
        db.prepare("UPDATE products SET stock = ?, is_available = ?, updated_at = ? WHERE id = ?").run(
          sumRow.s,
          sumRow.s > 0 ? 1 : 0,
          now,
          prod.id
        );
        db.prepare(
          `INSERT INTO inventory_movements (id, product_id, variation_id, change_qty, previous_stock, new_stock, reason, reference_id, actor, created_at)
           VALUES (?, ?, ?, ?, ?, ?, ?, NULL, ?, ?)`
        ).run(
          makeId("mov"),
          prod.id,
          v.id,
          nextVarStock - v.stock,
          v.stock,
          nextVarStock,
          `Wasted Stock: ${reason}`,
          actorName,
          effectiveTime
        );
      }
    } else if (!skipDeduction) {
      const nextProdStock = Math.max(0, prod.stock - qty);
      db.prepare("UPDATE products SET stock = ?, is_available = ?, updated_at = ? WHERE id = ?").run(
        nextProdStock,
        nextProdStock > 0 ? 1 : 0,
        now,
        prod.id
      );
      db.prepare(
        `INSERT INTO inventory_movements (id, product_id, variation_id, change_qty, previous_stock, new_stock, reason, reference_id, actor, created_at)
         VALUES (?, ?, NULL, ?, ?, ?, ?, NULL, ?, ?)`
      ).run(
        makeId("mov"),
        prod.id,
        nextProdStock - prod.stock,
        prod.stock,
        nextProdStock,
        `Wasted Stock: ${reason}`,
        actorName,
        effectiveTime
      );
    }

    syncCatalogProductToBillingItem(db, prod.id);

    const totalLoss = Math.round(unitCost * qty);
    const id = makeId("wst");
    db.prepare(
      `INSERT INTO wasted_stock (id, product_id, variation_id, product_name, variation_label, quantity, unit_purchase_cost, total_loss_amount, reason, recorded_by, recorded_at, created_at)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`
    ).run(
      id,
      prod.id,
      varId,
      prod.name,
      variationLabel,
      qty,
      unitCost,
      totalLoss,
      reason,
      actorName,
      effectiveTime,
      now
    );

    db.exec("COMMIT");
    return {
      id,
      productId: prod.id,
      variationId: varId,
      productName: prod.name,
      variationLabel,
      quantity: qty,
      unitPurchaseCost: unitCost,
      totalLossAmount: totalLoss,
      reason,
      recordedBy: actorName,
      recordedAt: effectiveTime,
      createdAt: now,
    };
  } catch (err) {
    db.exec("ROLLBACK");
    throw err;
  }
}

export function listWastedStock(limit = 150): WastedStockRecord[] {
  const db = getDb();
  return db
    .prepare(
      `SELECT id, product_id as productId, variation_id as variationId, product_name as productName,
              variation_label as variationLabel, quantity, unit_purchase_cost as unitPurchaseCost,
              total_loss_amount as totalLossAmount, reason, recorded_by as recordedBy,
              recorded_at as recordedAt, created_at as createdAt
       FROM wasted_stock
       ORDER BY recorded_at DESC
       LIMIT ?`
    )
    .all(limit) as unknown as WastedStockRecord[];
}

export function createStockRequest(input: {
  productId?: string | null;
  productName: string;
  variationLabel?: string;
  customerName: string;
  customerPhone: string;
  customerEmail?: string;
  requestedQty: number;
  neededDate: string;
  note?: string;
}): StockRequestRecord {
  const db = getDb();
  const id = makeId("sreq");
  const now = new Date().toISOString();
  const qty = Math.max(1, Math.floor(Number(input.requestedQty) || 1));

  db.prepare(
    `INSERT INTO stock_requests (id, product_id, product_name, variation_label, customer_name, customer_phone, customer_email, requested_qty, needed_date, note, status, created_at)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 'Pending', ?)`
  ).run(
    id,
    input.productId || null,
    input.productName.trim(),
    (input.variationLabel || "").trim(),
    input.customerName.trim(),
    input.customerPhone.trim(),
    (input.customerEmail || "").trim(),
    qty,
    input.neededDate.trim(),
    (input.note || "").trim(),
    now
  );

  db.prepare(
    `INSERT INTO notifications (id, order_db_id, order_code, channel, recipient, template_name, payload_json, status, provider_message_id, error_message, attempts, created_at, updated_at)
     VALUES (?, NULL, ?, 'admin_alert', 'MBO Admin Dashboard', 'out_of_stock_request', ?, 'sent', NULL, NULL, 1, ?, ?)`
  ).run(
    makeId("notif"),
    "REQ-" + id.slice(-6).toUpperCase(),
    JSON.stringify({
      productName: input.productName.trim(),
      quantity: qty,
      neededDate: input.neededDate.trim(),
      customerPhone: input.customerPhone.trim(),
    }),
    now,
    now
  );

  return {
    id,
    productId: input.productId || null,
    productName: input.productName.trim(),
    variationLabel: (input.variationLabel || "").trim(),
    customerName: input.customerName.trim(),
    customerPhone: input.customerPhone.trim(),
    customerEmail: (input.customerEmail || "").trim(),
    requestedQty: qty,
    neededDate: input.neededDate.trim(),
    note: (input.note || "").trim(),
    status: "Pending",
    createdAt: now,
  };
}

export function listStockRequests(limit = 150): StockRequestRecord[] {
  const db = getDb();
  return db
    .prepare(
      `SELECT id, product_id as productId, product_name as productName, variation_label as variationLabel,
              customer_name as customerName, customer_phone as customerPhone, customer_email as customerEmail,
              requested_qty as requestedQty, needed_date as neededDate, note, status, created_at as createdAt
       FROM stock_requests
       ORDER BY created_at DESC
       LIMIT ?`
    )
    .all(limit) as unknown as StockRequestRecord[];
}

export function updateStockRequestStatus(id: string, status: "Pending" | "Notified" | "Fulfilled") {
  const db = getDb();
  db.prepare("UPDATE stock_requests SET status = ? WHERE id = ?").run(status, id);
}

export function deleteStockRequest(id: string) {
  const db = getDb();
  db.prepare("DELETE FROM stock_requests WHERE id = ?").run(id);
}

export function deleteNotificationById(id: string): number {
  const db = getDb();
  const res = db.prepare("DELETE FROM notifications WHERE id = ?").run(id);
  return Number(res.changes || 0);
}

export function deleteAllNotifications(): number {
  const db = getDb();
  const res = db.prepare("DELETE FROM notifications").run();
  return Number(res.changes || 0);
}

export function deleteNotificationsInDateRange(fromDate: string, toDate: string): number {
  const db = getDb();
  const startIso = new Date(`${fromDate}T00:00:00.000Z`).toISOString();
  const endIso = new Date(`${toDate}T23:59:59.999Z`).toISOString();
  const res = db
    .prepare("DELETE FROM notifications WHERE created_at >= ? AND created_at <= ?")
    .run(startIso, endIso);
  return Number(res.changes || 0);
}

interface RawCouponRow {
  id: string;
  code: string;
  description: string;
  type: "percent" | "flat";
  value: number;
  min_subtotal: number;
  max_discount: number | null;
  is_active: number;
  usage_count: number;
  expires_at: string | null;
  created_at: string;
  updated_at: string;
}

function mapCouponRow(row: RawCouponRow): AdminCouponRecord {
  return {
    id: row.id,
    code: row.code,
    description: row.description,
    type: row.type,
    value: Number(row.value || 0),
    minSubtotal: Number(row.min_subtotal || 0),
    maxDiscount: row.max_discount !== null && row.max_discount !== undefined ? Number(row.max_discount) : null,
    isActive: Boolean(row.is_active),
    usageCount: Number(row.usage_count || 0),
    expiresAt: row.expires_at || null,
    createdAt: row.created_at,
    updatedAt: row.updated_at,
  };
}

export function listAdminCoupons(): AdminCouponRecord[] {
  const db = getDb();
  const rows = db
    .prepare(
      `SELECT id, code, description, type, value, min_subtotal, max_discount, is_active, usage_count, expires_at, created_at, updated_at
       FROM coupons
       ORDER BY is_active DESC, created_at DESC`
    )
    .all() as unknown as RawCouponRow[];
  return rows.map(mapCouponRow);
}

export function listActivePublicCoupons(): CouponRule[] {
  const now = Date.now();
  return listAdminCoupons()
    .filter((c) => {
      if (!c.isActive) return false;
      if (c.expiresAt) {
        const expMs = new Date(c.expiresAt).getTime();
        if (Number.isFinite(expMs) && expMs < now) return false;
      }
      return true;
    })
    .map((c) => ({
      code: c.code,
      description: c.description,
      type: c.type,
      value: c.value,
      minSubtotal: c.minSubtotal,
      maxDiscount: c.maxDiscount,
      isActive: c.isActive,
      expiresAt: c.expiresAt,
    }));
}

export function evaluateCouponFromDb(code: string, subtotal: number) {
  const rules: CouponRule[] = listAdminCoupons().map((c) => ({
    code: c.code,
    description: c.description,
    type: c.type,
    value: c.value,
    minSubtotal: c.minSubtotal,
    maxDiscount: c.maxDiscount,
    isActive: c.isActive,
    expiresAt: c.expiresAt,
  }));
  return evaluateCoupon(code, subtotal, rules);
}

export interface UpsertCouponInput {
  id?: string;
  code: string;
  description?: string;
  type: "percent" | "flat";
  value: number;
  minSubtotal?: number;
  maxDiscount?: number | null;
  isActive?: boolean;
  expiresAt?: string | null;
}

export function saveCouponByAdmin(input: UpsertCouponInput): AdminCouponRecord {
  const db = getDb();
  const cleanCode = (input.code || "").trim().toUpperCase().replace(/[^A-Z0-9_-]/g, "");
  if (!cleanCode || cleanCode.length < 3) {
    throw new Error("Promo code must be at least 3 letters/numbers (no spaces).");
  }
  const type = input.type === "flat" ? "flat" : "percent";
  const value = Number(input.value);
  if (!Number.isFinite(value) || value <= 0) {
    throw new Error("Discount value must be greater than zero.");
  }
  if (type === "percent" && value > 95) {
    throw new Error("Percentage discount cannot exceed 95%.");
  }
  const minSubtotal = Math.max(0, Math.round(Number(input.minSubtotal || 0)));
  const maxDiscountRaw =
    input.maxDiscount !== null && input.maxDiscount !== undefined && String(input.maxDiscount).trim() !== ""
      ? Math.max(0, Math.round(Number(input.maxDiscount)))
      : null;
  const maxDiscount = maxDiscountRaw && maxDiscountRaw > 0 ? maxDiscountRaw : null;
  const isActive = input.isActive !== false ? 1 : 0;
  let expiresAt: string | null = null;
  if (input.expiresAt && input.expiresAt.trim()) {
    const raw = input.expiresAt.trim();
    const parsed = raw.length === 10 ? new Date(`${raw}T23:59:59.999Z`) : new Date(raw);
    if (Number.isNaN(parsed.getTime())) {
      throw new Error("Invalid expiry date format.");
    }
    expiresAt = parsed.toISOString();
  }

  const defaultDesc =
    type === "percent"
      ? `${value}% OFF${minSubtotal > 0 ? ` on orders above ₹${minSubtotal}` : ""}`
      : `₹${value} OFF${minSubtotal > 0 ? ` on orders above ₹${minSubtotal}` : ""}`;
  const description = (input.description || "").trim() || defaultDesc;
  const now = new Date().toISOString();

  const duplicate = db
    .prepare("SELECT id FROM coupons WHERE upper(code) = ?")
    .get(cleanCode) as { id: string } | undefined;

  if (input.id) {
    const existing = db
      .prepare("SELECT id FROM coupons WHERE id = ?")
      .get(input.id) as { id: string } | undefined;
    if (!existing) {
      throw new Error("Coupon not found.");
    }
    if (duplicate && duplicate.id !== input.id) {
      throw new Error(`Promo code "${cleanCode}" already exists.`);
    }
    db.prepare(
      `UPDATE coupons
       SET code = ?, description = ?, type = ?, value = ?, min_subtotal = ?, max_discount = ?, is_active = ?, expires_at = ?, updated_at = ?
       WHERE id = ?`
    ).run(cleanCode, description, type, value, minSubtotal, maxDiscount, isActive, expiresAt, now, input.id);
    const updated = db.prepare("SELECT * FROM coupons WHERE id = ?").get(input.id) as unknown as RawCouponRow;
    return mapCouponRow(updated);
  }

  if (duplicate) {
    throw new Error(`Promo code "${cleanCode}" already exists.`);
  }

  const id = makeId("cpn");
  db.prepare(
    `INSERT INTO coupons (id, code, description, type, value, min_subtotal, max_discount, is_active, usage_count, expires_at, created_at, updated_at)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?, 0, ?, ?, ?)`
  ).run(id, cleanCode, description, type, value, minSubtotal, maxDiscount, isActive, expiresAt, now, now);

  const created = db.prepare("SELECT * FROM coupons WHERE id = ?").get(id) as unknown as RawCouponRow;
  return mapCouponRow(created);
}

export function setCouponActiveState(id: string, isActive: boolean): AdminCouponRecord {
  const db = getDb();
  const existing = db.prepare("SELECT id FROM coupons WHERE id = ?").get(id) as { id: string } | undefined;
  if (!existing) {
    throw new Error("Coupon not found.");
  }
  const now = new Date().toISOString();
  db.prepare("UPDATE coupons SET is_active = ?, updated_at = ? WHERE id = ?").run(
    isActive ? 1 : 0,
    now,
    id
  );
  const updated = db.prepare("SELECT * FROM coupons WHERE id = ?").get(id) as unknown as RawCouponRow;
  return mapCouponRow(updated);
}

export function deleteCouponById(id: string): { ok: boolean; error?: string } {
  const db = getDb();
  const existing = db.prepare("SELECT id FROM coupons WHERE id = ?").get(id) as { id: string } | undefined;
  if (!existing) {
    return { ok: false, error: "Coupon not found." };
  }
  db.prepare("DELETE FROM coupons WHERE id = ?").run(id);
  return { ok: true };
}

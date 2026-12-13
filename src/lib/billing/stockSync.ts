import crypto from "node:crypto";
import { DatabaseSync } from "node:sqlite";

function syncId(prefix: string): string {
  return `${prefix}-${crypto.randomUUID().slice(0, 12)}`;
}

function hasTable(db: DatabaseSync, tableName: string): boolean {
  const row = db
    .prepare("SELECT name FROM sqlite_master WHERE type='table' AND name = ?")
    .get(tableName) as { name: string } | undefined;
  return Boolean(row);
}

interface RawCatalogProductForSync {
  id: string;
  sku: string;
  name: string;
  unit_label: string;
  product_type: string;
  sale_price: number;
  stock: number;
  is_deleted: number;
}

function inferUnitAndTax(productType: string, unitLabel: string) {
  const isEquipOrFood = productType === "Accessories" || productType === "Food";
  const gstRate = isEquipOrFood ? 12 : 0;
  const hsn = isEquipOrFood ? "2309" : "0301";
  const rawUnit = (unitLabel || "PCS").toUpperCase();
  const baseUnit = rawUnit.includes("PAIR")
    ? "PAIR"
    : rawUnit.includes("PACK")
    ? "PACK"
    : rawUnit.includes("KG")
    ? "KG"
    : "PCS";
  return { gstRate, hsn, baseUnit };
}

/**
 * Syncs a single storefront/admin `products` row into `billing_items` (`bitem-<productId>`).
 * Safe to call inside an existing SQLite transaction.
 */
export function syncCatalogProductToBillingItem(
  db: DatabaseSync,
  productId: string
): void {
  if (!hasTable(db, "billing_items") || !hasTable(db, "products")) return;

  const prod = db
    .prepare(
      `SELECT id, sku, name, unit_label, product_type, sale_price, stock, is_deleted
       FROM products WHERE id = ?`
    )
    .get(productId) as RawCatalogProductForSync | undefined;
  if (!prod) return;

  const now = new Date().toISOString();
  const bitemId = `bitem-${prod.id}`;
  const existing = db
    .prepare("SELECT id, stock_qty FROM billing_items WHERE id = ?")
    .get(bitemId) as { id: string; stock_qty: number } | undefined;

  const safeStock = Math.max(0, Number(prod.stock) || 0);
  const safeActive = prod.is_deleted === 0 ? 1 : 0;

  if (existing) {
    db.prepare(
      `UPDATE billing_items
       SET name = ?, sku = ?, sale_price = ?, stock_qty = ?, is_active = ?, updated_at = ?
       WHERE id = ?`
    ).run(prod.name, prod.sku, Number(prod.sale_price) || 0, safeStock, safeActive, now, bitemId);
  } else if (safeActive === 1) {
    const { gstRate, hsn, baseUnit } = inferUnitAndTax(prod.product_type, prod.unit_label);
    const barcode = `890${String(Math.floor(100000 + Math.random() * 899999))}`;
    db.prepare(
      `INSERT OR IGNORE INTO billing_items (
        id, name, sku, barcode, hsn_sac, category, base_unit, secondary_unit,
        conversion_factor, sale_price, secondary_sale_price, tax_type, gst_rate,
        track_stock, stock_qty, low_stock_threshold, batch_no, expiry_date, is_active, created_at, updated_at
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, NULL, 'EXCLUSIVE', ?, 1, ?, 5, NULL, NULL, 1, ?, ?)`
    ).run(
      bitemId,
      prod.name,
      prod.sku || `MBO-${prod.id.slice(-4).toUpperCase()}`,
      barcode,
      hsn,
      prod.product_type || "Aquarium",
      baseUnit,
      baseUnit === "PCS" || baseUnit === "PAIR" ? "BOX" : null,
      baseUnit === "PCS" || baseUnit === "PAIR" ? 10 : 1,
      Number(prod.sale_price) || 0,
      gstRate,
      safeStock,
      now,
      now
    );
  }
}

/**
 * Ensures any storefront catalog product missing a `billing_items` mirror gets created on first load.
 */
export function ensureMissingCatalogProductsInBilling(db: DatabaseSync): void {
  if (!hasTable(db, "billing_items") || !hasTable(db, "products")) return;
  const missing = db
    .prepare(
      `SELECT p.id
       FROM products p
       LEFT JOIN billing_items bi ON bi.id = ('bitem-' || p.id)
       WHERE p.is_deleted = 0 AND bi.id IS NULL`
    )
    .all() as { id: string }[];

  for (const row of missing) {
    syncCatalogProductToBillingItem(db, row.id);
  }
}

function findLinkedProductId(db: DatabaseSync, billingItemId: string): string | null {
  if (!hasTable(db, "products")) return null;
  if (billingItemId.startsWith("bitem-")) {
    const candidateId = billingItemId.slice(6);
    const row = db
      .prepare("SELECT id FROM products WHERE id = ? AND is_deleted = 0")
      .get(candidateId) as { id: string } | undefined;
    if (row) return row.id;
  }

  const bi = db
    .prepare("SELECT sku FROM billing_items WHERE id = ?")
    .get(billingItemId) as { sku: string } | undefined;
  if (bi?.sku?.trim()) {
    const bySku = db
      .prepare("SELECT id FROM products WHERE lower(sku) = lower(?) AND is_deleted = 0")
      .get(bi.sku.trim()) as { id: string } | undefined;
    if (bySku) return bySku.id;
  }
  return null;
}

/**
 * Syncs a `billing_items` edit (name, sku, sale_price) back to the linked storefront `products` row.
 */
export function syncBillingItemMetaToCatalog(
  db: DatabaseSync,
  billingItemId: string,
  meta: { name: string; sku: string; salePrice: number; isActive?: boolean }
): void {
  const productId = findLinkedProductId(db, billingItemId);
  if (!productId) return;

  const now = new Date().toISOString();
  db.prepare(
    `UPDATE products
     SET name = ?, sku = ?, sale_price = ?, is_deleted = ?, is_available = ?, updated_at = ?
     WHERE id = ?`
  ).run(
    meta.name.trim(),
    meta.sku.trim(),
    Number(meta.salePrice) || 0,
    meta.isActive === false ? 1 : 0,
    meta.isActive === false ? 0 : 1,
    now,
    productId
  );
}

/**
 * Mirrors a newly created Billing stocked item into Admin `products` (status='draft' until published)
 * so Inventory / Add Stock & Available Stock Details show every stocked item identically.
 */
export function syncNewBillingItemToCatalog(
  db: DatabaseSync,
  item: {
    id: string;
    name: string;
    sku: string;
    category: string;
    baseUnit: string;
    salePrice: number;
    trackStock: boolean;
    stockQty: number;
  }
): void {
  if (!item.trackStock || !hasTable(db, "products") || !hasTable(db, "inventory_movements")) return;
  if (findLinkedProductId(db, item.id)) return;

  const prodId = item.id.startsWith("bitem-") ? item.id.slice(6) : `prod-${item.id}`;
  const slugBase =
    item.name
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, "-")
      .replace(/(^-|-$)/g, "") || prodId;
  let slug = slugBase;
  if (db.prepare("SELECT 1 FROM products WHERE slug = ?").get(slug)) {
    slug = `${slugBase}-${Date.now().toString().slice(-4)}`;
  }

  let sku = item.sku.trim() || `SKU-${prodId.slice(-5).toUpperCase()}`;
  if (db.prepare("SELECT 1 FROM products WHERE sku = ?").get(sku)) {
    sku = `${sku}-${Date.now().toString().slice(-3)}`;
  }

  const catRow = hasTable(db, "categories")
    ? (db.prepare("SELECT id FROM categories ORDER BY sort_order ASC LIMIT 1").get() as
        | { id: string }
        | undefined)
    : undefined;

  const now = new Date().toISOString();
  const safeStock = Math.max(0, Math.round(item.stockQty));

  db.prepare(
    `INSERT OR IGNORE INTO products (
      id, slug, sku, name, unit_label, product_type, category_id, subcategory_id,
      short_description, description, regular_price, sale_price, purchase_price,
      stock, size_details, weight_grams, delivery_charge, is_available, is_featured, status,
      is_live_stock, is_popular, is_trending, is_new, sold_recently,
      shipping_info, care_guide_json, reviews_json, is_deleted, created_at, updated_at
    ) VALUES (?, ?, ?, ?, ?, ?, ?, NULL, ?, ?, ?, ?, ?, ?, '', 150, NULL, ?, 0, 'draft', 0, 0, 0, 1, 0,
      'Created from Admin Billing / Stock Master.', '{}', '[]', 0, ?, ?)`
  ).run(
    prodId,
    slug,
    sku,
    item.name.trim(),
    `1 ${item.baseUnit}`,
    item.category || "Accessories",
    catRow?.id || null,
    item.name.trim(),
    item.name.trim(),
    Number(item.salePrice) || 0,
    Number(item.salePrice) || 0,
    Math.round((Number(item.salePrice) || 0) * 0.6),
    safeStock,
    safeStock > 0 ? 1 : 0,
    now,
    now
  );

  // Rewrite billing_items id cleanly to match catalog convention OR link via sku (sku already matches)
  if (safeStock > 0) {
    db.prepare(
      `INSERT INTO inventory_movements (id, product_id, variation_id, change_qty, previous_stock, new_stock, reason, reference_id, actor, created_at)
       VALUES (?, ?, NULL, ?, 0, ?, 'Billing Sync: New Stocked Item Created', ?, 'Billing / Stock', ?)`
    ).run(syncId("mov"), prodId, safeStock, safeStock, prodId, now);
  }
}

/**
 * Syncs a stock change made in Billing/POS (`billing_items`) back into `products`,
 * `product_variations`, and `inventory_movements` inside the same SQLite transaction.
 */
export function syncBillingStockToCatalog(
  db: DatabaseSync,
  billingItemId: string,
  newStockQty: number,
  reason: string,
  referenceId: string | null = null,
  actor = "Billing / POS"
): void {
  const productId = findLinkedProductId(db, billingItemId);
  if (!productId || !hasTable(db, "inventory_movements")) return;

  const prod = db
    .prepare("SELECT id, stock FROM products WHERE id = ? AND is_deleted = 0")
    .get(productId) as { id: string; stock: number } | undefined;
  if (!prod) return;

  const prevStock = Number(prod.stock) || 0;
  const targetStock = Math.max(0, Math.round(newStockQty));
  const delta = targetStock - prevStock;
  if (delta === 0) return;

  const now = new Date().toISOString();

  // Keep product_variations in sync if the catalog product has size variations
  const vars = db
    .prepare("SELECT id, stock FROM product_variations WHERE product_id = ? ORDER BY sort_order ASC")
    .all(productId) as { id: string; stock: number }[];

  if (vars.length > 0) {
    if (delta > 0) {
      db.prepare("UPDATE product_variations SET stock = ? WHERE id = ?").run(
        vars[0].stock + delta,
        vars[0].id
      );
    } else {
      let remaining = Math.abs(delta);
      for (const v of vars) {
        if (remaining <= 0) break;
        const take = Math.min(v.stock, remaining);
        if (take > 0) {
          db.prepare("UPDATE product_variations SET stock = ? WHERE id = ?").run(
            v.stock - take,
            v.id
          );
          remaining -= take;
        }
      }
    }
    const sumRow = db
      .prepare("SELECT COALESCE(SUM(stock), 0) as s FROM product_variations WHERE product_id = ?")
      .get(productId) as { s: number };
    const finalVarTotal = Math.max(0, Number(sumRow.s) || 0);
    db.prepare("UPDATE products SET stock = ?, is_available = ?, updated_at = ? WHERE id = ?").run(
      finalVarTotal,
      finalVarTotal > 0 ? 1 : 0,
      now,
      productId
    );
    db.prepare(
      `INSERT INTO inventory_movements (id, product_id, variation_id, change_qty, previous_stock, new_stock, reason, reference_id, actor, created_at)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`
    ).run(
      syncId("mov"),
      productId,
      vars[0].id,
      finalVarTotal - prevStock,
      prevStock,
      finalVarTotal,
      `Billing Sync: ${reason}`,
      referenceId,
      actor,
      now
    );
    return;
  }

  db.prepare("UPDATE products SET stock = ?, is_available = ?, updated_at = ? WHERE id = ?").run(
    targetStock,
    targetStock > 0 ? 1 : 0,
    now,
    productId
  );
  db.prepare(
    `INSERT INTO inventory_movements (id, product_id, variation_id, change_qty, previous_stock, new_stock, reason, reference_id, actor, created_at)
     VALUES (?, ?, NULL, ?, ?, ?, ?, ?, ?, ?)`
  ).run(
    syncId("mov"),
    productId,
    targetStock - prevStock,
    prevStock,
    targetStock,
    `Billing Sync: ${reason}`,
    referenceId,
    actor,
    now
  );
}

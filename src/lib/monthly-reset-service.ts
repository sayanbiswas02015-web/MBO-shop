import bcrypt from "bcryptjs";
import type { DatabaseSync, SQLInputValue } from "node:sqlite";
import { getDb, makeId } from "@/lib/db";
import { ensureBillingSchema } from "@/lib/billing/billingSchema";
import type { MonthlyResetBinRecord, MonthlyResetBinSummary } from "@/types/store";

export class MonthlyResetError extends Error {
  status: number;
  constructor(message: string, status = 400) {
    super(message);
    this.status = status;
  }
}

type RawRow = Record<string, SQLInputValue>;

interface ResetSnapshot {
  productStock: { id: string; stock: number; is_available: number; sold_recently: number }[];
  variationStock: { id: string; stock: number }[];
  billingItemStock: { id: string; stock_qty: number }[];
  partyBalances: { id: string; current_balance: number }[];
  orders: RawRow[];
  orderItems: RawRow[];
  orderStatusHistory: RawRow[];
  payments: RawRow[];
  paymentVerifications: RawRow[];
  notifications: RawRow[];
  expenses: RawRow[];
  inventoryMovements: RawRow[];
  wastedStock: RawRow[];
  billingDocuments: RawRow[];
  billingDocumentLines: RawRow[];
  paymentTransactions: RawRow[];
  paymentAllocations: RawRow[];
  stockMovements: RawRow[];
}

function verifyAdminPassword(
  db: DatabaseSync,
  adminId: string,
  currentPassword: string
): { id: string; name: string } {
  const password = (currentPassword || "").trim();
  if (!password) {
    throw new MonthlyResetError("Admin password is required for this operation.", 400);
  }
  const admin = db
    .prepare("SELECT id, name, password_hash, is_active FROM admin_users WHERE id = ?")
    .get(adminId) as unknown as
    | { id: string; name: string; password_hash: string; is_active: number }
    | undefined;

  if (!admin || !admin.is_active) {
    throw new MonthlyResetError("Administrator account not found.", 404);
  }
  if (!bcrypt.compareSync(password, admin.password_hash)) {
    throw new MonthlyResetError("Incorrect administrator password.", 401);
  }
  return { id: admin.id, name: admin.name };
}

function insertSnapshotRows(
  db: DatabaseSync,
  table: string,
  rows: RawRow[],
  transformRow?: (row: RawRow) => RawRow | null
): void {
  if (!rows || rows.length === 0) return;
  for (const raw of rows) {
    const row = transformRow ? transformRow({ ...raw }) : raw;
    if (!row) continue;
    const cols = Object.keys(row);
    const placeholders = cols.map(() => "?").join(", ");
    const sql = `INSERT OR IGNORE INTO ${table} (${cols.join(", ")}) VALUES (${placeholders})`;
    const values = cols.map((c) => row[c] ?? null);
    db.prepare(sql).run(...values);
  }
}

export function listMonthlyResetBins(): MonthlyResetBinRecord[] {
  const db = getDb();
  const rows = db
    .prepare(
      `SELECT id, reset_month, summary_json, reset_by, status, restored_at, restored_by, created_at
       FROM monthly_reset_bins
       ORDER BY created_at DESC
       LIMIT 50`
    )
    .all() as unknown as {
    id: string;
    reset_month: string;
    summary_json: string;
    reset_by: string;
    status: "in_bin" | "restored";
    restored_at: string | null;
    restored_by: string | null;
    created_at: string;
  }[];

  return rows.map((r) => {
    let summary: MonthlyResetBinSummary;
    try {
      summary = JSON.parse(r.summary_json) as MonthlyResetBinSummary;
    } catch {
      summary = {
        productsZeroed: 0,
        variationsZeroed: 0,
        billingItemsZeroed: 0,
        totalStockUnitsCleared: 0,
        ordersCount: 0,
        paymentsCount: 0,
        billingDocsCount: 0,
        billingPaymentsCount: 0,
        movementsCount: 0,
        wastedCount: 0,
        expensesCount: 0,
        notificationsCount: 0,
      };
    }
    return {
      id: r.id,
      resetMonth: r.reset_month,
      summary,
      resetBy: r.reset_by,
      status: r.status,
      restoredAt: r.restored_at,
      restoredBy: r.restored_by,
      createdAt: r.created_at,
    };
  });
}

export function performMonthlyReset(input: {
  adminId: string;
  currentPassword: string;
  resetMonth?: string;
}): MonthlyResetBinRecord {
  const db = getDb();
  const admin = verifyAdminPassword(db, input.adminId, input.currentPassword);
  ensureBillingSchema(db);

  const monthStr = (input.resetMonth || new Date().toISOString().slice(0, 7)).trim();
  if (!/^\d{4}-(0[1-9]|1[0-2])$/.test(monthStr)) {
    throw new MonthlyResetError("Invalid reset month format. Expected YYYY-MM.", 400);
  }

  const now = new Date().toISOString();
  const binId = makeId("mbin");

  db.exec("BEGIN IMMEDIATE");
  try {
    const productStock = db
      .prepare("SELECT id, stock, is_available, sold_recently FROM products")
      .all() as unknown as ResetSnapshot["productStock"];
    const variationStock = db
      .prepare("SELECT id, stock FROM product_variations")
      .all() as unknown as ResetSnapshot["variationStock"];
    const billingItemStock = db
      .prepare("SELECT id, stock_qty FROM billing_items")
      .all() as unknown as ResetSnapshot["billingItemStock"];
    const partyBalances = db
      .prepare("SELECT id, current_balance FROM parties")
      .all() as unknown as ResetSnapshot["partyBalances"];

    const orders = db.prepare("SELECT * FROM orders").all() as unknown as RawRow[];
    const orderItems = db.prepare("SELECT * FROM order_items").all() as unknown as RawRow[];
    const orderStatusHistory = db
      .prepare("SELECT * FROM order_status_history")
      .all() as unknown as RawRow[];
    const payments = db.prepare("SELECT * FROM payments").all() as unknown as RawRow[];
    const paymentVerifications = db
      .prepare("SELECT * FROM payment_verifications")
      .all() as unknown as RawRow[];
    const notifications = db.prepare("SELECT * FROM notifications").all() as unknown as RawRow[];
    const expenses = db.prepare("SELECT * FROM expenses").all() as unknown as RawRow[];
    const inventoryMovements = db
      .prepare("SELECT * FROM inventory_movements")
      .all() as unknown as RawRow[];
    const wastedStock = db.prepare("SELECT * FROM wasted_stock").all() as unknown as RawRow[];
    const billingDocuments = db
      .prepare("SELECT * FROM billing_documents")
      .all() as unknown as RawRow[];
    const billingDocumentLines = db
      .prepare("SELECT * FROM billing_document_lines")
      .all() as unknown as RawRow[];
    const paymentTransactions = db
      .prepare("SELECT * FROM payment_transactions")
      .all() as unknown as RawRow[];
    const paymentAllocations = db
      .prepare("SELECT * FROM payment_allocations")
      .all() as unknown as RawRow[];
    const stockMovements = db.prepare("SELECT * FROM stock_movements").all() as unknown as RawRow[];

    const summary: MonthlyResetBinSummary = {
      productsZeroed: productStock.filter((p) => Number(p.stock) !== 0).length,
      variationsZeroed: variationStock.filter((v) => Number(v.stock) !== 0).length,
      billingItemsZeroed: billingItemStock.filter((b) => Number(b.stock_qty) !== 0).length,
      totalStockUnitsCleared: productStock.reduce((sum, p) => sum + Math.max(0, Number(p.stock || 0)), 0),
      ordersCount: orders.length,
      paymentsCount: payments.length,
      billingDocsCount: billingDocuments.length,
      billingPaymentsCount: paymentTransactions.length,
      movementsCount: inventoryMovements.length + stockMovements.length,
      wastedCount: wastedStock.length,
      expensesCount: expenses.length,
      notificationsCount: notifications.length,
    };

    const snapshot: ResetSnapshot = {
      productStock,
      variationStock,
      billingItemStock,
      partyBalances,
      orders,
      orderItems,
      orderStatusHistory,
      payments,
      paymentVerifications,
      notifications,
      expenses,
      inventoryMovements,
      wastedStock,
      billingDocuments,
      billingDocumentLines,
      paymentTransactions,
      paymentAllocations,
      stockMovements,
    };

    // Store snapshot in bin before clearing
    db.prepare(
      `INSERT INTO monthly_reset_bins (
        id, reset_month, summary_json, snapshot_json, reset_by, status, restored_at, restored_by, created_at
      ) VALUES (?, ?, ?, ?, ?, 'in_bin', NULL, NULL, ?)`
    ).run(binId, monthStr, JSON.stringify(summary), JSON.stringify(snapshot), admin.name, now);

    // 1. Clear all stock to 0 across Storefront & Billing
    db.prepare("UPDATE products SET stock = 0, is_available = 0, updated_at = ?").run(now);
    db.prepare("UPDATE product_variations SET stock = 0").run();
    db.prepare("UPDATE billing_items SET stock_qty = 0, updated_at = ?").run(now);
    db.prepare("UPDATE parties SET current_balance = opening_balance, updated_at = ?").run(now);

    // 2. Delete all transaction, movement, wastage, and shipment history
    db.prepare("DELETE FROM payment_allocations").run();
    db.prepare("DELETE FROM payment_transactions").run();
    db.prepare("DELETE FROM billing_document_lines").run();
    db.prepare("UPDATE billing_documents SET source_doc_id = NULL").run();
    db.prepare("DELETE FROM billing_documents").run();
    db.prepare("DELETE FROM stock_movements").run();

    db.prepare("DELETE FROM order_items").run();
    db.prepare("DELETE FROM order_status_history").run();
    db.prepare("DELETE FROM payments").run();
    db.prepare("DELETE FROM payment_verifications").run();
    db.prepare("DELETE FROM notifications").run();
    db.prepare("DELETE FROM expenses").run();
    db.prepare("DELETE FROM inventory_movements").run();
    db.prepare("DELETE FROM wasted_stock").run();
    db.prepare("DELETE FROM orders").run();

    db.exec("COMMIT");

    return {
      id: binId,
      resetMonth: monthStr,
      summary,
      resetBy: admin.name,
      status: "in_bin",
      restoredAt: null,
      restoredBy: null,
      createdAt: now,
    };
  } catch (err) {
    db.exec("ROLLBACK");
    throw err;
  }
}

export function restoreMonthlyResetBin(input: {
  binId: string;
  adminId: string;
  currentPassword: string;
}): MonthlyResetBinRecord {
  const db = getDb();
  const admin = verifyAdminPassword(db, input.adminId, input.currentPassword);
  ensureBillingSchema(db);

  const row = db
    .prepare(
      `SELECT id, reset_month, summary_json, snapshot_json, reset_by, status, created_at
       FROM monthly_reset_bins WHERE id = ?`
    )
    .get(input.binId) as unknown as
    | {
        id: string;
        reset_month: string;
        summary_json: string;
        snapshot_json: string;
        reset_by: string;
        status: "in_bin" | "restored";
        created_at: string;
      }
    | undefined;

  if (!row) {
    throw new MonthlyResetError("Reset bin record not found.", 404);
  }
  if (row.status === "restored") {
    throw new MonthlyResetError("This monthly reset bin has already been restored.", 409);
  }

  const snapshot = JSON.parse(row.snapshot_json) as ResetSnapshot;
  const summary = JSON.parse(row.summary_json) as MonthlyResetBinSummary;
  const now = new Date().toISOString();

  db.exec("BEGIN IMMEDIATE");
  try {
    // 1. Restore all stock levels & party balances
    const updProd = db.prepare(
      "UPDATE products SET stock = ?, is_available = ?, sold_recently = ?, updated_at = ? WHERE id = ?"
    );
    for (const p of snapshot.productStock || []) {
      updProd.run(p.stock, p.is_available, p.sold_recently, now, p.id);
    }

    const updVar = db.prepare("UPDATE product_variations SET stock = ? WHERE id = ?");
    for (const v of snapshot.variationStock || []) {
      updVar.run(v.stock, v.id);
    }

    const updBillingItem = db.prepare(
      "UPDATE billing_items SET stock_qty = ?, updated_at = ? WHERE id = ?"
    );
    for (const bi of snapshot.billingItemStock || []) {
      updBillingItem.run(bi.stock_qty, now, bi.id);
    }

    const updParty = db.prepare(
      "UPDATE parties SET current_balance = ?, updated_at = ? WHERE id = ?"
    );
    for (const party of snapshot.partyBalances || []) {
      updParty.run(party.current_balance, now, party.id);
    }

    // Lookup live parent sets for safe FK checking
    const validCustomers = new Set(
      (db.prepare("SELECT id FROM customers").all() as unknown as { id: string }[]).map((r) => r.id)
    );
    const validProducts = new Set(
      (db.prepare("SELECT id FROM products").all() as unknown as { id: string }[]).map((r) => r.id)
    );
    const validVariations = new Set(
      (db.prepare("SELECT id FROM product_variations").all() as unknown as { id: string }[]).map(
        (r) => r.id
      )
    );
    const validParties = new Set(
      (db.prepare("SELECT id FROM parties").all() as unknown as { id: string }[]).map((r) => r.id)
    );
    const validBillingItems = new Set(
      (db.prepare("SELECT id FROM billing_items").all() as unknown as { id: string }[]).map(
        (r) => r.id
      )
    );

    // 2. Restore Orders, Shipment History, Payments & Movements
    insertSnapshotRows(db, "orders", snapshot.orders, (r) => {
      if (r.customer_id && !validCustomers.has(String(r.customer_id))) {
        r.customer_id = null;
      }
      return r;
    });
    insertSnapshotRows(db, "order_items", snapshot.orderItems, (r) => {
      if (r.product_id && !validProducts.has(String(r.product_id))) r.product_id = null;
      if (r.variation_id && !validVariations.has(String(r.variation_id))) r.variation_id = null;
      return r;
    });
    insertSnapshotRows(db, "order_status_history", snapshot.orderStatusHistory);
    insertSnapshotRows(db, "payments", snapshot.payments);
    insertSnapshotRows(db, "payment_verifications", snapshot.paymentVerifications);
    insertSnapshotRows(db, "notifications", snapshot.notifications);
    insertSnapshotRows(db, "expenses", snapshot.expenses);
    insertSnapshotRows(db, "inventory_movements", snapshot.inventoryMovements, (r) => {
      if (!r.product_id || !validProducts.has(String(r.product_id))) return null;
      if (r.variation_id && !validVariations.has(String(r.variation_id))) r.variation_id = null;
      return r;
    });
    insertSnapshotRows(db, "wasted_stock", snapshot.wastedStock, (r) => {
      if (!r.product_id || !validProducts.has(String(r.product_id))) return null;
      if (r.variation_id && !validVariations.has(String(r.variation_id))) r.variation_id = null;
      return r;
    });

    // 3. Restore Billing Documents (2-pass for self-FK source_doc_id), Lines, Payments & Stock Ledger
    insertSnapshotRows(db, "billing_documents", snapshot.billingDocuments, (r) => {
      if (!r.party_id || !validParties.has(String(r.party_id))) return null;
      r.source_doc_id = null;
      return r;
    });
    const restoreSourceStmt = db.prepare(
      "UPDATE billing_documents SET source_doc_id = ? WHERE id = ?"
    );
    for (const doc of snapshot.billingDocuments || []) {
      if (doc.source_doc_id && doc.id) {
        restoreSourceStmt.run(doc.source_doc_id, doc.id);
      }
    }
    insertSnapshotRows(db, "billing_document_lines", snapshot.billingDocumentLines, (r) => {
      if (r.item_id && !validBillingItems.has(String(r.item_id))) r.item_id = null;
      return r;
    });
    insertSnapshotRows(db, "payment_transactions", snapshot.paymentTransactions, (r) => {
      if (!r.party_id || !validParties.has(String(r.party_id))) return null;
      return r;
    });
    insertSnapshotRows(db, "payment_allocations", snapshot.paymentAllocations);
    insertSnapshotRows(db, "stock_movements", snapshot.stockMovements, (r) => {
      if (!r.item_id || !validBillingItems.has(String(r.item_id))) return null;
      return r;
    });

    // 4. Mark bin record restored
    db.prepare(
      "UPDATE monthly_reset_bins SET status = 'restored', restored_at = ?, restored_by = ? WHERE id = ?"
    ).run(now, admin.name, row.id);

    db.exec("COMMIT");

    return {
      id: row.id,
      resetMonth: row.reset_month,
      summary,
      resetBy: row.reset_by,
      status: "restored",
      restoredAt: now,
      restoredBy: admin.name,
      createdAt: row.created_at,
    };
  } catch (err) {
    db.exec("ROLLBACK");
    throw err;
  }
}

export function deleteMonthlyResetBin(input: {
  binId: string;
  adminId: string;
  currentPassword: string;
}): { ok: true } {
  const db = getDb();
  verifyAdminPassword(db, input.adminId, input.currentPassword);
  const res = db.prepare("DELETE FROM monthly_reset_bins WHERE id = ?").run(input.binId);
  if (!res.changes) {
    throw new MonthlyResetError("Reset bin record not found.", 404);
  }
  return { ok: true };
}

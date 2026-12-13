import crypto from "node:crypto";
import { DatabaseSync } from "node:sqlite";
import { getDb, makeId } from "@/lib/db";
import { ensureBillingSchema, seedBillingDefaults } from "@/lib/billing/billingSchema";
import { computeBillingDocument, round2 } from "@/lib/billing/billingCalculator";
import {
  ensureMissingCatalogProductsInBilling,
  syncBillingItemMetaToCatalog,
  syncBillingStockToCatalog,
  syncNewBillingItemToCatalog,
} from "@/lib/billing/stockSync";
import type {
  AdditionalCharge,
  BillingDocument,
  BillingDocumentLine,
  BillingDocumentLineInput,
  BillingItem,
  BillingMode,
  BillingParty,
  BillingReportSummary,
  BillingStoreSettings,
  DiscountType,
  DocumentStatus,
  DocumentType,
  HsnGstSummaryRow,
  PartySnapshot,
  PartyStatementEntry,
  PaymentAllocation,
  PaymentMode,
  PaymentTransaction,
  PrintFormat,
  SaleChannel,
  StockMovement,
  StockMovementType,
  TaxType,
  TenderInput,
} from "@/types/billing";

function resolveDb(dbOverride?: DatabaseSync): DatabaseSync {
  if (dbOverride) {
    return dbOverride;
  }
  const db = getDb();
  // Ensure billing tables exist even after hot-reload when globalThis.__mboDbReady was already true
  const hasTable = db
    .prepare("SELECT name FROM sqlite_master WHERE type='table' AND name='billing_store_settings'")
    .get() as { name: string } | undefined;
  if (!hasTable) {
    ensureBillingSchema(db);
    seedBillingDefaults(db, true);
  }
  return db;
}

function genId(prefix: string): string {
  return makeId ? makeId(prefix) : `${prefix}-${crypto.randomUUID().slice(0, 12)}`;
}

const activeTxDbs = new WeakSet<DatabaseSync>();

function withTx<T>(db: DatabaseSync, fn: () => T): T {
  const isNested = activeTxDbs.has(db);
  if (isNested) {
    const sp = `sp_${crypto.randomBytes(6).toString("hex")}`;
    db.exec(`SAVEPOINT ${sp}`);
    try {
      const out = fn();
      db.exec(`RELEASE SAVEPOINT ${sp}`);
      return out;
    } catch (err) {
      try {
        db.exec(`ROLLBACK TO SAVEPOINT ${sp}`);
        db.exec(`RELEASE SAVEPOINT ${sp}`);
      } catch {
        // Ignore rollback failure
      }
      throw err;
    }
  }

  db.exec("BEGIN IMMEDIATE");
  activeTxDbs.add(db);
  try {
    const out = fn();
    db.exec("COMMIT");
    return out;
  } catch (err) {
    try {
      db.exec("ROLLBACK");
    } catch {
      // Ignore rollback error if transaction already aborted
    }
    throw err;
  } finally {
    activeTxDbs.delete(db);
  }
}

interface RawSettingsRow {
  id: string;
  business_name: string;
  tagline: string;
  address: string;
  city: string;
  state: string;
  pin_code: string;
  phone: string;
  email: string;
  gstin: string;
  upi_vpa: string;
  upi_merchant_name: string;
  logo_url: string;
  signature_url: string;
  terms_and_conditions: string;
  default_billing_mode: BillingMode;
  default_tax_type: TaxType;
  auto_round_off: number;
  allow_negative_stock: number;
  invoice_prefix: string;
  next_invoice_seq: number;
  estimate_prefix: string;
  next_estimate_seq: number;
  proforma_prefix: string;
  next_proforma_seq: number;
  challan_prefix: string;
  next_challan_seq: number;
  credit_note_prefix: string;
  next_credit_note_seq: number;
  next_payment_seq: number;
  default_print_format: PrintFormat;
  updated_at: string;
}

function mapSettings(row: RawSettingsRow): BillingStoreSettings {
  return {
    id: row.id,
    businessName: row.business_name,
    tagline: row.tagline,
    address: row.address,
    city: row.city,
    state: row.state,
    pinCode: row.pin_code,
    phone: row.phone,
    email: row.email,
    gstin: row.gstin,
    upiVpa: row.upi_vpa,
    upiMerchantName: row.upi_merchant_name,
    logoUrl: row.logo_url,
    signatureUrl: row.signature_url,
    termsAndConditions: row.terms_and_conditions,
    defaultBillingMode: row.default_billing_mode,
    defaultTaxType: row.default_tax_type,
    autoRoundOff: row.auto_round_off === 1,
    allowNegativeStock: row.allow_negative_stock === 1,
    invoicePrefix: row.invoice_prefix,
    nextInvoiceSeq: row.next_invoice_seq,
    estimatePrefix: row.estimate_prefix,
    nextEstimateSeq: row.next_estimate_seq,
    proformaPrefix: row.proforma_prefix,
    nextProformaSeq: row.next_proforma_seq,
    challanPrefix: row.challan_prefix,
    nextChallanSeq: row.next_challan_seq,
    creditNotePrefix: row.credit_note_prefix,
    nextCreditNoteSeq: row.next_credit_note_seq,
    defaultPrintFormat: row.default_print_format,
    updatedAt: row.updated_at,
  };
}

export function getBillingSettings(dbOverride?: DatabaseSync): BillingStoreSettings {
  const db = resolveDb(dbOverride);
  let row = db
    .prepare("SELECT * FROM billing_store_settings WHERE id = 'default'")
    .get() as unknown as RawSettingsRow | undefined;
  if (!row) {
    seedBillingDefaults(db, false);
    row = db
      .prepare("SELECT * FROM billing_store_settings WHERE id = 'default'")
      .get() as unknown as RawSettingsRow;
  }
  return mapSettings(row);
}

export function updateBillingSettings(
  patch: Partial<Omit<BillingStoreSettings, "id" | "updatedAt">>,
  dbOverride?: DatabaseSync
): BillingStoreSettings {
  const db = resolveDb(dbOverride);
  const current = getBillingSettings(db);
  const now = new Date().toISOString();

  db.prepare(
    `UPDATE billing_store_settings SET
      business_name = ?, tagline = ?, address = ?, city = ?, state = ?, pin_code = ?,
      phone = ?, email = ?, gstin = ?, upi_vpa = ?, upi_merchant_name = ?,
      logo_url = ?, signature_url = ?, terms_and_conditions = ?,
      default_billing_mode = ?, default_tax_type = ?, auto_round_off = ?, allow_negative_stock = ?,
      invoice_prefix = ?, next_invoice_seq = ?,
      estimate_prefix = ?, next_estimate_seq = ?,
      proforma_prefix = ?, next_proforma_seq = ?,
      challan_prefix = ?, next_challan_seq = ?,
      credit_note_prefix = ?, next_credit_note_seq = ?,
      default_print_format = ?, updated_at = ?
     WHERE id = 'default'`
  ).run(
    patch.businessName ?? current.businessName,
    patch.tagline ?? current.tagline,
    patch.address ?? current.address,
    patch.city ?? current.city,
    patch.state ?? current.state,
    patch.pinCode ?? current.pinCode,
    patch.phone ?? current.phone,
    patch.email ?? current.email,
    patch.gstin ?? current.gstin,
    patch.upiVpa ?? current.upiVpa,
    patch.upiMerchantName ?? current.upiMerchantName,
    patch.logoUrl ?? current.logoUrl,
    patch.signatureUrl ?? current.signatureUrl,
    patch.termsAndConditions ?? current.termsAndConditions,
    patch.defaultBillingMode ?? current.defaultBillingMode,
    patch.defaultTaxType ?? current.defaultTaxType,
    (patch.autoRoundOff ?? current.autoRoundOff) ? 1 : 0,
    (patch.allowNegativeStock ?? current.allowNegativeStock) ? 1 : 0,
    patch.invoicePrefix ?? current.invoicePrefix,
    Math.max(1, Number(patch.nextInvoiceSeq ?? current.nextInvoiceSeq) || 1),
    patch.estimatePrefix ?? current.estimatePrefix,
    Math.max(1, Number(patch.nextEstimateSeq ?? current.nextEstimateSeq) || 1),
    patch.proformaPrefix ?? current.proformaPrefix,
    Math.max(1, Number(patch.nextProformaSeq ?? current.nextProformaSeq) || 1),
    patch.challanPrefix ?? current.challanPrefix,
    Math.max(1, Number(patch.nextChallanSeq ?? current.nextChallanSeq) || 1),
    patch.creditNotePrefix ?? current.creditNotePrefix,
    Math.max(1, Number(patch.nextCreditNoteSeq ?? current.nextCreditNoteSeq) || 1),
    patch.defaultPrintFormat ?? current.defaultPrintFormat,
    now
  );

  return getBillingSettings(db);
}

function assignNextDocNumber(
  db: DatabaseSync,
  docType: DocumentType
): { docNumber: string; seqCol: string; nextVal: number } {
  const settings = db
    .prepare("SELECT * FROM billing_store_settings WHERE id = 'default'")
    .get() as unknown as RawSettingsRow;

  const map: Record<DocumentType, { prefix: string; seq: number; seqCol: string }> = {
    SALE_INVOICE: {
      prefix: settings.invoice_prefix,
      seq: settings.next_invoice_seq,
      seqCol: "next_invoice_seq",
    },
    ESTIMATE: {
      prefix: settings.estimate_prefix,
      seq: settings.next_estimate_seq,
      seqCol: "next_estimate_seq",
    },
    PROFORMA: {
      prefix: settings.proforma_prefix,
      seq: settings.next_proforma_seq,
      seqCol: "next_proforma_seq",
    },
    DELIVERY_CHALLAN: {
      prefix: settings.challan_prefix,
      seq: settings.next_challan_seq,
      seqCol: "next_challan_seq",
    },
    CREDIT_NOTE: {
      prefix: settings.credit_note_prefix,
      seq: settings.next_credit_note_seq,
      seqCol: "next_credit_note_seq",
    },
  };

  const cfg = map[docType];
  let seq = cfg.seq;
  let docNumber = `${cfg.prefix}${String(seq).padStart(4, "0")}`;
  // Avoid collision if prefix/seq was manually edited back
  while (db.prepare("SELECT 1 FROM billing_documents WHERE doc_number = ?").get(docNumber)) {
    seq += 1;
    docNumber = `${cfg.prefix}${String(seq).padStart(4, "0")}`;
  }
  db.prepare(`UPDATE billing_store_settings SET ${cfg.seqCol} = ? WHERE id = 'default'`).run(
    seq + 1
  );
  return { docNumber, seqCol: cfg.seqCol, nextVal: seq + 1 };
}

function assignNextReceiptNumber(db: DatabaseSync): string {
  const row = db
    .prepare("SELECT next_payment_seq FROM billing_store_settings WHERE id = 'default'")
    .get() as { next_payment_seq: number } | undefined;
  let seq = row?.next_payment_seq || 1;
  let receipt = `PAY-${String(seq).padStart(4, "0")}`;
  while (db.prepare("SELECT 1 FROM payment_transactions WHERE receipt_number = ?").get(receipt)) {
    seq += 1;
    receipt = `PAY-${String(seq).padStart(4, "0")}`;
  }
  db.prepare("UPDATE billing_store_settings SET next_payment_seq = ? WHERE id = 'default'").run(
    seq + 1
  );
  return receipt;
}

// ============================================================
// Parties (Customers / Buyers)
// ============================================================

interface RawPartyRow {
  id: string;
  name: string;
  phone: string;
  email: string;
  billing_address: string;
  shipping_address: string;
  city: string;
  state: string;
  pin_code: string;
  gstin: string;
  opening_balance: number;
  current_balance: number;
  notes: string;
  is_default_walk_in: number;
  created_at: string;
  updated_at: string;
}

function mapParty(row: RawPartyRow): BillingParty {
  return {
    id: row.id,
    name: row.name,
    phone: row.phone,
    email: row.email,
    billingAddress: row.billing_address,
    shippingAddress: row.shipping_address,
    city: row.city,
    state: row.state,
    pinCode: row.pin_code,
    gstin: row.gstin,
    openingBalance: round2(row.opening_balance),
    currentBalance: round2(row.current_balance),
    notes: row.notes,
    isDefaultWalkIn: row.is_default_walk_in === 1,
    createdAt: row.created_at,
    updatedAt: row.updated_at,
  };
}

export function listParties(search?: string, dbOverride?: DatabaseSync): BillingParty[] {
  const db = resolveDb(dbOverride);
  const q = (search || "").trim().toLowerCase();
  const rows = db
    .prepare(
      `SELECT * FROM parties
       ORDER BY is_default_walk_in DESC, current_balance DESC, name ASC`
    )
    .all() as unknown as RawPartyRow[];
  const mapped = rows.map(mapParty);
  if (!q) return mapped;
  return mapped.filter(
    (p) =>
      p.name.toLowerCase().includes(q) ||
      p.phone.toLowerCase().includes(q) ||
      p.gstin.toLowerCase().includes(q)
  );
}

export function getPartyById(id: string, dbOverride?: DatabaseSync): BillingParty | null {
  const db = resolveDb(dbOverride);
  const row = db.prepare("SELECT * FROM parties WHERE id = ?").get(id) as RawPartyRow | undefined;
  return row ? mapParty(row) : null;
}

export function createParty(
  input: {
    name: string;
    phone?: string;
    email?: string;
    billingAddress?: string;
    shippingAddress?: string;
    city?: string;
    state?: string;
    pinCode?: string;
    gstin?: string;
    openingBalance?: number;
    notes?: string;
  },
  dbOverride?: DatabaseSync
): BillingParty {
  const db = resolveDb(dbOverride);
  const name = (input.name || "").trim();
  if (!name) throw new Error("Party name is required.");

  const now = new Date().toISOString();
  const id = genId("party");
  const opening = round2(Number(input.openingBalance) || 0);

  db.prepare(
    `INSERT INTO parties (
      id, name, phone, email, billing_address, shipping_address, city, state, pin_code,
      gstin, opening_balance, current_balance, notes, is_default_walk_in, created_at, updated_at
    ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 0, ?, ?)`
  ).run(
    id,
    name,
    (input.phone || "").trim(),
    (input.email || "").trim(),
    (input.billingAddress || "").trim(),
    (input.shippingAddress || input.billingAddress || "").trim(),
    (input.city || "").trim(),
    (input.state || "West Bengal").trim(),
    (input.pinCode || "").trim(),
    (input.gstin || "").trim().toUpperCase(),
    opening,
    opening,
    (input.notes || "").trim(),
    now,
    now
  );

  return getPartyById(id, db)!;
}

export function updateParty(
  id: string,
  patch: Partial<{
    name: string;
    phone: string;
    email: string;
    billingAddress: string;
    shippingAddress: string;
    city: string;
    state: string;
    pinCode: string;
    gstin: string;
    openingBalance: number;
    notes: string;
  }>,
  dbOverride?: DatabaseSync
): BillingParty {
  const db = resolveDb(dbOverride);
  const existing = getPartyById(id, db);
  if (!existing) throw new Error("Party not found.");

  const now = new Date().toISOString();
  const nextOpening =
    patch.openingBalance !== undefined
      ? round2(Number(patch.openingBalance) || 0)
      : existing.openingBalance;
  const openingDelta = round2(nextOpening - existing.openingBalance);
  const nextCurrent = round2(existing.currentBalance + openingDelta);

  db.prepare(
    `UPDATE parties SET
      name = ?, phone = ?, email = ?, billing_address = ?, shipping_address = ?,
      city = ?, state = ?, pin_code = ?, gstin = ?,
      opening_balance = ?, current_balance = ?, notes = ?, updated_at = ?
     WHERE id = ?`
  ).run(
    (patch.name ?? existing.name).trim(),
    (patch.phone ?? existing.phone).trim(),
    (patch.email ?? existing.email).trim(),
    (patch.billingAddress ?? existing.billingAddress).trim(),
    (patch.shippingAddress ?? existing.shippingAddress).trim(),
    (patch.city ?? existing.city).trim(),
    (patch.state ?? existing.state).trim(),
    (patch.pinCode ?? existing.pinCode).trim(),
    (patch.gstin ?? existing.gstin).trim().toUpperCase(),
    nextOpening,
    nextCurrent,
    (patch.notes ?? existing.notes).trim(),
    now,
    id
  );

  return getPartyById(id, db)!;
}

export function getPartyWithStatement(
  partyId: string,
  dbOverride?: DatabaseSync
): {
  party: BillingParty;
  statement: PartyStatementEntry[];
  openInvoices: BillingDocument[];
} {
  const db = resolveDb(dbOverride);
  const party = getPartyById(partyId, db);
  if (!party) throw new Error("Party not found.");

  const docs = listBillingDocuments({ partyId }, db);
  const payments = listPaymentTransactions({ partyId }, db);

  const rawEntries: Omit<PartyStatementEntry, "runningBalance">[] = [];

  if (party.openingBalance !== 0) {
    rawEntries.push({
      id: `open-${party.id}`,
      date: party.createdAt,
      type: "OPENING",
      referenceNo: "OPENING",
      description: "Opening Balance",
      debit: party.openingBalance > 0 ? party.openingBalance : 0,
      credit: party.openingBalance < 0 ? Math.abs(party.openingBalance) : 0,
    });
  }

  for (const d of docs) {
    if (d.status === "CANCELLED") continue;
    if (d.docType === "SALE_INVOICE") {
      rawEntries.push({
        id: `doc-${d.id}`,
        date: d.docDate,
        type: "INVOICE",
        referenceNo: d.docNumber,
        description: `Sale Invoice (${d.status})`,
        debit: d.grandTotal,
        credit: 0,
        documentId: d.id,
      });
    } else if (d.docType === "CREDIT_NOTE") {
      rawEntries.push({
        id: `doc-${d.id}`,
        date: d.docDate,
        type: "CREDIT_NOTE",
        referenceNo: d.docNumber,
        description: `Sales Return / Credit Note`,
        debit: 0,
        credit: d.grandTotal,
        documentId: d.id,
      });
    }
  }

  for (const p of payments) {
    rawEntries.push({
      id: `pay-${p.id}`,
      date: p.paymentDate,
      type: "PAYMENT_IN",
      referenceNo: p.receiptNumber,
      description: `Payment Received (${p.mode}${p.referenceNo ? ` · Ref: ${p.referenceNo}` : ""})`,
      debit: p.amount < 0 ? Math.abs(p.amount) : 0,
      credit: p.amount >= 0 ? p.amount : 0,
    });
  }

  rawEntries.sort((a, b) => a.date.localeCompare(b.date));

  let running = 0;
  const statement: PartyStatementEntry[] = rawEntries.map((entry) => {
    running = round2(running + entry.debit - entry.credit);
    return { ...entry, runningBalance: running };
  });

  const openInvoices = docs.filter(
    (d) =>
      d.docType === "SALE_INVOICE" &&
      (d.status === "UNPAID" || d.status === "PARTIAL") &&
      d.balanceDue > 0
  );

  return { party, statement, openInvoices };
}

// ============================================================
// Items & Stock Movements
// ============================================================

interface RawItemRow {
  id: string;
  name: string;
  sku: string;
  barcode: string;
  hsn_sac: string;
  category: string;
  base_unit: string;
  secondary_unit: string | null;
  conversion_factor: number;
  sale_price: number;
  secondary_sale_price: number | null;
  tax_type: TaxType;
  gst_rate: 0 | 5 | 12 | 18 | 28;
  track_stock: number;
  stock_qty: number;
  low_stock_threshold: number;
  batch_no: string | null;
  expiry_date: string | null;
  is_active: number;
  created_at: string;
  updated_at: string;
}

function mapItem(row: RawItemRow): BillingItem {
  return {
    id: row.id,
    name: row.name,
    sku: row.sku,
    barcode: row.barcode,
    hsnSac: row.hsn_sac,
    category: row.category,
    baseUnit: row.base_unit,
    secondaryUnit: row.secondary_unit,
    conversionFactor: Number(row.conversion_factor) || 1,
    salePrice: round2(row.sale_price),
    secondarySalePrice:
      row.secondary_sale_price !== null ? round2(row.secondary_sale_price) : null,
    taxType: row.tax_type,
    gstRate: row.gst_rate,
    trackStock: row.track_stock === 1,
    stockQty: round2(row.stock_qty),
    lowStockThreshold: round2(row.low_stock_threshold),
    batchNo: row.batch_no,
    expiryDate: row.expiry_date,
    isActive: row.is_active === 1,
    createdAt: row.created_at,
    updatedAt: row.updated_at,
  };
}

export function listBillingItems(
  opts?: { search?: string; category?: string; activeOnly?: boolean },
  dbOverride?: DatabaseSync
): BillingItem[] {
  const db = resolveDb(dbOverride);
  ensureMissingCatalogProductsInBilling(db);
  const rows = db
    .prepare("SELECT * FROM billing_items ORDER BY name ASC")
    .all() as unknown as RawItemRow[];
  let items = rows.map(mapItem);
  if (opts?.activeOnly) {
    items = items.filter((i) => i.isActive);
  }
  if (opts?.category && opts.category !== "all") {
    items = items.filter((i) => i.category === opts.category);
  }
  if (opts?.search?.trim()) {
    const q = opts.search.trim().toLowerCase();
    items = items.filter(
      (i) =>
        i.name.toLowerCase().includes(q) ||
        i.sku.toLowerCase().includes(q) ||
        i.barcode.toLowerCase().includes(q) ||
        i.hsnSac.toLowerCase().includes(q)
    );
  }
  return items;
}

export function getBillingItemById(id: string, dbOverride?: DatabaseSync): BillingItem | null {
  const db = resolveDb(dbOverride);
  const row = db
    .prepare("SELECT * FROM billing_items WHERE id = ?")
    .get(id) as RawItemRow | undefined;
  return row ? mapItem(row) : null;
}

export function createBillingItem(
  input: {
    name: string;
    sku?: string;
    barcode?: string;
    hsnSac?: string;
    category?: string;
    baseUnit?: string;
    secondaryUnit?: string | null;
    conversionFactor?: number;
    salePrice: number;
    secondarySalePrice?: number | null;
    taxType?: TaxType;
    gstRate?: 0 | 5 | 12 | 18 | 28;
    trackStock?: boolean;
    stockQty?: number;
    lowStockThreshold?: number;
    batchNo?: string | null;
    expiryDate?: string | null;
    isActive?: boolean;
  },
  dbOverride?: DatabaseSync
): BillingItem {
  const db = resolveDb(dbOverride);
  const name = (input.name || "").trim();
  if (!name) throw new Error("Item name is required.");

  const id = genId("bitem");
  const now = new Date().toISOString();
  const sku = (input.sku || `SKU-${id.slice(-6).toUpperCase()}`).trim();
  const barcode = (input.barcode || `890${Math.floor(100000 + Math.random() * 899999)}`).trim();
  const initialStock = round2(Number(input.stockQty) || 0);
  const trackStock = input.trackStock ?? true;

  withTx(db, () => {
    db.prepare(
      `INSERT INTO billing_items (
        id, name, sku, barcode, hsn_sac, category, base_unit, secondary_unit,
        conversion_factor, sale_price, secondary_sale_price, tax_type, gst_rate,
        track_stock, stock_qty, low_stock_threshold, batch_no, expiry_date, is_active, created_at, updated_at
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`
    ).run(
      id,
      name,
      sku,
      barcode,
      (input.hsnSac || "").trim(),
      (input.category || "General").trim(),
      (input.baseUnit || "PCS").trim().toUpperCase(),
      input.secondaryUnit ? input.secondaryUnit.trim().toUpperCase() : null,
      Math.max(0.0001, Number(input.conversionFactor) || 1),
      round2(Number(input.salePrice) || 0),
      input.secondarySalePrice !== undefined && input.secondarySalePrice !== null
        ? round2(Number(input.secondarySalePrice) || 0)
        : null,
      input.taxType === "INCLUSIVE" ? "INCLUSIVE" : "EXCLUSIVE",
      [0, 5, 12, 18, 28].includes(Number(input.gstRate)) ? Number(input.gstRate) : 0,
      trackStock ? 1 : 0,
      initialStock,
      Math.max(0, round2(Number(input.lowStockThreshold ?? 5))),
      input.batchNo || null,
      input.expiryDate || null,
      (input.isActive ?? true) ? 1 : 0,
      now,
      now
    );

    if (trackStock && initialStock !== 0) {
      db.prepare(
        `INSERT INTO stock_movements (id, item_id, document_id, movement_type, qty_delta, balance_after, note, created_at)
         VALUES (?, ?, NULL, 'MANUAL_ADJUSTMENT', ?, ?, 'Opening Stock', ?)`
      ).run(genId("smov"), id, initialStock, initialStock, now);
    }

    syncNewBillingItemToCatalog(db, {
      id,
      name,
      sku,
      category: (input.category || "General").trim(),
      baseUnit: (input.baseUnit || "PCS").trim().toUpperCase(),
      salePrice: round2(Number(input.salePrice) || 0),
      trackStock,
      stockQty: initialStock,
    });
  });

  return getBillingItemById(id, db)!;
}

export function updateBillingItem(
  id: string,
  patch: Partial<{
    name: string;
    sku: string;
    barcode: string;
    hsnSac: string;
    category: string;
    baseUnit: string;
    secondaryUnit: string | null;
    conversionFactor: number;
    salePrice: number;
    secondarySalePrice: number | null;
    taxType: TaxType;
    gstRate: 0 | 5 | 12 | 18 | 28;
    trackStock: boolean;
    lowStockThreshold: number;
    batchNo: string | null;
    expiryDate: string | null;
    isActive: boolean;
  }>,
  dbOverride?: DatabaseSync
): BillingItem {
  const db = resolveDb(dbOverride);
  const cur = getBillingItemById(id, db);
  if (!cur) throw new Error("Billing item not found.");

  const now = new Date().toISOString();
  db.prepare(
    `UPDATE billing_items SET
      name = ?, sku = ?, barcode = ?, hsn_sac = ?, category = ?,
      base_unit = ?, secondary_unit = ?, conversion_factor = ?,
      sale_price = ?, secondary_sale_price = ?, tax_type = ?, gst_rate = ?,
      track_stock = ?, low_stock_threshold = ?, batch_no = ?, expiry_date = ?,
      is_active = ?, updated_at = ?
     WHERE id = ?`
  ).run(
    (patch.name ?? cur.name).trim(),
    (patch.sku ?? cur.sku).trim(),
    (patch.barcode ?? cur.barcode).trim(),
    (patch.hsnSac ?? cur.hsnSac).trim(),
    (patch.category ?? cur.category).trim(),
    (patch.baseUnit ?? cur.baseUnit).trim().toUpperCase(),
    patch.secondaryUnit !== undefined
      ? patch.secondaryUnit
        ? patch.secondaryUnit.trim().toUpperCase()
        : null
      : cur.secondaryUnit,
    Math.max(0.0001, Number(patch.conversionFactor ?? cur.conversionFactor) || 1),
    round2(Number(patch.salePrice ?? cur.salePrice) || 0),
    patch.secondarySalePrice !== undefined
      ? patch.secondarySalePrice !== null
        ? round2(Number(patch.secondarySalePrice) || 0)
        : null
      : cur.secondarySalePrice,
    patch.taxType ?? cur.taxType,
    [0, 5, 12, 18, 28].includes(Number(patch.gstRate ?? cur.gstRate))
      ? Number(patch.gstRate ?? cur.gstRate)
      : cur.gstRate,
    (patch.trackStock ?? cur.trackStock) ? 1 : 0,
    Math.max(0, round2(Number(patch.lowStockThreshold ?? cur.lowStockThreshold))),
    patch.batchNo !== undefined ? patch.batchNo : cur.batchNo,
    patch.expiryDate !== undefined ? patch.expiryDate : cur.expiryDate,
    (patch.isActive ?? cur.isActive) ? 1 : 0,
    now,
    id
  );

  syncBillingItemMetaToCatalog(db, id, {
    name: (patch.name ?? cur.name).trim(),
    sku: (patch.sku ?? cur.sku).trim(),
    salePrice: round2(Number(patch.salePrice ?? cur.salePrice) || 0),
    isActive: patch.isActive ?? cur.isActive,
  });

  return getBillingItemById(id, db)!;
}

export function adjustBillingItemStock(
  itemId: string,
  input: { qtyDelta: number; note?: string },
  dbOverride?: DatabaseSync
): BillingItem {
  const db = resolveDb(dbOverride);
  const delta = round2(Number(input.qtyDelta) || 0);
  if (delta === 0) throw new Error("Adjustment quantity delta must be non-zero.");

  withTx(db, () => {
    const item = getBillingItemById(itemId, db);
    if (!item) throw new Error("Billing item not found.");
    const settings = getBillingSettings(db);
    const nextBalance = round2(item.stockQty + delta);
    if (!settings.allowNegativeStock && nextBalance < 0) {
      throw new Error(
        `Insufficient stock for "${item.name}". Current: ${item.stockQty} ${item.baseUnit}.`
      );
    }
    const now = new Date().toISOString();
    db.prepare("UPDATE billing_items SET stock_qty = ?, updated_at = ? WHERE id = ?").run(
      nextBalance,
      now,
      itemId
    );
    const noteText = (
      input.note || (delta > 0 ? "Manual Stock Add" : "Manual Stock Reduction")
    ).trim();
    db.prepare(
      `INSERT INTO stock_movements (id, item_id, document_id, movement_type, qty_delta, balance_after, note, created_at)
       VALUES (?, ?, NULL, 'MANUAL_ADJUSTMENT', ?, ?, ?, ?)`
    ).run(
      genId("smov"),
      itemId,
      delta,
      nextBalance,
      noteText,
      now
    );

    syncBillingStockToCatalog(db, itemId, nextBalance, noteText, null, "Billing / Stock Adjust");
  });

  return getBillingItemById(itemId, db)!;
}

export function listStockMovements(
  itemId?: string,
  limit = 100,
  dbOverride?: DatabaseSync
): StockMovement[] {
  const db = resolveDb(dbOverride);
  const sql = itemId
    ? `SELECT m.id, m.item_id as itemId, i.name as itemName, m.document_id as documentId,
              d.doc_number as docNumber, m.movement_type as movementType, m.qty_delta as qtyDelta,
              m.balance_after as balanceAfter, m.note, m.created_at as createdAt
       FROM stock_movements m
       LEFT JOIN billing_items i ON i.id = m.item_id
       LEFT JOIN billing_documents d ON d.id = m.document_id
       WHERE m.item_id = ?
       ORDER BY m.created_at DESC, m.rowid DESC
       LIMIT ?`
    : `SELECT m.id, m.item_id as itemId, i.name as itemName, m.document_id as documentId,
              d.doc_number as docNumber, m.movement_type as movementType, m.qty_delta as qtyDelta,
              m.balance_after as balanceAfter, m.note, m.created_at as createdAt
       FROM stock_movements m
       LEFT JOIN billing_items i ON i.id = m.item_id
       LEFT JOIN billing_documents d ON d.id = m.document_id
       ORDER BY m.created_at DESC, m.rowid DESC
       LIMIT ?`;

  const rows = itemId ? db.prepare(sql).all(itemId, limit) : db.prepare(sql).all(limit);
  return rows as unknown as StockMovement[];
}

// ============================================================
// Documents State Machine (Invoices, Quotes, Challans, Returns)
// ============================================================

interface RawDocRow {
  id: string;
  doc_type: DocumentType;
  doc_number: string;
  doc_date: string;
  due_date: string | null;
  party_id: string;
  party_snapshot: string;
  place_of_supply_state: string;
  billing_mode: BillingMode;
  sale_channel: SaleChannel;
  additional_charges: string;
  bill_discount_type: DiscountType;
  bill_discount_value: number;
  items_sub_total: number;
  taxable_total: number;
  cgst_total: number;
  sgst_total: number;
  igst_total: number;
  total_tax: number;
  additional_charges_total: number;
  bill_discount_amount: number;
  round_off: number;
  grand_total: number;
  paid_amount: number;
  balance_due: number;
  status: DocumentStatus;
  source_doc_id: string | null;
  notes: string;
  terms: string;
  created_at: string;
  updated_at: string;
}

interface RawLineRow {
  id: string;
  document_id: string;
  item_id: string | null;
  item_name: string;
  hsn_sac: string;
  batch_no: string | null;
  qty: number;
  unit: string;
  unit_conversion_factor: number;
  base_qty: number;
  unit_rate: number;
  tax_type: TaxType;
  discount_type: DiscountType;
  discount_value: number;
  discount_amount: number;
  gst_rate: number;
  taxable_value: number;
  cgst_amount: number;
  sgst_amount: number;
  igst_amount: number;
  line_total: number;
}

function mapDocLine(r: RawLineRow): BillingDocumentLine {
  return {
    id: r.id,
    documentId: r.document_id,
    itemId: r.item_id,
    itemName: r.item_name,
    hsnSac: r.hsn_sac,
    batchNo: r.batch_no,
    qty: r.qty,
    unit: r.unit,
    unitConversionFactor: r.unit_conversion_factor,
    baseQty: r.base_qty,
    unitRate: r.unit_rate,
    taxType: r.tax_type,
    discountType: r.discount_type,
    discountValue: r.discount_value,
    discountAmount: r.discount_amount,
    gstRate: r.gst_rate,
    taxableValue: r.taxable_value,
    cgstAmount: r.cgst_amount,
    sgstAmount: r.sgst_amount,
    igstAmount: r.igst_amount,
    lineTotal: r.line_total,
  };
}

function hydrateDocument(db: DatabaseSync, row: RawDocRow): BillingDocument {
  const lineRows = db
    .prepare("SELECT * FROM billing_document_lines WHERE document_id = ?")
    .all(row.id) as unknown as RawLineRow[];

  let partySnapshot: PartySnapshot;
  try {
    partySnapshot = JSON.parse(row.party_snapshot) as PartySnapshot;
  } catch {
    partySnapshot = {
      id: row.party_id,
      name: "Walk-in Customer",
      phone: "",
      email: "",
      billingAddress: "",
      shippingAddress: "",
      city: "",
      state: "",
      pinCode: "",
      gstin: "",
    };
  }

  let additionalCharges: AdditionalCharge[] = [];
  try {
    additionalCharges = JSON.parse(row.additional_charges) as AdditionalCharge[];
  } catch {
    additionalCharges = [];
  }

  return {
    id: row.id,
    docType: row.doc_type,
    docNumber: row.doc_number,
    docDate: row.doc_date,
    dueDate: row.due_date,
    partyId: row.party_id,
    partySnapshot,
    placeOfSupplyState: row.place_of_supply_state,
    billingMode: row.billing_mode,
    saleChannel: row.sale_channel,
    additionalCharges,
    billDiscountType: row.bill_discount_type,
    billDiscountValue: round2(row.bill_discount_value),
    itemsSubTotal: round2(row.items_sub_total),
    taxableTotal: round2(row.taxable_total),
    cgstTotal: round2(row.cgst_total),
    sgstTotal: round2(row.sgst_total),
    igstTotal: round2(row.igst_total),
    totalTax: round2(row.total_tax),
    additionalChargesTotal: round2(row.additional_charges_total),
    billDiscountAmount: round2(row.bill_discount_amount),
    roundOff: round2(row.round_off),
    grandTotal: round2(row.grand_total),
    paidAmount: round2(row.paid_amount),
    balanceDue: round2(row.balance_due),
    status: row.status,
    sourceDocId: row.source_doc_id,
    notes: row.notes,
    terms: row.terms,
    lines: lineRows.map(mapDocLine),
    createdAt: row.created_at,
    updatedAt: row.updated_at,
  };
}

export function getBillingDocument(id: string, dbOverride?: DatabaseSync): BillingDocument | null {
  const db = resolveDb(dbOverride);
  const row = db
    .prepare("SELECT * FROM billing_documents WHERE id = ?")
    .get(id) as RawDocRow | undefined;
  return row ? hydrateDocument(db, row) : null;
}

export function listBillingDocuments(
  filters?: {
    search?: string;
    docType?: string;
    status?: string;
    partyId?: string;
    fromDate?: string;
    toDate?: string;
  },
  dbOverride?: DatabaseSync
): BillingDocument[] {
  const db = resolveDb(dbOverride);
  const rows = db
    .prepare("SELECT * FROM billing_documents ORDER BY doc_date DESC, created_at DESC")
    .all() as unknown as RawDocRow[];
  let docs = rows.map((r) => hydrateDocument(db, r));

  if (filters?.partyId) {
    docs = docs.filter((d) => d.partyId === filters.partyId);
  }
  if (filters?.docType && filters.docType !== "ALL") {
    const types = filters.docType.split(",");
    docs = docs.filter((d) => types.includes(d.docType));
  }
  if (filters?.status && filters.status !== "ALL") {
    docs = docs.filter((d) => d.status === filters.status);
  }
  if (filters?.fromDate) {
    const fromIso = filters.fromDate.slice(0, 10);
    docs = docs.filter((d) => d.docDate.slice(0, 10) >= fromIso);
  }
  if (filters?.toDate) {
    const toIso = filters.toDate.slice(0, 10);
    docs = docs.filter((d) => d.docDate.slice(0, 10) <= toIso);
  }
  if (filters?.search?.trim()) {
    const q = filters.search.trim().toLowerCase();
    docs = docs.filter(
      (d) =>
        d.docNumber.toLowerCase().includes(q) ||
        d.partySnapshot.name.toLowerCase().includes(q) ||
        d.partySnapshot.phone.toLowerCase().includes(q)
    );
  }
  return docs;
}

export interface CreateBillingDocumentInput {
  docType: DocumentType;
  docDate?: string;
  dueDate?: string | null;
  partyId?: string;
  placeOfSupplyState?: string;
  billingMode?: BillingMode;
  saleChannel?: SaleChannel;
  lines: BillingDocumentLineInput[];
  additionalCharges?: AdditionalCharge[];
  billDiscountType?: DiscountType;
  billDiscountValue?: number;
  tenders?: TenderInput[];
  sourceDocId?: string | null;
  notes?: string;
  terms?: string;
}

function applyStockMovementForLine(
  db: DatabaseSync,
  itemId: string,
  documentId: string,
  docNumber: string,
  movementType: StockMovementType,
  qtyDelta: number,
  allowNegativeStock: boolean,
  note: string,
  now: string
) {
  const item = db
    .prepare("SELECT * FROM billing_items WHERE id = ?")
    .get(itemId) as RawItemRow | undefined;
  if (!item || item.track_stock !== 1) return;

  const nextQty = round2(item.stock_qty + qtyDelta);
  if (!allowNegativeStock && nextQty < 0) {
    throw new Error(
      `Insufficient stock for "${item.name}". Available: ${item.stock_qty} ${item.base_unit}, Required: ${Math.abs(qtyDelta)} ${item.base_unit}.`
    );
  }
  db.prepare("UPDATE billing_items SET stock_qty = ?, updated_at = ? WHERE id = ?").run(
    nextQty,
    now,
    itemId
  );
  db.prepare(
    `INSERT INTO stock_movements (id, item_id, document_id, movement_type, qty_delta, balance_after, note, created_at)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?)`
  ).run(genId("smov"), itemId, documentId, movementType, qtyDelta, nextQty, `${note} (${docNumber})`, now);

  syncBillingStockToCatalog(db, itemId, nextQty, note, docNumber, "Billing / POS");
}

function validateCreditNoteReturnLimits(
  db: DatabaseSync,
  sourceDocId: string,
  incomingLines: { itemId: string | null; itemName: string; baseQty: number }[]
) {
  const src = getBillingDocument(sourceDocId, db);
  if (!src || src.docType !== "SALE_INVOICE") {
    throw new Error("Source invoice for Credit Note not found.");
  }
  if (src.status === "CANCELLED") {
    throw new Error("Cannot create a Credit Note against a cancelled invoice.");
  }

  // Existing non-cancelled credit notes on this source invoice
  const priorReturns = db
    .prepare(
      `SELECT l.item_id, l.item_name, SUM(l.base_qty) as returned_qty
       FROM billing_document_lines l
       JOIN billing_documents d ON d.id = l.document_id
       WHERE d.source_doc_id = ? AND d.doc_type = 'CREDIT_NOTE' AND d.status != 'CANCELLED'
       GROUP BY l.item_id, l.item_name`
    )
    .all(sourceDocId) as { item_id: string | null; item_name: string; returned_qty: number }[];

  for (const line of incomingLines) {
    const billed = src.lines
      .filter((sl) =>
        line.itemId ? sl.itemId === line.itemId : sl.itemName.toLowerCase() === line.itemName.toLowerCase()
      )
      .reduce((s, sl) => round2(s + sl.baseQty), 0);

    if (billed <= 0) {
      throw new Error(`Item "${line.itemName}" was not billed on ${src.docNumber}.`);
    }

    const alreadyReturned = priorReturns
      .filter((pr) =>
        line.itemId ? pr.item_id === line.itemId : pr.item_name.toLowerCase() === line.itemName.toLowerCase()
      )
      .reduce((s, pr) => round2(s + pr.returned_qty), 0);

    const maxReturnable = round2(billed - alreadyReturned);
    if (line.baseQty > maxReturnable) {
      throw new Error(
        `Return quantity (${line.baseQty}) exceeds remaining returnable quantity (${maxReturnable}) for "${line.itemName}".`
      );
    }
  }
}

export function createBillingDocument(
  input: CreateBillingDocumentInput,
  dbOverride?: DatabaseSync
): BillingDocument {
  const db = resolveDb(dbOverride);
  if (!Array.isArray(input.lines) || input.lines.length === 0) {
    throw new Error("At least one billing line item is required.");
  }

  return withTx(db, () => {
    const settings = getBillingSettings(db);
    const now = new Date().toISOString();
    const docDate = input.docDate || now;

    // Resolve party (fall back to Walk-in customer)
    let party: BillingParty | null = input.partyId ? getPartyById(input.partyId, db) : null;
    if (!party) {
      const walkInRow = db
        .prepare("SELECT * FROM parties WHERE is_default_walk_in = 1 LIMIT 1")
        .get() as RawPartyRow | undefined;
      if (!walkInRow) throw new Error("Selected party not found.");
      party = mapParty(walkInRow);
    }

    const partySnapshot: PartySnapshot = {
      id: party.id,
      name: party.name,
      phone: party.phone,
      email: party.email,
      billingAddress: party.billingAddress,
      shippingAddress: party.shippingAddress,
      city: party.city,
      state: party.state,
      pinCode: party.pinCode,
      gstin: party.gstin,
    };

    const billingMode: BillingMode = input.billingMode || settings.defaultBillingMode;
    const placeOfSupplyState = (input.placeOfSupplyState || party.state || settings.state).trim();
    const tenders = (input.tenders || []).filter((t) => Number(t.amount) > 0);

    const calc = computeBillingDocument({
      docType: input.docType,
      billingMode,
      placeOfSupplyState,
      storeState: settings.state,
      autoRoundOff: settings.autoRoundOff,
      lines: input.lines,
      additionalCharges: input.additionalCharges || [],
      billDiscountType: input.billDiscountType || "FLAT",
      billDiscountValue: Number(input.billDiscountValue) || 0,
      tenders,
    });

    if (input.docType === "CREDIT_NOTE" && input.sourceDocId) {
      validateCreditNoteReturnLimits(db, input.sourceDocId, calc.lines);
    }

    const { docNumber } = assignNextDocNumber(db, input.docType);
    const docId = genId("bdoc");

    db.prepare(
      `INSERT INTO billing_documents (
        id, doc_type, doc_number, doc_date, due_date, party_id, party_snapshot,
        place_of_supply_state, billing_mode, sale_channel, additional_charges,
        bill_discount_type, bill_discount_value, items_sub_total, taxable_total,
        cgst_total, sgst_total, igst_total, total_tax, additional_charges_total,
        bill_discount_amount, round_off, grand_total, paid_amount, balance_due,
        status, source_doc_id, notes, terms, created_at, updated_at
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`
    ).run(
      docId,
      input.docType,
      docNumber,
      docDate,
      input.dueDate || null,
      party.id,
      JSON.stringify(partySnapshot),
      placeOfSupplyState,
      billingMode,
      input.saleChannel || "POS",
      JSON.stringify(calc.additionalCharges),
      input.billDiscountType || "FLAT",
      round2(Number(input.billDiscountValue) || 0),
      calc.itemsSubTotal,
      calc.taxableTotal,
      calc.cgstTotal,
      calc.sgstTotal,
      calc.igstTotal,
      calc.totalTax,
      calc.additionalChargesTotal,
      calc.billDiscountAmount,
      calc.roundOff,
      calc.grandTotal,
      calc.paidAmount,
      calc.balanceDue,
      calc.status,
      input.sourceDocId || null,
      (input.notes || "").trim(),
      (input.terms ?? settings.termsAndConditions).trim(),
      now,
      now
    );

    const insertLine = db.prepare(
      `INSERT INTO billing_document_lines (
        id, document_id, item_id, item_name, hsn_sac, batch_no, qty, unit,
        unit_conversion_factor, base_qty, unit_rate, tax_type, discount_type,
        discount_value, discount_amount, gst_rate, taxable_value,
        cgst_amount, sgst_amount, igst_amount, line_total
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`
    );

    for (const line of calc.lines) {
      insertLine.run(
        genId("bline"),
        docId,
        line.itemId,
        line.itemName,
        line.hsnSac,
        line.batchNo,
        line.qty,
        line.unit,
        line.unitConversionFactor,
        line.baseQty,
        line.unitRate,
        line.taxType,
        line.discountType,
        line.discountValue,
        line.discountAmount,
        line.gstRate,
        line.taxableValue,
        line.cgstAmount,
        line.sgstAmount,
        line.igstAmount,
        line.lineTotal
      );

      if (line.itemId) {
        if (input.docType === "SALE_INVOICE") {
          applyStockMovementForLine(
            db,
            line.itemId,
            docId,
            docNumber,
            "SALE",
            -line.baseQty,
            settings.allowNegativeStock,
            "Sale Invoice",
            now
          );
        } else if (input.docType === "CREDIT_NOTE") {
          applyStockMovementForLine(
            db,
            line.itemId,
            docId,
            docNumber,
            "CREDIT_NOTE_RETURN",
            line.baseQty,
            true,
            "Credit Note Return",
            now
          );
        }
      }
    }

    // Create split-tender payment records & update party receivable balance for SALE_INVOICE
    if (input.docType === "SALE_INVOICE") {
      let remainingToAllocate = calc.grandTotal;
      for (const tender of tenders) {
        const payAmt = round2(Math.min(remainingToAllocate, Number(tender.amount) || 0));
        if (payAmt <= 0) continue;
        remainingToAllocate = round2(remainingToAllocate - payAmt);

        const payId = genId("paytx");
        const receiptNumber = assignNextReceiptNumber(db);
        db.prepare(
          `INSERT INTO payment_transactions (
            id, receipt_number, party_id, payment_date, amount, mode, reference_no, notes, created_at
          ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)`
        ).run(
          payId,
          receiptNumber,
          party.id,
          docDate,
          payAmt,
          tender.mode,
          (tender.referenceNo || "").trim(),
          (tender.notes || `Instant settlement on ${docNumber}`).trim(),
          now
        );
        db.prepare(
          `INSERT INTO payment_allocations (id, payment_id, document_id, allocated_amount)
           VALUES (?, ?, ?, ?)`
        ).run(genId("palloc"), payId, docId, payAmt);
      }

      if (calc.balanceDue !== 0) {
        db.prepare(
          "UPDATE parties SET current_balance = ?, updated_at = ? WHERE id = ?"
        ).run(round2(party.currentBalance + calc.balanceDue), now, party.id);
      }
    } else if (input.docType === "CREDIT_NOTE") {
      // Credit Note reduces party receivable balance by grandTotal (unless immediate cash/UPI refund payout was recorded)
      const cashRefundedNow = round2(tenders.reduce((s, t) => s + Number(t.amount || 0), 0));
      for (const tender of tenders) {
        const amt = round2(Number(tender.amount) || 0);
        if (amt <= 0) continue;
        const payId = genId("paytx");
        const receiptNumber = assignNextReceiptNumber(db);
        db.prepare(
          `INSERT INTO payment_transactions (
            id, receipt_number, party_id, payment_date, amount, mode, reference_no, notes, created_at
          ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)`
        ).run(
          payId,
          receiptNumber,
          party.id,
          docDate,
          -amt,
          tender.mode,
          (tender.referenceNo || "").trim(),
          `Refund payout on ${docNumber}`,
          now
        );
      }

      const ledgerReduction = round2(calc.grandTotal - Math.min(calc.grandTotal, cashRefundedNow));
      if (ledgerReduction > 0) {
        db.prepare(
          "UPDATE parties SET current_balance = ?, updated_at = ? WHERE id = ?"
        ).run(round2(party.currentBalance - ledgerReduction), now, party.id);

        // If linked to an unpaid/partial source invoice, apply credit reduction to its balance_due
        if (input.sourceDocId) {
          const src = db
            .prepare("SELECT * FROM billing_documents WHERE id = ?")
            .get(input.sourceDocId) as RawDocRow | undefined;
          if (src && src.doc_type === "SALE_INVOICE" && src.balance_due > 0) {
            const settleAmt = round2(Math.min(src.balance_due, ledgerReduction));
            const nextPaid = round2(src.paid_amount + settleAmt);
            const nextDue = round2(Math.max(0, src.grand_total - nextPaid));
            const nextStatus: DocumentStatus =
              nextDue === 0 ? "PAID" : nextPaid > 0 ? "PARTIAL" : "UNPAID";
            db.prepare(
              "UPDATE billing_documents SET paid_amount = ?, balance_due = ?, status = ?, updated_at = ? WHERE id = ?"
            ).run(nextPaid, nextDue, nextStatus, now, src.id);
          }
        }
      }
    }

    return getBillingDocument(docId, db)!;
  });
}

export function updateBillingDocument(
  docId: string,
  input: Partial<CreateBillingDocumentInput> & { lines: BillingDocumentLineInput[] },
  dbOverride?: DatabaseSync
): BillingDocument {
  const db = resolveDb(dbOverride);
  if (!Array.isArray(input.lines) || input.lines.length === 0) {
    throw new Error("At least one line item is required.");
  }

  return withTx(db, () => {
    const existing = getBillingDocument(docId, db);
    if (!existing) throw new Error("Document not found.");
    if (existing.status === "CANCELLED") {
      throw new Error("Cancelled documents cannot be edited.");
    }
    if (existing.status === "CONVERTED") {
      throw new Error("Converted quotes cannot be edited; edit the resulting Sale Invoice instead.");
    }

    const settings = getBillingSettings(db);
    const now = new Date().toISOString();

    const nextPartyId = input.partyId || existing.partyId;
    const oldParty = getPartyById(existing.partyId, db)!;
    const nextParty = getPartyById(nextPartyId, db);
    if (!nextParty) throw new Error("Selected party not found.");

    // 1. Reverse prior stock & prior party balance side effects for SALE_INVOICE
    if (existing.docType === "SALE_INVOICE") {
      for (const oldLine of existing.lines) {
        if (oldLine.itemId) {
          applyStockMovementForLine(
            db,
            oldLine.itemId,
            existing.id,
            existing.docNumber,
            "SALE_EDIT_REVERSAL",
            oldLine.baseQty,
            true,
            "Edit Reversal",
            now
          );
        }
      }
      db.prepare("UPDATE parties SET current_balance = ?, updated_at = ? WHERE id = ?").run(
        round2(oldParty.currentBalance - existing.balanceDue),
        now,
        oldParty.id
      );
    }

    const refreshedNextParty = getPartyById(nextPartyId, db)!;
    const partySnapshot: PartySnapshot = {
      id: refreshedNextParty.id,
      name: refreshedNextParty.name,
      phone: refreshedNextParty.phone,
      email: refreshedNextParty.email,
      billingAddress: refreshedNextParty.billingAddress,
      shippingAddress: refreshedNextParty.shippingAddress,
      city: refreshedNextParty.city,
      state: refreshedNextParty.state,
      pinCode: refreshedNextParty.pinCode,
      gstin: refreshedNextParty.gstin,
    };

    const billingMode: BillingMode = input.billingMode ?? existing.billingMode;
    const placeOfSupplyState = (
      input.placeOfSupplyState ?? existing.placeOfSupplyState
    ).trim();

    // Calculate sum of already-recorded payment allocations so Payment-In settlements are preserved
    const allocRow = db
      .prepare("SELECT COALESCE(SUM(allocated_amount), 0) as s FROM payment_allocations WHERE document_id = ?")
      .get(existing.id) as { s: number };
    const existingAllocated = round2(allocRow.s);
    if (existingAllocated > 0 && nextPartyId !== existing.partyId) {
      throw new Error("Cannot change party on a document that already has recorded payments.");
    }
    const newTenders = (input.tenders || []).filter((t) => Number(t.amount) > 0);

    const calc = computeBillingDocument({
      docType: existing.docType,
      billingMode,
      placeOfSupplyState,
      storeState: settings.state,
      autoRoundOff: settings.autoRoundOff,
      lines: input.lines,
      additionalCharges: input.additionalCharges ?? existing.additionalCharges,
      billDiscountType: input.billDiscountType ?? existing.billDiscountType,
      billDiscountValue: input.billDiscountValue ?? existing.billDiscountValue,
      tenders: newTenders,
      alreadyPaidExternal: existingAllocated,
    });

    db.prepare(
      `UPDATE billing_documents SET
        doc_date = ?, due_date = ?, party_id = ?, party_snapshot = ?,
        place_of_supply_state = ?, billing_mode = ?, sale_channel = ?,
        additional_charges = ?, bill_discount_type = ?, bill_discount_value = ?,
        items_sub_total = ?, taxable_total = ?, cgst_total = ?, sgst_total = ?,
        igst_total = ?, total_tax = ?, additional_charges_total = ?,
        bill_discount_amount = ?, round_off = ?, grand_total = ?,
        paid_amount = ?, balance_due = ?, status = ?, notes = ?, terms = ?, updated_at = ?
       WHERE id = ?`
    ).run(
      input.docDate ?? existing.docDate,
      input.dueDate !== undefined ? input.dueDate : existing.dueDate,
      refreshedNextParty.id,
      JSON.stringify(partySnapshot),
      placeOfSupplyState,
      billingMode,
      input.saleChannel ?? existing.saleChannel,
      JSON.stringify(calc.additionalCharges),
      input.billDiscountType ?? existing.billDiscountType,
      round2(Number(input.billDiscountValue ?? existing.billDiscountValue) || 0),
      calc.itemsSubTotal,
      calc.taxableTotal,
      calc.cgstTotal,
      calc.sgstTotal,
      calc.igstTotal,
      calc.totalTax,
      calc.additionalChargesTotal,
      calc.billDiscountAmount,
      calc.roundOff,
      calc.grandTotal,
      calc.paidAmount,
      calc.balanceDue,
      calc.status,
      (input.notes ?? existing.notes).trim(),
      (input.terms ?? existing.terms).trim(),
      now,
      existing.id
    );

    db.prepare("DELETE FROM billing_document_lines WHERE document_id = ?").run(existing.id);

    const insertLine = db.prepare(
      `INSERT INTO billing_document_lines (
        id, document_id, item_id, item_name, hsn_sac, batch_no, qty, unit,
        unit_conversion_factor, base_qty, unit_rate, tax_type, discount_type,
        discount_value, discount_amount, gst_rate, taxable_value,
        cgst_amount, sgst_amount, igst_amount, line_total
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`
    );

    for (const line of calc.lines) {
      insertLine.run(
        genId("bline"),
        existing.id,
        line.itemId,
        line.itemName,
        line.hsnSac,
        line.batchNo,
        line.qty,
        line.unit,
        line.unitConversionFactor,
        line.baseQty,
        line.unitRate,
        line.taxType,
        line.discountType,
        line.discountValue,
        line.discountAmount,
        line.gstRate,
        line.taxableValue,
        line.cgstAmount,
        line.sgstAmount,
        line.igstAmount,
        line.lineTotal
      );

      if (existing.docType === "SALE_INVOICE" && line.itemId) {
        applyStockMovementForLine(
          db,
          line.itemId,
          existing.id,
          existing.docNumber,
          "SALE",
          -line.baseQty,
          settings.allowNegativeStock,
          "Sale Invoice (Edited)",
          now
        );
      }
    }

    if (existing.docType === "SALE_INVOICE") {
      let remaining = round2(Math.max(0, calc.grandTotal - existingAllocated));
      for (const tender of newTenders) {
        const payAmt = round2(Math.min(remaining, Number(tender.amount) || 0));
        if (payAmt <= 0) continue;
        remaining = round2(remaining - payAmt);
        const payId = genId("paytx");
        const receiptNumber = assignNextReceiptNumber(db);
        db.prepare(
          `INSERT INTO payment_transactions (
            id, receipt_number, party_id, payment_date, amount, mode, reference_no, notes, created_at
          ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)`
        ).run(
          payId,
          receiptNumber,
          refreshedNextParty.id,
          input.docDate ?? existing.docDate,
          payAmt,
          tender.mode,
          (tender.referenceNo || "").trim(),
          `Payment added on edit of ${existing.docNumber}`,
          now
        );
        db.prepare(
          `INSERT INTO payment_allocations (id, payment_id, document_id, allocated_amount)
           VALUES (?, ?, ?, ?)`
        ).run(genId("palloc"), payId, existing.id, payAmt);
      }

      if (calc.balanceDue !== 0) {
        db.prepare("UPDATE parties SET current_balance = ?, updated_at = ? WHERE id = ?").run(
          round2(refreshedNextParty.currentBalance + calc.balanceDue),
          now,
          refreshedNextParty.id
        );
      }
    }

    return getBillingDocument(existing.id, db)!;
  });
}

export function convertQuoteToInvoice(
  quoteId: string,
  tenders?: TenderInput[],
  dbOverride?: DatabaseSync
): BillingDocument {
  const db = resolveDb(dbOverride);
  const quote = getBillingDocument(quoteId, db);
  if (!quote) throw new Error("Quote / Challan document not found.");
  if (
    quote.docType !== "ESTIMATE" &&
    quote.docType !== "PROFORMA" &&
    quote.docType !== "DELIVERY_CHALLAN"
  ) {
    throw new Error("Only Estimates, Proforma Invoices, or Delivery Challans can be converted.");
  }
  if (quote.status === "CONVERTED" || quote.status === "CANCELLED") {
    throw new Error(`Document is already ${quote.status}.`);
  }

  return withTx(db, () => {
    const newInvoice = createBillingDocument(
      {
        docType: "SALE_INVOICE",
        docDate: new Date().toISOString(),
        dueDate: quote.dueDate,
        partyId: quote.partyId,
        placeOfSupplyState: quote.placeOfSupplyState,
        billingMode: quote.billingMode,
        saleChannel: quote.saleChannel,
        lines: quote.lines.map((l) => ({
          itemId: l.itemId,
          itemName: l.itemName,
          hsnSac: l.hsnSac,
          batchNo: l.batchNo,
          qty: l.qty,
          unit: l.unit,
          unitConversionFactor: l.unitConversionFactor,
          unitRate: l.unitRate,
          taxType: l.taxType,
          discountType: l.discountType,
          discountValue: l.discountValue,
          gstRate: l.gstRate,
        })),
        additionalCharges: quote.additionalCharges,
        billDiscountType: quote.billDiscountType,
        billDiscountValue: quote.billDiscountValue,
        tenders: tenders || [],
        sourceDocId: quote.id,
        notes: quote.notes ? `${quote.notes} (Converted from ${quote.docNumber})` : `Converted from ${quote.docNumber}`,
        terms: quote.terms,
      },
      db
    );

    const now = new Date().toISOString();
    db.prepare("UPDATE billing_documents SET status = 'CONVERTED', updated_at = ? WHERE id = ?").run(
      now,
      quote.id
    );

    return newInvoice;
  });
}

export function cancelBillingDocument(
  docId: string,
  dbOverride?: DatabaseSync
): BillingDocument {
  const db = resolveDb(dbOverride);
  return withTx(db, () => {
    const doc = getBillingDocument(docId, db);
    if (!doc) throw new Error("Document not found.");
    if (doc.status === "CANCELLED") throw new Error("Document is already cancelled.");
    if (doc.status === "CONVERTED") {
      throw new Error("Converted documents cannot be cancelled.");
    }

    const now = new Date().toISOString();
    const party = getPartyById(doc.partyId, db)!;

    db.prepare(
      "UPDATE billing_documents SET status = 'CANCELLED', updated_at = ? WHERE id = ?"
    ).run(now, doc.id);

    if (doc.docType === "SALE_INVOICE") {
      for (const line of doc.lines) {
        if (line.itemId) {
          applyStockMovementForLine(
            db,
            line.itemId,
            doc.id,
            doc.docNumber,
            "SALE_CANCEL_REVERSAL",
            line.baseQty,
            true,
            "Invoice Cancelled Reversal",
            now
          );
        }
      }
      if (doc.balanceDue > 0) {
        db.prepare("UPDATE parties SET current_balance = ?, updated_at = ? WHERE id = ?").run(
          round2(party.currentBalance - doc.balanceDue),
          now,
          party.id
        );
      }
    } else if (doc.docType === "CREDIT_NOTE") {
      for (const line of doc.lines) {
        if (line.itemId) {
          applyStockMovementForLine(
            db,
            line.itemId,
            doc.id,
            doc.docNumber,
            "SALE_CANCEL_REVERSAL",
            -line.baseQty,
            true,
            "Credit Note Cancelled",
            now
          );
        }
      }
      const ledgerCreditApplied = round2(Math.max(0, doc.grandTotal - doc.paidAmount));
      if (ledgerCreditApplied > 0) {
        db.prepare("UPDATE parties SET current_balance = ?, updated_at = ? WHERE id = ?").run(
          round2(party.currentBalance + ledgerCreditApplied),
          now,
          party.id
        );
      }
      if (doc.sourceDocId) {
        const src = db
          .prepare("SELECT * FROM billing_documents WHERE id = ?")
          .get(doc.sourceDocId) as RawDocRow | undefined;
        if (src && src.doc_type === "SALE_INVOICE" && src.status !== "CANCELLED") {
          const allocRow = db
            .prepare(
              "SELECT COALESCE(SUM(allocated_amount), 0) as s FROM payment_allocations WHERE document_id = ?"
            )
            .get(src.id) as { s: number };
          const cnRow = db
            .prepare(
              `SELECT COALESCE(SUM(MAX(0, grand_total - paid_amount)), 0) as s
               FROM billing_documents
               WHERE source_doc_id = ? AND doc_type = 'CREDIT_NOTE' AND status != 'CANCELLED'`
            )
            .get(src.id) as { s: number };
          const nextPaid = round2(Math.min(src.grand_total, allocRow.s + cnRow.s));
          const nextDue = round2(Math.max(0, src.grand_total - nextPaid));
          const nextStatus: DocumentStatus =
            nextDue === 0 ? "PAID" : nextPaid > 0 ? "PARTIAL" : "UNPAID";
          db.prepare(
            "UPDATE billing_documents SET paid_amount = ?, balance_due = ?, status = ?, updated_at = ? WHERE id = ?"
          ).run(nextPaid, nextDue, nextStatus, now, src.id);
        }
      }
    }

    return getBillingDocument(doc.id, db)!;
  });
}

// ============================================================
// Payment-In & FIFO / Manual Allocations
// ============================================================

export function listPaymentTransactions(
  filters?: { partyId?: string; fromDate?: string; toDate?: string },
  dbOverride?: DatabaseSync
): PaymentTransaction[] {
  const db = resolveDb(dbOverride);
  const rows = db
    .prepare(
      `SELECT pt.*, p.name as party_name
       FROM payment_transactions pt
       LEFT JOIN parties p ON p.id = pt.party_id
       ORDER BY pt.payment_date DESC, pt.created_at DESC`
    )
    .all() as unknown as {
    id: string;
    receipt_number: string;
    party_id: string;
    party_name: string | null;
    payment_date: string;
    amount: number;
    mode: PaymentMode;
    reference_no: string;
    notes: string;
    created_at: string;
  }[];

  let list: PaymentTransaction[] = rows.map((r) => {
    const allocs = db
      .prepare(
        `SELECT pa.id, pa.payment_id as paymentId, pa.document_id as documentId,
                d.doc_number as docNumber, pa.allocated_amount as allocatedAmount
         FROM payment_allocations pa
         LEFT JOIN billing_documents d ON d.id = pa.document_id
         WHERE pa.payment_id = ?`
      )
      .all(r.id) as unknown as PaymentAllocation[];

    return {
      id: r.id,
      receiptNumber: r.receipt_number,
      partyId: r.party_id,
      partyName: r.party_name || undefined,
      paymentDate: r.payment_date,
      amount: round2(r.amount),
      mode: r.mode,
      referenceNo: r.reference_no,
      notes: r.notes,
      allocations: allocs,
      createdAt: r.created_at,
    };
  });

  if (filters?.partyId) {
    list = list.filter((p) => p.partyId === filters.partyId);
  }
  if (filters?.fromDate) {
    const f = filters.fromDate.slice(0, 10);
    list = list.filter((p) => p.paymentDate.slice(0, 10) >= f);
  }
  if (filters?.toDate) {
    const t = filters.toDate.slice(0, 10);
    list = list.filter((p) => p.paymentDate.slice(0, 10) <= t);
  }
  return list;
}

export function recordPaymentIn(
  input: {
    partyId: string;
    paymentDate?: string;
    amount: number;
    mode: PaymentMode;
    referenceNo?: string;
    notes?: string;
    autoAllocateFifo?: boolean;
    allocations?: { documentId: string; amount: number }[];
  },
  dbOverride?: DatabaseSync
): PaymentTransaction {
  const db = resolveDb(dbOverride);
  const amount = round2(Number(input.amount) || 0);
  if (amount <= 0) throw new Error("Payment amount must be greater than zero.");

  return withTx(db, () => {
    const party = getPartyById(input.partyId, db);
    if (!party) throw new Error("Party not found.");

    const now = new Date().toISOString();
    const payDate = input.paymentDate || now;
    const payId = genId("paytx");
    const receiptNumber = assignNextReceiptNumber(db);

    db.prepare(
      `INSERT INTO payment_transactions (
        id, receipt_number, party_id, payment_date, amount, mode, reference_no, notes, created_at
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)`
    ).run(
      payId,
      receiptNumber,
      party.id,
      payDate,
      amount,
      input.mode,
      (input.referenceNo || "").trim(),
      (input.notes || "").trim(),
      now
    );

    const allocationsToApply: { documentId: string; allocAmt: number }[] = [];

    if (Array.isArray(input.allocations) && input.allocations.length > 0 && !input.autoAllocateFifo) {
      let sumManual = 0;
      for (const a of input.allocations) {
        const amt = round2(Number(a.amount) || 0);
        if (amt <= 0) continue;
        sumManual = round2(sumManual + amt);
        allocationsToApply.push({ documentId: a.documentId, allocAmt: amt });
      }
      if (sumManual > round2(amount + 0.01)) {
        throw new Error("Allocated total exceeds payment amount.");
      }
    } else if (input.autoAllocateFifo !== false) {
      // FIFO oldest UNPAID / PARTIAL invoices
      const openRows = db
        .prepare(
          `SELECT id, balance_due
           FROM billing_documents
           WHERE party_id = ? AND doc_type = 'SALE_INVOICE' AND status IN ('UNPAID', 'PARTIAL') AND balance_due > 0
           ORDER BY doc_date ASC, created_at ASC`
        )
        .all(party.id) as { id: string; balance_due: number }[];

      let remaining = amount;
      for (const inv of openRows) {
        if (remaining <= 0) break;
        const alloc = round2(Math.min(remaining, inv.balance_due));
        if (alloc > 0) {
          allocationsToApply.push({ documentId: inv.id, allocAmt: alloc });
          remaining = round2(remaining - alloc);
        }
      }
    }

    for (const alloc of allocationsToApply) {
      const invRow = db
        .prepare("SELECT * FROM billing_documents WHERE id = ? AND party_id = ?")
        .get(alloc.documentId, party.id) as RawDocRow | undefined;
      if (!invRow || invRow.doc_type !== "SALE_INVOICE" || invRow.status === "CANCELLED") {
        throw new Error(`Invalid invoice for allocation: ${alloc.documentId}`);
      }
      const applied = round2(Math.min(alloc.allocAmt, invRow.balance_due));
      if (applied <= 0) continue;

      db.prepare(
        `INSERT INTO payment_allocations (id, payment_id, document_id, allocated_amount)
         VALUES (?, ?, ?, ?)`
      ).run(genId("palloc"), payId, invRow.id, applied);

      const nextPaid = round2(invRow.paid_amount + applied);
      const nextDue = round2(Math.max(0, invRow.grand_total - nextPaid));
      const nextStatus: DocumentStatus =
        nextDue === 0 ? "PAID" : nextPaid > 0 ? "PARTIAL" : "UNPAID";

      db.prepare(
        "UPDATE billing_documents SET paid_amount = ?, balance_due = ?, status = ?, updated_at = ? WHERE id = ?"
      ).run(nextPaid, nextDue, nextStatus, now, invRow.id);
    }

    // Decrement party receivable balance
    db.prepare("UPDATE parties SET current_balance = ?, updated_at = ? WHERE id = ?").run(
      round2(party.currentBalance - amount),
      now,
      party.id
    );

    const created = listPaymentTransactions({ partyId: party.id }, db).find((p) => p.id === payId);
    return created!;
  });
}

// ============================================================
// Reports & HSN Summary
// ============================================================

export function getBillingReportsSummary(
  fromDate?: string,
  toDate?: string,
  dbOverride?: DatabaseSync
): BillingReportSummary {
  const db = resolveDb(dbOverride);
  const from = (fromDate || "2000-01-01").slice(0, 10);
  const to = (toDate || "2099-12-31").slice(0, 10);

  const docs = listBillingDocuments({ fromDate: from, toDate: to }, db);
  const payments = listPaymentTransactions({ fromDate: from, toDate: to }, db);

  let invoiceCount = 0;
  let totalSales = 0;
  let totalCreditPending = 0;
  let returnsCount = 0;
  let totalReturns = 0;
  let cgstTotal = 0;
  let sgstTotal = 0;
  let igstTotal = 0;

  const hsnMap = new Map<string, HsnGstSummaryRow>();

  for (const d of docs) {
    if (d.status === "CANCELLED") continue;
    if (d.docType === "SALE_INVOICE") {
      invoiceCount += 1;
      totalSales = round2(totalSales + d.grandTotal);
      totalCreditPending = round2(totalCreditPending + d.balanceDue);
      cgstTotal = round2(cgstTotal + d.cgstTotal);
      sgstTotal = round2(sgstTotal + d.sgstTotal);
      igstTotal = round2(igstTotal + d.igstTotal);

      for (const l of d.lines) {
        const hsnKey = `${l.hsnSac || "N/A"}__${l.gstRate}`;
        const cur = hsnMap.get(hsnKey) || {
          hsnSac: l.hsnSac || "N/A",
          description: l.itemName,
          totalQty: 0,
          taxableValue: 0,
          gstRate: l.gstRate,
          cgstAmount: 0,
          sgstAmount: 0,
          igstAmount: 0,
          totalTax: 0,
          totalValue: 0,
        };
        cur.totalQty = round2(cur.totalQty + l.qty);
        cur.taxableValue = round2(cur.taxableValue + l.taxableValue);
        cur.cgstAmount = round2(cur.cgstAmount + l.cgstAmount);
        cur.sgstAmount = round2(cur.sgstAmount + l.sgstAmount);
        cur.igstAmount = round2(cur.igstAmount + l.igstAmount);
        cur.totalTax = round2(cur.cgstAmount + cur.sgstAmount + cur.igstAmount);
        cur.totalValue = round2(cur.totalValue + l.lineTotal);
        hsnMap.set(hsnKey, cur);
      }
    } else if (d.docType === "CREDIT_NOTE") {
      returnsCount += 1;
      totalReturns = round2(totalReturns + d.grandTotal);
    }
  }

  let collectedCash = 0;
  let collectedUpiBankCard = 0;
  for (const p of payments) {
    if (p.mode === "CASH") {
      collectedCash = round2(collectedCash + p.amount);
    } else {
      collectedUpiBankCard = round2(collectedUpiBankCard + p.amount);
    }
  }

  const daybook = docs
    .filter((d) => d.docType === "SALE_INVOICE" || d.docType === "CREDIT_NOTE")
    .map((d) => ({
      id: d.id,
      date: d.docDate,
      docNumber: d.docNumber,
      docType: d.docType,
      partyName: d.partySnapshot.name,
      saleChannel: d.saleChannel,
      status: d.status,
      grandTotal: d.grandTotal,
      paidAmount: d.paidAmount,
      balanceDue: d.balanceDue,
      totalTax: d.totalTax,
    }));

  return {
    fromDate: from,
    toDate: to,
    kpis: {
      invoiceCount,
      totalSales,
      collectedCash,
      collectedUpiBankCard,
      totalCollected: round2(collectedCash + collectedUpiBankCard),
      totalCreditPending,
      returnsCount,
      totalReturns,
      cgstTotal,
      sgstTotal,
      igstTotal,
      totalTaxCollected: round2(cgstTotal + sgstTotal + igstTotal),
    },
    hsnSummary: Array.from(hsnMap.values()).sort((a, b) => b.totalValue - a.totalValue),
    daybook,
  };
}

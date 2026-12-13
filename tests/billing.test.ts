import { describe, it } from "node:test";
import assert from "node:assert/strict";
import { DatabaseSync } from "node:sqlite";
import { computeBillingDocument, round2 } from "../src/lib/billing/billingCalculator";
import { ensureBillingSchema, seedBillingDefaults } from "../src/lib/billing/billingSchema";
import { syncCatalogProductToBillingItem } from "../src/lib/billing/stockSync";
import {
  adjustBillingItemStock,
  cancelBillingDocument,
  convertQuoteToInvoice,
  createBillingDocument,
  createBillingItem,
  createParty,
  getBillingDocument,
  getBillingItemById,
  getBillingReportsSummary,
  getPartyById,
  listStockMovements,
  recordPaymentIn,
  updateBillingDocument,
  updateBillingItem,
  updateBillingSettings,
} from "../src/lib/billing/billingService";

function setupFreshTestDb(): DatabaseSync {
  const db = new DatabaseSync(":memory:");
  ensureBillingSchema(db);
  seedBillingDefaults(db, false);
  return db;
}

describe("Billing Calculation Engine", () => {
  it("1. computes Tax INCLUSIVE vs EXCLUSIVE math accurately to 2 decimals", () => {
    const excl = computeBillingDocument({
      docType: "SALE_INVOICE",
      billingMode: "GST",
      placeOfSupplyState: "West Bengal",
      storeState: "West Bengal",
      autoRoundOff: false,
      lines: [
        {
          itemId: null,
          itemName: "Test Canister Filter",
          qty: 2,
          unit: "PCS",
          unitConversionFactor: 1,
          unitRate: 500,
          taxType: "EXCLUSIVE",
          discountType: "PERCENT",
          discountValue: 10, // gross 1000 - 10% = 900 taxable
          gstRate: 18,
        },
      ],
    });

    assert.equal(excl.lines[0].discountAmount, 100);
    assert.equal(excl.lines[0].taxableValue, 900);
    assert.equal(excl.totalTax, 162);
    assert.equal(excl.grandTotal, 1062);

    const incl = computeBillingDocument({
      docType: "SALE_INVOICE",
      billingMode: "GST",
      placeOfSupplyState: "West Bengal",
      storeState: "West Bengal",
      autoRoundOff: false,
      lines: [
        {
          itemId: null,
          itemName: "MRP Fish Food",
          qty: 1,
          unit: "PACK",
          unitConversionFactor: 1,
          unitRate: 1180,
          taxType: "INCLUSIVE",
          discountType: "FLAT",
          discountValue: 0,
          gstRate: 18,
        },
      ],
    });

    assert.equal(incl.lines[0].taxableValue, 1000);
    assert.equal(incl.totalTax, 180);
    assert.equal(incl.grandTotal, 1180);

    // Odd inclusive MRP to verify 2-decimal precision
    const oddIncl = computeBillingDocument({
      docType: "SALE_INVOICE",
      billingMode: "GST",
      placeOfSupplyState: "West Bengal",
      storeState: "West Bengal",
      autoRoundOff: false,
      lines: [
        {
          itemId: null,
          itemName: "Bio Ring Pack",
          qty: 1,
          unit: "PCS",
          unitConversionFactor: 1,
          unitRate: 299,
          taxType: "INCLUSIVE",
          discountType: "FLAT",
          discountValue: 0,
          gstRate: 12,
        },
      ],
    });
    assert.equal(oddIncl.lines[0].taxableValue, round2(299 / 1.12)); // 266.96
    assert.equal(oddIncl.totalTax, round2(299 - 266.96)); // 32.04
    assert.equal(round2(oddIncl.lines[0].taxableValue + oddIncl.totalTax), 299);
  });

  it("2. splits Intrastate (CGST + SGST) vs Interstate (IGST) and enforces NON_GST zero tax", () => {
    // Intrastate with odd paisa tax (taxable = 100.05 -> 18% = 18.01 -> CGST 9.01, SGST 9.00)
    const intra = computeBillingDocument({
      docType: "SALE_INVOICE",
      billingMode: "GST",
      placeOfSupplyState: "West Bengal",
      storeState: "West Bengal",
      autoRoundOff: false,
      lines: [
        {
          itemId: null,
          itemName: "Filter Wool",
          qty: 1,
          unit: "PCS",
          unitConversionFactor: 1,
          unitRate: 100.05,
          taxType: "EXCLUSIVE",
          discountType: "FLAT",
          discountValue: 0,
          gstRate: 18,
        },
      ],
    });
    assert.equal(intra.isInterState, false);
    assert.equal(intra.totalTax, 18.01);
    assert.equal(intra.cgstTotal, 9.01);
    assert.equal(intra.sgstTotal, 9.0);
    assert.equal(intra.igstTotal, 0);
    assert.equal(round2(intra.cgstTotal + intra.sgstTotal), intra.totalTax);

    // Interstate (Odisha vs West Bengal)
    const inter = computeBillingDocument({
      docType: "SALE_INVOICE",
      billingMode: "GST",
      placeOfSupplyState: "Odisha",
      storeState: "West Bengal",
      autoRoundOff: false,
      lines: [
        {
          itemId: null,
          itemName: "Filter Wool",
          qty: 1,
          unit: "PCS",
          unitConversionFactor: 1,
          unitRate: 100,
          taxType: "EXCLUSIVE",
          discountType: "FLAT",
          discountValue: 0,
          gstRate: 18,
        },
      ],
    });
    assert.equal(inter.isInterState, true);
    assert.equal(inter.cgstTotal, 0);
    assert.equal(inter.sgstTotal, 0);
    assert.equal(inter.igstTotal, 18);

    // NON_GST mode forces zero tax
    const nonGst = computeBillingDocument({
      docType: "SALE_INVOICE",
      billingMode: "NON_GST",
      placeOfSupplyState: "Odisha",
      storeState: "West Bengal",
      autoRoundOff: false,
      lines: [
        {
          itemId: null,
          itemName: "Filter Wool",
          qty: 1,
          unit: "PCS",
          unitConversionFactor: 1,
          unitRate: 500,
          taxType: "EXCLUSIVE",
          discountType: "FLAT",
          discountValue: 0,
          gstRate: 18,
        },
      ],
    });
    assert.equal(nonGst.totalTax, 0);
    assert.equal(nonGst.grandTotal, 500);
  });

  it("4. computes signed Auto Round-Off delta accurately", () => {
    const roundUp = computeBillingDocument({
      docType: "SALE_INVOICE",
      billingMode: "NON_GST",
      placeOfSupplyState: "West Bengal",
      storeState: "West Bengal",
      autoRoundOff: true,
      lines: [
        {
          itemId: null,
          itemName: "Item A",
          qty: 1,
          unit: "PCS",
          unitConversionFactor: 1,
          unitRate: 100.6,
          taxType: "EXCLUSIVE",
          discountType: "FLAT",
          discountValue: 0,
          gstRate: 0,
        },
      ],
    });
    assert.equal(roundUp.grandTotal, 101);
    assert.equal(roundUp.roundOff, 0.4);

    const roundDown = computeBillingDocument({
      docType: "SALE_INVOICE",
      billingMode: "NON_GST",
      placeOfSupplyState: "West Bengal",
      storeState: "West Bengal",
      autoRoundOff: true,
      lines: [
        {
          itemId: null,
          itemName: "Item B",
          qty: 1,
          unit: "PCS",
          unitConversionFactor: 1,
          unitRate: 100.3,
          taxType: "EXCLUSIVE",
          discountType: "FLAT",
          discountValue: 0,
          gstRate: 0,
        },
      ],
    });
    assert.equal(roundDown.grandTotal, 100);
    assert.equal(roundDown.roundOff, -0.3);
  });
});

describe("Atomic Database Transactions & Ledger State Machine", () => {
  it("3. deducts 12 base units when billing 1 BOX (conversionFactor = 12)", () => {
    const db = setupFreshTestDb();
    const item = createBillingItem(
      {
        name: "Sponge Filter Carton",
        baseUnit: "PCS",
        secondaryUnit: "BOX",
        conversionFactor: 12,
        salePrice: 50,
        secondarySalePrice: 550,
        stockQty: 30,
      },
      db
    );

    const inv = createBillingDocument(
      {
        docType: "SALE_INVOICE",
        billingMode: "NON_GST",
        lines: [
          {
            itemId: item.id,
            itemName: item.name,
            qty: 1,
            unit: "BOX",
            unitConversionFactor: 12,
            unitRate: 550,
            taxType: "EXCLUSIVE",
            discountType: "PERCENT",
            discountValue: 0,
            gstRate: 0,
          },
        ],
        tenders: [{ mode: "CASH", amount: 550 }],
      },
      db
    );

    assert.equal(inv.lines[0].baseQty, 12);
    const updatedItem = getBillingItemById(item.id, db)!;
    assert.equal(updatedItem.stockQty, 18); // 30 - 12 = 18
  });

  it("5. maintains atomic stock & Party.currentBalance across SALE_INVOICE -> EDIT -> CREDIT_NOTE -> CANCEL and Quote CONVERT", () => {
    const db = setupFreshTestDb();
    updateBillingSettings({ autoRoundOff: false }, db);

    const party = createParty(
      { name: "Neptune Aquarium Traders", phone: "9876500001", state: "West Bengal" },
      db
    );
    const item = createBillingItem(
      { name: "Red Cap Oranda", baseUnit: "PCS", salePrice: 100, stockQty: 20 },
      db
    );

    // Step A: Estimate does NOT alter stock or party balance
    const quote = createBillingDocument(
      {
        docType: "ESTIMATE",
        partyId: party.id,
        billingMode: "NON_GST",
        lines: [
          {
            itemId: item.id,
            itemName: item.name,
            qty: 4,
            unit: "PCS",
            unitConversionFactor: 1,
            unitRate: 100,
            taxType: "EXCLUSIVE",
            discountType: "PERCENT",
            discountValue: 0,
            gstRate: 0,
          },
        ],
      },
      db
    );
    assert.equal(quote.status, "OPEN");
    assert.equal(getBillingItemById(item.id, db)!.stockQty, 20);
    assert.equal(getPartyById(party.id, db)!.currentBalance, 0);

    // Step B: 1-Click Convert Quote -> Sale Invoice
    const inv = convertQuoteToInvoice(quote.id, undefined, db);
    assert.equal(getBillingDocument(quote.id, db)!.status, "CONVERTED");
    assert.equal(inv.sourceDocId, quote.id);
    assert.equal(inv.grandTotal, 400);
    assert.equal(inv.status, "UNPAID");
    assert.equal(getBillingItemById(item.id, db)!.stockQty, 16);
    assert.equal(getPartyById(party.id, db)!.currentBalance, 400);

    // Step C: Edit Invoice (4 PCS -> 6 PCS, Rs. 600)
    const edited = updateBillingDocument(
      inv.id,
      {
        lines: [
          {
            itemId: item.id,
            itemName: item.name,
            qty: 6,
            unit: "PCS",
            unitConversionFactor: 1,
            unitRate: 100,
            taxType: "EXCLUSIVE",
            discountType: "PERCENT",
            discountValue: 0,
            gstRate: 0,
          },
        ],
      },
      db
    );
    assert.equal(edited.grandTotal, 600);
    assert.equal(getBillingItemById(item.id, db)!.stockQty, 14); // 20 - 6
    assert.equal(getPartyById(party.id, db)!.currentBalance, 600);

    // Step D: Over-return guard must reject returning 7 PCS on 6-PCS invoice
    assert.throws(
      () =>
        createBillingDocument(
          {
            docType: "CREDIT_NOTE",
            partyId: party.id,
            sourceDocId: edited.id,
            billingMode: "NON_GST",
            lines: [
              {
                itemId: item.id,
                itemName: item.name,
                qty: 7,
                unit: "PCS",
                unitConversionFactor: 1,
                unitRate: 100,
                taxType: "EXCLUSIVE",
                discountType: "PERCENT",
                discountValue: 0,
                gstRate: 0,
              },
            ],
          },
          db
        ),
      /exceeds remaining returnable quantity/i
    );

    // Step E: Valid Credit Note for 2 PCS (Rs. 200) restores 2 PCS & reduces balance to 400
    const cn = createBillingDocument(
      {
        docType: "CREDIT_NOTE",
        partyId: party.id,
        sourceDocId: edited.id,
        billingMode: "NON_GST",
        lines: [
          {
            itemId: item.id,
            itemName: item.name,
            qty: 2,
            unit: "PCS",
            unitConversionFactor: 1,
            unitRate: 100,
            taxType: "EXCLUSIVE",
            discountType: "PERCENT",
            discountValue: 0,
            gstRate: 0,
          },
        ],
      },
      db
    );
    assert.equal(cn.grandTotal, 200);
    assert.equal(getBillingItemById(item.id, db)!.stockQty, 16); // 14 + 2
    assert.equal(getPartyById(party.id, db)!.currentBalance, 400);

    // Step F: Cancel the Credit Note restores prior stock & party balance cleanly
    const cancelledCn = cancelBillingDocument(cn.id, db);
    assert.equal(cancelledCn.status, "CANCELLED");
    assert.equal(getBillingItemById(item.id, db)!.stockQty, 14);
    assert.equal(getPartyById(party.id, db)!.currentBalance, 600);

    // Cancel Invoice restores remaining 6 PCS & clears 600 due
    const cancelledInv = cancelBillingDocument(edited.id, db);
    assert.equal(cancelledInv.status, "CANCELLED");
    assert.equal(getBillingItemById(item.id, db)!.stockQty, 20);
    assert.equal(getPartyById(party.id, db)!.currentBalance, 0);

    // Verify audit trail captured movements
    const movs = listStockMovements(item.id, 50, db);
    assert.ok(movs.some((m) => m.movementType === "SALE"));
    assert.ok(movs.some((m) => m.movementType === "SALE_EDIT_REVERSAL"));
    assert.ok(movs.some((m) => m.movementType === "CREDIT_NOTE_RETURN"));
    assert.ok(movs.some((m) => m.movementType === "SALE_CANCEL_REVERSAL"));
  });

  it("6. settles Multi-Tender split payments and Payment-In FIFO allocations (UNPAID -> PARTIAL -> PAID)", () => {
    const db = setupFreshTestDb();
    updateBillingSettings({ autoRoundOff: false }, db);

    const party = createParty({ name: "Blue Reef Pet Shop", state: "West Bengal" }, db);
    const item = createBillingItem({ name: "CO2 Diffuser", salePrice: 500, stockQty: 20 }, db);

    // Invoice 1: Rs. 1,000, paid with split tender (300 CASH + 200 UPI = 500 -> PARTIAL, balance 500)
    const inv1 = createBillingDocument(
      {
        docType: "SALE_INVOICE",
        docDate: "2026-12-01T10:00:00.000Z",
        partyId: party.id,
        billingMode: "NON_GST",
        lines: [
          {
            itemId: item.id,
            itemName: item.name,
            qty: 2,
            unit: "PCS",
            unitConversionFactor: 1,
            unitRate: 500,
            taxType: "EXCLUSIVE",
            discountType: "PERCENT",
            discountValue: 0,
            gstRate: 0,
          },
        ],
        tenders: [
          { mode: "CASH", amount: 300 },
          { mode: "UPI", amount: 200, referenceNo: "UTR1234567890" },
        ],
      },
      db
    );
    assert.equal(inv1.status, "PARTIAL");
    assert.equal(inv1.paidAmount, 500);
    assert.equal(inv1.balanceDue, 500);

    // Invoice 2: Rs. 1,000 UNPAID
    const inv2 = createBillingDocument(
      {
        docType: "SALE_INVOICE",
        docDate: "2026-12-02T10:00:00.000Z",
        partyId: party.id,
        billingMode: "NON_GST",
        lines: [
          {
            itemId: item.id,
            itemName: item.name,
            qty: 2,
            unit: "PCS",
            unitConversionFactor: 1,
            unitRate: 500,
            taxType: "EXCLUSIVE",
            discountType: "PERCENT",
            discountValue: 0,
            gstRate: 0,
          },
        ],
      },
      db
    );
    assert.equal(inv2.status, "UNPAID");
    assert.equal(inv2.balanceDue, 1000);
    assert.equal(getPartyById(party.id, db)!.currentBalance, 1500);

    // Payment-In Rs. 800 with FIFO: should mark Inv1 PAID (500) and Inv2 PARTIAL (300 paid, 700 due)
    const pay = recordPaymentIn(
      {
        partyId: party.id,
        paymentDate: "2026-12-03T10:00:00.000Z",
        amount: 800,
        mode: "BANK_TRANSFER",
        referenceNo: "NEFT998877",
        autoAllocateFifo: true,
      },
      db
    );
    assert.equal(pay.allocations.length, 2);

    const fresh1 = getBillingDocument(inv1.id, db)!;
    const fresh2 = getBillingDocument(inv2.id, db)!;
    assert.equal(fresh1.status, "PAID");
    assert.equal(fresh1.balanceDue, 0);
    assert.equal(fresh2.status, "PARTIAL");
    assert.equal(fresh2.paidAmount, 300);
    assert.equal(fresh2.balanceDue, 700);
    assert.equal(getPartyById(party.id, db)!.currentBalance, 700);

    const summary = getBillingReportsSummary("2026-12-01", "2026-12-31", db);
    assert.equal(summary.kpis.totalSales, 2000);
    assert.equal(summary.kpis.collectedCash, 300);
    assert.equal(summary.kpis.collectedUpiBankCard, 1000);
    assert.equal(summary.kpis.totalCreditPending, 700);
  });

  it("7. synchronizes stock and metadata bidirectionally between Admin products & Billing items", () => {
    const db = setupFreshTestDb();
    db.exec(`
      CREATE TABLE products (
        id TEXT PRIMARY KEY,
        slug TEXT NOT NULL UNIQUE,
        sku TEXT NOT NULL UNIQUE,
        name TEXT NOT NULL,
        unit_label TEXT NOT NULL DEFAULT '1 Piece',
        product_type TEXT NOT NULL DEFAULT 'Live Fish',
        category_id TEXT,
        subcategory_id TEXT,
        short_description TEXT NOT NULL DEFAULT '',
        description TEXT NOT NULL DEFAULT '',
        regular_price REAL NOT NULL,
        sale_price REAL NOT NULL,
        purchase_price REAL NOT NULL DEFAULT 0,
        stock INTEGER NOT NULL DEFAULT 0,
        size_details TEXT NOT NULL DEFAULT '',
        weight_grams INTEGER NOT NULL DEFAULT 150,
        delivery_charge REAL,
        is_available INTEGER NOT NULL DEFAULT 1,
        is_featured INTEGER NOT NULL DEFAULT 0,
        status TEXT NOT NULL DEFAULT 'published',
        is_live_stock INTEGER NOT NULL DEFAULT 1,
        is_popular INTEGER NOT NULL DEFAULT 0,
        is_trending INTEGER NOT NULL DEFAULT 0,
        is_new INTEGER NOT NULL DEFAULT 0,
        sold_recently INTEGER NOT NULL DEFAULT 0,
        shipping_info TEXT NOT NULL DEFAULT '',
        care_guide_json TEXT NOT NULL DEFAULT '{}',
        reviews_json TEXT NOT NULL DEFAULT '[]',
        is_deleted INTEGER NOT NULL DEFAULT 0,
        created_at TEXT NOT NULL,
        updated_at TEXT NOT NULL
      );
      CREATE TABLE product_variations (
        id TEXT PRIMARY KEY,
        product_id TEXT NOT NULL,
        label TEXT NOT NULL,
        stock INTEGER NOT NULL DEFAULT 0,
        sort_order INTEGER NOT NULL DEFAULT 0
      );
      CREATE TABLE inventory_movements (
        id TEXT PRIMARY KEY,
        product_id TEXT NOT NULL,
        variation_id TEXT,
        change_qty INTEGER NOT NULL,
        previous_stock INTEGER NOT NULL,
        new_stock INTEGER NOT NULL,
        reason TEXT NOT NULL,
        reference_id TEXT,
        actor TEXT NOT NULL,
        created_at TEXT NOT NULL
      );
    `);

    const now = new Date().toISOString();
    db.prepare(
      `INSERT INTO products (id, slug, sku, name, regular_price, sale_price, purchase_price, stock, created_at, updated_at)
       VALUES ('mbo-test', 'test-betta', 'MBO-999', 'Koi Betta', 499, 399, 200, 15, ?, ?)`
    ).run(now, now);
    db.prepare(
      `INSERT INTO product_variations (id, product_id, label, stock, sort_order)
       VALUES ('var-1', 'mbo-test', 'Medium', 10, 0), ('var-2', 'mbo-test', 'Large', 5, 1)`
    ).run();

    // Sync Admin product -> Billing item
    syncCatalogProductToBillingItem(db, "mbo-test");
    const bi = getBillingItemById("bitem-mbo-test", db)!;
    assert.equal(bi.stockQty, 15);
    assert.equal(bi.salePrice, 399);

    // Billing +/- stock adjust -> syncs back to products, variations & inventory_movements
    adjustBillingItemStock(bi.id, { qtyDelta: 5, note: "Admin Sync Add" }, db);
    const prodAfterAdd = db.prepare("SELECT stock FROM products WHERE id = 'mbo-test'").get() as {
      stock: number;
    };
    assert.equal(prodAfterAdd.stock, 20);

    // Billing POS Sale of 4 PCS -> syncs stock down to 16 in BOTH billing_items & products
    const inv = createBillingDocument(
      {
        docType: "SALE_INVOICE",
        billingMode: "NON_GST",
        lines: [
          {
            itemId: bi.id,
            itemName: bi.name,
            qty: 4,
            unit: "PCS",
            unitConversionFactor: 1,
            unitRate: 399,
            taxType: "EXCLUSIVE",
            discountType: "PERCENT",
            discountValue: 0,
            gstRate: 0,
          },
        ],
        tenders: [{ mode: "CASH", amount: 1596 }],
      },
      db
    );
    assert.equal(getBillingItemById(bi.id, db)!.stockQty, 16);
    const prodAfterSale = db.prepare("SELECT stock FROM products WHERE id = 'mbo-test'").get() as {
      stock: number;
    };
    assert.equal(prodAfterSale.stock, 16);

    // Edit Billing Item name & price -> syncs back to Admin catalog product
    updateBillingItem(bi.id, { name: "Super Koi Betta", salePrice: 425 }, db);
    const prodAfterMeta = db
      .prepare("SELECT name, sale_price FROM products WHERE id = 'mbo-test'")
      .get() as { name: string; sale_price: number };
    assert.equal(prodAfterMeta.name, "Super Koi Betta");
    assert.equal(prodAfterMeta.sale_price, 425);

    // Cancel Invoice -> restores 16 -> 20 in BOTH billing_items & products
    cancelBillingDocument(inv.id, db);
    assert.equal(getBillingItemById(bi.id, db)!.stockQty, 20);
    const prodAfterCancel = db
      .prepare("SELECT stock FROM products WHERE id = 'mbo-test'")
      .get() as { stock: number };
    assert.equal(prodAfterCancel.stock, 20);

    // Confirm Admin product edit sync back -> Billing item
    db.prepare("UPDATE products SET stock = 12, sale_price = 380 WHERE id = 'mbo-test'").run();
    syncCatalogProductToBillingItem(db, "mbo-test");
    const biAfterProdEdit = getBillingItemById(bi.id, db)!;
    assert.equal(biAfterProdEdit.stockQty, 12);
    assert.equal(biAfterProdEdit.salePrice, 380);
  });
});

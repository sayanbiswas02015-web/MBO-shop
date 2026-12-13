import { DatabaseSync } from "node:sqlite";

export function ensureBillingSchema(db: DatabaseSync): void {
  db.exec(`
    PRAGMA journal_mode = WAL;
    PRAGMA foreign_keys = ON;

    CREATE TABLE IF NOT EXISTS billing_store_settings (
      id TEXT PRIMARY KEY DEFAULT 'default',
      business_name TEXT NOT NULL DEFAULT 'THE MYSTERY & BEAUTY OF THE OCEAN (MBO)',
      tagline TEXT NOT NULL DEFAULT 'A world of underwater wonders',
      address TEXT NOT NULL DEFAULT 'Milannagar, Rathtala, Kanchrapara',
      city TEXT NOT NULL DEFAULT 'Kanchrapara',
      state TEXT NOT NULL DEFAULT 'West Bengal',
      pin_code TEXT NOT NULL DEFAULT '743145',
      phone TEXT NOT NULL DEFAULT '+91 8240087372',
      email TEXT NOT NULL DEFAULT 'themysteryandbeautyoftheocean@gmail.com',
      gstin TEXT NOT NULL DEFAULT '',
      upi_vpa TEXT NOT NULL DEFAULT 'BHARATPE2E0V0J6X4F58370@unitype',
      upi_merchant_name TEXT NOT NULL DEFAULT 'SOURAV PAUL',
      logo_url TEXT NOT NULL DEFAULT '/images/mbo-logo.jpg',
      signature_url TEXT NOT NULL DEFAULT '',
      terms_and_conditions TEXT NOT NULL DEFAULT '1. Goods once sold can only be returned under agreed Return/DOA terms.\n2. Maximum delivery time is 7 days for local dispatch.\n3. Disputes subject to Kanchrapara / Barasat jurisdiction.',
      default_billing_mode TEXT NOT NULL DEFAULT 'NON_GST' CHECK (default_billing_mode IN ('GST', 'NON_GST')),
      default_tax_type TEXT NOT NULL DEFAULT 'EXCLUSIVE' CHECK (default_tax_type IN ('EXCLUSIVE', 'INCLUSIVE')),
      auto_round_off INTEGER NOT NULL DEFAULT 1,
      allow_negative_stock INTEGER NOT NULL DEFAULT 0,
      invoice_prefix TEXT NOT NULL DEFAULT 'INV-',
      next_invoice_seq INTEGER NOT NULL DEFAULT 1,
      estimate_prefix TEXT NOT NULL DEFAULT 'EST-',
      next_estimate_seq INTEGER NOT NULL DEFAULT 1,
      proforma_prefix TEXT NOT NULL DEFAULT 'PRO-',
      next_proforma_seq INTEGER NOT NULL DEFAULT 1,
      challan_prefix TEXT NOT NULL DEFAULT 'DC-',
      next_challan_seq INTEGER NOT NULL DEFAULT 1,
      credit_note_prefix TEXT NOT NULL DEFAULT 'CN-',
      next_credit_note_seq INTEGER NOT NULL DEFAULT 1,
      next_payment_seq INTEGER NOT NULL DEFAULT 1,
      default_print_format TEXT NOT NULL DEFAULT 'A4' CHECK (default_print_format IN ('A4', 'THERMAL_80MM', 'THERMAL_58MM')),
      updated_at TEXT NOT NULL
    );

    CREATE TABLE IF NOT EXISTS parties (
      id TEXT PRIMARY KEY,
      name TEXT NOT NULL,
      phone TEXT NOT NULL DEFAULT '',
      email TEXT NOT NULL DEFAULT '',
      billing_address TEXT NOT NULL DEFAULT '',
      shipping_address TEXT NOT NULL DEFAULT '',
      city TEXT NOT NULL DEFAULT '',
      state TEXT NOT NULL DEFAULT 'West Bengal',
      pin_code TEXT NOT NULL DEFAULT '',
      gstin TEXT NOT NULL DEFAULT '',
      opening_balance REAL NOT NULL DEFAULT 0,
      current_balance REAL NOT NULL DEFAULT 0,
      notes TEXT NOT NULL DEFAULT '',
      is_default_walk_in INTEGER NOT NULL DEFAULT 0,
      created_at TEXT NOT NULL,
      updated_at TEXT NOT NULL
    );

    CREATE TABLE IF NOT EXISTS billing_items (
      id TEXT PRIMARY KEY,
      name TEXT NOT NULL,
      sku TEXT NOT NULL DEFAULT '',
      barcode TEXT NOT NULL DEFAULT '',
      hsn_sac TEXT NOT NULL DEFAULT '',
      category TEXT NOT NULL DEFAULT 'General',
      base_unit TEXT NOT NULL DEFAULT 'PCS',
      secondary_unit TEXT,
      conversion_factor REAL NOT NULL DEFAULT 1,
      sale_price REAL NOT NULL DEFAULT 0,
      secondary_sale_price REAL,
      tax_type TEXT NOT NULL DEFAULT 'EXCLUSIVE' CHECK (tax_type IN ('EXCLUSIVE', 'INCLUSIVE')),
      gst_rate INTEGER NOT NULL DEFAULT 0 CHECK (gst_rate IN (0, 5, 12, 18, 28)),
      track_stock INTEGER NOT NULL DEFAULT 1,
      stock_qty REAL NOT NULL DEFAULT 0,
      low_stock_threshold REAL NOT NULL DEFAULT 5,
      batch_no TEXT,
      expiry_date TEXT,
      is_active INTEGER NOT NULL DEFAULT 1,
      created_at TEXT NOT NULL,
      updated_at TEXT NOT NULL
    );

    CREATE TABLE IF NOT EXISTS billing_documents (
      id TEXT PRIMARY KEY,
      doc_type TEXT NOT NULL CHECK (doc_type IN ('SALE_INVOICE', 'ESTIMATE', 'PROFORMA', 'DELIVERY_CHALLAN', 'CREDIT_NOTE')),
      doc_number TEXT NOT NULL UNIQUE,
      doc_date TEXT NOT NULL,
      due_date TEXT,
      party_id TEXT NOT NULL REFERENCES parties(id) ON DELETE RESTRICT,
      party_snapshot TEXT NOT NULL,
      place_of_supply_state TEXT NOT NULL DEFAULT '',
      billing_mode TEXT NOT NULL DEFAULT 'NON_GST' CHECK (billing_mode IN ('GST', 'NON_GST')),
      sale_channel TEXT NOT NULL DEFAULT 'POS' CHECK (sale_channel IN ('POS', 'INVOICE', 'ONLINE')),
      additional_charges TEXT NOT NULL DEFAULT '[]',
      bill_discount_type TEXT NOT NULL DEFAULT 'FLAT' CHECK (bill_discount_type IN ('PERCENT', 'FLAT')),
      bill_discount_value REAL NOT NULL DEFAULT 0,
      items_sub_total REAL NOT NULL DEFAULT 0,
      taxable_total REAL NOT NULL DEFAULT 0,
      cgst_total REAL NOT NULL DEFAULT 0,
      sgst_total REAL NOT NULL DEFAULT 0,
      igst_total REAL NOT NULL DEFAULT 0,
      total_tax REAL NOT NULL DEFAULT 0,
      additional_charges_total REAL NOT NULL DEFAULT 0,
      bill_discount_amount REAL NOT NULL DEFAULT 0,
      round_off REAL NOT NULL DEFAULT 0,
      grand_total REAL NOT NULL DEFAULT 0,
      paid_amount REAL NOT NULL DEFAULT 0,
      balance_due REAL NOT NULL DEFAULT 0,
      status TEXT NOT NULL DEFAULT 'UNPAID' CHECK (status IN ('PAID', 'PARTIAL', 'UNPAID', 'OPEN', 'CONVERTED', 'CANCELLED')),
      source_doc_id TEXT REFERENCES billing_documents(id) ON DELETE SET NULL,
      notes TEXT NOT NULL DEFAULT '',
      terms TEXT NOT NULL DEFAULT '',
      created_at TEXT NOT NULL,
      updated_at TEXT NOT NULL
    );

    CREATE TABLE IF NOT EXISTS billing_document_lines (
      id TEXT PRIMARY KEY,
      document_id TEXT NOT NULL REFERENCES billing_documents(id) ON DELETE CASCADE,
      item_id TEXT REFERENCES billing_items(id) ON DELETE SET NULL,
      item_name TEXT NOT NULL,
      hsn_sac TEXT NOT NULL DEFAULT '',
      batch_no TEXT,
      qty REAL NOT NULL,
      unit TEXT NOT NULL,
      unit_conversion_factor REAL NOT NULL DEFAULT 1,
      base_qty REAL NOT NULL,
      unit_rate REAL NOT NULL,
      tax_type TEXT NOT NULL DEFAULT 'EXCLUSIVE' CHECK (tax_type IN ('EXCLUSIVE', 'INCLUSIVE')),
      discount_type TEXT NOT NULL DEFAULT 'PERCENT' CHECK (discount_type IN ('PERCENT', 'FLAT')),
      discount_value REAL NOT NULL DEFAULT 0,
      discount_amount REAL NOT NULL DEFAULT 0,
      gst_rate INTEGER NOT NULL DEFAULT 0,
      taxable_value REAL NOT NULL DEFAULT 0,
      cgst_amount REAL NOT NULL DEFAULT 0,
      sgst_amount REAL NOT NULL DEFAULT 0,
      igst_amount REAL NOT NULL DEFAULT 0,
      line_total REAL NOT NULL DEFAULT 0
    );

    CREATE TABLE IF NOT EXISTS payment_transactions (
      id TEXT PRIMARY KEY,
      receipt_number TEXT NOT NULL UNIQUE,
      party_id TEXT NOT NULL REFERENCES parties(id) ON DELETE RESTRICT,
      payment_date TEXT NOT NULL,
      amount REAL NOT NULL,
      mode TEXT NOT NULL CHECK (mode IN ('CASH', 'UPI', 'CARD', 'BANK_TRANSFER', 'CHEQUE')),
      reference_no TEXT NOT NULL DEFAULT '',
      notes TEXT NOT NULL DEFAULT '',
      created_at TEXT NOT NULL
    );

    CREATE TABLE IF NOT EXISTS payment_allocations (
      id TEXT PRIMARY KEY,
      payment_id TEXT NOT NULL REFERENCES payment_transactions(id) ON DELETE CASCADE,
      document_id TEXT NOT NULL REFERENCES billing_documents(id) ON DELETE CASCADE,
      allocated_amount REAL NOT NULL
    );

    CREATE TABLE IF NOT EXISTS stock_movements (
      id TEXT PRIMARY KEY,
      item_id TEXT NOT NULL REFERENCES billing_items(id) ON DELETE CASCADE,
      document_id TEXT REFERENCES billing_documents(id) ON DELETE SET NULL,
      movement_type TEXT NOT NULL CHECK (movement_type IN ('SALE', 'SALE_EDIT_REVERSAL', 'SALE_CANCEL_REVERSAL', 'CREDIT_NOTE_RETURN', 'MANUAL_ADJUSTMENT')),
      qty_delta REAL NOT NULL,
      balance_after REAL NOT NULL,
      note TEXT NOT NULL DEFAULT '',
      created_at TEXT NOT NULL
    );

    CREATE INDEX IF NOT EXISTS idx_billing_items_barcode ON billing_items(barcode);
    CREATE INDEX IF NOT EXISTS idx_billing_items_sku ON billing_items(sku);
    CREATE INDEX IF NOT EXISTS idx_billing_docs_type ON billing_documents(doc_type, doc_date DESC);
    CREATE INDEX IF NOT EXISTS idx_billing_docs_party ON billing_documents(party_id, status);
    CREATE INDEX IF NOT EXISTS idx_billing_lines_doc ON billing_document_lines(document_id);
    CREATE INDEX IF NOT EXISTS idx_pay_alloc_doc ON payment_allocations(document_id);
    CREATE INDEX IF NOT EXISTS idx_stock_mov_item ON stock_movements(item_id, created_at DESC);
  `);
}

export function seedBillingDefaults(db: DatabaseSync, syncFromStoreProducts = true): void {
  const now = new Date().toISOString();

  // 1. Default singleton billing store settings
  const settingsRow = db
    .prepare("SELECT id FROM billing_store_settings WHERE id = 'default'")
    .get() as { id: string } | undefined;
  if (!settingsRow) {
    db.prepare(
      `INSERT INTO billing_store_settings (
        id, business_name, tagline, address, city, state, pin_code, phone, email, gstin,
        upi_vpa, upi_merchant_name, updated_at
      ) VALUES ('default', ?, ?, ?, ?, ?, ?, ?, ?, '', ?, ?, ?)`
    ).run(
      "THE MYSTERY & BEAUTY OF THE OCEAN (MBO)",
      "A world of underwater wonders",
      "Milannagar, Rathtala, Kanchrapara",
      "Kanchrapara",
      "West Bengal",
      "743145",
      "+91 8240087372",
      "themysteryandbeautyoftheocean@gmail.com",
      "BHARATPE2E0V0J6X4F58370@unitype",
      "SOURAV PAUL",
      now
    );
  }

  // 2. Default Walk-in / Counter Customer party
  const walkIn = db
    .prepare("SELECT id FROM parties WHERE is_default_walk_in = 1 LIMIT 1")
    .get() as { id: string } | undefined;
  if (!walkIn) {
    db.prepare(
      `INSERT INTO parties (
        id, name, phone, email, billing_address, shipping_address, city, state, pin_code,
        gstin, opening_balance, current_balance, notes, is_default_walk_in, created_at, updated_at
      ) VALUES ('party-walkin', 'Walk-in / Counter Customer', '', '', 'Counter Pickup / Direct Store Sale', 'Counter Pickup', 'Kanchrapara', 'West Bengal', '743145', '', 0, 0, 'Default POS counter buyer', 1, ?, ?)`
    ).run(now, now);
  }

  // 3. Optionally seed billing_items from existing storefront catalog products if empty
  if (syncFromStoreProducts) {
    const countRow = db
      .prepare("SELECT COUNT(*) as cnt FROM billing_items")
      .get() as { cnt: number };
    const prodTable = db
      .prepare("SELECT name FROM sqlite_master WHERE type='table' AND name='products'")
      .get() as { name: string } | undefined;

    if (countRow.cnt === 0 && prodTable) {
      const storeProducts = db
        .prepare(
          `SELECT id, name, sku, product_type, unit_label, sale_price, stock, is_available
           FROM products
           WHERE is_deleted = 0
           ORDER BY name ASC`
        )
        .all() as {
        id: string;
        name: string;
        sku: string;
        product_type: string;
        unit_label: string;
        sale_price: number;
        stock: number;
        is_available: number;
      }[];

      const insertItem = db.prepare(
        `INSERT OR IGNORE INTO billing_items (
          id, name, sku, barcode, hsn_sac, category, base_unit, secondary_unit,
          conversion_factor, sale_price, secondary_sale_price, tax_type, gst_rate,
          track_stock, stock_qty, low_stock_threshold, batch_no, expiry_date, is_active, created_at, updated_at
        ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 'EXCLUSIVE', ?, 1, ?, 5, NULL, NULL, 1, ?, ?)`
      );

      storeProducts.forEach((p, idx) => {
        const isEquipOrFood = p.product_type === "Accessories" || p.product_type === "Food";
        const gstRate = isEquipOrFood ? 12 : 0;
        const hsn = isEquipOrFood ? "2309" : "0301";
        const rawUnit = (p.unit_label || "PCS").toUpperCase();
        const baseUnit = rawUnit.includes("PAIR")
          ? "PAIR"
          : rawUnit.includes("PACK")
          ? "PACK"
          : rawUnit.includes("KG")
          ? "KG"
          : "PCS";
        const barcode = `890${String(100001 + idx).padStart(6, "0")}`;
        insertItem.run(
          `bitem-${p.id}`,
          p.name,
          p.sku || `MBO-${idx + 101}`,
          barcode,
          hsn,
          p.product_type || "Aquarium",
          baseUnit,
          baseUnit === "PCS" || baseUnit === "PAIR" ? "BOX" : null,
          baseUnit === "PCS" || baseUnit === "PAIR" ? 10 : 1,
          Number(p.sale_price) || 0,
          null,
          gstRate,
          Math.max(0, Number(p.stock) || 0),
          now,
          now
        );
      });
    }
  }
}

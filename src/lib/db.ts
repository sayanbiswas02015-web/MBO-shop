import { DatabaseSync } from "node:sqlite";
import fs from "node:fs";
import path from "node:path";
import crypto from "node:crypto";
import bcrypt from "bcryptjs";
import { CATEGORIES, PRODUCTS, SEEDED_ORDERS } from "@/data/catalog";
import { ensureBillingSchema, seedBillingDefaults } from "@/lib/billing/billingSchema";
import type { ProductType } from "@/types/store";

const DATA_DIR = path.join(process.cwd(), "data");
const DB_PATH = path.join(DATA_DIR, "mbo.sqlite");

const globalForDb = globalThis as unknown as {
  __mboDb?: DatabaseSync;
  __mboDbReady?: boolean;
};

function mapCategoryToProductType(slug: string): ProductType {
  switch (slug) {
    case "shrimp":
      return "Shrimp";
    case "snails":
      return "Snails";
    case "aquatic-plants":
    case "stem-plants":
    case "rhizome-plants":
    case "moss-carpets":
      return "Plants";
    case "fish-food":
      return "Food";
    case "accessories":
      return "Accessories";
    case "combos":
      return "Combo";
    case "crayfish":
      return "Crayfish";
    default:
      return "Live Fish";
  }
}

function initSchema(db: DatabaseSync) {
  db.exec(`
    PRAGMA journal_mode = WAL;
    PRAGMA busy_timeout = 5000;
    PRAGMA foreign_keys = ON;

    CREATE TABLE IF NOT EXISTS admin_users (
      id TEXT PRIMARY KEY,
      username TEXT NOT NULL UNIQUE,
      email TEXT NOT NULL UNIQUE,
      name TEXT NOT NULL,
      role TEXT NOT NULL DEFAULT 'super_admin' CHECK (role IN ('super_admin', 'manager', 'staff')),
      password_hash TEXT NOT NULL,
      is_active INTEGER NOT NULL DEFAULT 1,
      last_login_at TEXT,
      created_at TEXT NOT NULL
    );

    CREATE TABLE IF NOT EXISTS admin_sessions (
      id TEXT PRIMARY KEY,
      admin_id TEXT NOT NULL REFERENCES admin_users(id) ON DELETE CASCADE,
      token_hash TEXT NOT NULL UNIQUE,
      expires_at TEXT NOT NULL,
      last_activity_at TEXT NOT NULL,
      ip_address TEXT,
      user_agent TEXT,
      created_at TEXT NOT NULL
    );

    CREATE TABLE IF NOT EXISTS login_rate_limits (
      ip_key TEXT PRIMARY KEY,
      attempts INTEGER NOT NULL DEFAULT 0,
      first_attempt_at TEXT NOT NULL,
      locked_until TEXT
    );

    CREATE TABLE IF NOT EXISTS password_reset_requests (
      id TEXT PRIMARY KEY,
      admin_id TEXT NOT NULL REFERENCES admin_users(id) ON DELETE CASCADE,
      email TEXT NOT NULL,
      token_hash TEXT NOT NULL UNIQUE,
      expires_at TEXT NOT NULL,
      used_at TEXT,
      created_at TEXT NOT NULL
    );

    CREATE TABLE IF NOT EXISTS categories (
      id TEXT PRIMARY KEY,
      slug TEXT NOT NULL UNIQUE,
      name TEXT NOT NULL,
      description TEXT NOT NULL DEFAULT '',
      image TEXT NOT NULL DEFAULT '/images/products/guppy.jpg',
      parent_id TEXT REFERENCES categories(id) ON DELETE SET NULL,
      is_visible INTEGER NOT NULL DEFAULT 1,
      is_story_visible INTEGER NOT NULL DEFAULT 1,
      sort_order INTEGER NOT NULL DEFAULT 0,
      created_at TEXT NOT NULL,
      updated_at TEXT NOT NULL
    );

    CREATE TABLE IF NOT EXISTS products (
      id TEXT PRIMARY KEY,
      slug TEXT NOT NULL UNIQUE,
      sku TEXT NOT NULL UNIQUE,
      name TEXT NOT NULL,
      unit_label TEXT NOT NULL DEFAULT '1 Piece',
      product_type TEXT NOT NULL DEFAULT 'Live Fish',
      category_id TEXT REFERENCES categories(id) ON DELETE SET NULL,
      subcategory_id TEXT REFERENCES categories(id) ON DELETE SET NULL,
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
      status TEXT NOT NULL DEFAULT 'published' CHECK (status IN ('draft', 'published')),
      is_live_stock INTEGER NOT NULL DEFAULT 1,
      is_popular INTEGER NOT NULL DEFAULT 0,
      is_trending INTEGER NOT NULL DEFAULT 0,
      is_new INTEGER NOT NULL DEFAULT 0,
      sold_recently INTEGER NOT NULL DEFAULT 0,
      shipping_info TEXT NOT NULL DEFAULT 'Chargeable Pan-India insulated oxygenated packaging. Mon-Thu live dispatch.',
      video_url TEXT NOT NULL DEFAULT '',
      care_guide_json TEXT NOT NULL DEFAULT '{}',
      reviews_json TEXT NOT NULL DEFAULT '[]',
      is_deleted INTEGER NOT NULL DEFAULT 0,
      created_at TEXT NOT NULL,
      updated_at TEXT NOT NULL
    );

    CREATE TABLE IF NOT EXISTS product_images (
      id TEXT PRIMARY KEY,
      product_id TEXT NOT NULL REFERENCES products(id) ON DELETE CASCADE,
      url TEXT NOT NULL,
      storage_provider TEXT NOT NULL DEFAULT 'local',
      sort_order INTEGER NOT NULL DEFAULT 0,
      created_at TEXT NOT NULL
    );

    CREATE TABLE IF NOT EXISTS product_variations (
      id TEXT PRIMARY KEY,
      product_id TEXT NOT NULL REFERENCES products(id) ON DELETE CASCADE,
      label TEXT NOT NULL,
      size_detail TEXT NOT NULL DEFAULT '',
      regular_price REAL NOT NULL,
      selling_price REAL NOT NULL,
      purchase_price REAL NOT NULL DEFAULT 0,
      stock INTEGER NOT NULL DEFAULT 0,
      sku TEXT NOT NULL,
      sort_order INTEGER NOT NULL DEFAULT 0
    );

    CREATE TABLE IF NOT EXISTS customers (
      id TEXT PRIMARY KEY,
      name TEXT NOT NULL,
      email TEXT NOT NULL UNIQUE,
      phone TEXT NOT NULL,
      whatsapp TEXT NOT NULL DEFAULT '',
      address TEXT NOT NULL DEFAULT '',
      city TEXT NOT NULL DEFAULT '',
      state TEXT NOT NULL DEFAULT '',
      pin_code TEXT NOT NULL DEFAULT '',
      created_at TEXT NOT NULL,
      updated_at TEXT NOT NULL
    );

    CREATE TABLE IF NOT EXISTS orders (
      id TEXT PRIMARY KEY,
      order_id TEXT NOT NULL UNIQUE,
      customer_id TEXT REFERENCES customers(id) ON DELETE SET NULL,
      customer_name TEXT NOT NULL,
      email TEXT NOT NULL,
      phone TEXT NOT NULL,
      whatsapp TEXT NOT NULL DEFAULT '',
      address TEXT NOT NULL,
      city TEXT NOT NULL,
      state TEXT NOT NULL,
      pin_code TEXT NOT NULL,
      subtotal REAL NOT NULL,
      shipping_charge REAL NOT NULL DEFAULT 0,
      shipping_expense_actual REAL NOT NULL DEFAULT 0,
      packaging_expense REAL NOT NULL DEFAULT 0,
      discount REAL NOT NULL DEFAULT 0,
      coupon_code TEXT,
      refund_amount REAL NOT NULL DEFAULT 0,
      advance_paid REAL NOT NULL DEFAULT 0,
      cod_balance_due REAL NOT NULL DEFAULT 0,
      total_amount REAL NOT NULL,
      total_purchase_cost REAL NOT NULL DEFAULT 0,
      payment_method TEXT NOT NULL,
      payment_status TEXT NOT NULL DEFAULT 'Paid' CHECK (payment_status IN ('Paid', 'Pending', 'Refunded', 'Failed')),
      status TEXT NOT NULL DEFAULT 'Pending' CHECK (status IN ('Pending', 'Confirmed', 'Processing', 'Shipped', 'Delivered', 'Completed', 'Cancelled', 'Refunded')),
      dispatch_date TEXT NOT NULL DEFAULT 'Next Mon-Thu Live Dispatch Window',
      courier_partner TEXT NOT NULL DEFAULT 'MBO Express Insulated Priority',
      tracking_number TEXT NOT NULL DEFAULT '',
      order_notes TEXT NOT NULL DEFAULT '',
      sale_channel TEXT NOT NULL DEFAULT 'online' CHECK (sale_channel IN ('online', 'offline')),
      is_unread_admin INTEGER NOT NULL DEFAULT 1,
      stock_restored INTEGER NOT NULL DEFAULT 0,
      created_at TEXT NOT NULL,
      updated_at TEXT NOT NULL
    );

    CREATE TABLE IF NOT EXISTS order_items (
      id TEXT PRIMARY KEY,
      order_db_id TEXT NOT NULL REFERENCES orders(id) ON DELETE CASCADE,
      product_id TEXT REFERENCES products(id) ON DELETE SET NULL,
      variation_id TEXT REFERENCES product_variations(id) ON DELETE SET NULL,
      product_name TEXT NOT NULL,
      product_image TEXT NOT NULL DEFAULT '',
      variation_label TEXT NOT NULL DEFAULT '',
      unit_label TEXT NOT NULL DEFAULT '',
      quantity INTEGER NOT NULL,
      selling_price REAL NOT NULL,
      purchase_price REAL NOT NULL DEFAULT 0,
      line_total REAL NOT NULL
    );

    CREATE TABLE IF NOT EXISTS order_status_history (
      id TEXT PRIMARY KEY,
      order_db_id TEXT NOT NULL REFERENCES orders(id) ON DELETE CASCADE,
      from_status TEXT,
      to_status TEXT NOT NULL,
      note TEXT NOT NULL DEFAULT '',
      changed_by TEXT NOT NULL DEFAULT 'System',
      created_at TEXT NOT NULL
    );

    CREATE TABLE IF NOT EXISTS inventory_movements (
      id TEXT PRIMARY KEY,
      product_id TEXT NOT NULL REFERENCES products(id) ON DELETE CASCADE,
      variation_id TEXT REFERENCES product_variations(id) ON DELETE SET NULL,
      change_qty INTEGER NOT NULL,
      previous_stock INTEGER NOT NULL,
      new_stock INTEGER NOT NULL,
      reason TEXT NOT NULL,
      reference_id TEXT,
      actor TEXT NOT NULL DEFAULT 'System',
      created_at TEXT NOT NULL
    );

    CREATE TABLE IF NOT EXISTS payments (
      id TEXT PRIMARY KEY,
      order_db_id TEXT NOT NULL REFERENCES orders(id) ON DELETE CASCADE,
      gateway TEXT NOT NULL,
      transaction_ref TEXT NOT NULL,
      amount REAL NOT NULL,
      status TEXT NOT NULL DEFAULT 'Paid',
      created_at TEXT NOT NULL
    );

    CREATE TABLE IF NOT EXISTS expenses (
      id TEXT PRIMARY KEY,
      order_db_id TEXT REFERENCES orders(id) ON DELETE SET NULL,
      category TEXT NOT NULL,
      description TEXT NOT NULL DEFAULT '',
      amount REAL NOT NULL,
      expense_date TEXT NOT NULL,
      created_at TEXT NOT NULL
    );

    CREATE TABLE IF NOT EXISTS notifications (
      id TEXT PRIMARY KEY,
      order_db_id TEXT REFERENCES orders(id) ON DELETE CASCADE,
      order_code TEXT,
      channel TEXT NOT NULL CHECK (channel IN ('whatsapp', 'admin_alert', 'email')),
      recipient TEXT NOT NULL,
      template_name TEXT,
      payload_json TEXT NOT NULL,
      status TEXT NOT NULL DEFAULT 'pending' CHECK (status IN ('sent', 'failed', 'pending')),
      provider_message_id TEXT,
      error_message TEXT,
      attempts INTEGER NOT NULL DEFAULT 0,
      created_at TEXT NOT NULL,
      updated_at TEXT NOT NULL
    );

    CREATE TABLE IF NOT EXISTS wholesale_inquiries (
      id TEXT PRIMARY KEY,
      full_name TEXT NOT NULL,
      email TEXT NOT NULL,
      mobile TEXT NOT NULL,
      buyer_type TEXT NOT NULL,
      address_pin TEXT NOT NULL,
      requirements TEXT NOT NULL,
      created_at TEXT NOT NULL
    );

    CREATE TABLE IF NOT EXISTS contact_messages (
      id TEXT PRIMARY KEY,
      name TEXT NOT NULL,
      email TEXT NOT NULL,
      phone TEXT NOT NULL DEFAULT '',
      message TEXT NOT NULL,
      created_at TEXT NOT NULL
    );

    CREATE TABLE IF NOT EXISTS store_settings (
      key TEXT PRIMARY KEY,
      value TEXT NOT NULL,
      updated_at TEXT NOT NULL
    );

    CREATE TABLE IF NOT EXISTS stock_requests (
      id TEXT PRIMARY KEY,
      product_id TEXT REFERENCES products(id) ON DELETE SET NULL,
      product_name TEXT NOT NULL,
      variation_label TEXT NOT NULL DEFAULT '',
      customer_name TEXT NOT NULL,
      customer_phone TEXT NOT NULL,
      customer_email TEXT NOT NULL DEFAULT '',
      requested_qty INTEGER NOT NULL DEFAULT 1,
      needed_date TEXT NOT NULL,
      note TEXT NOT NULL DEFAULT '',
      status TEXT NOT NULL DEFAULT 'Pending' CHECK (status IN ('Pending', 'Notified', 'Fulfilled')),
      created_at TEXT NOT NULL
    );

    CREATE TABLE IF NOT EXISTS wasted_stock (
      id TEXT PRIMARY KEY,
      product_id TEXT NOT NULL REFERENCES products(id) ON DELETE CASCADE,
      variation_id TEXT REFERENCES product_variations(id) ON DELETE SET NULL,
      product_name TEXT NOT NULL,
      variation_label TEXT,
      quantity INTEGER NOT NULL,
      unit_purchase_cost REAL NOT NULL DEFAULT 0,
      total_loss_amount REAL NOT NULL DEFAULT 0,
      reason TEXT NOT NULL DEFAULT 'Fish Died / Tank Mortality',
      recorded_by TEXT NOT NULL DEFAULT 'Super Admin',
      recorded_at TEXT NOT NULL,
      created_at TEXT NOT NULL
    );

    CREATE TABLE IF NOT EXISTS payment_verifications (
      id TEXT PRIMARY KEY,
      payment_method TEXT NOT NULL,
      transaction_ref TEXT NOT NULL,
      payer_upi_id TEXT NOT NULL DEFAULT '',
      verified_amount REAL NOT NULL,
      customer_email TEXT NOT NULL DEFAULT '',
      status TEXT NOT NULL DEFAULT 'verified' CHECK (status IN ('verified', 'consumed', 'rejected')),
      used_order_id TEXT,
      created_at TEXT NOT NULL,
      expires_at TEXT NOT NULL
    );

    CREATE TABLE IF NOT EXISTS customer_accounts (
      id TEXT PRIMARY KEY,
      customer_id TEXT REFERENCES customers(id) ON DELETE SET NULL,
      name TEXT NOT NULL,
      email TEXT NOT NULL UNIQUE,
      phone TEXT NOT NULL DEFAULT '',
      password_hash TEXT NOT NULL,
      address TEXT NOT NULL DEFAULT '',
      city TEXT NOT NULL DEFAULT '',
      state TEXT NOT NULL DEFAULT 'West Bengal',
      pin_code TEXT NOT NULL DEFAULT '',
      wishlist_json TEXT NOT NULL DEFAULT '[]',
      is_active INTEGER NOT NULL DEFAULT 1,
      last_login_at TEXT,
      created_at TEXT NOT NULL,
      updated_at TEXT NOT NULL
    );

    CREATE TABLE IF NOT EXISTS customer_sessions (
      id TEXT PRIMARY KEY,
      account_id TEXT NOT NULL REFERENCES customer_accounts(id) ON DELETE CASCADE,
      token_hash TEXT NOT NULL UNIQUE,
      expires_at TEXT NOT NULL,
      ip_address TEXT,
      user_agent TEXT,
      created_at TEXT NOT NULL
    );

    CREATE TABLE IF NOT EXISTS customer_password_otps (
      id TEXT PRIMARY KEY,
      account_id TEXT NOT NULL REFERENCES customer_accounts(id) ON DELETE CASCADE,
      email TEXT NOT NULL,
      otp_hash TEXT NOT NULL,
      reset_token_hash TEXT,
      attempts INTEGER NOT NULL DEFAULT 0,
      verified_at TEXT,
      consumed_at TEXT,
      expires_at TEXT NOT NULL,
      created_at TEXT NOT NULL
    );

    CREATE TABLE IF NOT EXISTS monthly_reset_bins (
      id TEXT PRIMARY KEY,
      reset_month TEXT NOT NULL,
      summary_json TEXT NOT NULL,
      snapshot_json TEXT NOT NULL,
      reset_by TEXT NOT NULL,
      status TEXT NOT NULL DEFAULT 'in_bin' CHECK (status IN ('in_bin', 'restored')),
      restored_at TEXT,
      restored_by TEXT,
      created_at TEXT NOT NULL
    );

    CREATE TABLE IF NOT EXISTS coupons (
      id TEXT PRIMARY KEY,
      code TEXT NOT NULL UNIQUE,
      description TEXT NOT NULL DEFAULT '',
      type TEXT NOT NULL DEFAULT 'percent' CHECK (type IN ('percent', 'flat')),
      value REAL NOT NULL,
      min_subtotal REAL NOT NULL DEFAULT 0,
      max_discount REAL,
      is_active INTEGER NOT NULL DEFAULT 1,
      usage_count INTEGER NOT NULL DEFAULT 0,
      expires_at TEXT,
      created_at TEXT NOT NULL,
      updated_at TEXT NOT NULL
    );

    CREATE INDEX IF NOT EXISTS idx_products_cat ON products(category_id);
    CREATE INDEX IF NOT EXISTS idx_cust_acct_email ON customer_accounts(email);
    CREATE INDEX IF NOT EXISTS idx_cust_sess_token ON customer_sessions(token_hash);
    CREATE INDEX IF NOT EXISTS idx_cust_otp_email ON customer_password_otps(email, created_at DESC);
    CREATE INDEX IF NOT EXISTS idx_products_status ON products(status, is_deleted);
    CREATE INDEX IF NOT EXISTS idx_orders_status ON orders(status, created_at DESC);
    CREATE INDEX IF NOT EXISTS idx_orders_code ON orders(order_id);
    CREATE INDEX IF NOT EXISTS idx_notifications_order ON notifications(order_db_id, channel);
    CREATE INDEX IF NOT EXISTS idx_inv_product ON inventory_movements(product_id, created_at DESC);
    CREATE INDEX IF NOT EXISTS idx_monthly_bins_month ON monthly_reset_bins(reset_month, created_at DESC);
  `);

  // Idempotent migrations for existing databases
  const prodCols = db.prepare("PRAGMA table_info(products)").all() as { name: string }[];
  if (!prodCols.some((c) => c.name === "delivery_charge")) {
    db.exec("ALTER TABLE products ADD COLUMN delivery_charge REAL");
  }
  if (!prodCols.some((c) => c.name === "video_url")) {
    db.exec("ALTER TABLE products ADD COLUMN video_url TEXT NOT NULL DEFAULT ''");
  }
  const ordCols = db.prepare("PRAGMA table_info(orders)").all() as { name: string }[];
  if (!ordCols.some((c) => c.name === "sale_channel")) {
    db.exec("ALTER TABLE orders ADD COLUMN sale_channel TEXT NOT NULL DEFAULT 'online'");
  }
  if (!ordCols.some((c) => c.name === "advance_paid")) {
    db.exec("ALTER TABLE orders ADD COLUMN advance_paid REAL NOT NULL DEFAULT 0");
  }
  if (!ordCols.some((c) => c.name === "cod_balance_due")) {
    db.exec("ALTER TABLE orders ADD COLUMN cod_balance_due REAL NOT NULL DEFAULT 0");
  }

  // Upgrade orders CHECK constraint idempotently to allow 'Delivered'
  const ordSchemaRow = db
    .prepare("SELECT sql FROM sqlite_master WHERE type = 'table' AND name = 'orders'")
    .get() as { sql?: string } | undefined;
  if (ordSchemaRow?.sql && !ordSchemaRow.sql.includes("'Delivered'")) {
    db.exec("PRAGMA foreign_keys = OFF; BEGIN IMMEDIATE;");
    try {
      db.exec(`
        CREATE TABLE orders_migrated (
          id TEXT PRIMARY KEY,
          order_id TEXT NOT NULL UNIQUE,
          customer_id TEXT REFERENCES customers(id) ON DELETE SET NULL,
          customer_name TEXT NOT NULL,
          email TEXT NOT NULL,
          phone TEXT NOT NULL,
          whatsapp TEXT NOT NULL DEFAULT '',
          address TEXT NOT NULL,
          city TEXT NOT NULL,
          state TEXT NOT NULL,
          pin_code TEXT NOT NULL,
          subtotal REAL NOT NULL,
          shipping_charge REAL NOT NULL DEFAULT 0,
          shipping_expense_actual REAL NOT NULL DEFAULT 0,
          packaging_expense REAL NOT NULL DEFAULT 0,
          discount REAL NOT NULL DEFAULT 0,
          coupon_code TEXT,
          refund_amount REAL NOT NULL DEFAULT 0,
          advance_paid REAL NOT NULL DEFAULT 0,
          cod_balance_due REAL NOT NULL DEFAULT 0,
          total_amount REAL NOT NULL,
          total_purchase_cost REAL NOT NULL DEFAULT 0,
          payment_method TEXT NOT NULL,
          payment_status TEXT NOT NULL DEFAULT 'Paid' CHECK (payment_status IN ('Paid', 'Pending', 'Refunded', 'Failed')),
          status TEXT NOT NULL DEFAULT 'Pending' CHECK (status IN ('Pending', 'Confirmed', 'Processing', 'Shipped', 'Delivered', 'Completed', 'Cancelled', 'Refunded')),
          dispatch_date TEXT NOT NULL DEFAULT 'Next Mon-Thu Live Dispatch Window',
          courier_partner TEXT NOT NULL DEFAULT 'MBO Express Insulated Priority',
          tracking_number TEXT NOT NULL DEFAULT '',
          order_notes TEXT NOT NULL DEFAULT '',
          sale_channel TEXT NOT NULL DEFAULT 'online' CHECK (sale_channel IN ('online', 'offline')),
          is_unread_admin INTEGER NOT NULL DEFAULT 1,
          stock_restored INTEGER NOT NULL DEFAULT 0,
          created_at TEXT NOT NULL,
          updated_at TEXT NOT NULL
        );
        INSERT INTO orders_migrated (
          id, order_id, customer_id, customer_name, email, phone, whatsapp, address, city, state, pin_code,
          subtotal, shipping_charge, shipping_expense_actual, packaging_expense, discount, coupon_code,
          refund_amount, advance_paid, cod_balance_due, total_amount, total_purchase_cost, payment_method, payment_status, status,
          dispatch_date, courier_partner, tracking_number, order_notes, sale_channel, is_unread_admin,
          stock_restored, created_at, updated_at
        )
        SELECT
          id, order_id, customer_id, customer_name, email, phone, whatsapp, address, city, state, pin_code,
          subtotal, shipping_charge, shipping_expense_actual, packaging_expense, discount, coupon_code,
          refund_amount, COALESCE(advance_paid, 0), COALESCE(cod_balance_due, 0), total_amount, total_purchase_cost, payment_method, payment_status, status,
          dispatch_date, courier_partner, tracking_number, order_notes, COALESCE(sale_channel, 'online'), is_unread_admin,
          stock_restored, created_at, updated_at
        FROM orders;
        DROP TABLE orders;
        ALTER TABLE orders_migrated RENAME TO orders;
        CREATE INDEX IF NOT EXISTS idx_orders_status ON orders(status, created_at DESC);
        CREATE INDEX IF NOT EXISTS idx_orders_code ON orders(order_id);
      `);
      db.exec("COMMIT");
    } catch (err) {
      db.exec("ROLLBACK");
      throw err;
    } finally {
      db.exec("PRAGMA foreign_keys = ON;");
    }
  }
}

function seedIfEmpty(db: DatabaseSync) {
  const now = new Date().toISOString();

  // 1. Seed or enforce immutable default Admin User from environment
  const adminCount = db.prepare("SELECT COUNT(*) as cnt FROM admin_users").get() as { cnt: number };
  const rawSeedPassword = process.env.ADMIN_SEED_PASSWORD || "";
  if (adminCount.cnt === 0) {
    const email = process.env.ADMIN_SEED_EMAIL || "themysteryandbeautyoftheocean@gmail.com";
    const username = process.env.ADMIN_SEED_USERNAME || "mboadmin";
    const initialPw = rawSeedPassword || crypto.randomBytes(16).toString("hex");
    const hash = bcrypt.hashSync(initialPw, 10);
    db.prepare(
      `INSERT INTO admin_users (id, username, email, name, role, password_hash, is_active, created_at)
       VALUES (?, ?, ?, ?, ?, ?, 1, ?)`
    ).run("admin-root-1", username, email.toLowerCase(), "MBO Store Owner", "super_admin", hash, now);
  } else if (process.env.ADMIN_PASSWORD_IMMUTABLE === "true" && rawSeedPassword) {
    const customizedFlag = db
      .prepare("SELECT value FROM store_settings WHERE key = 'admin_password_customized'")
      .get() as { value: string } | undefined;
    if (customizedFlag?.value !== "true") {
      const rootAdmin = db
        .prepare("SELECT id, password_hash FROM admin_users WHERE id = 'admin-root-1'")
        .get() as { id: string; password_hash: string } | undefined;
      if (rootAdmin && !bcrypt.compareSync(rawSeedPassword, rootAdmin.password_hash)) {
        db.prepare("UPDATE admin_users SET password_hash = ? WHERE id = 'admin-root-1'").run(
          bcrypt.hashSync(rawSeedPassword, 10)
        );
      }
    }
  }

  // 2. Seed store settings
  const settingsDefaults: [string, string][] = [
    ["default_packaging_cost", "35"],
    ["low_stock_threshold", "5"],
    ["notification_sound", "true"],
    ["whatsapp_owner_phone", process.env.WHATSAPP_OWNER_PHONE || "918240087372"],
    ["session_idle_minutes", process.env.ADMIN_SESSION_IDLE_MINUTES || "30"],
    ["delivery_radius_km", "30"],
    ["store_lat", "22.9442"],
    ["store_lng", "88.4335"],
    ["store_location_label", "Milannagar, Rathtala, Kanchrapara"],
    ["store_pin_code", "743145"],
  ];
  const upsertSetting = db.prepare(
    "INSERT OR IGNORE INTO store_settings (key, value, updated_at) VALUES (?, ?, ?)"
  );
  for (const [k, v] of settingsDefaults) {
    upsertSetting.run(k, v, now);
  }

  // 2b. Seed default promo coupons if table is empty
  const couponCount = db.prepare("SELECT COUNT(*) as cnt FROM coupons").get() as { cnt: number };
  if (couponCount.cnt === 0) {
    const insertCoupon = db.prepare(
      `INSERT OR IGNORE INTO coupons (
        id, code, description, type, value, min_subtotal, max_discount, is_active, usage_count, expires_at, created_at, updated_at
      ) VALUES (?, ?, ?, ?, ?, ?, NULL, 1, 0, NULL, ?, ?)`
    );
    insertCoupon.run("cpn-mbo10", "MBO10", "10% OFF your first aquarium order", "percent", 10, 0, now, now);
    insertCoupon.run("cpn-ocean150", "OCEAN150", "₹150 OFF on orders above ₹1,500", "flat", 150, 1500, now, now);
  }

  // 3. Seed Categories
  const catCount = db.prepare("SELECT COUNT(*) as cnt FROM categories").get() as { cnt: number };
  if (catCount.cnt === 0) {
    const insertCat = db.prepare(
      `INSERT INTO categories (id, slug, name, description, image, parent_id, is_visible, is_story_visible, sort_order, created_at, updated_at)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`
    );
    const slugToId = new Map<string, string>();
    CATEGORIES.forEach((c, idx) => {
      const id = `cat-${c.slug}`;
      slugToId.set(c.slug, id);
      if (!c.parentSlug) {
        insertCat.run(
          id,
          c.slug,
          c.name,
          c.description,
          c.image,
          null,
          1,
          c.isStoryVisible ? 1 : 0,
          idx,
          now,
          now
        );
      }
    });
    CATEGORIES.forEach((c, idx) => {
      if (c.parentSlug) {
        const id = `cat-${c.slug}`;
        const parentId = slugToId.get(c.parentSlug) || null;
        insertCat.run(
          id,
          c.slug,
          c.name,
          c.description,
          c.image,
          parentId,
          1,
          c.isStoryVisible ? 1 : 0,
          idx,
          now,
          now
        );
      }
    });
  }

  // 4. Seed Products, Images & Size Variations
  const prodCount = db.prepare("SELECT COUNT(*) as cnt FROM products").get() as { cnt: number };
  if (prodCount.cnt === 0) {
    const insertProd = db.prepare(
      `INSERT INTO products (
        id, slug, sku, name, unit_label, product_type, category_id, subcategory_id,
        short_description, description, regular_price, sale_price, purchase_price,
        stock, size_details, weight_grams, is_available, is_featured, status,
        is_live_stock, is_popular, is_trending, is_new, sold_recently,
        shipping_info, care_guide_json, reviews_json, is_deleted, created_at, updated_at
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 'published', ?, ?, ?, ?, ?, ?, ?, ?, 0, ?, ?)`
    );
    const insertImg = db.prepare(
      `INSERT INTO product_images (id, product_id, url, storage_provider, sort_order, created_at)
       VALUES (?, ?, ?, 'local', ?, ?)`
    );
    const insertVar = db.prepare(
      `INSERT INTO product_variations (id, product_id, label, size_detail, regular_price, selling_price, purchase_price, stock, sku, sort_order)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`
    );
    const insertMove = db.prepare(
      `INSERT INTO inventory_movements (id, product_id, variation_id, change_qty, previous_stock, new_stock, reason, reference_id, actor, created_at)
       VALUES (?, ?, NULL, ?, 0, ?, 'Initial Catalog Seed', NULL, 'System', ?)`
    );

    PRODUCTS.forEach((p, idx) => {
      const catId = `cat-${p.categorySlug}`;
      const subId = p.subcategorySlug ? `cat-${p.subcategorySlug}` : null;
      const sku = `MBO-${String(idx + 101).padStart(4, "0")}`;
      const purchasePrice = Math.round(p.salePrice * 0.6);
      const prodType = mapCategoryToProductType(p.categorySlug);

      insertProd.run(
        p.id,
        p.slug,
        sku,
        p.name,
        p.unitLabel,
        prodType,
        catId,
        subId,
        p.shortDescription,
        p.description,
        p.regularPrice,
        p.salePrice,
        purchasePrice,
        p.stock,
        p.unitLabel,
        p.isLiveStock ? 350 : 250,
        p.stock > 0 ? 1 : 0,
        p.isPopular ? 1 : 0,
        p.isLiveStock ? 1 : 0,
        p.isPopular ? 1 : 0,
        p.isTrending ? 1 : 0,
        p.isNew ? 1 : 0,
        p.soldRecently,
        "Chargeable Pan-India insulated oxygenated packaging. Mon-Thu live dispatch.",
        JSON.stringify(p.careGuide),
        JSON.stringify(p.reviews || []),
        now,
        now
      );

      p.images.forEach((url, imgIdx) => {
        insertImg.run(`img-${p.id}-${imgIdx}`, p.id, url, imgIdx, now);
      });

      // Add multi-size variations for live fish to showcase full variation support
      if (prodType === "Live Fish" && p.stock > 0) {
        const sStock = Math.max(2, Math.floor(p.stock * 0.4));
        const mStock = Math.max(2, Math.floor(p.stock * 0.4));
        const lStock = Math.max(1, p.stock - sStock - mStock);
        insertVar.run(
          `var-${p.id}-s`,
          p.id,
          "Small – 2 cm",
          "2 cm juvenile",
          Math.round(p.regularPrice * 0.9),
          Math.round(p.salePrice * 0.9),
          Math.round(purchasePrice * 0.9),
          sStock,
          `${sku}-S`,
          0
        );
        insertVar.run(
          `var-${p.id}-m`,
          p.id,
          "Medium – 3 cm",
          "3 cm standard",
          p.regularPrice,
          p.salePrice,
          purchasePrice,
          mStock,
          `${sku}-M`,
          1
        );
        insertVar.run(
          `var-${p.id}-l`,
          p.id,
          "Large – 5 cm",
          "5 cm show size",
          Math.round(p.regularPrice * 1.25),
          Math.round(p.salePrice * 1.25),
          Math.round(purchasePrice * 1.25),
          lStock,
          `${sku}-L`,
          2
        );
      }

      if (p.stock > 0) {
        insertMove.run(`mov-seed-${p.id}`, p.id, p.stock, p.stock, now);
      }
    });
  }

  // 5. Seed initial sample Order & Customer for tracking & P&L baseline
  const orderCount = db.prepare("SELECT COUNT(*) as cnt FROM orders").get() as { cnt: number };
  if (orderCount.cnt === 0 && SEEDED_ORDERS.length > 0) {
    const o = SEEDED_ORDERS[0];
    const custId = "cust-seed-1";
    db.prepare(
      `INSERT INTO customers (id, name, email, phone, whatsapp, address, city, state, pin_code, created_at, updated_at)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`
    ).run(
      custId,
      o.customerName,
      o.email,
      o.phone,
      o.phone,
      o.address,
      o.city,
      o.state,
      o.pinCode,
      o.createdAt,
      now
    );

    const orderDbId = "ord-seed-1042";
    const purchaseCost = o.items.reduce((acc, it) => acc + Math.round(it.price * 0.6) * it.quantity, 0);

    db.prepare(
      `INSERT INTO orders (
        id, order_id, customer_id, customer_name, email, phone, whatsapp, address, city, state, pin_code,
        subtotal, shipping_charge, shipping_expense_actual, packaging_expense, discount, coupon_code,
        refund_amount, total_amount, total_purchase_cost, payment_method, payment_status, status,
        dispatch_date, courier_partner, tracking_number, order_notes, is_unread_admin, stock_restored, created_at, updated_at
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 0, ?, ?, ?, 'Paid', 'Shipped', ?, ?, ?, '', 0, 0, ?, ?)`
    ).run(
      orderDbId,
      o.orderId,
      custId,
      o.customerName,
      o.email,
      o.phone,
      o.phone,
      o.address,
      o.city,
      o.state,
      o.pinCode,
      o.subtotal,
      o.shippingFee,
      Math.round(o.shippingFee * 0.85),
      35,
      o.discount,
      o.couponCode || null,
      o.total,
      purchaseCost,
      o.paymentMethod,
      o.dispatchDate,
      o.courierPartner,
      o.trackingNumber,
      o.createdAt,
      now
    );

    const insertItem = db.prepare(
      `INSERT INTO order_items (id, order_db_id, product_id, variation_id, product_name, product_image, variation_label, unit_label, quantity, selling_price, purchase_price, line_total)
       VALUES (?, ?, ?, NULL, ?, ?, 'Medium – 3 cm', ?, ?, ?, ?, ?)`
    );
    o.items.forEach((it, idx) => {
      insertItem.run(
        `oi-seed-${idx}`,
        orderDbId,
        it.productId,
        it.name,
        it.image,
        it.unitLabel,
        it.quantity,
        it.price,
        Math.round(it.price * 0.6),
        it.price * it.quantity
      );
    });

    db.prepare(
      `INSERT INTO order_status_history (id, order_db_id, from_status, to_status, note, changed_by, created_at)
       VALUES (?, ?, NULL, 'Shipped', 'Seeded express air dispatch order', 'System', ?)`
    ).run("osh-seed-1", orderDbId, o.createdAt);

    db.prepare(
      `INSERT INTO payments (id, order_db_id, gateway, transaction_ref, amount, status, created_at)
       VALUES (?, ?, 'Razorpay UPI', ?, ?, 'Paid', ?)`
    ).run("pay-seed-1", orderDbId, `RZP-${o.orderId}`, o.total, o.createdAt);

    db.prepare(
      `INSERT INTO expenses (id, order_db_id, category, description, amount, expense_date, created_at)
       VALUES (?, ?, 'Packaging & Oxygen', 'Insulated thermocol box + medical oxygen', 35, ?, ?)`
    ).run("exp-seed-1", orderDbId, o.createdAt.slice(0, 10), o.createdAt);
  }

  // 6. Seed initial wholesale inquiry
  const whCount = db.prepare("SELECT COUNT(*) as cnt FROM wholesale_inquiries").get() as { cnt: number };
  if (whCount.cnt === 0) {
    db.prepare(
      `INSERT INTO wholesale_inquiries (id, full_name, email, mobile, buyer_type, address_pin, requirements, created_at)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?)`
    ).run(
      "wh-seed-101",
      "Subhankar Aqua Pet Mart",
      "subhankar.aquatics@example.com",
      "9831044556",
      "Aquarium Retailer",
      "Siliguri, West Bengal - 734001",
      "40 pairs Full Red Albino Guppy, 25 Halfmoon Bettas, 150 Cherry Shrimp",
      now
    );
  }
}

export function getDb(): DatabaseSync {
  if (!globalForDb.__mboDb) {
    if (!fs.existsSync(DATA_DIR)) {
      fs.mkdirSync(DATA_DIR, { recursive: true });
    }
    const db = new DatabaseSync(DB_PATH);
    globalForDb.__mboDb = db;
  }
  if (!globalForDb.__mboDbReady) {
    initSchema(globalForDb.__mboDb);
    ensureBillingSchema(globalForDb.__mboDb);
    seedIfEmpty(globalForDb.__mboDb);
    seedBillingDefaults(globalForDb.__mboDb, true);
    globalForDb.__mboDbReady = true;
  }
  return globalForDb.__mboDb;
}

export function makeId(prefix: string): string {
  return `${prefix}-${crypto.randomUUID().slice(0, 12)}`;
}

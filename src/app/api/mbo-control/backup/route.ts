import crypto from "node:crypto";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { NextRequest, NextResponse } from "next/server";
import { requireAdmin } from "@/lib/auth";
import { getDb } from "@/lib/db";

export const dynamic = "force-dynamic";

export async function GET(req: NextRequest) {
  const auth = await requireAdmin(["super_admin"]);
  if ("error" in auth) return auth.error;

  const format = req.nextUrl.searchParams.get("format") || "sqlite";
  const db = getDb();
  const stamp = new Date().toISOString().slice(0, 10);

  if (format === "json") {
    // Export sanitized non-credential operational snapshot
    const snapshot = {
      exportedAt: new Date().toISOString(),
      exportedBy: auth.admin.email,
      categories: db.prepare("SELECT * FROM categories").all(),
      products: db.prepare("SELECT * FROM products").all(),
      productVariations: db.prepare("SELECT * FROM product_variations").all(),
      orders: db.prepare("SELECT * FROM orders").all(),
      orderItems: db.prepare("SELECT * FROM order_items").all(),
      customers: db.prepare("SELECT * FROM customers").all(),
      inventoryMovements: db.prepare("SELECT * FROM inventory_movements").all(),
      wastedStock: db.prepare("SELECT * FROM wasted_stock").all(),
      stockRequests: db.prepare("SELECT * FROM stock_requests").all(),
      billingParties: db.prepare("SELECT * FROM parties").all(),
      billingItems: db.prepare("SELECT * FROM billing_items").all(),
      billingDocuments: db.prepare("SELECT * FROM billing_documents").all(),
      billingDocumentLines: db.prepare("SELECT * FROM billing_document_lines").all(),
      paymentTransactions: db.prepare("SELECT * FROM payment_transactions").all(),
    };

    return new NextResponse(JSON.stringify(snapshot, null, 2), {
      status: 200,
      headers: {
        "Content-Type": "application/json; charset=utf-8",
        "Content-Disposition": `attachment; filename="mbo-backup-${stamp}.json"`,
      },
    });
  }

  // SQLite consistent hot backup using VACUUM INTO
  const tempFile = path.join(
    os.tmpdir(),
    `mbo-backup-${stamp}-${crypto.randomBytes(6).toString("hex")}.sqlite`
  );
  try {
    const escapedPath = tempFile.replace(/'/g, "''");
    db.exec(`VACUUM INTO '${escapedPath}'`);
    const fileBuf = fs.readFileSync(tempFile);
    return new NextResponse(fileBuf, {
      status: 200,
      headers: {
        "Content-Type": "application/x-sqlite3",
        "Content-Disposition": `attachment; filename="mbo-backup-${stamp}.sqlite"`,
        "Content-Length": String(fileBuf.byteLength),
      },
    });
  } finally {
    try {
      if (fs.existsSync(tempFile)) fs.unlinkSync(tempFile);
    } catch {
      // ignore temp cleanup warning
    }
  }
}

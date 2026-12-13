import { NextRequest, NextResponse } from "next/server";
import { requireAdmin } from "@/lib/auth";
import { getDb, makeId } from "@/lib/db";

export async function PATCH(req: NextRequest) {
  const auth = await requireAdmin(["super_admin", "manager"]);
  if ("error" in auth) return auth.error;

  const body = (await req.json()) as {
    settings?: Record<string, string>;
    expense?: { category: string; description: string; amount: number; expenseDate?: string };
  };
  const db = getDb();
  const now = new Date().toISOString();

  if (body.settings) {
    const stmt = db.prepare(
      "INSERT INTO store_settings (key, value, updated_at) VALUES (?, ?, ?) ON CONFLICT(key) DO UPDATE SET value = excluded.value, updated_at = excluded.updated_at"
    );
    for (const [k, v] of Object.entries(body.settings)) {
      if (
        k === "smtp_pass_configured" ||
        k === "whatsapp_token_configured" ||
        k === "razorpay_secret_configured" ||
        k === "razorpay_webhook_secret_configured"
      ) {
        continue;
      }
      if (
        (k === "smtp_pass" ||
          k === "whatsapp_access_token" ||
          k === "razorpay_key_secret" ||
          k === "razorpay_webhook_secret") &&
        !String(v).trim()
      ) {
        continue;
      }
      stmt.run(k, String(v), now);
    }
  }

  if (body.expense && Number(body.expense.amount) > 0) {
    db.prepare(
      `INSERT INTO expenses (id, order_db_id, category, description, amount, expense_date, created_at)
       VALUES (?, NULL, ?, ?, ?, ?, ?)`
    ).run(
      makeId("exp"),
      body.expense.category.trim() || "Operations",
      body.expense.description.trim(),
      Number(body.expense.amount),
      body.expense.expenseDate || now.slice(0, 10),
      now
    );
  }

  return NextResponse.json({ ok: true });
}

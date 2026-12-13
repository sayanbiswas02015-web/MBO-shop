import { NextResponse } from "next/server";
import { getDb } from "@/lib/db";
import { resolveSmtpConfig } from "@/lib/mailer";
import { isRazorpayConfigured, resolveRazorpayConfig } from "@/lib/razorpay";

export const dynamic = "force-dynamic";

export async function GET() {
  try {
    const db = getDb();
    const ping = db.prepare("SELECT 1 as ok").get() as { ok: number };
    const integrity = db.prepare("PRAGMA quick_check").get() as { quick_check?: string };
    const counts = db
      .prepare(
        `SELECT
          (SELECT COUNT(*) FROM products WHERE is_deleted = 0) as products,
          (SELECT COUNT(*) FROM orders) as orders,
          (SELECT COUNT(*) FROM customers) as customers,
          (SELECT COUNT(*) FROM customer_accounts) as customerAccounts,
          (SELECT COUNT(*) FROM billing_documents) as billingDocuments,
          (SELECT COUNT(*) FROM billing_items) as billingItems`
      )
      .get() as Record<string, number>;

    const settingsRows = db
      .prepare("SELECT key, value FROM store_settings WHERE key LIKE 'whatsapp_%'")
      .all() as { key: string; value: string }[];
    const waMap = Object.fromEntries(settingsRows.map((r) => [r.key, r.value]));

    const smtp = resolveSmtpConfig();
    const smtpConfigured = Boolean(smtp.host && smtp.user && smtp.pass);
    const whatsappConfigured = Boolean(
      (process.env.WHATSAPP_PHONE_NUMBER_ID?.trim() || waMap.whatsapp_phone_number_id?.trim()) &&
        (process.env.WHATSAPP_ACCESS_TOKEN?.trim() || waMap.whatsapp_access_token?.trim())
    );
    const cloudinaryConfigured = Boolean(
      process.env.CLOUDINARY_CLOUD_NAME?.trim() &&
        process.env.CLOUDINARY_API_KEY?.trim() &&
        process.env.CLOUDINARY_API_SECRET?.trim()
    );
    const razorpayConfigured = isRazorpayConfigured();
    const paymentWebhookConfigured = Boolean(
      resolveRazorpayConfig().webhookSecret || process.env.PAYMENT_WEBHOOK_SECRET?.trim()
    );

    return NextResponse.json({
      status: ping.ok === 1 && integrity.quick_check === "ok" ? "healthy" : "degraded",
      timestamp: new Date().toISOString(),
      uptimeSeconds: Math.round(process.uptime()),
      nodeVersion: process.version,
      database: {
        engine: "sqlite",
        integrity: integrity.quick_check || "unknown",
        counts,
      },
      integrations: {
        smtpConfigured,
        whatsappConfigured,
        cloudinaryConfigured,
        razorpayConfigured,
        paymentWebhookConfigured,
      },
    });
  } catch (err) {
    return NextResponse.json(
      {
        status: "error",
        error: err instanceof Error ? err.message : "Health check failed",
      },
      { status: 500 }
    );
  }
}

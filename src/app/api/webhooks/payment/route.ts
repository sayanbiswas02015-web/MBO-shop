import { NextRequest, NextResponse } from "next/server";
import { getDb, makeId } from "@/lib/db";
import { resolveRazorpayConfig } from "@/lib/razorpay";
import { verifyHmacSha256 } from "@/lib/webhook-signature";

export async function POST(req: NextRequest) {
  try {
    const rzpSecret = resolveRazorpayConfig().webhookSecret;
    const genericSecret = process.env.PAYMENT_WEBHOOK_SECRET?.trim() || "";
    if (!rzpSecret && !genericSecret) {
      return NextResponse.json(
        { error: "Payment webhook secret is not configured on the server." },
        { status: 503 }
      );
    }

    const rawBody = await req.text();
    const rzpSig = req.headers.get("x-razorpay-signature") || "";
    const genSig = req.headers.get("x-webhook-signature") || "";

    const valid =
      (rzpSecret && verifyHmacSha256(rawBody, rzpSecret, rzpSig)) ||
      (genericSecret && verifyHmacSha256(rawBody, genericSecret, genSig));

    if (!valid) {
      return NextResponse.json({ error: "Invalid payment webhook signature." }, { status: 401 });
    }

    const payload = JSON.parse(rawBody) as {
      event?: string;
      orderId?: string;
      transactionRef?: string;
      amount?: number;
      gateway?: string;
      payload?: {
        payment?: {
          entity?: {
            id?: string;
            amount?: number;
            status?: string;
            notes?: { orderId?: string };
          };
        };
      };
    };

    const eventType = payload.event || "payment.captured";
    const rzpEntity = payload.payload?.payment?.entity;
    const txRef = (rzpEntity?.id || payload.transactionRef || "").trim();
    const orderCode = (rzpEntity?.notes?.orderId || payload.orderId || "").trim().replace(/^#/, "");
    const amount =
      rzpEntity?.amount !== undefined
        ? Math.round(Number(rzpEntity.amount) / 100)
        : Math.round(Number(payload.amount) || 0);

    const db = getDb();
    const now = new Date().toISOString();

    if (
      (eventType === "payment.captured" || eventType === "payment.authorized" || eventType === "PAID") &&
      orderCode
    ) {
      const order = db
        .prepare("SELECT id, order_id, payment_status, status FROM orders WHERE lower(order_id) = lower(?)")
        .get(orderCode) as
        | { id: string; order_id: string; payment_status: string; status: string }
        | undefined;

      if (order) {
        db.exec("BEGIN IMMEDIATE");
        try {
          if (order.payment_status !== "Paid") {
            db.prepare("UPDATE orders SET payment_status = 'Paid', updated_at = ? WHERE id = ?").run(
              now,
              order.id
            );
            db.prepare(
              "UPDATE payments SET status = 'Paid', transaction_ref = COALESCE(NULLIF(?, ''), transaction_ref) WHERE order_db_id = ?"
            ).run(txRef, order.id);
            db.prepare(
              `INSERT INTO order_status_history (id, order_db_id, from_status, to_status, note, changed_by, created_at)
               VALUES (?, ?, ?, ?, ?, 'Payment Webhook', ?)`
            ).run(
              makeId("osh"),
              order.id,
              order.status,
              order.status,
              `Gateway webhook confirmed payment (${txRef || eventType}, Rs. ${amount})`,
              now
            );
          }
          db.exec("COMMIT");
        } catch (err) {
          db.exec("ROLLBACK");
          throw err;
        }
        return NextResponse.json({ ok: true, matchedOrder: order.order_id, txRef });
      }
    }

    return NextResponse.json({ ok: true, event: eventType, recorded: false });
  } catch {
    return NextResponse.json({ error: "Invalid webhook payload." }, { status: 400 });
  }
}

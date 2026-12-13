import { NextRequest, NextResponse } from "next/server";
import { requireAdmin } from "@/lib/auth";
import { getDb } from "@/lib/db";
import {
  CustomerStatusWhatsAppPayload,
  dispatchCustomerBroadcastWhatsAppMessage,
  dispatchCustomerWhatsAppStatusNotification,
  dispatchOrderWhatsAppNotification,
} from "@/lib/whatsapp";

export async function POST(
  _req: NextRequest,
  context: { params: Promise<{ id: string }> }
) {
  const auth = await requireAdmin();
  if ("error" in auth) return auth.error;

  const { id } = await context.params;
  const db = getDb();
  const notif = db
    .prepare("SELECT id, order_db_id, channel, payload_json FROM notifications WHERE id = ?")
    .get(id) as
    | { id: string; order_db_id: string | null; channel: string; payload_json: string }
    | undefined;

  if (!notif || notif.channel !== "whatsapp") {
    return NextResponse.json({ error: "WhatsApp notification record not found." }, { status: 404 });
  }

  try {
    const parsed = JSON.parse(notif.payload_json) as Record<string, unknown>;

    if (parsed.kind === "customer_status") {
      const result = await dispatchCustomerWhatsAppStatusNotification(
        parsed as unknown as CustomerStatusWhatsAppPayload,
        notif.id
      );
      return NextResponse.json({ result });
    }

    if (parsed.kind === "broadcast") {
      const result = await dispatchCustomerBroadcastWhatsAppMessage(
        {
          phone: String(parsed.phone || ""),
          customerName: String(parsed.customerName || "Customer"),
          messageText: String(parsed.messageText || ""),
          campaignTag: String(parsed.campaignTag || "PROMO"),
        },
        notif.id
      );
      return NextResponse.json({ result });
    }

    const result = await dispatchOrderWhatsAppNotification(
      parsed as unknown as Parameters<typeof dispatchOrderWhatsAppNotification>[0],
      notif.id
    );
    return NextResponse.json({ result });
  } catch (err) {
    const msg = err instanceof Error ? err.message : "Failed to retry notification.";
    return NextResponse.json({ error: msg }, { status: 500 });
  }
}

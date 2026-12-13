import { NextRequest, NextResponse } from "next/server";
import { requireAdmin } from "@/lib/auth";
import { listAdminOrders, updateOrderAdmin } from "@/lib/store-service";
import {
  CustomerOrderWhatsAppEvent,
  dispatchCustomerWhatsAppStatusNotification,
} from "@/lib/whatsapp";
import { OrderStatus, PaymentStatus } from "@/types/store";

export async function PATCH(
  req: NextRequest,
  context: { params: Promise<{ id: string }> }
) {
  const auth = await requireAdmin();
  if ("error" in auth) return auth.error;

  try {
    const { id } = await context.params;
    const prevOrder = listAdminOrders().find((o) => o.dbId === id || o.orderId === id);

    const body = (await req.json()) as {
      status?: OrderStatus;
      paymentStatus?: PaymentStatus;
      trackingNumber?: string;
      courierPartner?: string;
      shippingFee?: number;
      refundAmount?: number;
      note?: string;
      markRead?: boolean;
    };

    updateOrderAdmin(id, body, auth.admin.name);
    const updated = listAdminOrders().find((o) => o.dbId === id || o.orderId === id);

    let whatsappNotification:
      | {
          eventType: CustomerOrderWhatsAppEvent;
          status: "sent" | "failed";
          recipient: string;
          errorMessage: string | null;
          waMeUrl: string;
        }
      | undefined;

    if (updated && updated.saleChannel !== "offline") {
      let eventType: CustomerOrderWhatsAppEvent | null = null;

      if (updated.status === "Confirmed" && prevOrder?.status !== "Confirmed") {
        eventType = "accepted";
      } else if (updated.status === "Cancelled" && prevOrder?.status !== "Cancelled") {
        eventType = "declined";
      } else if (
        (updated.status === "Delivered" || updated.status === "Completed") &&
        prevOrder?.status !== "Delivered" &&
        prevOrder?.status !== "Completed"
      ) {
        eventType = "delivered";
      } else if (
        (updated.status === "Refunded" && prevOrder?.status !== "Refunded") ||
        (body.paymentStatus === "Refunded" && prevOrder?.paymentStatus !== "Refunded")
      ) {
        eventType = "refunded";
      }

      if (eventType) {
        const waRes = await dispatchCustomerWhatsAppStatusNotification({
          orderDbId: updated.dbId,
          orderCode: updated.orderId,
          customerName: updated.customerName,
          customerPhone: updated.phone,
          customerWhatsapp: updated.whatsapp,
          eventType,
          totalAmount: updated.total,
          refundAmount: updated.refundAmount,
          paymentStatus: updated.paymentStatus,
          note: body.note,
        });
        whatsappNotification = {
          eventType,
          status: waRes.status,
          recipient: waRes.recipient,
          errorMessage: waRes.errorMessage,
          waMeUrl: waRes.waMeUrl,
        };
      }
    }

    return NextResponse.json({ order: updated, whatsappNotification });
  } catch (err) {
    const msg = err instanceof Error ? err.message : "Failed to update order.";
    return NextResponse.json({ error: msg }, { status: 400 });
  }
}

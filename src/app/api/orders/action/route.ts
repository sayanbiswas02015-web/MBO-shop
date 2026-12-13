import { NextRequest, NextResponse } from "next/server";
import { applyCustomerOrderAction } from "@/lib/store-service";
import { requireCustomer } from "@/lib/customer-auth";

export const dynamic = "force-dynamic";

export async function POST(req: NextRequest) {
  const auth = await requireCustomer();
  if ("error" in auth) return auth.error;

  try {
    const body = (await req.json()) as {
      orderId?: string;
      email?: string;
      action?: "cancel" | "confirm_delivered" | "request_refund";
      note?: string;
    };

    if (!body.orderId?.trim() || !body.action) {
      return NextResponse.json(
        { error: "orderId and action are required." },
        { status: 400 }
      );
    }

    const order = applyCustomerOrderAction({
      orderId: body.orderId,
      email: auth.customer.email,
      action: body.action,
      note: body.note,
    });

    return NextResponse.json({ ok: true, order });
  } catch (err) {
    const msg = err instanceof Error ? err.message : "Could not update order from portal.";
    return NextResponse.json({ error: msg }, { status: 400 });
  }
}

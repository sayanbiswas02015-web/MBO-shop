import { NextRequest, NextResponse } from "next/server";
import { trackPublicOrder } from "@/lib/store-service";
import { requireCustomer } from "@/lib/customer-auth";

export const dynamic = "force-dynamic";

export async function GET(req: NextRequest) {
  const auth = await requireCustomer();
  if ("error" in auth) return auth.error;

  const { searchParams } = new URL(req.url);
  const orderId = searchParams.get("orderId") || "";

  if (!orderId.trim()) {
    return NextResponse.json({ error: "Order ID is required." }, { status: 400 });
  }

  const order = trackPublicOrder(orderId, auth.customer.email);
  if (!order) {
    return NextResponse.json(
      { error: "No matching order found for your signed-in account." },
      { status: 404 }
    );
  }

  return NextResponse.json({ order });
}

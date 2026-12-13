import { NextRequest, NextResponse } from "next/server";
import { syncCustomerOrders } from "@/lib/store-service";
import { requireCustomer } from "@/lib/customer-auth";

export const dynamic = "force-dynamic";

export async function POST(_req: NextRequest) {
  const auth = await requireCustomer();
  if ("error" in auth) return auth.error;

  try {
    const orders = syncCustomerOrders({
      email: auth.customer.email,
      refs: [],
    });
    return NextResponse.json({ orders });
  } catch (err) {
    const msg = err instanceof Error ? err.message : "Could not sync customer orders.";
    return NextResponse.json({ error: msg }, { status: 400 });
  }
}

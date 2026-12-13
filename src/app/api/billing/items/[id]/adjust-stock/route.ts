import { NextRequest, NextResponse } from "next/server";
import { billingErrorResponse } from "@/lib/billing/apiError";
import { adjustBillingItemStock } from "@/lib/billing/billingService";

export const dynamic = "force-dynamic";

export async function POST(
  req: NextRequest,
  context: { params: Promise<{ id: string }> }
) {
  try {
    const { id } = await context.params;
    const body = (await req.json()) as { qtyDelta?: number; note?: string };
    const item = adjustBillingItemStock(id, {
      qtyDelta: Number(body.qtyDelta) || 0,
      note: body.note,
    });
    return NextResponse.json({ item });
  } catch (err) {
    return billingErrorResponse(err, "Failed to adjust stock.");
  }
}

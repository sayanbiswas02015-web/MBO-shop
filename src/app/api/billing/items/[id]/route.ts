import { NextRequest, NextResponse } from "next/server";
import { billingErrorResponse } from "@/lib/billing/apiError";
import {
  getBillingItemById,
  listStockMovements,
  updateBillingItem,
} from "@/lib/billing/billingService";

export const dynamic = "force-dynamic";

export async function GET(
  _req: NextRequest,
  context: { params: Promise<{ id: string }> }
) {
  try {
    const { id } = await context.params;
    const item = getBillingItemById(id);
    if (!item) return NextResponse.json({ error: "Item not found." }, { status: 404 });
    const movements = listStockMovements(id, 50);
    return NextResponse.json({ item, movements });
  } catch (err) {
    return billingErrorResponse(err, "Failed to load item.");
  }
}

export async function PUT(
  req: NextRequest,
  context: { params: Promise<{ id: string }> }
) {
  try {
    const { id } = await context.params;
    const body = await req.json();
    const item = updateBillingItem(id, body);
    return NextResponse.json({ item });
  } catch (err) {
    return billingErrorResponse(err, "Failed to update item.");
  }
}

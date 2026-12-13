import { NextRequest, NextResponse } from "next/server";
import { billingErrorResponse } from "@/lib/billing/apiError";
import {
  createBillingItem,
  listBillingItems,
  listStockMovements,
} from "@/lib/billing/billingService";

export const dynamic = "force-dynamic";

export async function GET(req: NextRequest) {
  try {
    const search = req.nextUrl.searchParams.get("search") || undefined;
    const category = req.nextUrl.searchParams.get("category") || undefined;
    const activeOnly = req.nextUrl.searchParams.get("activeOnly") === "true";
    const includeMovements = req.nextUrl.searchParams.get("includeMovements") === "true";

    const items = listBillingItems({ search, category, activeOnly });
    const movements = includeMovements ? listStockMovements(undefined, 100) : undefined;
    return NextResponse.json({ items, movements });
  } catch (err) {
    return billingErrorResponse(err, "Failed to load billing items.");
  }
}

export async function POST(req: NextRequest) {
  try {
    const body = await req.json();
    const item = createBillingItem(body);
    return NextResponse.json({ item }, { status: 201 });
  } catch (err) {
    return billingErrorResponse(err, "Failed to create item.");
  }
}

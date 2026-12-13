import { NextRequest, NextResponse } from "next/server";
import { billingErrorResponse } from "@/lib/billing/apiError";
import {
  listPaymentTransactions,
  recordPaymentIn,
} from "@/lib/billing/billingService";

export const dynamic = "force-dynamic";

export async function GET(req: NextRequest) {
  try {
    const sp = req.nextUrl.searchParams;
    const payments = listPaymentTransactions({
      partyId: sp.get("partyId") || undefined,
      fromDate: sp.get("fromDate") || undefined,
      toDate: sp.get("toDate") || undefined,
    });
    return NextResponse.json({ payments });
  } catch (err) {
    return billingErrorResponse(err, "Failed to load payments.");
  }
}

export async function POST(req: NextRequest) {
  try {
    const body = await req.json();
    const payment = recordPaymentIn(body);
    return NextResponse.json({ payment }, { status: 201 });
  } catch (err) {
    return billingErrorResponse(err, "Failed to record payment.");
  }
}

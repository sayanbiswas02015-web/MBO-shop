import { NextRequest, NextResponse } from "next/server";
import { billingErrorResponse } from "@/lib/billing/apiError";
import { getBillingReportsSummary } from "@/lib/billing/billingService";

export const dynamic = "force-dynamic";

export async function GET(req: NextRequest) {
  try {
    const sp = req.nextUrl.searchParams;
    const summary = getBillingReportsSummary(
      sp.get("fromDate") || undefined,
      sp.get("toDate") || undefined
    );
    return NextResponse.json({ summary });
  } catch (err) {
    return billingErrorResponse(err, "Failed to generate billing report summary.");
  }
}

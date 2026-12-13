import { NextRequest, NextResponse } from "next/server";
import { billingErrorResponse } from "@/lib/billing/apiError";
import { getBillingSettings, updateBillingSettings } from "@/lib/billing/billingService";

export const dynamic = "force-dynamic";

export async function GET() {
  try {
    const settings = getBillingSettings();
    return NextResponse.json({ settings });
  } catch (err) {
    return billingErrorResponse(err, "Failed to load billing settings.");
  }
}

export async function PUT(req: NextRequest) {
  try {
    const body = await req.json();
    const settings = updateBillingSettings(body);
    return NextResponse.json({ settings });
  } catch (err) {
    return billingErrorResponse(err, "Failed to update billing settings.");
  }
}

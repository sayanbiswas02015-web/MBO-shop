import { NextRequest, NextResponse } from "next/server";
import { billingErrorResponse } from "@/lib/billing/apiError";
import { cancelBillingDocument } from "@/lib/billing/billingService";

export const dynamic = "force-dynamic";

export async function POST(
  _req: NextRequest,
  context: { params: Promise<{ id: string }> }
) {
  try {
    const { id } = await context.params;
    const document = cancelBillingDocument(id);
    return NextResponse.json({ document });
  } catch (err) {
    return billingErrorResponse(err, "Failed to cancel document.");
  }
}

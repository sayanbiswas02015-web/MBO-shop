import { NextRequest, NextResponse } from "next/server";
import { billingErrorResponse } from "@/lib/billing/apiError";
import { convertQuoteToInvoice } from "@/lib/billing/billingService";
import { TenderInput } from "@/types/billing";

export const dynamic = "force-dynamic";

export async function POST(
  req: NextRequest,
  context: { params: Promise<{ id: string }> }
) {
  try {
    const { id } = await context.params;
    let tenders: TenderInput[] = [];
    try {
      const body = (await req.json()) as { tenders?: TenderInput[] };
      if (Array.isArray(body?.tenders)) tenders = body.tenders;
    } catch {
      // Optional empty JSON body allowed for 1-click conversion
    }
    const document = convertQuoteToInvoice(id, tenders);
    return NextResponse.json({ document }, { status: 201 });
  } catch (err) {
    return billingErrorResponse(err, "Failed to convert document to Sale Invoice.");
  }
}

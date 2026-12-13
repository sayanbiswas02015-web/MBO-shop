import { NextRequest, NextResponse } from "next/server";
import { billingErrorResponse } from "@/lib/billing/apiError";
import {
  createBillingDocument,
  listBillingDocuments,
} from "@/lib/billing/billingService";

export const dynamic = "force-dynamic";

export async function GET(req: NextRequest) {
  try {
    const sp = req.nextUrl.searchParams;
    const documents = listBillingDocuments({
      search: sp.get("search") || undefined,
      docType: sp.get("docType") || undefined,
      status: sp.get("status") || undefined,
      partyId: sp.get("partyId") || undefined,
      fromDate: sp.get("fromDate") || undefined,
      toDate: sp.get("toDate") || undefined,
    });
    return NextResponse.json({ documents });
  } catch (err) {
    return billingErrorResponse(err, "Failed to load billing documents.");
  }
}

export async function POST(req: NextRequest) {
  try {
    const body = await req.json();
    const document = createBillingDocument(body);
    return NextResponse.json({ document }, { status: 201 });
  } catch (err) {
    return billingErrorResponse(err, "Failed to create billing document.");
  }
}

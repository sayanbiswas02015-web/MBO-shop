import { NextRequest, NextResponse } from "next/server";
import { billingErrorResponse } from "@/lib/billing/apiError";
import {
  getBillingDocument,
  updateBillingDocument,
} from "@/lib/billing/billingService";

export const dynamic = "force-dynamic";

export async function GET(
  _req: NextRequest,
  context: { params: Promise<{ id: string }> }
) {
  try {
    const { id } = await context.params;
    const document = getBillingDocument(id);
    if (!document) return NextResponse.json({ error: "Document not found." }, { status: 404 });
    return NextResponse.json({ document });
  } catch (err) {
    return billingErrorResponse(err, "Failed to load document.");
  }
}

export async function PUT(
  req: NextRequest,
  context: { params: Promise<{ id: string }> }
) {
  try {
    const { id } = await context.params;
    const body = await req.json();
    const document = updateBillingDocument(id, body);
    return NextResponse.json({ document });
  } catch (err) {
    return billingErrorResponse(err, "Failed to update document.");
  }
}

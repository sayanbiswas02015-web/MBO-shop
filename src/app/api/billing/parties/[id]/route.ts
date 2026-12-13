import { NextRequest, NextResponse } from "next/server";
import { billingErrorResponse } from "@/lib/billing/apiError";
import { getPartyWithStatement, updateParty } from "@/lib/billing/billingService";

export const dynamic = "force-dynamic";

export async function GET(
  _req: NextRequest,
  context: { params: Promise<{ id: string }> }
) {
  try {
    const { id } = await context.params;
    const data = getPartyWithStatement(id);
    return NextResponse.json(data);
  } catch (err) {
    return billingErrorResponse(err, "Failed to load party ledger.");
  }
}

export async function PUT(
  req: NextRequest,
  context: { params: Promise<{ id: string }> }
) {
  try {
    const { id } = await context.params;
    const body = await req.json();
    const party = updateParty(id, body);
    return NextResponse.json({ party });
  } catch (err) {
    return billingErrorResponse(err, "Failed to update party.");
  }
}

import { NextRequest, NextResponse } from "next/server";
import { billingErrorResponse } from "@/lib/billing/apiError";
import { createParty, listParties } from "@/lib/billing/billingService";

export const dynamic = "force-dynamic";

export async function GET(req: NextRequest) {
  try {
    const search = req.nextUrl.searchParams.get("search") || undefined;
    const parties = listParties(search);
    return NextResponse.json({ parties });
  } catch (err) {
    return billingErrorResponse(err, "Failed to load parties.");
  }
}

export async function POST(req: NextRequest) {
  try {
    const body = await req.json();
    const party = createParty(body);
    return NextResponse.json({ party }, { status: 201 });
  } catch (err) {
    return billingErrorResponse(err, "Failed to create party.");
  }
}

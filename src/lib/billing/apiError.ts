import { NextResponse } from "next/server";

export function billingErrorResponse(err: unknown, fallbackMessage = "Billing request failed") {
  const msg = err instanceof Error ? err.message : fallbackMessage;
  const status = msg.toLowerCase().includes("not found") ? 404 : 400;
  return NextResponse.json({ error: msg }, { status });
}

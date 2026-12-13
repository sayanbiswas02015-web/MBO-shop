import { NextResponse } from "next/server";
import { isRazorpayConfigured, resolveRazorpayConfig } from "@/lib/razorpay";

export const dynamic = "force-dynamic";

export async function GET() {
  const cfg = resolveRazorpayConfig();
  return NextResponse.json({
    configured: isRazorpayConfigured(),
    keyId: isRazorpayConfigured() ? cfg.keyId : null,
  });
}

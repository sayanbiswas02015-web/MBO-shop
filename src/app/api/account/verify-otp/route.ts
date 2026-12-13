import { NextRequest, NextResponse } from "next/server";
import { verifyCustomerPasswordOtp } from "@/lib/customer-service";

export async function POST(req: NextRequest) {
  try {
    const body = (await req.json()) as { email?: string; otp?: string };
    const result = verifyCustomerPasswordOtp(body.email || "", body.otp || "");
    if (!result.ok) {
      return NextResponse.json({ error: result.error }, { status: result.status });
    }
    return NextResponse.json({
      ok: true,
      verified: true,
      email: result.email,
      resetToken: result.resetToken,
      message: "OTP verified! Please create your new password.",
    });
  } catch (err) {
    const msg = err instanceof Error ? err.message : "Could not verify OTP.";
    return NextResponse.json({ error: msg }, { status: 400 });
  }
}

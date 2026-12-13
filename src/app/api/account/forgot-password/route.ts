import { NextRequest, NextResponse } from "next/server";
import { checkLoginRateLimit, getClientIp, recordFailedLogin } from "@/lib/auth";
import { deleteCustomerPasswordOtp, issueCustomerPasswordOtp } from "@/lib/customer-service";
import { sendCustomerPasswordOtpEmail } from "@/lib/mailer";

function maskEmail(email: string): string {
  const parts = email.split("@");
  if (parts.length !== 2) return email;
  const local = parts[0];
  const visible = local.slice(0, Math.min(2, local.length));
  return `${visible}***@${parts[1]}`;
}

export async function POST(req: NextRequest) {
  try {
    const ip = getClientIp(req);
    const rate = checkLoginRateLimit(`cust-otp-req:${ip}`);
    if (!rate.allowed) {
      return NextResponse.json(
        {
          error: `Too many OTP requests. Please try again in ${Math.ceil(
            rate.retryAfterSeconds / 60
          )} minute(s).`,
        },
        { status: 429 }
      );
    }

    const body = (await req.json()) as { email?: string };
    recordFailedLogin(`cust-otp-req:${ip}`);

    const issued = issueCustomerPasswordOtp(body.email || "");
    if (!issued.ok) {
      return NextResponse.json({ error: issued.error }, { status: issued.status });
    }

    const mailRes = await sendCustomerPasswordOtpEmail({
      toEmail: issued.account.email,
      customerName: issued.account.name,
      otpCode: issued.otpCode,
      expiresMinutes: issued.expiresMinutes,
    });

    if (!mailRes.delivered) {
      deleteCustomerPasswordOtp(issued.otpId);
      const status = mailRes.mode === "unconfigured" ? 503 : 502;
      return NextResponse.json(
        {
          error:
            mailRes.error ||
            "Could not send verification OTP email. Please try again later.",
        },
        { status }
      );
    }

    return NextResponse.json({
      ok: true,
      email: issued.account.email,
      maskedEmail: maskEmail(issued.account.email),
      expiresMinutes: issued.expiresMinutes,
      message: `A 6-digit OTP has been sent to ${maskEmail(
        issued.account.email
      )}. Please enter it below to verify.`,
    });
  } catch (err) {
    const msg = err instanceof Error ? err.message : "Could not process OTP request.";
    return NextResponse.json({ error: msg }, { status: 400 });
  }
}

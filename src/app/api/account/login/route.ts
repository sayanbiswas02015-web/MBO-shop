import { NextRequest, NextResponse } from "next/server";
import {
  checkLoginRateLimit,
  clearFailedLogins,
  getClientIp,
  recordFailedLogin,
} from "@/lib/auth";
import {
  CUSTOMER_COOKIE_NAME,
  createCustomerSession,
  verifyCustomerLogin,
} from "@/lib/customer-auth";

export async function POST(req: NextRequest) {
  try {
    const ip = getClientIp(req);
    const rateKey = `cust:${ip}`;
    const rate = checkLoginRateLimit(rateKey);
    if (!rate.allowed) {
      return NextResponse.json(
        {
          error: `Too many failed sign-in attempts. Try again in ${Math.ceil(
            rate.retryAfterSeconds / 60
          )} minute(s).`,
        },
        { status: 429 }
      );
    }

    const body = (await req.json()) as { email?: string; password?: string };
    const email = body.email?.trim() || "";
    const password = body.password || "";

    const check = verifyCustomerLogin(email, password);
    if (!check.ok) {
      if (check.code === "INVALID_EMAIL") {
        return NextResponse.json(
          { error: check.error, code: check.code },
          { status: check.status }
        );
      }

      const fail = recordFailedLogin(rateKey);
      if (fail.locked) {
        return NextResponse.json(
          {
            error: "Account sign-in temporarily locked for 15 minutes due to failed attempts.",
            code: "LOCKED",
          },
          { status: 429 }
        );
      }

      const msg =
        check.code === "INCORRECT_PASSWORD"
          ? `Incorrect password (${fail.remaining} attempt(s) left).`
          : check.error;
      return NextResponse.json({ error: msg, code: check.code }, { status: check.status });
    }

    const account = check.account;

    clearFailedLogins(rateKey);
    const ua = req.headers.get("user-agent") || "unknown";
    const session = await createCustomerSession(account.id, ip, ua);

    const res = NextResponse.json({ ok: true, account });
    res.cookies.set(CUSTOMER_COOKIE_NAME, session.token, {
      httpOnly: true,
      sameSite: "lax",
      secure: process.env.NODE_ENV === "production",
      path: "/",
      expires: session.expiresAt,
    });
    return res;
  } catch {
    return NextResponse.json({ error: "Customer sign-in failed." }, { status: 500 });
  }
}

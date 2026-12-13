import { NextRequest, NextResponse } from "next/server";
import { getClientIp } from "@/lib/auth";
import {
  CUSTOMER_COOKIE_NAME,
  createCustomerSession,
  registerCustomerAccount,
} from "@/lib/customer-auth";

export async function POST(req: NextRequest) {
  try {
    const body = (await req.json()) as {
      name?: string;
      email?: string;
      phone?: string;
      password?: string;
      address?: string;
      city?: string;
      state?: string;
      pinCode?: string;
    };

    const account = registerCustomerAccount({
      name: body.name || "",
      email: body.email || "",
      phone: body.phone || "",
      password: body.password || "",
      address: body.address,
      city: body.city,
      state: body.state,
      pinCode: body.pinCode,
    });

    const ip = getClientIp(req);
    const ua = req.headers.get("user-agent") || "unknown";
    const session = await createCustomerSession(account.id, ip, ua);

    const res = NextResponse.json({ ok: true, account }, { status: 201 });
    res.cookies.set(CUSTOMER_COOKIE_NAME, session.token, {
      httpOnly: true,
      sameSite: "lax",
      secure: process.env.NODE_ENV === "production",
      path: "/",
      expires: session.expiresAt,
    });
    return res;
  } catch (err) {
    const msg = err instanceof Error ? err.message : "Could not register customer account.";
    return NextResponse.json({ error: msg }, { status: 400 });
  }
}

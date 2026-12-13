import { NextResponse } from "next/server";
import {
  CUSTOMER_COOKIE_NAME,
  revokeCustomerSessionFromCookies,
} from "@/lib/customer-auth";

export async function POST() {
  await revokeCustomerSessionFromCookies();
  const res = NextResponse.json({ ok: true });
  res.cookies.set(CUSTOMER_COOKIE_NAME, "", {
    httpOnly: true,
    sameSite: "lax",
    path: "/",
    maxAge: 0,
  });
  return res;
}

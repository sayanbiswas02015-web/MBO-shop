import { NextResponse } from "next/server";
import { ADMIN_COOKIE_NAME, destroyCurrentAdminSession } from "@/lib/auth";

export async function POST() {
  await destroyCurrentAdminSession();
  const res = NextResponse.json({ ok: true });
  res.cookies.set(ADMIN_COOKIE_NAME, "", {
    httpOnly: true,
    sameSite: "lax",
    path: "/",
    maxAge: 0,
  });
  return res;
}

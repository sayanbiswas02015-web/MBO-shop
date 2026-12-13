import { NextResponse } from "next/server";
import { getCustomerFromCookies } from "@/lib/customer-auth";

export const dynamic = "force-dynamic";

export async function GET() {
  const account = await getCustomerFromCookies();
  if (!account) {
    return NextResponse.json({ authenticated: false, account: null });
  }
  return NextResponse.json({ authenticated: true, account });
}

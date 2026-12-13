import { NextRequest, NextResponse } from "next/server";
import {
  getCustomerFromCookies,
  updateCustomerAccountProfile,
} from "@/lib/customer-auth";

export async function PUT(req: NextRequest) {
  const account = await getCustomerFromCookies();
  if (!account) {
    return NextResponse.json({ error: "Please sign in first." }, { status: 401 });
  }

  try {
    const body = (await req.json()) as {
      name?: string;
      phone?: string;
      address?: string;
      city?: string;
      state?: string;
      pinCode?: string;
      wishlist?: string[];
    };
    const updated = updateCustomerAccountProfile(account.id, body);
    return NextResponse.json({ ok: true, account: updated });
  } catch (err) {
    const msg = err instanceof Error ? err.message : "Could not update profile.";
    return NextResponse.json({ error: msg }, { status: 400 });
  }
}

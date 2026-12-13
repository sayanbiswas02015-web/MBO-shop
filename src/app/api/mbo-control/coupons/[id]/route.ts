import { NextRequest, NextResponse } from "next/server";
import { requireAdmin } from "@/lib/auth";
import { deleteCouponById, setCouponActiveState } from "@/lib/store-service";

export async function PATCH(
  req: NextRequest,
  context: { params: Promise<{ id: string }> }
) {
  const auth = await requireAdmin(["super_admin", "manager"]);
  if ("error" in auth) return auth.error;

  try {
    const { id } = await context.params;
    const body = (await req.json()) as { isActive?: boolean };
    if (typeof body.isActive !== "boolean") {
      return NextResponse.json({ error: "isActive boolean is required." }, { status: 400 });
    }
    const coupon = setCouponActiveState(id, body.isActive);
    return NextResponse.json({ coupon });
  } catch (err) {
    const msg = err instanceof Error ? err.message : "Could not update promo status.";
    return NextResponse.json({ error: msg }, { status: 400 });
  }
}

export async function DELETE(
  _req: NextRequest,
  context: { params: Promise<{ id: string }> }
) {
  const auth = await requireAdmin(["super_admin", "manager"]);
  if ("error" in auth) return auth.error;

  const { id } = await context.params;
  const res = deleteCouponById(id);
  if (!res.ok) {
    return NextResponse.json({ error: res.error }, { status: 404 });
  }
  return NextResponse.json({ ok: true });
}

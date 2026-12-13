import { NextRequest, NextResponse } from "next/server";
import { requireAdmin } from "@/lib/auth";
import { listAdminCoupons, saveCouponByAdmin, UpsertCouponInput } from "@/lib/store-service";

export const dynamic = "force-dynamic";

export async function GET() {
  const auth = await requireAdmin();
  if ("error" in auth) return auth.error;
  return NextResponse.json({ coupons: listAdminCoupons() });
}

export async function POST(req: NextRequest) {
  const auth = await requireAdmin(["super_admin", "manager"]);
  if ("error" in auth) return auth.error;

  try {
    const body = (await req.json()) as UpsertCouponInput;
    const coupon = saveCouponByAdmin({
      code: body.code,
      description: body.description,
      type: body.type,
      value: body.value,
      minSubtotal: body.minSubtotal,
      maxDiscount: body.maxDiscount,
      isActive: body.isActive,
      expiresAt: body.expiresAt,
    });
    return NextResponse.json({ coupon }, { status: 201 });
  } catch (err) {
    const msg = err instanceof Error ? err.message : "Could not create promo code.";
    return NextResponse.json({ error: msg }, { status: 400 });
  }
}

export async function PATCH(req: NextRequest) {
  const auth = await requireAdmin(["super_admin", "manager"]);
  if ("error" in auth) return auth.error;

  try {
    const body = (await req.json()) as UpsertCouponInput;
    if (!body.id) {
      return NextResponse.json({ error: "Coupon ID is required for update." }, { status: 400 });
    }
    const coupon = saveCouponByAdmin(body);
    return NextResponse.json({ coupon });
  } catch (err) {
    const msg = err instanceof Error ? err.message : "Could not update promo code.";
    return NextResponse.json({ error: msg }, { status: 400 });
  }
}

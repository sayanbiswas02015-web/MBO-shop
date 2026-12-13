import { NextRequest, NextResponse } from "next/server";
import { requireAdmin } from "@/lib/auth";
import { registerWastedStock } from "@/lib/store-service";

export async function POST(req: NextRequest) {
  const auth = await requireAdmin(["super_admin"]);
  if ("error" in auth) return auth.error;

  try {
    const body = (await req.json()) as {
      productId?: string;
      variationId?: string | null;
      quantity?: number;
      reason?: string;
      recordedAt?: string;
      skipStockDeduction?: boolean;
    };

    if (!body.productId || !body.quantity || Number(body.quantity) <= 0) {
      return NextResponse.json(
        { error: "Product and positive wasted quantity are required." },
        { status: 400 }
      );
    }

    const record = registerWastedStock(
      {
        productId: body.productId,
        variationId: body.variationId || null,
        quantity: Number(body.quantity),
        reason: body.reason,
        recordedAt: body.recordedAt,
        skipStockDeduction: Boolean(body.skipStockDeduction),
      },
      auth.admin.name
    );

    return NextResponse.json({ ok: true, record }, { status: 201 });
  } catch (err) {
    const msg = err instanceof Error ? err.message : "Failed to register wasted stock.";
    return NextResponse.json({ error: msg }, { status: 400 });
  }
}

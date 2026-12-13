import { NextRequest, NextResponse } from "next/server";
import { requireAdmin } from "@/lib/auth";
import { adjustStockManual } from "@/lib/store-service";

export async function POST(req: NextRequest) {
  const auth = await requireAdmin();
  if ("error" in auth) return auth.error;

  try {
    const body = (await req.json()) as {
      productId?: string;
      variationId?: string | null;
      newStock?: number;
      quantity?: number;
      mode?: "set" | "add";
      reason?: string;
      recordedAt?: string;
    };

    const mode: "set" | "add" = body.mode === "add" ? "add" : "set";
    const qtyOrStock = mode === "add" ? body.quantity ?? body.newStock : body.newStock;

    if (!body.productId || qtyOrStock === undefined || Number.isNaN(Number(qtyOrStock))) {
      return NextResponse.json({ error: "productId and quantity/newStock are required." }, { status: 400 });
    }
    if (mode === "add" && Number(qtyOrStock) <= 0) {
      return NextResponse.json({ error: "Stock quantity to add must be greater than 0." }, { status: 400 });
    }

    adjustStockManual(
      body.productId,
      Number(qtyOrStock),
      body.reason?.trim() || (mode === "add" ? "Add Stock (Admin Restock)" : "Manual Admin Stock Adjustment"),
      auth.admin.name,
      body.variationId || null,
      mode,
      body.recordedAt
    );

    return NextResponse.json({ ok: true });
  } catch (err) {
    const msg = err instanceof Error ? err.message : "Stock adjustment failed.";
    return NextResponse.json({ error: msg }, { status: 400 });
  }
}

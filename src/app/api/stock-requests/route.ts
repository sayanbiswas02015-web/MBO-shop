import { NextRequest, NextResponse } from "next/server";
import { createStockRequest } from "@/lib/store-service";
import { requireCustomer } from "@/lib/customer-auth";

export const dynamic = "force-dynamic";

export async function POST(req: NextRequest) {
  const auth = await requireCustomer();
  if ("error" in auth) return auth.error;

  try {
    const body = (await req.json()) as {
      productId?: string | null;
      productName?: string;
      variationLabel?: string;
      customerName?: string;
      customerPhone?: string;
      customerEmail?: string;
      requestedQty?: number;
      neededDate?: string;
      note?: string;
    };

    if (
      !body.productName?.trim() ||
      !body.customerName?.trim() ||
      !body.customerPhone?.trim() ||
      !body.neededDate?.trim()
    ) {
      return NextResponse.json(
        { error: "Product name, customer name, mobile number, and required date are required." },
        { status: 400 }
      );
    }

    if (!/^[6-9]\d{9}$/.test(body.customerPhone.trim())) {
      return NextResponse.json(
        { error: "Please enter a valid 10-digit Indian mobile number." },
        { status: 400 }
      );
    }

    const qty = Math.max(1, Math.floor(Number(body.requestedQty) || 1));
    const record = createStockRequest({
      productId: body.productId || null,
      productName: body.productName,
      variationLabel: body.variationLabel,
      customerName: body.customerName,
      customerPhone: body.customerPhone,
      customerEmail: body.customerEmail?.trim() || auth.customer.email,
      requestedQty: qty,
      neededDate: body.neededDate,
      note: body.note,
    });

    return NextResponse.json({ ok: true, request: record }, { status: 201 });
  } catch (err) {
    const msg = err instanceof Error ? err.message : "Could not submit stock request.";
    return NextResponse.json({ error: msg }, { status: 400 });
  }
}

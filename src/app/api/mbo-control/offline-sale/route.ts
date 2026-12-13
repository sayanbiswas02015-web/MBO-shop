import { NextRequest, NextResponse } from "next/server";
import { requireAdmin } from "@/lib/auth";
import { createOrderTransactionally } from "@/lib/store-service";

export async function POST(req: NextRequest) {
  const auth = await requireAdmin();
  if ("error" in auth) return auth.error;

  try {
    const body = (await req.json()) as {
      customerName?: string;
      email?: string;
      phone?: string;
      address?: string;
      city?: string;
      state?: string;
      pinCode?: string;
      items?: { productId: string; variationId?: string; quantity: number }[];
      paymentMethod?: string;
      paymentStatus?: "Paid" | "Pending";
      customDeliveryCharge?: number;
      createdAt?: string;
      orderNotes?: string;
    };

    if (!Array.isArray(body.items) || body.items.length === 0) {
      return NextResponse.json({ error: "Select at least one product for offline sale." }, { status: 400 });
    }

    const result = createOrderTransactionally({
      customerName: body.customerName?.trim() || "Walk-in Counter Customer",
      email: body.email?.trim() || "offline-counter@mboaquarium.local",
      phone: body.phone?.trim() || "0000000000",
      whatsapp: body.phone?.trim() || "0000000000",
      address: body.address?.trim() || "In-Store Counter Sale (Kanchrapara)",
      city: body.city?.trim() || "Kanchrapara",
      state: body.state?.trim() || "West Bengal",
      pinCode: body.pinCode?.trim() || "743145",
      items: body.items,
      paymentMethod: body.paymentMethod?.trim() || "Cash (Offline Counter)",
      paymentStatus: body.paymentStatus || "Paid",
      customDeliveryCharge:
        body.customDeliveryCharge !== undefined ? Number(body.customDeliveryCharge) : 0,
      createdAt: body.createdAt,
      orderNotes: body.orderNotes?.trim() || `Recorded by ${auth.admin.name}`,
      saleChannel: "offline",
    });

    return NextResponse.json(
      {
        ok: true,
        order: result.publicOrder,
        orderDbId: result.orderDbId,
      },
      { status: 201 }
    );
  } catch (err) {
    const msg = err instanceof Error ? err.message : "Could not record offline sale.";
    return NextResponse.json({ error: msg }, { status: 400 });
  }
}

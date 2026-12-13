import { NextRequest, NextResponse } from "next/server";
import { createRazorpayOrderSession } from "@/lib/store-service";
import type { CheckoutPaymentMethodKey } from "@/data/delivery-radius";
import { isRazorpayConfigured } from "@/lib/razorpay";
import { requireCustomer } from "@/lib/customer-auth";

export const dynamic = "force-dynamic";

export async function POST(req: NextRequest) {
  const auth = await requireCustomer();
  if ("error" in auth) return auth.error;

  try {
    if (!isRazorpayConfigured()) {
      return NextResponse.json(
        {
          error:
            "Razorpay payment gateway is not configured yet. Please add Razorpay Key ID and Key Secret in Admin Settings -> Razorpay or .env.local.",
        },
        { status: 503 }
      );
    }

    const body = (await req.json()) as {
      items?: { productId: string; variationId?: string; quantity: number }[];
      couponCode?: string;
      paymentMethodKey?: CheckoutPaymentMethodKey;
      codCreditCard?: boolean;
      customerEmail?: string;
    };

    if (!Array.isArray(body.items) || body.items.length === 0) {
      return NextResponse.json({ error: "Your cart is empty." }, { status: 400 });
    }
    if (!body.paymentMethodKey) {
      return NextResponse.json({ error: "Payment method is required." }, { status: 400 });
    }

    const session = await createRazorpayOrderSession({
      items: body.items,
      couponCode: body.couponCode,
      paymentMethodKey: body.paymentMethodKey,
      codCreditCard: Boolean(body.codCreditCard),
      customerEmail: auth.customer.email,
    });

    return NextResponse.json({ ok: true, ...session });
  } catch (err) {
    const msg = err instanceof Error ? err.message : "Could not initialize Razorpay checkout.";
    return NextResponse.json({ error: msg }, { status: 400 });
  }
}

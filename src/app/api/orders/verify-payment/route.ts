import { NextRequest, NextResponse } from "next/server";
import { verifyCustomerPaymentServer } from "@/lib/store-service";
import type { CheckoutPaymentMethodKey } from "@/data/delivery-radius";
import { requireCustomer } from "@/lib/customer-auth";

export const dynamic = "force-dynamic";

export async function POST(req: NextRequest) {
  const auth = await requireCustomer();
  if ("error" in auth) return auth.error;

  try {
    const body = (await req.json()) as {
      items?: { productId: string; variationId?: string; quantity: number }[];
      couponCode?: string;
      paymentMethodKey?: CheckoutPaymentMethodKey;
      codCreditCard?: boolean;
      razorpayOrderId?: string;
      razorpayPaymentId?: string;
      razorpaySignature?: string;
      customerEmail?: string;
    };

    if (!Array.isArray(body.items) || body.items.length === 0) {
      return NextResponse.json({ error: "Your cart is empty." }, { status: 400 });
    }
    if (!body.paymentMethodKey) {
      return NextResponse.json({ error: "Payment method is required." }, { status: 400 });
    }
    if (!body.razorpayOrderId?.trim() || !body.razorpayPaymentId?.trim() || !body.razorpaySignature?.trim()) {
      return NextResponse.json(
        {
          error:
            "Razorpay payment completion (order ID, payment ID, and signature) is required before order placement.",
        },
        { status: 400 }
      );
    }

    const result = await verifyCustomerPaymentServer({
      items: body.items,
      couponCode: body.couponCode,
      paymentMethodKey: body.paymentMethodKey,
      codCreditCard: Boolean(body.codCreditCard),
      razorpayOrderId: body.razorpayOrderId,
      razorpayPaymentId: body.razorpayPaymentId,
      razorpaySignature: body.razorpaySignature,
      customerEmail: auth.customer.email,
    });

    return NextResponse.json({ verified: true, ...result });
  } catch (err) {
    const msg = err instanceof Error ? err.message : "Payment verification failed.";
    return NextResponse.json({ verified: false, error: msg }, { status: 400 });
  }
}

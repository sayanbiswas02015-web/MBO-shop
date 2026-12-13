import { NextRequest, NextResponse } from "next/server";
import { createOrderTransactionally } from "@/lib/store-service";
import { dispatchOrderWhatsAppNotification } from "@/lib/whatsapp";
import { isValidIndianPin } from "@/data/shipping";
import type { CheckoutPaymentMethodKey } from "@/data/delivery-radius";
import { requireCustomer } from "@/lib/customer-auth";

export async function POST(req: NextRequest) {
  const auth = await requireCustomer();
  if ("error" in auth) return auth.error;

  try {
    const body = (await req.json()) as {
      customerName?: string;
      email?: string;
      phone?: string;
      whatsapp?: string;
      address?: string;
      city?: string;
      state?: string;
      pinCode?: string;
      items?: { productId: string; variationId?: string; quantity: number }[];
      couponCode?: string;
      paymentMethod?: string;
      paymentMethodKey?: CheckoutPaymentMethodKey;
      codCreditCard?: boolean;
      paymentStatus?: "Paid" | "Pending";
      paymentVerificationId?: string;
      paymentVerificationToken?: string;
      transactionRef?: string;
      payerUpiId?: string;
      orderNotes?: string;
      deliveryCoordinates?: { lat: number; lng: number };
    };

    if (
      !body.customerName?.trim() ||
      !body.email?.trim() ||
      !body.phone?.trim() ||
      !body.address?.trim() ||
      !body.city?.trim() ||
      !body.state?.trim() ||
      !body.pinCode?.trim()
    ) {
      return NextResponse.json({ error: "All billing & shipping fields are required." }, { status: 400 });
    }

    if (!/^[6-9]\d{9}$/.test(body.phone.trim())) {
      return NextResponse.json({ error: "Invalid 10-digit Indian mobile number." }, { status: 400 });
    }

    if (!isValidIndianPin(body.pinCode)) {
      return NextResponse.json({ error: "Invalid 6-digit Indian PIN code." }, { status: 400 });
    }

    if (!Array.isArray(body.items) || body.items.length === 0) {
      return NextResponse.json({ error: "Your cart is empty." }, { status: 400 });
    }

    if (
      !body.deliveryCoordinates ||
      !Number.isFinite(body.deliveryCoordinates.lat) ||
      !Number.isFinite(body.deliveryCoordinates.lng) ||
      Math.abs(body.deliveryCoordinates.lat) > 90 ||
      Math.abs(body.deliveryCoordinates.lng) > 180
    ) {
      return NextResponse.json(
        { error: "Please select and confirm your delivery location on the map before placing an order." },
        { status: 400 }
      );
    }

    const result = createOrderTransactionally({
      customerName: body.customerName,
      email: auth.customer.email,
      phone: body.phone,
      whatsapp: body.whatsapp || body.phone,
      address: body.address,
      city: body.city,
      state: body.state,
      pinCode: body.pinCode,
      items: body.items,
      couponCode: body.couponCode,
      paymentMethod: body.paymentMethod || "Pay by BharatPe UPI QR",
      paymentMethodKey: body.paymentMethodKey,
      codCreditCard: Boolean(body.codCreditCard),
      paymentStatus: body.paymentStatus || "Paid",
      paymentVerificationId: body.paymentVerificationId,
      paymentVerificationToken: body.paymentVerificationToken,
      transactionRef: body.transactionRef,
      payerUpiId: body.payerUpiId,
      orderNotes: body.orderNotes,
      deliveryCoordinates: body.deliveryCoordinates,
    });

    // Trigger official WhatsApp Business Cloud API notification ONLY after DB transaction commits
    const waResult = await dispatchOrderWhatsAppNotification(result.whatsappPayload);

    return NextResponse.json(
      {
        order: result.publicOrder,
        whatsappNotificationStatus: waResult.status,
      },
      { status: 201 }
    );
  } catch (err) {
    const message = err instanceof Error ? err.message : "Could not place order.";
    return NextResponse.json({ error: message }, { status: 400 });
  }
}

"use client";

import React, { useEffect, useMemo, useState } from "react";
import Link from "next/link";
import {
  AlertCircle,
  Banknote,
  CalendarClock,
  CheckCircle2,
  CreditCard,
  Download,
  Landmark,
  Lock,
  MapPin,
  QrCode,
  ShieldCheck,
  Sparkles,
  Truck,
} from "lucide-react";
import { downloadOrderInvoicePdf } from "@/lib/invoice-pdf";
import { showWrongActionNotice } from "@/lib/notice";
import { useStore } from "@/context/StoreContext";
import CustomerLoginGate from "@/components/CustomerLoginGate";
import DeliveryMapPicker, { SelectedMapLocation } from "@/components/DeliveryMapPicker";
import { formatINR } from "@/data/catalog";
import { INDIAN_STATES_SHIPPING, isValidIndianPin } from "@/data/shipping";
import type { CheckoutPaymentMethodKey } from "@/data/delivery-radius";
import {
  OVER_30KM_MIN_ORDER_VALUE,
  calculateCodPrepayBreakdown,
  calculateCreditCardSurcharge,
  checkDeliveryRadius,
  isCreditCardMethodKey,
} from "@/data/delivery-radius";
import { OrderRecord } from "@/types/store";

interface RazorpaySuccessResponse {
  razorpay_payment_id: string;
  razorpay_order_id: string;
  razorpay_signature: string;
}

interface RazorpayInstance {
  open: () => void;
  on: (event: string, handler: (resp: { error?: { description?: string } }) => void) => void;
}

declare global {
  interface Window {
    Razorpay?: new (options: Record<string, unknown>) => RazorpayInstance;
  }
}

async function loadRazorpayScript(): Promise<boolean> {
  if (typeof window === "undefined") return false;
  if (window.Razorpay) return true;
  return new Promise((resolve) => {
    const existing = document.querySelector<HTMLScriptElement>(
      'script[src="https://checkout.razorpay.com/v1/checkout.js"]'
    );
    if (existing) {
      existing.addEventListener("load", () => resolve(Boolean(window.Razorpay)), { once: true });
      existing.addEventListener("error", () => resolve(false), { once: true });
      return;
    }
    const script = document.createElement("script");
    script.src = "https://checkout.razorpay.com/v1/checkout.js";
    script.async = true;
    script.onload = () => resolve(Boolean(window.Razorpay));
    script.onerror = () => resolve(false);
    document.body.appendChild(script);
  });
}

export default function CheckoutPage() {
  const {
    getProduct,
    cart,
    cartSubtotal,
    hasLivestockInCart,
    shippingState,
    shippingPin,
    storeOrigin,
    radiusCheck,
    setShippingState,
    setShippingPin,
    couponCode,
    couponDiscount,
    activeCoupons,
    applyCoupon,
    user,
    authChecked,
    placeOrder,
    showToast,
  } = useStore();

  const [showCouponBox, setShowCouponBox] = useState(false);
  const [couponInput, setCouponInput] = useState("");

  const [fullName, setFullName] = useState(user?.name || "");
  const [phone, setPhone] = useState(user?.phone || "");
  const [email, setEmail] = useState(user?.email || "");
  const [address, setAddress] = useState(user?.address || "");
  const [city, setCity] = useState(user?.city || "");
  const [stateSearch, setStateSearch] = useState("");
  const [shipDifferent, setShipDifferent] = useState(false);

  useEffect(() => {
    if (!user) return;
    setFullName((v) => v || user.name || "");
    setPhone((v) => v || user.phone || "");
    setEmail(user.email || "");
    setAddress((v) => v || user.address || "");
    setCity((v) => v || user.city || "");
  }, [user]);
  const [altAddress, setAltAddress] = useState("");
  const [orderNotes, setOrderNotes] = useState("");
  const [paymentMethod, setPaymentMethod] = useState<
    "upi" | "upi_credit_card" | "credit_card" | "debit_card" | "netbanking" | "emi" | "cod"
  >("upi");
  const [codAdvanceConfirmed, setCodAdvanceConfirmed] = useState(false);
  const [razorpayConfigured, setRazorpayConfigured] = useState<boolean | null>(null);
  const [verifyingPayment, setVerifyingPayment] = useState(false);
  const [acceptedTerms, setAcceptedTerms] = useState(false);
  const [formError, setFormError] = useState("");
  const [placedOrder, setPlacedOrder] = useState<OrderRecord | null>(null);
  const [submitting, setSubmitting] = useState(false);
  const [mapModalOpen, setMapModalOpen] = useState(false);
  const [pinnedCoords, setPinnedCoords] = useState<{ lat: number; lng: number } | null>(null);

  const resolvedMethodKey: CheckoutPaymentMethodKey = paymentMethod;

  const billAfterDiscount = Math.max(0, cartSubtotal - couponDiscount);
  const codBreakdown = calculateCodPrepayBreakdown(billAfterDiscount, 0);
  const applyCreditCardFee = isCreditCardMethodKey(resolvedMethodKey, false);
  const basePayNowAmount = paymentMethod === "cod" ? codBreakdown.advancePrepay : billAfterDiscount;
  const { surcharge: creditCardSurcharge, finalAmount: gatewayPayAmount } =
    calculateCreditCardSurcharge(basePayNowAmount, applyCreditCardFee);
  const totalPayable = Number((billAfterDiscount + creditCardSurcharge).toFixed(2));
  const codBalanceAfterAdvance = Number(Math.max(0, totalPayable - gatewayPayAmount).toFixed(2));

  const effectiveRadiusCheck = useMemo(
    () =>
      checkDeliveryRadius(
        shippingPin,
        storeOrigin.maxRadiusKm,
        pinnedCoords,
        billAfterDiscount,
        storeOrigin
      ),
    [shippingPin, pinnedCoords, billAfterDiscount, storeOrigin]
  );

  const handleConfirmMapLocation = (loc: SelectedMapLocation) => {
    const nextCoords = { lat: loc.lat, lng: loc.lng };
    setPinnedCoords(nextCoords);
    if (loc.addressLine) setAddress(loc.addressLine);
    if (loc.city) setCity(loc.city);
    if (loc.state) setShippingState(loc.state);
    if (loc.pinCode && isValidIndianPin(loc.pinCode)) setShippingPin(loc.pinCode);
    const check = checkDeliveryRadius(
      loc.pinCode || shippingPin,
      storeOrigin.maxRadiusKm,
      nextCoords,
      billAfterDiscount,
      storeOrigin
    );
    showToast(check.message);
  };

  const filteredStates = INDIAN_STATES_SHIPPING.filter((s) =>
    s.name.toLowerCase().includes(stateSearch.trim().toLowerCase())
  );

  useEffect(() => {
    let active = true;
    fetch("/api/payments/razorpay/config", { cache: "no-store" })
      .then((res) => res.json())
      .then((data: { configured?: boolean }) => {
        if (active) setRazorpayConfigured(Boolean(data.configured));
      })
      .catch(() => {
        if (active) setRazorpayConfigured(false);
      });
    void loadRazorpayScript();
    return () => {
      active = false;
    };
  }, []);

  const reportCheckoutError = (msg: string, title = "Checkout Notice") => {
    setFormError(msg);
    showWrongActionNotice(msg, title, "error");
  };

  const handlePlaceOrder = async (e: React.FormEvent) => {
    e.preventDefault();
    setFormError("");

    if (cart.length === 0) {
      reportCheckoutError("Your cart is empty.", "Empty Cart");
      return;
    }
    if (!fullName.trim() || !phone.trim() || !email.trim() || !address.trim() || !city.trim()) {
      reportCheckoutError(
        "Please complete all required Indian billing & delivery fields.",
        "Incomplete Details"
      );
      return;
    }
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email.trim())) {
      reportCheckoutError("Please enter a valid email address.", "Invalid Email");
      return;
    }
    if (!/^[6-9]\d{9}$/.test(phone.trim())) {
      reportCheckoutError("Please enter a valid 10-digit Indian mobile number.", "Invalid Mobile Number");
      return;
    }
    if (!isValidIndianPin(shippingPin)) {
      reportCheckoutError("Please enter a valid 6-digit Indian PIN code.", "Invalid PIN Code");
      return;
    }
    if (!pinnedCoords) {
      reportCheckoutError(
        "Please select your delivery location on the map (mandatory before placing an order).",
        "Map Location Required"
      );
      setMapModalOpen(true);
      return;
    }
    if (!effectiveRadiusCheck.eligible) {
      reportCheckoutError(effectiveRadiusCheck.message, "Delivery Eligibility Notice");
      return;
    }
    if (!acceptedTerms) {
      reportCheckoutError(
        "Please read and accept the Checkout Terms & Conditions (including phone confirmation of delivery charges and COD terms).",
        "Terms Acceptance Required"
      );
      return;
    }
    if (paymentMethod === "cod" && !codAdvanceConfirmed) {
      reportCheckoutError(
        `Please confirm that you agree to pay the ${formatINR(
          gatewayPayAmount
        )} COD 50% advance now via Razorpay.`,
        "COD Advance Confirmation Required"
      );
      return;
    }

    try {
      setSubmitting(true);

      const scriptOk = await loadRazorpayScript();
      if (!scriptOk || !window.Razorpay) {
        throw new Error(
          "Could not load Razorpay Checkout SDK. Please check your internet connection and disable aggressive ad-blockers."
        );
      }

      // 1. Create authentic Razorpay order on our server for exact payable amount
      const createRes = await fetch("/api/payments/razorpay/create-order", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          items: cart.map((c) => ({
            productId: c.productId,
            variationId: c.variationId,
            quantity: c.quantity,
          })),
          couponCode: couponCode || undefined,
          paymentMethodKey: resolvedMethodKey,
          customerEmail: email.trim() || undefined,
        }),
      });
      const createData = (await createRes.json()) as {
        ok?: boolean;
        razorpayOrderId?: string;
        amountInPaise?: number;
        amountInInr?: number;
        currency?: string;
        keyId?: string;
        error?: string;
      };
      if (!createRes.ok || !createData.razorpayOrderId || !createData.keyId) {
        throw new Error(createData.error || "Could not start Razorpay payment session.");
      }

      const displayConfig: Record<string, unknown> =
        resolvedMethodKey === "upi"
          ? {
              display: {
                blocks: {
                  upi: {
                    name: "UPI / Scan QR",
                    instruments: [{ method: "upi", flows: ["qr", "collect", "intent"] }],
                  },
                },
                sequence: ["block.upi"],
                preferences: { show_default_blocks: false },
              },
            }
          : resolvedMethodKey === "upi_credit_card"
          ? {
              display: {
                blocks: {
                  upi: {
                    name: "Credit Card QR / UPI (+3% Fee)",
                    instruments: [{ method: "upi", flows: ["qr", "collect", "intent"] }],
                  },
                },
                sequence: ["block.upi"],
                preferences: { show_default_blocks: false },
              },
            }
          : resolvedMethodKey === "debit_card"
          ? {
              display: {
                blocks: {
                  debit: {
                    name: "Debit Card",
                    instruments: [{ method: "card", types: ["debit"] }],
                  },
                },
                sequence: ["block.debit"],
                preferences: { show_default_blocks: false },
              },
            }
          : resolvedMethodKey === "credit_card"
          ? {
              display: {
                blocks: {
                  credit: {
                    name: "Credit Card (+3% Fee)",
                    instruments: [{ method: "card", types: ["credit"] }],
                  },
                },
                sequence: ["block.credit"],
                preferences: { show_default_blocks: false },
              },
            }
          : resolvedMethodKey === "netbanking"
          ? {
              display: {
                blocks: {
                  nb: {
                    name: "NetBanking",
                    instruments: [{ method: "netbanking" }],
                  },
                },
                sequence: ["block.nb"],
                preferences: { show_default_blocks: false },
              },
            }
          : resolvedMethodKey === "emi"
          ? {
              display: {
                blocks: {
                  emi: {
                    name: "EMI (+3% Credit Card Fee)",
                    instruments: [{ method: "emi" }],
                  },
                },
                sequence: ["block.emi"],
                preferences: { show_default_blocks: false },
              },
            }
          : {
              display: {
                blocks: {
                  codstd: {
                    name: "COD Advance (UPI / Debit Card / NetBanking)",
                    instruments: [
                      { method: "upi" },
                      { method: "card", types: ["debit"] },
                      { method: "netbanking" },
                    ],
                  },
                },
                sequence: ["block.codstd"],
                preferences: { show_default_blocks: false },
              },
            };

      // 2. Open Razorpay Checkout modal and wait for genuine payment completion
      const rzpResponse = await new Promise<RazorpaySuccessResponse>((resolve, reject) => {
        const rzp = new window.Razorpay!({
          key: createData.keyId,
          amount: createData.amountInPaise,
          currency: createData.currency || "INR",
          name: "THE MYSTERY & BEAUTY OF THE OCEAN (MBO)",
          description:
            paymentMethod === "cod"
              ? `COD 50% Advance (${formatINR(gatewayPayAmount)})`
              : `Order Payment (${formatINR(gatewayPayAmount)})`,
          order_id: createData.razorpayOrderId,
          config: displayConfig,
          prefill: {
            name: fullName.trim(),
            email: email.trim(),
            contact: phone.trim(),
          },
          notes: {
            shippingState,
            shippingPin: shippingPin.trim(),
            paymentMethodKey: resolvedMethodKey,
          },
          theme: {
            color: "#0F172A",
          },
          handler: (response: RazorpaySuccessResponse) => {
            resolve(response);
          },
          modal: {
            ondismiss: () => {
              reject(new Error("Payment was cancelled before completion. No order was placed."));
            },
          },
        });
        rzp.on("payment.failed", (failData: { error?: { description?: string } }) => {
          reject(
            new Error(
              failData?.error?.description || "Razorpay payment failed. No order was placed."
            )
          );
        });
        rzp.open();
      });

      // 3. Verify Razorpay signature + live capture status on our server before placing order
      setVerifyingPayment(true);
      const verifyRes = await fetch("/api/orders/verify-payment", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          items: cart.map((c) => ({
            productId: c.productId,
            variationId: c.variationId,
            quantity: c.quantity,
          })),
          couponCode: couponCode || undefined,
          paymentMethodKey: resolvedMethodKey,
          razorpayOrderId: rzpResponse.razorpay_order_id,
          razorpayPaymentId: rzpResponse.razorpay_payment_id,
          razorpaySignature: rzpResponse.razorpay_signature,
          customerEmail: email.trim() || undefined,
        }),
      });
      const verifyData = (await verifyRes.json()) as {
        verified?: boolean;
        verificationId?: string;
        verificationToken?: string;
        verifiedAmount?: number;
        transactionRef?: string;
        payerUpiId?: string;
        error?: string;
      };
      if (!verifyRes.ok || !verifyData.verified || !verifyData.verificationId || !verifyData.verificationToken) {
        throw new Error(verifyData.error || "Server Razorpay verification failed.");
      }

      const paymentLabelMap: Record<typeof paymentMethod, string> = {
        upi: `Razorpay UPI / QR (${verifyData.transactionRef})`,
        upi_credit_card: `Credit Card QR / UPI +3% Fee (${verifyData.transactionRef})`,
        credit_card: `Razorpay Credit Card +3% Fee (${verifyData.transactionRef})`,
        debit_card: `Razorpay Debit Card (${verifyData.transactionRef})`,
        netbanking: `Razorpay NetBanking (${verifyData.transactionRef})`,
        emi: `Razorpay Credit Card EMI +3% Fee (${verifyData.transactionRef})`,
        cod: `Cash on Delivery (COD · 50% Pre-Paid Razorpay: ${verifyData.transactionRef})`,
      };

      const order = await placeOrder({
        email: email.trim(),
        customerName: fullName.trim(),
        phone: phone.trim(),
        whatsapp: phone.trim(),
        address: shipDifferent && altAddress.trim() ? altAddress.trim() : address.trim(),
        city: city.trim(),
        state: shippingState,
        pinCode: shippingPin.trim(),
        paymentMethod: paymentLabelMap[paymentMethod],
        paymentMethodKey: resolvedMethodKey,
        paymentStatus: paymentMethod === "cod" ? "Pending" : "Paid",
        paymentVerificationId: verifyData.verificationId,
        paymentVerificationToken: verifyData.verificationToken,
        transactionRef: verifyData.transactionRef,
        payerUpiId: verifyData.payerUpiId,
        orderNotes: orderNotes.trim(),
        deliveryCoordinates: pinnedCoords || undefined,
      });

      setPlacedOrder(order);
      window.scrollTo({ top: 0, behavior: "smooth" });
    } catch (err) {
      reportCheckoutError(
        err instanceof Error ? err.message : "Could not complete Razorpay payment.",
        "Payment Notice"
      );
    } finally {
      setVerifyingPayment(false);
      setSubmitting(false);
    }
  };

  if (placedOrder) {
    return (
      <div className="mx-auto max-w-3xl px-4 py-14">
        <div className="rounded-2xl border border-emerald-200 bg-[#F5F7FA] p-8 text-center">
          <div className="mx-auto flex h-14 w-14 items-center justify-center rounded-full bg-[#16A34A] text-white">
            <CheckCircle2 className="h-8 w-8" />
          </div>
          <h1 className="mt-4 font-[family-name:var(--font-outfit)] text-2xl font-extrabold text-[#0F172A] sm:text-3xl">
            Order Confirmed! Thank You, {placedOrder.customerName}
          </h1>
          <p className="mt-2 text-sm text-slate-600">
            Your order has been received. Maximum delivery time: <strong>7 days</strong>. Our team will confirm delivery charges with you over a phone call before shipment.
          </p>

          <div className="mx-auto mt-6 max-w-md rounded-xl border border-slate-200 bg-white p-5 text-left text-sm">
            <div className="flex justify-between py-1">
              <span className="text-slate-500">Order ID:</span>
              <span className="font-mono font-extrabold text-[#1E3A8A]">{placedOrder.orderId}</span>
            </div>
            <div className="flex justify-between py-1">
              <span className="text-slate-500">Billing Email:</span>
              <span className="font-semibold">{placedOrder.email}</span>
            </div>
            <div className="flex justify-between py-1">
              <span className="text-slate-500">Delivery Charge:</span>
              <span className="font-semibold text-[#DC2626]">
                {placedOrder.shippingFee > 0 ? formatINR(placedOrder.shippingFee) : "Informed via Call"}
              </span>
            </div>
            <div className="flex justify-between border-t border-slate-100 pt-2 font-extrabold text-[#111111]">
              <span>Product Bill Total:</span>
              <span>{formatINR(placedOrder.total)}</span>
            </div>
            {Number(placedOrder.codBalanceDue || 0) > 0 && (
              <>
                <div className="flex justify-between pt-1 text-xs font-bold text-[#16A34A]">
                  <span>COD 50% Advance Pre-Paid:</span>
                  <span>{formatINR(Number(placedOrder.advancePaid || 0))}</span>
                </div>
                <div className="flex justify-between pt-1 text-xs font-extrabold text-amber-700">
                  <span>Balance Due Before Shipment (50% + Delivery Charge):</span>
                  <span>{formatINR(Number(placedOrder.codBalanceDue))}</span>
                </div>
              </>
            )}
          </div>

          <div className="mt-6 flex flex-wrap justify-center gap-3">
            <button
              type="button"
              onClick={() => downloadOrderInvoicePdf(placedOrder)}
              className="inline-flex items-center gap-1.5 rounded-lg bg-[#16A34A] px-6 py-3 text-xs font-bold text-white hover:bg-[#15803D]"
            >
              <Download className="h-4 w-4" />
              Download Bill (PDF)
            </button>
            <Link
              href="/track-order"
              className="rounded-lg bg-[#111111] px-6 py-3 text-xs font-bold text-white hover:bg-[#1E3A8A]"
            >
              Track This Order →
            </Link>
            <Link
              href="/shop"
              className="rounded-lg border border-slate-300 bg-white px-6 py-3 text-xs font-bold text-[#111111]"
            >
              Continue Shopping
            </Link>
          </div>
        </div>
      </div>
    );
  }

  return (
    <div className="bg-gradient-to-b from-[#F8FAFC] to-white pb-16">
      <div className="border-b border-slate-200/80 bg-gradient-to-r from-[#F0F7FF] via-[#F8FAFC] to-[#ECFEFF]">
        <div className="mx-auto max-w-[1400px] px-4 py-8">
          <h1 className="font-[family-name:var(--font-outfit)] text-2xl font-extrabold tracking-tight text-[#0F172A] sm:text-3xl">
            Checkout
          </h1>
          <p className="mt-1.5 text-xs text-slate-600">
            Secure India Prepaid Checkout · Chargeable Insulated Live-Fish Packaging &amp; Express Delivery
          </p>
        </div>
      </div>

      <div className="mx-auto max-w-[1400px] px-4 py-8">
        {!authChecked ? (
          <div className="py-12 text-center text-xs text-slate-500">Checking account session...</div>
        ) : !user ? (
          <CustomerLoginGate
            title="Customer Login Required to Place Order"
            description="Sign in or create an MBO customer account to complete checkout and track your order."
            nextPath="/checkout"
          />
        ) : (
          <>
            {/* Signed-in Account Notice & Coupon Toggle */}
            <div className="mb-8 space-y-3">
              <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-emerald-200 bg-emerald-50/60 px-4 py-3 text-xs text-[#0F172A]">
                <span>
                  Ordering as <strong>{user.name}</strong> ({user.email})
                </span>
                <Link href="/my-account?next=%2Fcheckout" className="font-bold text-[#1E3A8A] underline">
                  Manage Account
                </Link>
              </div>

          <div className="rounded-xl border border-slate-200 bg-[#F5F7FA] px-4 py-3 text-xs">
            Have a coupon?{" "}
            <button
              type="button"
              onClick={() => setShowCouponBox((v) => !v)}
              className="font-bold text-[#1E3A8A] underline"
            >
              {activeCoupons[0]
                ? `Click here to enter your code (e.g. ${activeCoupons[0].code})`
                : "Click here to enter your promo code"}
            </button>
            {showCouponBox && (
              <div className="mt-3 space-y-2">
                <div className="flex flex-wrap gap-2">
                  <input
                    type="text"
                    value={couponInput}
                    onChange={(e) => setCouponInput(e.target.value)}
                    placeholder="Coupon code"
                    className="rounded-lg border border-slate-300 bg-white px-3 py-2 text-xs uppercase outline-none"
                  />
                  <button
                    type="button"
                    onClick={() => applyCoupon(couponInput)}
                    className="rounded-lg bg-[#111111] px-4 py-2 text-xs font-bold text-white"
                  >
                    Apply Coupon
                  </button>
                </div>
                {activeCoupons.length > 0 && (
                  <div className="flex flex-wrap items-center gap-1.5 text-[11px]">
                    <span className="font-semibold text-slate-500">Active Offers:</span>
                    {activeCoupons.map((cpn) => (
                      <button
                        key={cpn.code}
                        type="button"
                        onClick={() => {
                          setCouponInput(cpn.code);
                          applyCoupon(cpn.code);
                        }}
                        title={cpn.description}
                        className="rounded-full border border-blue-200 bg-white px-2.5 py-0.5 font-bold text-[#1E3A8A] hover:bg-blue-50"
                      >
                        {cpn.code} —{" "}
                        {cpn.type === "percent" ? `${cpn.value}% OFF` : `₹${cpn.value} OFF`}
                      </button>
                    ))}
                  </div>
                )}
              </div>
            )}
          </div>
        </div>

        {cart.length === 0 ? (
          <div className="rounded-2xl border border-slate-200 bg-[#F5F7FA] p-10 text-center">
            <p className="text-sm font-semibold text-slate-700">Your cart is currently empty.</p>
            <Link
              href="/shop"
              className="mt-4 inline-block rounded-lg bg-[#111111] px-5 py-2.5 text-xs font-bold text-white"
            >
              Browse Products
            </Link>
          </div>
        ) : (
          <form noValidate onSubmit={handlePlaceOrder} className="grid grid-cols-1 gap-8 lg:grid-cols-12">
            {/* Left Column: India Billing & Shipping Details */}
            <div className="space-y-5 lg:col-span-7">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <h2 className="font-[family-name:var(--font-outfit)] text-xl font-extrabold text-[#0F172A]">
                  Billing &amp; Shipping Details (India)
                </h2>
                <button
                  type="button"
                  onClick={() => setMapModalOpen(true)}
                  className="inline-flex items-center gap-1.5 rounded-lg bg-[#1E3A8A] px-3.5 py-2 text-xs font-bold text-white shadow-xs transition hover:bg-[#0F172A]"
                >
                  <MapPin className="h-3.5 w-3.5" />
                  {pinnedCoords ? "Change Map Location" : "Select Location on Map *"}
                </button>
              </div>

              {!pinnedCoords && (
                <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-amber-300 bg-amber-50 px-4 py-3 text-xs text-amber-950">
                  <div className="flex items-start gap-2">
                    <MapPin className="mt-0.5 h-4 w-4 shrink-0 text-[#DC2626]" />
                    <div>
                      <div className="font-extrabold">Map Location Selection Required *</div>
                      <p className="text-[11px] text-amber-800">
                        Please pin your delivery spot on the map. Orders beyond 30 km require a minimum order value of{" "}
                        <strong>{formatINR(OVER_30KM_MIN_ORDER_VALUE)}</strong>.
                      </p>
                    </div>
                  </div>
                  <button
                    type="button"
                    onClick={() => setMapModalOpen(true)}
                    className="shrink-0 rounded-lg bg-[#DC2626] px-3 py-1.5 text-[11px] font-bold text-white hover:bg-red-700"
                  >
                    Open Map Picker
                  </button>
                </div>
              )}

              {pinnedCoords && (
                <div
                  className={`flex flex-wrap items-center justify-between gap-2 rounded-xl border px-3.5 py-2.5 text-xs ${
                    effectiveRadiusCheck.eligible
                      ? "border-emerald-200 bg-emerald-50"
                      : "border-amber-300 bg-amber-50"
                  }`}
                >
                  <div className="flex items-center gap-2 font-semibold text-[#0F172A]">
                    <MapPin
                      className={`h-4 w-4 shrink-0 ${
                        effectiveRadiusCheck.eligible ? "text-[#16A34A]" : "text-[#DC2626]"
                      }`}
                    />
                    <span>
                      Pinned Map Location ({pinnedCoords.lat.toFixed(5)}, {pinnedCoords.lng.toFixed(5)}) ·{" "}
                      <strong className={effectiveRadiusCheck.eligible ? "text-[#16A34A]" : "text-[#DC2626]"}>
                        {effectiveRadiusCheck.distanceKm} km from MBO
                      </strong>
                    </span>
                  </div>
                  <div className="flex items-center gap-3 text-[11px] font-bold">
                    <a
                      href={`https://www.google.com/maps?q=${pinnedCoords.lat},${pinnedCoords.lng}`}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="text-[#1E3A8A] underline"
                    >
                      View Pin
                    </a>
                    <button
                      type="button"
                      onClick={() => setPinnedCoords(null)}
                      className="text-[#DC2626] hover:underline"
                    >
                      Clear Pin
                    </button>
                  </div>
                </div>
              )}

              {pinnedCoords && !effectiveRadiusCheck.withinStandardRadius && effectiveRadiusCheck.amountNeeded > 0 && (
                <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-red-200 bg-red-50 px-4 py-3 text-xs text-[#DC2626]">
                  <div className="font-bold">
                    Order distance is <strong>{effectiveRadiusCheck.distanceKm} km</strong> (over 30 km). Minimum order value is{" "}
                    <strong>{formatINR(OVER_30KM_MIN_ORDER_VALUE)}</strong> — add{" "}
                    <strong className="underline">{formatINR(effectiveRadiusCheck.amountNeeded)}</strong> more to avail delivery.
                  </div>
                  <Link
                    href="/shop"
                    className="shrink-0 rounded-lg bg-[#111111] px-3 py-1.5 text-[11px] font-bold text-white hover:bg-[#1E3A8A]"
                  >
                    Add More Items →
                  </Link>
                </div>
              )}

              {formError && (
                <div className="flex items-center gap-2 rounded-xl border border-red-200 bg-red-50 p-3.5 text-xs font-semibold text-[#DC2626]">
                  <AlertCircle className="h-4 w-4 shrink-0" />
                  {formError}
                </div>
              )}

              <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                <div className="sm:col-span-2">
                  <label className="mb-1 block text-xs font-bold text-slate-700">Full Name *</label>
                  <input
                    type="text"
                    required
                    value={fullName}
                    onChange={(e) => setFullName(e.target.value)}
                    placeholder="e.g. Arjun Chatterjee"
                    className="w-full rounded-lg border border-slate-300 px-3.5 py-2.5 text-sm outline-none focus:border-[#0F172A]"
                  />
                </div>

                <div>
                  <label className="mb-1 block text-xs font-bold text-slate-700">
                    Mobile Number (WhatsApp Updates) *
                  </label>
                  <input
                    type="tel"
                    required
                    maxLength={10}
                    value={phone}
                    onChange={(e) => setPhone(e.target.value.replace(/\D/g, ""))}
                    placeholder="10-digit mobile number"
                    className="w-full rounded-lg border border-slate-300 px-3.5 py-2.5 text-sm outline-none focus:border-[#0F172A]"
                  />
                </div>

                <div>
                  <label className="mb-1 block text-xs font-bold text-slate-700">
                    Account Email Address *
                  </label>
                  <input
                    type="email"
                    required
                    readOnly
                    value={user.email}
                    className="w-full rounded-lg border border-slate-300 bg-slate-100 px-3.5 py-2.5 text-sm text-slate-700 outline-none"
                  />
                </div>

                <div className="sm:col-span-2">
                  <label className="mb-1 block text-xs font-bold text-slate-700">
                    Street Address / House No. / Landmark *
                  </label>
                  <input
                    type="text"
                    required
                    value={address}
                    onChange={(e) => setAddress(e.target.value)}
                    placeholder="House / Flat, Street, Locality"
                    className="w-full rounded-lg border border-slate-300 px-3.5 py-2.5 text-sm outline-none focus:border-[#0F172A]"
                  />
                </div>

                <div>
                  <label className="mb-1 block text-xs font-bold text-slate-700">Town / City *</label>
                  <input
                    type="text"
                    required
                    value={city}
                    onChange={(e) => setCity(e.target.value)}
                    placeholder="e.g. Kanchrapara / Kolkata"
                    className="w-full rounded-lg border border-slate-300 px-3.5 py-2.5 text-sm outline-none focus:border-[#0F172A]"
                  />
                </div>

                <div>
                  <label className="mb-1 block text-xs font-bold text-slate-700">
                    6-Digit PIN Code (30 km Radius from 743145) *
                  </label>
                  <input
                    type="text"
                    required
                    maxLength={6}
                    value={shippingPin}
                    onChange={(e) => setShippingPin(e.target.value.replace(/\D/g, ""))}
                    placeholder="e.g. 743145"
                    className="w-full rounded-lg border border-slate-300 px-3.5 py-2.5 text-sm outline-none focus:border-[#0F172A]"
                  />
                  <p
                    className={`mt-1 text-[11px] font-semibold ${
                      effectiveRadiusCheck.eligible ? "text-[#16A34A]" : "text-[#DC2626]"
                    }`}
                  >
                    {effectiveRadiusCheck.message}
                  </p>
                </div>

                <div className="sm:col-span-2">
                  <label className="mb-1 block text-xs font-bold text-slate-700">
                    State / Union Territory (Searchable) *
                  </label>
                  <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
                    <input
                      type="text"
                      value={stateSearch}
                      onChange={(e) => setStateSearch(e.target.value)}
                      placeholder="Filter state name..."
                      className="rounded-lg border border-slate-300 px-3.5 py-2 text-xs outline-none focus:border-[#0F172A]"
                    />
                    <select
                      value={shippingState}
                      onChange={(e) => setShippingState(e.target.value)}
                      className="rounded-lg border border-slate-300 bg-white px-3.5 py-2 text-sm font-semibold outline-none focus:border-[#0F172A]"
                    >
                      {(filteredStates.length > 0 ? filteredStates : INDIAN_STATES_SHIPPING).map((s) => (
                        <option key={s.code} value={s.name}>
                          {s.name}
                        </option>
                      ))}
                    </select>
                  </div>
                </div>
              </div>

              <div className="space-y-2.5 pt-2 text-sm">
                <label className="flex cursor-pointer items-center gap-2.5">
                  <input
                    type="checkbox"
                    checked={shipDifferent}
                    onChange={(e) => setShipDifferent(e.target.checked)}
                    className="h-4 w-4 accent-[#111111]"
                  />
                  <span className="font-medium text-slate-700">Ship to a different address?</span>
                </label>

                {shipDifferent && (
                  <input
                    type="text"
                    value={altAddress}
                    onChange={(e) => setAltAddress(e.target.value)}
                    placeholder="Enter alternate street address, city & PIN code"
                    className="w-full rounded-lg border border-slate-300 px-3.5 py-2.5 text-sm outline-none focus:border-[#0F172A]"
                  />
                )}
              </div>

              <div>
                <label className="mb-1 block text-xs font-bold text-slate-700">
                  Order Notes (Optional)
                </label>
                <textarea
                  rows={3}
                  value={orderNotes}
                  onChange={(e) => setOrderNotes(e.target.value)}
                  placeholder="Notes about your order, e.g. courier timing or aquarium setup notes..."
                  className="w-full rounded-lg border border-slate-300 px-3.5 py-2.5 text-sm outline-none focus:border-[#0F172A]"
                />
              </div>
            </div>

            {/* Right Column: Itemized Your Order + Prepaid Payment */}
            <div className="lg:col-span-5">
              <div className="sticky top-24 rounded-3xl border border-slate-200/90 bg-white p-6 shadow-xl shadow-slate-900/[0.04]">
                <div className="flex items-center justify-between gap-3 border-b border-slate-100 pb-4">
                  <div>
                    <h2 className="font-[family-name:var(--font-outfit)] text-xl font-extrabold tracking-tight text-[#0F172A]">
                      Order &amp; Payment
                    </h2>
                    <p className="mt-0.5 text-[11px] text-slate-500">
                      Review items and complete secure Razorpay checkout
                    </p>
                  </div>
                  <span className="inline-flex items-center rounded-full bg-[#EFF6FF] px-3 py-1 text-[11px] font-bold text-[#1E3A8A]">
                    {cart.reduce((sum, i) => sum + i.quantity, 0)} {cart.reduce((sum, i) => sum + i.quantity, 0) === 1 ? "item" : "items"}
                  </span>
                </div>

                <ul className="mt-3 max-h-60 divide-y divide-slate-100 overflow-y-auto pr-1 text-sm">
                  {cart.map((item) => {
                    const p = getProduct(item.productId);
                    if (!p) return null;
                    const chosenVar = item.variationId
                      ? p.variations?.find((v) => v.id === item.variationId)
                      : undefined;
                    const unitPrice = chosenVar ? chosenVar.sellingPrice : p.salePrice;
                    return (
                      <li key={`${item.productId}-${item.variationId || "base"}`} className="flex items-center justify-between gap-3 py-3">
                        <div className="flex items-center gap-3 min-w-0">
                          <div className="h-11 w-11 shrink-0 overflow-hidden rounded-xl border border-slate-200 bg-slate-50">
                            <img src={p.images[0]} alt={p.name} className="h-full w-full object-cover" />
                          </div>
                          <div className="min-w-0">
                            <p className="truncate font-bold text-[#0F172A]">
                              {p.name} <span className="text-slate-400">× {item.quantity}</span>
                            </p>
                            <p className="truncate text-[11px] text-slate-500">
                              {chosenVar ? chosenVar.label : item.variationLabel || p.unitLabel}
                            </p>
                          </div>
                        </div>
                        <span className="shrink-0 font-bold tabular-nums text-[#0F172A]">
                          {formatINR(unitPrice * item.quantity)}
                        </span>
                      </li>
                    );
                  })}
                </ul>

                {/* Price Breakdown */}
                <div className="mt-3 space-y-2 rounded-2xl border border-slate-100 bg-[#F8FAFC] p-4 text-xs">
                  <div className="flex justify-between">
                    <span className="text-slate-600">Subtotal</span>
                    <span className="font-bold tabular-nums text-[#0F172A]">{formatINR(cartSubtotal)}</span>
                  </div>
                  {couponDiscount > 0 && (
                    <div className="flex justify-between text-[#16A34A]">
                      <span>Coupon Discount ({couponCode})</span>
                      <span className="font-bold tabular-nums">-{formatINR(couponDiscount)}</span>
                    </div>
                  )}
                  {creditCardSurcharge > 0 && (
                    <div className="flex justify-between text-amber-800">
                      <span>Credit Card Processing Fee (3%)</span>
                      <span className="font-bold tabular-nums">+{formatINR(creditCardSurcharge)}</span>
                    </div>
                  )}
                  <div className="flex items-start gap-2 rounded-xl border border-red-200/80 bg-red-50/80 p-2.5 text-[11px] font-semibold leading-snug text-[#DC2626]">
                    <Truck className="mt-0.5 h-3.5 w-3.5 shrink-0" />
                    <span>
                      Delivery charges will apply and will be informed before order confirmation via phone call. Maximum delivery time: 7 days.
                    </span>
                  </div>
                  <div className="flex items-center justify-between border-t border-slate-200/80 pt-2.5">
                    <span className="font-[family-name:var(--font-outfit)] text-sm font-extrabold text-[#0F172A]">
                      Total Bill Payable
                    </span>
                    <span className="font-[family-name:var(--font-outfit)] text-xl font-extrabold tabular-nums text-[#1E3A8A]">
                      {formatINR(totalPayable)}
                    </span>
                  </div>
                </div>

                {/* Payment Options (Razorpay Gateway: UPI QR, GPay/PhonePe, Cards, NetBanking, EMI & 50% COD Advance) */}
                <div className="mt-6 space-y-3.5 border-t border-slate-100 pt-5">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div>
                      <h3 className="font-[family-name:var(--font-outfit)] text-sm font-extrabold tracking-tight text-[#0F172A]">
                        Select Payment Method
                      </h3>
                      <p className="text-[11px] text-slate-500">
                        Encrypted Razorpay Checkout · Instant Confirmation
                      </p>
                    </div>
                    <span className="inline-flex items-center gap-1 rounded-full border border-emerald-200 bg-emerald-50 px-2.5 py-1 text-[10px] font-extrabold uppercase tracking-wider text-[#16A34A]">
                      <Lock className="h-3 w-3" /> Razorpay Verified
                    </span>
                  </div>

                  {razorpayConfigured === false && (
                    <div className="rounded-xl border border-red-200 bg-red-50 p-3 text-[11px] font-bold text-[#DC2626]">
                      Razorpay payment gateway is not configured yet. Please add your Razorpay Key ID &amp; Key Secret in Admin Settings &rarr; Razorpay (or <code className="font-mono">.env.local</code>) before placing orders.
                    </div>
                  )}

                  {hasLivestockInCart && (
                    <div className="flex items-start gap-2 rounded-xl border border-sky-200/80 bg-gradient-to-r from-sky-50 to-cyan-50/70 p-3 text-[11px] text-sky-900">
                      <Sparkles className="mt-0.5 h-3.5 w-3.5 shrink-0 text-sky-600" />
                      <span>
                        <strong>Live Livestock Tip:</strong> Prepaid UPI / QR payments get priority packing for Mon–Thu live dispatch. Cash on Delivery (COD) requires 50% advance via Razorpay.
                      </span>
                    </div>
                  )}

                  <div className="space-y-2 text-xs">
                    {[
                      {
                        id: "upi" as const,
                        title: "UPI / Scan QR",
                        subtitle: "Google Pay, PhonePe, Paytm, BHIM",
                        badge: "Popular",
                        badgeTone: "bg-emerald-50 text-[#16A34A] border-emerald-200",
                        Icon: QrCode,
                      },
                      {
                        id: "upi_credit_card" as const,
                        title: "Credit Card QR / Credit Card via UPI",
                        subtitle: "Scan & pay with RuPay Credit Card on UPI",
                        Icon: QrCode,
                      },
                      {
                        id: "credit_card" as const,
                        title: "Credit Card",
                        subtitle: "Visa, Mastercard, RuPay, Amex",
                        Icon: CreditCard,
                      },
                      {
                        id: "debit_card" as const,
                        title: "Debit Card",
                        subtitle: "Visa, Mastercard, RuPay ATM Cards",
                        Icon: CreditCard,
                      },
                      {
                        id: "netbanking" as const,
                        title: "NetBanking",
                        subtitle: "SBI, HDFC, ICICI, Axis & 50+ Indian Banks",
                        Icon: Landmark,
                      },
                      {
                        id: "emi" as const,
                        title: "Cardless / Credit Card EMI",
                        subtitle:
                          billAfterDiscount < 3000
                            ? `Available on orders ${formatINR(3000)}+`
                            : "Easy monthly installments via Razorpay",
                        disabled: billAfterDiscount < 3000,
                        Icon: CalendarClock,
                      },
                      {
                        id: "cod" as const,
                        title: "Cash on Delivery (COD)",
                        subtitle: `Pay 50% advance (${formatINR(
                          codBreakdown.advancePrepay
                        )}) now; remaining 50% before shipment`,
                        badge: "50% Advance",
                        badgeTone: "bg-amber-50 text-amber-800 border-amber-200",
                        Icon: Banknote,
                      },
                    ].map((opt) => {
                      const isSelected = paymentMethod === opt.id;
                      const Icon = opt.Icon;
                      return (
                        <label
                          key={opt.id}
                          className={`group relative flex items-center gap-3 rounded-2xl border p-3.5 transition-all ${
                            opt.disabled
                              ? "cursor-not-allowed border-slate-200 bg-slate-50/70 opacity-55"
                              : isSelected
                              ? "cursor-pointer border-[#1E3A8A] bg-gradient-to-r from-[#EFF6FF] via-[#F8FAFC] to-[#ECFEFF]/70 shadow-xs ring-2 ring-[#1E3A8A]/15"
                              : "cursor-pointer border-slate-200/90 bg-white hover:border-slate-300 hover:bg-slate-50/60"
                          }`}
                        >
                          <input
                            type="radio"
                            name="paymentMethod"
                            disabled={opt.disabled}
                            checked={isSelected}
                            onChange={() => setPaymentMethod(opt.id)}
                            className="sr-only"
                          />
                          <span
                            className={`flex h-9 w-9 shrink-0 items-center justify-center rounded-xl transition-colors ${
                              isSelected
                                ? "bg-gradient-to-br from-[#0F172A] to-[#1E3A8A] text-white shadow-xs"
                                : "bg-slate-100 text-slate-600 group-hover:bg-slate-200/70"
                            }`}
                          >
                            <Icon className="h-4 w-4" />
                          </span>
                          <span className="min-w-0 flex-1">
                            <span className="flex flex-wrap items-center gap-1.5">
                              <span className="font-bold text-[#0F172A]">{opt.title}</span>
                              {opt.badge && (
                                <span
                                  className={`inline-flex items-center rounded-full border px-2 py-0.5 text-[10px] font-bold ${opt.badgeTone}`}
                                >
                                  {opt.badge}
                                </span>
                              )}
                            </span>
                            <span className="mt-0.5 block text-[11px] text-slate-500">
                              {opt.subtitle}
                            </span>
                          </span>
                          <span
                            aria-hidden="true"
                            className={`flex h-5 w-5 shrink-0 items-center justify-center rounded-full border-2 transition-all ${
                              isSelected
                                ? "border-[#1E3A8A] bg-[#1E3A8A]"
                                : "border-slate-300 bg-white group-hover:border-slate-400"
                            }`}
                          >
                            {isSelected && <span className="h-2 w-2 rounded-full bg-white" />}
                          </span>
                        </label>
                      );
                    })}
                  </div>

                  {paymentMethod === "cod" ? (
                    <div className="space-y-2.5 rounded-2xl border border-amber-200 bg-gradient-to-br from-amber-50 to-orange-50/40 p-4 text-left text-[11px]">
                      <div className="flex items-center justify-between">
                        <span className="font-extrabold text-[#0F172A]">
                          COD 50% Advance Split (Razorpay)
                        </span>
                        <span className="rounded-full bg-amber-100 px-2 py-0.5 text-[10px] font-bold text-amber-900">
                          Split Payment
                        </span>
                      </div>
                      <div className="space-y-1.5 rounded-xl bg-white/80 p-3 ring-1 ring-amber-200/60">
                        <div className="flex justify-between">
                          <span className="text-slate-600">Product Bill:</span>
                          <span className="font-bold tabular-nums text-[#0F172A]">{formatINR(billAfterDiscount)}</span>
                        </div>
                        <div className="flex justify-between border-t border-amber-100 pt-1.5 font-extrabold text-[#1E3A8A]">
                          <span>50% Advance Payable Now:</span>
                          <span className="tabular-nums">{formatINR(gatewayPayAmount)}</span>
                        </div>
                        <div className="flex justify-between font-bold text-amber-800">
                          <span>Remaining 50% (Before Shipment):</span>
                          <span className="tabular-nums">{formatINR(codBalanceAfterAdvance)}</span>
                        </div>
                      </div>
                      <p className="font-semibold text-[#DC2626]">
                        Note: Applicable delivery charge will be discussed over phone call and collected with the remaining 50% before shipment.
                      </p>
                      <label className="flex cursor-pointer items-start gap-2.5 rounded-xl border border-amber-200 bg-white p-3 font-semibold text-[#0F172A] transition hover:border-amber-300">
                        <input
                          type="checkbox"
                          checked={codAdvanceConfirmed}
                          onChange={(e) => setCodAdvanceConfirmed(e.target.checked)}
                          className="mt-0.5 h-4 w-4 accent-[#16A34A]"
                        />
                        <span>
                          I agree to pay the {formatINR(gatewayPayAmount)} COD advance now via Razorpay. Remaining 50% ({formatINR(codBalanceAfterAdvance)}) plus delivery charges will be paid before shipment.
                        </span>
                      </label>
                    </div>
                  ) : (
                    <div className="rounded-2xl border border-[#1E3A8A]/15 bg-gradient-to-br from-[#F0F7FF] to-white p-4 text-[11px] text-slate-600">
                      <div className="flex items-center justify-between gap-2">
                        <span className="font-bold text-[#0F172A]">Payable Now via Razorpay</span>
                        <span className="font-[family-name:var(--font-outfit)] text-base font-extrabold tabular-nums text-[#1E3A8A]">
                          {formatINR(gatewayPayAmount)}
                        </span>
                      </div>
                      <p className="mt-1.5 leading-relaxed">
                        Clicking the button below opens <strong>Razorpay Secure Checkout</strong>
                        {creditCardSurcharge > 0 ? (
                          <span className="font-semibold text-amber-800">
                            {" "}
                            (includes 3% credit card fee: +{formatINR(creditCardSurcharge)})
                          </span>
                        ) : (
                          " supporting UPI QR, GPay, PhonePe, Paytm, Cards & NetBanking"
                        )}
                        . Your order is confirmed immediately once payment succeeds.
                      </p>
                    </div>
                  )}
                </div>

                {/* Explicit Checkout Terms & Conditions Box */}
                <div className="mt-5 space-y-1.5 rounded-2xl border border-slate-200/90 bg-[#F8FAFC] p-4 text-[11px] text-slate-700">
                  <div className="font-extrabold uppercase tracking-wider text-[#0F172A]">
                    Checkout Terms &amp; Conditions
                  </div>
                  <ul className="list-disc space-y-1 pl-4 leading-relaxed">
                    <li className="font-bold text-[#DC2626]">
                      Delivery charges will apply and will be discussed and informed over a phone call before order confirmation.
                    </li>
                    <li>
                      <strong>Credit Card Surcharge:</strong> Any payment made via <strong>Credit Card</strong> (through Card, Credit Card on UPI, or EMI) increases the payable amount by <strong>3%</strong>.
                    </li>
                    <li>
                      For <strong>Cash on Delivery (COD)</strong>, <strong>50% of the bill amount</strong> must be pre-paid upfront via Razorpay; the <strong>remaining 50% balance (plus applicable delivery charge) will be collected before shipment</strong>.
                    </li>
                    <li>
                      <strong>Maximum delivery time: 7 days</strong> from order confirmation.
                    </li>
                    <li>
                      Live arrival claims require a continuous 360° unboxing video within 3 hours of delivery.
                    </li>
                  </ul>
                </div>

                {/* Terms & Privacy Checkbox */}
                <label className="mt-4 flex cursor-pointer items-start gap-2.5 rounded-xl border border-slate-200/80 bg-white px-3.5 py-2.5 text-xs text-slate-600 transition hover:border-slate-300">
                  <input
                    type="checkbox"
                    checked={acceptedTerms}
                    onChange={(e) => setAcceptedTerms(e.target.checked)}
                    className="mt-0.5 h-4 w-4 accent-[#1E3A8A]"
                  />
                  <span>
                    I have read and agree to the Checkout{" "}
                    <Link href="/terms-and-conditions" className="font-bold text-[#1E3A8A] underline">
                      Terms &amp; Conditions
                    </Link>{" "}
                    and{" "}
                    <Link href="/privacy-policy" className="font-bold text-[#1E3A8A] underline">
                      Privacy Policy
                    </Link>
                    .
                  </span>
                </label>

                {!pinnedCoords && (
                  <div className="mt-4 flex items-center justify-between gap-2 rounded-xl border border-amber-300 bg-amber-50 p-3 text-xs font-bold text-amber-950">
                    <span>Select your location on map first to enable checkout.</span>
                    <button
                      type="button"
                      onClick={() => setMapModalOpen(true)}
                      className="shrink-0 rounded-lg bg-[#1E3A8A] px-3 py-1.5 text-[11px] font-bold text-white shadow-xs hover:bg-[#0F172A]"
                    >
                      Select on Map
                    </button>
                  </div>
                )}

                {pinnedCoords && effectiveRadiusCheck.amountNeeded > 0 && (
                  <div className="mt-4 rounded-xl border border-red-300 bg-red-50 p-3 text-xs font-bold text-[#DC2626]">
                    Distance ({effectiveRadiusCheck.distanceKm} km) is over 30 km. Add{" "}
                    <span className="underline">{formatINR(effectiveRadiusCheck.amountNeeded)}</span> more to reach the{" "}
                    {formatINR(OVER_30KM_MIN_ORDER_VALUE)} minimum order for delivery.
                  </div>
                )}

                <button
                  type="submit"
                  disabled={
                    submitting ||
                    verifyingPayment ||
                    !pinnedCoords ||
                    !effectiveRadiusCheck.eligible ||
                    razorpayConfigured === false
                  }
                  className="mt-5 flex w-full items-center justify-center gap-2 rounded-2xl bg-gradient-to-r from-[#0F172A] via-[#1E3A8A] to-[#0284C7] py-4 text-sm font-extrabold text-white shadow-lg shadow-[#1E3A8A]/25 transition hover:-translate-y-0.5 hover:shadow-xl disabled:translate-y-0 disabled:bg-slate-400 disabled:from-slate-400 disabled:via-slate-400 disabled:to-slate-400 disabled:shadow-none"
                >
                  <ShieldCheck className="h-4 w-4" />
                  {verifyingPayment
                    ? "Verifying Razorpay Payment..."
                    : submitting
                    ? "Completing Payment..."
                    : paymentMethod === "cod"
                    ? `Pay ${formatINR(gatewayPayAmount)} Advance & Place COD Order`
                    : `Pay ${formatINR(gatewayPayAmount)} with Razorpay`}
                </button>
                <div className="mt-3 flex flex-wrap items-center justify-center gap-x-4 gap-y-1 text-[10px] font-semibold text-slate-400">
                  <span className="inline-flex items-center gap-1">
                    <Lock className="h-3 w-3 text-[#16A34A]" /> 256-Bit SSL Encrypted
                  </span>
                  <span>Instant UPI · Cards · NetBanking · COD</span>
                </div>
              </div>
            </div>
          </form>
        )}
        </>
        )}
      </div>

      <DeliveryMapPicker
        open={mapModalOpen}
        onClose={() => setMapModalOpen(false)}
        initialCoords={pinnedCoords}
        orderSubtotal={billAfterDiscount}
        storeOrigin={storeOrigin}
        onConfirmLocation={handleConfirmMapLocation}
      />
    </div>
  );
}

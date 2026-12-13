import crypto from "node:crypto";
import { getDb } from "@/lib/db";

export interface RazorpayConfig {
  keyId: string;
  keySecret: string;
  webhookSecret: string;
}

export interface RazorpayOrderResponse {
  id: string;
  entity: "order";
  amount: number;
  amount_paid: number;
  amount_due: number;
  currency: string;
  receipt: string;
  status: string;
}

export interface RazorpayPaymentEntity {
  id: string;
  entity: "payment";
  amount: number;
  currency: string;
  status: string;
  order_id: string | null;
  method: string;
  captured: boolean;
  email?: string;
  contact?: string;
  vpa?: string;
  card_id?: string | null;
  card?: {
    id?: string;
    type?: string;
    network?: string;
    last4?: string;
  } | null;
  upi?: {
    vpa?: string;
    payer_account_type?: string;
  } | null;
  error_description?: string | null;
}

export function isRazorpayCreditCardPayment(payment: RazorpayPaymentEntity): boolean {
  const method = (payment.method || "").toLowerCase();
  const cardType = (payment.card?.type || "").toLowerCase();
  const upiAccType = (payment.upi?.payer_account_type || "").toLowerCase();

  if (cardType === "credit") return true;
  if (upiAccType.includes("credit")) return true;
  if (method === "emi" && cardType !== "debit") return true;
  return false;
}

export function resolveRazorpayConfig(): RazorpayConfig {
  let dbSettings: Record<string, string> = {};
  try {
    const db = getDb();
    const rows = db
      .prepare("SELECT key, value FROM store_settings WHERE key LIKE 'razorpay_%'")
      .all() as { key: string; value: string }[];
    dbSettings = Object.fromEntries(rows.map((r) => [r.key, r.value]));
  } catch {
    dbSettings = {};
  }

  const envKeyId = process.env.RAZORPAY_KEY_ID?.trim() || "";
  const envKeySecret = process.env.RAZORPAY_KEY_SECRET?.trim() || "";
  const useEnvKeys = Boolean(envKeyId && envKeySecret);

  const keyId = useEnvKeys ? envKeyId : envKeyId || dbSettings.razorpay_key_id?.trim() || "";
  const keySecret = useEnvKeys
    ? envKeySecret
    : envKeySecret || dbSettings.razorpay_key_secret?.trim() || "";
  const webhookSecret =
    process.env.RAZORPAY_WEBHOOK_SECRET?.trim() ||
    dbSettings.razorpay_webhook_secret?.trim() ||
    "";

  return { keyId, keySecret, webhookSecret };
}

export function isRazorpayConfigured(): boolean {
  const cfg = resolveRazorpayConfig();
  return Boolean(cfg.keyId && cfg.keySecret);
}

function getRazorpayAuthHeader(cfg: RazorpayConfig): string {
  if (!cfg.keyId || !cfg.keySecret) {
    throw new Error(
      "Razorpay is not configured yet. Please add Razorpay Key ID and Key Secret in Admin Settings or .env.local."
    );
  }
  const encoded = Buffer.from(`${cfg.keyId}:${cfg.keySecret}`, "utf8").toString("base64");
  return `Basic ${encoded}`;
}

export function verifyRazorpayPaymentSignature(input: {
  orderId: string;
  paymentId: string;
  signature: string;
  keySecret?: string;
}): boolean {
  const secret = (input.keySecret ?? resolveRazorpayConfig().keySecret).trim();
  const orderId = (input.orderId || "").trim();
  const paymentId = (input.paymentId || "").trim();
  const signature = (input.signature || "").trim();

  if (!secret || !orderId || !paymentId || !signature) return false;

  const expected = crypto
    .createHmac("sha256", secret)
    .update(`${orderId}|${paymentId}`)
    .digest("hex");

  const expectedBuf = Buffer.from(expected, "utf8");
  const providedBuf = Buffer.from(signature, "utf8");
  if (expectedBuf.length !== providedBuf.length) return false;
  return crypto.timingSafeEqual(expectedBuf, providedBuf);
}

export async function createRazorpayOrder(input: {
  amountInInr: number;
  receipt: string;
  notes?: Record<string, string>;
}): Promise<{ order: RazorpayOrderResponse; keyId: string }> {
  const cfg = resolveRazorpayConfig();
  const authHeader = getRazorpayAuthHeader(cfg);

  const amountPaise = Math.round(Number(input.amountInInr) * 100);
  if (!Number.isFinite(amountPaise) || amountPaise < 100) {
    throw new Error("Razorpay payable amount must be at least Rs. 1.");
  }

  const res = await fetch("https://api.razorpay.com/v1/orders", {
    method: "POST",
    headers: {
      Authorization: authHeader,
      "Content-Type": "application/json",
    },
    body: JSON.stringify({
      amount: amountPaise,
      currency: "INR",
      receipt: input.receipt.slice(0, 40),
      payment_capture: 1,
      notes: input.notes || {},
    }),
  });

  const data = (await res.json()) as RazorpayOrderResponse & {
    error?: { description?: string; reason?: string };
  };
  if (!res.ok || !data?.id) {
    throw new Error(
      data?.error?.description || `Razorpay order creation failed (HTTP ${res.status}).`
    );
  }

  return { order: data, keyId: cfg.keyId };
}

export async function fetchAndEnsureRazorpayPaymentCaptured(input: {
  paymentId: string;
  expectedOrderId: string;
  expectedAmountInInr: number;
}): Promise<RazorpayPaymentEntity> {
  const cfg = resolveRazorpayConfig();
  const authHeader = getRazorpayAuthHeader(cfg);

  const paymentId = (input.paymentId || "").trim();
  if (!paymentId) {
    throw new Error("Missing Razorpay payment ID.");
  }

  const res = await fetch(
    `https://api.razorpay.com/v1/payments/${encodeURIComponent(paymentId)}?expand[]=card`,
    {
      method: "GET",
      headers: { Authorization: authHeader },
      cache: "no-store",
    }
  );

  let payment = (await res.json()) as RazorpayPaymentEntity & {
    error?: { description?: string };
  };
  if (!res.ok || !payment?.id) {
    throw new Error(
      payment?.error?.description || `Could not verify payment with Razorpay (HTTP ${res.status}).`
    );
  }

  if (payment.order_id && payment.order_id !== input.expectedOrderId) {
    throw new Error("Razorpay payment does not match the created checkout order.");
  }

  if (payment.currency !== "INR") {
    throw new Error(`Invalid Razorpay currency: ${payment.currency}. Expected INR.`);
  }

  const expectedPaise = Math.round(Number(input.expectedAmountInInr) * 100);
  if (Math.round(payment.amount) !== expectedPaise) {
    throw new Error(
      `Paid Razorpay amount (Rs. ${(payment.amount / 100).toFixed(2)}) does not match expected amount (Rs. ${(expectedPaise / 100).toFixed(2)}).`
    );
  }

  // If Razorpay returned 'authorized', capture the exact verified amount immediately
  if (payment.status === "authorized" && !payment.captured) {
    const capRes = await fetch(
      `https://api.razorpay.com/v1/payments/${encodeURIComponent(paymentId)}/capture`,
      {
        method: "POST",
        headers: {
          Authorization: authHeader,
          "Content-Type": "application/json",
        },
        body: JSON.stringify({ amount: expectedPaise, currency: "INR" }),
      }
    );
    const capData = (await capRes.json()) as RazorpayPaymentEntity & {
      error?: { description?: string };
    };
    if (!capRes.ok || !capData?.id) {
      throw new Error(
        capData?.error?.description || `Razorpay capture failed (HTTP ${capRes.status}).`
      );
    }
    payment = capData;
  }

  if (payment.status !== "captured" && !payment.captured) {
    throw new Error(
      payment.error_description ||
        `Razorpay payment status is "${payment.status}". Only completed payments can place an order.`
    );
  }

  return payment;
}

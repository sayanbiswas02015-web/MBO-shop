import type { IndianStateShipping } from "@/types/store";

export const INDIAN_STATES_SHIPPING: IndianStateShipping[] = [
  { code: "WB", name: "West Bengal", zone: "Local (West Bengal)", shippingFee: 149, estimatedDays: "1–2 Days" },
  { code: "OR", name: "Odisha", zone: "Metro & East", shippingFee: 249, estimatedDays: "2–3 Days" },
  { code: "JH", name: "Jharkhand", zone: "Metro & East", shippingFee: 249, estimatedDays: "2–3 Days" },
  { code: "BR", name: "Bihar", zone: "Metro & East", shippingFee: 249, estimatedDays: "2–3 Days" },
  { code: "DL", name: "Delhi NCR", zone: "Metro & East", shippingFee: 279, estimatedDays: "2–3 Days" },
  { code: "MH", name: "Maharashtra", zone: "Metro & East", shippingFee: 299, estimatedDays: "2–3 Days" },
  { code: "KA", name: "Karnataka", zone: "South & West", shippingFee: 299, estimatedDays: "2–4 Days" },
  { code: "TN", name: "Tamil Nadu", zone: "South & West", shippingFee: 299, estimatedDays: "2–4 Days" },
  { code: "TS", name: "Telangana", zone: "South & West", shippingFee: 299, estimatedDays: "2–4 Days" },
  { code: "AP", name: "Andhra Pradesh", zone: "South & West", shippingFee: 329, estimatedDays: "2–4 Days" },
  { code: "KL", name: "Kerala", zone: "South & West", shippingFee: 349, estimatedDays: "3–4 Days" },
  { code: "GJ", name: "Gujarat", zone: "South & West", shippingFee: 329, estimatedDays: "2–4 Days" },
  { code: "RJ", name: "Rajasthan", zone: "North & Central", shippingFee: 329, estimatedDays: "3–4 Days" },
  { code: "UP", name: "Uttar Pradesh", zone: "North & Central", shippingFee: 299, estimatedDays: "2–4 Days" },
  { code: "MP", name: "Madhya Pradesh", zone: "North & Central", shippingFee: 319, estimatedDays: "2–4 Days" },
  { code: "HR", name: "Haryana", zone: "North & Central", shippingFee: 299, estimatedDays: "2–3 Days" },
  { code: "PB", name: "Punjab", zone: "North & Central", shippingFee: 329, estimatedDays: "3–4 Days" },
  { code: "CG", name: "Chhattisgarh", zone: "North & Central", shippingFee: 299, estimatedDays: "2–4 Days" },
  { code: "UK", name: "Uttarakhand", zone: "North & Central", shippingFee: 349, estimatedDays: "3–4 Days" },
  { code: "GA", name: "Goa", zone: "South & West", shippingFee: 349, estimatedDays: "3–4 Days" },
  { code: "AS", name: "Assam", zone: "North-East & Islands", shippingFee: 349, estimatedDays: "2–4 Days" },
  { code: "TR", name: "Tripura", zone: "North-East & Islands", shippingFee: 369, estimatedDays: "3–4 Days" },
  { code: "ML", name: "Meghalaya", zone: "North-East & Islands", shippingFee: 369, estimatedDays: "3–4 Days" },
  { code: "HP", name: "Himachal Pradesh", zone: "North & Central", shippingFee: 379, estimatedDays: "3–4 Days" },
  { code: "JK", name: "Jammu & Kashmir", zone: "North & Central", shippingFee: 399, estimatedDays: "3–4 Days" },
  { code: "CH", name: "Chandigarh", zone: "North & Central", shippingFee: 299, estimatedDays: "2–3 Days" },
  { code: "PY", name: "Puducherry", zone: "South & West", shippingFee: 329, estimatedDays: "3–4 Days" },
];

export function isValidIndianPin(pin: string): boolean {
  return /^[1-9][0-9]{5}$/.test(pin.trim());
}

export function calculateChargeableShipping(stateName: string, pinCode?: string, subtotal = 0): {
  fee: number;
  estimatedDays: string;
  zone: string;
  insulatedBoxIncluded: boolean;
} {
  const matched = INDIAN_STATES_SHIPPING.find(
    (s) => s.name.toLowerCase() === stateName.toLowerCase() || s.code.toLowerCase() === stateName.toLowerCase()
  );

  // Kanchrapara / Nadia / North 24 Parganas local PIN check (743xxx / 700xxx)
  const cleanPin = (pinCode || "").trim();
  if (cleanPin.startsWith("743")) {
    return {
      fee: 99,
      estimatedDays: "Same / Next Day Local Dispatch",
      zone: "Kanchrapara & Nearby Local Zone",
      insulatedBoxIncluded: true,
    };
  }

  if (matched) {
    // Slightly higher insulated thermal box surcharge only on very heavy orders > ₹5,000, still strictly chargeable
    const boxFee = subtotal >= 5000 ? matched.shippingFee + 100 : matched.shippingFee;
    return {
      fee: boxFee,
      estimatedDays: matched.estimatedDays,
      zone: matched.zone,
      insulatedBoxIncluded: true,
    };
  }

  return {
    fee: 299,
    estimatedDays: "2–4 Days",
    zone: "Pan-India Express Insulated Box",
    insulatedBoxIncluded: true,
  };
}

export interface CouponRule {
  code: string;
  description: string;
  type: "percent" | "flat";
  value: number;
  minSubtotal: number;
  maxDiscount?: number | null;
  isActive?: boolean;
  expiresAt?: string | null;
}

export const COUPON_RULES: CouponRule[] = [
  {
    code: "MBO10",
    description: "10% OFF your first aquarium order",
    type: "percent",
    value: 10,
    minSubtotal: 0,
    maxDiscount: null,
    isActive: true,
    expiresAt: null,
  },
  {
    code: "OCEAN150",
    description: "₹150 OFF on orders above ₹1,500",
    type: "flat",
    value: 150,
    minSubtotal: 1500,
    maxDiscount: null,
    isActive: true,
    expiresAt: null,
  },
];

export function evaluateCoupon(
  code: string,
  subtotal: number,
  rules: CouponRule[] = COUPON_RULES
): {
  valid: boolean;
  discount: number;
  message: string;
  normalizedCode?: string;
} {
  const normalized = code.trim().toUpperCase();
  if (!normalized) {
    return { valid: false, discount: 0, message: "Please enter a coupon code." };
  }
  const rule = rules.find((c) => c.code.toUpperCase() === normalized);
  if (!rule) {
    return { valid: false, discount: 0, message: "Invalid or expired promo code." };
  }
  if (rule.isActive === false) {
    return { valid: false, discount: 0, message: `Promo code ${rule.code} is currently inactive.` };
  }
  if (rule.expiresAt) {
    const expMs = new Date(rule.expiresAt).getTime();
    if (Number.isFinite(expMs) && expMs < Date.now()) {
      return { valid: false, discount: 0, message: `Promo code ${rule.code} has expired.` };
    }
  }
  if (subtotal < rule.minSubtotal) {
    return {
      valid: false,
      discount: 0,
      message: `Minimum order of ₹${rule.minSubtotal} required for ${rule.code}.`,
    };
  }
  let discount =
    rule.type === "percent"
      ? Math.round((subtotal * rule.value) / 100)
      : Math.round(rule.value);
  if (rule.maxDiscount && rule.maxDiscount > 0) {
    discount = Math.min(discount, Math.round(rule.maxDiscount));
  }
  return {
    valid: true,
    discount: Math.min(Math.max(0, discount), subtotal),
    message: `${rule.code} applied: ${rule.description}`,
    normalizedCode: rule.code,
  };
}

export const MIN_HOME_DELIVERY_BILL = 0;
export const OVER_30KM_MIN_ORDER_VALUE = 999;
export const CREDIT_CARD_SURCHARGE_RATE = 0.03;

export type CheckoutPaymentMethodKey =
  | "qr"
  | "upi"
  | "upi_credit_card"
  | "debit_card"
  | "credit_card"
  | "card"
  | "netbanking"
  | "emi"
  | "cod";

export function isCreditCardMethodKey(
  key?: string,
  codViaCreditCard = false
): boolean {
  if (!key) return false;
  if (key === "credit_card" || key === "upi_credit_card" || key === "card" || key === "emi") {
    return true;
  }
  return key === "cod" && Boolean(codViaCreditCard);
}

export function calculateCreditCardSurcharge(
  baseAmountInr: number,
  applySurcharge: boolean
): { baseAmount: number; surcharge: number; finalAmount: number } {
  const cleanBase = Math.max(0, Number(Number(baseAmountInr || 0).toFixed(2)));
  if (!applySurcharge || cleanBase <= 0) {
    return { baseAmount: cleanBase, surcharge: 0, finalAmount: cleanBase };
  }
  const surcharge = Number((cleanBase * CREDIT_CARD_SURCHARGE_RATE).toFixed(2));
  const finalAmount = Number((cleanBase + surcharge).toFixed(2));
  return { baseAmount: cleanBase, surcharge, finalAmount };
}

export function checkMinDeliveryBill(subtotal: number): {
  eligible: boolean;
  amountNeeded: number;
  message: string;
} {
  const cleanSub = Math.max(0, Math.round(subtotal));
  return {
    eligible: cleanSub > 0,
    amountNeeded: 0,
    message: "No minimum order amount required for delivery.",
  };
}

export const STORE_ORIGIN = {
  pinCode: "743145",
  name: "Milannagar, Rathtala, Kanchrapara",
  lat: 22.9442,
  lng: 88.4335,
  maxRadiusKm: 30,
};

export interface StoreOriginConfig {
  lat: number;
  lng: number;
  name?: string;
  pinCode?: string;
  maxRadiusKm?: number;
}

interface PinCoord {
  pin: string;
  area: string;
  district: string;
  lat: number;
  lng: number;
}

// Verified PIN codes around Kanchrapara (743145) across Nadia, North 24 Parganas & Hooghly
const LOCAL_PIN_COORDS: PinCoord[] = [
  { pin: "743145", area: "Kanchrapara / Milannagar / Rathtala", district: "North 24 Parganas", lat: 22.9442, lng: 88.4335 },
  { pin: "743134", area: "Halisahar", district: "North 24 Parganas", lat: 22.9278, lng: 88.4195 },
  { pin: "743135", area: "Jetia / Halisahar", district: "North 24 Parganas", lat: 22.9185, lng: 88.4290 },
  { pin: "743136", area: "Halisahar Station Road", district: "North 24 Parganas", lat: 22.9245, lng: 88.4360 },
  { pin: "741235", area: "Kalyani", district: "Nadia", lat: 22.9751, lng: 88.4345 },
  { pin: "741251", area: "Kalyani University / Simanta", district: "Nadia", lat: 22.9862, lng: 88.4480 },
  { pin: "741234", area: "Gayeshpur", district: "Nadia", lat: 22.9718, lng: 88.4872 },
  { pin: "741245", area: "Kalyani Ghoshpara", district: "Nadia", lat: 22.9660, lng: 88.4580 },
  { pin: "743165", area: "Naihati", district: "North 24 Parganas", lat: 22.8936, lng: 88.4214 },
  { pin: "743166", area: "Naihati Garifa", district: "North 24 Parganas", lat: 22.8880, lng: 88.4090 },
  { pin: "743123", area: "Bhatpara", district: "North 24 Parganas", lat: 22.8664, lng: 88.4036 },
  { pin: "743125", area: "Jagaddal", district: "North 24 Parganas", lat: 22.8520, lng: 88.3960 },
  { pin: "743126", area: "Kankinara", district: "North 24 Parganas", lat: 22.8595, lng: 88.4075 },
  { pin: "743127", area: "Shyamnagar", district: "North 24 Parganas", lat: 22.8331, lng: 88.3910 },
  { pin: "743133", area: "Garulia / Ichapur", district: "North 24 Parganas", lat: 22.8180, lng: 88.3740 },
  { pin: "743144", area: "Ichapur Nawabganj", district: "North 24 Parganas", lat: 22.8110, lng: 88.3700 },
  { pin: "743120", area: "Barrackpore", district: "North 24 Parganas", lat: 22.7674, lng: 88.3883 },
  { pin: "743121", area: "Barrackpore Cantt", district: "North 24 Parganas", lat: 22.7600, lng: 88.3680 },
  { pin: "743122", area: "Palta / Barrackpore", district: "North 24 Parganas", lat: 22.7830, lng: 88.3780 },
  { pin: "743119", area: "Titagarh", district: "North 24 Parganas", lat: 22.7380, lng: 88.3760 },
  { pin: "743116", area: "Khardah", district: "North 24 Parganas", lat: 22.7180, lng: 88.3790 },
  { pin: "743110", area: "Sodepur", district: "North 24 Parganas", lat: 22.6990, lng: 88.3890 },
  { pin: "743114", area: "Panihati", district: "North 24 Parganas", lat: 22.6920, lng: 88.3760 },
  { pin: "741222", area: "Chakdaha", district: "Nadia", lat: 23.0764, lng: 88.5236 },
  { pin: "741249", area: "Haringhata / Mohanpur", district: "Nadia", lat: 22.9570, lng: 88.5540 },
  { pin: "741246", area: "Madanpur", district: "Nadia", lat: 23.0205, lng: 88.4900 },
  { pin: "741201", area: "Ranaghat", district: "Nadia", lat: 23.1755, lng: 88.5670 },
  { pin: "741202", area: "Ranaghat Anulia", district: "Nadia", lat: 23.1680, lng: 88.5520 },
  { pin: "712502", area: "Tribeni", district: "Hooghly", lat: 22.9870, lng: 88.3990 },
  { pin: "712503", area: "Bansberia", district: "Hooghly", lat: 22.9610, lng: 88.4010 },
  { pin: "712123", area: "Bandel", district: "Hooghly", lat: 22.9270, lng: 88.3840 },
  { pin: "712101", area: "Chinsurah", district: "Hooghly", lat: 22.8890, lng: 88.3910 },
  { pin: "712103", area: "Hooghly", district: "Hooghly", lat: 22.9050, lng: 88.3920 },
  { pin: "712136", area: "Chandannagar", district: "Hooghly", lat: 22.8670, lng: 88.3670 },
  { pin: "712148", area: "Mogra", district: "Hooghly", lat: 22.9880, lng: 88.3740 },
  { pin: "712121", area: "Bhadreswar", district: "Hooghly", lat: 22.8260, lng: 88.3520 },
  { pin: "712222", area: "Baidyabati", district: "Hooghly", lat: 22.7900, lng: 88.3270 },
  { pin: "712201", area: "Serampore", district: "Hooghly", lat: 22.7520, lng: 88.3420 },
  { pin: "700124", area: "Barasat", district: "North 24 Parganas", lat: 22.7226, lng: 88.4810 },
  { pin: "700125", area: "Barasat Kazipara", district: "North 24 Parganas", lat: 22.7310, lng: 88.4940 },
  { pin: "700126", area: "Barasat Hridaypur", district: "North 24 Parganas", lat: 22.7070, lng: 88.4730 },
  { pin: "700129", area: "Madhyamgram", district: "North 24 Parganas", lat: 22.6920, lng: 88.4630 },
  { pin: "700131", area: "New Barrackpore", district: "North 24 Parganas", lat: 22.6930, lng: 88.4360 },
  { pin: "743222", area: "Ashoknagar", district: "North 24 Parganas", lat: 22.8380, lng: 88.6340 },
  { pin: "743263", area: "Habra", district: "North 24 Parganas", lat: 22.8380, lng: 88.6540 },
  { pin: "743248", area: "Duttapukur", district: "North 24 Parganas", lat: 22.7710, lng: 88.5460 },
  { pin: "743221", area: "Amdanga", district: "North 24 Parganas", lat: 22.8050, lng: 88.5080 },
  { pin: "700028", area: "Dum Dum", district: "Kolkata", lat: 22.6280, lng: 88.4190 },
  { pin: "700001", area: "Kolkata BBD Bagh", district: "Kolkata", lat: 22.5726, lng: 88.3639 },
  { pin: "700029", area: "Lake Road / Ballygunge", district: "Kolkata", lat: 22.5170, lng: 88.3560 },
];

export function haversineKm(lat1: number, lon1: number, lat2: number, lon2: number): number {
  const R = 6371;
  const dLat = ((lat2 - lat1) * Math.PI) / 180;
  const dLon = ((lon2 - lon1) * Math.PI) / 180;
  const a =
    Math.sin(dLat / 2) * Math.sin(dLat / 2) +
    Math.cos((lat1 * Math.PI) / 180) *
      Math.cos((lat2 * Math.PI) / 180) *
      Math.sin(dLon / 2) *
      Math.sin(dLon / 2);
  return Math.round(R * 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a)) * 10) / 10;
}

export interface RadiusCheckResult {
  eligible: boolean;
  withinStandardRadius: boolean;
  requiresMinOrder: boolean;
  minOrderAmount: number;
  amountNeeded: number;
  distanceKm: number | null;
  areaLabel: string;
  maxRadiusKm: number;
  baseCharge: number;
  message: string;
}

function buildOverRadiusResult(
  distanceKm: number | null,
  areaLabel: string,
  maxRadiusKm: number,
  orderSubtotal?: number,
  originName = "MBO Kanchrapara",
  originPinCode = STORE_ORIGIN.pinCode
): RadiusCheckResult {
  const minOrderAmount = OVER_30KM_MIN_ORDER_VALUE;
  const hasBill = orderSubtotal !== undefined && Number.isFinite(orderSubtotal);
  const cleanBill = hasBill ? Math.max(0, Math.round(orderSubtotal!)) : 0;
  const amountNeeded = hasBill ? Math.max(0, minOrderAmount - cleanBill) : minOrderAmount;
  const eligible = hasBill ? amountNeeded === 0 : false;
  const distText =
    distanceKm !== null
      ? `${distanceKm} km from ${originName} (over ${maxRadiusKm} km)`
      : `beyond ${maxRadiusKm} km of ${originName} (Pin - ${originPinCode})`;

  let message: string;
  if (!hasBill) {
    message = `Location is ${distText}. Minimum order value of ₹${minOrderAmount} applies to avail delivery.`;
  } else if (amountNeeded > 0) {
    message = `Location is ${distText}. Minimum order value is ₹${minOrderAmount} — add ₹${amountNeeded} more to avail delivery.`;
  } else {
    message = `Location is ${distText}. ₹${minOrderAmount} minimum order met — delivery available!`;
  }

  return {
    eligible,
    withinStandardRadius: false,
    requiresMinOrder: true,
    minOrderAmount,
    amountNeeded,
    distanceKm,
    areaLabel,
    maxRadiusKm,
    baseCharge: 249,
    message,
  };
}

export function checkDeliveryRadius(
  pinCode: string,
  maxRadiusKm = STORE_ORIGIN.maxRadiusKm,
  coords?: { lat: number; lng: number } | null,
  orderSubtotal?: number,
  storeOrigin?: StoreOriginConfig | null
): RadiusCheckResult {
  const originLat =
    storeOrigin && Number.isFinite(storeOrigin.lat) ? storeOrigin.lat : STORE_ORIGIN.lat;
  const originLng =
    storeOrigin && Number.isFinite(storeOrigin.lng) ? storeOrigin.lng : STORE_ORIGIN.lng;
  const originName = storeOrigin?.name?.trim() || "MBO Kanchrapara";
  const originPin = storeOrigin?.pinCode?.trim() || STORE_ORIGIN.pinCode;
  const effectiveMaxRadius =
    maxRadiusKm ?? storeOrigin?.maxRadiusKm ?? STORE_ORIGIN.maxRadiusKm;

  if (
    coords &&
    Number.isFinite(coords.lat) &&
    Number.isFinite(coords.lng) &&
    Math.abs(coords.lat) <= 90 &&
    Math.abs(coords.lng) <= 180
  ) {
    const dist = haversineKm(originLat, originLng, coords.lat, coords.lng);
    if (dist > effectiveMaxRadius) {
      return buildOverRadiusResult(
        dist,
        `Extended Delivery (> ${effectiveMaxRadius} km)`,
        effectiveMaxRadius,
        orderSubtotal,
        originName,
        originPin
      );
    }
    const baseCharge = dist <= 5 ? 60 : dist <= 15 ? 99 : 149;
    return {
      eligible: true,
      withinStandardRadius: true,
      requiresMinOrder: false,
      minOrderAmount: 0,
      amountNeeded: 0,
      distanceKm: dist,
      areaLabel: "Pinned Map Location",
      maxRadiusKm: effectiveMaxRadius,
      baseCharge,
      message: `Map location is within ${effectiveMaxRadius} km delivery zone (${dist} km from ${originName}).`,
    };
  }

  const clean = (pinCode || "").trim();
  if (!/^[1-9][0-9]{5}$/.test(clean)) {
    return {
      eligible: false,
      withinStandardRadius: false,
      requiresMinOrder: false,
      minOrderAmount: 0,
      amountNeeded: 0,
      distanceKm: null,
      areaLabel: "",
      maxRadiusKm: effectiveMaxRadius,
      baseCharge: 0,
      message: "Enter a valid 6-digit PIN code (or select location on map) to verify delivery.",
    };
  }

  const matched = LOCAL_PIN_COORDS.find((p) => p.pin === clean);
  if (matched) {
    const dist = haversineKm(originLat, originLng, matched.lat, matched.lng);
    if (dist > effectiveMaxRadius) {
      return buildOverRadiusResult(
        dist,
        `${matched.area}, ${matched.district}`,
        effectiveMaxRadius,
        orderSubtotal,
        originName,
        originPin
      );
    }
    const baseCharge = dist <= 5 ? 60 : dist <= 15 ? 99 : 149;

    return {
      eligible: true,
      withinStandardRadius: true,
      requiresMinOrder: false,
      minOrderAmount: 0,
      amountNeeded: 0,
      distanceKm: dist,
      areaLabel: `${matched.area}, ${matched.district}`,
      maxRadiusKm: effectiveMaxRadius,
      baseCharge,
      message: `Within ${effectiveMaxRadius} km delivery zone (${dist} km from ${originName} · ${matched.area}).`,
    };
  }

  // Fallback for adjacent 7431xx / 7412xx sub-zones not explicitly listed
  const nearbyPrefixes = ["7431", "7412"];
  if (nearbyPrefixes.some((pre) => clean.startsWith(pre))) {
    return {
      eligible: true,
      withinStandardRadius: true,
      requiresMinOrder: false,
      minOrderAmount: 0,
      amountNeeded: 0,
      distanceKm: 18,
      areaLabel: "Kanchrapara / Nadia Nearby Zone",
      maxRadiusKm: effectiveMaxRadius,
      baseCharge: 129,
      message: `PIN ${clean} falls within MBO's ${effectiveMaxRadius} km local dispatch zone around ${originName}.`,
    };
  }

  return buildOverRadiusResult(
    null,
    `Extended Delivery (> ${effectiveMaxRadius} km)`,
    effectiveMaxRadius,
    orderSubtotal,
    originName,
    originPin
  );
}

/**
 * Picks the single highest delivery charge across all items in the cart/order.
 * Items without an item-level manual delivery charge fall back to the 30 km zone charge.
 */
export function calculateHighestItemDeliveryFee(
  itemDeliveryCharges: (number | null | undefined)[],
  fallbackZoneCharge: number
): { fee: number; hasManualCharge: boolean } {
  if (itemDeliveryCharges.length === 0) {
    return { fee: Math.max(0, Math.round(fallbackZoneCharge)), hasManualCharge: false };
  }
  let hasManualCharge = false;
  const effectiveCharges = itemDeliveryCharges.map((raw) => {
    if (raw !== null && raw !== undefined && !Number.isNaN(Number(raw))) {
      hasManualCharge = true;
      return Math.max(0, Math.round(Number(raw)));
    }
    return Math.max(0, Math.round(fallbackZoneCharge));
  });
  return {
    fee: Math.max(...effectiveCharges, 0),
    hasManualCharge,
  };
}

/**
 * Calculates mandatory pre-pay advance for Cash on Delivery (COD):
 * 50% of the product bill is pre-paid upfront; remaining 50% plus any
 * confirmed delivery charges are collected before shipment.
 */
export function calculateCodPrepayBreakdown(
  billAmountAfterDiscount: number,
  deliveryCharge = 0
): {
  billQuarter: number;
  billHalf: number;
  deliveryCharge: number;
  advancePrepay: number;
  balanceDueOnDelivery: number;
  total: number;
} {
  const cleanBill = Math.max(0, Math.round(billAmountAfterDiscount));
  const cleanDelivery = Math.max(0, Math.round(deliveryCharge));
  const total = cleanBill + cleanDelivery;
  const billHalf = Math.round(cleanBill * 0.5);
  const advancePrepay = Math.min(total, billHalf);
  const balanceDueOnDelivery = Math.max(0, total - advancePrepay);
  return {
    billQuarter: billHalf,
    billHalf,
    deliveryCharge: cleanDelivery,
    advancePrepay,
    balanceDueOnDelivery,
    total,
  };
}

export function isValidUpiId(upiId: string): boolean {
  return /^[a-zA-Z0-9._-]{2,64}@[a-zA-Z][a-zA-Z0-9.-]{1,24}$/.test(upiId.trim());
}

export function isValidTransactionRef(ref: string): boolean {
  return /^[A-Za-z0-9_-]{10,36}$/.test(ref.trim());
}

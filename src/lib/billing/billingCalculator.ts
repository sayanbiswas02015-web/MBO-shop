import type {
  AdditionalCharge,
  BillingDocumentLineInput,
  BillingMode,
  DiscountType,
  DocumentStatus,
  DocumentType,
  TenderInput,
} from "@/types/billing";

export function round2(n: number): number {
  const safe = Number.isFinite(n) ? n : 0;
  return Math.round((safe + Number.EPSILON) * 100) / 100;
}

export function normalizeState(state?: string | null): string {
  return (state || "")
    .trim()
    .toLowerCase()
    .replace(/\s+/g, " ");
}

export interface ComputedLineResult {
  itemId: string | null;
  itemName: string;
  hsnSac: string;
  batchNo: string | null;
  qty: number;
  unit: string;
  unitConversionFactor: number;
  baseQty: number;
  unitRate: number;
  taxType: "EXCLUSIVE" | "INCLUSIVE";
  discountType: DiscountType;
  discountValue: number;
  discountAmount: number;
  gstRate: number;
  taxableValue: number;
  cgstAmount: number;
  sgstAmount: number;
  igstAmount: number;
  lineTotal: number;
}

export interface DocumentCalculationInput {
  docType: DocumentType;
  billingMode: BillingMode;
  placeOfSupplyState: string;
  storeState: string;
  autoRoundOff: boolean;
  lines: BillingDocumentLineInput[];
  additionalCharges?: AdditionalCharge[];
  billDiscountType?: DiscountType;
  billDiscountValue?: number;
  tenders?: TenderInput[];
  alreadyPaidExternal?: number;
}

export interface DocumentCalculationResult {
  isInterState: boolean;
  lines: ComputedLineResult[];
  additionalCharges: AdditionalCharge[];
  itemsSubTotal: number;
  taxableTotal: number;
  cgstTotal: number;
  sgstTotal: number;
  igstTotal: number;
  totalTax: number;
  additionalChargesTotal: number;
  billDiscountAmount: number;
  roundOff: number;
  grandTotal: number;
  paidAmount: number;
  balanceDue: number;
  status: DocumentStatus;
}

export function computeBillingDocument(input: DocumentCalculationInput): DocumentCalculationResult {
  const posNorm = normalizeState(input.placeOfSupplyState);
  const storeNorm = normalizeState(input.storeState);
  const isInterState = Boolean(posNorm && storeNorm && posNorm !== storeNorm);

  let itemsSubTotal = 0;
  let taxableTotal = 0;
  let cgstTotal = 0;
  let sgstTotal = 0;
  let igstTotal = 0;

  const computedLines: ComputedLineResult[] = (input.lines || []).map((line) => {
    const qty = Math.max(0, round2(Number(line.qty) || 0));
    const factor = Math.max(0.0001, Number(line.unitConversionFactor) || 1);
    const baseQty = round2(qty * factor);
    const unitRate = Math.max(0, round2(Number(line.unitRate) || 0));
    const gross = round2(qty * unitRate);

    const discVal = Math.max(0, Number(line.discountValue) || 0);
    const discountAmount =
      line.discountType === "PERCENT"
        ? round2(gross * (Math.min(100, discVal) / 100))
        : round2(Math.min(gross, discVal));
    const discounted = round2(gross - discountAmount);

    const effectiveGstRate =
      input.billingMode === "NON_GST" ? 0 : Math.max(0, Number(line.gstRate) || 0);

    let taxableValue = 0;
    let totalLineTax = 0;
    let lineTotal = 0;

    if (line.taxType === "INCLUSIVE") {
      taxableValue = round2(discounted / (1 + effectiveGstRate / 100));
      totalLineTax = round2(discounted - taxableValue);
      lineTotal = discounted;
    } else {
      taxableValue = discounted;
      totalLineTax = round2(taxableValue * (effectiveGstRate / 100));
      lineTotal = round2(taxableValue + totalLineTax);
    }

    let cgstAmount = 0;
    let sgstAmount = 0;
    let igstAmount = 0;
    if (isInterState) {
      igstAmount = totalLineTax;
    } else {
      cgstAmount = round2(totalLineTax / 2);
      sgstAmount = round2(totalLineTax - cgstAmount);
    }

    itemsSubTotal = round2(itemsSubTotal + lineTotal);
    taxableTotal = round2(taxableTotal + taxableValue);
    cgstTotal = round2(cgstTotal + cgstAmount);
    sgstTotal = round2(sgstTotal + sgstAmount);
    igstTotal = round2(igstTotal + igstAmount);

    return {
      itemId: line.itemId || null,
      itemName: (line.itemName || "").trim(),
      hsnSac: (line.hsnSac || "").trim(),
      batchNo: line.batchNo ?? null,
      qty,
      unit: line.unit || "PCS",
      unitConversionFactor: factor,
      baseQty,
      unitRate,
      taxType: line.taxType,
      discountType: line.discountType,
      discountValue: discVal,
      discountAmount,
      gstRate: effectiveGstRate,
      taxableValue,
      cgstAmount,
      sgstAmount,
      igstAmount,
      lineTotal,
    };
  });

  // Additional charges + optional GST per charge
  const normalizedCharges: AdditionalCharge[] = [];
  let additionalChargesTotal = 0;
  for (const ch of input.additionalCharges || []) {
    const label = (ch.label || "").trim();
    const amount = Math.max(0, round2(Number(ch.amount) || 0));
    if (!label && amount === 0) continue;
    const gstRate =
      input.billingMode === "NON_GST" ? 0 : Math.max(0, Number(ch.gstRate) || 0);
    const tax = round2(amount * (gstRate / 100));
    if (tax > 0) {
      taxableTotal = round2(taxableTotal + amount);
      if (isInterState) {
        igstTotal = round2(igstTotal + tax);
      } else {
        const c = round2(tax / 2);
        const s = round2(tax - c);
        cgstTotal = round2(cgstTotal + c);
        sgstTotal = round2(sgstTotal + s);
      }
    }
    const chargeWithTax = round2(amount + tax);
    additionalChargesTotal = round2(additionalChargesTotal + chargeWithTax);
    normalizedCharges.push({ label: label || "Additional Charge", amount, gstRate });
  }

  const totalTax = round2(cgstTotal + sgstTotal + igstTotal);

  const billDiscType: DiscountType = input.billDiscountType === "PERCENT" ? "PERCENT" : "FLAT";
  const rawBillDiscVal = Math.max(0, Number(input.billDiscountValue) || 0);
  const billDiscountAmount =
    billDiscType === "PERCENT"
      ? round2(itemsSubTotal * (Math.min(100, rawBillDiscVal) / 100))
      : round2(Math.min(itemsSubTotal + additionalChargesTotal, rawBillDiscVal));

  const rawGrandTotal = round2(
    Math.max(0, itemsSubTotal + additionalChargesTotal - billDiscountAmount)
  );

  const grandTotal = input.autoRoundOff ? Math.round(rawGrandTotal) : rawGrandTotal;
  const roundOff = input.autoRoundOff ? round2(grandTotal - rawGrandTotal) : 0;

  const tenderSum = round2(
    (input.tenders || []).reduce((sum, t) => sum + Math.max(0, Number(t.amount) || 0), 0)
  );
  const totalPaid = round2(tenderSum + Math.max(0, Number(input.alreadyPaidExternal) || 0));

  let paidAmount = 0;
  let balanceDue = 0;
  let status: DocumentStatus = "OPEN";

  if (input.docType === "SALE_INVOICE") {
    paidAmount = round2(Math.min(grandTotal, totalPaid));
    balanceDue = round2(Math.max(0, grandTotal - paidAmount));
    if (balanceDue === 0) {
      status = "PAID";
    } else if (paidAmount > 0) {
      status = "PARTIAL";
    } else {
      status = "UNPAID";
    }
  } else if (input.docType === "CREDIT_NOTE") {
    paidAmount = round2(Math.min(grandTotal, totalPaid));
    balanceDue = round2(Math.max(0, grandTotal - paidAmount));
    status = "PAID";
  }

  return {
    isInterState,
    lines: computedLines,
    additionalCharges: normalizedCharges,
    itemsSubTotal,
    taxableTotal,
    cgstTotal,
    sgstTotal,
    igstTotal,
    totalTax,
    additionalChargesTotal,
    billDiscountAmount,
    roundOff,
    grandTotal,
    paidAmount,
    balanceDue,
    status,
  };
}

const ONES = [
  "",
  "One",
  "Two",
  "Three",
  "Four",
  "Five",
  "Six",
  "Seven",
  "Eight",
  "Nine",
  "Ten",
  "Eleven",
  "Twelve",
  "Thirteen",
  "Fourteen",
  "Fifteen",
  "Sixteen",
  "Seventeen",
  "Eighteen",
  "Nineteen",
];
const TENS = ["", "", "Twenty", "Thirty", "Forty", "Fifty", "Sixty", "Seventy", "Eighty", "Ninety"];

function twoDigitsToWords(n: number): string {
  if (n < 20) return ONES[n];
  const t = Math.floor(n / 10);
  const o = n % 10;
  return `${TENS[t]}${o > 0 ? ` ${ONES[o]}` : ""}`;
}

function intToIndianWords(num: number): string {
  if (num === 0) return "Zero";
  let n = Math.floor(Math.abs(num));
  const parts: string[] = [];

  const crore = Math.floor(n / 10000000);
  n %= 10000000;
  if (crore > 0) parts.push(`${intToIndianWords(crore)} Crore`);

  const lakh = Math.floor(n / 100000);
  n %= 100000;
  if (lakh > 0) parts.push(`${twoDigitsToWords(lakh)} Lakh`);

  const thousand = Math.floor(n / 1000);
  n %= 1000;
  if (thousand > 0) parts.push(`${twoDigitsToWords(thousand)} Thousand`);

  const hundred = Math.floor(n / 100);
  n %= 100;
  if (hundred > 0) parts.push(`${ONES[hundred]} Hundred`);

  if (n > 0) parts.push(twoDigitsToWords(n));

  return parts.join(" ").trim();
}

export function amountInIndianWords(amount: number): string {
  const clean = Math.max(0, round2(amount));
  const rupees = Math.floor(clean);
  const paise = Math.round((clean - rupees) * 100);
  const rupeePart = `${intToIndianWords(rupees)} ${rupees === 1 ? "Rupee" : "Rupees"}`;
  if (paise > 0) {
    return `${rupeePart} and ${twoDigitsToWords(paise)} Paise Only`;
  }
  return `${rupeePart} Only`;
}

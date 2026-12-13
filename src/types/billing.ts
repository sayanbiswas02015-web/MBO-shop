export type BillingMode = "GST" | "NON_GST";
export type TaxType = "EXCLUSIVE" | "INCLUSIVE";
export type DiscountType = "PERCENT" | "FLAT";
export type PrintFormat = "A4" | "THERMAL_80MM" | "THERMAL_58MM";

export type DocumentType =
  | "SALE_INVOICE"
  | "ESTIMATE"
  | "PROFORMA"
  | "DELIVERY_CHALLAN"
  | "CREDIT_NOTE";

export type DocumentStatus =
  | "PAID"
  | "PARTIAL"
  | "UNPAID"
  | "OPEN"
  | "CONVERTED"
  | "CANCELLED";

export type SaleChannel = "POS" | "INVOICE" | "ONLINE";

export type PaymentMode = "CASH" | "UPI" | "CARD" | "BANK_TRANSFER" | "CHEQUE";

export type StockMovementType =
  | "SALE"
  | "SALE_EDIT_REVERSAL"
  | "SALE_CANCEL_REVERSAL"
  | "CREDIT_NOTE_RETURN"
  | "MANUAL_ADJUSTMENT";

export interface BillingStoreSettings {
  id: string;
  businessName: string;
  tagline: string;
  address: string;
  city: string;
  state: string;
  pinCode: string;
  phone: string;
  email: string;
  gstin: string;
  upiVpa: string;
  upiMerchantName: string;
  logoUrl: string;
  signatureUrl: string;
  termsAndConditions: string;
  defaultBillingMode: BillingMode;
  defaultTaxType: TaxType;
  autoRoundOff: boolean;
  allowNegativeStock: boolean;
  invoicePrefix: string;
  nextInvoiceSeq: number;
  estimatePrefix: string;
  nextEstimateSeq: number;
  proformaPrefix: string;
  nextProformaSeq: number;
  challanPrefix: string;
  nextChallanSeq: number;
  creditNotePrefix: string;
  nextCreditNoteSeq: number;
  defaultPrintFormat: PrintFormat;
  updatedAt: string;
}

export interface BillingParty {
  id: string;
  name: string;
  phone: string;
  email: string;
  billingAddress: string;
  shippingAddress: string;
  city: string;
  state: string;
  pinCode: string;
  gstin: string;
  openingBalance: number;
  currentBalance: number;
  notes: string;
  isDefaultWalkIn: boolean;
  createdAt: string;
  updatedAt: string;
}

export interface BillingItem {
  id: string;
  name: string;
  sku: string;
  barcode: string;
  hsnSac: string;
  category: string;
  baseUnit: string;
  secondaryUnit: string | null;
  conversionFactor: number;
  salePrice: number;
  secondarySalePrice: number | null;
  taxType: TaxType;
  gstRate: 0 | 5 | 12 | 18 | 28;
  trackStock: boolean;
  stockQty: number;
  lowStockThreshold: number;
  batchNo: string | null;
  expiryDate: string | null;
  isActive: boolean;
  createdAt: string;
  updatedAt: string;
}

export interface AdditionalCharge {
  label: string;
  amount: number;
  gstRate: number;
}

export interface BillingDocumentLineInput {
  id?: string;
  itemId: string | null;
  itemName: string;
  hsnSac?: string;
  batchNo?: string | null;
  qty: number;
  unit: string;
  unitConversionFactor: number;
  unitRate: number;
  taxType: TaxType;
  discountType: DiscountType;
  discountValue: number;
  gstRate: number;
}

export interface BillingDocumentLine {
  id: string;
  documentId: string;
  itemId: string | null;
  itemName: string;
  hsnSac: string;
  batchNo: string | null;
  qty: number;
  unit: string;
  unitConversionFactor: number;
  baseQty: number;
  unitRate: number;
  taxType: TaxType;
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

export interface PartySnapshot {
  id: string;
  name: string;
  phone: string;
  email: string;
  billingAddress: string;
  shippingAddress: string;
  city: string;
  state: string;
  pinCode: string;
  gstin: string;
}

export interface TenderInput {
  mode: PaymentMode;
  amount: number;
  referenceNo?: string;
  notes?: string;
}

export interface BillingDocument {
  id: string;
  docType: DocumentType;
  docNumber: string;
  docDate: string;
  dueDate: string | null;
  partyId: string;
  partySnapshot: PartySnapshot;
  placeOfSupplyState: string;
  billingMode: BillingMode;
  saleChannel: SaleChannel;
  additionalCharges: AdditionalCharge[];
  billDiscountType: DiscountType;
  billDiscountValue: number;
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
  sourceDocId: string | null;
  notes: string;
  terms: string;
  lines: BillingDocumentLine[];
  createdAt: string;
  updatedAt: string;
}

export interface PaymentAllocation {
  id: string;
  paymentId: string;
  documentId: string;
  docNumber?: string;
  allocatedAmount: number;
}

export interface PaymentTransaction {
  id: string;
  receiptNumber: string;
  partyId: string;
  partyName?: string;
  paymentDate: string;
  amount: number;
  mode: PaymentMode;
  referenceNo: string;
  notes: string;
  allocations: PaymentAllocation[];
  createdAt: string;
}

export interface StockMovement {
  id: string;
  itemId: string;
  itemName?: string;
  documentId: string | null;
  docNumber?: string | null;
  movementType: StockMovementType;
  qtyDelta: number;
  balanceAfter: number;
  note: string;
  createdAt: string;
}

export interface PartyStatementEntry {
  id: string;
  date: string;
  type: "INVOICE" | "CREDIT_NOTE" | "PAYMENT_IN" | "OPENING";
  referenceNo: string;
  description: string;
  debit: number;
  credit: number;
  runningBalance: number;
  documentId?: string;
}

export interface HsnGstSummaryRow {
  hsnSac: string;
  description: string;
  totalQty: number;
  taxableValue: number;
  gstRate: number;
  cgstAmount: number;
  sgstAmount: number;
  igstAmount: number;
  totalTax: number;
  totalValue: number;
}

export interface BillingReportSummary {
  fromDate: string;
  toDate: string;
  kpis: {
    invoiceCount: number;
    totalSales: number;
    collectedCash: number;
    collectedUpiBankCard: number;
    totalCollected: number;
    totalCreditPending: number;
    returnsCount: number;
    totalReturns: number;
    cgstTotal: number;
    sgstTotal: number;
    igstTotal: number;
    totalTaxCollected: number;
  };
  hsnSummary: HsnGstSummaryRow[];
  daybook: {
    id: string;
    date: string;
    docNumber: string;
    docType: DocumentType;
    partyName: string;
    saleChannel: SaleChannel;
    status: DocumentStatus;
    grandTotal: number;
    paidAmount: number;
    balanceDue: number;
    totalTax: number;
  }[];
}

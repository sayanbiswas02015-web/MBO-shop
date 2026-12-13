export type CategorySlug =
  | "guppy"
  | "betta"
  | "shrimp"
  | "discus"
  | "arowana"
  | "koi-carp"
  | "monster-fish"
  | "aquatic-plants"
  | "stem-plants"
  | "rhizome-plants"
  | "moss-carpets"
  | "combos"
  | "crayfish"
  | "snails"
  | "fish-food"
  | "accessories"
  | "sale"
  | (string & {});

export type ProductType =
  | "Live Fish"
  | "Shrimp"
  | "Snails"
  | "Plants"
  | "Food"
  | "Accessories"
  | "Combo"
  | "Crayfish";

export type ProductStatus = "draft" | "published";

export type OrderStatus =
  | "Pending"
  | "Confirmed"
  | "Processing"
  | "Shipped"
  | "Delivered"
  | "Completed"
  | "Cancelled"
  | "Refunded";

export type PaymentStatus = "Paid" | "Pending" | "Refunded" | "Failed";

export type AdminRole = "super_admin" | "manager" | "staff";

export interface Category {
  id?: string;
  slug: CategorySlug;
  name: string;
  image: string;
  description: string;
  parentSlug?: CategorySlug;
  parentId?: string | null;
  isStoryVisible?: boolean;
  isVisible?: boolean;
  sortOrder?: number;
  productCount?: number;
}

export interface CareGuide {
  ph: string;
  temperature: string;
  tankSize: string;
  temperament: string;
  diet: string;
  originOrType: string;
  acclimatization: string[];
}

export interface ProductReview {
  id: string;
  author: string;
  city: string;
  rating: number;
  title: string;
  comment: string;
  date: string;
  verified: boolean;
}

/** Public variation DTO — NEVER contains purchasePrice */
export interface PublicProductVariation {
  id: string;
  label: string;
  sizeDetail: string;
  regularPrice: number;
  sellingPrice: number;
  stock: number;
  sku: string;
}

/** Confidential variation DTO — Admin API only */
export interface AdminProductVariation extends PublicProductVariation {
  purchasePrice: number;
}

/** Public Product DTO — strictly excludes purchasePrice */
export interface Product {
  id: string;
  slug: string;
  sku?: string;
  name: string;
  unitLabel: string;
  productType?: ProductType;
  categorySlug: CategorySlug;
  subcategorySlug?: CategorySlug;
  categoryId?: string;
  categoryName: string;
  regularPrice: number;
  salePrice: number;
  stock: number;
  soldRecently: number;
  sizeDetails?: string;
  weightGrams?: number;
  deliveryCharge?: number | null;
  isAvailable?: boolean;
  isFeatured?: boolean;
  status?: ProductStatus;
  shippingInfo?: string;
  isLiveStock: boolean;
  isPopular?: boolean;
  isTrending?: boolean;
  isNew?: boolean;
  images: string[];
  videoUrl?: string;
  variations?: PublicProductVariation[];
  shortDescription: string;
  description: string;
  careGuide: CareGuide;
  reviews: ProductReview[];
}

/** Confidential Admin Product DTO — includes purchasePrice */
export interface AdminProduct extends Omit<Product, "variations"> {
  purchasePrice: number;
  variations: AdminProductVariation[];
  createdAt?: string;
  updatedAt?: string;
}

export interface CartItem {
  productId: string;
  variationId?: string;
  variationLabel?: string;
  quantity: number;
}

export interface IndianStateShipping {
  code: string;
  name: string;
  zone:
    | "Local (West Bengal)"
    | "Metro & East"
    | "North & Central"
    | "South & West"
    | "North-East & Islands";
  shippingFee: number;
  estimatedDays: string;
}

export interface PublicOrderItem {
  productId: string;
  variationId?: string;
  variationLabel?: string;
  name: string;
  unitLabel: string;
  price: number;
  quantity: number;
  image: string;
}

export interface OrderRecord {
  orderId: string;
  email: string;
  customerName: string;
  phone: string;
  whatsapp?: string;
  address: string;
  city: string;
  state: string;
  pinCode: string;
  items: PublicOrderItem[];
  subtotal: number;
  shippingFee: number;
  discount: number;
  couponCode?: string;
  refundAmount?: number;
  advancePaid?: number;
  codBalanceDue?: number;
  total: number;
  paymentMethod: string;
  paymentStatus?: PaymentStatus;
  status: OrderStatus | string;
  dispatchDate: string;
  courierPartner: string;
  trackingNumber: string;
  orderNotes?: string;
  saleChannel?: "online" | "offline";
  statusHistory?: OrderStatusHistoryItem[];
  createdAt: string;
  updatedAt?: string;
}

export interface AdminOrderItem extends PublicOrderItem {
  id: string;
  purchasePrice: number;
  lineTotal: number;
  lineProfit: number;
}

export interface OrderStatusHistoryItem {
  id: string;
  fromStatus: string | null;
  toStatus: string;
  note: string;
  changedBy: string;
  createdAt: string;
}

export interface AdminOrderRecord extends Omit<OrderRecord, "items" | "refundAmount"> {
  dbId: string;
  items: AdminOrderItem[];
  totalPurchaseCost: number;
  shippingExpenseActual: number;
  packagingExpense: number;
  refundAmount: number;
  estimatedProfit: number;
  isUnreadAdmin: boolean;
  history: OrderStatusHistoryItem[];
}

export interface AdminUserPublic {
  id: string;
  username: string;
  email: string;
  name: string;
  role: AdminRole;
  lastLoginAt: string | null;
}

export interface InventoryMovementRecord {
  id: string;
  productId: string;
  productName: string;
  variationId: string | null;
  variationLabel: string | null;
  changeQty: number;
  previousStock: number;
  newStock: number;
  reason: string;
  referenceId: string | null;
  actor: string;
  createdAt: string;
}

export interface NotificationRecord {
  id: string;
  orderDbId: string | null;
  orderCode: string | null;
  channel: "whatsapp" | "admin_alert" | "email";
  recipient: string;
  templateName: string | null;
  payloadJson: string;
  status: "sent" | "failed" | "pending";
  providerMessageId: string | null;
  errorMessage: string | null;
  attempts: number;
  createdAt: string;
  updatedAt: string;
}

export interface AdminCustomerRecord {
  id: string;
  name: string;
  email: string;
  phone: string;
  whatsapp: string;
  address?: string;
  city: string;
  state: string;
  pinCode: string;
  orderCount: number;
  totalSpent: number;
  lastOrderAt: string | null;
  hasAccount?: number | boolean;
}

export interface AdminCouponRecord {
  id: string;
  code: string;
  description: string;
  type: "percent" | "flat";
  value: number;
  minSubtotal: number;
  maxDiscount: number | null;
  isActive: boolean;
  usageCount: number;
  expiresAt: string | null;
  createdAt: string;
  updatedAt: string;
}

export interface ProfitLossReport {
  totalSales: number;
  totalPurchaseCost: number;
  grossProfit: number;
  shippingChargesCollected: number;
  shippingExpenses: number;
  packagingExpenses: number;
  otherExpenses: number;
  discounts: number;
  refunds: number;
  wastedStockLoss?: number;
  netProfitLoss: number;
  stockValueAtCost: number;
  stockValueAtRetail: number;
  byProduct: {
    productId: string;
    name: string;
    unitsSold: number;
    salesRevenue: number;
    purchaseCost: number;
    profit: number;
  }[];
}

export interface WholesaleInquiry {
  id: string;
  fullName: string;
  email: string;
  mobile: string;
  buyerType: string;
  addressPin: string;
  requirements: string;
  createdAt: string;
}

export interface ContactMessage {
  id: string;
  name: string;
  email: string;
  phone: string;
  message: string;
  createdAt: string;
}

export interface WastedStockRecord {
  id: string;
  productId: string;
  variationId: string | null;
  productName: string;
  variationLabel: string | null;
  quantity: number;
  unitPurchaseCost: number;
  totalLossAmount: number;
  reason: string;
  recordedBy: string;
  recordedAt: string;
  createdAt: string;
}

export interface StockRequestRecord {
  id: string;
  productId: string | null;
  productName: string;
  variationLabel: string;
  customerName: string;
  customerPhone: string;
  customerEmail: string;
  requestedQty: number;
  neededDate: string;
  note: string;
  status: "Pending" | "Notified" | "Fulfilled";
  createdAt: string;
}

export interface MonthlyResetBinSummary {
  productsZeroed: number;
  variationsZeroed: number;
  billingItemsZeroed: number;
  totalStockUnitsCleared: number;
  ordersCount: number;
  paymentsCount: number;
  billingDocsCount: number;
  billingPaymentsCount: number;
  movementsCount: number;
  wastedCount: number;
  expensesCount: number;
  notificationsCount: number;
}

export interface MonthlyResetBinRecord {
  id: string;
  resetMonth: string;
  summary: MonthlyResetBinSummary;
  resetBy: string;
  status: "in_bin" | "restored";
  restoredAt: string | null;
  restoredBy: string | null;
  createdAt: string;
}

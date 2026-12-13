import { NextResponse } from "next/server";
import { requireAdmin } from "@/lib/auth";
import { getDb } from "@/lib/db";
import {
  computeProfitLossReport,
  listAdminCoupons,
  listAdminCustomers,
  listAdminOrders,
  listAdminProducts,
  listCategories,
  listContactMessages,
  listInventoryMovements,
  listNotifications,
  listStockRequests,
  listWastedStock,
  listWholesaleInquiries,
} from "@/lib/store-service";
import { listMonthlyResetBins } from "@/lib/monthly-reset-service";

export const dynamic = "force-dynamic";

export async function GET() {
  const auth = await requireAdmin();
  if ("error" in auth) return auth.error;

  const db = getDb();
  const products = listAdminProducts();
  const categories = listCategories(true);
  const coupons = listAdminCoupons();
  const orders = listAdminOrders();
  const customers = listAdminCustomers();
  const movements = listInventoryMovements(250);
  const notifications = listNotifications(80);
  const profitLoss = computeProfitLossReport();
  const wholesaleInquiries = listWholesaleInquiries();
  const contactMessages = listContactMessages();
  const wastedStock = listWastedStock(200);
  const stockRequests = listStockRequests(200);

  const settingsRows = db.prepare("SELECT key, value FROM store_settings").all() as {
    key: string;
    value: string;
  }[];
  const rawSettings: Record<string, string> = Object.fromEntries(
    settingsRows.map((r) => [r.key, r.value])
  );
  const settings: Record<string, string> = {
    ...rawSettings,
    smtp_pass: "",
    smtp_pass_configured: Boolean(rawSettings.smtp_pass?.trim() || process.env.SMTP_PASS?.trim())
      ? "true"
      : "false",
    whatsapp_access_token: "",
    whatsapp_token_configured: Boolean(
      rawSettings.whatsapp_access_token?.trim() || process.env.WHATSAPP_ACCESS_TOKEN?.trim()
    )
      ? "true"
      : "false",
    razorpay_key_id: rawSettings.razorpay_key_id?.trim() || process.env.RAZORPAY_KEY_ID?.trim() || "",
    razorpay_key_secret: "",
    razorpay_secret_configured: Boolean(
      rawSettings.razorpay_key_secret?.trim() || process.env.RAZORPAY_KEY_SECRET?.trim()
    )
      ? "true"
      : "false",
    razorpay_webhook_secret: "",
    razorpay_webhook_secret_configured: Boolean(
      rawSettings.razorpay_webhook_secret?.trim() || process.env.RAZORPAY_WEBHOOK_SECRET?.trim()
    )
      ? "true"
      : "false",
  };

  const expensesRows = db
    .prepare("SELECT id, order_db_id as orderDbId, category, description, amount, expense_date as expenseDate, created_at as createdAt FROM expenses ORDER BY created_at DESC LIMIT 60")
    .all();

  const lowStockThreshold = Number(settings.low_stock_threshold || "5");
  const totalUnitsAvailable = products.reduce((s, p) => s + p.stock, 0);
  const lowStockProducts = products.filter((p) => p.stock > 0 && p.stock <= lowStockThreshold);
  const outOfStockProducts = products.filter((p) => p.stock <= 0);

  const orderCounts = {
    total: orders.length,
    unreadNew: orders.filter((o) => o.isUnreadAdmin).length,
    pending: orders.filter((o) => o.status === "Pending").length,
    confirmed: orders.filter((o) => o.status === "Confirmed").length,
    processing: orders.filter((o) => o.status === "Processing").length,
    shipped: orders.filter((o) => o.status === "Shipped").length,
    completed: orders.filter((o) => o.status === "Completed" || o.status === "Delivered").length,
    cancelled: orders.filter((o) => o.status === "Cancelled").length,
    refunded: orders.filter((o) => o.status === "Refunded").length,
  };

  return NextResponse.json({
    admin: auth.admin,
    stats: {
      orderCounts,
      totalUnitsAvailable,
      lowStockCount: lowStockProducts.length,
      outOfStockCount: outOfStockProducts.length,
      salesRevenue: profitLoss.totalSales + profitLoss.shippingChargesCollected - profitLoss.discounts,
      estimatedProfit: Math.max(0, profitLoss.netProfitLoss),
      estimatedLoss:
        (profitLoss.wastedStockLoss || 0) +
        profitLoss.refunds +
        (profitLoss.netProfitLoss < 0 ? Math.abs(profitLoss.netProfitLoss) : 0),
      refundsLoss: profitLoss.refunds || 0,
      wastedStockLoss: profitLoss.wastedStockLoss || 0,
      netProfitLoss: profitLoss.netProfitLoss,
      stockValueAtCost: profitLoss.stockValueAtCost,
      stockValueAtRetail: profitLoss.stockValueAtRetail,
    },
    products,
    categories,
    coupons,
    orders,
    customers,
    movements,
    notifications,
    profitLoss,
    expenses: expensesRows,
    wastedStock,
    stockRequests,
    wholesaleInquiries,
    contactMessages,
    resetBins: auth.admin.role === "super_admin" ? listMonthlyResetBins() : [],
    settings,
  });
}

"use client";

import React, { useEffect, useMemo, useState } from "react";
import {
  AlertTriangle,
  ArrowDownRight,
  ArrowUpRight,
  Calendar,
  Download,
  Edit3,
  PackagePlus,
  PlusCircle,
  ShoppingBag,
  Store,
  X,
} from "lucide-react";
import { formatINR } from "@/data/catalog";
import { downloadOrderInvoicePdf } from "@/lib/invoice-pdf";
import { getInvoiceButtonLabel, getOrderStatusBadgeClass } from "@/lib/order-status";
import {
  AdminOrderRecord,
  AdminProduct,
  InventoryMovementRecord,
  ProfitLossReport,
} from "@/types/store";

interface SalesReportPanelProps {
  orders: AdminOrderRecord[];
  products: AdminProduct[];
  movements: InventoryMovementRecord[];
  byProduct: ProfitLossReport["byProduct"];
  isSuperAdmin?: boolean;
  onRefresh: () => Promise<void>;
  showToast: (msg: string) => void;
}

function toLocalDateTimeInput(date = new Date()): string {
  const pad = (n: number) => String(n).padStart(2, "0");
  return `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}T${pad(
    date.getHours()
  )}:${pad(date.getMinutes())}`;
}

function formatMonthLabel(ym: string): string {
  if (ym === "all") return "All Months";
  const [y, m] = ym.split("-");
  const d = new Date(Number(y), Number(m) - 1, 1);
  if (Number.isNaN(d.getTime())) return ym;
  return d.toLocaleDateString("en-IN", { month: "long", year: "numeric" });
}

export default function SalesReportPanel({
  orders,
  products,
  movements,
  byProduct,
  isSuperAdmin = false,
  onRefresh,
  showToast,
}: SalesReportPanelProps) {
  const [registerTarget, setRegisterTarget] = useState<InventoryMovementRecord | null>(null);
  const [regMode, setRegMode] = useState<"wasted" | "add_stock" | "offline_sale">("wasted");
  const [regQty, setRegQty] = useState<string>("1");
  const [regReason, setRegReason] = useState<string>("");
  const [regDateTime, setRegDateTime] = useState<string>("");
  const [regSkipDeduction, setRegSkipDeduction] = useState<boolean>(true);
  const [regSubmitting, setRegSubmitting] = useState<boolean>(false);
  const [currentMonth, setCurrentMonth] = useState<string>("all");
  const [selectedMonth, setSelectedMonth] = useState<string>("all");
  const [ledgerFilter, setLedgerFilter] = useState<
    "all" | "online" | "offline" | "stock_added" | "variances"
  >("all");
  const [showOfflineForm, setShowOfflineForm] = useState<boolean>(true);

  // Offline sale entry state
  const [offProdId, setOffProdId] = useState<string>(products[0]?.id || "");
  const [offVarId, setOffVarId] = useState<string>("");
  const [offQty, setOffQty] = useState<string>("1");
  const [offCustomer, setOffCustomer] = useState<string>("Walk-in Counter Customer");
  const [offPhone, setOffPhone] = useState<string>("0000000000");
  const [offPaymentMethod, setOffPaymentMethod] = useState<string>("Cash (Offline Counter)");
  const [offPaymentStatus, setOffPaymentStatus] = useState<"Paid" | "Pending">("Paid");
  const [offDeliveryCharge, setOffDeliveryCharge] = useState<string>("0");
  const [offDateTime, setOffDateTime] = useState<string>("");
  const [offNotes, setOffNotes] = useState<string>("");
  const [submittingOffline, setSubmittingOffline] = useState<boolean>(false);

  useEffect(() => {
    const nowMonth = new Date().toISOString().slice(0, 7);
    setCurrentMonth(nowMonth);
    setSelectedMonth((prev) => (prev === "all" ? nowMonth : prev));
    setOffDateTime((prev) => prev || toLocalDateTimeInput());
  }, []);

  const selectedProduct = useMemo(
    () => products.find((p) => p.id === offProdId) || products[0],
    [products, offProdId]
  );

  const activeUnitPrice = useMemo(() => {
    if (!selectedProduct) return 0;
    if (offVarId && selectedProduct.variations?.length) {
      const v = selectedProduct.variations.find((vr) => vr.id === offVarId);
      if (v) return v.sellingPrice;
    }
    return selectedProduct.salePrice;
  }, [selectedProduct, offVarId]);

  const offlineSubtotalPreview = activeUnitPrice * Math.max(1, Number(offQty) || 1);
  const offlineDeliveryPreview = Math.max(0, Number(offDeliveryCharge) || 0);
  const offlineTotalBillPreview = offlineSubtotalPreview + offlineDeliveryPreview;

  // Build available YYYY-MM options sorted descending
  const monthOptions = useMemo(() => {
    const set = new Set<string>();
    if (currentMonth && currentMonth !== "all") {
      set.add(currentMonth);
    }
    orders.forEach((o) => {
      if (o.createdAt) set.add(o.createdAt.slice(0, 7));
    });
    movements.forEach((m) => {
      if (m.createdAt) set.add(m.createdAt.slice(0, 7));
    });
    return Array.from(set).sort((a, b) => b.localeCompare(a));
  }, [orders, movements, currentMonth]);

  const matchesMonth = (iso: string) =>
    selectedMonth === "all" || iso.slice(0, 7) === selectedMonth;

  const monthOrders = useMemo(
    () => orders.filter((o) => matchesMonth(o.createdAt)),
    [orders, selectedMonth]
  );

  const isSaleOrRestoreMovement = (m: InventoryMovementRecord) =>
    m.reason.startsWith("Online Sale") ||
    m.reason.startsWith("Offline Sale") ||
    m.reason === "Customer Order Placed" ||
    m.reason.startsWith("Stock Restored") ||
    m.reason.startsWith("Billing Sync: Sale Invoice") ||
    m.reason.startsWith("Billing Sync: Credit Note Return") ||
    m.reason.startsWith("Billing Sync: Invoice Cancelled") ||
    m.reason.startsWith("Billing Sync: Edit Reversal");

  const monthMovements = useMemo(
    () => movements.filter((m) => matchesMonth(m.createdAt) && !isSaleOrRestoreMovement(m)),
    [movements, selectedMonth]
  );

  const stockAddedMovements = useMemo(
    () =>
      monthMovements.filter(
        (m) => m.changeQty > 0 && m.reason !== "Admin Product Edit"
      ),
    [monthMovements]
  );

  // Case 1: Stock reduced manually without showing a sale (Set Stock / Admin Edit reduction / Damage)
  const manualReductionMovements = useMemo(
    () => monthMovements.filter((m) => m.changeQty < 0),
    [monthMovements]
  );

  // Case 2: Stock increased through editing a product
  const editIncreaseMovements = useMemo(
    () =>
      monthMovements.filter(
        (m) => m.changeQty > 0 && m.reason === "Admin Product Edit"
      ),
    [monthMovements]
  );

  const productPriceMap = useMemo(() => {
    const map = new Map<string, number>();
    products.forEach((p) => map.set(p.id, p.salePrice));
    return map;
  }, [products]);

  const summary = useMemo(() => {
    const onlineOrders = monthOrders.filter(
      (o) => o.saleChannel !== "offline" && o.status !== "Cancelled"
    );
    const offlineOrders = monthOrders.filter(
      (o) => o.saleChannel === "offline" && o.status !== "Cancelled"
    );

    const onlineUnits = onlineOrders.reduce(
      (s, o) => s + o.items.reduce((acc, it) => acc + it.quantity, 0),
      0
    );
    const offlineUnits = offlineOrders.reduce(
      (s, o) => s + o.items.reduce((acc, it) => acc + it.quantity, 0),
      0
    );

    const onlineRevenue = onlineOrders.reduce(
      (s, o) => s + Math.max(0, o.total - o.refundAmount),
      0
    );
    const offlineRevenue = offlineOrders.reduce(
      (s, o) => s + Math.max(0, o.total - o.refundAmount),
      0
    );
    const totalProfit = [...onlineOrders, ...offlineOrders].reduce(
      (s, o) => s + o.estimatedProfit,
      0
    );

    const addedUnits = stockAddedMovements.reduce((s, m) => s + m.changeQty, 0);
    const manualReductionUnits = manualReductionMovements.reduce(
      (s, m) => s + Math.abs(m.changeQty),
      0
    );
    const editIncreaseUnits = editIncreaseMovements.reduce((s, m) => s + m.changeQty, 0);

    return {
      addedUnits,
      addedEntries: stockAddedMovements.length,
      manualReductionUnits,
      manualReductionEntries: manualReductionMovements.length,
      editIncreaseUnits,
      editIncreaseEntries: editIncreaseMovements.length,
      varianceCount: manualReductionMovements.length + editIncreaseMovements.length,
      onlineCount: onlineOrders.length,
      onlineUnits,
      onlineRevenue,
      offlineCount: offlineOrders.length,
      offlineUnits,
      offlineRevenue,
      totalRevenue: onlineRevenue + offlineRevenue,
      totalProfit,
    };
  }, [monthOrders, stockAddedMovements, manualReductionMovements, editIncreaseMovements]);

  type LedgerRow =
    | {
        kind: "sale";
        sortTime: string;
        order: AdminOrderRecord;
      }
    | {
        kind: "stock_added" | "manual_reduction" | "edit_increase";
        sortTime: string;
        movement: InventoryMovementRecord;
      };

  const combinedLedger = useMemo(() => {
    const rows: LedgerRow[] = [];

    if (ledgerFilter === "all" || ledgerFilter === "online" || ledgerFilter === "offline") {
      for (const o of monthOrders) {
        const channel = o.saleChannel === "offline" ? "offline" : "online";
        if (ledgerFilter === "online" && channel !== "online") continue;
        if (ledgerFilter === "offline" && channel !== "offline") continue;
        rows.push({ kind: "sale", sortTime: o.createdAt, order: o });
      }
    }

    if (ledgerFilter === "all" || ledgerFilter === "stock_added") {
      for (const m of stockAddedMovements) {
        rows.push({ kind: "stock_added", sortTime: m.createdAt, movement: m });
      }
    }

    if (ledgerFilter === "all" || ledgerFilter === "variances") {
      for (const m of manualReductionMovements) {
        rows.push({ kind: "manual_reduction", sortTime: m.createdAt, movement: m });
      }
      for (const m of editIncreaseMovements) {
        rows.push({ kind: "edit_increase", sortTime: m.createdAt, movement: m });
      }
    }

    return rows.sort((a, b) => b.sortTime.localeCompare(a.sortTime));
  }, [
    monthOrders,
    stockAddedMovements,
    manualReductionMovements,
    editIncreaseMovements,
    ledgerFilter,
  ]);

  const handleRecordOfflineSale = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedProduct) return;
    setSubmittingOffline(true);
    try {
      const res = await fetch("/api/mbo-control/offline-sale", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          customerName: offCustomer,
          phone: offPhone,
          items: [
            {
              productId: selectedProduct.id,
              variationId: offVarId || undefined,
              quantity: Math.max(1, Number(offQty) || 1),
            },
          ],
          paymentMethod: offPaymentMethod,
          paymentStatus: offPaymentStatus,
          customDeliveryCharge: Math.max(0, Number(offDeliveryCharge) || 0),
          createdAt: offDateTime ? new Date(offDateTime).toISOString() : undefined,
          orderNotes: offNotes,
        }),
      });
      const json = (await res.json()) as { error?: string; order?: { orderId: string } };
      if (!res.ok) {
        showToast(json.error || "Could not record offline sale");
        return;
      }
      showToast(`Offline sale #${json.order?.orderId || ""} recorded & inventory updated!`);
      setOffQty("1");
      setOffNotes("");
      setOffDeliveryCharge("0");
      setOffDateTime(toLocalDateTimeInput());
      await onRefresh();
    } finally {
      setSubmittingOffline(false);
    }
  };

  const handleRegisterSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!registerTarget) return;
    const qtyNum = Math.max(1, Math.floor(Number(regQty) || 0));

    if (regMode === "offline_sale") {
      setOffProdId(registerTarget.productId);
      setOffVarId(registerTarget.variationId || "");
      setOffQty(String(qtyNum));
      setOffDateTime(regDateTime || toLocalDateTimeInput(new Date(registerTarget.createdAt)));
      setOffNotes(
        `${regReason || "Registered from Stock Variance"} (Original delta: ${
          registerTarget.changeQty >= 0 ? `+${registerTarget.changeQty}` : registerTarget.changeQty
        })`
      );
      setShowOfflineForm(true);
      setRegisterTarget(null);
      showToast("Offline Sale Entry form pre-filled from adjustment entry.");
      if (typeof window !== "undefined") {
        window.scrollTo({ top: 0, behavior: "smooth" });
      }
      return;
    }

    setRegSubmitting(true);
    try {
      if (regMode === "wasted") {
        const res = await fetch("/api/mbo-control/wasted-stock", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            productId: registerTarget.productId,
            variationId: registerTarget.variationId || null,
            quantity: qtyNum,
            reason: regReason.trim() || registerTarget.reason || "Tank Mortality / Stock Loss",
            recordedAt: regDateTime ? new Date(regDateTime).toISOString() : undefined,
            skipStockDeduction: regSkipDeduction,
          }),
        });
        const json = (await res.json()) as { error?: string };
        if (!res.ok) {
          showToast(json.error || "Could not register wasted stock.");
          return;
        }
        showToast("Registered in Wasted Stock & Loss Ledger!");
      } else {
        const res = await fetch("/api/mbo-control/stock", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            productId: registerTarget.productId,
            variationId: registerTarget.variationId || null,
            mode: "add",
            quantity: qtyNum,
            reason: regReason.trim() || "Official Add Stock (Registered from Edit)",
            recordedAt: regDateTime ? new Date(regDateTime).toISOString() : undefined,
          }),
        });
        const json = (await res.json()) as { error?: string };
        if (!res.ok) {
          showToast(json.error || "Could not record Add Stock entry.");
          return;
        }
        showToast("Official Add Stock entry recorded in Sales Report!");
      }
      setRegisterTarget(null);
      await onRefresh();
    } finally {
      setRegSubmitting(false);
    }
  };

  return (
    <div className="space-y-6">
      {/* Top Month Selector & Action Bar */}
      <div className="flex flex-wrap items-center justify-between gap-4 rounded-2xl border border-slate-200 bg-white p-5">
        <div>
          <h2 className="font-[family-name:var(--font-outfit)] text-xl font-extrabold text-[#0F172A]">
            Sales &amp; Stock Register — {formatMonthLabel(selectedMonth)}
          </h2>
          <p className="mt-0.5 text-xs text-slate-500">
            Online sales auto-synced from checkout · Offline counter sales · Stock added history synced with Inventory
          </p>
        </div>

        <div className="flex w-full flex-wrap items-center gap-2.5 sm:w-auto sm:gap-3">
          <div className="flex w-full items-center gap-2 rounded-xl border border-slate-300 bg-[#F5F7FA] px-3 py-2 sm:w-auto">
            <Calendar className="h-4 w-4 shrink-0 text-[#1E3A8A]" />
            <label htmlFor="sales-month-select" className="shrink-0 text-xs font-bold text-slate-600">
              Month Report:
            </label>
            <select
              id="sales-month-select"
              value={selectedMonth}
              onChange={(e) => setSelectedMonth(e.target.value)}
              className="min-w-0 flex-1 bg-transparent text-xs font-extrabold text-[#0F172A] outline-none sm:flex-initial"
            >
              <option value="all">All Months</option>
              {monthOptions.map((m) => (
                <option key={m} value={m}>
                  {formatMonthLabel(m)} ({m})
                </option>
              ))}
            </select>
          </div>

          <button
            type="button"
            onClick={() => setShowOfflineForm((v) => !v)}
            className="inline-flex w-full items-center justify-center gap-1.5 rounded-xl bg-[#111111] px-4 py-2.5 text-xs font-bold text-white hover:bg-[#1E3A8A] sm:w-auto"
          >
            <PlusCircle className="h-4 w-4" />
            {showOfflineForm ? "Hide Offline Sale Form" : "Add Offline Sale Entry"}
          </button>
        </div>
      </div>

      {/* Monthly KPI Summary Cards */}
      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4">
        <div className="rounded-2xl border border-slate-200 bg-white p-4">
          <div className="flex items-center justify-between text-xs font-bold text-slate-500">
            <span>Stock Added</span>
            <PackagePlus className="h-4 w-4 text-sky-600" />
          </div>
          <div className="mt-2 text-2xl font-extrabold text-sky-700">
            +{summary.addedUnits} units
          </div>
          <div className="mt-0.5 text-[11px] text-slate-500">
            {summary.addedEntries} restock/add entries
          </div>
        </div>

        <div className="rounded-2xl border border-slate-200 bg-white p-4">
          <div className="flex items-center justify-between text-xs font-bold text-slate-500">
            <span>Online Sales (Auto)</span>
            <ShoppingBag className="h-4 w-4 text-[#1E3A8A]" />
          </div>
          <div className="mt-2 text-2xl font-extrabold text-[#1E3A8A]">
            {formatINR(summary.onlineRevenue)}
          </div>
          <div className="mt-0.5 text-[11px] text-slate-500">
            {summary.onlineCount} orders · {summary.onlineUnits} units sold
          </div>
        </div>

        <div className="rounded-2xl border border-slate-200 bg-white p-4">
          <div className="flex items-center justify-between text-xs font-bold text-slate-500">
            <span>Offline Sales (Manual)</span>
            <Store className="h-4 w-4 text-amber-600" />
          </div>
          <div className="mt-2 text-2xl font-extrabold text-amber-700">
            {formatINR(summary.offlineRevenue)}
          </div>
          <div className="mt-0.5 text-[11px] text-slate-500">
            {summary.offlineCount} bills · {summary.offlineUnits} units sold
          </div>
        </div>

        <div className="rounded-2xl border border-slate-200 bg-white p-4">
          <div className="flex items-center justify-between text-xs font-bold text-slate-500">
            <span>Net Monthly Sales &amp; Profit</span>
            <ArrowUpRight className="h-4 w-4 text-[#16A34A]" />
          </div>
          <div className="mt-2 text-2xl font-extrabold text-[#111111]">
            {formatINR(summary.totalRevenue)}
          </div>
          <div className="mt-0.5 text-[11px] font-bold text-[#16A34A]">
            Est. Profit: {formatINR(summary.totalProfit)}
          </div>
        </div>
      </div>

      {/* Highlighted Balance Variance Alert Banner (Manual Reductions Without Sale & Edit Stock Increases) */}
      {(summary.manualReductionEntries > 0 || summary.editIncreaseEntries > 0) && (
        <div className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border-2 border-amber-300 bg-gradient-to-r from-rose-50 via-amber-50 to-amber-50/70 p-4">
          <div className="flex items-start gap-3">
            <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-[#DC2626] text-white">
              <AlertTriangle className="h-5 w-5" />
            </div>
            <div>
              <h3 className="font-[family-name:var(--font-outfit)] text-sm font-extrabold text-[#0F172A]">
                Stock Balance Adjustments Highlighted ({summary.varianceCount} entries)
              </h3>
              <div className="mt-1 flex flex-wrap items-center gap-2 text-xs">
                {summary.manualReductionEntries > 0 && (
                  <span className="inline-flex items-center gap-1 rounded-md bg-red-600 px-2.5 py-0.5 font-extrabold text-white">
                    Reduced Without Sale: -{summary.manualReductionUnits} balance units ({summary.manualReductionEntries}x)
                  </span>
                )}
                {summary.editIncreaseEntries > 0 && (
                  <span className="inline-flex items-center gap-1 rounded-md bg-amber-500 px-2.5 py-0.5 font-extrabold text-white">
                    Increased Through Edit: +{summary.editIncreaseUnits} balance units ({summary.editIncreaseEntries}x)
                  </span>
                )}
              </div>
            </div>
          </div>

          <button
            type="button"
            onClick={() => setLedgerFilter("variances")}
            className="rounded-lg border border-amber-400 bg-white px-3.5 py-2 text-xs font-extrabold text-[#0F172A] shadow-xs hover:bg-amber-100"
          >
            View Highlighted Balance Rows ({summary.varianceCount})
          </button>
        </div>
      )}

      {/* Offline Sale Entry Form */}
      {showOfflineForm && (
        <form
          onSubmit={handleRecordOfflineSale}
          className="rounded-2xl border border-amber-200 bg-amber-50/40 p-5"
        >
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div>
              <h3 className="font-[family-name:var(--font-outfit)] text-base font-extrabold text-[#0F172A]">
                Offline Sale Entry (Manual Counter / Direct Sale)
              </h3>
              <p className="text-[11px] text-slate-600">
                Bill amount auto-calculates from current product price &amp; delivery charge and deducts inventory immediately.
              </p>
            </div>
            <div className="rounded-xl border border-emerald-200 bg-white px-4 py-2 text-right">
              <div className="text-[10px] font-bold uppercase text-slate-500">
                Calculated Bill Amount
              </div>
              <div className="text-lg font-extrabold text-[#16A34A]">
                {formatINR(offlineTotalBillPreview)}
              </div>
            </div>
          </div>

          <div className="mt-4 grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-4">
            <div>
              <label className="mb-1 block text-xs font-bold text-slate-700">Product *</label>
              <select
                value={selectedProduct?.id || ""}
                onChange={(e) => {
                  setOffProdId(e.target.value);
                  setOffVarId("");
                }}
                className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-xs font-semibold"
              >
                {products.map((p) => (
                  <option key={p.id} value={p.id}>
                    {p.name} ({formatINR(p.salePrice)} · Stock: {p.stock})
                  </option>
                ))}
              </select>
            </div>

            {selectedProduct?.variations && selectedProduct.variations.length > 0 && (
              <div>
                <label className="mb-1 block text-xs font-bold text-slate-700">Size / Variation</label>
                <select
                  value={offVarId}
                  onChange={(e) => setOffVarId(e.target.value)}
                  className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-xs font-semibold"
                >
                  <option value="">Auto-pick Available</option>
                  {selectedProduct.variations.map((v) => (
                    <option key={v.id} value={v.id}>
                      {v.label} ({formatINR(v.sellingPrice)} · Stock: {v.stock})
                    </option>
                  ))}
                </select>
              </div>
            )}

            <div>
              <label className="mb-1 block text-xs font-bold text-slate-700">Quantity Sold *</label>
              <input
                type="number"
                min={1}
                required
                value={offQty}
                onChange={(e) => setOffQty(e.target.value)}
                className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-xs font-bold"
              />
            </div>

            <div>
              <label className="mb-1 block text-xs font-bold text-slate-700">
                Date &amp; Time *
              </label>
              <input
                type="datetime-local"
                required
                value={offDateTime}
                onChange={(e) => setOffDateTime(e.target.value)}
                className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-xs font-semibold"
              />
            </div>

            <div>
              <label className="mb-1 block text-xs font-bold text-slate-700">Customer Name</label>
              <input
                type="text"
                value={offCustomer}
                onChange={(e) => setOffCustomer(e.target.value)}
                className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-xs"
              />
            </div>

            <div>
              <label className="mb-1 block text-xs font-bold text-slate-700">Phone</label>
              <input
                type="text"
                value={offPhone}
                onChange={(e) => setOffPhone(e.target.value)}
                className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-xs"
              />
            </div>

            <div>
              <label className="mb-1 block text-xs font-bold text-slate-700">
                Delivery Charge (₹)
              </label>
              <input
                type="number"
                min={0}
                value={offDeliveryCharge}
                onChange={(e) => setOffDeliveryCharge(e.target.value)}
                className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-xs font-bold"
              />
            </div>

            <div>
              <label className="mb-1 block text-xs font-bold text-slate-700">Payment Mode</label>
              <div className="flex gap-2">
                <select
                  value={offPaymentMethod}
                  onChange={(e) => setOffPaymentMethod(e.target.value)}
                  className="flex-1 rounded-lg border border-slate-300 bg-white px-2.5 py-2 text-xs font-semibold"
                >
                  <option value="Cash (Offline Counter)">Cash</option>
                  <option value="UPI / QR (Offline)">UPI / QR</option>
                  <option value="Card (Offline)">Card</option>
                </select>
                <select
                  value={offPaymentStatus}
                  onChange={(e) => setOffPaymentStatus(e.target.value as "Paid" | "Pending")}
                  className="rounded-lg border border-slate-300 bg-white px-2 py-2 text-xs font-bold"
                >
                  <option value="Paid">Paid</option>
                  <option value="Pending">Due</option>
                </select>
              </div>
            </div>
          </div>

          <div className="mt-3 flex flex-wrap items-center justify-between gap-3">
            <input
              type="text"
              value={offNotes}
              onChange={(e) => setOffNotes(e.target.value)}
              placeholder="Optional note (e.g., Counter sale, extra oxygen pack, buyer remark)"
              className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-xs sm:min-w-[240px] sm:flex-1"
            />
            <button
              type="submit"
              disabled={submittingOffline}
              className="w-full rounded-lg bg-[#16A34A] px-5 py-2.5 text-xs font-extrabold text-white hover:bg-[#15803D] disabled:opacity-50 sm:w-auto"
            >
              {submittingOffline
                ? "Saving Entry..."
                : `Save Offline Sale (${formatINR(offlineTotalBillPreview)})`}
            </button>
          </div>
        </form>
      )}

      {/* Chronological Ledger: Add Stock + Online Sales + Offline Sales */}
      <div className="rounded-2xl border border-slate-200 bg-white p-5">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <h3 className="font-[family-name:var(--font-outfit)] text-lg font-extrabold text-[#0F172A]">
              Detailed Stock &amp; Sales Ledger ({combinedLedger.length} entries)
            </h3>
            <p className="text-xs text-slate-500">
              Every Add Stock entry &amp; every Online / Offline stock sale with full date, time &amp; downloadable PDF bill.
            </p>
          </div>
          <div className="flex flex-wrap gap-1.5">
            {(
              [
                { id: "all", label: "All Entries" },
                { id: "online", label: "Online Sales" },
                { id: "offline", label: "Offline Sales" },
                { id: "stock_added", label: "Stock Added" },
                {
                  id: "variances",
                  label: `Balance Variances (${summary.varianceCount})`,
                },
              ] as const
            ).map((f) => (
              <button
                key={f.id}
                type="button"
                onClick={() => setLedgerFilter(f.id)}
                className={`rounded-lg px-3 py-1.5 text-xs font-bold transition ${
                  ledgerFilter === f.id
                    ? "bg-[#111111] text-white"
                    : "bg-[#F5F7FA] text-slate-600 hover:bg-slate-200"
                }`}
              >
                {f.label}
              </button>
            ))}
          </div>
        </div>

        <div className="mt-4 overflow-x-auto">
          <table className="w-full min-w-[780px] text-left text-xs">
            <thead className="border-b border-slate-200 bg-[#F5F7FA] uppercase text-slate-500">
              <tr>
                <th className="px-3 py-2.5">Date &amp; Time</th>
                <th className="px-3 py-2.5">Type / Channel</th>
                <th className="px-3 py-2.5">Ref / Customer</th>
                <th className="px-3 py-2.5">Product &amp; Stock Details</th>
                <th className="px-3 py-2.5 text-right">Qty +/-</th>
                <th className="px-3 py-2.5 text-right">Bill / Value</th>
                <th className="px-3 py-2.5 text-right">Bill</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {combinedLedger.length === 0 ? (
                <tr>
                  <td colSpan={7} className="px-3 py-8 text-center text-slate-400">
                    No sales or stock entries recorded for {formatMonthLabel(selectedMonth)}.
                  </td>
                </tr>
              ) : (
                combinedLedger.map((entry) => {
                  if (entry.kind !== "sale") {
                    const m = entry.movement;
                    const unitPrice = productPriceMap.get(m.productId) || 0;
                    const estValue = unitPrice * Math.abs(m.changeQty);

                    if (entry.kind === "manual_reduction") {
                      return (
                        <tr
                          key={`mov-${m.id}`}
                          className="border-l-4 border-l-[#DC2626] bg-rose-50/85 hover:bg-rose-100/70"
                        >
                          <td className="whitespace-nowrap px-3 py-3 text-slate-700">
                            {new Date(m.createdAt).toLocaleString("en-IN")}
                          </td>
                          <td className="px-3 py-3">
                            <span className="inline-flex items-center gap-1 rounded-full bg-red-600 px-2.5 py-0.5 text-[10px] font-extrabold text-white shadow-xs">
                              <AlertTriangle className="h-3 w-3" />
                              REDUCED (NO SALE)
                            </span>
                          </td>
                          <td className="px-3 py-3">
                            <div className="font-bold text-[#0F172A]">{m.actor}</div>
                            <div className="text-[11px] font-semibold text-[#DC2626]">{m.reason}</div>
                          </td>
                          <td className="px-3 py-3">
                            <div className="font-bold text-[#111111]">
                              {m.productName}
                              {m.variationLabel ? ` (${m.variationLabel})` : ""}
                            </div>
                            <div className="mt-0.5 text-[11px] text-slate-700">
                              Prev: {m.previousStock} →{" "}
                              <span className="rounded bg-red-100 px-1.5 py-0.5 font-extrabold text-[#DC2626]">
                                New Balance: {m.newStock}
                              </span>
                            </div>
                          </td>
                          <td className="px-3 py-3 text-right">
                            <span className="inline-block rounded-md bg-red-600 px-2.5 py-1 text-xs font-extrabold text-white shadow-xs">
                              {m.changeQty} balance
                            </span>
                          </td>
                          <td className="px-3 py-3 text-right font-bold text-[#DC2626]">
                            {estValue > 0 ? `-${formatINR(estValue)} (Unbilled)` : "Unbilled"}
                          </td>
                          <td className="px-3 py-3 text-right">
                            <button
                              type="button"
                              onClick={() => {
                                setRegisterTarget(m);
                                setRegMode(isSuperAdmin ? "wasted" : "offline_sale");
                                setRegQty(String(Math.abs(m.changeQty)));
                                setRegReason(m.reason || "Fish Died / Unbilled Reduction");
                                setRegDateTime(toLocalDateTimeInput(new Date(m.createdAt)));
                                setRegSkipDeduction(true);
                              }}
                              className="inline-flex items-center gap-1 rounded-lg bg-[#DC2626] px-2.5 py-1.5 text-[11px] font-extrabold text-white shadow-xs hover:bg-red-700"
                            >
                              <PlusCircle className="h-3.5 w-3.5" />
                              Register
                            </button>
                          </td>
                        </tr>
                      );
                    }

                    if (entry.kind === "edit_increase") {
                      return (
                        <tr
                          key={`mov-${m.id}`}
                          className="border-l-4 border-l-amber-500 bg-amber-50/85 hover:bg-amber-100/70"
                        >
                          <td className="whitespace-nowrap px-3 py-3 text-slate-700">
                            {new Date(m.createdAt).toLocaleString("en-IN")}
                          </td>
                          <td className="px-3 py-3">
                            <span className="inline-flex items-center gap-1 rounded-full bg-amber-500 px-2.5 py-0.5 text-[10px] font-extrabold text-white shadow-xs">
                              <Edit3 className="h-3 w-3" />
                              INCREASED VIA EDIT
                            </span>
                          </td>
                          <td className="px-3 py-3">
                            <div className="font-bold text-[#0F172A]">{m.actor}</div>
                            <div className="text-[11px] font-semibold text-amber-800">{m.reason}</div>
                          </td>
                          <td className="px-3 py-3">
                            <div className="font-bold text-[#111111]">
                              {m.productName}
                              {m.variationLabel ? ` (${m.variationLabel})` : ""}
                            </div>
                            <div className="mt-0.5 text-[11px] text-slate-700">
                              Prev: {m.previousStock} →{" "}
                              <span className="rounded bg-amber-200 px-1.5 py-0.5 font-extrabold text-amber-950">
                                New Balance: {m.newStock}
                              </span>
                            </div>
                          </td>
                          <td className="px-3 py-3 text-right">
                            <span className="inline-block rounded-md bg-amber-500 px-2.5 py-1 text-xs font-extrabold text-white shadow-xs">
                              +{m.changeQty} balance
                            </span>
                          </td>
                          <td className="px-3 py-3 text-right font-bold text-amber-800">
                            {estValue > 0 ? `+${formatINR(estValue)} stock value` : "Edit Restock"}
                          </td>
                          <td className="px-3 py-3 text-right">
                            <button
                              type="button"
                              onClick={() => {
                                setRegisterTarget(m);
                                setRegMode("add_stock");
                                setRegQty(String(Math.abs(m.changeQty)));
                                setRegReason("Official Farm Restock (Verified Edit)");
                                setRegDateTime(toLocalDateTimeInput(new Date(m.createdAt)));
                                setRegSkipDeduction(false);
                              }}
                              className="inline-flex items-center gap-1 rounded-lg bg-amber-500 px-2.5 py-1.5 text-[11px] font-extrabold text-white shadow-xs hover:bg-amber-600"
                            >
                              <PlusCircle className="h-3.5 w-3.5" />
                              Register
                            </button>
                          </td>
                        </tr>
                      );
                    }

                    return (
                      <tr key={`mov-${m.id}`} className="bg-sky-50/30 hover:bg-sky-50/60">
                        <td className="whitespace-nowrap px-3 py-3 text-slate-600">
                          {new Date(m.createdAt).toLocaleString("en-IN")}
                        </td>
                        <td className="px-3 py-3">
                          <span className="inline-flex items-center gap-1 rounded-full bg-sky-100 px-2.5 py-0.5 text-[10px] font-extrabold text-sky-800">
                            <PackagePlus className="h-3 w-3" />
                            STOCK ADDED
                          </span>
                        </td>
                        <td className="px-3 py-3">
                          <div className="font-bold text-[#0F172A]">{m.actor}</div>
                          <div className="text-[11px] text-slate-500">{m.reason}</div>
                        </td>
                        <td className="px-3 py-3">
                          <div className="font-semibold text-[#111111]">
                            {m.productName}
                            {m.variationLabel ? ` (${m.variationLabel})` : ""}
                          </div>
                          <div className="text-[11px] text-slate-500">
                            Stock: {m.previousStock} → <strong>{m.newStock}</strong>
                          </div>
                        </td>
                        <td className="px-3 py-3 text-right font-extrabold text-[#16A34A]">
                          +{m.changeQty}
                        </td>
                        <td className="px-3 py-3 text-right text-slate-400">—</td>
                        <td className="px-3 py-3 text-right text-slate-400">—</td>
                      </tr>
                    );
                  }

                  const o = entry.order;
                  const isOffline = o.saleChannel === "offline";
                  const totalUnits = o.items.reduce((s, it) => s + it.quantity, 0);
                  return (
                    <tr key={`ord-${o.dbId}`} className="hover:bg-slate-50">
                      <td className="whitespace-nowrap px-3 py-3 text-slate-600">
                        {new Date(o.createdAt).toLocaleString("en-IN")}
                      </td>
                      <td className="px-3 py-3">
                        <span
                          className={`inline-flex items-center gap-1 rounded-full px-2.5 py-0.5 text-[10px] font-extrabold ${
                            isOffline
                              ? "bg-amber-100 text-amber-800"
                              : "bg-blue-100 text-[#1E3A8A]"
                          }`}
                        >
                          <ArrowDownRight className="h-3 w-3" />
                          {isOffline ? "OFFLINE SALE" : "ONLINE SALE"}
                        </span>
                      </td>
                      <td className="px-3 py-3">
                        <div className="font-mono font-extrabold text-[#0F172A]">#{o.orderId}</div>
                        <div className="text-[11px] text-slate-600">
                          {o.customerName} ({o.phone})
                        </div>
                        <div className="mt-0.5 flex flex-wrap items-center gap-1.5 text-[10px]">
                          <span className="text-slate-400">{o.paymentMethod}</span>
                          <span
                            className={`rounded-full px-2 py-0.5 font-bold ${getOrderStatusBadgeClass(
                              o.status
                            )}`}
                          >
                            {o.status}
                          </span>
                        </div>
                      </td>
                      <td className="px-3 py-3">
                        <div className="space-y-0.5">
                          {o.items.map((it, idx) => (
                            <div key={`${it.id}-${idx}`} className="font-semibold text-[#111111]">
                              {it.name}
                              {it.variationLabel ? ` (${it.variationLabel})` : ""} × {it.quantity}
                            </div>
                          ))}
                        </div>
                        <div className="mt-0.5 text-[10px] text-slate-500">
                          Sub: {formatINR(o.subtotal)} · Delivery: {formatINR(o.shippingFee)}
                        </div>
                      </td>
                      <td className="px-3 py-3 text-right font-extrabold text-[#DC2626]">
                        -{totalUnits}
                      </td>
                      <td className="px-3 py-3 text-right">
                        <div className="font-extrabold text-[#111111]">
                          {o.refundAmount > 0
                            ? `${formatINR(Math.max(0, o.total - o.refundAmount))} net`
                            : formatINR(o.total)}
                        </div>
                        {o.refundAmount > 0 && (
                          <div className="text-[10px] font-bold text-[#DC2626]">
                            Refunded: -{formatINR(o.refundAmount)}
                          </div>
                        )}
                        <div className="text-[10px] font-bold text-[#16A34A]">
                          Profit: {formatINR(o.estimatedProfit)}
                        </div>
                      </td>
                      <td className="px-3 py-3 text-right">
                        <button
                          type="button"
                          onClick={() => downloadOrderInvoicePdf(o)}
                          className="inline-flex items-center gap-1 rounded-lg border border-slate-300 bg-white px-2.5 py-1.5 text-[11px] font-bold text-[#111111] hover:border-[#1E3A8A] hover:text-[#1E3A8A]"
                        >
                          <Download className="h-3.5 w-3.5" />
                          {getInvoiceButtonLabel(o.status, o.refundAmount)}
                        </button>
                      </td>
                    </tr>
                  );
                })
              )}
            </tbody>
          </table>
        </div>
      </div>

      {/* Product Margin Performance */}
      <div className="rounded-2xl border border-slate-200 bg-white p-6">
        <h3 className="font-[family-name:var(--font-outfit)] text-lg font-extrabold text-[#0F172A]">
          Top Selling Products &amp; Margin Performance (Overall)
        </h3>
        <div className="mt-4 space-y-3">
          {byProduct.map((row) => {
            const maxRev = Math.max(1, byProduct[0]?.salesRevenue || 1);
            const widthPct = Math.max(8, Math.round((row.salesRevenue / maxRev) * 100));
            return (
              <div key={row.productId} className="space-y-1 text-xs">
                <div className="flex justify-between font-bold">
                  <span>
                    {row.name} ({row.unitsSold} sold)
                  </span>
                  <span>
                    Rev: {formatINR(row.salesRevenue)} · Profit:{" "}
                    <span className="text-[#16A34A]">{formatINR(row.profit)}</span>
                  </span>
                </div>
                <div className="h-2.5 w-full overflow-hidden rounded-full bg-slate-100">
                  <div
                    className="h-full rounded-full bg-gradient-to-r from-[#0F172A] to-[#1E3A8A]"
                    style={{ width: `${widthPct}%` }}
                  />
                </div>
              </div>
            );
          })}
        </div>
      </div>

      {/* Register Stock Adjustment Modal */}
      {registerTarget && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/55 p-4 backdrop-blur-xs">
          <div className="max-h-[92vh] w-full max-w-xl overflow-y-auto rounded-2xl border border-slate-200 bg-white p-5 shadow-2xl sm:p-6">
            <div className="flex items-start justify-between gap-3 border-b border-slate-200 pb-3">
              <div>
                <h3 className="font-[family-name:var(--font-outfit)] text-lg font-extrabold text-[#0F172A]">
                  Register Stock Adjustment Entry
                </h3>
                <p className="mt-0.5 text-xs text-slate-500">
                  Review full variance details and register this stock movement into your official ledger.
                </p>
              </div>
              <button
                type="button"
                onClick={() => setRegisterTarget(null)}
                aria-label="Close adjustment modal"
                className="rounded-lg p-1.5 text-slate-400 hover:bg-slate-100 hover:text-slate-700"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            {/* Full Entry Details Summary */}
            {(() => {
              const targetProduct = products.find((p) => p.id === registerTarget.productId);
              const targetVariation = targetProduct?.variations?.find(
                (v) => v.id === registerTarget.variationId
              );
              const unitRetail = targetVariation?.sellingPrice ?? targetProduct?.salePrice ?? 0;
              const unitCost = targetVariation?.purchasePrice ?? targetProduct?.purchasePrice ?? 0;
              const absQty = Math.abs(registerTarget.changeQty);
              return (
                <div className="mt-4 grid gap-2.5 rounded-xl border border-slate-200 bg-[#F8FAFC] p-4 text-xs sm:grid-cols-2">
                  <div>
                    <span className="font-semibold text-slate-500">Product / Variation:</span>
                    <div className="mt-0.5 font-extrabold text-[#0F172A]">
                      {registerTarget.productName}
                      {registerTarget.variationLabel ? ` (${registerTarget.variationLabel})` : ""}
                    </div>
                  </div>
                  <div>
                    <span className="font-semibold text-slate-500">Date &amp; Actor:</span>
                    <div className="mt-0.5 font-bold text-slate-800">
                      {new Date(registerTarget.createdAt).toLocaleString("en-IN")} · {registerTarget.actor}
                    </div>
                  </div>
                  <div>
                    <span className="font-semibold text-slate-500">Stock Change:</span>
                    <div className="mt-0.5 font-extrabold text-[#0F172A]">
                      {registerTarget.previousStock} → {registerTarget.newStock}{" "}
                      <span
                        className={`ml-1 rounded px-1.5 py-0.5 text-[11px] font-extrabold ${
                          registerTarget.changeQty < 0
                            ? "bg-red-100 text-[#DC2626]"
                            : "bg-amber-100 text-amber-800"
                        }`}
                      >
                        {registerTarget.changeQty >= 0
                          ? `+${registerTarget.changeQty}`
                          : registerTarget.changeQty}
                      </span>
                    </div>
                  </div>
                  <div>
                    <span className="font-semibold text-slate-500">Estimated Value:</span>
                    <div className="mt-0.5 font-bold text-slate-800">
                      Retail: {formatINR(unitRetail * absQty)}
                      {isSuperAdmin && ` · Cost Loss: ${formatINR(unitCost * absQty)}`}
                    </div>
                  </div>
                  <div className="sm:col-span-2">
                    <span className="font-semibold text-slate-500">Original Log Reason:</span>{" "}
                    <span className="font-semibold text-slate-800">{registerTarget.reason}</span>
                  </div>
                </div>
              );
            })()}

            <form onSubmit={handleRegisterSubmit} className="mt-4 space-y-4">
              <div>
                <label className="mb-1.5 block text-xs font-bold uppercase tracking-wide text-slate-600">
                  Register Entry As
                </label>
                <div className="grid gap-2 sm:grid-cols-3">
                  {isSuperAdmin && (
                    <button
                      type="button"
                      onClick={() => {
                        setRegMode("wasted");
                        setRegSkipDeduction(registerTarget.changeQty < 0);
                      }}
                      className={`rounded-xl border px-3 py-2 text-left text-xs font-bold transition-colors ${
                        regMode === "wasted"
                          ? "border-[#DC2626] bg-red-50 text-[#DC2626]"
                          : "border-slate-200 bg-white text-slate-700 hover:bg-slate-50"
                      }`}
                    >
                      Wasted Stock (Loss)
                    </button>
                  )}
                  <button
                    type="button"
                    onClick={() => setRegMode("offline_sale")}
                    className={`rounded-xl border px-3 py-2 text-left text-xs font-bold transition-colors ${
                      regMode === "offline_sale"
                        ? "border-[#1E3A8A] bg-blue-50 text-[#1E3A8A]"
                        : "border-slate-200 bg-white text-slate-700 hover:bg-slate-50"
                    }`}
                  >
                    Offline Counter Sale
                  </button>
                  <button
                    type="button"
                    onClick={() => setRegMode("add_stock")}
                    className={`rounded-xl border px-3 py-2 text-left text-xs font-bold transition-colors ${
                      regMode === "add_stock"
                        ? "border-[#16A34A] bg-emerald-50 text-[#16A34A]"
                        : "border-slate-200 bg-white text-slate-700 hover:bg-slate-50"
                    }`}
                  >
                    Official Add Stock
                  </button>
                </div>
              </div>

              <div className="grid gap-3 sm:grid-cols-2">
                <div>
                  <label className="mb-1 block text-xs font-semibold text-slate-600">
                    Quantity (Units)
                  </label>
                  <input
                    type="number"
                    min={1}
                    required
                    value={regQty}
                    onChange={(e) => setRegQty(e.target.value)}
                    className="h-10 w-full rounded-xl border border-slate-300 px-3 text-sm"
                  />
                </div>
                <div>
                  <label className="mb-1 block text-xs font-semibold text-slate-600">
                    Date &amp; Time
                  </label>
                  <input
                    type="datetime-local"
                    required
                    value={regDateTime}
                    onChange={(e) => setRegDateTime(e.target.value)}
                    className="h-10 w-full rounded-xl border border-slate-300 px-3 text-sm"
                  />
                </div>
              </div>

              <div>
                <label className="mb-1 block text-xs font-semibold text-slate-600">
                  Register Note / Reason
                </label>
                <input
                  type="text"
                  required
                  value={regReason}
                  onChange={(e) => setRegReason(e.target.value)}
                  placeholder="e.g., Tank mortality registered, Counter customer walk-in, Farm restock"
                  className="h-10 w-full rounded-xl border border-slate-300 px-3 text-sm"
                />
              </div>

              {regMode === "wasted" && (
                <label className="flex items-start gap-2 rounded-xl border border-amber-200 bg-amber-50 p-3 text-xs text-amber-900">
                  <input
                    type="checkbox"
                    checked={regSkipDeduction}
                    onChange={(e) => setRegSkipDeduction(e.target.checked)}
                    className="mt-0.5"
                  />
                  <span>
                    <strong>Stock was already reduced in this variance entry.</strong> Keep checked to log the
                    Wasted Stock financial loss without deducting inventory a second time.
                  </span>
                </label>
              )}

              <div className="flex justify-end gap-2 border-t border-slate-200 pt-3">
                <button
                  type="button"
                  onClick={() => setRegisterTarget(null)}
                  className="rounded-xl border border-slate-300 px-4 py-2 text-xs font-bold text-slate-700 hover:bg-slate-50"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={regSubmitting}
                  className="rounded-xl bg-[#0F172A] px-5 py-2 text-xs font-extrabold text-white hover:bg-[#1E3A8A] disabled:opacity-50"
                >
                  {regSubmitting
                    ? "Saving..."
                    : regMode === "offline_sale"
                    ? "Pre-Fill Offline Sale Form"
                    : regMode === "wasted"
                    ? "Save Wasted Stock Loss"
                    : "Save Official Add Stock"}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}

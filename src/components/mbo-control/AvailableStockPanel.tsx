"use client";

import React, { useMemo, useState } from "react";
import {
  Box,
  CalendarClock,
  Clock,
  Download,
  IndianRupee,
  PackageCheck,
  Search,
  Skull,
  Trash2,
  Truck,
} from "lucide-react";
import { formatINR } from "@/data/catalog";
import { downloadOrderBillPdf } from "@/lib/invoice-pdf";
import WastageRegisterPanel from "./WastageRegisterPanel";
import {
  AdminOrderRecord,
  AdminProduct,
  StockRequestRecord,
  WastedStockRecord,
} from "@/types/store";

interface AvailableStockPanelProps {
  products: AdminProduct[];
  orders: AdminOrderRecord[];
  wastedStock: WastedStockRecord[];
  stockRequests: StockRequestRecord[];
  isSuperAdmin: boolean;
  onQuickAddStock: (productId: string) => void;
  onRefresh: () => Promise<void>;
  showToast: (msg: string) => void;
}

const PLACED_STATUSES = new Set(["Pending"]);
const CONFIRMED_STATUSES = new Set(["Confirmed", "Processing"]);
const PENDING_DELIVERY_STATUSES = new Set(["Pending", "Confirmed", "Processing"]);

export default function AvailableStockPanel({
  products,
  orders,
  wastedStock,
  stockRequests,
  isSuperAdmin,
  onQuickAddStock,
  onRefresh,
  showToast,
}: AvailableStockPanelProps) {
  const [search, setSearch] = useState("");
  const [stockFilter, setStockFilter] = useState<"all" | "in_stock" | "low" | "out">("all");

  // Separate Placed (Pending) vs Confirmed (Confirmed + Processing) vs Pending Delivery orders
  const placedOrders = useMemo(
    () => orders.filter((o) => PLACED_STATUSES.has(o.status)),
    [orders]
  );
  const confirmedOrders = useMemo(
    () => orders.filter((o) => CONFIRMED_STATUSES.has(o.status)),
    [orders]
  );
  const pendingOrders = useMemo(
    () => orders.filter((o) => PENDING_DELIVERY_STATUSES.has(o.status)),
    [orders]
  );

  // Per-product Placed & Confirmed commitment rollup
  const orderStatsByProduct = useMemo(() => {
    const map = new Map<
      string,
      {
        placedUnits: number;
        placedAmount: number;
        confirmedUnits: number;
        confirmedAmount: number;
        shippedDeliveredUnits: number;
      }
    >();

    for (const o of orders) {
      if (o.status === "Cancelled" || o.status === "Refunded") continue;
      for (const it of o.items) {
        const key = it.productId || it.name;
        const cur = map.get(key) || {
          placedUnits: 0,
          placedAmount: 0,
          confirmedUnits: 0,
          confirmedAmount: 0,
          shippedDeliveredUnits: 0,
        };
        if (PLACED_STATUSES.has(o.status)) {
          cur.placedUnits += it.quantity;
          cur.placedAmount += it.lineTotal;
        } else if (CONFIRMED_STATUSES.has(o.status)) {
          cur.confirmedUnits += it.quantity;
          cur.confirmedAmount += it.lineTotal;
        } else {
          cur.shippedDeliveredUnits += it.quantity;
        }
        map.set(key, cur);
      }
    }
    return map;
  }, [orders]);

  // Aggregate pending delivery quantities and amounts per product
  const pendingByProduct = useMemo(() => {
    const map = new Map<
      string,
      {
        productId: string;
        productName: string;
        pendingUnits: number;
        orderCount: number;
        subtotalAmount: number;
        proportionalDelivery: number;
        unpaidAmount: number;
      }
    >();

    for (const o of pendingOrders) {
      const orderTotalQty = Math.max(
        1,
        o.items.reduce((s, it) => s + it.quantity, 0)
      );
      for (const it of o.items) {
        const key = it.productId || it.name;
        const existing = map.get(key) || {
          productId: it.productId,
          productName: it.name,
          pendingUnits: 0,
          orderCount: 0,
          subtotalAmount: 0,
          proportionalDelivery: 0,
          unpaidAmount: 0,
        };
        const share = it.quantity / orderTotalQty;
        const lineBill = it.lineTotal;
        const lineShip = Math.round(o.shippingFee * share);
        existing.pendingUnits += it.quantity;
        existing.orderCount += 1;
        existing.subtotalAmount += lineBill;
        existing.proportionalDelivery += lineShip;
        if (o.paymentStatus !== "Paid") {
          const remainingRatio =
            o.total > 0 && Number(o.codBalanceDue || 0) > 0
              ? Number(o.codBalanceDue) / o.total
              : 1;
          existing.unpaidAmount += Math.round((lineBill + lineShip) * remainingRatio);
        }
        map.set(key, existing);
      }
    }

    return Array.from(map.values()).sort((a, b) => b.pendingUnits - a.pendingUnits);
  }, [pendingOrders]);

  const metrics = useMemo(() => {
    const totalAvailableUnits = products.reduce((s, p) => s + p.stock, 0);
    const totalStockRetailValue = products.reduce((s, p) => s + p.salePrice * p.stock, 0);
    const totalStockCostValue = products.reduce((s, p) => s + p.purchasePrice * p.stock, 0);

    const placedUnits = placedOrders.reduce(
      (s, o) => s + o.items.reduce((acc, it) => acc + it.quantity, 0),
      0
    );
    const placedBillAmount = placedOrders.reduce((s, o) => s + o.total, 0);

    const confirmedUnits = confirmedOrders.reduce(
      (s, o) => s + o.items.reduce((acc, it) => acc + it.quantity, 0),
      0
    );
    const confirmedBillAmount = confirmedOrders.reduce((s, o) => s + o.total, 0);

    const pendingUnits = placedUnits + confirmedUnits;
    const pendingBillAmount = placedBillAmount + confirmedBillAmount;
    const pendingDeliveryCharges = pendingOrders.reduce((s, o) => s + o.shippingFee, 0);
    const pendingAmountToCollect = pendingOrders
      .filter((o) => o.paymentStatus !== "Paid")
      .reduce(
        (s, o) => s + (Number(o.codBalanceDue || 0) > 0 ? Number(o.codBalanceDue) : o.total),
        0
      );

    // Total stock pool including Placed + Confirmed unshipped commitments
    const netInStockBalanceRetail = totalStockRetailValue;
    const committedOrdersAmount = placedBillAmount + confirmedBillAmount;

    const totalWastedUnits = wastedStock.reduce((s, w) => s + w.quantity, 0);
    const totalWastedLossAmount = wastedStock.reduce((s, w) => s + w.totalLossAmount, 0);

    return {
      totalAvailableUnits,
      totalStockRetailValue,
      totalStockCostValue,
      placedOrdersCount: placedOrders.length,
      placedUnits,
      placedBillAmount,
      confirmedOrdersCount: confirmedOrders.length,
      confirmedUnits,
      confirmedBillAmount,
      pendingOrdersCount: pendingOrders.length,
      pendingUnits,
      pendingBillAmount,
      pendingDeliveryCharges,
      pendingAmountToCollect,
      netInStockBalanceRetail,
      committedOrdersAmount,
      totalWastedUnits,
      totalWastedLossAmount,
    };
  }, [products, placedOrders, confirmedOrders, pendingOrders, wastedStock]);

  const filteredProducts = useMemo(() => {
    const q = search.trim().toLowerCase();
    return products.filter((p) => {
      if (stockFilter === "in_stock" && p.stock <= 0) return false;
      if (stockFilter === "low" && (p.stock <= 0 || p.stock > 5)) return false;
      if (stockFilter === "out" && p.stock > 0) return false;
      if (
        q &&
        !p.name.toLowerCase().includes(q) &&
        !(p.sku || "").toLowerCase().includes(q)
      ) {
        return false;
      }
      return true;
    });
  }, [products, search, stockFilter]);

  const handleUpdateRequestStatus = async (
    reqId: string,
    status: "Pending" | "Notified" | "Fulfilled"
  ) => {
    const res = await fetch(`/api/mbo-control/stock-requests/${reqId}`, {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ status }),
    });
    if (res.ok) {
      showToast(`Stock request marked ${status}`);
      await onRefresh();
    }
  };

  const handleDeleteRequest = async (reqId: string) => {
    const res = await fetch(`/api/mbo-control/stock-requests/${reqId}`, { method: "DELETE" });
    if (res.ok) {
      showToast("Stock request deleted");
      await onRefresh();
    }
  };

  return (
    <div className="space-y-6">
      {/* Top KPI Strip: In-Stock Balance vs Placed & Confirmed Orders + Wasted Loss */}
      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4">
        <div className="rounded-2xl border border-slate-200 bg-white p-4">
          <div className="flex items-center justify-between text-xs font-bold text-slate-500">
            <span>Current In-Stock Balance</span>
            <Box className="h-4 w-4 text-[#1E3A8A]" />
          </div>
          <div className="mt-2 text-2xl font-extrabold text-[#16A34A]">
            {formatINR(metrics.netInStockBalanceRetail)}
          </div>
          <div className="mt-0.5 text-[11px] text-slate-500">
            <strong>{metrics.totalAvailableUnits}</strong> live units · Cost: {formatINR(metrics.totalStockCostValue)}
          </div>
        </div>

        <div className="rounded-2xl border border-amber-200 bg-amber-50/40 p-4">
          <div className="flex items-center justify-between text-xs font-bold text-amber-800">
            <span>Placed Orders (Pending)</span>
            <Clock className="h-4 w-4 text-amber-600" />
          </div>
          <div className="mt-2 text-2xl font-extrabold text-amber-800">
            {formatINR(metrics.placedBillAmount)}
          </div>
          <div className="mt-0.5 text-[11px] text-amber-700">
            {metrics.placedOrdersCount} placed order(s) · {metrics.placedUnits} units
          </div>
        </div>

        <div className="rounded-2xl border border-blue-200 bg-blue-50/40 p-4">
          <div className="flex items-center justify-between text-xs font-bold text-[#1E3A8A]">
            <span>Confirmed Orders (Active)</span>
            <Truck className="h-4 w-4 text-[#1E3A8A]" />
          </div>
          <div className="mt-2 text-2xl font-extrabold text-[#1E3A8A]">
            {formatINR(metrics.confirmedBillAmount)}
          </div>
          <div className="mt-0.5 text-[11px] text-slate-600">
            {metrics.confirmedOrdersCount} confirmed order(s) · {metrics.confirmedUnits} units
          </div>
        </div>

        <div className="rounded-2xl border border-red-200 bg-red-50/50 p-4">
          <div className="flex items-center justify-between text-xs font-bold text-[#DC2626]">
            <span>Wasted Stock Loss (Mortality)</span>
            <Skull className="h-4 w-4 text-[#DC2626]" />
          </div>
          <div className="mt-2 text-2xl font-extrabold text-[#DC2626]">
            -{formatINR(metrics.totalWastedLossAmount)}
          </div>
          <div className="mt-0.5 text-[11px] text-red-700">
            {metrics.totalWastedUnits} wasted units deducted from stock &amp; P&amp;L
          </div>
        </div>
      </div>

      {/* Super Admin Wasted Stock Register (Mortality / Dead Fish Loss) */}
      <WastageRegisterPanel
        products={products}
        wastedStock={wastedStock}
        isSuperAdmin={isSuperAdmin}
        onRefresh={onRefresh}
        showToast={showToast}
      />

      {/* Pending Delivery Amount Details of Stocks */}
      <div className="rounded-2xl border border-slate-200 bg-white p-5">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div>
            <h2 className="font-[family-name:var(--font-outfit)] text-lg font-extrabold text-[#0F172A]">
              Placed &amp; Confirmed Orders Stock Balance Details
            </h2>
            <p className="text-xs text-slate-500">
              Stocks currently in Placed (Pending) or Confirmed / Processing orders awaiting shipment.
            </p>
          </div>
          <span className="rounded-full bg-amber-100 px-3 py-1 text-xs font-extrabold text-amber-800">
            {metrics.pendingOrdersCount} Active Orders · {formatINR(metrics.pendingBillAmount)}
          </span>
        </div>

        {pendingByProduct.length > 0 && (
          <div className="mt-4 overflow-x-auto rounded-xl border border-slate-100">
            <table className="w-full min-w-[660px] text-left text-xs">
              <thead className="border-b border-slate-200 bg-[#F5F7FA] uppercase text-slate-500">
                <tr>
                  <th className="px-3 py-2.5">Product</th>
                  <th className="px-3 py-2.5 text-right">Placed + Confirmed Qty</th>
                  <th className="px-3 py-2.5 text-right">Stock Bill Value</th>
                  <th className="px-3 py-2.5 text-right">Delivery Charges</th>
                  <th className="px-3 py-2.5 text-right">Pending Total</th>
                  <th className="px-3 py-2.5 text-right">COD / Due Balance</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {pendingByProduct.map((row) => (
                  <tr key={row.productId || row.productName}>
                    <td className="px-3 py-2.5 font-bold text-[#0F172A]">{row.productName}</td>
                    <td className="px-3 py-2.5 text-right font-extrabold text-amber-700">
                      {row.pendingUnits} units ({row.orderCount} orders)
                    </td>
                    <td className="px-3 py-2.5 text-right font-semibold">
                      {formatINR(row.subtotalAmount)}
                    </td>
                    <td className="px-3 py-2.5 text-right text-slate-600">
                      {formatINR(row.proportionalDelivery)}
                    </td>
                    <td className="px-3 py-2.5 text-right font-extrabold text-[#111111]">
                      {formatINR(row.subtotalAmount + row.proportionalDelivery)}
                    </td>
                    <td className="px-3 py-2.5 text-right font-extrabold text-[#DC2626]">
                      {formatINR(row.unpaidAmount)}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}

        <div className="mt-4 overflow-x-auto">
          <table className="w-full min-w-[760px] text-left text-xs">
            <thead className="border-b border-slate-200 bg-[#F5F7FA] uppercase text-slate-500">
              <tr>
                <th className="px-3 py-2.5">Order ID</th>
                <th className="px-3 py-2.5">Customer &amp; PIN</th>
                <th className="px-3 py-2.5">Ordered Items</th>
                <th className="px-3 py-2.5 text-right">Subtotal + Delivery</th>
                <th className="px-3 py-2.5 text-right">Total Bill</th>
                <th className="px-3 py-2.5">Payment / Status</th>
                <th className="px-3 py-2.5 text-right">Bill</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {pendingOrders.length === 0 ? (
                <tr>
                  <td colSpan={7} className="px-3 py-6 text-center text-slate-400">
                    No placed or confirmed orders awaiting shipment right now.
                  </td>
                </tr>
              ) : (
                pendingOrders.map((o) => (
                  <tr key={o.dbId} className="hover:bg-slate-50">
                    <td className="px-3 py-3 font-mono font-extrabold text-[#1E3A8A]">
                      #{o.orderId}
                    </td>
                    <td className="px-3 py-3">
                      <div className="font-bold text-[#111111]">{o.customerName}</div>
                      <div className="text-[11px] text-slate-500">
                        {o.city} - {o.pinCode} ({o.phone})
                      </div>
                    </td>
                    <td className="px-3 py-3">
                      {o.items.map((it, idx) => (
                        <div key={`${it.id}-${idx}`} className="text-slate-700">
                          {it.name} × <strong>{it.quantity}</strong>
                        </div>
                      ))}
                    </td>
                    <td className="px-3 py-3 text-right text-slate-600">
                      {formatINR(o.subtotal)} + {o.shippingFee > 0 ? formatINR(o.shippingFee) : "Call"}
                    </td>
                    <td className="px-3 py-3 text-right font-extrabold text-[#111111]">
                      {formatINR(o.total)}
                    </td>
                    <td className="px-3 py-3">
                      <span
                        className={`inline-block rounded-full px-2 py-0.5 text-[10px] font-bold ${
                          o.paymentStatus === "Paid"
                            ? "bg-emerald-100 text-emerald-800"
                            : "bg-red-100 text-[#DC2626]"
                        }`}
                      >
                        {o.paymentStatus} ({o.paymentMethod})
                      </span>
                      <div className="mt-0.5 text-[10px] font-semibold text-amber-700">
                        Status: {o.status}
                      </div>
                    </td>
                    <td className="px-3 py-3 text-right">
                      <button
                        type="button"
                        onClick={() => downloadOrderBillPdf(o)}
                        className="inline-flex items-center gap-1 rounded-lg border border-slate-300 bg-white px-2.5 py-1.5 text-[11px] font-bold text-[#111111] hover:border-[#1E3A8A] hover:text-[#1E3A8A]"
                      >
                        <Download className="h-3.5 w-3.5" />
                        Bill
                      </button>
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      </div>

      {/* Live In-Stock Details Synced With Orders */}
      <div className="rounded-2xl border border-slate-200 bg-white p-5">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <h2 className="font-[family-name:var(--font-outfit)] text-lg font-extrabold text-[#0F172A]">
              Inventory Stock Details Synced With Orders ({filteredProducts.length} items)
            </h2>
            <p className="text-xs text-slate-500">
              In-stock balance automatically reflects placed, confirmed, shipped/delivered orders, offline sales &amp; wasted stock deductions.
            </p>
          </div>
          <div className="flex w-full flex-wrap items-center gap-2 sm:w-auto">
            <div className="relative w-full sm:w-52">
              <Search className="absolute left-2.5 top-2.5 h-3.5 w-3.5 text-slate-400" />
              <input
                type="text"
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                placeholder="Search SKU or product..."
                className="w-full rounded-lg border border-slate-300 py-1.5 pl-8 pr-3 text-xs outline-none focus:border-[#0F172A]"
              />
            </div>
            {(
              [
                { id: "all", label: "All" },
                { id: "in_stock", label: "In Stock" },
                { id: "low", label: "Low (1-5)" },
                { id: "out", label: "Out of Stock" },
              ] as const
            ).map((f) => (
              <button
                key={f.id}
                type="button"
                onClick={() => setStockFilter(f.id)}
                className={`rounded-lg px-2.5 py-1.5 text-xs font-bold ${
                  stockFilter === f.id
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
          <table className="w-full min-w-[820px] text-left text-xs">
            <thead className="border-b border-slate-200 bg-[#F5F7FA] uppercase text-slate-500">
              <tr>
                <th className="px-3 py-2.5">SKU &amp; Product</th>
                <th className="px-3 py-2.5">Size Variations</th>
                <th className="px-3 py-2.5 text-right">Placed Qty</th>
                <th className="px-3 py-2.5 text-right">Confirmed Qty</th>
                <th className="px-3 py-2.5 text-right">In-Stock Qty</th>
                <th className="px-3 py-2.5 text-right">Order Value (P+C)</th>
                <th className="px-3 py-2.5 text-right">In-Stock Balance Amt</th>
                <th className="px-3 py-2.5 text-right">Action</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {filteredProducts.map((p) => {
                const stats = orderStatsByProduct.get(p.id) || {
                  placedUnits: 0,
                  placedAmount: 0,
                  confirmedUnits: 0,
                  confirmedAmount: 0,
                  shippedDeliveredUnits: 0,
                };
                const committedAmt = stats.placedAmount + stats.confirmedAmount;
                return (
                  <tr key={p.id} className="hover:bg-slate-50">
                    <td className="px-3 py-3">
                      <div className="font-bold text-[#0F172A]">{p.name}</div>
                      <div className="font-mono text-[11px] text-slate-400">
                        {p.sku} · Price: {formatINR(p.salePrice)} · Cost: {formatINR(p.purchasePrice)}
                      </div>
                    </td>
                    <td className="px-3 py-3 text-[11px] text-slate-600">
                      {p.variations?.length
                        ? p.variations.map((v) => `${v.label}: ${v.stock}`).join(" · ")
                        : p.unitLabel}
                    </td>
                    <td className="px-3 py-3 text-right font-bold text-amber-700">
                      {stats.placedUnits}
                    </td>
                    <td className="px-3 py-3 text-right font-bold text-[#1E3A8A]">
                      {stats.confirmedUnits}
                    </td>
                    <td className="px-3 py-3 text-right">
                      <span
                        className={`rounded-full px-2.5 py-0.5 text-[11px] font-extrabold ${
                          p.stock <= 0
                            ? "bg-red-100 text-[#DC2626]"
                            : p.stock <= 5
                            ? "bg-amber-100 text-amber-800"
                            : "bg-emerald-100 text-[#16A34A]"
                        }`}
                      >
                        {p.stock}
                      </span>
                    </td>
                    <td className="px-3 py-3 text-right font-semibold text-slate-700">
                      {formatINR(committedAmt)}
                    </td>
                    <td className="px-3 py-3 text-right">
                      <div className="font-extrabold text-[#16A34A]">
                        {formatINR(p.salePrice * p.stock)}
                      </div>
                      <div className="text-[10px] text-slate-400">
                        Cost: {formatINR(p.purchasePrice * p.stock)}
                      </div>
                    </td>
                    <td className="px-3 py-3 text-right">
                      <button
                        type="button"
                        onClick={() => onQuickAddStock(p.id)}
                        className="inline-flex items-center gap-1 rounded-lg bg-[#111111] px-2.5 py-1.5 text-[11px] font-bold text-white hover:bg-[#1E3A8A]"
                      >
                        <PackageCheck className="h-3.5 w-3.5" />
                        Add Stock
                      </button>
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      </div>

      {/* Out-of-Stock Customer Requisition Requests */}
      <div className="rounded-2xl border border-slate-200 bg-white p-5">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-2">
            <CalendarClock className="h-5 w-5 text-[#1E3A8A]" />
            <div>
              <h2 className="font-[family-name:var(--font-outfit)] text-lg font-extrabold text-[#0F172A]">
                Out-of-Stock Requisition Requests ({stockRequests.length})
              </h2>
              <p className="text-xs text-slate-500">
                Customer requests for out-of-stock products with desired quantity and required-by date.
              </p>
            </div>
          </div>
        </div>

        <div className="mt-4 overflow-x-auto">
          <table className="w-full min-w-[700px] text-left text-xs">
            <thead className="border-b border-slate-200 bg-[#F5F7FA] uppercase text-slate-500">
              <tr>
                <th className="px-3 py-2.5">Requested On</th>
                <th className="px-3 py-2.5">Product &amp; Size</th>
                <th className="px-3 py-2.5 text-right">Qty Needed</th>
                <th className="px-3 py-2.5">Needed By Date</th>
                <th className="px-3 py-2.5">Customer &amp; Phone</th>
                <th className="px-3 py-2.5">Status</th>
                <th className="px-3 py-2.5 text-right">Delete</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {stockRequests.length === 0 ? (
                <tr>
                  <td colSpan={7} className="px-3 py-6 text-center text-slate-400">
                    No customer out-of-stock requests yet.
                  </td>
                </tr>
              ) : (
                stockRequests.map((r) => (
                  <tr key={r.id}>
                    <td className="whitespace-nowrap px-3 py-2.5 text-slate-500">
                      {new Date(r.createdAt).toLocaleString("en-IN")}
                    </td>
                    <td className="px-3 py-2.5 font-bold text-[#111111]">
                      {r.productName}
                      {r.variationLabel ? ` (${r.variationLabel})` : ""}
                      {r.note && <div className="text-[11px] font-normal text-slate-500">{r.note}</div>}
                    </td>
                    <td className="px-3 py-2.5 text-right font-extrabold text-[#1E3A8A]">
                      {r.requestedQty}
                    </td>
                    <td className="whitespace-nowrap px-3 py-2.5 font-bold text-amber-700">
                      {r.neededDate}
                    </td>
                    <td className="px-3 py-2.5">
                      <div className="font-bold">{r.customerName}</div>
                      <div className="text-[11px] text-slate-500">
                        {r.customerPhone} {r.customerEmail ? `· ${r.customerEmail}` : ""}
                      </div>
                    </td>
                    <td className="px-3 py-2.5">
                      <select
                        value={r.status}
                        onChange={(e) =>
                          handleUpdateRequestStatus(
                            r.id,
                            e.target.value as "Pending" | "Notified" | "Fulfilled"
                          )
                        }
                        className="rounded-lg border border-slate-300 bg-white px-2 py-1 text-xs font-bold"
                      >
                        <option value="Pending">Pending</option>
                        <option value="Notified">Notified</option>
                        <option value="Fulfilled">Fulfilled</option>
                      </select>
                    </td>
                    <td className="px-3 py-2.5 text-right">
                      <button
                        type="button"
                        onClick={() => handleDeleteRequest(r.id)}
                        className="rounded p-1 text-slate-400 hover:bg-red-50 hover:text-[#DC2626]"
                        aria-label="Delete request"
                      >
                        <Trash2 className="h-4 w-4" />
                      </button>
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
}

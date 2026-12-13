"use client";

import React, { useEffect, useState } from "react";
import { CheckCircle2, Download, PackageSearch, RefreshCw, RotateCcw, Truck, XCircle } from "lucide-react";
import { useStore } from "@/context/StoreContext";
import CustomerLoginGate from "@/components/CustomerLoginGate";
import { formatINR } from "@/data/catalog";
import { downloadOrderInvoicePdf } from "@/lib/invoice-pdf";
import { showWrongActionNotice } from "@/lib/notice";
import { getInvoiceButtonLabel, getOrderStatusBadgeClass } from "@/lib/order-status";
import { OrderRecord } from "@/types/store";

export default function TrackOrderPage() {
  const { user, authChecked, orders, performCustomerOrderAction, showToast } = useStore();
  const [orderIdInput, setOrderIdInput] = useState("");
  const [matchedOrder, setMatchedOrder] = useState<OrderRecord | null>(null);
  const [notFoundError, setNotFoundError] = useState("");
  const [loading, setLoading] = useState(false);
  const [actionBusy, setActionBusy] = useState(false);

  useEffect(() => {
    if (!matchedOrder && orders.length > 0) {
      setMatchedOrder(orders[0]);
      setOrderIdInput(orders[0].orderId);
    }
  }, [orders, matchedOrder]);

  // Keep currently displayed order in sync with updated orders list from StoreContext
  useEffect(() => {
    if (!matchedOrder) return;
    const latest = orders.find(
      (o) => o.orderId.toLowerCase() === matchedOrder.orderId.toLowerCase()
    );
    if (latest) {
      setMatchedOrder(latest);
    }
  }, [orders, matchedOrder?.orderId]);

  const handlePortalAction = async (action: "cancel" | "confirm_delivered" | "request_refund") => {
    if (!matchedOrder) return;
    let note: string | undefined;
    if (action === "cancel") {
      const reason = window.prompt("Optional reason for cancelling:", "Cancelled by customer");
      if (reason === null) return;
      note = reason;
    } else if (action === "request_refund") {
      const reason = window.prompt(
        "Enter refund / DOA claim details for Admin review:",
        "Requesting refund from customer portal"
      );
      if (reason === null || !reason.trim()) return;
      note = reason;
    }

    setActionBusy(true);
    try {
      const updated = await performCustomerOrderAction({
        orderId: matchedOrder.orderId,
        email: matchedOrder.email,
        action,
        note,
      });
      setMatchedOrder(updated);
    } catch (err) {
      showToast(err instanceof Error ? err.message : "Could not update order.");
    } finally {
      setActionBusy(false);
    }
  };

  const handleTrack = async (e: React.FormEvent) => {
    e.preventDefault();
    setNotFoundError("");
    setLoading(true);
    try {
      const res = await fetch(
        `/api/orders/track?orderId=${encodeURIComponent(orderIdInput.trim())}`,
        { cache: "no-store" }
      );
      if (res.ok) {
        const data = (await res.json()) as { order: OrderRecord };
        setMatchedOrder(data.order);
        return;
      }
      const errData = (await res.json().catch(() => ({}))) as { error?: string };
      setMatchedOrder(null);
      const errMsg =
        errData.error ||
        "No matching order found in your signed-in account. Please verify your Order ID.";
      setNotFoundError(errMsg);
      showWrongActionNotice(errMsg, "Order Lookup Notice", "error");
    } catch {
      const msg = "Could not look up order right now. Please try again.";
      setNotFoundError(msg);
      showWrongActionNotice(msg, "Order Lookup Notice", "error");
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="bg-white pb-16">
      <div className="border-b border-slate-100 bg-[#F5F7FA]">
        <div className="mx-auto max-w-[1400px] px-4 py-8">
          <h1 className="font-[family-name:var(--font-outfit)] text-2xl font-extrabold text-[#0F172A] sm:text-3xl">
            Track Your Order
          </h1>
          <p className="mt-1 text-sm text-slate-600">
            Enter your Order ID to check quarantine conditioning, Mon–Thu live dispatch &amp; courier tracking for your account.
          </p>
        </div>
      </div>

      <div className="mx-auto max-w-3xl px-4 py-10">
        {!authChecked ? (
          <div className="py-12 text-center text-xs text-slate-500">Checking account session...</div>
        ) : !user ? (
          <CustomerLoginGate
            title="Customer Login Required to Track Orders"
            description="Sign in or create an MBO customer account to fetch order details, live shipment tracking, and bills."
            nextPath="/track-order"
          />
        ) : (
          <>
            <form
              onSubmit={handleTrack}
              className="grid grid-cols-1 gap-4 rounded-2xl border border-slate-200 bg-[#F5F7FA] p-6 sm:grid-cols-3 sm:items-end"
            >
              <div>
                <label className="mb-1 block text-xs font-bold text-slate-700">Order ID *</label>
                <input
                  type="text"
                  required
                  value={orderIdInput}
                  onChange={(e) => setOrderIdInput(e.target.value)}
                  placeholder="e.g. MBO5870"
                  className="w-full rounded-lg border border-slate-300 bg-white px-3.5 py-2.5 text-sm font-semibold outline-none focus:border-[#0F172A]"
                />
              </div>
              <div>
                <label className="mb-1 block text-xs font-bold text-slate-700">Signed-In Email</label>
                <input
                  type="email"
                  readOnly
                  value={user.email}
                  className="w-full rounded-lg border border-slate-300 bg-slate-100 px-3.5 py-2.5 text-sm text-slate-600 outline-none"
                />
              </div>
              <button
                type="submit"
                disabled={loading}
                className="flex h-[42px] items-center justify-center gap-2 rounded-lg bg-[#111111] px-5 text-xs font-bold text-white hover:bg-[#1E3A8A]"
              >
                <PackageSearch className="h-4 w-4" />
                {loading ? "Checking..." : "Track Order"}
              </button>
            </form>

            {orders.length > 0 && (
              <div className="mt-4 flex flex-wrap items-center gap-2 text-xs">
                <span className="font-bold text-slate-500">Your Orders:</span>
                {orders.slice(0, 8).map((ord) => (
                  <button
                    key={ord.orderId}
                    type="button"
                    onClick={() => {
                      setOrderIdInput(ord.orderId);
                      setMatchedOrder(ord);
                      setNotFoundError("");
                    }}
                    className={`rounded-lg border px-2.5 py-1 font-mono font-bold transition ${
                      matchedOrder?.orderId === ord.orderId
                        ? "border-[#1E3A8A] bg-blue-50 text-[#1E3A8A]"
                        : "border-slate-200 bg-white text-slate-700 hover:bg-slate-100"
                    }`}
                  >
                    #{ord.orderId}
                  </button>
                ))}
              </div>
            )}

        {notFoundError && (
          <p className="mt-4 rounded-xl border border-red-200 bg-red-50 p-4 text-xs font-semibold text-[#DC2626]">
            {notFoundError}
          </p>
        )}

        {matchedOrder && (
          <div className="mt-8 rounded-2xl border border-slate-200 bg-white p-6 shadow-xs">
            <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-100 pb-4">
              <div>
                <span className="text-xs font-bold uppercase tracking-wider text-slate-400">
                  Order Reference
                </span>
                <h2 className="font-mono text-xl font-extrabold text-[#0F172A]">
                  #{matchedOrder.orderId}
                </h2>
              </div>
              <div className="flex flex-wrap items-center gap-2">
                <button
                  type="button"
                  disabled={loading}
                  onClick={async () => {
                    setLoading(true);
                    try {
                      const res = await fetch(
                        `/api/orders/track?orderId=${encodeURIComponent(matchedOrder.orderId)}&email=${encodeURIComponent(matchedOrder.email)}`,
                        { cache: "no-store" }
                      );
                      if (res.ok) {
                        const d = (await res.json()) as { order: OrderRecord };
                        setMatchedOrder(d.order);
                        showToast("Bill & status refreshed from server");
                      }
                    } finally {
                      setLoading(false);
                    }
                  }}
                  className="inline-flex items-center gap-1 rounded-full border border-slate-300 bg-white px-3 py-1 text-xs font-bold text-slate-700 hover:bg-slate-50"
                >
                  <RefreshCw className={`h-3 w-3 ${loading ? "animate-spin" : ""}`} />
                  Refresh
                </button>
                <span
                  className={`rounded-full px-3.5 py-1 text-xs font-extrabold ${getOrderStatusBadgeClass(
                    matchedOrder.status
                  )}`}
                >
                  {matchedOrder.status}
                </span>
              </div>
            </div>

            <div className="mt-5 grid grid-cols-1 gap-4 rounded-xl bg-[#F5F7FA] p-4 text-xs sm:grid-cols-3">
              <div>
                <span className="text-slate-500">Dispatch Schedule</span>
                <p className="mt-0.5 font-bold text-[#111111]">{matchedOrder.dispatchDate}</p>
              </div>
              <div>
                <span className="text-slate-500">Courier Partner</span>
                <p className="mt-0.5 font-bold text-[#111111]">{matchedOrder.courierPartner}</p>
              </div>
              <div>
                <span className="text-slate-500">AWB / Tracking Number</span>
                <p className="mt-0.5 font-mono font-extrabold text-[#1E3A8A]">
                  {matchedOrder.trackingNumber}
                </p>
              </div>
            </div>

            <div className="mt-5">
              <h3 className="text-xs font-bold uppercase tracking-wider text-slate-500">
                Shipment Contents
              </h3>
              <ul className="mt-2 divide-y divide-slate-100 text-sm">
                {matchedOrder.items.map((item, idx) => (
                  <li key={`${item.productId}-${idx}`} className="flex items-center justify-between py-2.5">
                    <div className="flex items-center gap-3">
                      <img
                        src={item.image}
                        alt={item.name}
                        className="h-12 w-9 rounded object-cover"
                      />
                      <div>
                        <p className="font-semibold text-[#111111]">
                          {item.name} × {item.quantity}
                        </p>
                        <p className="text-xs text-slate-500">
                          {item.variationLabel || item.unitLabel}
                        </p>
                      </div>
                    </div>
                    <span className="font-bold">{formatINR(item.price * item.quantity)}</span>
                  </li>
                ))}
              </ul>
            </div>

            <div className="mt-4 flex flex-wrap items-center justify-between gap-3 border-t border-slate-100 pt-4 text-xs">
              <div className="space-y-1">
                <span className="flex items-center gap-1.5 text-slate-600">
                  <Truck className="h-4 w-4 text-[#1E3A8A]" />
                  Delivering to {matchedOrder.city}, {matchedOrder.state} - {matchedOrder.pinCode} (Chargeable Shipping: {formatINR(matchedOrder.shippingFee)})
                </span>
                {Number(matchedOrder.codBalanceDue || 0) > 0 && (
                  <p className="font-semibold text-amber-700">
                    COD Advance Paid: {formatINR(Number(matchedOrder.advancePaid || 0))} · Cash Due on Delivery:{" "}
                    {formatINR(Number(matchedOrder.codBalanceDue))}
                  </p>
                )}
                {Number(matchedOrder.refundAmount || 0) > 0 && (
                  <p className="font-bold text-[#DC2626]">
                    Refund Credited: -{formatINR(Number(matchedOrder.refundAmount))} · Net Settled:{" "}
                    {formatINR(Math.max(0, matchedOrder.total - Number(matchedOrder.refundAmount)))}
                  </p>
                )}
              </div>
              <div className="flex flex-wrap items-center gap-2">
                <span className="mr-2 text-base font-extrabold text-[#111111]">
                  Total: {formatINR(matchedOrder.total)}
                </span>
                {(matchedOrder.status === "Pending" || matchedOrder.status === "Confirmed") && (
                  <button
                    type="button"
                    disabled={actionBusy}
                    onClick={() => handlePortalAction("cancel")}
                    className="inline-flex items-center gap-1 rounded-lg border border-red-200 bg-red-50 px-3 py-2 text-xs font-bold text-[#DC2626] hover:bg-red-100 disabled:opacity-50"
                  >
                    <XCircle className="h-3.5 w-3.5" />
                    Cancel Order
                  </button>
                )}
                {matchedOrder.status === "Shipped" && (
                  <button
                    type="button"
                    disabled={actionBusy}
                    onClick={() => handlePortalAction("confirm_delivered")}
                    className="inline-flex items-center gap-1 rounded-lg bg-[#16A34A] px-3 py-2 text-xs font-bold text-white hover:bg-[#15803D] disabled:opacity-50"
                  >
                    <CheckCircle2 className="h-3.5 w-3.5" />
                    Confirm Delivered
                  </button>
                )}
                {(matchedOrder.status === "Delivered" || matchedOrder.status === "Completed") && (
                  <button
                    type="button"
                    disabled={actionBusy}
                    onClick={() => handlePortalAction("request_refund")}
                    className="inline-flex items-center gap-1 rounded-lg border border-amber-300 bg-amber-50 px-3 py-2 text-xs font-bold text-amber-800 hover:bg-amber-100 disabled:opacity-50"
                  >
                    <RotateCcw className="h-3.5 w-3.5" />
                    Request Refund
                  </button>
                )}
                <button
                  type="button"
                  onClick={() => downloadOrderInvoicePdf(matchedOrder)}
                  className="inline-flex items-center gap-1.5 rounded-lg bg-[#111111] px-3.5 py-2 text-xs font-bold text-white transition hover:bg-[#1E3A8A]"
                >
                  <Download className="h-3.5 w-3.5" />
                  {getInvoiceButtonLabel(matchedOrder.status, matchedOrder.refundAmount)}
                </button>
              </div>
            </div>

            {matchedOrder.statusHistory && matchedOrder.statusHistory.length > 0 && (
              <div className="mt-4 border-t border-slate-100 pt-3">
                <h4 className="text-[11px] font-bold uppercase tracking-wider text-slate-400">
                  Live Status History
                </h4>
                <ul className="mt-1.5 space-y-1 text-xs text-slate-600">
                  {matchedOrder.statusHistory.slice(0, 6).map((h) => (
                    <li key={h.id} className="flex flex-wrap justify-between gap-2">
                      <span>
                        <strong>{h.toStatus}</strong> — {h.note} ({h.changedBy})
                      </span>
                      <span className="text-slate-400">
                        {new Date(h.createdAt).toLocaleString("en-IN")}
                      </span>
                    </li>
                  ))}
                </ul>
              </div>
            )}
          </div>
        )}
          </>
        )}
      </div>
    </div>
  );
}

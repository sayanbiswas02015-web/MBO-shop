"use client";

import React, { useEffect, useMemo, useState } from "react";
import { AlertOctagon } from "lucide-react";
import { formatINR } from "@/data/catalog";
import { AdminProduct, WastedStockRecord } from "@/types/store";

interface WastageRegisterPanelProps {
  products: AdminProduct[];
  wastedStock: WastedStockRecord[];
  isSuperAdmin: boolean;
  preselectedProductId?: string;
  onRefresh: () => Promise<void>;
  showToast: (msg: string) => void;
}

export default function WastageRegisterPanel({
  products,
  wastedStock,
  isSuperAdmin,
  preselectedProductId,
  onRefresh,
  showToast,
}: WastageRegisterPanelProps) {
  const [wasteProdId, setWasteProdId] = useState<string>(
    preselectedProductId || products[0]?.id || ""
  );
  const [wasteVarId, setWasteVarId] = useState<string>("");
  const [wasteQty, setWasteQty] = useState<string>("1");
  const [wasteReason, setWasteReason] = useState<string>("Fish Died / Tank Mortality");
  const [wasteDateTime, setWasteDateTime] = useState<string>("");
  const [savingWaste, setSavingWaste] = useState<boolean>(false);

  useEffect(() => {
    if (preselectedProductId) {
      setWasteProdId(preselectedProductId);
      setWasteVarId("");
    }
  }, [preselectedProductId]);

  const selectedWasteProduct = useMemo(
    () => products.find((p) => p.id === wasteProdId) || products[0],
    [products, wasteProdId]
  );

  const totalWastedLossAmount = useMemo(
    () => wastedStock.reduce((s, w) => s + w.totalLossAmount, 0),
    [wastedStock]
  );

  if (!isSuperAdmin) {
    return null;
  }

  const handleRegisterWastedStock = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedWasteProduct) return;
    setSavingWaste(true);
    try {
      const res = await fetch("/api/mbo-control/wasted-stock", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          productId: selectedWasteProduct.id,
          variationId: wasteVarId || null,
          quantity: Math.max(1, Number(wasteQty) || 1),
          reason: wasteReason,
          recordedAt: wasteDateTime ? new Date(wasteDateTime).toISOString() : undefined,
        }),
      });
      const json = (await res.json()) as { error?: string; record?: WastedStockRecord };
      if (!res.ok) {
        showToast(json.error || "Could not register wasted stock.");
        return;
      }
      showToast(
        `Registered ${json.record?.quantity || wasteQty} wasted unit(s) — Loss ${formatINR(
          json.record?.totalLossAmount || 0
        )} added to Loss count.`
      );
      setWasteQty("1");
      await onRefresh();
    } finally {
      setSavingWaste(false);
    }
  };

  return (
    <div className="rounded-2xl border-2 border-red-200 bg-white p-5">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-center gap-2.5">
          <div className="flex h-9 w-9 items-center justify-center rounded-xl bg-red-100 text-[#DC2626]">
            <AlertOctagon className="h-5 w-5" />
          </div>
          <div>
            <h2 className="font-[family-name:var(--font-outfit)] text-lg font-extrabold text-[#0F172A]">
              Wastage Register (Wasted Stock — Mortality &amp; Loss Impact)
            </h2>
            <p className="text-xs text-slate-500">
              Register dead fish or damaged livestock to deduct available inventory and record purchase-cost loss automatically.
            </p>
          </div>
        </div>
        <span className="rounded-full bg-red-100 px-3 py-1 text-xs font-extrabold text-[#DC2626]">
          Total Wasted Loss: {formatINR(totalWastedLossAmount)}
        </span>
      </div>

      <form
        onSubmit={handleRegisterWastedStock}
        className="mt-4 grid grid-cols-1 gap-3 rounded-xl border border-red-100 bg-red-50/40 p-4 sm:grid-cols-2 lg:grid-cols-5 sm:items-end"
      >
        <div>
          <label className="mb-1 block text-xs font-bold text-slate-700">Product *</label>
          <select
            value={selectedWasteProduct?.id || ""}
            onChange={(e) => {
              setWasteProdId(e.target.value);
              setWasteVarId("");
            }}
            className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-xs font-semibold"
          >
            {products.map((p) => (
              <option key={p.id} value={p.id}>
                {p.name} (Stock: {p.stock})
              </option>
            ))}
          </select>
        </div>

        {selectedWasteProduct?.variations && selectedWasteProduct.variations.length > 0 && (
          <div>
            <label className="mb-1 block text-xs font-bold text-slate-700">Size Variation</label>
            <select
              value={wasteVarId}
              onChange={(e) => setWasteVarId(e.target.value)}
              className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-xs font-semibold"
            >
              <option value="">Base / General Stock</option>
              {selectedWasteProduct.variations.map((v) => (
                <option key={v.id} value={v.id}>
                  {v.label} (Stock: {v.stock})
                </option>
              ))}
            </select>
          </div>
        )}

        <div>
          <label className="mb-1 block text-xs font-bold text-slate-700">Wasted Qty *</label>
          <input
            type="number"
            min={1}
            required
            value={wasteQty}
            onChange={(e) => setWasteQty(e.target.value)}
            className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-xs font-bold"
          />
        </div>

        <div>
          <label className="mb-1 block text-xs font-bold text-slate-700">Reason *</label>
          <input
            type="text"
            required
            value={wasteReason}
            onChange={(e) => setWasteReason(e.target.value)}
            placeholder="Fish Died / Mortality"
            className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-xs"
          />
        </div>

        <div>
          <label className="mb-1 block text-xs font-bold text-slate-700">Date &amp; Time</label>
          <input
            type="datetime-local"
            value={wasteDateTime}
            onChange={(e) => setWasteDateTime(e.target.value)}
            className="w-full rounded-lg border border-slate-300 bg-white px-2.5 py-2 text-xs"
          />
        </div>

        <button
          type="submit"
          disabled={savingWaste}
          className="rounded-lg bg-[#DC2626] px-4 py-2 text-xs font-extrabold text-white hover:bg-red-700 disabled:opacity-50 sm:col-span-2 lg:col-span-1"
        >
          {savingWaste ? "Saving..." : "Register Wasted Stock"}
        </button>
      </form>

      {wastedStock.length > 0 && (
        <div className="mt-4 overflow-x-auto">
          <table className="w-full min-w-[680px] text-left text-xs">
            <thead className="border-b border-slate-200 bg-[#F5F7FA] uppercase text-slate-500">
              <tr>
                <th className="px-3 py-2">Date &amp; Time</th>
                <th className="px-3 py-2">Product / Size</th>
                <th className="px-3 py-2 text-right">Wasted Qty</th>
                <th className="px-3 py-2 text-right">Unit Cost</th>
                <th className="px-3 py-2 text-right">Total Loss</th>
                <th className="px-3 py-2">Reason &amp; Recorded By</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {wastedStock.slice(0, 20).map((w) => (
                <tr key={w.id} className="bg-red-50/20">
                  <td className="whitespace-nowrap px-3 py-2.5 text-slate-600">
                    {new Date(w.recordedAt).toLocaleString("en-IN")}
                  </td>
                  <td className="px-3 py-2.5 font-bold text-[#111111]">
                    {w.productName}
                    {w.variationLabel ? ` (${w.variationLabel})` : ""}
                  </td>
                  <td className="px-3 py-2.5 text-right font-extrabold text-[#DC2626]">
                    -{w.quantity}
                  </td>
                  <td className="px-3 py-2.5 text-right text-slate-600">
                    {formatINR(w.unitPurchaseCost)}
                  </td>
                  <td className="px-3 py-2.5 text-right font-extrabold text-[#DC2626]">
                    -{formatINR(w.totalLossAmount)}
                  </td>
                  <td className="px-3 py-2.5 text-slate-600">
                    {w.reason} · <strong>{w.recordedBy}</strong>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </div>
  );
}

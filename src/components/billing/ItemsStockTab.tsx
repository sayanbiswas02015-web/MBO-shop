"use client";

import React, { useMemo, useState } from "react";
import {
  AlertTriangle,
  Barcode,
  Edit3,
  PackagePlus,
  Plus,
  Search,
  SlidersHorizontal,
  X,
} from "lucide-react";
import { formatMoney } from "@/lib/billing/printAndPdf";
import { BillingItem, StockMovement, TaxType } from "@/types/billing";

interface ItemsStockTabProps {
  items: BillingItem[];
  movements: StockMovement[];
  onRefresh: () => Promise<void>;
  onPrintBarcodes: (selectedItems: BillingItem[]) => void;
  showToast: (msg: string) => void;
}

const EMPTY_FORM = {
  name: "",
  sku: "",
  barcode: "",
  hsnSac: "",
  category: "General",
  baseUnit: "PCS",
  secondaryUnit: "",
  conversionFactor: "1",
  salePrice: "0",
  secondarySalePrice: "",
  taxType: "EXCLUSIVE" as TaxType,
  gstRate: 0 as 0 | 5 | 12 | 18 | 28,
  trackStock: true,
  stockQty: "0",
  lowStockThreshold: "5",
  batchNo: "",
  expiryDate: "",
};

export default function ItemsStockTab({
  items,
  movements,
  onRefresh,
  onPrintBarcodes,
  showToast,
}: ItemsStockTabProps) {
  const [search, setSearch] = useState("");
  const [catFilter, setCatFilter] = useState("all");
  const [modalOpen, setModalOpen] = useState(false);
  const [editingItem, setEditingItem] = useState<BillingItem | null>(null);
  const [form, setForm] = useState(EMPTY_FORM);
  const [saving, setSaving] = useState(false);

  const [adjustItem, setAdjustItem] = useState<BillingItem | null>(null);
  const [adjType, setAdjType] = useState<"add" | "reduce">("add");
  const [adjQty, setAdjQty] = useState("1");
  const [adjNote, setAdjNote] = useState("Physical Counter Restock");
  const [adjSaving, setAdjSaving] = useState(false);

  const categories = useMemo(
    () => Array.from(new Set(items.map((i) => i.category).filter(Boolean))).sort(),
    [items]
  );

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    return items.filter((it) => {
      if (catFilter !== "all" && it.category !== catFilter) return false;
      if (!q) return true;
      return (
        it.name.toLowerCase().includes(q) ||
        it.sku.toLowerCase().includes(q) ||
        it.barcode.toLowerCase().includes(q) ||
        it.hsnSac.toLowerCase().includes(q)
      );
    });
  }, [items, search, catFilter]);

  const openCreateModal = () => {
    setEditingItem(null);
    setForm(EMPTY_FORM);
    setModalOpen(true);
  };

  const openEditModal = (it: BillingItem) => {
    setEditingItem(it);
    setForm({
      name: it.name,
      sku: it.sku,
      barcode: it.barcode,
      hsnSac: it.hsnSac,
      category: it.category,
      baseUnit: it.baseUnit,
      secondaryUnit: it.secondaryUnit || "",
      conversionFactor: String(it.conversionFactor || 1),
      salePrice: String(it.salePrice),
      secondarySalePrice:
        it.secondarySalePrice !== null ? String(it.secondarySalePrice) : "",
      taxType: it.taxType,
      gstRate: it.gstRate,
      trackStock: it.trackStock,
      stockQty: String(it.stockQty),
      lowStockThreshold: String(it.lowStockThreshold),
      batchNo: it.batchNo || "",
      expiryDate: it.expiryDate || "",
    });
    setModalOpen(true);
  };

  const handleSaveItem = async (e: React.FormEvent) => {
    e.preventDefault();
    setSaving(true);
    try {
      const payload = {
        name: form.name,
        sku: form.sku,
        barcode: form.barcode,
        hsnSac: form.hsnSac,
        category: form.category,
        baseUnit: form.baseUnit,
        secondaryUnit: form.secondaryUnit.trim() || null,
        conversionFactor: Math.max(0.0001, Number(form.conversionFactor) || 1),
        salePrice: Number(form.salePrice) || 0,
        secondarySalePrice: form.secondarySalePrice.trim()
          ? Number(form.secondarySalePrice)
          : null,
        taxType: form.taxType,
        gstRate: Number(form.gstRate) as 0 | 5 | 12 | 18 | 28,
        trackStock: form.trackStock,
        stockQty: editingItem ? undefined : Number(form.stockQty) || 0,
        lowStockThreshold: Number(form.lowStockThreshold) || 0,
        batchNo: form.batchNo.trim() || null,
        expiryDate: form.expiryDate.trim() || null,
      };
      const res = await fetch(
        editingItem ? `/api/billing/items/${editingItem.id}` : "/api/billing/items",
        {
          method: editingItem ? "PUT" : "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify(payload),
        }
      );
      const json = (await res.json()) as { error?: string };
      if (!res.ok) {
        showToast(json.error || "Could not save item.");
        return;
      }
      showToast(editingItem ? "Item updated!" : "New item created!");
      setModalOpen(false);
      await onRefresh();
    } finally {
      setSaving(false);
    }
  };

  const handleAdjustStock = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!adjustItem) return;
    const rawQty = Math.abs(Number(adjQty) || 0);
    if (rawQty <= 0) {
      showToast("Enter a positive quantity.");
      return;
    }
    const delta = adjType === "add" ? rawQty : -rawQty;
    setAdjSaving(true);
    try {
      const res = await fetch(`/api/billing/items/${adjustItem.id}/adjust-stock`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ qtyDelta: delta, note: adjNote }),
      });
      const json = (await res.json()) as { error?: string };
      if (!res.ok) {
        showToast(json.error || "Stock adjustment failed.");
        return;
      }
      showToast(`Stock updated for ${adjustItem.name}!`);
      setAdjustItem(null);
      await onRefresh();
    } finally {
      setAdjSaving(false);
    }
  };

  return (
    <div className="space-y-6">
      {/* Header & Toolbar */}
      <div className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-slate-200 bg-white p-4 shadow-xs">
        <div className="flex flex-wrap items-center gap-2.5">
          <div className="relative">
            <Search className="pointer-events-none absolute left-3 top-2.5 h-4 w-4 text-slate-400" />
            <input
              type="text"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Search name, SKU, barcode, HSN..."
              className="h-9 w-64 rounded-lg border border-slate-300 pl-9 pr-3 text-xs outline-hidden focus:border-[#1E3A8A]"
            />
          </div>
          <select
            value={catFilter}
            onChange={(e) => setCatFilter(e.target.value)}
            className="h-9 rounded-lg border border-slate-300 bg-white px-3 text-xs font-bold text-[#0F172A]"
          >
            <option value="all">All Categories ({items.length})</option>
            {categories.map((c) => (
              <option key={c} value={c}>
                {c}
              </option>
            ))}
          </select>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            disabled={filtered.length === 0}
            onClick={() => onPrintBarcodes(filtered)}
            className="inline-flex items-center gap-1.5 rounded-xl border border-slate-300 bg-white px-3.5 py-2 text-xs font-bold text-[#0F172A] hover:border-[#1E3A8A]"
          >
            <Barcode className="h-4 w-4" />
            Print Barcode Stickers ({filtered.length})
          </button>
          <button
            type="button"
            onClick={openCreateModal}
            className="inline-flex items-center gap-1.5 rounded-xl bg-[#0F172A] px-4 py-2 text-xs font-extrabold text-white hover:bg-[#1E3A8A]"
          >
            <Plus className="h-4 w-4" />
            Add Billing Item
          </button>
        </div>
      </div>

      {/* Items Stock Table */}
      <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-xs">
        <div className="overflow-x-auto">
          <table className="w-full min-w-[820px] text-left text-xs tabular-nums">
            <thead className="border-b border-slate-200 bg-[#F8FAFC] uppercase text-slate-500">
              <tr>
                <th className="px-3 py-2.5">Item / Category</th>
                <th className="px-3 py-2.5">SKU / Barcode</th>
                <th className="px-3 py-2.5">HSN &amp; GST</th>
                <th className="px-3 py-2.5">Units</th>
                <th className="px-3 py-2.5 text-right">Sale Rate</th>
                <th className="px-3 py-2.5 text-right">Live Stock</th>
                <th className="px-3 py-2.5 text-right">Actions</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {filtered.map((it) => {
                const isOut = it.trackStock && it.stockQty <= 0;
                const isLow =
                  it.trackStock && !isOut && it.stockQty <= it.lowStockThreshold;
                return (
                  <tr key={it.id} className="hover:bg-slate-50">
                    <td className="px-3 py-3">
                      <div className="font-extrabold text-[#0F172A]">{it.name}</div>
                      <div className="text-[11px] text-slate-500">
                        {it.category}
                        {it.batchNo ? ` · Batch: ${it.batchNo}` : ""}
                      </div>
                    </td>
                    <td className="px-3 py-3">
                      <div className="font-mono font-bold text-slate-800">{it.sku}</div>
                      <div className="font-mono text-[11px] text-slate-500">{it.barcode}</div>
                    </td>
                    <td className="px-3 py-3">
                      <div>HSN: {it.hsnSac || "-"}</div>
                      <div className="text-[11px] text-slate-500">
                        GST {it.gstRate}% ({it.taxType})
                      </div>
                    </td>
                    <td className="px-3 py-3">
                      <span className="font-bold">{it.baseUnit}</span>
                      {it.secondaryUnit && (
                        <div className="text-[11px] text-[#1E3A8A]">
                          1 {it.secondaryUnit} = {it.conversionFactor} {it.baseUnit}
                        </div>
                      )}
                    </td>
                    <td className="px-3 py-3 text-right">
                      <div className="font-extrabold text-[#0F172A]">
                        {formatMoney(it.salePrice)}/{it.baseUnit}
                      </div>
                      {it.secondaryUnit && (
                        <div className="text-[11px] text-slate-500">
                          {formatMoney(
                            it.secondarySalePrice ?? it.salePrice * it.conversionFactor
                          )}
                          /{it.secondaryUnit}
                        </div>
                      )}
                    </td>
                    <td className="px-3 py-3 text-right">
                      {it.trackStock ? (
                        <div className="inline-flex flex-col items-end">
                          <span className="text-sm font-extrabold text-[#0F172A]">
                            {it.stockQty} {it.baseUnit}
                          </span>
                          {isOut ? (
                            <span className="mt-0.5 rounded bg-red-600 px-1.5 py-0.5 text-[10px] font-extrabold text-white">
                              OUT OF STOCK
                            </span>
                          ) : isLow ? (
                            <span className="mt-0.5 inline-flex items-center gap-0.5 rounded bg-amber-100 px-1.5 py-0.5 text-[10px] font-extrabold text-amber-800">
                              <AlertTriangle className="h-3 w-3" /> LOW STOCK
                            </span>
                          ) : (
                            <span className="text-[10px] font-bold text-[#16A34A]">IN STOCK</span>
                          )}
                        </div>
                      ) : (
                        <span className="rounded bg-slate-100 px-2 py-0.5 text-[10px] font-bold text-slate-600">
                          SERVICE
                        </span>
                      )}
                    </td>
                    <td className="px-3 py-3 text-right">
                      <div className="inline-flex items-center gap-1.5">
                        {it.trackStock && (
                          <button
                            type="button"
                            onClick={() => {
                              setAdjustItem(it);
                              setAdjType("add");
                              setAdjQty("1");
                              setAdjNote("Quick Stock Adjustment");
                            }}
                            className="inline-flex items-center gap-1 rounded-lg border border-slate-300 bg-white px-2.5 py-1.5 text-[11px] font-bold text-[#0F172A] hover:border-[#1E3A8A]"
                          >
                            <SlidersHorizontal className="h-3 w-3" />
                            +/- Stock
                          </button>
                        )}
                        <button
                          type="button"
                          onClick={() => openEditModal(it)}
                          className="inline-flex items-center gap-1 rounded-lg bg-[#0F172A] px-2.5 py-1.5 text-[11px] font-bold text-white hover:bg-[#1E3A8A]"
                        >
                          <Edit3 className="h-3 w-3" />
                          Edit
                        </button>
                        <button
                          type="button"
                          onClick={() => onPrintBarcodes([it])}
                          title="Print Barcode Sticker"
                          className="rounded-lg border border-slate-300 bg-white p-1.5 text-slate-700 hover:border-[#1E3A8A]"
                        >
                          <Barcode className="h-3.5 w-3.5" />
                        </button>
                      </div>
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      </div>

      {/* Recent Stock Audit Log */}
      <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-xs">
        <h3 className="font-[family-name:var(--font-outfit)] text-base font-extrabold text-[#0F172A]">
          Recent Stock Movements Audit Log ({movements.length})
        </h3>
        <div className="mt-3 max-h-72 overflow-y-auto">
          <table className="w-full text-left text-xs tabular-nums">
            <thead className="border-b border-slate-200 bg-[#F8FAFC] uppercase text-slate-500">
              <tr>
                <th className="px-3 py-2">Date</th>
                <th className="px-3 py-2">Item</th>
                <th className="px-3 py-2">Type</th>
                <th className="px-3 py-2 text-right">Delta (Base Unit)</th>
                <th className="px-3 py-2 text-right">Balance After</th>
                <th className="px-3 py-2">Note</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {movements.map((m) => (
                <tr key={m.id}>
                  <td className="whitespace-nowrap px-3 py-2 text-slate-500">
                    {new Date(m.createdAt).toLocaleString("en-IN")}
                  </td>
                  <td className="px-3 py-2 font-bold text-[#0F172A]">{m.itemName || m.itemId}</td>
                  <td className="px-3 py-2">
                    <span className="rounded bg-slate-100 px-2 py-0.5 text-[10px] font-bold text-slate-700">
                      {m.movementType}
                    </span>
                  </td>
                  <td
                    className={`px-3 py-2 text-right font-extrabold ${
                      m.qtyDelta >= 0 ? "text-[#16A34A]" : "text-[#DC2626]"
                    }`}
                  >
                    {m.qtyDelta >= 0 ? `+${m.qtyDelta}` : m.qtyDelta}
                  </td>
                  <td className="px-3 py-2 text-right font-bold">{m.balanceAfter}</td>
                  <td className="px-3 py-2 text-slate-600">{m.note}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>

      {/* Add / Edit Item Modal */}
      {modalOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/55 p-4 backdrop-blur-xs">
          <form
            onSubmit={handleSaveItem}
            className="max-h-[92vh] w-full max-w-2xl overflow-y-auto rounded-2xl border border-slate-200 bg-white p-5 shadow-2xl sm:p-6"
          >
            <div className="flex items-center justify-between border-b border-slate-200 pb-3">
              <h3 className="flex items-center gap-2 font-[family-name:var(--font-outfit)] text-lg font-extrabold text-[#0F172A]">
                <PackagePlus className="h-5 w-5 text-[#1E3A8A]" />
                {editingItem ? `Edit Item: ${editingItem.name}` : "Add New Billing Item"}
              </h3>
              <button
                type="button"
                onClick={() => setModalOpen(false)}
                className="rounded-lg p-1 text-slate-400 hover:bg-slate-100"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            <div className="mt-4 grid grid-cols-1 gap-3 text-xs sm:grid-cols-2">
              <div className="sm:col-span-2">
                <label className="mb-1 block font-bold text-slate-700">Item / Service Name *</label>
                <input
                  type="text"
                  required
                  value={form.name}
                  onChange={(e) => setForm({ ...form, name: e.target.value })}
                  className="h-9 w-full rounded-lg border border-slate-300 px-3 text-sm font-semibold"
                />
              </div>
              <div>
                <label className="mb-1 block font-bold text-slate-700">SKU Code</label>
                <input
                  type="text"
                  value={form.sku}
                  onChange={(e) => setForm({ ...form, sku: e.target.value })}
                  placeholder="Auto-generated if blank"
                  className="h-9 w-full rounded-lg border border-slate-300 px-3 font-mono"
                />
              </div>
              <div>
                <label className="mb-1 block font-bold text-slate-700">Barcode</label>
                <input
                  type="text"
                  value={form.barcode}
                  onChange={(e) => setForm({ ...form, barcode: e.target.value })}
                  placeholder="Auto-generated if blank"
                  className="h-9 w-full rounded-lg border border-slate-300 px-3 font-mono"
                />
              </div>
              <div>
                <label className="mb-1 block font-bold text-slate-700">HSN / SAC</label>
                <input
                  type="text"
                  value={form.hsnSac}
                  onChange={(e) => setForm({ ...form, hsnSac: e.target.value })}
                  placeholder="e.g., 0301 or 2309"
                  className="h-9 w-full rounded-lg border border-slate-300 px-3 font-mono"
                />
              </div>
              <div>
                <label className="mb-1 block font-bold text-slate-700">Category</label>
                <input
                  type="text"
                  value={form.category}
                  onChange={(e) => setForm({ ...form, category: e.target.value })}
                  className="h-9 w-full rounded-lg border border-slate-300 px-3"
                />
              </div>

              <div>
                <label className="mb-1 block font-bold text-slate-700">Base Unit *</label>
                <input
                  type="text"
                  required
                  value={form.baseUnit}
                  onChange={(e) => setForm({ ...form, baseUnit: e.target.value.toUpperCase() })}
                  placeholder="PCS / KG / LTR / PAIR"
                  className="h-9 w-full rounded-lg border border-slate-300 px-3 font-bold uppercase"
                />
              </div>
              <div>
                <label className="mb-1 block font-bold text-slate-700">
                  Secondary Unit (Optional)
                </label>
                <input
                  type="text"
                  value={form.secondaryUnit}
                  onChange={(e) =>
                    setForm({ ...form, secondaryUnit: e.target.value.toUpperCase() })
                  }
                  placeholder="e.g., BOX / PACK"
                  className="h-9 w-full rounded-lg border border-slate-300 px-3 font-bold uppercase"
                />
              </div>

              <div>
                <label className="mb-1 block font-bold text-slate-700">
                  Conversion Factor (1 Sec Unit = ? Base Unit)
                </label>
                <input
                  type="number"
                  step="any"
                  min={0.01}
                  value={form.conversionFactor}
                  onChange={(e) => setForm({ ...form, conversionFactor: e.target.value })}
                  className="h-9 w-full rounded-lg border border-slate-300 px-3 font-bold"
                />
              </div>
              <div>
                <label className="mb-1 block font-bold text-slate-700">
                  Sale Price (per Base Unit ₹) *
                </label>
                <input
                  type="number"
                  step="any"
                  min={0}
                  required
                  value={form.salePrice}
                  onChange={(e) => setForm({ ...form, salePrice: e.target.value })}
                  className="h-9 w-full rounded-lg border border-slate-300 px-3 font-bold"
                />
              </div>

              <div>
                <label className="mb-1 block font-bold text-slate-700">
                  Secondary Unit Price Override (Optional)
                </label>
                <input
                  type="number"
                  step="any"
                  min={0}
                  value={form.secondarySalePrice}
                  onChange={(e) => setForm({ ...form, secondarySalePrice: e.target.value })}
                  placeholder="Defaults to SalePrice × Factor"
                  className="h-9 w-full rounded-lg border border-slate-300 px-3"
                />
              </div>
              <div className="grid grid-cols-2 gap-2">
                <div>
                  <label className="mb-1 block font-bold text-slate-700">Tax Type</label>
                  <select
                    value={form.taxType}
                    onChange={(e) =>
                      setForm({ ...form, taxType: e.target.value as TaxType })
                    }
                    className="h-9 w-full rounded-lg border border-slate-300 bg-white px-2 font-bold"
                  >
                    <option value="EXCLUSIVE">Exclusive</option>
                    <option value="INCLUSIVE">Inclusive</option>
                  </select>
                </div>
                <div>
                  <label className="mb-1 block font-bold text-slate-700">GST %</label>
                  <select
                    value={form.gstRate}
                    onChange={(e) =>
                      setForm({
                        ...form,
                        gstRate: Number(e.target.value) as 0 | 5 | 12 | 18 | 28,
                      })
                    }
                    className="h-9 w-full rounded-lg border border-slate-300 bg-white px-2 font-bold"
                  >
                    {[0, 5, 12, 18, 28].map((r) => (
                      <option key={r} value={r}>
                        {r}%
                      </option>
                    ))}
                  </select>
                </div>
              </div>

              {!editingItem && (
                <div>
                  <label className="mb-1 block font-bold text-slate-700">
                    Opening Stock ({form.baseUnit || "PCS"})
                  </label>
                  <input
                    type="number"
                    step="any"
                    value={form.stockQty}
                    onChange={(e) => setForm({ ...form, stockQty: e.target.value })}
                    className="h-9 w-full rounded-lg border border-slate-300 px-3 font-bold"
                  />
                </div>
              )}
              <div>
                <label className="mb-1 block font-bold text-slate-700">Low Stock Alert Threshold</label>
                <input
                  type="number"
                  min={0}
                  value={form.lowStockThreshold}
                  onChange={(e) => setForm({ ...form, lowStockThreshold: e.target.value })}
                  className="h-9 w-full rounded-lg border border-slate-300 px-3"
                />
              </div>

              <div>
                <label className="mb-1 block font-bold text-slate-700">Batch No (Optional)</label>
                <input
                  type="text"
                  value={form.batchNo}
                  onChange={(e) => setForm({ ...form, batchNo: e.target.value })}
                  className="h-9 w-full rounded-lg border border-slate-300 px-3"
                />
              </div>
              <div className="flex items-center pt-5">
                <label className="flex items-center gap-2 font-bold text-slate-800">
                  <input
                    type="checkbox"
                    checked={form.trackStock}
                    onChange={(e) => setForm({ ...form, trackStock: e.target.checked })}
                  />
                  Track Inventory Stock (Uncheck for Services / Delivery Fees)
                </label>
              </div>
            </div>

            <div className="mt-5 flex justify-end gap-2 border-t border-slate-200 pt-3">
              <button
                type="button"
                onClick={() => setModalOpen(false)}
                className="rounded-xl border border-slate-300 px-4 py-2 text-xs font-bold text-slate-700"
              >
                Cancel
              </button>
              <button
                type="submit"
                disabled={saving}
                className="rounded-xl bg-[#0F172A] px-5 py-2 text-xs font-extrabold text-white hover:bg-[#1E3A8A] disabled:opacity-50"
              >
                {saving ? "Saving..." : editingItem ? "Update Item" : "Create Item"}
              </button>
            </div>
          </form>
        </div>
      )}

      {/* Quick +/- Stock Adjustment Modal */}
      {adjustItem && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/55 p-4 backdrop-blur-xs">
          <form
            onSubmit={handleAdjustStock}
            className="w-full max-w-md space-y-4 rounded-2xl border border-slate-200 bg-white p-5 shadow-2xl"
          >
            <div className="flex items-center justify-between border-b border-slate-200 pb-3">
              <h3 className="font-[family-name:var(--font-outfit)] text-base font-extrabold text-[#0F172A]">
                Adjust Stock: {adjustItem.name}
              </h3>
              <button
                type="button"
                onClick={() => setAdjustItem(null)}
                className="rounded-lg p-1 text-slate-400 hover:bg-slate-100"
              >
                <X className="h-4 w-4" />
              </button>
            </div>
            <div className="rounded-xl bg-[#F8FAFC] p-3 text-xs">
              Current Stock:{" "}
              <strong className="text-[#0F172A]">
                {adjustItem.stockQty} {adjustItem.baseUnit}
              </strong>
            </div>
            <div className="grid grid-cols-2 gap-2 text-xs">
              <button
                type="button"
                onClick={() => setAdjType("add")}
                className={`rounded-xl border py-2 font-bold ${
                  adjType === "add"
                    ? "border-[#16A34A] bg-emerald-50 text-[#16A34A]"
                    : "border-slate-200 text-slate-600"
                }`}
              >
                + Add Stock
              </button>
              <button
                type="button"
                onClick={() => setAdjType("reduce")}
                className={`rounded-xl border py-2 font-bold ${
                  adjType === "reduce"
                    ? "border-[#DC2626] bg-red-50 text-[#DC2626]"
                    : "border-slate-200 text-slate-600"
                }`}
              >
                - Reduce Stock
              </button>
            </div>
            <div className="text-xs">
              <label className="mb-1 block font-bold text-slate-700">
                Quantity ({adjustItem.baseUnit})
              </label>
              <input
                type="number"
                step="any"
                min={0.01}
                required
                value={adjQty}
                onChange={(e) => setAdjQty(e.target.value)}
                className="h-9 w-full rounded-lg border border-slate-300 px-3 font-bold"
              />
            </div>
            <div className="text-xs">
              <label className="mb-1 block font-bold text-slate-700">Note / Reason</label>
              <input
                type="text"
                required
                value={adjNote}
                onChange={(e) => setAdjNote(e.target.value)}
                className="h-9 w-full rounded-lg border border-slate-300 px-3"
              />
            </div>
            <div className="flex justify-end gap-2 pt-2">
              <button
                type="button"
                onClick={() => setAdjustItem(null)}
                className="rounded-xl border border-slate-300 px-4 py-2 text-xs font-bold"
              >
                Cancel
              </button>
              <button
                type="submit"
                disabled={adjSaving}
                className="rounded-xl bg-[#0F172A] px-5 py-2 text-xs font-extrabold text-white hover:bg-[#1E3A8A]"
              >
                {adjSaving ? "Saving..." : "Apply Stock Change"}
              </button>
            </div>
          </form>
        </div>
      )}
    </div>
  );
}

"use client";

import React, { useEffect, useState } from "react";
import { CheckCircle2, QrCode, Save } from "lucide-react";
import { INDIAN_STATES_SHIPPING } from "@/data/shipping";
import { generateUpiQrDataUrl } from "@/lib/billing/printAndPdf";
import { BillingStoreSettings } from "@/types/billing";

interface StoreSettingsTabProps {
  settings: BillingStoreSettings;
  onSaved: (updated: BillingStoreSettings) => void;
  showToast: (msg: string) => void;
}

export default function StoreSettingsTab({
  settings,
  onSaved,
  showToast,
}: StoreSettingsTabProps) {
  const [form, setForm] = useState<BillingStoreSettings>(settings);
  const [saving, setSaving] = useState(false);
  const [qrPreview, setQrPreview] = useState<string | null>(null);

  useEffect(() => {
    setForm(settings);
  }, [settings]);

  useEffect(() => {
    let active = true;
    if (!form.upiVpa?.trim()) {
      setQrPreview(null);
      return;
    }
    generateUpiQrDataUrl(
      form.upiVpa,
      form.upiMerchantName || form.businessName,
      100,
      "Sample Payment"
    ).then((url) => {
      if (active) setQrPreview(url);
    });
    return () => {
      active = false;
    };
  }, [form.upiVpa, form.upiMerchantName, form.businessName]);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setSaving(true);
    try {
      const res = await fetch("/api/billing/settings", {
        method: "PUT",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(form),
      });
      const json = (await res.json()) as { settings?: BillingStoreSettings; error?: string };
      if (!res.ok || !json.settings) {
        showToast(json.error || "Could not save billing settings.");
        return;
      }
      onSaved(json.settings);
      showToast("Store & Invoice settings updated!");
    } finally {
      setSaving(false);
    }
  };

  return (
    <form onSubmit={handleSubmit} className="space-y-6">
      <div className="grid grid-cols-1 gap-6 lg:grid-cols-12">
        {/* Left: Business Identity & Place of Supply */}
        <div className="space-y-4 rounded-2xl border border-slate-200 bg-white p-5 shadow-xs lg:col-span-7">
          <h2 className="font-[family-name:var(--font-outfit)] text-lg font-extrabold text-[#0F172A]">
            Business Identity &amp; Tax Profile
          </h2>

          <div className="grid grid-cols-1 gap-3 text-xs sm:grid-cols-2">
            <div className="sm:col-span-2">
              <label className="mb-1 block font-bold text-slate-700">Store / Company Name</label>
              <input
                type="text"
                required
                value={form.businessName}
                onChange={(e) => setForm({ ...form, businessName: e.target.value })}
                className="h-9 w-full rounded-lg border border-slate-300 px-3 text-sm font-semibold"
              />
            </div>

            <div className="sm:col-span-2">
              <label className="mb-1 block font-bold text-slate-700">Tagline (Optional)</label>
              <input
                type="text"
                value={form.tagline}
                onChange={(e) => setForm({ ...form, tagline: e.target.value })}
                className="h-9 w-full rounded-lg border border-slate-300 px-3"
              />
            </div>

            <div className="sm:col-span-2">
              <label className="mb-1 block font-bold text-slate-700">Street Address</label>
              <input
                type="text"
                value={form.address}
                onChange={(e) => setForm({ ...form, address: e.target.value })}
                className="h-9 w-full rounded-lg border border-slate-300 px-3"
              />
            </div>

            <div>
              <label className="mb-1 block font-bold text-slate-700">City</label>
              <input
                type="text"
                value={form.city}
                onChange={(e) => setForm({ ...form, city: e.target.value })}
                className="h-9 w-full rounded-lg border border-slate-300 px-3"
              />
            </div>

            <div>
              <label className="mb-1 block font-bold text-slate-700">
                Home State (Origin for Place of Supply)
              </label>
              <select
                value={form.state}
                onChange={(e) => setForm({ ...form, state: e.target.value })}
                className="h-9 w-full rounded-lg border border-slate-300 bg-white px-3 font-semibold"
              >
                {INDIAN_STATES_SHIPPING.map((s) => (
                  <option key={s.code} value={s.name}>
                    {s.name}
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label className="mb-1 block font-bold text-slate-700">PIN Code</label>
              <input
                type="text"
                value={form.pinCode}
                onChange={(e) => setForm({ ...form, pinCode: e.target.value })}
                className="h-9 w-full rounded-lg border border-slate-300 px-3"
              />
            </div>

            <div>
              <label className="mb-1 block font-bold text-slate-700">Phone / WhatsApp</label>
              <input
                type="text"
                value={form.phone}
                onChange={(e) => setForm({ ...form, phone: e.target.value })}
                className="h-9 w-full rounded-lg border border-slate-300 px-3"
              />
            </div>

            <div>
              <label className="mb-1 block font-bold text-slate-700">Email</label>
              <input
                type="email"
                value={form.email}
                onChange={(e) => setForm({ ...form, email: e.target.value })}
                className="h-9 w-full rounded-lg border border-slate-300 px-3"
              />
            </div>

            <div>
              <label className="mb-1 block font-bold text-slate-700">
                GSTIN (Leave blank for Non-GST)
              </label>
              <input
                type="text"
                value={form.gstin}
                onChange={(e) => setForm({ ...form, gstin: e.target.value.toUpperCase() })}
                placeholder="e.g., 19ABCDE1234F1Z5"
                className="h-9 w-full rounded-lg border border-slate-300 px-3 font-mono uppercase"
              />
            </div>
          </div>

          <div className="pt-2">
            <label className="mb-1 block text-xs font-bold text-slate-700">
              Default Invoice Terms &amp; Conditions
            </label>
            <textarea
              rows={3}
              value={form.termsAndConditions}
              onChange={(e) => setForm({ ...form, termsAndConditions: e.target.value })}
              className="w-full rounded-lg border border-slate-300 p-3 text-xs"
            />
          </div>
        </div>

        {/* Right: UPI QR, Billing Defaults & Sequences */}
        <div className="space-y-4 lg:col-span-5">
          {/* Dynamic UPI QR Config */}
          <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-xs">
            <h3 className="flex items-center gap-2 font-[family-name:var(--font-outfit)] text-base font-extrabold text-[#0F172A]">
              <QrCode className="h-4 w-4 text-[#1E3A8A]" />
              Dynamic UPI Payment QR Settings
            </h3>
            <div className="mt-3 flex flex-wrap items-center gap-4">
              <div className="flex-1 space-y-2.5 text-xs">
                <div>
                  <label className="mb-1 block font-bold text-slate-700">UPI VPA / ID</label>
                  <input
                    type="text"
                    value={form.upiVpa}
                    onChange={(e) => setForm({ ...form, upiVpa: e.target.value })}
                    className="h-9 w-full rounded-lg border border-slate-300 px-3 font-mono"
                  />
                </div>
                <div>
                  <label className="mb-1 block font-bold text-slate-700">UPI Merchant Name</label>
                  <input
                    type="text"
                    value={form.upiMerchantName}
                    onChange={(e) => setForm({ ...form, upiMerchantName: e.target.value })}
                    className="h-9 w-full rounded-lg border border-slate-300 px-3"
                  />
                </div>
              </div>
              {qrPreview && (
                <div className="rounded-xl border border-slate-200 bg-[#F8FAFC] p-2 text-center">
                  <img src={qrPreview} alt="Live UPI QR Preview" className="h-24 w-24" />
                  <div className="mt-1 text-[10px] font-bold text-slate-500">₹100 Test QR</div>
                </div>
              )}
            </div>
          </div>

          {/* Calculation & Print Defaults */}
          <div className="space-y-3 rounded-2xl border border-slate-200 bg-white p-5 shadow-xs text-xs">
            <h3 className="font-[family-name:var(--font-outfit)] text-base font-extrabold text-[#0F172A]">
              Billing Calculation &amp; Document Numbering
            </h3>

            <div className="grid grid-cols-2 gap-3">
              <div>
                <label className="mb-1 block font-bold text-slate-700">Default Billing Mode</label>
                <select
                  value={form.defaultBillingMode}
                  onChange={(e) =>
                    setForm({ ...form, defaultBillingMode: e.target.value as "GST" | "NON_GST" })
                  }
                  className="h-9 w-full rounded-lg border border-slate-300 bg-white px-2.5 font-bold"
                >
                  <option value="NON_GST">NON-GST Bill of Supply</option>
                  <option value="GST">GST Tax Invoice</option>
                </select>
              </div>
              <div>
                <label className="mb-1 block font-bold text-slate-700">Default Tax Type</label>
                <select
                  value={form.defaultTaxType}
                  onChange={(e) =>
                    setForm({
                      ...form,
                      defaultTaxType: e.target.value as "EXCLUSIVE" | "INCLUSIVE",
                    })
                  }
                  className="h-9 w-full rounded-lg border border-slate-300 bg-white px-2.5 font-bold"
                >
                  <option value="EXCLUSIVE">Tax Exclusive (+GST)</option>
                  <option value="INCLUSIVE">Tax Inclusive (MRP)</option>
                </select>
              </div>
              <div className="col-span-2">
                <label className="mb-1 block font-bold text-slate-700">Default Print Format</label>
                <select
                  value={form.defaultPrintFormat}
                  onChange={(e) =>
                    setForm({
                      ...form,
                      defaultPrintFormat: e.target.value as
                        | "A4"
                        | "THERMAL_80MM"
                        | "THERMAL_58MM",
                    })
                  }
                  className="h-9 w-full rounded-lg border border-slate-300 bg-white px-2.5 font-bold"
                >
                  <option value="A4">A4 Standard Tax Invoice</option>
                  <option value="THERMAL_80MM">80mm Thermal POS Receipt</option>
                  <option value="THERMAL_58MM">58mm Compact Thermal Receipt</option>
                </select>
              </div>
            </div>

            <div className="flex flex-col gap-2 pt-1">
              <label className="flex items-center gap-2 font-semibold text-slate-800">
                <input
                  type="checkbox"
                  checked={form.autoRoundOff}
                  onChange={(e) => setForm({ ...form, autoRoundOff: e.target.checked })}
                />
                Auto Round-Off Grand Total to Nearest Rupee
              </label>
              <label className="flex items-center gap-2 font-semibold text-slate-800">
                <input
                  type="checkbox"
                  checked={form.allowNegativeStock}
                  onChange={(e) => setForm({ ...form, allowNegativeStock: e.target.checked })}
                />
                Allow Negative Stock Billing (Unchecked = Enforce Stock Guard)
              </label>
            </div>

            {/* Numbering Sequences */}
            <div className="grid grid-cols-2 gap-2 border-t border-slate-100 pt-3">
              {[
                ["Invoice", "invoicePrefix", "nextInvoiceSeq"],
                ["Estimate", "estimatePrefix", "nextEstimateSeq"],
                ["Proforma", "proformaPrefix", "nextProformaSeq"],
                ["Challan", "challanPrefix", "nextChallanSeq"],
                ["Credit Note", "creditNotePrefix", "nextCreditNoteSeq"],
              ].map(([lbl, prefKey, seqKey]) => (
                <div key={lbl} className="flex items-center gap-1.5 rounded-lg bg-[#F8FAFC] p-2">
                  <span className="w-16 font-bold text-slate-600">{lbl}</span>
                  <input
                    type="text"
                    value={String(form[prefKey as keyof BillingStoreSettings])}
                    onChange={(e) => setForm({ ...form, [prefKey]: e.target.value })}
                    className="h-7 w-14 rounded border border-slate-300 bg-white px-1.5 font-mono text-[11px]"
                  />
                  <input
                    type="number"
                    min={1}
                    value={Number(form[seqKey as keyof BillingStoreSettings])}
                    onChange={(e) => setForm({ ...form, [seqKey]: Number(e.target.value) || 1 })}
                    className="h-7 w-14 rounded border border-slate-300 bg-white px-1.5 text-right font-mono text-[11px]"
                  />
                </div>
              ))}
            </div>
          </div>

          <button
            type="submit"
            disabled={saving}
            className="flex w-full items-center justify-center gap-2 rounded-xl bg-[#0F172A] py-3 text-sm font-extrabold text-white shadow-sm hover:bg-[#1E3A8A] disabled:opacity-50"
          >
            {saving ? (
              "Saving Settings..."
            ) : (
              <>
                <Save className="h-4 w-4" />
                Save Billing &amp; Store Settings
              </>
            )}
          </button>

          <div className="flex items-center gap-2 rounded-xl bg-emerald-50 p-3 text-xs font-semibold text-[#16A34A]">
            <CheckCircle2 className="h-4 w-4 shrink-0" />
            Direct workspace settings — immediately applied to all new POS bills, invoices &amp; prints.
          </div>
        </div>
      </div>
    </form>
  );
}

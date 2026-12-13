"use client";

import React, { useMemo, useState } from "react";
import {
  ArrowDownLeft,
  ArrowRightLeft,
  Ban,
  Download,
  Edit3,
  MessageCircle,
  Printer,
  RotateCcw,
  Search,
  X,
} from "lucide-react";
import {
  buildWhatsAppBillUrl,
  downloadBillingDocumentPdf,
  formatMoney,
  getDocumentHeading,
} from "@/lib/billing/printAndPdf";
import {
  BillingDocument,
  BillingStoreSettings,
  PaymentMode,
  PrintFormat,
} from "@/types/billing";

interface DocumentsRegisterTabProps {
  mode: "invoices" | "quotes";
  documents: BillingDocument[];
  settings: BillingStoreSettings;
  onRefresh: () => Promise<void>;
  onOpenPrint: (doc: BillingDocument, fmt: PrintFormat) => void;
  onEditDocument: (doc: BillingDocument) => void;
  onCreateReturnFromInvoice: (invoice: BillingDocument) => void;
  showToast: (msg: string) => void;
}

export default function DocumentsRegisterTab({
  mode,
  documents,
  settings,
  onRefresh,
  onOpenPrint,
  onEditDocument,
  onCreateReturnFromInvoice,
  showToast,
}: DocumentsRegisterTabProps) {
  const [search, setSearch] = useState("");
  const [docTypeFilter, setDocTypeFilter] = useState("ALL");
  const [statusFilter, setStatusFilter] = useState("ALL");
  const [fromDate, setFromDate] = useState("");
  const [toDate, setToDate] = useState("");
  const [busyId, setBusyId] = useState<string | null>(null);

  // Quick Payment-In Modal from Invoice row
  const [payDoc, setPayDoc] = useState<BillingDocument | null>(null);
  const [payAmt, setPayAmt] = useState("");
  const [payMode, setPayMode] = useState<PaymentMode>("CASH");
  const [payRef, setPayRef] = useState("");
  const [paySaving, setPaySaving] = useState(false);

  const allowedTypes = useMemo(
    () =>
      mode === "invoices"
        ? ["SALE_INVOICE", "CREDIT_NOTE"]
        : ["ESTIMATE", "PROFORMA", "DELIVERY_CHALLAN"],
    [mode]
  );

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    return documents.filter((d) => {
      if (!allowedTypes.includes(d.docType)) return false;
      if (docTypeFilter !== "ALL" && d.docType !== docTypeFilter) return false;
      if (statusFilter !== "ALL" && d.status !== statusFilter) return false;
      if (fromDate && d.docDate.slice(0, 10) < fromDate) return false;
      if (toDate && d.docDate.slice(0, 10) > toDate) return false;
      if (!q) return true;
      return (
        d.docNumber.toLowerCase().includes(q) ||
        d.partySnapshot.name.toLowerCase().includes(q) ||
        d.partySnapshot.phone.toLowerCase().includes(q)
      );
    });
  }, [documents, allowedTypes, docTypeFilter, statusFilter, fromDate, toDate, search]);

  const handleConvertToInvoice = async (quote: BillingDocument) => {
    if (
      !window.confirm(
        `Convert ${getDocumentHeading(quote)} #${quote.docNumber} into a live Sale Invoice? This will deduct inventory stock.`
      )
    ) {
      return;
    }
    setBusyId(quote.id);
    try {
      const res = await fetch(`/api/billing/documents/${quote.id}/convert`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ tenders: [] }),
      });
      const json = (await res.json()) as { document?: BillingDocument; error?: string };
      if (!res.ok || !json.document) {
        showToast(json.error || "Conversion failed.");
        return;
      }
      showToast(`Converted #${quote.docNumber} → Sale Invoice #${json.document.docNumber}!`);
      await onRefresh();
    } finally {
      setBusyId(null);
    }
  };

  const handleCancelDocument = async (doc: BillingDocument) => {
    if (
      !window.confirm(
        `Cancel #${doc.docNumber}? Sequential numbers are preserved and any deducted stock / unpaid balance will be reversed.`
      )
    ) {
      return;
    }
    setBusyId(doc.id);
    try {
      const res = await fetch(`/api/billing/documents/${doc.id}/cancel`, {
        method: "POST",
      });
      const json = (await res.json()) as { error?: string };
      if (!res.ok) {
        showToast(json.error || "Could not cancel document.");
        return;
      }
      showToast(`Cancelled #${doc.docNumber}. Stock & party ledger updated.`);
      await onRefresh();
    } finally {
      setBusyId(null);
    }
  };

  const handleQuickPaySubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!payDoc) return;
    const amt = Number(payAmt) || 0;
    if (amt <= 0) return;
    setPaySaving(true);
    try {
      const res = await fetch("/api/billing/payments", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          partyId: payDoc.partyId,
          amount: amt,
          mode: payMode,
          referenceNo: payRef,
          notes: `Settlement for #${payDoc.docNumber}`,
          autoAllocateFifo: false,
          allocations: [{ documentId: payDoc.id, amount: amt }],
        }),
      });
      const json = (await res.json()) as { error?: string; payment?: { receiptNumber: string } };
      if (!res.ok) {
        showToast(json.error || "Payment failed.");
        return;
      }
      showToast(`Payment ${json.payment?.receiptNumber || ""} applied to #${payDoc.docNumber}!`);
      setPayDoc(null);
      await onRefresh();
    } finally {
      setPaySaving(false);
    }
  };

  return (
    <div className="space-y-4">
      {/* Filter Bar */}
      <div className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-slate-200 bg-white p-4 shadow-xs">
        <div className="flex flex-wrap items-center gap-2 text-xs">
          <div className="relative">
            <Search className="pointer-events-none absolute left-3 top-2.5 h-4 w-4 text-slate-400" />
            <input
              type="text"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Search Doc #, Party, Phone..."
              className="h-9 w-56 rounded-lg border border-slate-300 pl-9 pr-3 outline-hidden focus:border-[#1E3A8A]"
            />
          </div>

          <select
            value={docTypeFilter}
            onChange={(e) => setDocTypeFilter(e.target.value)}
            className="h-9 rounded-lg border border-slate-300 bg-white px-2.5 font-bold text-[#0F172A]"
          >
            <option value="ALL">
              {mode === "invoices" ? "All Invoices & Returns" : "All Quotes & Challans"}
            </option>
            {allowedTypes.map((t) => (
              <option key={t} value={t}>
                {t}
              </option>
            ))}
          </select>

          <select
            value={statusFilter}
            onChange={(e) => setStatusFilter(e.target.value)}
            className="h-9 rounded-lg border border-slate-300 bg-white px-2.5 font-bold text-[#0F172A]"
          >
            <option value="ALL">All Statuses</option>
            {(mode === "invoices"
              ? ["PAID", "PARTIAL", "UNPAID", "CANCELLED"]
              : ["OPEN", "CONVERTED", "CANCELLED"]
            ).map((s) => (
              <option key={s} value={s}>
                {s}
              </option>
            ))}
          </select>
        </div>

        <div className="flex flex-wrap items-center gap-2 text-xs">
          <input
            type="date"
            value={fromDate}
            onChange={(e) => setFromDate(e.target.value)}
            className="h-9 rounded-lg border border-slate-300 bg-[#F8FAFC] px-2.5 font-semibold"
          />
          <span className="text-slate-400">to</span>
          <input
            type="date"
            value={toDate}
            onChange={(e) => setToDate(e.target.value)}
            className="h-9 rounded-lg border border-slate-300 bg-[#F8FAFC] px-2.5 font-semibold"
          />
          {(fromDate || toDate || search || statusFilter !== "ALL" || docTypeFilter !== "ALL") && (
            <button
              type="button"
              onClick={() => {
                setSearch("");
                setDocTypeFilter("ALL");
                setStatusFilter("ALL");
                setFromDate("");
                setToDate("");
              }}
              className="rounded-lg border border-slate-200 px-2.5 py-2 font-bold text-slate-600 hover:bg-slate-50"
            >
              Reset
            </button>
          )}
        </div>
      </div>

      {/* Register Table */}
      <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-xs">
        <div className="overflow-x-auto">
          <table className="w-full min-w-[940px] text-left text-xs tabular-nums">
            <thead className="border-b border-slate-200 bg-[#F8FAFC] uppercase text-slate-500">
              <tr>
                <th className="px-3 py-2.5">Date &amp; Doc #</th>
                <th className="px-3 py-2.5">Type / Mode</th>
                <th className="px-3 py-2.5">Party Details</th>
                <th className="px-3 py-2.5 text-right">Grand Total</th>
                <th className="px-3 py-2.5 text-right">Paid</th>
                <th className="px-3 py-2.5 text-right">Balance Due</th>
                <th className="px-3 py-2.5">Status</th>
                <th className="px-3 py-2.5 text-right">Actions</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {filtered.length === 0 ? (
                <tr>
                  <td colSpan={8} className="px-3 py-10 text-center text-slate-400">
                    No matching billing documents found.
                  </td>
                </tr>
              ) : (
                filtered.map((doc) => (
                  <tr key={doc.id} className="hover:bg-slate-50">
                    <td className="px-3 py-3">
                      <div className="font-mono font-extrabold text-[#1E3A8A]">
                        {doc.docNumber}
                      </div>
                      <div className="text-[11px] text-slate-500">
                        {new Date(doc.docDate).toLocaleDateString("en-IN")}
                      </div>
                    </td>
                    <td className="px-3 py-3">
                      <div className="font-bold text-[#0F172A]">{doc.docType}</div>
                      <div className="text-[11px] text-slate-500">
                        {doc.billingMode} · {doc.saleChannel}
                      </div>
                    </td>
                    <td className="px-3 py-3">
                      <div className="font-bold text-[#0F172A]">{doc.partySnapshot.name}</div>
                      <div className="text-[11px] text-slate-500">
                        {doc.partySnapshot.phone || "No Phone"} · {doc.placeOfSupplyState}
                      </div>
                    </td>
                    <td className="px-3 py-3 text-right font-extrabold text-[#0F172A]">
                      {formatMoney(doc.grandTotal)}
                    </td>
                    <td className="px-3 py-3 text-right font-bold text-[#16A34A]">
                      {formatMoney(doc.paidAmount)}
                    </td>
                    <td className="px-3 py-3 text-right font-extrabold text-[#DC2626]">
                      {formatMoney(doc.balanceDue)}
                    </td>
                    <td className="px-3 py-3">
                      <span
                        className={`inline-block rounded-full px-2.5 py-0.5 text-[10px] font-extrabold ${
                          doc.status === "PAID" || doc.status === "CONVERTED"
                            ? "bg-emerald-50 text-[#16A34A]"
                            : doc.status === "CANCELLED"
                            ? "bg-red-50 text-[#DC2626]"
                            : doc.status === "PARTIAL"
                            ? "bg-amber-50 text-amber-800"
                            : "bg-slate-100 text-slate-700"
                        }`}
                      >
                        {doc.status}
                      </span>
                    </td>
                    <td className="px-3 py-3 text-right">
                      <div className="inline-flex flex-wrap justify-end gap-1">
                        <button
                          type="button"
                          onClick={() => onOpenPrint(doc, "A4")}
                          title="Print A4"
                          className="inline-flex items-center gap-1 rounded-md border border-slate-200 bg-white px-2 py-1 text-[11px] font-bold text-[#0F172A] hover:border-[#1E3A8A]"
                        >
                          <Printer className="h-3 w-3" />
                          A4
                        </button>
                        <button
                          type="button"
                          onClick={() => onOpenPrint(doc, "THERMAL_80MM")}
                          title="Print 80mm / 58mm Thermal"
                          className="rounded-md border border-slate-200 bg-white px-2 py-1 text-[11px] font-bold text-slate-700 hover:border-[#1E3A8A]"
                        >
                          Thermal
                        </button>
                        <button
                          type="button"
                          onClick={() => downloadBillingDocumentPdf(doc, settings)}
                          title="Download PDF"
                          className="rounded-md border border-slate-200 bg-white p-1.5 text-slate-700 hover:border-[#1E3A8A]"
                        >
                          <Download className="h-3.5 w-3.5" />
                        </button>
                        <a
                          href={buildWhatsAppBillUrl(doc, settings)}
                          target="_blank"
                          rel="noopener noreferrer"
                          title="Share on WhatsApp"
                          className="rounded-md border border-emerald-200 bg-emerald-50 p-1.5 text-[#16A34A] hover:bg-emerald-100"
                        >
                          <MessageCircle className="h-3.5 w-3.5" />
                        </a>

                        {doc.docType === "SALE_INVOICE" &&
                          doc.status !== "CANCELLED" &&
                          doc.balanceDue > 0 && (
                            <button
                              type="button"
                              onClick={() => {
                                setPayDoc(doc);
                                setPayAmt(String(doc.balanceDue));
                                setPayMode("CASH");
                                setPayRef("");
                              }}
                              className="inline-flex items-center gap-1 rounded-md bg-[#16A34A] px-2 py-1 text-[11px] font-bold text-white hover:bg-[#15803D]"
                            >
                              <ArrowDownLeft className="h-3 w-3" />
                              Pay
                            </button>
                          )}

                        {mode === "quotes" && doc.status === "OPEN" && (
                          <button
                            type="button"
                            disabled={busyId === doc.id}
                            onClick={() => handleConvertToInvoice(doc)}
                            className="inline-flex items-center gap-1 rounded-md bg-[#1E3A8A] px-2 py-1 text-[11px] font-bold text-white hover:bg-[#0F172A]"
                          >
                            <ArrowRightLeft className="h-3 w-3" />
                            Convert to Invoice
                          </button>
                        )}

                        {doc.docType === "SALE_INVOICE" && doc.status !== "CANCELLED" && (
                          <button
                            type="button"
                            onClick={() => onCreateReturnFromInvoice(doc)}
                            title="Create Credit Note Return"
                            className="inline-flex items-center gap-1 rounded-md border border-amber-300 bg-amber-50 px-2 py-1 text-[11px] font-bold text-amber-800 hover:bg-amber-100"
                          >
                            <RotateCcw className="h-3 w-3" />
                            Return
                          </button>
                        )}

                        {doc.status !== "CANCELLED" && doc.status !== "CONVERTED" && (
                          <button
                            type="button"
                            onClick={() => onEditDocument(doc)}
                            title="Edit Document"
                            className="rounded-md border border-slate-200 bg-white p-1.5 text-slate-700 hover:border-[#1E3A8A]"
                          >
                            <Edit3 className="h-3.5 w-3.5" />
                          </button>
                        )}

                        {doc.status !== "CANCELLED" && doc.status !== "CONVERTED" && (
                          <button
                            type="button"
                            disabled={busyId === doc.id}
                            onClick={() => handleCancelDocument(doc)}
                            title="Cancel Document"
                            className="rounded-md border border-red-200 bg-red-50 p-1.5 text-[#DC2626] hover:bg-red-100"
                          >
                            <Ban className="h-3.5 w-3.5" />
                          </button>
                        )}
                      </div>
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      </div>

      {/* Record Payment-In Modal for Invoice Row */}
      {payDoc && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/55 p-4 backdrop-blur-xs">
          <form
            onSubmit={handleQuickPaySubmit}
            className="w-full max-w-md space-y-4 rounded-2xl border border-slate-200 bg-white p-5 shadow-2xl"
          >
            <div className="flex items-center justify-between border-b border-slate-200 pb-3">
              <div>
                <h3 className="font-[family-name:var(--font-outfit)] text-base font-extrabold text-[#0F172A]">
                  Record Payment-In · #{payDoc.docNumber}
                </h3>
                <p className="text-xs text-slate-500">
                  Party: <strong>{payDoc.partySnapshot.name}</strong> · Due:{" "}
                  <strong className="text-[#DC2626]">{formatMoney(payDoc.balanceDue)}</strong>
                </p>
              </div>
              <button
                type="button"
                onClick={() => setPayDoc(null)}
                className="rounded-lg p-1 text-slate-400 hover:bg-slate-100"
              >
                <X className="h-4 w-4" />
              </button>
            </div>
            <div className="grid grid-cols-2 gap-3 text-xs">
              <div>
                <label className="mb-1 block font-bold text-slate-700">Amount (₹)</label>
                <input
                  type="number"
                  step="any"
                  min={0.01}
                  max={payDoc.balanceDue}
                  required
                  value={payAmt}
                  onChange={(e) => setPayAmt(e.target.value)}
                  className="h-9 w-full rounded-lg border border-slate-300 px-3 font-extrabold"
                />
              </div>
              <div>
                <label className="mb-1 block font-bold text-slate-700">Mode</label>
                <select
                  value={payMode}
                  onChange={(e) => setPayMode(e.target.value as PaymentMode)}
                  className="h-9 w-full rounded-lg border border-slate-300 bg-white px-2.5 font-bold"
                >
                  <option value="CASH">Cash</option>
                  <option value="UPI">UPI</option>
                  <option value="CARD">Card</option>
                  <option value="BANK_TRANSFER">Bank Transfer</option>
                  <option value="CHEQUE">Cheque</option>
                </select>
              </div>
            </div>
            <div className="text-xs">
              <label className="mb-1 block font-bold text-slate-700">Reference / UTR (Optional)</label>
              <input
                type="text"
                value={payRef}
                onChange={(e) => setPayRef(e.target.value)}
                className="h-9 w-full rounded-lg border border-slate-300 px-3 font-mono"
              />
            </div>
            <div className="flex justify-end gap-2 pt-2">
              <button
                type="button"
                onClick={() => setPayDoc(null)}
                className="rounded-xl border border-slate-300 px-4 py-2 text-xs font-bold"
              >
                Cancel
              </button>
              <button
                type="submit"
                disabled={paySaving}
                className="rounded-xl bg-[#16A34A] px-5 py-2 text-xs font-extrabold text-white hover:bg-[#15803D]"
              >
                {paySaving ? "Saving..." : "Record Payment"}
              </button>
            </div>
          </form>
        </div>
      )}
    </div>
  );
}

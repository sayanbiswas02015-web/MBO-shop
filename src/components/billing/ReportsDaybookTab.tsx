"use client";

import React, { useCallback, useEffect, useState } from "react";
import { Calendar, Download, FileJson, RefreshCw } from "lucide-react";
import { formatMoney } from "@/lib/billing/printAndPdf";
import { BillingReportSummary } from "@/types/billing";

interface ReportsDaybookTabProps {
  showToast: (msg: string) => void;
}

export default function ReportsDaybookTab({ showToast }: ReportsDaybookTabProps) {
  const [fromDate, setFromDate] = useState("2025-01-01");
  const [toDate, setToDate] = useState("2026-12-31");
  const [summary, setSummary] = useState<BillingReportSummary | null>(null);
  const [loading, setLoading] = useState(false);

  useEffect(() => {
    const now = new Date();
    const first = new Date(now.getFullYear(), now.getMonth(), 1).toISOString().slice(0, 10);
    const today = now.toISOString().slice(0, 10);
    setFromDate(first);
    setToDate(today);
  }, []);

  const loadSummary = useCallback(
    async (from = fromDate, to = toDate) => {
      setLoading(true);
      try {
        const res = await fetch(
          `/api/billing/reports/summary?fromDate=${encodeURIComponent(from)}&toDate=${encodeURIComponent(to)}`,
          { cache: "no-store" }
        );
        const json = (await res.json()) as { summary?: BillingReportSummary; error?: string };
        if (res.ok && json.summary) {
          setSummary(json.summary);
        } else {
          showToast(json.error || "Could not load reports.");
        }
      } finally {
        setLoading(false);
      }
    },
    [fromDate, toDate, showToast]
  );

  useEffect(() => {
    loadSummary(fromDate, toDate);
  }, [fromDate, toDate, loadSummary]);

  const handleExportCsv = () => {
    if (!summary) return;
    const rows: string[] = [
      ["Date", "Doc Number", "Doc Type", "Party Name", "Channel", "Status", "Tax", "Grand Total", "Paid", "Balance Due"].join(","),
      ...summary.daybook.map((r) =>
        [
          r.date.slice(0, 10),
          `"${r.docNumber}"`,
          r.docType,
          `"${r.partyName.replace(/"/g, '""')}"`,
          r.saleChannel,
          r.status,
          r.totalTax.toFixed(2),
          r.grandTotal.toFixed(2),
          r.paidAmount.toFixed(2),
          r.balanceDue.toFixed(2),
        ].join(",")
      ),
    ];
    const blob = new Blob([rows.join("\n")], { type: "text/csv;charset=utf-8;" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = `MBO-Billing-Daybook-${fromDate}-to-${toDate}.csv`;
    a.click();
    URL.revokeObjectURL(url);
    showToast("Daybook exported to CSV!");
  };

  const handleExportJson = () => {
    if (!summary) return;
    const blob = new Blob([JSON.stringify(summary, null, 2)], {
      type: "application/json",
    });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = `MBO-Billing-Report-${fromDate}-to-${toDate}.json`;
    a.click();
    URL.revokeObjectURL(url);
    showToast("Report exported to JSON!");
  };

  const k = summary?.kpis;

  return (
    <div className="space-y-6">
      {/* Date Filter & Export Bar */}
      <div className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-slate-200 bg-white p-4 shadow-xs">
        <div className="flex items-center gap-2">
          <Calendar className="h-4 w-4 text-[#1E3A8A]" />
          <div>
            <h2 className="font-[family-name:var(--font-outfit)] text-base font-extrabold text-[#0F172A]">
              Reports, GST HSN Summary &amp; Daybook
            </h2>
            <p className="text-[11px] text-slate-500">
              Inspect collections, receivables, taxes, and export accounting registers.
            </p>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2 text-xs">
          <div className="flex items-center gap-1.5 rounded-lg border border-slate-200 bg-[#F8FAFC] px-2.5 py-1.5">
            <span className="font-semibold text-slate-500">From</span>
            <input
              type="date"
              value={fromDate}
              onChange={(e) => setFromDate(e.target.value)}
              className="bg-transparent font-bold text-[#0F172A] outline-hidden"
            />
          </div>
          <div className="flex items-center gap-1.5 rounded-lg border border-slate-200 bg-[#F8FAFC] px-2.5 py-1.5">
            <span className="font-semibold text-slate-500">To</span>
            <input
              type="date"
              value={toDate}
              onChange={(e) => setToDate(e.target.value)}
              className="bg-transparent font-bold text-[#0F172A] outline-hidden"
            />
          </div>
          <button
            type="button"
            onClick={() => loadSummary(fromDate, toDate)}
            className="inline-flex items-center gap-1 rounded-lg border border-slate-300 bg-white px-3 py-1.5 font-bold text-[#0F172A] hover:bg-slate-50"
          >
            <RefreshCw className={`h-3.5 w-3.5 ${loading ? "animate-spin" : ""}`} />
            Refresh
          </button>
          <button
            type="button"
            disabled={!summary}
            onClick={handleExportCsv}
            className="inline-flex items-center gap-1 rounded-lg bg-[#0F172A] px-3 py-1.5 font-bold text-white hover:bg-[#1E3A8A]"
          >
            <Download className="h-3.5 w-3.5" />
            Export CSV
          </button>
          <button
            type="button"
            disabled={!summary}
            onClick={handleExportJson}
            className="inline-flex items-center gap-1 rounded-lg border border-slate-300 bg-white px-3 py-1.5 font-bold text-[#0F172A] hover:border-[#1E3A8A]"
          >
            <FileJson className="h-3.5 w-3.5" />
            Export JSON
          </button>
        </div>
      </div>

      {/* KPIs */}
      {k && (
        <div className="grid grid-cols-2 gap-3 tabular-nums sm:grid-cols-3 lg:grid-cols-6">
          {[
            { label: `Total Sales (${k.invoiceCount} Inv)`, val: formatMoney(k.totalSales), cls: "text-[#0F172A]" },
            { label: "Collected Cash", val: formatMoney(k.collectedCash), cls: "text-[#16A34A]" },
            { label: "Collected UPI / Bank / Card", val: formatMoney(k.collectedUpiBankCard), cls: "text-[#1E3A8A]" },
            { label: "Total Credit Pending", val: formatMoney(k.totalCreditPending), cls: "text-[#DC2626]" },
            { label: `Returns (${k.returnsCount} CN)`, val: formatMoney(k.totalReturns), cls: "text-amber-700" },
            {
              label: `GST (C:${k.cgstTotal.toFixed(0)} S:${k.sgstTotal.toFixed(0)} I:${k.igstTotal.toFixed(0)})`,
              val: formatMoney(k.totalTaxCollected),
              cls: "text-indigo-700",
            },
          ].map((card) => (
            <div key={card.label} className="rounded-xl border border-slate-200 bg-white p-3.5 shadow-xs">
              <div className="text-[11px] font-bold uppercase tracking-wide text-slate-500">
                {card.label}
              </div>
              <div className={`mt-1 text-lg font-extrabold ${card.cls}`}>{card.val}</div>
            </div>
          ))}
        </div>
      )}

      {/* HSN-Wise GST Summary */}
      <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-xs">
        <h3 className="font-[family-name:var(--font-outfit)] text-base font-extrabold text-[#0F172A]">
          HSN / SAC GST Summary Table
        </h3>
        <div className="mt-3 overflow-x-auto">
          <table className="w-full min-w-[680px] text-left text-xs tabular-nums">
            <thead className="border-b border-slate-200 bg-[#F8FAFC] uppercase text-slate-500">
              <tr>
                <th className="px-3 py-2.5">HSN / SAC</th>
                <th className="px-3 py-2.5">Sample Item</th>
                <th className="px-3 py-2.5 text-right">Qty</th>
                <th className="px-3 py-2.5 text-right">Taxable Value</th>
                <th className="px-3 py-2.5 text-right">Rate</th>
                <th className="px-3 py-2.5 text-right">CGST</th>
                <th className="px-3 py-2.5 text-right">SGST</th>
                <th className="px-3 py-2.5 text-right">IGST</th>
                <th className="px-3 py-2.5 text-right">Total Value</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {!summary || summary.hsnSummary.length === 0 ? (
                <tr>
                  <td colSpan={9} className="px-3 py-6 text-center text-slate-400">
                    No invoice line items in this date range.
                  </td>
                </tr>
              ) : (
                summary.hsnSummary.map((h) => (
                  <tr key={`${h.hsnSac}-${h.gstRate}`} className="hover:bg-slate-50">
                    <td className="px-3 py-2.5 font-mono font-bold text-[#0F172A]">{h.hsnSac}</td>
                    <td className="px-3 py-2.5 text-slate-600">{h.description}</td>
                    <td className="px-3 py-2.5 text-right font-semibold">{h.totalQty}</td>
                    <td className="px-3 py-2.5 text-right">{formatMoney(h.taxableValue)}</td>
                    <td className="px-3 py-2.5 text-right">{h.gstRate}%</td>
                    <td className="px-3 py-2.5 text-right">{formatMoney(h.cgstAmount)}</td>
                    <td className="px-3 py-2.5 text-right">{formatMoney(h.sgstAmount)}</td>
                    <td className="px-3 py-2.5 text-right">{formatMoney(h.igstAmount)}</td>
                    <td className="px-3 py-2.5 text-right font-extrabold text-[#0F172A]">
                      {formatMoney(h.totalValue)}
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      </div>

      {/* Daybook Register */}
      <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-xs">
        <h3 className="font-[family-name:var(--font-outfit)] text-base font-extrabold text-[#0F172A]">
          Daybook Register ({summary?.daybook.length || 0} entries)
        </h3>
        <div className="mt-3 overflow-x-auto">
          <table className="w-full min-w-[720px] text-left text-xs tabular-nums">
            <thead className="border-b border-slate-200 bg-[#F8FAFC] uppercase text-slate-500">
              <tr>
                <th className="px-3 py-2.5">Date</th>
                <th className="px-3 py-2.5">Doc #</th>
                <th className="px-3 py-2.5">Type / Channel</th>
                <th className="px-3 py-2.5">Party</th>
                <th className="px-3 py-2.5">Status</th>
                <th className="px-3 py-2.5 text-right">Tax</th>
                <th className="px-3 py-2.5 text-right">Total</th>
                <th className="px-3 py-2.5 text-right">Paid</th>
                <th className="px-3 py-2.5 text-right">Balance Due</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {!summary || summary.daybook.length === 0 ? (
                <tr>
                  <td colSpan={9} className="px-3 py-6 text-center text-slate-400">
                    No sales or returns recorded in selected period.
                  </td>
                </tr>
              ) : (
                summary.daybook.map((row) => (
                  <tr key={row.id} className="hover:bg-slate-50">
                    <td className="whitespace-nowrap px-3 py-2.5 text-slate-600">
                      {new Date(row.date).toLocaleDateString("en-IN")}
                    </td>
                    <td className="px-3 py-2.5 font-mono font-bold text-[#1E3A8A]">
                      {row.docNumber}
                    </td>
                    <td className="px-3 py-2.5">
                      {row.docType} · <span className="text-slate-500">{row.saleChannel}</span>
                    </td>
                    <td className="px-3 py-2.5 font-bold text-[#0F172A]">{row.partyName}</td>
                    <td className="px-3 py-2.5">
                      <span
                        className={`rounded-full px-2 py-0.5 text-[10px] font-extrabold ${
                          row.status === "PAID"
                            ? "bg-emerald-50 text-[#16A34A]"
                            : row.status === "CANCELLED"
                            ? "bg-red-50 text-[#DC2626]"
                            : "bg-amber-50 text-amber-800"
                        }`}
                      >
                        {row.status}
                      </span>
                    </td>
                    <td className="px-3 py-2.5 text-right">{formatMoney(row.totalTax)}</td>
                    <td className="px-3 py-2.5 text-right font-bold">{formatMoney(row.grandTotal)}</td>
                    <td className="px-3 py-2.5 text-right text-[#16A34A]">
                      {formatMoney(row.paidAmount)}
                    </td>
                    <td className="px-3 py-2.5 text-right font-bold text-[#DC2626]">
                      {formatMoney(row.balanceDue)}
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

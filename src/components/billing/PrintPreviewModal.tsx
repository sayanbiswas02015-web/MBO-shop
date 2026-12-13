"use client";

import React, { useEffect, useMemo, useState } from "react";
import { Download, MessageCircle, Printer, X } from "lucide-react";
import { amountInIndianWords, normalizeState, round2 } from "@/lib/billing/billingCalculator";
import {
  buildWhatsAppBillUrl,
  computeDocHsnSummary,
  downloadBillingDocumentPdf,
  encodeCode128B,
  formatMoney,
  generateUpiQrDataUrl,
  getDocumentHeading,
} from "@/lib/billing/printAndPdf";
import {
  BillingDocument,
  BillingItem,
  BillingStoreSettings,
  PrintFormat,
} from "@/types/billing";

interface PrintPreviewModalProps {
  doc?: BillingDocument | null;
  barcodeItems?: BillingItem[] | null;
  initialFormat?: PrintFormat;
  settings: BillingStoreSettings;
  onClose: () => void;
}

export default function PrintPreviewModal({
  doc,
  barcodeItems,
  initialFormat,
  settings,
  onClose,
}: PrintPreviewModalProps) {
  const isBarcodeMode = Boolean(barcodeItems && barcodeItems.length > 0 && !doc);
  const [format, setFormat] = useState<PrintFormat>(
    initialFormat || settings.defaultPrintFormat || "A4"
  );
  const [qrUrl, setQrUrl] = useState<string | null>(null);
  const [downloading, setDownloading] = useState(false);

  useEffect(() => {
    let active = true;
    if (!doc || doc.balanceDue <= 0 || !settings.upiVpa) {
      setQrUrl(null);
      return;
    }
    generateUpiQrDataUrl(
      settings.upiVpa,
      settings.upiMerchantName || settings.businessName,
      doc.balanceDue,
      doc.docNumber
    ).then((url) => {
      if (active) setQrUrl(url);
    });
    return () => {
      active = false;
    };
  }, [doc, settings.upiVpa, settings.upiMerchantName, settings.businessName]);

  const pageCssRule = useMemo(() => {
    if (isBarcodeMode || format === "A4") {
      return "@page { size: A4 portrait; margin: 10mm; }";
    }
    if (format === "THERMAL_80MM") {
      return "@page { size: 80mm auto; margin: 4mm; }";
    }
    return "@page { size: 58mm auto; margin: 3mm; }";
  }, [format, isBarcodeMode]);

  if (!doc && !isBarcodeMode) return null;

  const heading = doc ? getDocumentHeading(doc) : "BARCODE STICKER SHEET";
  const isInterState = doc
    ? Boolean(normalizeState(doc.placeOfSupplyState)) &&
      Boolean(normalizeState(settings.state)) &&
      normalizeState(doc.placeOfSupplyState) !== normalizeState(settings.state)
    : false;
  const hsnRows = doc && doc.billingMode === "GST" ? computeDocHsnSummary(doc) : [];

  const handleDownloadPdf = async () => {
    if (!doc) return;
    setDownloading(true);
    try {
      await downloadBillingDocumentPdf(doc, settings);
    } finally {
      setDownloading(false);
    }
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/65 p-3 backdrop-blur-xs sm:p-6 print:static print:block print:bg-white print:p-0">
      <style>{`@media print { ${pageCssRule} }`}</style>

      <div className="flex max-h-[94vh] w-full max-w-5xl flex-col overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-2xl print:max-h-none print:max-w-none print:overflow-visible print:rounded-none print:border-none print:shadow-none">
        {/* Controls Toolbar */}
        <div className="no-print flex flex-wrap items-center justify-between gap-3 border-b border-slate-200 bg-[#F8FAFC] px-4 py-3 print:hidden">
          <div className="flex flex-wrap items-center gap-2">
            <span className="text-sm font-extrabold text-[#0F172A]">
              {doc ? `${heading} · #${doc.docNumber}` : "Barcode Sticker Print Sheet"}
            </span>
            {!isBarcodeMode && (
              <div className="ml-2 inline-flex rounded-lg border border-slate-200 bg-white p-0.5 text-xs">
                {(
                  [
                    { id: "A4", label: "A4 Tax Invoice" },
                    { id: "THERMAL_80MM", label: "80mm Thermal" },
                    { id: "THERMAL_58MM", label: "58mm Thermal" },
                  ] as const
                ).map((opt) => (
                  <button
                    key={opt.id}
                    type="button"
                    onClick={() => setFormat(opt.id)}
                    className={`rounded-md px-2.5 py-1 font-bold transition-colors ${
                      format === opt.id
                        ? "bg-[#0F172A] text-white"
                        : "text-slate-600 hover:bg-slate-100"
                    }`}
                  >
                    {opt.label}
                  </button>
                ))}
              </div>
            )}
          </div>

          <div className="flex flex-wrap items-center gap-2">
            {doc && (
              <>
                <button
                  type="button"
                  disabled={downloading}
                  onClick={handleDownloadPdf}
                  className="inline-flex items-center gap-1.5 rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-xs font-bold text-[#0F172A] hover:border-[#1E3A8A] hover:text-[#1E3A8A]"
                >
                  <Download className="h-3.5 w-3.5" />
                  {downloading ? "Generating..." : "Download PDF"}
                </button>
                <a
                  href={buildWhatsAppBillUrl(doc, settings)}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="inline-flex items-center gap-1.5 rounded-lg bg-[#16A34A] px-3 py-1.5 text-xs font-bold text-white hover:bg-[#15803D]"
                >
                  <MessageCircle className="h-3.5 w-3.5" />
                  Share WhatsApp
                </a>
              </>
            )}
            <button
              type="button"
              onClick={() => window.print()}
              className="inline-flex items-center gap-1.5 rounded-lg bg-[#0F172A] px-3.5 py-1.5 text-xs font-extrabold text-white hover:bg-[#1E3A8A]"
            >
              <Printer className="h-3.5 w-3.5" />
              Print Now
            </button>
            <button
              type="button"
              onClick={onClose}
              aria-label="Close print preview"
              className="rounded-lg p-1.5 text-slate-500 hover:bg-slate-200 hover:text-slate-800"
            >
              <X className="h-4 w-4" />
            </button>
          </div>
        </div>

        {/* Printable Sheet Body */}
        <div className="flex-1 overflow-y-auto bg-slate-100 p-4 sm:p-6 print:overflow-visible print:bg-white print:p-0">
          {isBarcodeMode && barcodeItems ? (
            <div className="print-only-area mx-auto w-full max-w-[210mm] rounded-xl bg-white p-6 shadow-xs print:p-0 print:shadow-none">
              <div className="no-print mb-4 border-b border-slate-200 pb-2 text-xs text-slate-600 print:hidden">
                Printable A4 Barcode Sticker Sheet ({barcodeItems.length} item labels). Ready for laser / sticker paper print.
              </div>
              <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 print:grid-cols-3">
                {barcodeItems.map((it) => {
                  const codeVal = it.barcode || it.sku || it.id;
                  const { bars, totalWidth } = encodeCode128B(codeVal);
                  return (
                    <div
                      key={it.id}
                      className="flex flex-col justify-between rounded-lg border border-dashed border-slate-300 bg-white p-2.5 text-center"
                    >
                      <div className="truncate text-[10px] font-extrabold uppercase tracking-wide text-[#0F172A]">
                        {settings.businessName.slice(0, 28)}
                      </div>
                      <div className="mt-0.5 truncate text-xs font-bold text-slate-900">
                        {it.name}
                      </div>
                      <div className="my-1.5 flex justify-center">
                        <svg
                          viewBox={`0 0 ${totalWidth} 40`}
                          className="h-9 w-full max-w-[160px]"
                          role="img"
                          aria-label={`Barcode ${codeVal}`}
                        >
                          <rect x="0" y="0" width={totalWidth} height="40" fill="#FFFFFF" />
                          {bars.map((b, i) => (
                            <rect
                              key={i}
                              x={b.x}
                              y="2"
                              width={b.w}
                              height="36"
                              fill="#0F172A"
                            />
                          ))}
                        </svg>
                      </div>
                      <div className="font-mono text-[10px] font-bold tracking-widest text-slate-700">
                        {codeVal}
                      </div>
                      <div className="mt-1 flex items-center justify-between border-t border-slate-100 pt-1 text-[11px] font-extrabold tabular-nums">
                        <span className="text-slate-500">{it.sku}</span>
                        <span className="text-[#0F172A]">
                          {formatMoney(it.salePrice)} / {it.baseUnit}
                        </span>
                      </div>
                    </div>
                  );
                })}
              </div>
            </div>
          ) : doc && format === "A4" ? (
            /* A4 Tax Invoice / Document Layout */
            <div className="print-only-area mx-auto w-full max-w-[210mm] rounded-xl bg-white p-6 text-[#111111] shadow-sm sm:p-8 print:rounded-none print:p-0 print:shadow-none">
              {/* Top Navy Banner */}
              <div className="flex flex-wrap items-start justify-between gap-4 rounded-xl bg-[#0F172A] p-5 text-white">
                <div className="max-w-md space-y-1">
                  <h2 className="font-[family-name:var(--font-outfit)] text-lg font-extrabold tracking-tight sm:text-xl">
                    {settings.businessName}
                  </h2>
                  {settings.tagline && (
                    <p className="text-xs italic text-slate-300">{settings.tagline}</p>
                  )}
                  <p className="text-xs text-slate-200">
                    {[settings.address, settings.city, settings.state, settings.pinCode]
                      .filter(Boolean)
                      .join(", ")}
                  </p>
                  <p className="text-xs text-slate-200">
                    Ph: {settings.phone} · Email: {settings.email}
                    {settings.gstin ? ` · GSTIN: ${settings.gstin}` : ""}
                  </p>
                </div>

                <div className="text-right">
                  <div className="font-[family-name:var(--font-outfit)] text-xl font-extrabold tracking-wide">
                    {heading}
                  </div>
                  <div className="mt-0.5 font-mono text-sm font-bold text-sky-200">
                    #{doc.docNumber}
                  </div>
                  <div className="mt-0.5 text-xs text-slate-300">
                    Date: {new Date(doc.docDate).toLocaleDateString("en-IN")}
                  </div>
                  <span
                    className={`mt-2 inline-block rounded-full px-3 py-0.5 text-[11px] font-extrabold ${
                      doc.status === "PAID" || doc.status === "CONVERTED"
                        ? "bg-[#16A34A] text-white"
                        : doc.status === "CANCELLED"
                        ? "bg-[#DC2626] text-white"
                        : "bg-amber-500 text-white"
                    }`}
                  >
                    {doc.status}
                  </span>
                </div>
              </div>

              {/* Billed To & Metadata Boxes */}
              <div className="mt-4 grid grid-cols-1 gap-3 sm:grid-cols-2 print:grid-cols-2">
                <div className="rounded-xl border border-slate-200 bg-[#F8FAFC] p-3.5 text-xs">
                  <div className="text-[10px] font-extrabold uppercase tracking-wider text-[#1E3A8A]">
                    Billed To / Customer
                  </div>
                  <div className="mt-1 text-sm font-extrabold text-[#0F172A]">
                    {doc.partySnapshot.name}
                  </div>
                  {doc.partySnapshot.phone && (
                    <div className="mt-0.5 text-slate-700">Mobile: {doc.partySnapshot.phone}</div>
                  )}
                  <div className="mt-0.5 text-slate-600">
                    {[
                      doc.partySnapshot.billingAddress,
                      doc.partySnapshot.city,
                      doc.partySnapshot.state,
                      doc.partySnapshot.pinCode,
                    ]
                      .filter(Boolean)
                      .join(", ") || "Counter Sale"}
                  </div>
                  {doc.partySnapshot.gstin && (
                    <div className="mt-0.5 font-semibold text-slate-800">
                      GSTIN: {doc.partySnapshot.gstin}
                    </div>
                  )}
                </div>

                <div className="rounded-xl border border-slate-200 bg-[#F8FAFC] p-3.5 text-xs">
                  <div className="text-[10px] font-extrabold uppercase tracking-wider text-[#1E3A8A]">
                    Document &amp; Place of Supply
                  </div>
                  <div className="mt-1 grid grid-cols-2 gap-1 text-slate-700">
                    <span>Billing Mode:</span>
                    <span className="font-bold text-[#0F172A]">
                      {doc.billingMode === "GST" ? "GST Tax Invoice" : "Non-GST Bill"}
                    </span>
                    <span>Channel:</span>
                    <span className="font-bold text-[#0F172A]">{doc.saleChannel}</span>
                    <span>Place of Supply:</span>
                    <span className="font-bold text-[#0F172A]">
                      {doc.placeOfSupplyState || settings.state} (
                      {isInterState ? "IGST" : "CGST + SGST"})
                    </span>
                    {doc.dueDate && (
                      <>
                        <span>Due Date:</span>
                        <span className="font-bold text-[#0F172A]">
                          {new Date(doc.dueDate).toLocaleDateString("en-IN")}
                        </span>
                      </>
                    )}
                  </div>
                </div>
              </div>

              {/* Itemized Table */}
              <div className="mt-4 overflow-hidden rounded-xl border border-slate-200">
                <table className="w-full text-left text-xs tabular-nums">
                  <thead className="bg-[#0F172A] text-[11px] uppercase text-white">
                    <tr>
                      <th className="px-2.5 py-2">#</th>
                      <th className="px-2.5 py-2">Item / Description</th>
                      <th className="px-2 py-2">HSN</th>
                      <th className="px-2 py-2 text-right">Qty</th>
                      <th className="px-2 py-2 text-right">Rate</th>
                      <th className="px-2 py-2 text-right">Disc</th>
                      <th className="px-2 py-2 text-right">Taxable</th>
                      <th className="px-2 py-2 text-right">
                        {isInterState ? "IGST" : "CGST+SGST"}
                      </th>
                      <th className="px-2.5 py-2 text-right">Total</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-200">
                    {doc.lines.map((line, i) => {
                      const lineTax = round2(
                        line.cgstAmount + line.sgstAmount + line.igstAmount
                      );
                      return (
                        <tr key={line.id} className={i % 2 === 1 ? "bg-slate-50/70" : ""}>
                          <td className="px-2.5 py-2">{i + 1}</td>
                          <td className="px-2.5 py-2 font-bold text-[#0F172A]">
                            {line.itemName}
                            {line.batchNo && (
                              <div className="text-[10px] font-normal text-slate-500">
                                Batch: {line.batchNo}
                              </div>
                            )}
                          </td>
                          <td className="px-2 py-2 text-slate-600">{line.hsnSac || "-"}</td>
                          <td className="px-2 py-2 text-right font-semibold">
                            {line.qty} {line.unit}
                          </td>
                          <td className="px-2 py-2 text-right">{round2(line.unitRate).toFixed(2)}</td>
                          <td className="px-2 py-2 text-right text-slate-600">
                            {line.discountAmount > 0
                              ? `-${round2(line.discountAmount).toFixed(2)}`
                              : "-"}
                          </td>
                          <td className="px-2 py-2 text-right">
                            {round2(line.taxableValue).toFixed(2)}
                          </td>
                          <td className="px-2 py-2 text-right text-slate-700">
                            {lineTax > 0 ? `${lineTax.toFixed(2)} (${line.gstRate}%)` : "0%"}
                          </td>
                          <td className="px-2.5 py-2 text-right font-extrabold text-[#0F172A]">
                            {formatMoney(line.lineTotal)}
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>

              {/* HSN Summary Table */}
              {hsnRows.length > 0 && doc.totalTax > 0 && (
                <div className="mt-4 overflow-hidden rounded-xl border border-slate-200">
                  <div className="bg-slate-100 px-3 py-1.5 text-[11px] font-extrabold uppercase text-[#1E3A8A]">
                    HSN / SAC GST Summary
                  </div>
                  <table className="w-full text-left text-[11px] tabular-nums">
                    <thead className="border-b border-slate-200 bg-slate-50 text-slate-600">
                      <tr>
                        <th className="px-2.5 py-1.5">HSN/SAC</th>
                        <th className="px-2.5 py-1.5 text-right">Taxable Value</th>
                        <th className="px-2.5 py-1.5 text-right">Rate</th>
                        {isInterState ? (
                          <th className="px-2.5 py-1.5 text-right">IGST</th>
                        ) : (
                          <>
                            <th className="px-2.5 py-1.5 text-right">CGST</th>
                            <th className="px-2.5 py-1.5 text-right">SGST</th>
                          </>
                        )}
                        <th className="px-2.5 py-1.5 text-right">Total Tax</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-100">
                      {hsnRows.map((h) => (
                        <tr key={`${h.hsnSac}-${h.gstRate}`}>
                          <td className="px-2.5 py-1.5 font-bold">{h.hsnSac}</td>
                          <td className="px-2.5 py-1.5 text-right">{formatMoney(h.taxableValue)}</td>
                          <td className="px-2.5 py-1.5 text-right">{h.gstRate}%</td>
                          {isInterState ? (
                            <td className="px-2.5 py-1.5 text-right">{formatMoney(h.igstAmount)}</td>
                          ) : (
                            <>
                              <td className="px-2.5 py-1.5 text-right">{formatMoney(h.cgstAmount)}</td>
                              <td className="px-2.5 py-1.5 text-right">{formatMoney(h.sgstAmount)}</td>
                            </>
                          )}
                          <td className="px-2.5 py-1.5 text-right font-bold">
                            {formatMoney(h.totalTax)}
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              )}

              {/* Bottom: Words & UPI QR + Financial Summary */}
              <div className="mt-4 grid grid-cols-1 gap-4 sm:grid-cols-12 print:grid-cols-12">
                <div className="space-y-3 sm:col-span-7 print:col-span-7">
                  <div className="rounded-xl border border-slate-200 p-3 text-xs">
                    <div className="text-[10px] font-extrabold uppercase tracking-wider text-[#1E3A8A]">
                      Total Amount in Words
                    </div>
                    <div className="mt-0.5 font-bold text-[#0F172A]">
                      {amountInIndianWords(doc.grandTotal)}
                    </div>
                  </div>

                  {qrUrl && doc.balanceDue > 0 && (
                    <div className="flex items-center gap-3 rounded-xl border border-slate-200 bg-[#F8FAFC] p-3">
                      <img src={qrUrl} alt="Dynamic UPI Payment QR" className="h-20 w-20 rounded border border-slate-200 bg-white p-1" />
                      <div className="text-xs">
                        <div className="font-extrabold text-[#0F172A]">
                          Scan &amp; Pay Balance Due via UPI
                        </div>
                        <div className="mt-0.5 font-mono text-[11px] font-bold text-[#1E3A8A]">
                          {settings.upiVpa}
                        </div>
                        <div className="text-slate-600">
                          Payee: {settings.upiMerchantName || settings.businessName}
                        </div>
                        <div className="mt-0.5 font-extrabold text-[#DC2626] tabular-nums">
                          Amount: {formatMoney(doc.balanceDue)}
                        </div>
                      </div>
                    </div>
                  )}
                </div>

                <div className="rounded-xl border border-slate-200 bg-[#F8FAFC] p-3.5 text-xs tabular-nums sm:col-span-5 print:col-span-5">
                  <div className="space-y-1.5">
                    <div className="flex justify-between">
                      <span className="text-slate-600">Items Subtotal</span>
                      <span className="font-bold">{formatMoney(doc.itemsSubTotal)}</span>
                    </div>
                    {doc.additionalCharges.map((c, idx) => (
                      <div key={idx} className="flex justify-between text-slate-600">
                        <span>{c.label}</span>
                        <span>{formatMoney(c.amount)}</span>
                      </div>
                    ))}
                    {doc.billDiscountAmount > 0 && (
                      <div className="flex justify-between text-amber-700">
                        <span>Bill Discount</span>
                        <span>-{formatMoney(doc.billDiscountAmount)}</span>
                      </div>
                    )}
                    {doc.billingMode === "GST" &&
                      (isInterState ? (
                        <div className="flex justify-between text-slate-600">
                          <span>IGST Total</span>
                          <span>{formatMoney(doc.igstTotal)}</span>
                        </div>
                      ) : (
                        <>
                          <div className="flex justify-between text-slate-600">
                            <span>CGST Total</span>
                            <span>{formatMoney(doc.cgstTotal)}</span>
                          </div>
                          <div className="flex justify-between text-slate-600">
                            <span>SGST Total</span>
                            <span>{formatMoney(doc.sgstTotal)}</span>
                          </div>
                        </>
                      ))}
                    {doc.roundOff !== 0 && (
                      <div className="flex justify-between text-slate-600">
                        <span>Auto Round-Off</span>
                        <span>
                          {doc.roundOff >= 0 ? "+" : ""}
                          {doc.roundOff.toFixed(2)}
                        </span>
                      </div>
                    )}
                    <div className="flex justify-between border-t border-slate-300 pt-2 text-sm font-extrabold text-[#0F172A]">
                      <span>Grand Total</span>
                      <span>{formatMoney(doc.grandTotal)}</span>
                    </div>
                    <div className="flex justify-between font-bold text-[#16A34A]">
                      <span>Paid Amount</span>
                      <span>{formatMoney(doc.paidAmount)}</span>
                    </div>
                    <div className="flex justify-between border-t border-slate-200 pt-1.5 text-sm font-extrabold text-[#DC2626]">
                      <span>Balance Due</span>
                      <span>{formatMoney(doc.balanceDue)}</span>
                    </div>
                  </div>
                </div>
              </div>

              {/* Terms & Signatory */}
              <div className="mt-5 flex flex-wrap items-end justify-between gap-4 border-t border-slate-200 pt-3 text-xs">
                <div className="max-w-md space-y-1">
                  <div className="font-bold text-[#0F172A]">Terms &amp; Conditions</div>
                  <p className="whitespace-pre-line text-[11px] leading-relaxed text-slate-600">
                    {doc.terms || settings.termsAndConditions}
                  </p>
                  {doc.notes && (
                    <p className="pt-1 text-[11px] font-medium text-slate-700">Note: {doc.notes}</p>
                  )}
                </div>
                <div className="text-right">
                  <div className="text-[11px] font-bold text-slate-600">
                    For {settings.businessName}
                  </div>
                  <div className="mt-8 border-t border-slate-300 pt-1 text-[11px] font-bold text-[#0F172A]">
                    Authorized Signatory
                  </div>
                </div>
              </div>
            </div>
          ) : doc ? (
            /* Thermal 80mm / 58mm Receipt Layout */
            <div
              className={`print-only-area mx-auto bg-white p-3 font-mono text-[11px] leading-tight text-black shadow-sm print:p-0 print:shadow-none ${
                format === "THERMAL_58MM" ? "w-[58mm]" : "w-[80mm]"
              }`}
            >
              <div className="border-b border-dashed border-black pb-2 text-center">
                <div className="text-xs font-extrabold uppercase">{settings.businessName}</div>
                <div className="mt-0.5 text-[10px]">
                  {[settings.address, settings.city, settings.pinCode].filter(Boolean).join(", ")}
                </div>
                <div className="text-[10px]">Ph: {settings.phone}</div>
                {settings.gstin && <div className="text-[10px]">GSTIN: {settings.gstin}</div>}
              </div>

              <div className="border-b border-dashed border-black py-1.5 text-[10px]">
                <div className="flex justify-between font-bold">
                  <span>{heading}</span>
                  <span>#{doc.docNumber}</span>
                </div>
                <div className="flex justify-between">
                  <span>{new Date(doc.docDate).toLocaleString("en-IN")}</span>
                  <span>{doc.status}</span>
                </div>
                <div>Party: {doc.partySnapshot.name}</div>
                {doc.partySnapshot.phone && <div>Ph: {doc.partySnapshot.phone}</div>}
              </div>

              <table className="w-full border-b border-dashed border-black py-1 text-[10px] tabular-nums">
                <thead>
                  <tr className="border-b border-dashed border-black text-left">
                    <th className="py-1">Item</th>
                    <th className="py-1 text-right">Qty</th>
                    <th className="py-1 text-right">Amt</th>
                  </tr>
                </thead>
                <tbody>
                  {doc.lines.map((l) => (
                    <tr key={l.id}>
                      <td className="py-1 pr-1">
                        <div className="font-bold">{l.itemName}</div>
                        <div className="text-[9px]">
                          @{round2(l.unitRate)}/{l.unit}
                          {l.gstRate > 0 ? ` · GST ${l.gstRate}%` : ""}
                        </div>
                      </td>
                      <td className="py-1 text-right align-top">
                        {l.qty} {l.unit}
                      </td>
                      <td className="py-1 text-right align-top font-bold">
                        {round2(l.lineTotal).toFixed(2)}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>

              <div className="space-y-0.5 border-b border-dashed border-black py-1.5 text-[10px] tabular-nums">
                <div className="flex justify-between">
                  <span>Subtotal</span>
                  <span>{doc.itemsSubTotal.toFixed(2)}</span>
                </div>
                {doc.additionalChargesTotal > 0 && (
                  <div className="flex justify-between">
                    <span>Add. Charges</span>
                    <span>{doc.additionalChargesTotal.toFixed(2)}</span>
                  </div>
                )}
                {doc.billDiscountAmount > 0 && (
                  <div className="flex justify-between">
                    <span>Discount</span>
                    <span>-{doc.billDiscountAmount.toFixed(2)}</span>
                  </div>
                )}
                {doc.billingMode === "GST" && doc.totalTax > 0 && (
                  <div className="flex justify-between">
                    <span>Total GST</span>
                    <span>{doc.totalTax.toFixed(2)}</span>
                  </div>
                )}
                {doc.roundOff !== 0 && (
                  <div className="flex justify-between">
                    <span>Round Off</span>
                    <span>
                      {doc.roundOff >= 0 ? "+" : ""}
                      {doc.roundOff.toFixed(2)}
                    </span>
                  </div>
                )}
                <div className="flex justify-between border-t border-dashed border-black pt-1 text-xs font-extrabold">
                  <span>GRAND TOTAL</span>
                  <span>{formatMoney(doc.grandTotal)}</span>
                </div>
                <div className="flex justify-between">
                  <span>Paid</span>
                  <span>{formatMoney(doc.paidAmount)}</span>
                </div>
                <div className="flex justify-between font-bold">
                  <span>Balance Due</span>
                  <span>{formatMoney(doc.balanceDue)}</span>
                </div>
              </div>

              {qrUrl && doc.balanceDue > 0 && (
                <div className="flex flex-col items-center border-b border-dashed border-black py-2 text-center">
                  <img src={qrUrl} alt="UPI QR" className="h-24 w-24" />
                  <div className="mt-1 text-[9px] font-bold">Scan to Pay {formatMoney(doc.balanceDue)}</div>
                  <div className="text-[9px]">{settings.upiVpa}</div>
                </div>
              )}

              <div className="pt-2 text-center text-[10px] font-bold">
                Thank you for your business!
              </div>
            </div>
          ) : null}
        </div>
      </div>
    </div>
  );
}

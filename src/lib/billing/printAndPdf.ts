import { jsPDF } from "jspdf";
import QRCode from "qrcode";
import { amountInIndianWords, normalizeState, round2 } from "@/lib/billing/billingCalculator";
import {
  BillingDocument,
  BillingParty,
  BillingStoreSettings,
  HsnGstSummaryRow,
} from "@/types/billing";

export function formatMoney(n: number): string {
  return `₹${round2(n).toLocaleString("en-IN", {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  })}`;
}

export function formatPdfMoney(n: number): string {
  return `Rs. ${round2(n).toLocaleString("en-IN", {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  })}`;
}

export function getDocumentHeading(doc: Pick<BillingDocument, "docType" | "billingMode">): string {
  switch (doc.docType) {
    case "SALE_INVOICE":
      return doc.billingMode === "GST" ? "TAX INVOICE" : "BILL OF SUPPLY";
    case "ESTIMATE":
      return "ESTIMATE / QUOTATION";
    case "PROFORMA":
      return "PROFORMA INVOICE";
    case "DELIVERY_CHALLAN":
      return "DELIVERY CHALLAN";
    case "CREDIT_NOTE":
      return "CREDIT NOTE";
    default:
      return "DOCUMENT";
  }
}

export function buildUpiPaymentUri(
  upiVpa: string,
  merchantName: string,
  amount: number,
  referenceNote: string
): string {
  const pa = encodeURIComponent((upiVpa || "").trim());
  const pn = encodeURIComponent((merchantName || "Merchant").trim());
  const am = round2(Math.max(0, amount)).toFixed(2);
  const tn = encodeURIComponent((referenceNote || "Payment").trim());
  return `upi://pay?pa=${pa}&pn=${pn}&am=${am}&cu=INR&tn=${tn}`;
}

export async function generateUpiQrDataUrl(
  upiVpa: string,
  merchantName: string,
  amount: number,
  referenceNote: string
): Promise<string | null> {
  if (!upiVpa?.trim() || amount <= 0) return null;
  try {
    const uri = buildUpiPaymentUri(upiVpa, merchantName, amount, referenceNote);
    return await QRCode.toDataURL(uri, {
      margin: 1,
      width: 240,
      color: { dark: "#0F172A", light: "#FFFFFF" },
    });
  } catch {
    return null;
  }
}

function cleanIndianPhoneForWa(phone?: string): string {
  const digits = (phone || "").replace(/\D/g, "");
  if (digits.length === 10) return `91${digits}`;
  if (digits.length === 12 && digits.startsWith("91")) return digits;
  return "";
}

export function buildWhatsAppBillUrl(
  doc: BillingDocument,
  settings: BillingStoreSettings
): string {
  const heading = getDocumentHeading(doc);
  const itemLines = doc.lines
    .slice(0, 8)
    .map(
      (l, i) =>
        `${i + 1}. ${l.itemName} (${l.qty} ${l.unit}) = ${formatMoney(l.lineTotal)}`
    )
    .join("\n");
  const extraCount = doc.lines.length > 8 ? `\n... +${doc.lines.length - 8} more item(s)` : "";

  const upiLine =
    doc.balanceDue > 0 && settings.upiVpa
      ? `\nPay Balance via UPI: ${settings.upiVpa}\nUPI Link: ${buildUpiPaymentUri(
          settings.upiVpa,
          settings.upiMerchantName || settings.businessName,
          doc.balanceDue,
          doc.docNumber
        )}`
      : "";

  const text = `*${settings.businessName}*
${heading}: *${doc.docNumber}*
Date: ${new Date(doc.docDate).toLocaleDateString("en-IN")}
Customer: ${doc.partySnapshot.name}

*Items:*
${itemLines}${extraCount}

Grand Total: *${formatMoney(doc.grandTotal)}*
Paid: ${formatMoney(doc.paidAmount)}
Balance Due: *${formatMoney(doc.balanceDue)}* (${doc.status})${upiLine}`;

  const waDigits = cleanIndianPhoneForWa(doc.partySnapshot.phone);
  return `https://wa.me/${waDigits}?text=${encodeURIComponent(text)}`;
}

export function buildWhatsAppReminderUrl(
  party: BillingParty,
  settings: BillingStoreSettings
): string {
  const bal = Math.max(0, round2(party.currentBalance));
  const upiUri = settings.upiVpa
    ? buildUpiPaymentUri(
        settings.upiVpa,
        settings.upiMerchantName || settings.businessName,
        bal,
        `Balance Settlement - ${party.name}`
      )
    : "";
  const text = `Hello ${party.name},
Friendly payment reminder from *${settings.businessName}*.
Your current outstanding receivable balance is *${formatMoney(bal)}*.
${settings.upiVpa ? `You can pay cleanly via UPI ID: *${settings.upiVpa}* (${settings.upiMerchantName || settings.businessName})\n${upiUri}` : ""}
Thank you for your business!`;

  const waDigits = cleanIndianPhoneForWa(party.phone);
  return `https://wa.me/${waDigits}?text=${encodeURIComponent(text)}`;
}

export function computeDocHsnSummary(doc: BillingDocument): HsnGstSummaryRow[] {
  const map = new Map<string, HsnGstSummaryRow>();
  for (const l of doc.lines) {
    const key = `${l.hsnSac || "N/A"}__${l.gstRate}`;
    const cur = map.get(key) || {
      hsnSac: l.hsnSac || "N/A",
      description: l.itemName,
      totalQty: 0,
      taxableValue: 0,
      gstRate: l.gstRate,
      cgstAmount: 0,
      sgstAmount: 0,
      igstAmount: 0,
      totalTax: 0,
      totalValue: 0,
    };
    cur.totalQty = round2(cur.totalQty + l.qty);
    cur.taxableValue = round2(cur.taxableValue + l.taxableValue);
    cur.cgstAmount = round2(cur.cgstAmount + l.cgstAmount);
    cur.sgstAmount = round2(cur.sgstAmount + l.sgstAmount);
    cur.igstAmount = round2(cur.igstAmount + l.igstAmount);
    cur.totalTax = round2(cur.cgstAmount + cur.sgstAmount + cur.igstAmount);
    cur.totalValue = round2(cur.totalValue + l.lineTotal);
    map.set(key, cur);
  }
  return Array.from(map.values());
}

// ============================================================
// Code 128B Pure Vector Barcode Encoder (Zero External Deps)
// ============================================================

const CODE128_PATTERNS: string[] = [
  "212222","222122","222221","121223","121322","131222","122213","122312","132212","221213",
  "221312","231212","112232","122132","122231","113222","123122","123221","223211","221132",
  "221231","213212","223112","312131","311222","321122","321221","312212","322112","322211",
  "212123","212321","232121","111323","131123","131321","112313","132113","132311","211313",
  "231113","231311","112133","112331","132131","113123","113321","133121","313121","211331",
  "231131","213113","213311","213131","311123","311321","331121","312113","312311","332111",
  "314111","221411","431111","111224","111422","121124","121421","141122","141221","112214",
  "112412","122114","122411","142112","142211","241211","221114","413111","241112","134111",
  "111242","121142","121241","114212","124112","124211","411212","421112","421211","212141",
  "214121","412121","111143","111341","131141","114113","114311","411113","411311","113141",
  "114131","311141","411131","211412","211214","211232","2331112"
];

export function encodeCode128B(value: string): { bars: { x: number; w: number }[]; totalWidth: number } {
  const clean = (value || "MBO0001")
    .split("")
    .map((ch) => {
      const code = ch.charCodeAt(0);
      return code >= 32 && code <= 126 ? code - 32 : 16; // fallback '0'
    });

  const codes = [104, ...clean]; // 104 = Start Code B
  let checksum = 104;
  for (let i = 1; i < codes.length; i++) {
    checksum += codes[i] * i;
  }
  codes.push(checksum % 103);
  codes.push(106); // Stop

  const bars: { x: number; w: number }[] = [];
  let cursor = 0;
  for (const sym of codes) {
    const pattern = CODE128_PATTERNS[sym] || CODE128_PATTERNS[0];
    for (let i = 0; i < pattern.length; i++) {
      const width = Number(pattern[i]);
      if (i % 2 === 0) {
        bars.push({ x: cursor, w: width });
      }
      cursor += width;
    }
  }
  return { bars, totalWidth: cursor };
}

// ============================================================
// jsPDF A4 Tax Invoice / Bill / Quote / Credit Note Generator
// ============================================================

export async function downloadBillingDocumentPdf(
  doc: BillingDocument,
  settings: BillingStoreSettings
) {
  const pdf = new jsPDF({ unit: "pt", format: "a4" });
  const pageWidth = pdf.internal.pageSize.getWidth();
  const pageHeight = pdf.internal.pageSize.getHeight();
  const margin = 36;
  const contentWidth = pageWidth - margin * 2;
  const heading = getDocumentHeading(doc);
  const isInterState =
    Boolean(normalizeState(doc.placeOfSupplyState)) &&
    Boolean(normalizeState(settings.state)) &&
    normalizeState(doc.placeOfSupplyState) !== normalizeState(settings.state);

  // Header Banner
  pdf.setFillColor(15, 23, 42);
  pdf.rect(0, 0, pageWidth, 88, "F");

  pdf.setTextColor(255, 255, 255);
  pdf.setFont("helvetica", "bold");
  pdf.setFontSize(14);
  pdf.text(settings.businessName.slice(0, 52), margin, 26);

  pdf.setFont("helvetica", "normal");
  pdf.setFontSize(8.5);
  pdf.setTextColor(203, 213, 225);
  const addrLine = [settings.address, settings.city, settings.state, settings.pinCode]
    .filter(Boolean)
    .join(", ");
  pdf.text(addrLine.slice(0, 80), margin, 42);
  pdf.text(
    `Ph: ${settings.phone}  |  Email: ${settings.email}${settings.gstin ? `  |  GSTIN: ${settings.gstin}` : ""}`,
    margin,
    55
  );
  if (settings.tagline) {
    pdf.text(settings.tagline, margin, 68);
  }

  // Right Document Title & Status Pill
  pdf.setTextColor(255, 255, 255);
  pdf.setFont("helvetica", "bold");
  pdf.setFontSize(15);
  pdf.text(heading, pageWidth - margin, 28, { align: "right" });
  pdf.setFontSize(10);
  pdf.text(`#${doc.docNumber}`, pageWidth - margin, 44, { align: "right" });
  pdf.setFont("helvetica", "normal");
  pdf.setFontSize(8.5);
  pdf.text(`Date: ${new Date(doc.docDate).toLocaleDateString("en-IN")}`, pageWidth - margin, 58, {
    align: "right",
  });

  const pillColor =
    doc.status === "PAID" || doc.status === "CONVERTED"
      ? [22, 163, 74]
      : doc.status === "CANCELLED"
      ? [220, 38, 38]
      : [217, 119, 6];
  pdf.setFillColor(pillColor[0], pillColor[1], pillColor[2]);
  pdf.roundedRect(pageWidth - margin - 76, 65, 76, 15, 3, 3, "F");
  pdf.setFont("helvetica", "bold");
  pdf.setFontSize(7.5);
  pdf.setTextColor(255, 255, 255);
  pdf.text(doc.status, pageWidth - margin - 38, 75, { align: "center" });

  let y = 104;

  // Billed To & Invoice Metadata Boxes
  const colW = (contentWidth - 12) / 2;
  pdf.setDrawColor(203, 213, 225);
  pdf.setFillColor(248, 250, 252);
  pdf.roundedRect(margin, y, colW, 74, 4, 4, "FD");
  pdf.roundedRect(margin + colW + 12, y, colW, 74, 4, 4, "FD");

  pdf.setFont("helvetica", "bold");
  pdf.setFontSize(8.5);
  pdf.setTextColor(30, 58, 138);
  pdf.text("BILLED TO / PARTY DETAILS", margin + 10, y + 14);
  pdf.text("DOCUMENT & SUPPLY INFO", margin + colW + 22, y + 14);

  pdf.setFont("helvetica", "bold");
  pdf.setFontSize(9.5);
  pdf.setTextColor(15, 23, 42);
  pdf.text(doc.partySnapshot.name.slice(0, 36), margin + 10, y + 29);

  pdf.setFont("helvetica", "normal");
  pdf.setFontSize(8.2);
  pdf.setTextColor(71, 85, 105);
  if (doc.partySnapshot.phone) {
    pdf.text(`Mobile: ${doc.partySnapshot.phone}`, margin + 10, y + 41);
  }
  const partyAddr = [
    doc.partySnapshot.billingAddress,
    doc.partySnapshot.city,
    doc.partySnapshot.state,
    doc.partySnapshot.pinCode,
  ]
    .filter(Boolean)
    .join(", ");
  const wrappedPartyAddr = pdf.splitTextToSize(partyAddr || "Counter / Local", colW - 20);
  pdf.text(wrappedPartyAddr.slice(0, 2), margin + 10, y + 53);
  if (doc.partySnapshot.gstin) {
    pdf.text(`GSTIN: ${doc.partySnapshot.gstin}`, margin + 10, y + 69);
  }

  const metaX = margin + colW + 22;
  pdf.text(`Doc Type: ${heading}`, metaX, y + 29);
  pdf.text(
    `Mode: ${doc.billingMode === "GST" ? "GST Tax Invoice" : "Non-GST Bill"} (${doc.saleChannel})`,
    metaX,
    y + 41
  );
  pdf.text(
    `Place of Supply: ${doc.placeOfSupplyState || settings.state} (${
      isInterState ? "Interstate IGST" : "Intrastate CGST+SGST"
    })`,
    metaX,
    y + 53
  );
  if (doc.dueDate) {
    pdf.text(`Due Date: ${new Date(doc.dueDate).toLocaleDateString("en-IN")}`, metaX, y + 65);
  }

  y += 90;

  // Itemized Table Header
  const drawTableHeader = () => {
    pdf.setFillColor(15, 23, 42);
    pdf.rect(margin, y, contentWidth, 22, "F");
    pdf.setTextColor(255, 255, 255);
    pdf.setFont("helvetica", "bold");
    pdf.setFontSize(7.5);
    pdf.text("#", margin + 6, y + 14);
    pdf.text("ITEM / DESCRIPTION", margin + 22, y + 14);
    pdf.text("HSN", margin + 190, y + 14);
    pdf.text("QTY", margin + 248, y + 14, { align: "right" });
    pdf.text("RATE", margin + 305, y + 14, { align: "right" });
    pdf.text("DISC", margin + 350, y + 14, { align: "right" });
    pdf.text("TAXABLE", margin + 408, y + 14, { align: "right" });
    pdf.text(isInterState ? "IGST" : "TAX", margin + 458, y + 14, { align: "right" });
    pdf.text("TOTAL", margin + contentWidth - 8, y + 14, { align: "right" });
    y += 22;
  };

  drawTableHeader();

  doc.lines.forEach((line, idx) => {
    if (y > pageHeight - 170) {
      pdf.addPage();
      y = 36;
      drawTableHeader();
    }
    const rowH = 22;
    if (idx % 2 === 1) {
      pdf.setFillColor(248, 250, 252);
      pdf.rect(margin, y, contentWidth, rowH, "F");
    }
    pdf.setDrawColor(226, 232, 240);
    pdf.line(margin, y + rowH, margin + contentWidth, y + rowH);

    pdf.setFont("helvetica", "normal");
    pdf.setFontSize(7.8);
    pdf.setTextColor(15, 23, 42);
    pdf.text(String(idx + 1), margin + 6, y + 14);
    pdf.setFont("helvetica", "bold");
    pdf.text(line.itemName.slice(0, 31), margin + 22, y + 14);
    pdf.setFont("helvetica", "normal");
    pdf.text(line.hsnSac || "-", margin + 190, y + 14);
    pdf.text(`${line.qty} ${line.unit}`, margin + 248, y + 14, { align: "right" });
    pdf.text(round2(line.unitRate).toFixed(2), margin + 305, y + 14, { align: "right" });
    pdf.text(
      line.discountAmount > 0 ? `-${round2(line.discountAmount).toFixed(2)}` : "-",
      margin + 350,
      y + 14,
      { align: "right" }
    );
    pdf.text(round2(line.taxableValue).toFixed(2), margin + 408, y + 14, { align: "right" });
    const lineTax = round2(line.cgstAmount + line.sgstAmount + line.igstAmount);
    pdf.text(
      lineTax > 0 ? `${lineTax.toFixed(2)} (${line.gstRate}%)` : "0%",
      margin + 458,
      y + 14,
      { align: "right" }
    );
    pdf.setFont("helvetica", "bold");
    pdf.text(formatPdfMoney(line.lineTotal), margin + contentWidth - 8, y + 14, { align: "right" });
    y += rowH;
  });

  y += 12;

  // HSN Summary Table when GST > 0
  if (doc.billingMode === "GST" && doc.totalTax > 0) {
    const hsnRows = computeDocHsnSummary(doc);
    if (y > pageHeight - 190) {
      pdf.addPage();
      y = 36;
    }
    pdf.setFont("helvetica", "bold");
    pdf.setFontSize(8);
    pdf.setTextColor(30, 58, 138);
    pdf.text("HSN / SAC TAX SUMMARY", margin, y + 10);
    y += 14;
    pdf.setFillColor(241, 245, 249);
    pdf.rect(margin, y, contentWidth, 18, "F");
    pdf.setFontSize(7.2);
    pdf.setTextColor(15, 23, 42);
    pdf.text("HSN/SAC", margin + 8, y + 12);
    pdf.text("TAXABLE VALUE", margin + 170, y + 12, { align: "right" });
    pdf.text("RATE", margin + 230, y + 12, { align: "right" });
    if (isInterState) {
      pdf.text("IGST", margin + 350, y + 12, { align: "right" });
    } else {
      pdf.text("CGST", margin + 310, y + 12, { align: "right" });
      pdf.text("SGST", margin + 390, y + 12, { align: "right" });
    }
    pdf.text("TOTAL TAX", margin + contentWidth - 8, y + 12, { align: "right" });
    y += 18;

    for (const h of hsnRows) {
      pdf.setFont("helvetica", "normal");
      pdf.line(margin, y + 16, margin + contentWidth, y + 16);
      pdf.text(h.hsnSac, margin + 8, y + 11);
      pdf.text(formatPdfMoney(h.taxableValue), margin + 170, y + 11, { align: "right" });
      pdf.text(`${h.gstRate}%`, margin + 230, y + 11, { align: "right" });
      if (isInterState) {
        pdf.text(formatPdfMoney(h.igstAmount), margin + 350, y + 11, { align: "right" });
      } else {
        pdf.text(formatPdfMoney(h.cgstAmount), margin + 310, y + 11, { align: "right" });
        pdf.text(formatPdfMoney(h.sgstAmount), margin + 390, y + 11, { align: "right" });
      }
      pdf.text(formatPdfMoney(h.totalTax), margin + contentWidth - 8, y + 11, { align: "right" });
      y += 16;
    }
    y += 12;
  }

  if (y > pageHeight - 175) {
    pdf.addPage();
    y = 36;
  }

  // Left: Dynamic UPI QR + Amount in Words + Terms | Right: Financial Totals
  const totalsW = 240;
  const leftW = contentWidth - totalsW - 14;
  const qrDataUrl =
    doc.balanceDue > 0 && settings.upiVpa
      ? await generateUpiQrDataUrl(
          settings.upiVpa,
          settings.upiMerchantName || settings.businessName,
          doc.balanceDue,
          doc.docNumber
        )
      : null;

  pdf.setDrawColor(203, 213, 225);
  pdf.setFillColor(248, 250, 252);
  pdf.roundedRect(margin + leftW + 14, y, totalsW, 134, 4, 4, "FD");

  const totRows: [string, string, boolean?][] = [
    ["Items Subtotal", formatPdfMoney(doc.itemsSubTotal)],
    ...(doc.additionalChargesTotal > 0
      ? [["Additional Charges", formatPdfMoney(doc.additionalChargesTotal)] as [string, string]]
      : []),
    ...(doc.billDiscountAmount > 0
      ? [["Bill Discount", `-${formatPdfMoney(doc.billDiscountAmount)}`] as [string, string]]
      : []),
    ...(doc.billingMode === "GST"
      ? isInterState
        ? [["IGST Total", formatPdfMoney(doc.igstTotal)] as [string, string]]
        : [
            ["CGST Total", formatPdfMoney(doc.cgstTotal)] as [string, string],
            ["SGST Total", formatPdfMoney(doc.sgstTotal)] as [string, string],
          ]
      : []),
    ...(doc.roundOff !== 0
      ? [
          [
            "Auto Round-Off",
            `${doc.roundOff >= 0 ? "+" : ""}${doc.roundOff.toFixed(2)}`,
          ] as [string, string],
        ]
      : []),
    ["GRAND TOTAL", formatPdfMoney(doc.grandTotal), true],
    ["Paid Amount", formatPdfMoney(doc.paidAmount)],
    ["BALANCE DUE", formatPdfMoney(doc.balanceDue), true],
  ];

  let ty = y + 16;
  const rx = margin + leftW + 24;
  const rrx = margin + contentWidth - 10;
  for (const [label, val, bold] of totRows) {
    pdf.setFont("helvetica", bold ? "bold" : "normal");
    pdf.setFontSize(bold ? 9.5 : 8.2);
    pdf.setTextColor(bold ? 15 : 71, bold ? 23 : 85, bold ? 42 : 105);
    pdf.text(label, rx, ty);
    pdf.text(val, rrx, ty, { align: "right" });
    ty += 15;
  }

  // Amount in words & UPI QR on left
  pdf.setFont("helvetica", "bold");
  pdf.setFontSize(8);
  pdf.setTextColor(30, 58, 138);
  pdf.text("AMOUNT IN WORDS", margin, y + 12);
  pdf.setFont("helvetica", "normal");
  pdf.setFontSize(8.2);
  pdf.setTextColor(15, 23, 42);
  const wordsLines = pdf.splitTextToSize(amountInIndianWords(doc.grandTotal), leftW);
  pdf.text(wordsLines, margin, y + 25);

  let ly = y + 25 + wordsLines.length * 11 + 8;
  if (qrDataUrl) {
    pdf.addImage(qrDataUrl, "PNG", margin, ly, 68, 68);
    pdf.setFont("helvetica", "bold");
    pdf.setFontSize(8);
    pdf.setTextColor(15, 23, 42);
    pdf.text("SCAN & PAY VIA UPI", margin + 76, ly + 14);
    pdf.setFont("helvetica", "normal");
    pdf.setFontSize(7.8);
    pdf.setTextColor(71, 85, 105);
    pdf.text(`UPI ID: ${settings.upiVpa}`, margin + 76, ly + 27);
    pdf.text(`Payee: ${settings.upiMerchantName || settings.businessName}`, margin + 76, ly + 39);
    pdf.text(`Due: ${formatPdfMoney(doc.balanceDue)}`, margin + 76, ly + 51);
  }

  y += 148;

  // Terms & Authorized Signatory
  pdf.setDrawColor(226, 232, 240);
  pdf.line(margin, y, pageWidth - margin, y);
  y += 14;
  pdf.setFont("helvetica", "bold");
  pdf.setFontSize(8);
  pdf.setTextColor(15, 23, 42);
  pdf.text("TERMS & CONDITIONS", margin, y);
  pdf.text(`For ${settings.businessName}`, pageWidth - margin, y, { align: "right" });

  pdf.setFont("helvetica", "normal");
  pdf.setFontSize(7.6);
  pdf.setTextColor(71, 85, 105);
  const termsLines = pdf.splitTextToSize(doc.terms || settings.termsAndConditions, 340);
  pdf.text(termsLines.slice(0, 5), margin, y + 12);
  pdf.text("Authorized Signatory", pageWidth - margin, y + 48, { align: "right" });

  pdf.save(`${doc.docNumber}.pdf`);
}

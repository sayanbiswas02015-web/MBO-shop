"use client";

import jsPDF from "jspdf";
import { AdminOrderRecord, OrderRecord } from "@/types/store";

function fmtRs(amount: number): string {
  return `Rs. ${Math.round(amount).toLocaleString("en-IN")}`;
}

export function downloadOrderBillPdf(order: OrderRecord | AdminOrderRecord) {
  const doc = new jsPDF({ unit: "pt", format: "a4" });
  const pageWidth = doc.internal.pageSize.getWidth(); // 595.28 pt
  const pageHeight = doc.internal.pageSize.getHeight(); // 841.89 pt
  const marginX = 40;
  const contentWidth = pageWidth - marginX * 2;

  const statusUpper = String(order.status || "Pending").toUpperCase();
  const isDelivered = statusUpper === "DELIVERED" || statusUpper === "COMPLETED";
  const isCancelled = statusUpper === "CANCELLED";
  const refundAmt = Math.max(0, Number(order.refundAmount || 0));
  const isRefunded = statusUpper === "REFUNDED" || refundAmt > 0;
  const advancePaidAmt = Math.max(0, Number(order.advancePaid || 0));
  const codBalanceDueAmt = Math.max(0, Number(order.codBalanceDue || 0));
  const isCodOrder = codBalanceDueAmt > 0 || String(order.paymentMethod || "").toLowerCase().includes("cod");
  const netFinalTotal = Math.max(0, order.total - refundAmt);

  let billHeading = "ORDER BILL";
  if (isCancelled) {
    billHeading = "CANCELLED ORDER BILL";
  } else if (statusUpper === "REFUNDED" || (refundAmt > 0 && !isCancelled)) {
    billHeading = "REFUND CREDIT BILL";
  } else if (isDelivered) {
    billHeading = "DELIVERY BILL";
  }

  // 1. Brand Header Banner
  doc.setFillColor(15, 23, 42);
  doc.rect(0, 0, pageWidth, 102, "F");

  // Top Left Store Branding
  doc.setTextColor(255, 255, 255);
  doc.setFont("helvetica", "bold");
  doc.setFontSize(15);
  doc.text("THE MYSTERY & BEAUTY OF THE OCEAN (MBO)", marginX, 34);

  doc.setFont("helvetica", "normal");
  doc.setFontSize(9);
  doc.setTextColor(203, 213, 225);
  doc.text("Milannagar, Rathtala, Kanchrapara, West Bengal - 743145", marginX, 51);
  doc.text("Phone: +91 8240087372  |  Email: themysteryandbeautyoftheocean@gmail.com", marginX, 65);
  doc.text("UPI: BHARATPE2E0V0J6X4F58370@unitype  |  Merchant: SOURAV PAUL", marginX, 79);

  // Top Right Bill Title & Status Pill
  doc.setTextColor(255, 255, 255);
  doc.setFont("helvetica", "bold");
  doc.setFontSize(13.5);
  doc.text(billHeading, pageWidth - marginX, 34, { align: "right" });
  doc.setFontSize(10);
  doc.text(`Bill #${order.orderId}`, pageWidth - marginX, 51, { align: "right" });

  if (isCancelled) {
    doc.setFillColor(220, 38, 38);
  } else if (isRefunded) {
    doc.setFillColor(217, 119, 6);
  } else if (isDelivered) {
    doc.setFillColor(22, 163, 74);
  } else {
    doc.setFillColor(37, 99, 235);
  }
  doc.roundedRect(pageWidth - marginX - 118, 62, 118, 21, 4, 4, "F");
  doc.setTextColor(255, 255, 255);
  doc.setFont("helvetica", "bold");
  doc.setFontSize(8.5);
  doc.text(`STATUS: ${statusUpper}`, pageWidth - marginX - 59, 75.5, { align: "center" });

  // 2. Two Aligned Metadata Boxes (Customer Info & Bill Summary)
  let y = 120;
  const colGap = 14;
  const leftBoxW = (contentWidth - colGap) / 2;
  const rightBoxX = marginX + leftBoxW + colGap;

  const channelLabel =
    order.saleChannel === "offline" ? "Offline (Counter Sale)" : "Online Storefront";
  const createdStr = new Date(order.createdAt).toLocaleString("en-IN");
  const updatedStr = new Date(order.updatedAt || order.createdAt).toLocaleString("en-IN");
  const fullAddr = `${order.address}, ${order.city}, ${order.state} - ${order.pinCode}`;
  const addrLines = doc.splitTextToSize(fullAddr, leftBoxW - 24);
  const payMethodLines = doc.splitTextToSize(`Mode: ${order.paymentMethod}`, leftBoxW - 24);
  const boxHeight = Math.max(96, 68 + Math.max(addrLines.length, payMethodLines.length) * 12);

  // Draw Left & Right Boxes
  doc.setFillColor(248, 250, 252);
  doc.setDrawColor(203, 213, 225);
  doc.setLineWidth(0.75);
  doc.roundedRect(marginX, y, leftBoxW, boxHeight, 5, 5, "FD");
  doc.roundedRect(rightBoxX, y, leftBoxW, boxHeight, 5, 5, "FD");

  // Left Box Content
  doc.setTextColor(15, 23, 42);
  doc.setFont("helvetica", "bold");
  doc.setFontSize(9.5);
  doc.text("BILLED TO / DELIVERY DETAILS", marginX + 12, y + 18);

  doc.setFont("helvetica", "bold");
  doc.setFontSize(9.5);
  doc.text(order.customerName || "Customer", marginX + 12, y + 34);
  doc.setFont("helvetica", "normal");
  doc.setFontSize(8.8);
  doc.setTextColor(51, 65, 85);
  doc.text(`Phone: ${order.phone}`, marginX + 12, y + 48);
  doc.text(`Email: ${order.email}`, marginX + 12, y + 61);
  doc.text(addrLines, marginX + 12, y + 74);

  // Right Box Content
  doc.setTextColor(15, 23, 42);
  doc.setFont("helvetica", "bold");
  doc.setFontSize(9.5);
  doc.text("BILL & ORDER INFORMATION", rightBoxX + 12, y + 18);

  doc.setFont("helvetica", "normal");
  doc.setFontSize(8.8);
  doc.setTextColor(51, 65, 85);
  doc.text(`Bill Date: ${createdStr}`, rightBoxX + 12, y + 34);
  doc.text(`Updated: ${updatedStr}`, rightBoxX + 12, y + 47);
  doc.text(`Channel: ${channelLabel}  |  Pay Status: ${order.paymentStatus || "Paid"}`, rightBoxX + 12, y + 60);
  doc.text(payMethodLines, rightBoxX + 12, y + 73);

  y += boxHeight + 18;

  // 3. Itemized Product Table
  const colIdxX = marginX + 10;
  const colNameX = marginX + 34;
  const colQtyX = marginX + 325;
  const colRateX = marginX + 415;
  const colAmtX = pageWidth - marginX - 10;

  const drawTableHeader = (topY: number) => {
    doc.setFillColor(15, 23, 42);
    doc.roundedRect(marginX, topY, contentWidth, 24, 3, 3, "F");
    doc.setTextColor(255, 255, 255);
    doc.setFont("helvetica", "bold");
    doc.setFontSize(8.8);
    doc.text("#", colIdxX, topY + 15.5);
    doc.text("PRODUCT & SIZE / UNIT", colNameX, topY + 15.5);
    doc.text("QTY", colQtyX, topY + 15.5, { align: "right" });
    doc.text("UNIT RATE", colRateX, topY + 15.5, { align: "right" });
    doc.text("AMOUNT", colAmtX, topY + 15.5, { align: "right" });
  };

  drawTableHeader(y);
  y += 28;

  order.items.forEach((item, index) => {
    const label = `${item.name} (${item.variationLabel || item.unitLabel})`;
    const wrapped = doc.splitTextToSize(label, 250);
    const rowHeight = Math.max(wrapped.length * 12, 14) + 10;

    if (y + rowHeight > pageHeight - 170) {
      doc.addPage();
      y = 44;
      drawTableHeader(y);
      y += 28;
    }

    if (index % 2 === 1) {
      doc.setFillColor(248, 250, 252);
      doc.rect(marginX, y - 4, contentWidth, rowHeight, "F");
    }

    doc.setTextColor(17, 17, 17);
    doc.setFont("helvetica", "normal");
    doc.setFontSize(9);
    doc.text(String(index + 1), colIdxX, y + 10);
    doc.text(wrapped, colNameX, y + 10);
    doc.text(String(item.quantity), colQtyX, y + 10, { align: "right" });
    doc.text(fmtRs(item.price), colRateX, y + 10, { align: "right" });
    doc.setFont("helvetica", "bold");
    doc.text(fmtRs(item.price * item.quantity), colAmtX, y + 10, { align: "right" });

    doc.setDrawColor(226, 232, 240);
    doc.setLineWidth(0.5);
    doc.line(marginX, y + rowHeight - 4, pageWidth - marginX, y + rowHeight - 4);
    y += rowHeight;
  });

  // 4. Right-Aligned Bill Summary Box
  if (y > pageHeight - 210) {
    doc.addPage();
    y = 48;
  }
  y += 14;

  const sumBoxX = marginX + 245;
  const sumBoxW = pageWidth - marginX - sumBoxX;
  const sumLabelX = sumBoxX + 12;
  const sumValX = pageWidth - marginX - 12;

  const summaryRows: { label: string; value: string; color?: [number, number, number]; bold?: boolean }[] = [
    { label: "Products Subtotal:", value: fmtRs(order.subtotal) },
    {
      label: "Delivery Charge:",
      value: order.shippingFee > 0 ? fmtRs(order.shippingFee) : "Informed via Call",
    },
  ];
  if (order.discount > 0) {
    summaryRows.push({
      label: `Discount${order.couponCode ? ` (${order.couponCode})` : ""}:`,
      value: `-${fmtRs(order.discount)}`,
      color: [22, 163, 74],
    });
  }
  summaryRows.push({
    label: refundAmt > 0 || isCancelled ? "Original Bill Total:" : "Bill Total:",
    value: fmtRs(order.total),
    bold: true,
  });

  if (isCodOrder && advancePaidAmt > 0) {
    summaryRows.push({
      label: "COD Advance Pre-Paid (50%):",
      value: fmtRs(advancePaidAmt),
      color: [22, 163, 74],
      bold: true,
    });
  }
  if (refundAmt > 0) {
    summaryRows.push({
      label: "Refunded / Credited:",
      value: `-${fmtRs(refundAmt)}`,
      color: [220, 38, 38],
      bold: true,
    });
  }

  let finalLabel = "Total Payable:";
  let finalValue = fmtRs(order.total);
  if (isCancelled && refundAmt === 0 && order.paymentStatus !== "Paid") {
    finalLabel = "Net Payable (Cancelled):";
    finalValue = fmtRs(0);
  } else if (refundAmt > 0) {
    finalLabel = "Net Settled Amount:";
    const basePaid = advancePaidAmt > 0 && order.paymentStatus === "Refunded" ? advancePaidAmt : order.total;
    finalValue = fmtRs(Math.max(0, basePaid - refundAmt));
  } else if (isDelivered) {
    finalLabel = "Delivered & Settled:";
    finalValue = fmtRs(order.total);
  } else if (isCodOrder && codBalanceDueAmt > 0) {
    finalLabel = "Balance Before Shipment:";
    finalValue = fmtRs(codBalanceDueAmt);
  }

  const sumBoxHeight = summaryRows.length * 16 + 44;
  doc.setFillColor(245, 247, 250);
  doc.setDrawColor(203, 213, 225);
  doc.roundedRect(sumBoxX, y, sumBoxW, sumBoxHeight, 5, 5, "FD");

  let sy = y + 18;
  summaryRows.forEach((row) => {
    doc.setFont("helvetica", row.bold ? "bold" : "normal");
    doc.setFontSize(9.2);
    if (row.color) {
      doc.setTextColor(row.color[0], row.color[1], row.color[2]);
    } else {
      doc.setTextColor(51, 65, 85);
    }
    doc.text(row.label, sumLabelX, sy);
    doc.text(row.value, sumValX, sy, { align: "right" });
    sy += 16;
  });

  doc.setDrawColor(15, 23, 42);
  doc.setLineWidth(0.9);
  doc.line(sumLabelX, sy - 6, sumValX, sy - 6);

  doc.setFont("helvetica", "bold");
  doc.setFontSize(11);
  doc.setTextColor(15, 23, 42);
  doc.text(finalLabel, sumLabelX, sy + 10);
  doc.text(finalValue, sumValX, sy + 10, { align: "right" });

  // 5. Status & Delivery Terms Notice Banner
  y += sumBoxHeight + 18;
  let noticeBg: [number, number, number] = [239, 246, 255];
  let noticeBorder: [number, number, number] = [191, 219, 254];
  let noticeFg: [number, number, number] = [30, 58, 138];
  let noticeText =
    order.shippingFee > 0
      ? `ORDER SCHEDULED: Maximum delivery time is 7 days. Tracking Ref: ${order.trackingNumber}.`
      : "DELIVERY TERMS: Delivery charges will apply and will be informed via phone call before order confirmation. Maximum delivery time: 7 days.";

  if (isCancelled) {
    noticeBg = [254, 242, 242];
    noticeBorder = [254, 202, 202];
    noticeFg = [185, 28, 28];
    noticeText =
      refundAmt > 0
        ? `CANCELLED & REFUNDED: Order voided, inventory stock restored, and ${fmtRs(refundAmt)} refund credited.`
        : "CANCELLED ORDER: Order cancelled and inventory stock restored. No balance payable.";
  } else if (isRefunded) {
    noticeBg = [255, 251, 235];
    noticeBorder = [253, 230, 138];
    noticeFg = [180, 83, 9];
    noticeText = `REFUND PROCESSED: ${fmtRs(refundAmt)} refunded. Net retained bill amount: ${fmtRs(netFinalTotal)}.`;
  } else if (isDelivered) {
    noticeBg = [240, 253, 244];
    noticeBorder = [187, 247, 208];
    noticeFg = [21, 128, 61];
    noticeText = `DELIVERED & FULFILLED: Completed via ${order.courierPartner} (Ref: ${order.trackingNumber}).`;
  }

  const noticeLines = doc.splitTextToSize(noticeText, contentWidth - 24);
  const noticeHeight = Math.max(32, noticeLines.length * 13 + 16);
  doc.setFillColor(noticeBg[0], noticeBg[1], noticeBg[2]);
  doc.setDrawColor(noticeBorder[0], noticeBorder[1], noticeBorder[2]);
  doc.roundedRect(marginX, y, contentWidth, noticeHeight, 4, 4, "FD");
  doc.setFont("helvetica", "bold");
  doc.setFontSize(8.8);
  doc.setTextColor(noticeFg[0], noticeFg[1], noticeFg[2]);
  doc.text(noticeLines, marginX + 12, y + 18);

  // 6. Footer on All Pages
  const totalPages = doc.getNumberOfPages();
  for (let p = 1; p <= totalPages; p++) {
    doc.setPage(p);
    doc.setDrawColor(226, 232, 240);
    doc.line(marginX, pageHeight - 48, pageWidth - marginX, pageHeight - 48);
    doc.setFont("helvetica", "normal");
    doc.setFontSize(8);
    doc.setTextColor(100, 116, 139);
    doc.text(
      "THE MYSTERY & BEAUTY OF THE OCEAN (MBO) · Maximum Delivery Time: 7 Days · 3-Hr DOA Unboxing Video Policy (+91 8240087372)",
      marginX,
      pageHeight - 32
    );
    doc.text(`Page ${p} of ${totalPages}`, pageWidth - marginX, pageHeight - 32, { align: "right" });
  }

  const suffix = isCancelled
    ? "-Cancelled"
    : isRefunded
    ? "-Refunded"
    : isDelivered
    ? "-Delivered"
    : "";
  doc.save(`MBO-Bill-${order.orderId}${suffix}.pdf`);
}

export const downloadOrderInvoicePdf = downloadOrderBillPdf;

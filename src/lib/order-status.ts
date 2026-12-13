export function getOrderStatusBadgeClass(status: string): string {
  const s = String(status || "").toLowerCase();
  if (s === "delivered" || s === "completed") {
    return "bg-emerald-100 text-[#16A34A]";
  }
  if (s === "cancelled") {
    return "bg-red-100 text-[#DC2626]";
  }
  if (s === "refunded") {
    return "bg-amber-100 text-amber-800";
  }
  if (s === "shipped" || s === "confirmed" || s === "processing") {
    return "bg-blue-100 text-[#1E3A8A]";
  }
  return "bg-slate-100 text-slate-700";
}

export function getInvoiceButtonLabel(status: string, refundAmount?: number): string {
  const s = String(status || "").toLowerCase();
  if (s === "cancelled") return "Download Cancelled Bill";
  if (s === "refunded" || Number(refundAmount || 0) > 0) return "Download Refund Bill";
  if (s === "delivered" || s === "completed") return "Download Delivered Bill";
  return "Download Bill";
}

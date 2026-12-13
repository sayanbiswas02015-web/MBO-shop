"use client";

import React, { useMemo, useState } from "react";
import {
  ArrowDownLeft,
  Edit3,
  FileText,
  MessageCircle,
  Plus,
  Search,
  UserCheck,
  X,
} from "lucide-react";
import { INDIAN_STATES_SHIPPING } from "@/data/shipping";
import { buildWhatsAppReminderUrl, formatMoney } from "@/lib/billing/printAndPdf";
import {
  BillingDocument,
  BillingParty,
  BillingStoreSettings,
  PartyStatementEntry,
  PaymentMode,
} from "@/types/billing";

interface PartiesLedgerTabProps {
  parties: BillingParty[];
  settings: BillingStoreSettings;
  onRefresh: () => Promise<void>;
  showToast: (msg: string) => void;
}

const EMPTY_PARTY = {
  name: "",
  phone: "",
  email: "",
  billingAddress: "",
  shippingAddress: "",
  city: "",
  state: "West Bengal",
  pinCode: "",
  gstin: "",
  openingBalance: "0",
  notes: "",
};

export default function PartiesLedgerTab({
  parties,
  settings,
  onRefresh,
  showToast,
}: PartiesLedgerTabProps) {
  const [search, setSearch] = useState("");
  const [partyModal, setPartyModal] = useState(false);
  const [editingParty, setEditingParty] = useState<BillingParty | null>(null);
  const [partyForm, setPartyForm] = useState(EMPTY_PARTY);
  const [savingParty, setSavingParty] = useState(false);

  // Slide-over Statement
  const [stmtParty, setStmtParty] = useState<BillingParty | null>(null);
  const [statement, setStatement] = useState<PartyStatementEntry[]>([]);
  const [openInvoices, setOpenInvoices] = useState<BillingDocument[]>([]);
  const [loadingStmt, setLoadingStmt] = useState(false);

  // Payment-In Modal
  const [payParty, setPayParty] = useState<BillingParty | null>(null);
  const [payOpenInvoices, setPayOpenInvoices] = useState<BillingDocument[]>([]);
  const [payAmount, setPayAmount] = useState("");
  const [payMode, setPayMode] = useState<PaymentMode>("CASH");
  const [payRef, setPayRef] = useState("");
  const [payNotes, setPayNotes] = useState("");
  const [autoFifo, setAutoFifo] = useState(true);
  const [manualAllocs, setManualAllocs] = useState<Record<string, string>>({});
  const [savingPay, setSavingPay] = useState(false);

  const sortedParties = useMemo(() => {
    const q = search.trim().toLowerCase();
    return [...parties]
      .filter((p) => {
        if (!q) return true;
        return (
          p.name.toLowerCase().includes(q) ||
          p.phone.toLowerCase().includes(q) ||
          p.gstin.toLowerCase().includes(q)
        );
      })
      .sort((a, b) => b.currentBalance - a.currentBalance);
  }, [parties, search]);

  const totalToCollect = useMemo(
    () => parties.reduce((s, p) => s + Math.max(0, p.currentBalance), 0),
    [parties]
  );

  const openPartyModalForCreate = () => {
    setEditingParty(null);
    setPartyForm({ ...EMPTY_PARTY, state: settings.state || "West Bengal" });
    setPartyModal(true);
  };

  const openPartyModalForEdit = (p: BillingParty) => {
    setEditingParty(p);
    setPartyForm({
      name: p.name,
      phone: p.phone,
      email: p.email,
      billingAddress: p.billingAddress,
      shippingAddress: p.shippingAddress,
      city: p.city,
      state: p.state || settings.state,
      pinCode: p.pinCode,
      gstin: p.gstin,
      openingBalance: String(p.openingBalance),
      notes: p.notes,
    });
    setPartyModal(true);
  };

  const handleSaveParty = async (e: React.FormEvent) => {
    e.preventDefault();
    setSavingParty(true);
    try {
      const res = await fetch(
        editingParty ? `/api/billing/parties/${editingParty.id}` : "/api/billing/parties",
        {
          method: editingParty ? "PUT" : "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            ...partyForm,
            openingBalance: Number(partyForm.openingBalance) || 0,
          }),
        }
      );
      const json = (await res.json()) as { error?: string };
      if (!res.ok) {
        showToast(json.error || "Could not save party.");
        return;
      }
      showToast(editingParty ? "Party updated!" : "New party added!");
      setPartyModal(false);
      await onRefresh();
    } finally {
      setSavingParty(false);
    }
  };

  const openStatementDrawer = async (p: BillingParty) => {
    setStmtParty(p);
    setLoadingStmt(true);
    try {
      const res = await fetch(`/api/billing/parties/${p.id}`, { cache: "no-store" });
      const json = (await res.json()) as {
        party?: BillingParty;
        statement?: PartyStatementEntry[];
        openInvoices?: BillingDocument[];
      };
      if (json.party) setStmtParty(json.party);
      setStatement(json.statement || []);
      setOpenInvoices(json.openInvoices || []);
    } finally {
      setLoadingStmt(false);
    }
  };

  const openPaymentInModal = async (p: BillingParty) => {
    setPayParty(p);
    setPayAmount(p.currentBalance > 0 ? String(p.currentBalance) : "");
    setPayMode("CASH");
    setPayRef("");
    setPayNotes("");
    setAutoFifo(true);
    setManualAllocs({});
    const res = await fetch(`/api/billing/parties/${p.id}`, { cache: "no-store" });
    const json = (await res.json()) as { openInvoices?: BillingDocument[] };
    setPayOpenInvoices(json.openInvoices || []);
  };

  const handleRecordPaymentIn = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!payParty) return;
    const amt = Number(payAmount) || 0;
    if (amt <= 0) {
      showToast("Enter payment amount greater than 0.");
      return;
    }

    const allocations = autoFifo
      ? undefined
      : Object.entries(manualAllocs)
          .map(([documentId, v]) => ({ documentId, amount: Number(v) || 0 }))
          .filter((a) => a.amount > 0);

    setSavingPay(true);
    try {
      const res = await fetch("/api/billing/payments", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          partyId: payParty.id,
          amount: amt,
          mode: payMode,
          referenceNo: payRef,
          notes: payNotes,
          autoAllocateFifo: autoFifo,
          allocations,
        }),
      });
      const json = (await res.json()) as { error?: string; payment?: { receiptNumber: string } };
      if (!res.ok) {
        showToast(json.error || "Failed to record payment.");
        return;
      }
      showToast(`Payment ${json.payment?.receiptNumber || ""} recorded & invoices updated!`);
      setPayParty(null);
      await onRefresh();
      if (stmtParty && stmtParty.id === payParty.id) {
        await openStatementDrawer(payParty);
      }
    } finally {
      setSavingPay(false);
    }
  };

  return (
    <div className="space-y-6">
      {/* Top Toolbar */}
      <div className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-slate-200 bg-white p-4 shadow-xs">
        <div className="flex flex-wrap items-center gap-3">
          <div className="relative">
            <Search className="pointer-events-none absolute left-3 top-2.5 h-4 w-4 text-slate-400" />
            <input
              type="text"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Search party name, mobile, GSTIN..."
              className="h-9 w-64 rounded-lg border border-slate-300 pl-9 pr-3 text-xs outline-hidden focus:border-[#1E3A8A]"
            />
          </div>
          <div className="rounded-xl bg-red-50 px-3 py-1.5 text-xs font-extrabold text-[#DC2626] tabular-nums">
            Total To Collect: {formatMoney(totalToCollect)}
          </div>
        </div>

        <button
          type="button"
          onClick={openPartyModalForCreate}
          className="inline-flex items-center gap-1.5 rounded-xl bg-[#0F172A] px-4 py-2 text-xs font-extrabold text-white hover:bg-[#1E3A8A]"
        >
          <Plus className="h-4 w-4" />
          Add Party
        </button>
      </div>

      {/* Parties List Table */}
      <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-xs">
        <div className="overflow-x-auto">
          <table className="w-full min-w-[740px] text-left text-xs tabular-nums">
            <thead className="border-b border-slate-200 bg-[#F8FAFC] uppercase text-slate-500">
              <tr>
                <th className="px-3 py-2.5">Party Name</th>
                <th className="px-3 py-2.5">Phone / State</th>
                <th className="px-3 py-2.5">GSTIN</th>
                <th className="px-3 py-2.5 text-right">Opening Bal</th>
                <th className="px-3 py-2.5 text-right">To Collect Balance</th>
                <th className="px-3 py-2.5 text-right">Actions</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {sortedParties.map((p) => (
                <tr key={p.id} className="hover:bg-slate-50">
                  <td className="px-3 py-3">
                    <div className="flex items-center gap-1.5 font-extrabold text-[#0F172A]">
                      {p.name}
                      {p.isDefaultWalkIn && (
                        <span className="inline-flex items-center gap-0.5 rounded bg-slate-100 px-1.5 py-0.5 text-[10px] font-bold text-slate-600">
                          <UserCheck className="h-3 w-3" /> Default
                        </span>
                      )}
                    </div>
                    {p.billingAddress && (
                      <div className="text-[11px] text-slate-500">{p.billingAddress}</div>
                    )}
                  </td>
                  <td className="px-3 py-3">
                    <div className="font-semibold text-slate-800">{p.phone || "-"}</div>
                    <div className="text-[11px] text-slate-500">{p.state || "-"}</div>
                  </td>
                  <td className="px-3 py-3 font-mono text-slate-700">{p.gstin || "-"}</td>
                  <td className="px-3 py-3 text-right">{formatMoney(p.openingBalance)}</td>
                  <td className="px-3 py-3 text-right">
                    <span
                      className={`text-sm font-extrabold ${
                        p.currentBalance > 0
                          ? "text-[#DC2626]"
                          : p.currentBalance < 0
                          ? "text-[#16A34A]"
                          : "text-slate-600"
                      }`}
                    >
                      {formatMoney(p.currentBalance)}
                    </span>
                  </td>
                  <td className="px-3 py-3 text-right">
                    <div className="inline-flex flex-wrap justify-end gap-1.5">
                      <button
                        type="button"
                        onClick={() => openStatementDrawer(p)}
                        className="inline-flex items-center gap-1 rounded-lg border border-slate-300 bg-white px-2.5 py-1.5 text-[11px] font-bold text-[#0F172A] hover:border-[#1E3A8A]"
                      >
                        <FileText className="h-3.5 w-3.5" />
                        Statement
                      </button>
                      <button
                        type="button"
                        onClick={() => openPaymentInModal(p)}
                        className="inline-flex items-center gap-1 rounded-lg bg-[#16A34A] px-2.5 py-1.5 text-[11px] font-bold text-white hover:bg-[#15803D]"
                      >
                        <ArrowDownLeft className="h-3.5 w-3.5" />
                        Payment-In
                      </button>
                      {p.currentBalance > 0 && (
                        <a
                          href={buildWhatsAppReminderUrl(p, settings)}
                          target="_blank"
                          rel="noopener noreferrer"
                          title="Send Payment Reminder on WhatsApp"
                          className="inline-flex items-center gap-1 rounded-lg border border-emerald-300 bg-emerald-50 px-2.5 py-1.5 text-[11px] font-bold text-[#16A34A] hover:bg-emerald-100"
                        >
                          <MessageCircle className="h-3.5 w-3.5" />
                          Remind
                        </a>
                      )}
                      <button
                        type="button"
                        onClick={() => openPartyModalForEdit(p)}
                        className="rounded-lg border border-slate-300 bg-white p-1.5 text-slate-700 hover:border-[#1E3A8A]"
                      >
                        <Edit3 className="h-3.5 w-3.5" />
                      </button>
                    </div>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>

      {/* Add / Edit Party Modal */}
      {partyModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/55 p-4 backdrop-blur-xs">
          <form
            onSubmit={handleSaveParty}
            className="max-h-[90vh] w-full max-w-xl overflow-y-auto rounded-2xl border border-slate-200 bg-white p-5 shadow-2xl"
          >
            <div className="flex items-center justify-between border-b border-slate-200 pb-3">
              <h3 className="font-[family-name:var(--font-outfit)] text-lg font-extrabold text-[#0F172A]">
                {editingParty ? `Edit Party: ${editingParty.name}` : "Add New Party / Buyer"}
              </h3>
              <button
                type="button"
                onClick={() => setPartyModal(false)}
                className="rounded-lg p-1 text-slate-400 hover:bg-slate-100"
              >
                <X className="h-4 w-4" />
              </button>
            </div>
            <div className="mt-4 grid grid-cols-1 gap-3 text-xs sm:grid-cols-2">
              <div className="sm:col-span-2">
                <label className="mb-1 block font-bold text-slate-700">Party Name *</label>
                <input
                  type="text"
                  required
                  value={partyForm.name}
                  onChange={(e) => setPartyForm({ ...partyForm, name: e.target.value })}
                  className="h-9 w-full rounded-lg border border-slate-300 px-3 text-sm font-semibold"
                />
              </div>
              <div>
                <label className="mb-1 block font-bold text-slate-700">Phone / WhatsApp</label>
                <input
                  type="text"
                  value={partyForm.phone}
                  onChange={(e) => setPartyForm({ ...partyForm, phone: e.target.value })}
                  className="h-9 w-full rounded-lg border border-slate-300 px-3"
                />
              </div>
              <div>
                <label className="mb-1 block font-bold text-slate-700">Email</label>
                <input
                  type="email"
                  value={partyForm.email}
                  onChange={(e) => setPartyForm({ ...partyForm, email: e.target.value })}
                  className="h-9 w-full rounded-lg border border-slate-300 px-3"
                />
              </div>
              <div className="sm:col-span-2">
                <label className="mb-1 block font-bold text-slate-700">Billing Address</label>
                <input
                  type="text"
                  value={partyForm.billingAddress}
                  onChange={(e) => setPartyForm({ ...partyForm, billingAddress: e.target.value })}
                  className="h-9 w-full rounded-lg border border-slate-300 px-3"
                />
              </div>
              <div>
                <label className="mb-1 block font-bold text-slate-700">City</label>
                <input
                  type="text"
                  value={partyForm.city}
                  onChange={(e) => setPartyForm({ ...partyForm, city: e.target.value })}
                  className="h-9 w-full rounded-lg border border-slate-300 px-3"
                />
              </div>
              <div>
                <label className="mb-1 block font-bold text-slate-700">State (Place of Supply)</label>
                <select
                  value={partyForm.state}
                  onChange={(e) => setPartyForm({ ...partyForm, state: e.target.value })}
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
                <label className="mb-1 block font-bold text-slate-700">GSTIN (Optional)</label>
                <input
                  type="text"
                  value={partyForm.gstin}
                  onChange={(e) =>
                    setPartyForm({ ...partyForm, gstin: e.target.value.toUpperCase() })
                  }
                  className="h-9 w-full rounded-lg border border-slate-300 px-3 font-mono uppercase"
                />
              </div>
              <div>
                <label className="mb-1 block font-bold text-slate-700">
                  Opening Balance (₹ To Collect)
                </label>
                <input
                  type="number"
                  step="any"
                  value={partyForm.openingBalance}
                  onChange={(e) => setPartyForm({ ...partyForm, openingBalance: e.target.value })}
                  className="h-9 w-full rounded-lg border border-slate-300 px-3 font-bold"
                />
              </div>
            </div>
            <div className="mt-5 flex justify-end gap-2 border-t border-slate-200 pt-3">
              <button
                type="button"
                onClick={() => setPartyModal(false)}
                className="rounded-xl border border-slate-300 px-4 py-2 text-xs font-bold"
              >
                Cancel
              </button>
              <button
                type="submit"
                disabled={savingParty}
                className="rounded-xl bg-[#0F172A] px-5 py-2 text-xs font-extrabold text-white hover:bg-[#1E3A8A]"
              >
                {savingParty ? "Saving..." : "Save Party"}
              </button>
            </div>
          </form>
        </div>
      )}

      {/* Payment-In Settlement Modal */}
      {payParty && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/55 p-4 backdrop-blur-xs">
          <form
            onSubmit={handleRecordPaymentIn}
            className="max-h-[92vh] w-full max-w-lg overflow-y-auto rounded-2xl border border-slate-200 bg-white p-5 shadow-2xl"
          >
            <div className="flex items-center justify-between border-b border-slate-200 pb-3">
              <div>
                <h3 className="font-[family-name:var(--font-outfit)] text-base font-extrabold text-[#0F172A]">
                  Record Payment-In: {payParty.name}
                </h3>
                <p className="text-xs font-bold text-[#DC2626] tabular-nums">
                  Current To Collect Balance: {formatMoney(payParty.currentBalance)}
                </p>
              </div>
              <button
                type="button"
                onClick={() => setPayParty(null)}
                className="rounded-lg p-1 text-slate-400 hover:bg-slate-100"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            <div className="mt-4 space-y-3 text-xs">
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="mb-1 block font-bold text-slate-700">Amount Received (₹) *</label>
                  <input
                    type="number"
                    step="any"
                    min={0.01}
                    required
                    value={payAmount}
                    onChange={(e) => setPayAmount(e.target.value)}
                    className="h-9 w-full rounded-lg border border-slate-300 px-3 text-sm font-extrabold"
                  />
                </div>
                <div>
                  <label className="mb-1 block font-bold text-slate-700">Payment Mode</label>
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

              <div>
                <label className="mb-1 block font-bold text-slate-700">Reference / UTR (Optional)</label>
                <input
                  type="text"
                  value={payRef}
                  onChange={(e) => setPayRef(e.target.value)}
                  className="h-9 w-full rounded-lg border border-slate-300 px-3 font-mono"
                />
              </div>

              <label className="flex items-center gap-2 rounded-xl bg-[#F8FAFC] p-2.5 font-bold text-slate-800">
                <input
                  type="checkbox"
                  checked={autoFifo}
                  onChange={(e) => setAutoFifo(e.target.checked)}
                />
                Auto-Allocate Payment to Oldest Unpaid Invoices (FIFO)
              </label>

              {!autoFifo && payOpenInvoices.length > 0 && (
                <div className="space-y-1.5 rounded-xl border border-slate-200 p-3">
                  <div className="font-bold text-[#0F172A]">Manual Invoice Allocation</div>
                  {payOpenInvoices.map((inv) => (
                    <div key={inv.id} className="flex items-center justify-between gap-2">
                      <span>
                        <strong className="font-mono">{inv.docNumber}</strong> (Due:{" "}
                        {formatMoney(inv.balanceDue)})
                      </span>
                      <input
                        type="number"
                        step="any"
                        min={0}
                        max={inv.balanceDue}
                        value={manualAllocs[inv.id] || ""}
                        onChange={(e) =>
                          setManualAllocs((m) => ({ ...m, [inv.id]: e.target.value }))
                        }
                        placeholder="0.00"
                        className="h-7 w-24 rounded border border-slate-300 px-2 text-right font-bold"
                      />
                    </div>
                  ))}
                </div>
              )}

              <div>
                <label className="mb-1 block font-bold text-slate-700">Notes</label>
                <input
                  type="text"
                  value={payNotes}
                  onChange={(e) => setPayNotes(e.target.value)}
                  className="h-9 w-full rounded-lg border border-slate-300 px-3"
                />
              </div>
            </div>

            <div className="mt-5 flex justify-end gap-2 border-t border-slate-200 pt-3">
              <button
                type="button"
                onClick={() => setPayParty(null)}
                className="rounded-xl border border-slate-300 px-4 py-2 text-xs font-bold"
              >
                Cancel
              </button>
              <button
                type="submit"
                disabled={savingPay}
                className="rounded-xl bg-[#16A34A] px-5 py-2 text-xs font-extrabold text-white hover:bg-[#15803D]"
              >
                {savingPay ? "Recording..." : "Save Payment-In"}
              </button>
            </div>
          </form>
        </div>
      )}

      {/* Slide-over Party Statement Drawer */}
      {stmtParty && (
        <div className="fixed inset-0 z-50 flex justify-end bg-slate-900/45 backdrop-blur-xs">
          <div className="flex h-full w-full max-w-2xl flex-col bg-white shadow-2xl">
            <div className="flex items-center justify-between border-b border-slate-200 bg-[#0F172A] px-5 py-4 text-white">
              <div>
                <h3 className="font-[family-name:var(--font-outfit)] text-lg font-extrabold">
                  {stmtParty.name} — Party Khata Statement
                </h3>
                <p className="text-xs text-slate-300 tabular-nums">
                  {stmtParty.phone || "No phone"} · Current Receivable Balance:{" "}
                  <strong className="text-amber-300">
                    {formatMoney(stmtParty.currentBalance)}
                  </strong>
                </p>
              </div>
              <button
                type="button"
                onClick={() => setStmtParty(null)}
                className="rounded-lg p-1.5 text-slate-300 hover:bg-white/10 hover:text-white"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            <div className="flex flex-wrap items-center gap-2 border-b border-slate-200 bg-[#F8FAFC] px-5 py-3 text-xs">
              <button
                type="button"
                onClick={() => openPaymentInModal(stmtParty)}
                className="inline-flex items-center gap-1 rounded-lg bg-[#16A34A] px-3 py-1.5 font-bold text-white hover:bg-[#15803D]"
              >
                <ArrowDownLeft className="h-3.5 w-3.5" />
                Record Payment-In
              </button>
              {stmtParty.currentBalance > 0 && (
                <a
                  href={buildWhatsAppReminderUrl(stmtParty, settings)}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="inline-flex items-center gap-1 rounded-lg border border-emerald-300 bg-white px-3 py-1.5 font-bold text-[#16A34A] hover:bg-emerald-50"
                >
                  <MessageCircle className="h-3.5 w-3.5" />
                  Send Payment Reminder on WhatsApp
                </a>
              )}
              {openInvoices.length > 0 && (
                <span className="ml-auto font-bold text-amber-700">
                  {openInvoices.length} Unpaid/Partial Invoice(s)
                </span>
              )}
            </div>

            <div className="flex-1 overflow-y-auto p-5">
              {loadingStmt ? (
                <p className="py-8 text-center text-xs text-slate-500">Loading ledger...</p>
              ) : (
                <table className="w-full text-left text-xs tabular-nums">
                  <thead className="border-b border-slate-200 bg-[#F8FAFC] uppercase text-slate-500">
                    <tr>
                      <th className="px-2.5 py-2">Date</th>
                      <th className="px-2.5 py-2">Ref / Entry</th>
                      <th className="px-2.5 py-2 text-right">Debit (+)</th>
                      <th className="px-2.5 py-2 text-right">Credit (-)</th>
                      <th className="px-2.5 py-2 text-right">Running Bal</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100">
                    {statement.length === 0 ? (
                      <tr>
                        <td colSpan={5} className="px-3 py-6 text-center text-slate-400">
                          No ledger entries recorded yet.
                        </td>
                      </tr>
                    ) : (
                      statement.map((row) => (
                        <tr key={row.id}>
                          <td className="whitespace-nowrap px-2.5 py-2.5 text-slate-500">
                            {new Date(row.date).toLocaleDateString("en-IN")}
                          </td>
                          <td className="px-2.5 py-2.5">
                            <div className="font-mono font-bold text-[#0F172A]">
                              {row.referenceNo}
                            </div>
                            <div className="text-[11px] text-slate-500">{row.description}</div>
                          </td>
                          <td className="px-2.5 py-2.5 text-right font-bold text-[#DC2626]">
                            {row.debit > 0 ? `+${formatMoney(row.debit)}` : "-"}
                          </td>
                          <td className="px-2.5 py-2.5 text-right font-bold text-[#16A34A]">
                            {row.credit > 0 ? `-${formatMoney(row.credit)}` : "-"}
                          </td>
                          <td className="px-2.5 py-2.5 text-right font-extrabold text-[#0F172A]">
                            {formatMoney(row.runningBalance)}
                          </td>
                        </tr>
                      ))
                    )}
                  </tbody>
                </table>
              )}
            </div>
          </div>
        </div>
      )}
    </div>
  );
}

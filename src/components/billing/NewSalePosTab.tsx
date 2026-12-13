"use client";

import React, { useCallback, useEffect, useMemo, useRef, useState } from "react";
import {
  Barcode,
  FilePlus2,
  Minus,
  Plus,
  Printer,
  QrCode,
  Save,
  Search,
  ShoppingCart,
  Trash2,
  UserPlus,
  X,
} from "lucide-react";
import { INDIAN_STATES_SHIPPING } from "@/data/shipping";
import { computeBillingDocument, round2 } from "@/lib/billing/billingCalculator";
import { formatMoney, generateUpiQrDataUrl } from "@/lib/billing/printAndPdf";
import {
  AdditionalCharge,
  BillingDocument,
  BillingDocumentLineInput,
  BillingItem,
  BillingMode,
  BillingParty,
  BillingStoreSettings,
  DiscountType,
  DocumentType,
  PaymentMode,
  PrintFormat,
  TaxType,
  TenderInput,
} from "@/types/billing";

const DRAFTS_STORAGE_KEY = "mbo_billing_drafts_v1";

export interface DraftBill {
  draftId: string;
  label: string;
  editingDocId: string | null;
  sourceDocId: string | null;
  docType: DocumentType;
  docDate: string;
  dueDate: string;
  partyId: string;
  placeOfSupplyState: string;
  billingMode: BillingMode;
  saleChannel: "POS" | "INVOICE";
  lines: BillingDocumentLineInput[];
  additionalCharges: AdditionalCharge[];
  billDiscountType: DiscountType;
  billDiscountValue: number;
  tenders: TenderInput[];
  notes: string;
}

function createEmptyDraft(
  idx: number,
  settings: BillingStoreSettings,
  walkInPartyId: string
): DraftBill {
  return {
    draftId: `draft-${Date.now()}-${idx}`,
    label: `Bill #${idx}`,
    editingDocId: null,
    sourceDocId: null,
    docType: "SALE_INVOICE",
    docDate: new Date().toISOString().slice(0, 10),
    dueDate: "",
    partyId: walkInPartyId,
    placeOfSupplyState: settings.state || "West Bengal",
    billingMode: settings.defaultBillingMode,
    saleChannel: "POS",
    lines: [],
    additionalCharges: [],
    billDiscountType: "FLAT",
    billDiscountValue: 0,
    tenders: [],
    notes: "",
  };
}

interface NewSalePosTabProps {
  settings: BillingStoreSettings;
  parties: BillingParty[];
  items: BillingItem[];
  editingOrReturnSeed: {
    mode: "edit" | "return";
    doc: BillingDocument;
    nonce: number;
  } | null;
  onClearSeed: () => void;
  onRefresh: () => Promise<void>;
  onSavedAndPrint: (doc: BillingDocument, fmt: PrintFormat) => void;
  showToast: (msg: string) => void;
}

export default function NewSalePosTab({
  settings,
  parties,
  items,
  editingOrReturnSeed,
  onClearSeed,
  onRefresh,
  onSavedAndPrint,
  showToast,
}: NewSalePosTabProps) {
  const walkInPartyId =
    parties.find((p) => p.isDefaultWalkIn)?.id || parties[0]?.id || "party-walkin";

  const [uiMode, setUiMode] = useState<"POS" | "CLASSIC">("POS");
  const [drafts, setDrafts] = useState<DraftBill[]>(() => [
    createEmptyDraft(1, settings, walkInPartyId),
  ]);
  const [activeDraftIdx, setActiveDraftIdx] = useState(0);
  const [hydratedDrafts, setHydratedDrafts] = useState(false);

  // POS Catalog Search / Barcode
  const [itemQuery, setItemQuery] = useState("");
  const [itemCat, setItemCat] = useState("all");
  const [saving, setSaving] = useState(false);

  // Quick Inline Modals (+ Add Party, + Add Item)
  const [quickPartyModal, setQuickPartyModal] = useState(false);
  const [qpName, setQpName] = useState("");
  const [qpPhone, setQpPhone] = useState("");
  const [qpState, setQpState] = useState(settings.state || "West Bengal");
  const [qpGstin, setQpGstin] = useState("");

  const [quickItemModal, setQuickItemModal] = useState(false);
  const [qiName, setQiName] = useState("");
  const [qiRate, setQiRate] = useState("100");
  const [qiUnit, setQiUnit] = useState("PCS");
  const [qiGst, setQiGst] = useState<0 | 5 | 12 | 18 | 28>(0);
  const [qiStock, setQiStock] = useState("10");

  const [upiQrUrl, setUpiQrUrl] = useState<string | null>(null);

  const searchInputRef = useRef<HTMLInputElement | null>(null);
  const partySelectRef = useRef<HTMLSelectElement | null>(null);

  // Hydrate drafts from localStorage after mount (SSR-safe)
  useEffect(() => {
    try {
      const raw = localStorage.getItem(DRAFTS_STORAGE_KEY);
      if (raw) {
        const parsed = JSON.parse(raw) as DraftBill[];
        if (Array.isArray(parsed) && parsed.length > 0) {
          setDrafts(parsed.slice(0, 5));
        }
      }
    } catch {
      // ignore storage errors
    } finally {
      setHydratedDrafts(true);
    }
  }, []);

  useEffect(() => {
    if (!hydratedDrafts) return;
    try {
      localStorage.setItem(DRAFTS_STORAGE_KEY, JSON.stringify(drafts));
    } catch {
      // ignore quota errors
    }
  }, [drafts, hydratedDrafts]);

  // Apply Edit Document or Credit Note Return seed passed from Documents Register
  useEffect(() => {
    if (!editingOrReturnSeed) return;
    const { mode, doc } = editingOrReturnSeed;
    const isReturn = mode === "return";
    const seededDraft: DraftBill = {
      draftId: `seed-${doc.id}-${editingOrReturnSeed.nonce}`,
      label: isReturn ? `Return ${doc.docNumber}` : `Edit ${doc.docNumber}`,
      editingDocId: isReturn ? null : doc.id,
      sourceDocId: isReturn ? doc.id : doc.sourceDocId,
      docType: isReturn ? "CREDIT_NOTE" : doc.docType,
      docDate: doc.docDate.slice(0, 10),
      dueDate: doc.dueDate ? doc.dueDate.slice(0, 10) : "",
      partyId: doc.partyId,
      placeOfSupplyState: doc.placeOfSupplyState || settings.state,
      billingMode: doc.billingMode,
      saleChannel: "INVOICE",
      lines: doc.lines.map((l) => ({
        itemId: l.itemId,
        itemName: l.itemName,
        hsnSac: l.hsnSac,
        batchNo: l.batchNo,
        qty: l.qty,
        unit: l.unit,
        unitConversionFactor: l.unitConversionFactor,
        unitRate: l.unitRate,
        taxType: l.taxType,
        discountType: l.discountType,
        discountValue: l.discountValue,
        gstRate: l.gstRate,
      })),
      additionalCharges: isReturn ? [] : doc.additionalCharges,
      billDiscountType: doc.billDiscountType,
      billDiscountValue: isReturn ? 0 : doc.billDiscountValue,
      tenders: [],
      notes: isReturn ? `Sales return against ${doc.docNumber}` : doc.notes,
    };
    setUiMode("CLASSIC");
    setDrafts((prev) => {
      const next = [...prev.slice(0, 4), seededDraft];
      setActiveDraftIdx(next.length - 1);
      return next;
    });
    onClearSeed();
  }, [editingOrReturnSeed, onClearSeed, settings.state]);

  const activeDraft = drafts[activeDraftIdx] || drafts[0];

  const updateActiveDraft = useCallback(
    (updater: (cur: DraftBill) => DraftBill) => {
      setDrafts((prev) =>
        prev.map((d, i) => (i === activeDraftIdx ? updater(d) : d))
      );
    },
    [activeDraftIdx]
  );

  // Live calculation preview using the exact same pure calculator engine
  const calc = useMemo(
    () =>
      computeBillingDocument({
        docType: activeDraft.docType,
        billingMode: activeDraft.billingMode,
        placeOfSupplyState: activeDraft.placeOfSupplyState,
        storeState: settings.state,
        autoRoundOff: settings.autoRoundOff,
        lines: activeDraft.lines,
        additionalCharges: activeDraft.additionalCharges,
        billDiscountType: activeDraft.billDiscountType,
        billDiscountValue: activeDraft.billDiscountValue,
        tenders: activeDraft.tenders,
      }),
    [activeDraft, settings.state, settings.autoRoundOff]
  );

  // Live scannable UPI QR preview in tender box
  const upiTenderAmount = useMemo(() => {
    const u = activeDraft.tenders
      .filter((t) => t.mode === "UPI")
      .reduce((s, t) => s + (Number(t.amount) || 0), 0);
    return u > 0 ? u : calc.balanceDue > 0 ? calc.balanceDue : calc.grandTotal;
  }, [activeDraft.tenders, calc.balanceDue, calc.grandTotal]);

  useEffect(() => {
    let active = true;
    if (!settings.upiVpa || upiTenderAmount <= 0) {
      setUpiQrUrl(null);
      return;
    }
    generateUpiQrDataUrl(
      settings.upiVpa,
      settings.upiMerchantName || settings.businessName,
      upiTenderAmount,
      activeDraft.label
    ).then((url) => {
      if (active) setUpiQrUrl(url);
    });
    return () => {
      active = false;
    };
  }, [settings.upiVpa, settings.upiMerchantName, settings.businessName, upiTenderAmount, activeDraft.label]);

  const addItemToDraft = useCallback(
    (item: BillingItem) => {
      updateActiveDraft((cur) => {
        const idx = cur.lines.findIndex(
          (l) => l.itemId === item.id && l.unit === item.baseUnit
        );
        if (idx >= 0) {
          const updated = cur.lines.map((l, i) =>
            i === idx ? { ...l, qty: round2(l.qty + 1) } : l
          );
          return { ...cur, lines: updated };
        }
        const newLine: BillingDocumentLineInput = {
          itemId: item.id,
          itemName: item.name,
          hsnSac: item.hsnSac,
          batchNo: item.batchNo,
          qty: 1,
          unit: item.baseUnit,
          unitConversionFactor: 1,
          unitRate: item.salePrice,
          taxType: item.taxType,
          discountType: "PERCENT",
          discountValue: 0,
          gstRate: item.gstRate,
        };
        return { ...cur, lines: [...cur.lines, newLine] };
      });
    },
    [updateActiveDraft]
  );

  const handleSaveDocument = useCallback(
    async (andPrint: boolean) => {
      if (activeDraft.lines.length === 0) {
        showToast("Add at least one item before saving.");
        return;
      }
      setSaving(true);
      try {
        const isEdit = Boolean(activeDraft.editingDocId);
        const url = isEdit
          ? `/api/billing/documents/${activeDraft.editingDocId}`
          : "/api/billing/documents";
        const res = await fetch(url, {
          method: isEdit ? "PUT" : "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            docType: activeDraft.docType,
            docDate: activeDraft.docDate
              ? new Date(activeDraft.docDate).toISOString()
              : new Date().toISOString(),
            dueDate: activeDraft.dueDate
              ? new Date(activeDraft.dueDate).toISOString()
              : null,
            partyId: activeDraft.partyId,
            placeOfSupplyState: activeDraft.placeOfSupplyState,
            billingMode: activeDraft.billingMode,
            saleChannel: uiMode === "POS" ? "POS" : "INVOICE",
            lines: activeDraft.lines,
            additionalCharges: activeDraft.additionalCharges,
            billDiscountType: activeDraft.billDiscountType,
            billDiscountValue: activeDraft.billDiscountValue,
            tenders: activeDraft.tenders,
            sourceDocId: activeDraft.sourceDocId,
            notes: activeDraft.notes,
          }),
        });
        const json = (await res.json()) as { document?: BillingDocument; error?: string };
        if (!res.ok || !json.document) {
          showToast(json.error || "Could not save document.");
          return;
        }
        showToast(
          `${isEdit ? "Updated" : "Saved"} #${json.document.docNumber} (${json.document.status})!`
        );

        // Reset current draft tab cleanly after successful save
        setDrafts((prev) => {
          const fresh = createEmptyDraft(activeDraftIdx + 1, settings, walkInPartyId);
          return prev.map((d, i) => (i === activeDraftIdx ? fresh : d));
        });

        await onRefresh();
        if (andPrint) {
          onSavedAndPrint(
            json.document,
            uiMode === "POS" ? "THERMAL_80MM" : settings.defaultPrintFormat || "A4"
          );
        }
      } finally {
        setSaving(false);
      }
    },
    [activeDraft, activeDraftIdx, onRefresh, onSavedAndPrint, settings, showToast, uiMode, walkInPartyId]
  );

  // Keyboard shortcuts: F2 search, F4 party, F8 toggle POS/Classic, Ctrl+S save, Ctrl+P save & print
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === "F2") {
        e.preventDefault();
        searchInputRef.current?.focus();
      } else if (e.key === "F4") {
        e.preventDefault();
        partySelectRef.current?.focus();
      } else if (e.key === "F8") {
        e.preventDefault();
        setUiMode((m) => (m === "POS" ? "CLASSIC" : "POS"));
      } else if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === "s") {
        e.preventDefault();
        handleSaveDocument(false);
      } else if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === "p") {
        e.preventDefault();
        handleSaveDocument(true);
      }
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [handleSaveDocument]);

  const itemCategories = useMemo(
    () => Array.from(new Set(items.map((i) => i.category).filter(Boolean))),
    [items]
  );

  const filteredCatalog = useMemo(() => {
    const q = itemQuery.trim().toLowerCase();
    return items.filter((it) => {
      if (!it.isActive) return false;
      if (itemCat !== "all" && it.category !== itemCat) return false;
      if (!q) return true;
      return (
        it.name.toLowerCase().includes(q) ||
        it.barcode.toLowerCase().includes(q) ||
        it.sku.toLowerCase().includes(q)
      );
    });
  }, [items, itemQuery, itemCat]);

  const handleBarcodeEnter = (e: React.KeyboardEvent<HTMLInputElement>) => {
    if (e.key !== "Enter") return;
    e.preventDefault();
    const q = itemQuery.trim().toLowerCase();
    if (!q) return;
    const exactMatch = items.find(
      (i) => i.isActive && (i.barcode.toLowerCase() === q || i.sku.toLowerCase() === q)
    );
    const chosen = exactMatch || (filteredCatalog.length === 1 ? filteredCatalog[0] : null);
    if (chosen) {
      addItemToDraft(chosen);
      setItemQuery("");
      showToast(`Added ${chosen.name}`);
    }
  };

  const handleLineUnitChange = (lineIdx: number, nextUnit: string) => {
    const line = activeDraft.lines[lineIdx];
    const master = items.find((i) => i.id === line.itemId);
    if (!master) {
      updateActiveDraft((cur) => ({
        ...cur,
        lines: cur.lines.map((l, i) => (i === lineIdx ? { ...l, unit: nextUnit } : l)),
      }));
      return;
    }
    const isSec = master.secondaryUnit && nextUnit === master.secondaryUnit;
    const factor = isSec ? master.conversionFactor : 1;
    const rate = isSec
      ? master.secondarySalePrice ?? round2(master.salePrice * master.conversionFactor)
      : master.salePrice;

    updateActiveDraft((cur) => ({
      ...cur,
      lines: cur.lines.map((l, i) =>
        i === lineIdx
          ? { ...l, unit: nextUnit, unitConversionFactor: factor, unitRate: rate }
          : l
      ),
    }));
  };

  const handleQuickCreateParty = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!qpName.trim()) return;
    const res = await fetch("/api/billing/parties", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        name: qpName,
        phone: qpPhone,
        state: qpState,
        gstin: qpGstin,
      }),
    });
    const json = (await res.json()) as { party?: BillingParty; error?: string };
    if (!res.ok || !json.party) {
      showToast(json.error || "Could not create party.");
      return;
    }
    await onRefresh();
    updateActiveDraft((cur) => ({
      ...cur,
      partyId: json.party!.id,
      placeOfSupplyState: json.party!.state || cur.placeOfSupplyState,
    }));
    setQpName("");
    setQpPhone("");
    setQpGstin("");
    setQuickPartyModal(false);
    showToast(`Party "${json.party.name}" added & selected!`);
  };

  const handleQuickCreateItem = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!qiName.trim()) return;
    const res = await fetch("/api/billing/items", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        name: qiName,
        salePrice: Number(qiRate) || 0,
        baseUnit: qiUnit,
        gstRate: qiGst,
        stockQty: Number(qiStock) || 0,
      }),
    });
    const json = (await res.json()) as { item?: BillingItem; error?: string };
    if (!res.ok || !json.item) {
      showToast(json.error || "Could not create item.");
      return;
    }
    await onRefresh();
    addItemToDraft(json.item);
    setQiName("");
    setQuickItemModal(false);
    showToast(`Item "${json.item.name}" created & added to bill!`);
  };

  return (
    <div className="space-y-4">
      {/* Multi-Bill Draft Bar + Dual Mode Switcher (F8) */}
      <div className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-slate-200 bg-white p-3 shadow-xs">
        <div className="flex flex-wrap items-center gap-1.5">
          {drafts.map((d, idx) => (
            <div
              key={d.draftId}
              className={`inline-flex items-center gap-1.5 rounded-lg border px-2.5 py-1.5 text-xs font-bold transition-colors ${
                idx === activeDraftIdx
                  ? "border-[#0F172A] bg-[#0F172A] text-white"
                  : "border-slate-200 bg-[#F8FAFC] text-slate-700 hover:bg-slate-100"
              }`}
            >
              <button type="button" onClick={() => setActiveDraftIdx(idx)}>
                {d.label} ({d.lines.length})
              </button>
              {drafts.length > 1 && (
                <button
                  type="button"
                  aria-label="Close draft"
                  onClick={() => {
                    setDrafts((prev) => prev.filter((_, i) => i !== idx));
                    setActiveDraftIdx((i) => Math.max(0, i >= idx ? i - 1 : i));
                  }}
                  className="opacity-70 hover:opacity-100"
                >
                  <X className="h-3 w-3" />
                </button>
              )}
            </div>
          ))}
          {drafts.length < 5 && (
            <button
              type="button"
              onClick={() => {
                const next = createEmptyDraft(drafts.length + 1, settings, walkInPartyId);
                setDrafts((prev) => [...prev, next]);
                setActiveDraftIdx(drafts.length);
              }}
              className="inline-flex items-center gap-1 rounded-lg border border-dashed border-slate-300 px-2.5 py-1.5 text-xs font-bold text-slate-600 hover:border-[#1E3A8A] hover:text-[#1E3A8A]"
            >
              <Plus className="h-3.5 w-3.5" /> Hold Bill ({drafts.length}/5)
            </button>
          )}
        </div>

        <div className="flex flex-wrap items-center gap-2 text-xs">
          <span className="hidden text-[11px] text-slate-400 xl:inline">
            Shortcuts: <strong>F2</strong> Search · <strong>F4</strong> Party ·{" "}
            <strong>F8</strong> Mode · <strong>Ctrl+S</strong> Save · <strong>Ctrl+P</strong> Print
          </span>
          <div className="inline-flex rounded-xl border border-slate-200 bg-[#F8FAFC] p-0.5">
            <button
              type="button"
              onClick={() => setUiMode("POS")}
              className={`inline-flex items-center gap-1.5 rounded-lg px-3 py-1.5 font-extrabold ${
                uiMode === "POS"
                  ? "bg-[#0F172A] text-white"
                  : "text-slate-600 hover:text-[#0F172A]"
              }`}
            >
              <ShoppingCart className="h-3.5 w-3.5" />
              POS Counter
            </button>
            <button
              type="button"
              onClick={() => setUiMode("CLASSIC")}
              className={`inline-flex items-center gap-1.5 rounded-lg px-3 py-1.5 font-extrabold ${
                uiMode === "CLASSIC"
                  ? "bg-[#0F172A] text-white"
                  : "text-slate-600 hover:text-[#0F172A]"
              }`}
            >
              <FilePlus2 className="h-3.5 w-3.5" />
              Classic Invoice
            </button>
          </div>
        </div>
      </div>

      {/* Document Meta Header Row (Doc Type, Date, Party, Place of Supply, GST Mode) */}
      <div className="grid grid-cols-1 gap-3 rounded-2xl border border-slate-200 bg-white p-4 text-xs shadow-xs sm:grid-cols-2 lg:grid-cols-6">
        <div>
          <label className="mb-1 block font-bold text-slate-600">Document Type</label>
          <select
            disabled={Boolean(activeDraft.editingDocId)}
            value={activeDraft.docType}
            onChange={(e) =>
              updateActiveDraft((cur) => ({
                ...cur,
                docType: e.target.value as DocumentType,
              }))
            }
            className="h-9 w-full rounded-lg border border-slate-300 bg-white px-2.5 font-extrabold text-[#0F172A]"
          >
            <option value="SALE_INVOICE">Sale Invoice</option>
            <option value="ESTIMATE">Estimate / Quote</option>
            <option value="PROFORMA">Proforma Invoice</option>
            <option value="DELIVERY_CHALLAN">Delivery Challan</option>
            <option value="CREDIT_NOTE">Credit Note (Return)</option>
          </select>
        </div>

        <div className="lg:col-span-2">
          <div className="mb-1 flex items-center justify-between">
            <label className="font-bold text-slate-600">Party / Customer (F4)</label>
            <button
              type="button"
              onClick={() => setQuickPartyModal(true)}
              className="inline-flex items-center gap-0.5 font-bold text-[#1E3A8A] hover:underline"
            >
              <UserPlus className="h-3 w-3" /> + Add Party
            </button>
          </div>
          <select
            ref={partySelectRef}
            value={activeDraft.partyId}
            onChange={(e) => {
              const chosen = parties.find((p) => p.id === e.target.value);
              updateActiveDraft((cur) => ({
                ...cur,
                partyId: e.target.value,
                placeOfSupplyState: chosen?.state || cur.placeOfSupplyState,
              }));
            }}
            className="h-9 w-full rounded-lg border border-slate-300 bg-white px-2.5 font-bold text-[#0F172A]"
          >
            {parties.map((p) => (
              <option key={p.id} value={p.id}>
                {p.name}
                {p.phone ? ` (${p.phone})` : ""}
                {p.currentBalance > 0 ? ` — Due: ₹${p.currentBalance}` : ""}
              </option>
            ))}
          </select>
        </div>

        <div>
          <label className="mb-1 block font-bold text-slate-600">Place of Supply State</label>
          <select
            value={activeDraft.placeOfSupplyState}
            onChange={(e) =>
              updateActiveDraft((cur) => ({ ...cur, placeOfSupplyState: e.target.value }))
            }
            className="h-9 w-full rounded-lg border border-slate-300 bg-white px-2.5 font-bold"
          >
            {INDIAN_STATES_SHIPPING.map((s) => (
              <option key={s.code} value={s.name}>
                {s.name}
              </option>
            ))}
          </select>
        </div>

        <div>
          <label className="mb-1 block font-bold text-slate-600">Tax Mode</label>
          <select
            value={activeDraft.billingMode}
            onChange={(e) =>
              updateActiveDraft((cur) => ({
                ...cur,
                billingMode: e.target.value as BillingMode,
              }))
            }
            className="h-9 w-full rounded-lg border border-slate-300 bg-white px-2.5 font-bold"
          >
            <option value="NON_GST">NON-GST Bill</option>
            <option value="GST">GST Invoice ({calc.isInterState ? "IGST" : "CGST+SGST"})</option>
          </select>
        </div>

        <div>
          <label className="mb-1 block font-bold text-slate-600">Document Date</label>
          <input
            type="date"
            value={activeDraft.docDate}
            onChange={(e) =>
              updateActiveDraft((cur) => ({ ...cur, docDate: e.target.value }))
            }
            className="h-9 w-full rounded-lg border border-slate-300 px-2.5 font-bold"
          />
        </div>
      </div>

      {/* Main Split Body */}
      <div className="grid grid-cols-1 gap-5 lg:grid-cols-12">
        {/* LEFT PANE: Item Catalog (POS) OR Full Table (CLASSIC) */}
        <div
          className={`space-y-4 ${
            uiMode === "POS" ? "lg:col-span-6" : "lg:col-span-8"
          }`}
        >
          {uiMode === "POS" ? (
            <div className="rounded-2xl border border-slate-200 bg-white p-4 shadow-xs">
              <div className="flex flex-wrap items-center gap-2">
                <div className="relative flex-1">
                  <Barcode className="pointer-events-none absolute left-3 top-2.5 h-4 w-4 text-slate-400" />
                  <input
                    ref={searchInputRef}
                    type="text"
                    value={itemQuery}
                    onChange={(e) => setItemQuery(e.target.value)}
                    onKeyDown={handleBarcodeEnter}
                    placeholder="Scan Barcode / Search Item or SKU (F2 + Enter to add)..."
                    className="h-9 w-full rounded-lg border border-slate-300 pl-9 pr-3 text-xs font-semibold outline-hidden focus:border-[#1E3A8A]"
                  />
                </div>
                <button
                  type="button"
                  onClick={() => setQuickItemModal(true)}
                  className="inline-flex items-center gap-1 rounded-lg border border-slate-300 bg-[#F8FAFC] px-3 py-2 text-xs font-bold text-[#0F172A] hover:border-[#1E3A8A]"
                >
                  <Plus className="h-3.5 w-3.5" /> Item
                </button>
              </div>

              {/* Category Pills */}
              <div className="mt-3 flex flex-wrap gap-1.5">
                <button
                  type="button"
                  onClick={() => setItemCat("all")}
                  className={`rounded-full px-3 py-1 text-[11px] font-bold ${
                    itemCat === "all"
                      ? "bg-[#0F172A] text-white"
                      : "bg-slate-100 text-slate-700 hover:bg-slate-200"
                  }`}
                >
                  All
                </button>
                {itemCategories.map((cat) => (
                  <button
                    key={cat}
                    type="button"
                    onClick={() => setItemCat(cat)}
                    className={`rounded-full px-3 py-1 text-[11px] font-bold ${
                      itemCat === cat
                        ? "bg-[#0F172A] text-white"
                        : "bg-slate-100 text-slate-700 hover:bg-slate-200"
                    }`}
                  >
                    {cat}
                  </button>
                ))}
              </div>

              {/* Clickable Item Cards */}
              <div className="mt-3 grid max-h-[540px] grid-cols-2 gap-2.5 overflow-y-auto sm:grid-cols-3">
                {filteredCatalog.map((it) => {
                  const isOut = it.trackStock && it.stockQty <= 0;
                  const isLow =
                    it.trackStock && !isOut && it.stockQty <= it.lowStockThreshold;
                  return (
                    <button
                      key={it.id}
                      type="button"
                      onClick={() => addItemToDraft(it)}
                      className="flex flex-col justify-between rounded-xl border border-slate-200 bg-[#F8FAFC] p-3 text-left transition-all hover:border-[#1E3A8A] hover:bg-white hover:shadow-xs"
                    >
                      <div>
                        <div className="line-clamp-2 text-xs font-extrabold text-[#0F172A]">
                          {it.name}
                        </div>
                        <div className="mt-0.5 font-mono text-[10px] text-slate-500">
                          {it.sku}
                        </div>
                      </div>
                      <div className="mt-2 flex items-end justify-between gap-1 tabular-nums">
                        <span className="text-sm font-extrabold text-[#1E3A8A]">
                          {formatMoney(it.salePrice)}
                        </span>
                        {it.trackStock && (
                          <span
                            className={`rounded px-1.5 py-0.5 text-[10px] font-extrabold ${
                              isOut
                                ? "bg-red-100 text-[#DC2626]"
                                : isLow
                                ? "bg-amber-100 text-amber-800"
                                : "bg-emerald-100 text-[#16A34A]"
                            }`}
                          >
                            {it.stockQty} {it.baseUnit}
                          </span>
                        )}
                      </div>
                    </button>
                  );
                })}
              </div>
            </div>
          ) : (
            /* CLASSIC VYAPAR-STYLE ITEMIZED TABLE */
            <div className="rounded-2xl border border-slate-200 bg-white p-4 shadow-xs">
              <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
                <div className="relative flex-1 min-w-[240px]">
                  <Search className="pointer-events-none absolute left-3 top-2.5 h-4 w-4 text-slate-400" />
                  <input
                    ref={searchInputRef}
                    type="text"
                    value={itemQuery}
                    onChange={(e) => setItemQuery(e.target.value)}
                    onKeyDown={handleBarcodeEnter}
                    placeholder="Scan Barcode / Search Item to add row (Enter)..."
                    className="h-9 w-full rounded-lg border border-slate-300 pl-9 pr-3 text-xs outline-hidden focus:border-[#1E3A8A]"
                  />
                  {itemQuery.trim() && filteredCatalog.length > 0 && (
                    <div className="absolute left-0 right-0 top-10 z-20 max-h-56 overflow-y-auto rounded-xl border border-slate-200 bg-white shadow-xl">
                      {filteredCatalog.slice(0, 8).map((it) => (
                        <button
                          key={it.id}
                          type="button"
                          onClick={() => {
                            addItemToDraft(it);
                            setItemQuery("");
                          }}
                          className="flex w-full items-center justify-between border-b border-slate-100 px-3 py-2 text-left text-xs hover:bg-slate-50"
                        >
                          <span className="font-bold text-[#0F172A]">
                            {it.name} <span className="text-slate-400">({it.sku})</span>
                          </span>
                          <span className="font-extrabold text-[#1E3A8A] tabular-nums">
                            {formatMoney(it.salePrice)} · Stock: {it.stockQty}
                          </span>
                        </button>
                      ))}
                    </div>
                  )}
                </div>
                <div className="flex gap-2">
                  <button
                    type="button"
                    onClick={() => setQuickItemModal(true)}
                    className="inline-flex items-center gap-1 rounded-lg border border-slate-300 bg-[#F8FAFC] px-3 py-2 text-xs font-bold text-[#0F172A]"
                  >
                    <Plus className="h-3.5 w-3.5" /> New Master Item
                  </button>
                  <button
                    type="button"
                    onClick={() =>
                      updateActiveDraft((cur) => ({
                        ...cur,
                        lines: [
                          ...cur.lines,
                          {
                            itemId: null,
                            itemName: "Custom Item / Service",
                            hsnSac: "",
                            qty: 1,
                            unit: "PCS",
                            unitConversionFactor: 1,
                            unitRate: 0,
                            taxType: settings.defaultTaxType,
                            discountType: "PERCENT",
                            discountValue: 0,
                            gstRate: 0,
                          },
                        ],
                      }))
                    }
                    className="inline-flex items-center gap-1 rounded-lg bg-[#0F172A] px-3 py-2 text-xs font-bold text-white"
                  >
                    <Plus className="h-3.5 w-3.5" /> Add Custom Row
                  </button>
                </div>
              </div>

              <div className="overflow-x-auto">
                <table className="w-full min-w-[780px] text-left text-xs tabular-nums">
                  <thead className="border-b border-slate-200 bg-[#F8FAFC] text-[10px] uppercase text-slate-500">
                    <tr>
                      <th className="px-2 py-2">#</th>
                      <th className="px-2 py-2">Item</th>
                      <th className="px-2 py-2">HSN</th>
                      <th className="px-2 py-2 text-right">Qty</th>
                      <th className="px-2 py-2">Unit</th>
                      <th className="px-2 py-2 text-right">Rate</th>
                      <th className="px-2 py-2 text-right">Disc</th>
                      <th className="px-2 py-2 text-right">Tax</th>
                      <th className="px-2 py-2 text-right">Total</th>
                      <th className="px-2 py-2"></th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100">
                    {activeDraft.lines.length === 0 ? (
                      <tr>
                        <td colSpan={10} className="px-3 py-8 text-center text-slate-400">
                          Search and add items above or click &ldquo;Add Custom Row&rdquo;.
                        </td>
                      </tr>
                    ) : (
                      activeDraft.lines.map((line, i) => {
                        const master = items.find((m) => m.id === line.itemId);
                        const comp = calc.lines[i];
                        const rowTax = comp
                          ? round2(comp.cgstAmount + comp.sgstAmount + comp.igstAmount)
                          : 0;
                        return (
                          <tr key={i}>
                            <td className="px-2 py-2">{i + 1}</td>
                            <td className="px-2 py-2">
                              <input
                                type="text"
                                value={line.itemName}
                                onChange={(e) =>
                                  updateActiveDraft((cur) => ({
                                    ...cur,
                                    lines: cur.lines.map((l, idx) =>
                                      idx === i ? { ...l, itemName: e.target.value } : l
                                    ),
                                  }))
                                }
                                className="h-8 w-44 rounded border border-slate-200 px-2 font-bold"
                              />
                            </td>
                            <td className="px-2 py-2">
                              <input
                                type="text"
                                value={line.hsnSac || ""}
                                onChange={(e) =>
                                  updateActiveDraft((cur) => ({
                                    ...cur,
                                    lines: cur.lines.map((l, idx) =>
                                      idx === i ? { ...l, hsnSac: e.target.value } : l
                                    ),
                                  }))
                                }
                                className="h-8 w-16 rounded border border-slate-200 px-1.5 font-mono"
                              />
                            </td>
                            <td className="px-2 py-2">
                              <input
                                type="number"
                                step="any"
                                min={0.01}
                                value={line.qty}
                                onChange={(e) =>
                                  updateActiveDraft((cur) => ({
                                    ...cur,
                                    lines: cur.lines.map((l, idx) =>
                                      idx === i ? { ...l, qty: Number(e.target.value) || 0 } : l
                                    ),
                                  }))
                                }
                                className="h-8 w-16 rounded border border-slate-200 px-1.5 text-right font-bold"
                              />
                            </td>
                            <td className="px-2 py-2">
                              {master && master.secondaryUnit ? (
                                <select
                                  value={line.unit}
                                  onChange={(e) => handleLineUnitChange(i, e.target.value)}
                                  className="h-8 rounded border border-slate-200 bg-white px-1 font-bold"
                                >
                                  <option value={master.baseUnit}>{master.baseUnit}</option>
                                  <option value={master.secondaryUnit}>{master.secondaryUnit}</option>
                                </select>
                              ) : (
                                <span className="font-bold">{line.unit}</span>
                              )}
                            </td>
                            <td className="px-2 py-2">
                              <input
                                type="number"
                                step="any"
                                min={0}
                                value={line.unitRate}
                                onChange={(e) =>
                                  updateActiveDraft((cur) => ({
                                    ...cur,
                                    lines: cur.lines.map((l, idx) =>
                                      idx === i
                                        ? { ...l, unitRate: Number(e.target.value) || 0 }
                                        : l
                                    ),
                                  }))
                                }
                                className="h-8 w-20 rounded border border-slate-200 px-1.5 text-right font-bold"
                              />
                            </td>
                            <td className="px-2 py-2">
                              <div className="flex items-center gap-1">
                                <input
                                  type="number"
                                  step="any"
                                  min={0}
                                  value={line.discountValue}
                                  onChange={(e) =>
                                    updateActiveDraft((cur) => ({
                                      ...cur,
                                      lines: cur.lines.map((l, idx) =>
                                        idx === i
                                          ? { ...l, discountValue: Number(e.target.value) || 0 }
                                          : l
                                      ),
                                    }))
                                  }
                                  className="h-8 w-14 rounded border border-slate-200 px-1 text-right"
                                />
                                <select
                                  value={line.discountType}
                                  onChange={(e) =>
                                    updateActiveDraft((cur) => ({
                                      ...cur,
                                      lines: cur.lines.map((l, idx) =>
                                        idx === i
                                          ? { ...l, discountType: e.target.value as DiscountType }
                                          : l
                                      ),
                                    }))
                                  }
                                  className="h-8 rounded border border-slate-200 bg-white px-1 text-[10px] font-bold"
                                >
                                  <option value="PERCENT">%</option>
                                  <option value="FLAT">₹</option>
                                </select>
                              </div>
                            </td>
                            <td className="px-2 py-2">
                              <div className="flex flex-col items-end gap-0.5">
                                <select
                                  disabled={activeDraft.billingMode === "NON_GST"}
                                  value={line.gstRate}
                                  onChange={(e) =>
                                    updateActiveDraft((cur) => ({
                                      ...cur,
                                      lines: cur.lines.map((l, idx) =>
                                        idx === i ? { ...l, gstRate: Number(e.target.value) } : l
                                      ),
                                    }))
                                  }
                                  className="h-7 rounded border border-slate-200 bg-white px-1 text-[11px] font-bold"
                                >
                                  {[0, 5, 12, 18, 28].map((r) => (
                                    <option key={r} value={r}>
                                      {r}%
                                    </option>
                                  ))}
                                </select>
                                {rowTax > 0 && (
                                  <span className="text-[10px] text-slate-500">
                                    ₹{rowTax.toFixed(2)}
                                  </span>
                                )}
                              </div>
                            </td>
                            <td className="px-2 py-2 text-right font-extrabold text-[#0F172A]">
                              {formatMoney(comp?.lineTotal || 0)}
                            </td>
                            <td className="px-2 py-2 text-right">
                              <button
                                type="button"
                                onClick={() =>
                                  updateActiveDraft((cur) => ({
                                    ...cur,
                                    lines: cur.lines.filter((_, idx) => idx !== i),
                                  }))
                                }
                                className="rounded p-1 text-[#DC2626] hover:bg-red-50"
                              >
                                <Trash2 className="h-3.5 w-3.5" />
                              </button>
                            </td>
                          </tr>
                        );
                      })
                    )}
                  </tbody>
                </table>
              </div>
            </div>
          )}
        </div>

        {/* RIGHT PANE: POS Cart Lines, Charges, Tenders & Totals */}
        <div
          className={`space-y-4 ${
            uiMode === "POS" ? "lg:col-span-6" : "lg:col-span-4"
          }`}
        >
          {/* Compact Cart Lines in POS Mode */}
          {uiMode === "POS" && (
            <div className="rounded-2xl border border-slate-200 bg-white p-4 shadow-xs">
              <div className="flex items-center justify-between border-b border-slate-100 pb-2">
                <h3 className="text-sm font-extrabold text-[#0F172A]">
                  Active Bill Items ({activeDraft.lines.length})
                </h3>
                {activeDraft.lines.length > 0 && (
                  <button
                    type="button"
                    onClick={() => updateActiveDraft((cur) => ({ ...cur, lines: [] }))}
                    className="text-xs font-bold text-[#DC2626] hover:underline"
                  >
                    Clear Items
                  </button>
                )}
              </div>

              <div className="mt-2 max-h-64 divide-y divide-slate-100 overflow-y-auto">
                {activeDraft.lines.length === 0 ? (
                  <p className="py-6 text-center text-xs text-slate-400">
                    Click items on the left or scan barcode to start billing.
                  </p>
                ) : (
                  activeDraft.lines.map((line, i) => {
                    const master = items.find((m) => m.id === line.itemId);
                    const comp = calc.lines[i];
                    return (
                      <div key={i} className="flex items-center justify-between gap-2 py-2.5 text-xs">
                        <div className="min-w-0 flex-1">
                          <div className="truncate font-bold text-[#0F172A]">{line.itemName}</div>
                          <div className="mt-0.5 flex flex-wrap items-center gap-2 text-[11px] text-slate-500">
                            <span>@{formatMoney(line.unitRate)}</span>
                            {master?.secondaryUnit ? (
                              <select
                                value={line.unit}
                                onChange={(e) => handleLineUnitChange(i, e.target.value)}
                                className="rounded border border-slate-300 bg-white px-1 py-0.5 text-[10px] font-bold text-[#1E3A8A]"
                              >
                                <option value={master.baseUnit}>{master.baseUnit}</option>
                                <option value={master.secondaryUnit}>{master.secondaryUnit}</option>
                              </select>
                            ) : (
                              <span>/ {line.unit}</span>
                            )}
                            {line.gstRate > 0 && activeDraft.billingMode === "GST" && (
                              <span>GST {line.gstRate}%</span>
                            )}
                          </div>
                        </div>

                        <div className="flex items-center gap-1 rounded-lg border border-slate-200 bg-[#F8FAFC] p-0.5">
                          <button
                            type="button"
                            onClick={() =>
                              updateActiveDraft((cur) => ({
                                ...cur,
                                lines: cur.lines
                                  .map((l, idx) =>
                                    idx === i ? { ...l, qty: round2(l.qty - 1) } : l
                                  )
                                  .filter((l) => l.qty > 0),
                              }))
                            }
                            className="rounded p-1 hover:bg-white"
                          >
                            <Minus className="h-3 w-3" />
                          </button>
                          <span className="w-8 text-center font-extrabold tabular-nums">
                            {line.qty}
                          </span>
                          <button
                            type="button"
                            onClick={() =>
                              updateActiveDraft((cur) => ({
                                ...cur,
                                lines: cur.lines.map((l, idx) =>
                                  idx === i ? { ...l, qty: round2(l.qty + 1) } : l
                                ),
                              }))
                            }
                            className="rounded p-1 hover:bg-white"
                          >
                            <Plus className="h-3 w-3" />
                          </button>
                        </div>

                        <div className="w-20 text-right font-extrabold text-[#0F172A] tabular-nums">
                          {formatMoney(comp?.lineTotal || 0)}
                        </div>
                      </div>
                    );
                  })
                )}
              </div>
            </div>
          )}

          {/* Charges, Discount, Totals & Split Payment Tenders */}
          <div className="sticky top-4 space-y-3 rounded-2xl border border-slate-200 bg-white p-4 text-xs shadow-sm">
            {/* Additional Charges */}
            <div>
              <div className="flex items-center justify-between">
                <span className="font-bold text-slate-600">Additional Charges (Delivery/Packing)</span>
                <button
                  type="button"
                  onClick={() =>
                    updateActiveDraft((cur) => ({
                      ...cur,
                      additionalCharges: [
                        ...cur.additionalCharges,
                        { label: "Delivery Charge", amount: 0, gstRate: 0 },
                      ],
                    }))
                  }
                  className="font-bold text-[#1E3A8A] hover:underline"
                >
                  + Add Charge
                </button>
              </div>
              {activeDraft.additionalCharges.map((ch, idx) => (
                <div key={idx} className="mt-1.5 flex items-center gap-1.5">
                  <input
                    type="text"
                    value={ch.label}
                    onChange={(e) =>
                      updateActiveDraft((cur) => ({
                        ...cur,
                        additionalCharges: cur.additionalCharges.map((c, i) =>
                          i === idx ? { ...c, label: e.target.value } : c
                        ),
                      }))
                    }
                    className="h-8 flex-1 rounded border border-slate-300 px-2"
                  />
                  <input
                    type="number"
                    min={0}
                    step="any"
                    value={ch.amount}
                    onChange={(e) =>
                      updateActiveDraft((cur) => ({
                        ...cur,
                        additionalCharges: cur.additionalCharges.map((c, i) =>
                          i === idx ? { ...c, amount: Number(e.target.value) || 0 } : c
                        ),
                      }))
                    }
                    className="h-8 w-20 rounded border border-slate-300 px-2 text-right font-bold"
                  />
                  <button
                    type="button"
                    onClick={() =>
                      updateActiveDraft((cur) => ({
                        ...cur,
                        additionalCharges: cur.additionalCharges.filter((_, i) => i !== idx),
                      }))
                    }
                    className="rounded p-1 text-[#DC2626] hover:bg-red-50"
                  >
                    <X className="h-3.5 w-3.5" />
                  </button>
                </div>
              ))}
            </div>

            {/* Bill Discount */}
            <div className="flex items-center justify-between gap-2 border-t border-slate-100 pt-2">
              <span className="font-bold text-slate-600">Bill Discount</span>
              <div className="flex items-center gap-1">
                <input
                  type="number"
                  min={0}
                  step="any"
                  value={activeDraft.billDiscountValue}
                  onChange={(e) =>
                    updateActiveDraft((cur) => ({
                      ...cur,
                      billDiscountValue: Number(e.target.value) || 0,
                    }))
                  }
                  className="h-8 w-20 rounded border border-slate-300 px-2 text-right font-bold"
                />
                <select
                  value={activeDraft.billDiscountType}
                  onChange={(e) =>
                    updateActiveDraft((cur) => ({
                      ...cur,
                      billDiscountType: e.target.value as DiscountType,
                    }))
                  }
                  className="h-8 rounded border border-slate-300 bg-white px-2 font-bold"
                >
                  <option value="FLAT">₹ Flat</option>
                  <option value="PERCENT">% Pct</option>
                </select>
              </div>
            </div>

            {/* Summary Totals */}
            <div className="space-y-1 rounded-xl bg-[#F8FAFC] p-3 tabular-nums">
              <div className="flex justify-between text-slate-600">
                <span>Items Subtotal</span>
                <span className="font-bold">{formatMoney(calc.itemsSubTotal)}</span>
              </div>
              {calc.additionalChargesTotal > 0 && (
                <div className="flex justify-between text-slate-600">
                  <span>Additional Charges</span>
                  <span>{formatMoney(calc.additionalChargesTotal)}</span>
                </div>
              )}
              {calc.billDiscountAmount > 0 && (
                <div className="flex justify-between text-amber-700">
                  <span>Bill Discount</span>
                  <span>-{formatMoney(calc.billDiscountAmount)}</span>
                </div>
              )}
              {activeDraft.billingMode === "GST" && (
                <div className="flex justify-between text-slate-600">
                  <span>
                    GST ({calc.isInterState ? "IGST" : "CGST + SGST"})
                  </span>
                  <span>{formatMoney(calc.totalTax)}</span>
                </div>
              )}
              {calc.roundOff !== 0 && (
                <div className="flex justify-between text-slate-500">
                  <span>Auto Round-Off</span>
                  <span>
                    {calc.roundOff >= 0 ? "+" : ""}
                    {calc.roundOff.toFixed(2)}
                  </span>
                </div>
              )}
              <div className="flex justify-between border-t border-slate-200 pt-1.5 text-base font-extrabold text-[#0F172A]">
                <span>GRAND TOTAL</span>
                <span>{formatMoney(calc.grandTotal)}</span>
              </div>
            </div>

            {/* Split Payment Tenders */}
            {(activeDraft.docType === "SALE_INVOICE" || activeDraft.docType === "CREDIT_NOTE") && (
              <div className="space-y-2 border-t border-slate-100 pt-2">
                <div className="flex items-center justify-between">
                  <span className="font-bold text-slate-700">
                    {activeDraft.docType === "CREDIT_NOTE"
                      ? "Immediate Refund Payout (Optional)"
                      : "Payment Received (Split Tenders)"}
                  </span>
                  <div className="flex gap-1.5">
                    {calc.grandTotal > 0 && (
                      <button
                        type="button"
                        onClick={() =>
                          updateActiveDraft((cur) => ({
                            ...cur,
                            tenders: [{ mode: "CASH", amount: calc.grandTotal }],
                          }))
                        }
                        className="rounded bg-emerald-50 px-2 py-0.5 font-bold text-[#16A34A] hover:bg-emerald-100"
                      >
                        Full Cash
                      </button>
                    )}
                    <button
                      type="button"
                      onClick={() =>
                        updateActiveDraft((cur) => ({
                          ...cur,
                          tenders: [
                            ...cur.tenders,
                            {
                              mode: cur.tenders.length === 0 ? "UPI" : "CASH",
                              amount: Math.max(0, calc.balanceDue),
                            },
                          ],
                        }))
                      }
                      className="font-bold text-[#1E3A8A] hover:underline"
                    >
                      + Add Split Pay
                    </button>
                  </div>
                </div>

                {activeDraft.tenders.map((t, idx) => (
                  <div key={idx} className="flex items-center gap-1.5">
                    <select
                      value={t.mode}
                      onChange={(e) =>
                        updateActiveDraft((cur) => ({
                          ...cur,
                          tenders: cur.tenders.map((x, i) =>
                            i === idx ? { ...x, mode: e.target.value as PaymentMode } : x
                          ),
                        }))
                      }
                      className="h-8 rounded border border-slate-300 bg-white px-2 font-bold"
                    >
                      <option value="CASH">Cash</option>
                      <option value="UPI">UPI</option>
                      <option value="CARD">Card</option>
                      <option value="BANK_TRANSFER">Bank Transfer</option>
                      <option value="CHEQUE">Cheque</option>
                    </select>
                    <input
                      type="number"
                      min={0}
                      step="any"
                      value={t.amount}
                      onChange={(e) =>
                        updateActiveDraft((cur) => ({
                          ...cur,
                          tenders: cur.tenders.map((x, i) =>
                            i === idx ? { ...x, amount: Number(e.target.value) || 0 } : x
                          ),
                        }))
                      }
                      className="h-8 w-24 rounded border border-slate-300 px-2 text-right font-bold"
                    />
                    <input
                      type="text"
                      placeholder="Ref/UTR"
                      value={t.referenceNo || ""}
                      onChange={(e) =>
                        updateActiveDraft((cur) => ({
                          ...cur,
                          tenders: cur.tenders.map((x, i) =>
                            i === idx ? { ...x, referenceNo: e.target.value } : x
                          ),
                        }))
                      }
                      className="h-8 min-w-0 flex-1 rounded border border-slate-300 px-2 font-mono text-[11px]"
                    />
                    <button
                      type="button"
                      onClick={() =>
                        updateActiveDraft((cur) => ({
                          ...cur,
                          tenders: cur.tenders.filter((_, i) => i !== idx),
                        }))
                      }
                      className="rounded p-1 text-[#DC2626] hover:bg-red-50"
                    >
                      <X className="h-3.5 w-3.5" />
                    </button>
                  </div>
                ))}

                <div className="flex justify-between pt-1 text-xs font-extrabold tabular-nums">
                  <span className="text-[#16A34A]">Paid: {formatMoney(calc.paidAmount)}</span>
                  <span className="text-[#DC2626]">
                    {activeDraft.tenders.length === 0 && calc.grandTotal > 0
                      ? `Credit Due: ${formatMoney(calc.balanceDue)}`
                      : `Balance Due: ${formatMoney(calc.balanceDue)}`}
                  </span>
                </div>

                {/* Live UPI QR Preview */}
                {upiQrUrl && (
                  <div className="flex items-center gap-2.5 rounded-xl border border-slate-200 bg-[#F8FAFC] p-2">
                    <img src={upiQrUrl} alt="Live UPI QR" className="h-16 w-16 rounded border bg-white p-0.5" />
                    <div className="min-w-0 flex-1 text-[11px]">
                      <div className="flex items-center gap-1 font-extrabold text-[#0F172A]">
                        <QrCode className="h-3.5 w-3.5 text-[#1E3A8A]" />
                        Dynamic UPI QR ({formatMoney(upiTenderAmount)})
                      </div>
                      <div className="truncate font-mono text-[10px] text-slate-600">
                        {settings.upiVpa}
                      </div>
                    </div>
                  </div>
                )}
              </div>
            )}

            <input
              type="text"
              value={activeDraft.notes}
              onChange={(e) =>
                updateActiveDraft((cur) => ({ ...cur, notes: e.target.value }))
              }
              placeholder="Optional Bill Note / Vehicle / Dispatch Reference..."
              className="h-8 w-full rounded-lg border border-slate-300 px-2.5 text-xs"
            />

            {/* Primary Action Buttons */}
            <div className="grid grid-cols-2 gap-2 pt-1">
              <button
                type="button"
                disabled={saving}
                onClick={() => handleSaveDocument(false)}
                className="flex items-center justify-center gap-1.5 rounded-xl border border-[#0F172A] bg-white py-3 text-xs font-extrabold text-[#0F172A] hover:bg-slate-50 disabled:opacity-50"
              >
                <Save className="h-4 w-4" />
                {saving ? "Saving..." : activeDraft.editingDocId ? "Update (Ctrl+S)" : "Save (Ctrl+S)"}
              </button>
              <button
                type="button"
                disabled={saving}
                onClick={() => handleSaveDocument(true)}
                className="flex items-center justify-center gap-1.5 rounded-xl bg-[#0F172A] py-3 text-xs font-extrabold text-white shadow-sm hover:bg-[#1E3A8A] disabled:opacity-50"
              >
                <Printer className="h-4 w-4" />
                Save &amp; Print (Ctrl+P)
              </button>
            </div>
          </div>
        </div>
      </div>

      {/* Inline + Add Party Modal */}
      {quickPartyModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/55 p-4 backdrop-blur-xs">
          <form
            onSubmit={handleQuickCreateParty}
            className="w-full max-w-md space-y-3 rounded-2xl border border-slate-200 bg-white p-5 shadow-2xl text-xs"
          >
            <div className="flex items-center justify-between border-b border-slate-200 pb-2">
              <h3 className="text-base font-extrabold text-[#0F172A]">Quick Add Party</h3>
              <button
                type="button"
                onClick={() => setQuickPartyModal(false)}
                className="rounded p-1 text-slate-400 hover:bg-slate-100"
              >
                <X className="h-4 w-4" />
              </button>
            </div>
            <div>
              <label className="mb-1 block font-bold">Party Name *</label>
              <input
                type="text"
                required
                value={qpName}
                onChange={(e) => setQpName(e.target.value)}
                className="h-9 w-full rounded-lg border border-slate-300 px-3"
              />
            </div>
            <div>
              <label className="mb-1 block font-bold">Phone / WhatsApp</label>
              <input
                type="text"
                value={qpPhone}
                onChange={(e) => setQpPhone(e.target.value)}
                className="h-9 w-full rounded-lg border border-slate-300 px-3"
              />
            </div>
            <div>
              <label className="mb-1 block font-bold">State</label>
              <select
                value={qpState}
                onChange={(e) => setQpState(e.target.value)}
                className="h-9 w-full rounded-lg border border-slate-300 bg-white px-3 font-bold"
              >
                {INDIAN_STATES_SHIPPING.map((s) => (
                  <option key={s.code} value={s.name}>
                    {s.name}
                  </option>
                ))}
              </select>
            </div>
            <div>
              <label className="mb-1 block font-bold">GSTIN (Optional)</label>
              <input
                type="text"
                value={qpGstin}
                onChange={(e) => setQpGstin(e.target.value.toUpperCase())}
                className="h-9 w-full rounded-lg border border-slate-300 px-3 font-mono uppercase"
              />
            </div>
            <div className="flex justify-end gap-2 pt-2">
              <button
                type="button"
                onClick={() => setQuickPartyModal(false)}
                className="rounded-xl border border-slate-300 px-4 py-2 font-bold"
              >
                Cancel
              </button>
              <button
                type="submit"
                className="rounded-xl bg-[#0F172A] px-4 py-2 font-extrabold text-white"
              >
                Add &amp; Select
              </button>
            </div>
          </form>
        </div>
      )}

      {/* Inline + Add Item Modal */}
      {quickItemModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/55 p-4 backdrop-blur-xs">
          <form
            onSubmit={handleQuickCreateItem}
            className="w-full max-w-md space-y-3 rounded-2xl border border-slate-200 bg-white p-5 shadow-2xl text-xs"
          >
            <div className="flex items-center justify-between border-b border-slate-200 pb-2">
              <h3 className="text-base font-extrabold text-[#0F172A]">Quick Add Item</h3>
              <button
                type="button"
                onClick={() => setQuickItemModal(false)}
                className="rounded p-1 text-slate-400 hover:bg-slate-100"
              >
                <X className="h-4 w-4" />
              </button>
            </div>
            <div>
              <label className="mb-1 block font-bold">Item Name *</label>
              <input
                type="text"
                required
                value={qiName}
                onChange={(e) => setQiName(e.target.value)}
                className="h-9 w-full rounded-lg border border-slate-300 px-3"
              />
            </div>
            <div className="grid grid-cols-2 gap-3">
              <div>
                <label className="mb-1 block font-bold">Sale Rate (₹) *</label>
                <input
                  type="number"
                  step="any"
                  min={0}
                  required
                  value={qiRate}
                  onChange={(e) => setQiRate(e.target.value)}
                  className="h-9 w-full rounded-lg border border-slate-300 px-3 font-bold"
                />
              </div>
              <div>
                <label className="mb-1 block font-bold">Base Unit</label>
                <input
                  type="text"
                  value={qiUnit}
                  onChange={(e) => setQiUnit(e.target.value.toUpperCase())}
                  className="h-9 w-full rounded-lg border border-slate-300 px-3 font-bold uppercase"
                />
              </div>
              <div>
                <label className="mb-1 block font-bold">GST %</label>
                <select
                  value={qiGst}
                  onChange={(e) => setQiGst(Number(e.target.value) as 0 | 5 | 12 | 18 | 28)}
                  className="h-9 w-full rounded-lg border border-slate-300 bg-white px-2 font-bold"
                >
                  {[0, 5, 12, 18, 28].map((r) => (
                    <option key={r} value={r}>
                      {r}%
                    </option>
                  ))}
                </select>
              </div>
              <div>
                <label className="mb-1 block font-bold">Opening Stock</label>
                <input
                  type="number"
                  step="any"
                  value={qiStock}
                  onChange={(e) => setQiStock(e.target.value)}
                  className="h-9 w-full rounded-lg border border-slate-300 px-3 font-bold"
                />
              </div>
            </div>
            <div className="flex justify-end gap-2 pt-2">
              <button
                type="button"
                onClick={() => setQuickItemModal(false)}
                className="rounded-xl border border-slate-300 px-4 py-2 font-bold"
              >
                Cancel
              </button>
              <button
                type="submit"
                className="rounded-xl bg-[#0F172A] px-4 py-2 font-extrabold text-white"
              >
                Create &amp; Add to Bill
              </button>
            </div>
          </form>
        </div>
      )}
    </div>
  );
}

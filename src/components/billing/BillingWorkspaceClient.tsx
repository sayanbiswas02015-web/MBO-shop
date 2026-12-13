"use client";

import React, { useCallback, useEffect, useState } from "react";
import {
  BarChart3,
  ClipboardList,
  FileSpreadsheet,
  Package,
  RefreshCw,
  Settings,
  ShoppingCart,
  Users,
  Waves,
} from "lucide-react";
import DocumentsRegisterTab from "@/components/billing/DocumentsRegisterTab";
import ItemsStockTab from "@/components/billing/ItemsStockTab";
import NewSalePosTab from "@/components/billing/NewSalePosTab";
import PartiesLedgerTab from "@/components/billing/PartiesLedgerTab";
import PrintPreviewModal from "@/components/billing/PrintPreviewModal";
import ReportsDaybookTab from "@/components/billing/ReportsDaybookTab";
import StoreSettingsTab from "@/components/billing/StoreSettingsTab";
import { isWrongActionMessage, showWrongActionNotice } from "@/lib/notice";
import {
  BillingDocument,
  BillingItem,
  BillingParty,
  BillingStoreSettings,
  PrintFormat,
  StockMovement,
} from "@/types/billing";

type BillingTabKey =
  | "pos"
  | "invoices"
  | "quotes"
  | "items"
  | "parties"
  | "reports"
  | "settings";

interface BillingWorkspaceClientProps {
  embedded?: boolean;
  onDataSynced?: () => Promise<void> | void;
  externalShowToast?: (msg: string) => void;
  initialSettings?: BillingStoreSettings;
  initialParties?: BillingParty[];
  initialItems?: BillingItem[];
  initialMovements?: StockMovement[];
  initialDocuments?: BillingDocument[];
}

export default function BillingWorkspaceClient({
  embedded = false,
  onDataSynced,
  externalShowToast,
  initialSettings,
  initialParties = [],
  initialItems = [],
  initialMovements = [],
  initialDocuments = [],
}: BillingWorkspaceClientProps) {
  const [activeTab, setActiveTab] = useState<BillingTabKey>("pos");
  const [settings, setSettings] = useState<BillingStoreSettings | null>(initialSettings || null);
  const [parties, setParties] = useState<BillingParty[]>(initialParties);
  const [items, setItems] = useState<BillingItem[]>(initialItems);
  const [movements, setMovements] = useState<StockMovement[]>(initialMovements);
  const [documents, setDocuments] = useState<BillingDocument[]>(initialDocuments);
  const [refreshing, setRefreshing] = useState(false);
  const [toast, setToast] = useState<string | null>(null);

  const [printState, setPrintState] = useState<{
    doc?: BillingDocument | null;
    barcodeItems?: BillingItem[] | null;
    format?: PrintFormat;
  } | null>(null);

  const [seedState, setSeedState] = useState<{
    mode: "edit" | "return";
    doc: BillingDocument;
    nonce: number;
  } | null>(null);

  const showToast = useCallback(
    (msg: string) => {
      if (externalShowToast) {
        externalShowToast(msg);
        return;
      }
      if (isWrongActionMessage(msg)) {
        showWrongActionNotice(msg, "Billing Notice", "error");
        return;
      }
      setToast(msg);
      setTimeout(() => {
        setToast((cur) => (cur === msg ? null : cur));
      }, 3500);
    },
    [externalShowToast]
  );

  const fetchBillingData = useCallback(async () => {
    const [sRes, pRes, iRes, dRes] = await Promise.all([
      fetch("/api/billing/settings", { cache: "no-store" }),
      fetch("/api/billing/parties", { cache: "no-store" }),
      fetch("/api/billing/items?includeMovements=true", { cache: "no-store" }),
      fetch("/api/billing/documents", { cache: "no-store" }),
    ]);
    if (sRes.ok) {
      const sj = (await sRes.json()) as { settings: BillingStoreSettings };
      if (sj.settings) setSettings(sj.settings);
    }
    if (pRes.ok) {
      const pj = (await pRes.json()) as { parties: BillingParty[] };
      if (pj.parties) setParties(pj.parties);
    }
    if (iRes.ok) {
      const ij = (await iRes.json()) as {
        items: BillingItem[];
        movements?: StockMovement[];
      };
      if (ij.items) setItems(ij.items);
      if (ij.movements) setMovements(ij.movements);
    }
    if (dRes.ok) {
      const dj = (await dRes.json()) as { documents: BillingDocument[] };
      if (dj.documents) setDocuments(dj.documents);
    }
  }, []);

  const refreshAll = useCallback(async () => {
    setRefreshing(true);
    try {
      await fetchBillingData();
      if (onDataSynced) {
        await onDataSynced();
      }
    } finally {
      setRefreshing(false);
    }
  }, [fetchBillingData, onDataSynced]);

  useEffect(() => {
    if (!initialSettings) {
      setRefreshing(true);
      fetchBillingData().finally(() => setRefreshing(false));
    }
  }, [initialSettings, fetchBillingData]);

  const TABS: {
    key: BillingTabKey;
    label: string;
    icon: React.ComponentType<{ className?: string }>;
  }[] = [
    { key: "pos", label: "New Sale / POS", icon: ShoppingCart },
    { key: "invoices", label: "Invoices & Returns", icon: FileSpreadsheet },
    { key: "quotes", label: "Quotes & Challans", icon: ClipboardList },
    { key: "items", label: "Items & Stock", icon: Package },
    { key: "parties", label: "Parties (Ledgers)", icon: Users },
    { key: "reports", label: "Reports & Daybook", icon: BarChart3 },
    { key: "settings", label: "Store Settings", icon: Settings },
  ];

  if (!settings) {
    return (
      <div className="rounded-2xl border border-slate-200 bg-white p-10 text-center text-xs font-semibold text-slate-500">
        Loading POS, GST Billing &amp; Party Ledger workspace...
      </div>
    );
  }

  return (
    <div className={embedded ? "space-y-4 text-[#111111]" : "min-h-screen bg-[#F5F7FA] text-[#111111]"}>
      {/* Billing Workspace Navigation Bar */}
      <div
        className={
          embedded
            ? "no-print rounded-2xl border border-slate-200 bg-white px-4 pt-3 shadow-xs print:hidden"
            : "no-print sticky top-0 z-30 border-b border-slate-200 bg-white shadow-xs print:hidden"
        }
      >
        <div className={embedded ? "" : "mx-auto max-w-[1520px] px-3 sm:px-5"}>
          <div className="flex flex-wrap items-center justify-between gap-2 pb-2.5">
            <div className="flex items-center gap-2.5">
              {!embedded && (
                <img
                  src={settings.logoUrl || "/images/mbo-logo.jpg"}
                  alt="MBO Aquarium Shop Logo"
                  className="h-9 w-12 shrink-0 rounded-xl border border-slate-200 object-cover"
                />
              )}
              <div>
                <div className="font-[family-name:var(--font-outfit)] text-sm font-extrabold text-[#0F172A] sm:text-base">
                  {embedded ? "POS, GST Billing & Party Khata" : settings.businessName}
                </div>
                <div className="text-[11px] font-semibold text-slate-500">
                  Live-Synced with Storefront Inventory ·{" "}
                  <span className="text-[#1E3A8A]">
                    {settings.defaultBillingMode === "GST" ? "GST Mode" : "Non-GST Mode"} (
                    {settings.state})
                  </span>
                </div>
              </div>
            </div>

            <button
              type="button"
              onClick={refreshAll}
              className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 bg-[#F8FAFC] px-3 py-1.5 text-xs font-bold text-slate-700 hover:bg-slate-100"
            >
              <RefreshCw className={`h-3.5 w-3.5 ${refreshing ? "animate-spin" : ""}`} />
              Sync All Stock &amp; Bills
            </button>
          </div>

          <nav className="no-scrollbar flex items-center gap-1 overflow-x-auto pb-2.5">
            {TABS.map((t) => {
              const Icon = t.icon;
              const active = activeTab === t.key;
              return (
                <button
                  key={t.key}
                  type="button"
                  onClick={() => setActiveTab(t.key)}
                  className={`inline-flex shrink-0 items-center gap-1.5 rounded-xl px-3.5 py-2 text-xs font-extrabold transition-colors ${
                    active
                      ? "bg-[#0F172A] text-white shadow-xs"
                      : "text-slate-600 hover:bg-slate-100 hover:text-[#0F172A]"
                  }`}
                >
                  <Icon className="h-3.5 w-3.5" />
                  {t.label}
                </button>
              );
            })}
          </nav>
        </div>
      </div>

      {/* Main Workspace Area */}
      <div className={embedded ? "no-print print:hidden" : "no-print mx-auto max-w-[1520px] p-3 sm:p-5 print:hidden"}>
        {activeTab === "pos" && (
          <NewSalePosTab
            settings={settings}
            parties={parties}
            items={items}
            editingOrReturnSeed={seedState}
            onClearSeed={() => setSeedState(null)}
            onRefresh={refreshAll}
            onSavedAndPrint={(doc, fmt) =>
              setPrintState({ doc, format: fmt })
            }
            showToast={showToast}
          />
        )}

        {activeTab === "invoices" && (
          <DocumentsRegisterTab
            mode="invoices"
            documents={documents}
            settings={settings}
            onRefresh={refreshAll}
            onOpenPrint={(doc, fmt) => setPrintState({ doc, format: fmt })}
            onEditDocument={(doc) => {
              setSeedState({ mode: "edit", doc, nonce: Date.now() });
              setActiveTab("pos");
            }}
            onCreateReturnFromInvoice={(invoice) => {
              setSeedState({ mode: "return", doc: invoice, nonce: Date.now() });
              setActiveTab("pos");
            }}
            showToast={showToast}
          />
        )}

        {activeTab === "quotes" && (
          <DocumentsRegisterTab
            mode="quotes"
            documents={documents}
            settings={settings}
            onRefresh={refreshAll}
            onOpenPrint={(doc, fmt) => setPrintState({ doc, format: fmt })}
            onEditDocument={(doc) => {
              setSeedState({ mode: "edit", doc, nonce: Date.now() });
              setActiveTab("pos");
            }}
            onCreateReturnFromInvoice={(invoice) => {
              setSeedState({ mode: "return", doc: invoice, nonce: Date.now() });
              setActiveTab("pos");
            }}
            showToast={showToast}
          />
        )}

        {activeTab === "items" && (
          <ItemsStockTab
            items={items}
            movements={movements}
            onRefresh={refreshAll}
            onPrintBarcodes={(selectedItems) =>
              setPrintState({ barcodeItems: selectedItems })
            }
            showToast={showToast}
          />
        )}

        {activeTab === "parties" && (
          <PartiesLedgerTab
            parties={parties}
            settings={settings}
            onRefresh={refreshAll}
            showToast={showToast}
          />
        )}

        {activeTab === "reports" && <ReportsDaybookTab showToast={showToast} />}

        {activeTab === "settings" && (
          <StoreSettingsTab
            settings={settings}
            onSaved={(updated) => setSettings(updated)}
            showToast={showToast}
          />
        )}
      </div>

      {/* Print / PDF / Barcode Sticker Preview Overlay */}
      {printState && (
        <PrintPreviewModal
          doc={printState.doc}
          barcodeItems={printState.barcodeItems}
          initialFormat={printState.format}
          settings={settings}
          onClose={() => setPrintState(null)}
        />
      )}

      {/* Standalone Toast (when not embedded in Admin) */}
      {!externalShowToast && toast && (
        <div
          role="status"
          className="no-print fixed bottom-5 left-1/2 z-50 -translate-x-1/2 rounded-full bg-[#0F172A] px-5 py-2.5 text-xs font-bold text-white shadow-xl print:hidden"
        >
          {toast}
        </div>
      )}
    </div>
  );
}

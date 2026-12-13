"use client";

import React, { useEffect } from "react";
import { usePathname } from "next/navigation";
import { AlertTriangle, MessageCircle, ShieldAlert, X } from "lucide-react";
import { useStore } from "@/context/StoreContext";
import { STORE_INFO } from "@/data/policies";
import CartDrawer from "./CartDrawer";
import SearchModal from "./SearchModal";
import ExitIntentPopup from "./ExitIntentPopup";
import QuickViewModal from "./QuickViewModal";
import UnderwaterCursor from "./UnderwaterCursor";

export default function FloatingWidgets() {
  const pathname = usePathname();
  const { toastMessage, centerNotice, dismissCenterNotice } = useStore();

  useEffect(() => {
    if (!centerNotice) return;
    const handleKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") dismissCenterNotice();
    };
    window.addEventListener("keydown", handleKey);
    return () => window.removeEventListener("keydown", handleKey);
  }, [centerNotice, dismissCenterNotice]);

  const isWarning = centerNotice?.tone === "warning";

  const centerNoticeModal = centerNotice ? (
    <div
      role="alertdialog"
      aria-modal="true"
      aria-labelledby="mbo-center-notice-title"
      aria-describedby="mbo-center-notice-desc"
      onClick={dismissCenterNotice}
      className="fixed inset-0 z-[120] flex items-center justify-center bg-slate-950/60 p-4 backdrop-blur-sm"
    >
      <div
        onClick={(e) => e.stopPropagation()}
        className="animate-modal-pop relative w-full max-w-md overflow-hidden rounded-3xl border border-slate-200 bg-white p-6 text-center shadow-2xl"
      >
        <div
          className={`absolute inset-x-0 top-0 h-1.5 ${
            isWarning
              ? "bg-gradient-to-r from-amber-500 via-orange-500 to-amber-400"
              : "bg-gradient-to-r from-[#DC2626] via-rose-500 to-amber-500"
          }`}
        />

        <button
          type="button"
          onClick={dismissCenterNotice}
          aria-label="Close notice"
          className="absolute right-4 top-4 rounded-full p-1.5 text-slate-400 transition hover:bg-slate-100 hover:text-[#0F172A]"
        >
          <X className="h-4 w-4" />
        </button>

        <div
          className={`mx-auto mt-1 flex h-14 w-14 items-center justify-center rounded-2xl ring-8 ${
            isWarning
              ? "bg-amber-100 text-amber-700 ring-amber-50"
              : "bg-red-100 text-[#DC2626] ring-red-50"
          }`}
        >
          {isWarning ? (
            <AlertTriangle className="h-7 w-7" />
          ) : (
            <ShieldAlert className="h-7 w-7" />
          )}
        </div>

        <h3
          id="mbo-center-notice-title"
          className="mt-4 font-[family-name:var(--font-outfit)] text-lg font-extrabold tracking-tight text-[#0F172A]"
        >
          {centerNotice.title || "Action Not Allowed"}
        </h3>
        <p
          id="mbo-center-notice-desc"
          className="mt-2 text-sm leading-relaxed text-slate-600"
        >
          {centerNotice.message}
        </p>

        <button
          type="button"
          autoFocus
          onClick={dismissCenterNotice}
          className={`mt-6 w-full rounded-2xl py-3 text-xs font-extrabold uppercase tracking-wider text-white shadow-md transition hover:-translate-y-0.5 ${
            isWarning
              ? "bg-gradient-to-r from-amber-600 to-orange-600 shadow-amber-600/25 hover:from-amber-700 hover:to-orange-700"
              : "bg-gradient-to-r from-[#0F172A] via-[#1E3A8A] to-[#0284C7] shadow-[#1E3A8A]/25"
          }`}
        >
          Got It
        </button>
      </div>
    </div>
  ) : null;

  if (pathname.startsWith("/mbo-control")) {
    return (
      <>
        <UnderwaterCursor />
        {centerNoticeModal}
        {toastMessage && (
          <div
            role="status"
            className="animate-modal-pop fixed bottom-6 left-1/2 z-50 -translate-x-1/2 rounded-full border border-white/15 bg-[#0F172A]/95 px-5 py-2.5 text-xs font-semibold text-white shadow-2xl backdrop-blur-md"
          >
            {toastMessage}
          </div>
        )}
      </>
    );
  }

  return (
    <>
      <UnderwaterCursor />
      {centerNoticeModal}
      <CartDrawer />
      <SearchModal />
      <ExitIntentPopup />
      <QuickViewModal />

      {/* Toast Notification */}
      {toastMessage && (
        <div
          role="status"
          className="animate-modal-pop fixed bottom-20 left-1/2 z-50 -translate-x-1/2 rounded-full border border-white/15 bg-[#0F172A]/95 px-5 py-2.5 text-xs font-semibold text-white shadow-2xl backdrop-blur-md md:bottom-6"
        >
          {toastMessage}
        </div>
      )}

      {/* Floating WhatsApp Chat Widget (Bottom-Right Emerald Green) */}
      <a
        href={STORE_INFO.whatsappUrl}
        target="_blank"
        rel="noopener noreferrer"
        aria-label="Chat on WhatsApp with MBO"
        className="fixed bottom-20 right-4 z-40 flex items-center gap-2 rounded-full border border-emerald-400/30 bg-gradient-to-r from-[#16A34A] to-[#15803D] px-4 py-3 text-xs font-extrabold text-white shadow-[0_12px_28px_-6px_rgba(22,163,74,0.55)] transition-all duration-300 hover:-translate-y-0.5 hover:scale-105 md:bottom-6 md:right-6"
      >
        <MessageCircle className="h-5 w-5 fill-current" />
        <span className="hidden sm:inline">WhatsApp MBO</span>
      </a>
    </>
  );
}

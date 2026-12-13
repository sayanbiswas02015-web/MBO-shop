"use client";

import React, { useCallback, useEffect, useMemo, useRef, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import {
  AlertTriangle,
  ArrowUpRight,
  BarChart3,
  Bell,
  Box,
  Calendar,
  CheckCircle2,
  ClipboardList,
  Download,
  Edit3,
  FolderTree,
  ImagePlus,
  KeyRound,
  LayoutDashboard,
  Lock,
  LogOut,
  Mail,
  MapPin,
  Megaphone,
  Menu,
  MessageCircle,
  PackageCheck,
  PackagePlus,
  Plus,
  Receipt,
  RefreshCw,
  RotateCcw,
  Search,
  Settings,
  ShieldCheck,
  Skull,
  Tag,
  Trash2,
  TrendingUp,
  UserPlus,
  Users,
  Volume2,
  Waves,
  X,
} from "lucide-react";
import {
  AdminCouponRecord,
  AdminCustomerRecord,
  AdminOrderRecord,
  AdminProduct,
  AdminUserPublic,
  Category,
  ContactMessage,
  InventoryMovementRecord,
  MonthlyResetBinRecord,
  NotificationRecord,
  OrderStatus,
  ProfitLossReport,
  StockRequestRecord,
  WastedStockRecord,
  WholesaleInquiry,
} from "@/types/store";
import { formatINR } from "@/data/catalog";
import { downloadOrderInvoicePdf } from "@/lib/invoice-pdf";
import { isWrongActionMessage, showWrongActionNotice } from "@/lib/notice";
import { getInvoiceButtonLabel, getOrderStatusBadgeClass } from "@/lib/order-status";
import AvailableStockPanel from "./AvailableStockPanel";
import BillingWorkspaceClient from "@/components/billing/BillingWorkspaceClient";
import ProductEditorForm from "./ProductEditorForm";
import SalesReportPanel from "./SalesReportPanel";
import WastageRegisterPanel from "./WastageRegisterPanel";
import PasswordInput from "@/components/PasswordInput";
import DeliveryMapPicker, { SelectedMapLocation } from "@/components/DeliveryMapPicker";
import { STORE_ORIGIN } from "@/data/delivery-radius";

type SidebarKey =
  | "dashboard"
  | "products"
  | "add-product"
  | "categories"
  | "coupons"
  | "orders"
  | "billing"
  | "inventory"
  | "available-stock"
  | "customers"
  | "sales-reports"
  | "profit-loss"
  | "notifications"
  | "settings";

interface DashboardPayload {
  admin: AdminUserPublic;
  stats: {
    orderCounts: {
      total: number;
      unreadNew: number;
      pending: number;
      confirmed: number;
      processing: number;
      shipped: number;
      completed: number;
      cancelled: number;
      refunded?: number;
    };
    totalUnitsAvailable: number;
    lowStockCount: number;
    outOfStockCount: number;
    salesRevenue: number;
    estimatedProfit: number;
    estimatedLoss: number;
    refundsLoss?: number;
    wastedStockLoss?: number;
    netProfitLoss: number;
    stockValueAtCost: number;
    stockValueAtRetail: number;
  };
  products: AdminProduct[];
  categories: Category[];
  coupons?: AdminCouponRecord[];
  orders: AdminOrderRecord[];
  customers: AdminCustomerRecord[];
  movements: InventoryMovementRecord[];
  notifications: NotificationRecord[];
  wastedStock?: WastedStockRecord[];
  stockRequests?: StockRequestRecord[];
  profitLoss: ProfitLossReport;
  expenses: {
    id: string;
    orderDbId: string | null;
    category: string;
    description: string;
    amount: number;
    expenseDate: string;
  }[];
  wholesaleInquiries: WholesaleInquiry[];
  contactMessages: ContactMessage[];
  resetBins?: MonthlyResetBinRecord[];
  settings: Record<string, string>;
}

const ORDER_STATUSES: OrderStatus[] = [
  "Pending",
  "Confirmed",
  "Processing",
  "Shipped",
  "Delivered",
  "Completed",
  "Cancelled",
  "Refunded",
];

function playNotificationChime() {
  try {
    const AudioCtx = window.AudioContext || (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
    if (!AudioCtx) return;
    const ctx = new AudioCtx();
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = "sine";
    osc.frequency.setValueAtTime(784, ctx.currentTime);
    osc.frequency.setValueAtTime(1046.5, ctx.currentTime + 0.12);
    gain.gain.setValueAtTime(0.08, ctx.currentTime);
    gain.gain.exponentialRampToValueAtTime(0.001, ctx.currentTime + 0.35);
    osc.connect(gain);
    gain.connect(ctx.destination);
    osc.start();
    osc.stop(ctx.currentTime + 0.36);
  } catch {
    // Ignore audio context autoplay blocks
  }
}

export default function AdminDashboardClient({ initialAdmin }: { initialAdmin: AdminUserPublic }) {
  const router = useRouter();
  const [data, setData] = useState<DashboardPayload | null>(null);
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState("");
  const [activeNav, setActiveNav] = useState<SidebarKey>("dashboard");
  const [mobileNavOpen, setMobileNavOpen] = useState(false);
  const [toast, setToast] = useState<string | null>(null);

  // Pending order alert popup
  const [newOrderPopup, setNewOrderPopup] = useState<AdminOrderRecord | null>(null);
  const seenUnreadIds = useRef<Set<string>>(new Set());
  const adjProdInitializedRef = useRef(false);

  // Product management filters & modals
  const [prodQuery, setProdQuery] = useState("");
  const [prodCatFilter, setProdCatFilter] = useState("all");
  const [prodAvailFilter, setProdAvailFilter] = useState("all");
  const [editingProduct, setEditingProduct] = useState<AdminProduct | null>(null);
  const [confirmDeleteProd, setConfirmDeleteProd] = useState<AdminProduct | null>(null);

  // Category management state
  const [editingCat, setEditingCat] = useState<Category | null>(null);
  const [catName, setCatName] = useState("");
  const [catDesc, setCatDesc] = useState("");
  const [catImage, setCatImage] = useState("/images/products/guppy.jpg");
  const [catParentId, setCatParentId] = useState("");
  const [catVisible, setCatVisible] = useState(true);
  const [catStoryVisible, setCatStoryVisible] = useState(true);
  const [confirmDeleteCat, setConfirmDeleteCat] = useState<Category | null>(null);
  const [catError, setCatError] = useState("");

  // Customer management state
  const [custQuery, setCustQuery] = useState("");
  const [regCustModalOpen, setRegCustModalOpen] = useState(false);
  const [regCustName, setRegCustName] = useState("");
  const [regCustEmail, setRegCustEmail] = useState("");
  const [regCustPhone, setRegCustPhone] = useState("");
  const [regCustWhatsapp, setRegCustWhatsapp] = useState("");
  const [regCustAddress, setRegCustAddress] = useState("");
  const [regCustCity, setRegCustCity] = useState("");
  const [regCustState, setRegCustState] = useState("West Bengal");
  const [regCustPinCode, setRegCustPinCode] = useState("");
  const [regCustPassword, setRegCustPassword] = useState("");
  const [regCustSubmitting, setRegCustSubmitting] = useState(false);
  const [regCustError, setRegCustError] = useState("");
  const [confirmDeleteCust, setConfirmDeleteCust] = useState<AdminCustomerRecord | null>(null);
  const [deletingCust, setDeletingCust] = useState(false);
  const [custError, setCustError] = useState("");

  // Coupon / Promo Code management state
  const [editingCoupon, setEditingCoupon] = useState<AdminCouponRecord | null>(null);
  const [cpnCode, setCpnCode] = useState("");
  const [cpnDesc, setCpnDesc] = useState("");
  const [cpnType, setCpnType] = useState<"percent" | "flat">("percent");
  const [cpnValue, setCpnValue] = useState("10");
  const [cpnMinSubtotal, setCpnMinSubtotal] = useState("0");
  const [cpnMaxDiscount, setCpnMaxDiscount] = useState("");
  const [cpnExpiresAt, setCpnExpiresAt] = useState("");
  const [cpnIsActive, setCpnIsActive] = useState(true);
  const [cpnSaving, setCpnSaving] = useState(false);
  const [cpnError, setCpnError] = useState("");
  const [confirmDeleteCoupon, setConfirmDeleteCoupon] = useState<AdminCouponRecord | null>(null);

  // Orders filter & expanded view
  const [orderStatusFilter, setOrderStatusFilter] = useState<string>("all");
  const [selectedOrder, setSelectedOrder] = useState<AdminOrderRecord | null>(null);
  const [editShippingFee, setEditShippingFee] = useState<string>("0");
  const [savingShippingFee, setSavingShippingFee] = useState<boolean>(false);
  const orderDetailRef = useRef<HTMLDivElement | null>(null);
  const orderListRef = useRef<HTMLDivElement | null>(null);

  // Dashboard Period Filter (#14)
  const [dashPeriodMode, setDashPeriodMode] = useState<"all" | "year" | "month">("all");
  const [dashYear, setDashYear] = useState<string>("2026");
  const [dashMonth, setDashMonth] = useState<string>("12");

  // Notifications Bulk Delete (#15)
  const [notifFromDate, setNotifFromDate] = useState<string>("");
  const [notifToDate, setNotifToDate] = useState<string>("");
  const [notifDeleting, setNotifDeleting] = useState<boolean>(false);

  // Customer Order Status WhatsApp Banner & Notify Customers Broadcast Modal
  const [customerWaBanner, setCustomerWaBanner] = useState<{
    orderId: string;
    eventType: string;
    recipient: string;
    waMeUrl: string;
    errorMessage?: string | null;
  } | null>(null);
  const [notifyModalOpen, setNotifyModalOpen] = useState(false);
  const [notifyCategory, setNotifyCategory] = useState<"new_stock" | "offer" | "sale">("new_stock");
  const [notifyTitle, setNotifyTitle] = useState("Fresh Aquarium Stocks Just Arrived at MBO!");
  const [notifyMessage, setNotifyMessage] = useState(
    "Healthy farm-conditioned Guppies, Bettas, Shrimp, Aquatic Plants & aquarium supplies are now back in stock. Visit MBO Storefront to book yours before stocks run out!"
  );
  const [notifySendWhatsApp, setNotifySendWhatsApp] = useState(true);
  const [notifySendEmail, setNotifySendEmail] = useState(true);
  const [notifySubmitting, setNotifySubmitting] = useState(false);
  const [notifyStats, setNotifyStats] = useState<{
    totalUniqueCustomers: number;
    emailCount: number;
    phoneCount: number;
  } | null>(null);
  const [notifyError, setNotifyError] = useState("");
  const [notifyResult, setNotifyResult] = useState<{
    whatsappTargetCount: number;
    whatsappSent: number;
    whatsappFailed: number;
    whatsappConfigured: boolean;
    emailTargetCount: number;
    emailSent: number;
    emailFailed: number;
    emailConfigured: boolean;
    waMeLinks: { name: string; phone: string; waMeUrl: string }[];
    errors: string[];
  } | null>(null);

  // Inventory manual adjust / add stock synced with Sales Report
  const [adjProdId, setAdjProdId] = useState("");
  const [adjVarId, setAdjVarId] = useState("");
  const [adjMode, setAdjMode] = useState<"add" | "set" | "wastage">("add");
  const [adjStock, setAdjStock] = useState("10");
  const [adjReason, setAdjReason] = useState("Add Stock (Farm Restock)");
  const [adjDateTime, setAdjDateTime] = useState("");
  const [showProdAddStock, setShowProdAddStock] = useState(false);
  const [wastePreselectProdId, setWastePreselectProdId] = useState("");
  const prodAddStockRef = useRef<HTMLFormElement | null>(null);
  const prodWastageRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    const d = new Date();
    const pad = (n: number) => String(n).padStart(2, "0");
    setAdjDateTime(
      `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}T${pad(d.getHours())}:${pad(d.getMinutes())}`
    );
    setDashYear(String(d.getFullYear()));
    setDashMonth(pad(d.getMonth() + 1));
    setResetTargetMonth(`${d.getFullYear()}-${pad(d.getMonth() + 1)}`);
  }, []);

  useEffect(() => {
    setEditShippingFee(selectedOrder ? String(selectedOrder.shippingFee || 0) : "0");
  }, [selectedOrder]);

  // Expense form
  const [expCategory, setExpCategory] = useState("Fish Feed & Conditioning");
  const [expDesc, setExpDesc] = useState("");
  const [expAmount, setExpAmount] = useState("");

  // Settings & Admin Account Security forms
  const [settingsForm, setSettingsForm] = useState<Record<string, string>>({});
  const [storeMapModalOpen, setStoreMapModalOpen] = useState(false);
  const [adminEmailDisplay, setAdminEmailDisplay] = useState<string>(initialAdmin.email);

  const [newRegEmail, setNewRegEmail] = useState("");
  const [emailCurrentPwd, setEmailCurrentPwd] = useState("");
  const [savingEmail, setSavingEmail] = useState(false);
  const [emailErr, setEmailErr] = useState("");

  const [currAdminPwd, setCurrAdminPwd] = useState("");
  const [newAdminPwd, setNewAdminPwd] = useState("");
  const [confirmAdminPwd, setConfirmAdminPwd] = useState("");
  const [savingPwd, setSavingPwd] = useState(false);
  const [pwdErr, setPwdErr] = useState("");

  // Reset Month & Bin Recovery (Super Admin + Password Protected)
  const [resetTargetMonth, setResetTargetMonth] = useState("2026-12");
  const [resetModal, setResetModal] = useState<{
    mode: "reset" | "restore" | "delete";
    binId?: string;
    monthLabel: string;
  } | null>(null);
  const [resetPasswordInput, setResetPasswordInput] = useState("");
  const [resetActionError, setResetActionError] = useState("");
  const [resetSubmitting, setResetSubmitting] = useState(false);

  const showToast = useCallback((msg: string) => {
    if (isWrongActionMessage(msg)) {
      showWrongActionNotice(msg, "Admin Notice", "error");
      return;
    }
    setToast(msg);
    setTimeout(() => setToast(null), 3200);
  }, []);

  const prevAdminErrorsRef = useRef({
    resetActionError: "",
    catError: "",
    regCustError: "",
    custError: "",
    cpnError: "",
    notifyError: "",
  });

  useEffect(() => {
    const prev = prevAdminErrorsRef.current;
    const candidates = [
      resetActionError && resetActionError !== prev.resetActionError ? resetActionError : "",
      catError && catError !== prev.catError ? catError : "",
      regCustError && regCustError !== prev.regCustError ? regCustError : "",
      custError && custError !== prev.custError ? custError : "",
      cpnError && cpnError !== prev.cpnError ? cpnError : "",
      notifyError && notifyError !== prev.notifyError ? notifyError : "",
    ].find(Boolean);
    prevAdminErrorsRef.current = {
      resetActionError,
      catError,
      regCustError,
      custError,
      cpnError,
      notifyError,
    };
    if (candidates) {
      showWrongActionNotice(candidates, "Admin Action Notice", "error");
    }
  }, [resetActionError, catError, regCustError, custError, cpnError, notifyError]);

  const handleConfirmResetBinAction = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!resetModal) return;
    setResetActionError("");
    setResetSubmitting(true);
    try {
      const endpoint =
        resetModal.mode === "reset"
          ? "/api/mbo-control/reset-month"
          : `/api/mbo-control/reset-month/${resetModal.binId}`;
      const method = resetModal.mode === "delete" ? "DELETE" : "POST";
      const payload =
        resetModal.mode === "reset"
          ? { currentPassword: resetPasswordInput, resetMonth: resetTargetMonth }
          : { currentPassword: resetPasswordInput };

      const res = await fetch(endpoint, {
        method,
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(payload),
      });
      const json = (await res.json()) as { message?: string; error?: string };
      if (!res.ok) {
        setResetActionError(json.error || "Operation failed. Check your admin password.");
        return;
      }
      showToast(json.message || "Monthly reset action completed.");
      setResetModal(null);
      setResetPasswordInput("");
      await fetchDashboard();
    } catch {
      setResetActionError("Network error while executing monthly reset action.");
    } finally {
      setResetSubmitting(false);
    }
  };

  const fetchDashboard = useCallback(async () => {
    try {
      const res = await fetch("/api/mbo-control/dashboard", { cache: "no-store" });
      if (res.status === 401) {
        window.location.assign("/mbo-control/login");
        return;
      }
      if (!res.ok) {
        setLoadError(`Could not load MBO dashboard (HTTP ${res.status}).`);
        return;
      }
      const json = (await res.json()) as DashboardPayload;
      setLoadError("");
      setData(json);
      setSettingsForm(json.settings || {});
      if (!adjProdInitializedRef.current && json.products[0]) {
        adjProdInitializedRef.current = true;
        setAdjProdId(json.products[0].id);
      }

      const unreadPending = json.orders.find(
        (o) => o.isUnreadAdmin && !seenUnreadIds.current.has(o.dbId)
      );
      if (unreadPending) {
        seenUnreadIds.current.add(unreadPending.dbId);
        setNewOrderPopup(unreadPending);
        if (json.settings?.notification_sound !== "false") {
          playNotificationChime();
        }
      }
    } catch {
      setLoadError("Network error while loading MBO dashboard.");
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    fetchDashboard();
    const timer = setInterval(fetchDashboard, 20000);
    return () => clearInterval(timer);
  }, [fetchDashboard]);

  const handleLogout = async () => {
    await fetch("/api/mbo-control/auth/logout", { method: "POST" });
    router.replace("/mbo-control/login");
    router.refresh();
  };

  const filteredProducts = useMemo(() => {
    if (!data) return [];
    const q = prodQuery.trim().toLowerCase();
    return data.products.filter((p) => {
      const matchesQ =
        !q ||
        p.name.toLowerCase().includes(q) ||
        (p.sku || "").toLowerCase().includes(q);
      const matchesCat =
        prodCatFilter === "all" || p.categoryId === prodCatFilter || p.categorySlug === prodCatFilter;
      const matchesAvail =
        prodAvailFilter === "all" ||
        (prodAvailFilter === "in" && p.stock > 0 && p.isAvailable) ||
        (prodAvailFilter === "out" && (p.stock <= 0 || !p.isAvailable)) ||
        (prodAvailFilter === "draft" && p.status === "draft") ||
        (prodAvailFilter === "published" && p.status === "published");
      return matchesQ && matchesCat && matchesAvail;
    });
  }, [data, prodQuery, prodCatFilter, prodAvailFilter]);

  const filteredOrders = useMemo(() => {
    if (!data) return [];
    if (orderStatusFilter === "all") return data.orders;
    return data.orders.filter((o) => o.status === orderStatusFilter);
  }, [data, orderStatusFilter]);

  const filteredCustomers = useMemo(() => {
    if (!data) return [];
    const q = custQuery.trim().toLowerCase();
    if (!q) return data.customers;
    return data.customers.filter(
      (c) =>
        c.name.toLowerCase().includes(q) ||
        c.email.toLowerCase().includes(q) ||
        c.phone.toLowerCase().includes(q) ||
        c.city.toLowerCase().includes(q) ||
        c.pinCode.toLowerCase().includes(q)
    );
  }, [data, custQuery]);

  const handleQuickProductPatch = async (
    prodId: string,
    patch: Record<string, unknown>,
    successMsg: string
  ) => {
    const res = await fetch(`/api/mbo-control/products/${prodId}`, {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(patch),
    });
    if (res.ok) {
      showToast(successMsg);
      await fetchDashboard();
    }
  };

  const handleDeleteProduct = async () => {
    if (!confirmDeleteProd) return;
    const res = await fetch(`/api/mbo-control/products/${confirmDeleteProd.id}`, {
      method: "DELETE",
    });
    if (res.ok) {
      showToast(`Deleted "${confirmDeleteProd.name}" (historical order records preserved)`);
      setConfirmDeleteProd(null);
      await fetchDashboard();
    }
  };

  const handleUploadCategoryImg = async (files: FileList | null) => {
    if (!files || !files[0]) return;
    const form = new FormData();
    form.append("folder", "categories");
    form.append("files", files[0]);
    const res = await fetch("/api/mbo-control/upload", { method: "POST", body: form });
    const json = (await res.json()) as { urls?: string[] };
    if (res.ok && json.urls?.[0]) {
      setCatImage(json.urls[0]);
      showToast("Category image uploaded");
    }
  };

  const handleSaveCategory = async (e: React.FormEvent) => {
    e.preventDefault();
    setCatError("");
    const res = await fetch("/api/mbo-control/categories", {
      method: editingCat ? "PATCH" : "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        id: editingCat?.id,
        name: catName,
        description: catDesc,
        image: catImage,
        parentId: catParentId || null,
        isVisible: catVisible,
        isStoryVisible: catStoryVisible,
      }),
    });
    const json = (await res.json()) as { error?: string };
    if (!res.ok) {
      setCatError(json.error || "Could not save category.");
      return;
    }
    showToast(editingCat ? "Category updated!" : "New category added to storefront!");
    setEditingCat(null);
    setCatName("");
    setCatDesc("");
    setCatParentId("");
    await fetchDashboard();
  };

  const handleDeleteCategory = async () => {
    if (!confirmDeleteCat?.id) return;
    setCatError("");
    const res = await fetch(`/api/mbo-control/categories/${confirmDeleteCat.id}`, {
      method: "DELETE",
    });
    const json = (await res.json()) as { error?: string };
    if (!res.ok) {
      setCatError(json.error || "Cannot delete category.");
      setConfirmDeleteCat(null);
      return;
    }
    showToast(`Deleted category "${confirmDeleteCat.name}"`);
    setConfirmDeleteCat(null);
    await fetchDashboard();
  };

  const resetCustomerForm = () => {
    setRegCustName("");
    setRegCustEmail("");
    setRegCustPhone("");
    setRegCustWhatsapp("");
    setRegCustAddress("");
    setRegCustCity("");
    setRegCustState("West Bengal");
    setRegCustPinCode("");
    setRegCustPassword("");
    setRegCustError("");
  };

  const handleRegisterCustomer = async (e: React.FormEvent) => {
    e.preventDefault();
    setRegCustError("");
    setRegCustSubmitting(true);
    try {
      const res = await fetch("/api/mbo-control/customers", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          name: regCustName,
          email: regCustEmail,
          phone: regCustPhone,
          whatsapp: regCustWhatsapp || regCustPhone,
          address: regCustAddress,
          city: regCustCity,
          state: regCustState,
          pinCode: regCustPinCode,
          password: regCustPassword || undefined,
        }),
      });
      const json = (await res.json()) as { customer?: AdminCustomerRecord; error?: string };
      if (!res.ok) {
        setRegCustError(json.error || "Could not register customer.");
        return;
      }
      showToast(`Registered customer "${json.customer?.name || regCustName}"`);
      resetCustomerForm();
      setRegCustModalOpen(false);
      await fetchDashboard();
    } catch {
      setRegCustError("Network error while registering customer.");
    } finally {
      setRegCustSubmitting(false);
    }
  };

  const handleDeleteCustomer = async () => {
    if (!confirmDeleteCust) return;
    setCustError("");
    setDeletingCust(true);
    try {
      const res = await fetch(`/api/mbo-control/customers/${confirmDeleteCust.id}`, {
        method: "DELETE",
      });
      const json = (await res.json()) as { error?: string };
      if (!res.ok) {
        setCustError(json.error || "Could not delete customer.");
        setConfirmDeleteCust(null);
        return;
      }
      showToast(`Deleted customer "${confirmDeleteCust.name}"`);
      setConfirmDeleteCust(null);
      await fetchDashboard();
    } catch {
      setCustError("Network error while deleting customer.");
      setConfirmDeleteCust(null);
    } finally {
      setDeletingCust(false);
    }
  };

  const resetCouponForm = () => {
    setEditingCoupon(null);
    setCpnCode("");
    setCpnDesc("");
    setCpnType("percent");
    setCpnValue("10");
    setCpnMinSubtotal("0");
    setCpnMaxDiscount("");
    setCpnExpiresAt("");
    setCpnIsActive(true);
    setCpnError("");
  };

  const handleSaveCoupon = async (e: React.FormEvent) => {
    e.preventDefault();
    setCpnError("");
    setCpnSaving(true);
    try {
      const res = await fetch("/api/mbo-control/coupons", {
        method: editingCoupon ? "PATCH" : "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          id: editingCoupon?.id,
          code: cpnCode,
          description: cpnDesc,
          type: cpnType,
          value: Number(cpnValue),
          minSubtotal: Number(cpnMinSubtotal || 0),
          maxDiscount: cpnMaxDiscount.trim() ? Number(cpnMaxDiscount) : null,
          isActive: cpnIsActive,
          expiresAt: cpnExpiresAt.trim() || null,
        }),
      });
      const json = (await res.json()) as { coupon?: AdminCouponRecord; error?: string };
      if (!res.ok) {
        setCpnError(json.error || "Could not save promo code.");
        return;
      }
      showToast(
        editingCoupon
          ? `Updated promo code "${json.coupon?.code}"`
          : `Created promo code "${json.coupon?.code}"`
      );
      resetCouponForm();
      await fetchDashboard();
    } catch {
      setCpnError("Network error while saving promo code.");
    } finally {
      setCpnSaving(false);
    }
  };

  const handleToggleCouponActive = async (cpn: AdminCouponRecord) => {
    setCpnError("");
    const res = await fetch(`/api/mbo-control/coupons/${cpn.id}`, {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ isActive: !cpn.isActive }),
    });
    const json = (await res.json()) as { error?: string };
    if (!res.ok) {
      setCpnError(json.error || "Could not update promo status.");
      return;
    }
    showToast(`${cpn.code} is now ${!cpn.isActive ? "Active" : "Paused"}`);
    await fetchDashboard();
  };

  const handleDeleteCoupon = async () => {
    if (!confirmDeleteCoupon) return;
    setCpnError("");
    const res = await fetch(`/api/mbo-control/coupons/${confirmDeleteCoupon.id}`, {
      method: "DELETE",
    });
    const json = (await res.json()) as { error?: string };
    if (!res.ok) {
      setCpnError(json.error || "Could not delete promo code.");
      setConfirmDeleteCoupon(null);
      return;
    }
    showToast(`Deleted promo code "${confirmDeleteCoupon.code}"`);
    if (editingCoupon?.id === confirmDeleteCoupon.id) resetCouponForm();
    setConfirmDeleteCoupon(null);
    await fetchDashboard();
  };

  const handleUpdateOrder = async (orderDbId: string, patch: Record<string, unknown>, msg: string) => {
    const res = await fetch(`/api/mbo-control/orders/${orderDbId}`, {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(patch),
    });
    if (res.ok) {
      const json = (await res.json()) as {
        order?: AdminOrderRecord;
        whatsappNotification?: {
          eventType: string;
          status: "sent" | "failed";
          recipient: string;
          errorMessage: string | null;
          waMeUrl: string;
        };
      };
      if (json.order && selectedOrder?.dbId === orderDbId) {
        setSelectedOrder(json.order);
      }
      if (json.whatsappNotification) {
        if (json.whatsappNotification.status === "sent") {
          setCustomerWaBanner(null);
          showToast(`${msg} · Customer notified on WhatsApp!`);
        } else {
          setCustomerWaBanner({
            orderId: json.order?.orderId || orderDbId,
            eventType: json.whatsappNotification.eventType,
            recipient: json.whatsappNotification.recipient,
            waMeUrl: json.whatsappNotification.waMeUrl,
            errorMessage: json.whatsappNotification.errorMessage,
          });
          showToast(`${msg} (WhatsApp Cloud API pending — click Send on WhatsApp Web)`);
        }
      } else {
        showToast(msg);
      }
      await fetchDashboard();
    }
  };

  const applyBroadcastPreset = (cat: "new_stock" | "offer" | "sale") => {
    setNotifyCategory(cat);
    if (cat === "new_stock") {
      setNotifyTitle("Fresh Aquarium Stocks Just Arrived at MBO!");
      setNotifyMessage(
        "Healthy farm-conditioned Guppies, Bettas, Shrimp, Aquatic Plants & supplies are freshly stocked. Order online from MBO today!"
      );
    } else if (cat === "offer") {
      setNotifyTitle("Exclusive Customer Offer at MBO Aquarium Shop!");
      setNotifyMessage(
        "Special offer for our MBO family! Enjoy curated savings on ornamental fish, plants & aquarium combos this week. Use coupon MBO10 at checkout!"
      );
    } else {
      setNotifyTitle("MBO Flash Sale Is Live — Up to 30% OFF!");
      setNotifyMessage(
        "Don't miss our limited-time aquarium sale on top varieties & starter combos. Limited stock available — grab your favourites now!"
      );
    }
  };

  const openNotifyCustomersModal = async (preset?: "new_stock" | "offer" | "sale") => {
    if (preset) applyBroadcastPreset(preset);
    setNotifyResult(null);
    setNotifyError("");
    setNotifyModalOpen(true);
    try {
      const res = await fetch("/api/mbo-control/notifications/broadcast", { cache: "no-store" });
      if (res.ok) {
        const stats = (await res.json()) as {
          totalUniqueCustomers: number;
          emailCount: number;
          phoneCount: number;
        };
        setNotifyStats(stats);
      }
    } catch {
      // Ignore stats fetch error
    }
  };

  const handleSendCustomerBroadcast = async (e: React.FormEvent) => {
    e.preventDefault();
    setNotifyError("");
    setNotifyResult(null);
    setNotifySubmitting(true);
    try {
      const res = await fetch("/api/mbo-control/notifications/broadcast", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          category: notifyCategory,
          title: notifyTitle.trim(),
          message: notifyMessage.trim(),
          sendWhatsApp: notifySendWhatsApp,
          sendEmail: notifySendEmail,
        }),
      });
      const json = (await res.json()) as {
        error?: string;
        result?: typeof notifyResult;
      };
      if (!res.ok || !json.result) {
        setNotifyError(json.error || "Could not send customer notifications.");
        return;
      }
      setNotifyResult(json.result);
      showToast(
        `Broadcast logged! Sent ${json.result.whatsappSent} WhatsApp & ${json.result.emailSent} Email notification(s).`
      );
      await fetchDashboard();
    } catch {
      setNotifyError("Network error sending customer notifications.");
    } finally {
      setNotifySubmitting(false);
    }
  };

  const handleAdjustStock = async (e: React.FormEvent) => {
    e.preventDefault();
    if (adjMode === "wastage") {
      const res = await fetch("/api/mbo-control/wasted-stock", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          productId: adjProdId,
          variationId: adjVarId || null,
          quantity: Math.max(1, Number(adjStock) || 1),
          reason: adjReason,
          recordedAt: adjDateTime ? new Date(adjDateTime).toISOString() : undefined,
        }),
      });
      const json = (await res.json()) as { error?: string; record?: WastedStockRecord };
      if (res.ok) {
        showToast(
          `Registered ${json.record?.quantity || adjStock} wasted unit(s) — Loss ${formatINR(
            json.record?.totalLossAmount || 0
          )} recorded.`
        );
        setAdjStock("1");
        await fetchDashboard();
      } else {
        showToast(json.error || "Could not register wasted stock.");
      }
      return;
    }

    const res = await fetch("/api/mbo-control/stock", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        productId: adjProdId,
        variationId: adjVarId || null,
        mode: adjMode,
        quantity: adjMode === "add" ? Number(adjStock) : undefined,
        newStock: Number(adjStock),
        reason: adjReason,
        recordedAt: adjDateTime ? new Date(adjDateTime).toISOString() : undefined,
      }),
    });
    const json = (await res.json()) as { error?: string };
    if (res.ok) {
      showToast(
        adjMode === "add"
          ? "Stock added & synced with Sales Report"
          : "Stock adjusted & movement logged"
      );
      await fetchDashboard();
    } else {
      showToast(json.error || "Stock update failed");
    }
  };

  const handleRetryWhatsApp = async (notifId: string) => {
    const res = await fetch(`/api/mbo-control/notifications/${notifId}/retry`, {
      method: "POST",
    });
    const json = (await res.json()) as { result?: { status: string; errorMessage?: string } };
    if (json.result?.status === "sent") {
      showToast("WhatsApp notification delivered!");
    } else {
      showToast(json.result?.errorMessage || "WhatsApp retry failed — check credentials.");
    }
    await fetchDashboard();
  };

  const handleSaveOrderDeliveryFee = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedOrder) return;
    const feeNum = Math.max(0, Math.round(Number(editShippingFee) || 0));
    setSavingShippingFee(true);
    try {
      await handleUpdateOrder(
        selectedOrder.dbId,
        {
          shippingFee: feeNum,
          note: `Delivery charge updated to Rs. ${feeNum} after customer phone confirmation`,
        },
        `Delivery charge updated to ${formatINR(feeNum)} for #${selectedOrder.orderId}`
      );
    } finally {
      setSavingShippingFee(false);
    }
  };

  const handleDeleteNotifications = async (
    payload: { mode: "single"; id: string } | { mode: "date_range" } | { mode: "all" }
  ) => {
    if (payload.mode === "all") {
      if (!window.confirm("Delete ALL notification logs permanently? This cannot be undone.")) return;
    } else if (payload.mode === "date_range") {
      if (!notifFromDate && !notifToDate) {
        showToast("Please select From Date or To Date first.");
        return;
      }
      if (
        !window.confirm(
          `Delete notifications between ${notifFromDate || "start"} and ${notifToDate || "today"}?`
        )
      ) {
        return;
      }
    }

    setNotifDeleting(true);
    try {
      const body =
        payload.mode === "single"
          ? { mode: "single", id: payload.id }
          : payload.mode === "all"
          ? { mode: "all" }
          : {
              mode: "date_range",
              fromDate: notifFromDate ? `${notifFromDate}T00:00:00.000Z` : undefined,
              toDate: notifToDate ? `${notifToDate}T23:59:59.999Z` : undefined,
            };
      const res = await fetch("/api/mbo-control/notifications", {
        method: "DELETE",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(body),
      });
      const json = (await res.json()) as { deleted?: number; error?: string };
      if (!res.ok) {
        showToast(json.error || "Could not delete notification(s).");
        return;
      }
      showToast(`Deleted ${json.deleted ?? 0} notification record(s).`);
      await fetchDashboard();
    } finally {
      setNotifDeleting(false);
    }
  };

  const availableYears = useMemo(() => {
    const yrs = new Set<string>([dashYear || "2026"]);
    data?.orders.forEach((o) => {
      if (o.createdAt) yrs.add(o.createdAt.slice(0, 4));
    });
    data?.wastedStock?.forEach((w) => {
      const dt = w.recordedAt || w.createdAt;
      if (dt) yrs.add(dt.slice(0, 4));
    });
    data?.expenses.forEach((ex) => {
      if (ex.expenseDate) yrs.add(ex.expenseDate.slice(0, 4));
    });
    return Array.from(yrs).sort((a, b) => b.localeCompare(a));
  }, [data, dashYear]);

  const periodStats = useMemo(() => {
    if (!data) return null;
    if (dashPeriodMode === "all") {
      return {
        orderCounts: data.stats.orderCounts,
        salesRevenue: data.stats.salesRevenue,
        estimatedProfit: data.stats.estimatedProfit,
        estimatedLoss: data.stats.estimatedLoss,
        refundsLoss: data.stats.refundsLoss ?? data.profitLoss.refunds ?? 0,
        wastedStockLoss: data.stats.wastedStockLoss || 0,
        stockValueAtCost: data.stats.stockValueAtCost,
      };
    }

    const prefix = dashPeriodMode === "year" ? dashYear : `${dashYear}-${dashMonth}`;
    const matches = (iso?: string) => Boolean(iso && iso.startsWith(prefix));

    const fOrders = data.orders.filter((o) => matches(o.createdAt));
    const fWasted = (data.wastedStock || []).filter((w) => matches(w.recordedAt || w.createdAt));
    const fExtraExp = data.expenses.filter((ex) => !ex.orderDbId && matches(ex.expenseDate));

    let salesRevenue = 0;
    let totalPurchaseCost = 0;
    let shippingFee = 0;
    let shippingExpenseActual = 0;
    let packagingExpense = 0;
    let discount = 0;
    let refunds = 0;

    for (const o of fOrders) {
      if (o.status !== "Cancelled") {
        salesRevenue += o.subtotal;
        totalPurchaseCost += o.totalPurchaseCost;
        shippingFee += o.shippingFee;
        shippingExpenseActual += o.shippingExpenseActual;
        packagingExpense += o.packagingExpense;
        discount += o.discount;
        refunds += o.refundAmount;
      }
    }

    const wastedLoss = fWasted.reduce((s, w) => s + w.totalLossAmount, 0);
    const otherExp = fExtraExp.reduce((s, ex) => s + ex.amount, 0);
    const estimatedProfit =
      salesRevenue -
      totalPurchaseCost +
      shippingFee -
      shippingExpenseActual -
      packagingExpense -
      otherExp -
      discount -
      refunds -
      wastedLoss;

    return {
      orderCounts: {
        total: fOrders.length,
        unreadNew: fOrders.filter((o) => o.isUnreadAdmin).length,
        pending: fOrders.filter((o) => o.status === "Pending").length,
        confirmed: fOrders.filter((o) => o.status === "Confirmed").length,
        processing: fOrders.filter((o) => o.status === "Processing").length,
        shipped: fOrders.filter((o) => o.status === "Shipped").length,
        completed: fOrders.filter((o) => o.status === "Completed" || o.status === "Delivered").length,
        cancelled: fOrders.filter((o) => o.status === "Cancelled").length,
        refunded: fOrders.filter((o) => o.status === "Refunded").length,
      },
      salesRevenue,
      estimatedProfit,
      estimatedLoss: refunds + wastedLoss,
      refundsLoss: refunds,
      wastedStockLoss: wastedLoss,
      stockValueAtCost: data.stats.stockValueAtCost,
    };
  }, [data, dashPeriodMode, dashYear, dashMonth]);

  const handleAddExpense = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!expAmount || Number(expAmount) <= 0) return;
    await fetch("/api/mbo-control/settings", {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        expense: {
          category: expCategory,
          description: expDesc,
          amount: Number(expAmount),
        },
      }),
    });
    setExpDesc("");
    setExpAmount("");
    showToast("Expense recorded in P&L ledger");
    await fetchDashboard();
  };

  const handleSaveSettings = async (e: React.FormEvent) => {
    e.preventDefault();
    const payloadSettings: Record<string, string> = { ...settingsForm };
    if (
      !payloadSettings.smtp_host?.trim() &&
      (payloadSettings.smtp_user?.trim().toLowerCase().endsWith("@gmail.com") ||
        payloadSettings.smtp_pass?.trim() ||
        payloadSettings.smtp_pass_configured === "true")
    ) {
      payloadSettings.smtp_host = "smtp.gmail.com";
    }
    if (!payloadSettings.smtp_port?.trim()) {
      payloadSettings.smtp_port = "587";
    }
    await fetch("/api/mbo-control/settings", {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ settings: payloadSettings }),
    });
    showToast("MBO store settings saved");
    await fetchDashboard();
  };

  const currentStoreOrigin = useMemo(() => {
    const latNum = Number(settingsForm.store_lat);
    const lngNum = Number(settingsForm.store_lng);
    const radNum = Number(settingsForm.delivery_radius_km);
    return {
      lat:
        Number.isFinite(latNum) && Math.abs(latNum) <= 90 && settingsForm.store_lat?.trim()
          ? latNum
          : STORE_ORIGIN.lat,
      lng:
        Number.isFinite(lngNum) && Math.abs(lngNum) <= 180 && settingsForm.store_lng?.trim()
          ? lngNum
          : STORE_ORIGIN.lng,
      name: settingsForm.store_location_label?.trim() || STORE_ORIGIN.name,
      pinCode: settingsForm.store_pin_code?.trim() || STORE_ORIGIN.pinCode,
      maxRadiusKm:
        Number.isFinite(radNum) && radNum > 0 ? radNum : STORE_ORIGIN.maxRadiusKm,
    };
  }, [
    settingsForm.delivery_radius_km,
    settingsForm.store_lat,
    settingsForm.store_lng,
    settingsForm.store_location_label,
    settingsForm.store_pin_code,
  ]);

  const handleConfirmStoreLocation = async (loc: SelectedMapLocation) => {
    const resolvedLabel =
      [loc.addressLine, loc.city, loc.state].filter(Boolean).join(", ") ||
      `${loc.lat.toFixed(5)}, ${loc.lng.toFixed(5)}`;
    const nextPatch: Record<string, string> = {
      store_lat: String(loc.lat),
      store_lng: String(loc.lng),
      store_location_label: resolvedLabel,
      store_pin_code: loc.pinCode || settingsForm.store_pin_code || STORE_ORIGIN.pinCode,
    };
    setSettingsForm((prev) => ({ ...prev, ...nextPatch }));
    const res = await fetch("/api/mbo-control/settings", {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ settings: nextPatch }),
    });
    if (res.ok) {
      showToast(`Store location updated: ${resolvedLabel}`);
      await fetchDashboard();
    } else {
      showToast("Could not save store location.");
    }
  };

  const handleChangeRegisteredEmail = async (e: React.FormEvent) => {
    e.preventDefault();
    setEmailErr("");
    setSavingEmail(true);
    try {
      const res = await fetch("/api/mbo-control/auth/account", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          action: "change_email",
          newEmail: newRegEmail,
          currentPassword: emailCurrentPwd,
        }),
      });
      const json = (await res.json()) as {
        error?: string;
        message?: string;
        admin?: { email: string };
      };
      if (!res.ok) {
        setEmailErr(json.error || "Could not update registered email.");
        return;
      }
      if (json.admin?.email) setAdminEmailDisplay(json.admin.email);
      setNewRegEmail("");
      setEmailCurrentPwd("");
      showToast(json.message || "Registered admin email updated!");
      await fetchDashboard();
    } finally {
      setSavingEmail(false);
    }
  };

  const handleChangeAdminPassword = async (e: React.FormEvent) => {
    e.preventDefault();
    setPwdErr("");
    if (newAdminPwd.length < 8) {
      setPwdErr("New password must be at least 8 characters long.");
      return;
    }
    if (newAdminPwd !== confirmAdminPwd) {
      setPwdErr("New password and confirmation do not match.");
      return;
    }
    setSavingPwd(true);
    try {
      const res = await fetch("/api/mbo-control/auth/account", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          action: "change_password",
          currentPassword: currAdminPwd,
          newPassword: newAdminPwd,
          confirmPassword: confirmAdminPwd,
        }),
      });
      const json = (await res.json()) as { error?: string; message?: string };
      if (!res.ok) {
        setPwdErr(json.error || "Could not update password.");
        return;
      }
      setCurrAdminPwd("");
      setNewAdminPwd("");
      setConfirmAdminPwd("");
      showToast(json.message || "Administrator password updated!");
    } finally {
      setSavingPwd(false);
    }
  };

  const NAV_ITEMS: { key: SidebarKey; label: string; icon: React.ComponentType<{ className?: string }>; badge?: number }[] = [
    { key: "dashboard", label: "Dashboard", icon: LayoutDashboard },
    { key: "products", label: "Products", icon: Box, badge: data?.products.length },
    { key: "add-product", label: "Add New Product", icon: PackagePlus },
    { key: "categories", label: "Categories", icon: FolderTree },
    {
      key: "coupons",
      label: "Coupons / Promo Codes",
      icon: Tag,
      badge: data?.coupons?.filter((c) => c.isActive).length || undefined,
    },
    {
      key: "orders",
      label: "Orders",
      icon: ClipboardList,
      badge: data?.stats.orderCounts.unreadNew || undefined,
    },
    { key: "billing", label: "Billing & POS", icon: Receipt },
    { key: "inventory", label: "Inventory / Add Stock", icon: RefreshCw, badge: data?.stats.lowStockCount || undefined },
    { key: "available-stock", label: "Available Stock Details", icon: PackageCheck },
    { key: "customers", label: "Customers", icon: Users },
    { key: "sales-reports", label: "Sales Reports", icon: BarChart3 },
    { key: "profit-loss", label: "Profit & Loss", icon: TrendingUp },
    { key: "notifications", label: "Notifications", icon: Bell },
    { key: "settings", label: "Settings", icon: Settings },
  ];

  const SidebarInner = () => (
    <div className="flex h-full flex-col bg-gradient-to-b from-[#070D19] via-[#0F172A] to-[#0B1736] text-white shadow-xl">
      <div className="flex items-center justify-between border-b border-white/10 px-5 py-4">
        <div className="flex items-center gap-2.5">
          <img
            src="/images/mbo-logo.jpg"
            alt="MBO Aquarium Shop Logo"
            className="h-9 w-12 shrink-0 rounded-xl border border-white/25 object-cover shadow-md"
          />
          <div>
            <div className="font-[family-name:var(--font-outfit)] text-sm font-extrabold tracking-tight">
              MBO CONTROL
            </div>
            <div className="text-[10px] font-bold tracking-wider text-sky-300">
              {initialAdmin.role.replace("_", " ").toUpperCase()}
            </div>
          </div>
        </div>
        <button
          type="button"
          onClick={() => setMobileNavOpen(false)}
          className="rounded p-1 text-slate-400 hover:text-white lg:hidden"
        >
          <X className="h-5 w-5" />
        </button>
      </div>

      <nav className="flex-1 space-y-1 overflow-y-auto px-3 py-4">
        {NAV_ITEMS.map((item) => {
          const Icon = item.icon;
          const active = activeNav === item.key && !editingProduct;
          return (
            <button
              key={item.key}
              type="button"
              onClick={() => {
                setEditingProduct(null);
                setActiveNav(item.key);
                setMobileNavOpen(false);
              }}
              className={`flex w-full items-center justify-between rounded-xl px-3.5 py-2.5 text-xs font-semibold transition-all ${
                active
                  ? "bg-gradient-to-r from-[#1E3A8A] to-[#0284C7] text-white shadow-md shadow-sky-950/50"
                  : "text-slate-300 hover:bg-white/10 hover:text-white"
              }`}
            >
              <span className="flex items-center gap-2.5">
                <Icon className="h-4 w-4" />
                {item.label}
              </span>
              {item.badge !== undefined && item.badge > 0 && (
                <span className="rounded-full bg-[#DC2626] px-2 py-0.5 text-[10px] font-bold text-white">
                  {item.badge}
                </span>
              )}
            </button>
          );
        })}
      </nav>

      <div className="border-t border-white/10 p-3 space-y-2">
        <Link
          href="/"
          target="_blank"
          className="flex w-full items-center justify-center gap-1.5 rounded-xl border border-white/20 py-2 text-xs font-semibold text-slate-200 hover:bg-white/10"
        >
          View Storefront <ArrowUpRight className="h-3.5 w-3.5" />
        </Link>
        <button
          type="button"
          onClick={handleLogout}
          className="flex w-full items-center justify-center gap-2 rounded-xl bg-red-600/90 py-2.5 text-xs font-bold text-white transition hover:bg-red-600"
        >
          <LogOut className="h-4 w-4" /> Logout
        </button>
      </div>
    </div>
  );

  return (
    <div className="flex min-h-screen bg-[#F1F5F9] text-[#0F172A]">
      {/* Desktop Fixed Sidebar */}
      <aside className="no-print hidden w-64 shrink-0 lg:block print:hidden">
        <div className="sticky top-0 h-screen">
          <SidebarInner />
        </div>
      </aside>

      {/* Mobile Sidebar Drawer */}
      {mobileNavOpen && (
        <div className="no-print fixed inset-0 z-50 flex lg:hidden print:hidden">
          <div className="fixed inset-0 bg-slate-950/55 backdrop-blur-xs" onClick={() => setMobileNavOpen(false)} />
          <aside className="relative z-10 h-full w-72 max-w-[85vw]">
            <SidebarInner />
          </aside>
        </div>
      )}

      {/* Main Content Workspace */}
      <div className="flex min-w-0 flex-1 flex-col">
        {/* Top Bar */}
        <header className="no-print sticky top-0 z-30 flex items-center justify-between gap-2 border-b border-slate-200/80 bg-white/90 px-3 py-3 shadow-2xs backdrop-blur-xl sm:gap-3 sm:px-6 print:hidden">
          <div className="flex min-w-0 flex-1 items-center gap-2.5 sm:gap-3">
            <button
              type="button"
              onClick={() => setMobileNavOpen(true)}
              aria-label="Open admin menu"
              className="shrink-0 rounded-lg border border-slate-200 p-2 lg:hidden"
            >
              <Menu className="h-5 w-5" />
            </button>
            <div className="min-w-0 flex-1">
              <h1 className="truncate font-[family-name:var(--font-outfit)] text-sm font-extrabold text-[#0F172A] sm:text-lg">
                THE MYSTERY &amp; BEAUTY OF THE OCEAN (MBO)
              </h1>
              <p className="truncate text-[11px] text-slate-500">
                Signed in as <strong>{initialAdmin.name}</strong>{" "}
                <span className="hidden sm:inline">({data?.admin?.email || adminEmailDisplay})</span>
              </p>
            </div>
          </div>

          <div className="flex shrink-0 items-center gap-1.5 sm:gap-2">
            {(initialAdmin.role === "super_admin" || initialAdmin.role === "manager") && (
              <button
                type="button"
                onClick={() => setStoreMapModalOpen(true)}
                title="Select Store Location on Map"
                className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 bg-[#F8FAFC] px-3 py-1.5 text-xs font-bold text-[#0F172A] shadow-xs transition hover:border-[#1E3A8A] hover:bg-blue-50 hover:text-[#1E3A8A]"
              >
                <MapPin className="h-3.5 w-3.5 text-[#DC2626]" />
                <span className="hidden md:inline">Store Location</span>
                <span className="md:hidden">Map</span>
              </button>
            )}
            <button
              type="button"
              onClick={() => openNotifyCustomersModal()}
              className="inline-flex items-center gap-1.5 rounded-lg bg-[#1E3A8A] px-3 py-1.5 text-xs font-bold text-white shadow-xs transition hover:bg-[#0F172A]"
            >
              <Megaphone className="h-3.5 w-3.5" />
              <span className="hidden sm:inline">Notify Customers</span>
              <span className="sm:hidden">Notify</span>
            </button>
            <button
              type="button"
              onClick={() => setActiveNav("orders")}
              className="relative rounded-lg border border-slate-200 bg-[#F5F7FA] px-3 py-1.5 text-xs font-bold text-[#0F172A]"
            >
              <span className="flex items-center gap-1.5">
                <Bell className="h-4 w-4 text-[#1E3A8A]" />
                <span className="hidden sm:inline">Pending:</span>
                <span>{data?.stats.orderCounts.pending ?? 0}</span>
              </span>
            </button>
            <button
              type="button"
              onClick={fetchDashboard}
              title="Refresh data"
              className="rounded-lg border border-slate-200 p-2 text-slate-600 hover:bg-slate-100"
            >
              <RefreshCw className="h-4 w-4" />
            </button>
          </div>
        </header>

        <div className="flex-1 p-4 sm:p-6 print:p-0">
          {customerWaBanner && (
            <div className="no-print mb-4 flex flex-wrap items-center justify-between gap-3 rounded-xl border border-emerald-300 bg-emerald-50 px-4 py-3 text-xs text-[#0F172A]">
              <div className="space-y-0.5">
                <div className="font-extrabold">
                  Customer WhatsApp Update Ready — Order #{customerWaBanner.orderId} ({customerWaBanner.eventType.toUpperCase()})
                </div>
                <p className="text-[11px] text-slate-600">
                  Recipient: {customerWaBanner.recipient || "Customer"} ·{" "}
                  {customerWaBanner.errorMessage || "Send via WhatsApp Web directly in 1 click."}
                </p>
              </div>
              <div className="flex items-center gap-2">
                {customerWaBanner.waMeUrl && (
                  <a
                    href={customerWaBanner.waMeUrl}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="inline-flex items-center gap-1.5 rounded-lg bg-[#16A34A] px-3.5 py-1.5 font-bold text-white hover:bg-[#15803D]"
                  >
                    <MessageCircle className="h-3.5 w-3.5" />
                    Send on WhatsApp Web
                  </a>
                )}
                <button
                  type="button"
                  onClick={() => setCustomerWaBanner(null)}
                  aria-label="Dismiss WhatsApp banner"
                  className="rounded p-1 text-slate-500 hover:bg-emerald-100"
                >
                  <X className="h-4 w-4" />
                </button>
              </div>
            </div>
          )}

          {loadError && !data ? (
            <div className="rounded-2xl border border-red-200 bg-white p-10 text-center space-y-3">
              <p className="text-sm font-bold text-[#DC2626]">{loadError}</p>
              <button
                type="button"
                onClick={() => {
                  setLoading(true);
                  setLoadError("");
                  void fetchDashboard();
                }}
                className="rounded-lg bg-[#0F172A] px-4 py-2 text-xs font-bold text-white hover:bg-[#1E3A8A]"
              >
                Retry Loading Dashboard
              </button>
            </div>
          ) : loading || !data ? (
            <div className="rounded-2xl border border-slate-200 bg-white p-12 text-center text-sm text-slate-500">
              Loading encrypted MBO operations database...
            </div>
          ) : editingProduct ? (
            <ProductEditorForm
              categories={data.categories}
              initialProduct={editingProduct}
              onCategoryCreated={fetchDashboard}
              onSaved={async () => {
                setEditingProduct(null);
                setActiveNav("products");
                await fetchDashboard();
              }}
              onCancel={() => setEditingProduct(null)}
            />
          ) : activeNav === "add-product" ? (
            <ProductEditorForm
              categories={data.categories}
              onCategoryCreated={fetchDashboard}
              onSaved={async () => {
                setActiveNav("products");
                await fetchDashboard();
              }}
            />
          ) : activeNav === "dashboard" ? (
            <div className="space-y-6">
              {/* Period Filter Bar: Month / Year / All Time (#14) */}
              <div className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-slate-200 bg-white p-4 shadow-xs">
                <div className="flex items-center gap-2">
                  <Calendar className="h-4 w-4 text-[#1E3A8A]" />
                  <div>
                    <div className="text-sm font-extrabold text-[#0F172A]">
                      Business Overview Period
                    </div>
                    <p className="text-[11px] text-slate-500">
                      Filter orders, sales revenue, profit, and wasted stock loss by Month, Year, or All Time.
                    </p>
                  </div>
                </div>
                <div className="flex flex-wrap items-center gap-2 text-xs">
                  {(
                    [
                      { id: "all", label: "All Time" },
                      { id: "year", label: "By Year" },
                      { id: "month", label: "By Month" },
                    ] as const
                  ).map((mode) => (
                    <button
                      key={mode.id}
                      type="button"
                      onClick={() => setDashPeriodMode(mode.id)}
                      className={`rounded-lg px-3 py-1.5 font-bold transition-colors ${
                        dashPeriodMode === mode.id
                          ? "bg-[#0F172A] text-white"
                          : "border border-slate-200 bg-[#F5F7FA] text-slate-700 hover:bg-slate-200"
                      }`}
                    >
                      {mode.label}
                    </button>
                  ))}

                  {dashPeriodMode !== "all" && (
                    <select
                      aria-label="Select Dashboard Year"
                      value={dashYear}
                      onChange={(e) => setDashYear(e.target.value)}
                      className="rounded-lg border border-slate-300 bg-white px-2.5 py-1.5 font-bold text-[#0F172A]"
                    >
                      {availableYears.map((y) => (
                        <option key={y} value={y}>
                          {y}
                        </option>
                      ))}
                    </select>
                  )}

                  {dashPeriodMode === "month" && (
                    <select
                      aria-label="Select Dashboard Month"
                      value={dashMonth}
                      onChange={(e) => setDashMonth(e.target.value)}
                      className="rounded-lg border border-slate-300 bg-white px-2.5 py-1.5 font-bold text-[#0F172A]"
                    >
                      {[
                        ["01", "January"],
                        ["02", "February"],
                        ["03", "March"],
                        ["04", "April"],
                        ["05", "May"],
                        ["06", "June"],
                        ["07", "July"],
                        ["08", "August"],
                        ["09", "September"],
                        ["10", "October"],
                        ["11", "November"],
                        ["12", "December"],
                      ].map(([mVal, mName]) => (
                        <option key={mVal} value={mVal}>
                          {mName}
                        </option>
                      ))}
                    </select>
                  )}
                </div>
              </div>

              {/* 12 Dashboard Overview KPIs */}
              <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-4">
                {[
                  { label: "Total Orders", val: (periodStats || data.stats).orderCounts.total, tone: "text-[#0F172A]" },
                  { label: "New / Unread Orders", val: (periodStats || data.stats).orderCounts.unreadNew, tone: "text-[#DC2626]" },
                  { label: "Pending Orders", val: (periodStats || data.stats).orderCounts.pending, tone: "text-amber-600" },
                  { label: "Confirmed Orders", val: (periodStats || data.stats).orderCounts.confirmed, tone: "text-blue-700" },
                  { label: "Processing Orders", val: (periodStats || data.stats).orderCounts.processing, tone: "text-indigo-700" },
                  { label: "Shipped Orders", val: (periodStats || data.stats).orderCounts.shipped, tone: "text-[#1E3A8A]" },
                  { label: "Completed Orders", val: (periodStats || data.stats).orderCounts.completed, tone: "text-[#16A34A]" },
                  { label: "Cancelled Orders", val: (periodStats || data.stats).orderCounts.cancelled, tone: "text-slate-600" },
                  { label: "Refunded Orders", val: (periodStats || data.stats).orderCounts.refunded ?? 0, tone: "text-[#DC2626]" },
                  { label: "Total Sales Revenue", val: formatINR((periodStats || data.stats).salesRevenue), tone: "text-[#111111]" },
                  { label: "Total Estimated Profit", val: formatINR((periodStats || data.stats).estimatedProfit), tone: "text-[#16A34A]" },
                  {
                    label: "Refunds Loss",
                    val: formatINR((periodStats || data.stats).refundsLoss ?? data.profitLoss.refunds ?? 0),
                    tone: "text-[#DC2626]",
                  },
                  {
                    label: "Wasted Stock Loss",
                    val: formatINR(
                      (periodStats || data.stats).wastedStockLoss ??
                        (data.profitLoss.wastedStockLoss || 0)
                    ),
                    tone: "text-[#DC2626]",
                  },
                  {
                    label: "Current Stock Value (Cost)",
                    val: formatINR((periodStats || data.stats).stockValueAtCost),
                    tone: "text-[#1E3A8A]",
                  },
                ].map((k) => (
                  <div
                    key={k.label}
                    className="rounded-2xl border border-slate-200/80 bg-white p-4 shadow-xs transition-all duration-200 hover:-translate-y-0.5 hover:shadow-md"
                  >
                    <div className="text-[11px] font-bold uppercase tracking-wider text-slate-500">
                      {k.label}
                    </div>
                    <div
                      className={`mt-1.5 font-[family-name:var(--font-outfit)] text-xl font-extrabold tabular-nums sm:text-2xl ${k.tone}`}
                    >
                      {k.val}
                    </div>
                  </div>
                ))}
              </div>

              {/* Quick Low-Stock & Unread Order Actions */}
              <div className="grid grid-cols-1 gap-6 lg:grid-cols-2">
                <div className="rounded-2xl border border-slate-200 bg-white p-5">
                  <div className="flex items-center justify-between">
                    <h2 className="font-[family-name:var(--font-outfit)] text-base font-extrabold text-[#0F172A]">
                      Recent Orders
                    </h2>
                    <button
                      type="button"
                      onClick={() => setActiveNav("orders")}
                      className="text-xs font-bold text-[#1E3A8A] hover:underline"
                    >
                      Manage All Orders →
                    </button>
                  </div>
                  <div className="mt-4 space-y-2.5">
                    {data.orders.slice(0, 5).map((o) => (
                      <div
                        key={o.dbId}
                        onClick={() => {
                          setSelectedOrder(o);
                          setActiveNav("orders");
                        }}
                        className={`flex cursor-pointer items-center justify-between rounded-xl border p-3 text-xs transition hover:bg-[#F5F7FA] ${
                          o.isUnreadAdmin ? "border-red-300 bg-red-50/40" : "border-slate-100"
                        }`}
                      >
                        <div>
                          <div className="font-mono font-extrabold text-[#1E3A8A]">#{o.orderId}</div>
                          <div className="text-slate-600">{o.customerName} · {o.city}</div>
                        </div>
                        <div className="text-right">
                          <div className="font-extrabold text-[#111111]">{formatINR(o.total)}</div>
                          <div className="text-[11px] font-bold text-[#16A34A]">{o.status}</div>
                        </div>
                      </div>
                    ))}
                  </div>
                </div>

                <div className="rounded-2xl border border-slate-200 bg-white p-5">
                  <div className="flex items-center justify-between">
                    <h2 className="font-[family-name:var(--font-outfit)] text-base font-extrabold text-[#0F172A]">
                      Low Stock &amp; Out-of-Stock Alerts
                    </h2>
                    <button
                      type="button"
                      onClick={() => setActiveNav("inventory")}
                      className="text-xs font-bold text-[#1E3A8A] hover:underline"
                    >
                      Adjust Inventory →
                    </button>
                  </div>
                  <div className="mt-4 space-y-2">
                    {data.products
                      .filter((p) => p.stock <= Number(data.settings.low_stock_threshold || "5"))
                      .slice(0, 6)
                      .map((p) => (
                        <div
                          key={p.id}
                          className="flex items-center justify-between rounded-xl border border-slate-100 p-3 text-xs"
                        >
                          <div className="flex items-center gap-2.5 min-w-0">
                            <img src={p.images[0]} alt={p.name} className="h-9 w-7 rounded object-cover" />
                            <span className="truncate font-semibold">{p.name}</span>
                          </div>
                          <span
                            className={`shrink-0 rounded-full px-2.5 py-0.5 font-bold ${
                              p.stock <= 0 ? "bg-red-100 text-[#DC2626]" : "bg-amber-100 text-amber-800"
                            }`}
                          >
                            {p.stock <= 0 ? "Out of Stock" : `${p.stock} left`}
                          </span>
                        </div>
                      ))}
                  </div>
                </div>
              </div>

              {/* Reset Month Record History & Monthly Bin Recovery (Super Admin + Password) */}
              {initialAdmin.role === "super_admin" && (
                <div className="rounded-2xl border-2 border-red-200 bg-white p-5 space-y-4">
                  <div className="flex flex-wrap items-center justify-between gap-3">
                    <div className="flex items-start gap-3">
                      <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-red-100 text-[#DC2626]">
                        <RotateCcw className="h-5 w-5" />
                      </div>
                      <div>
                        <h2 className="font-[family-name:var(--font-outfit)] text-base font-extrabold text-[#0F172A]">
                          Reset Month Record History &amp; Recovery Bin
                        </h2>
                        <p className="text-xs text-slate-600">
                          Resets all stock quantities to <strong>0</strong> and clears all transaction, billing, wastage, and shipment history. Deleted records are stored safely in the Monthly Bin below and can be restored anytime (requires Admin Password).
                        </p>
                      </div>
                    </div>

                    <div className="flex flex-wrap items-center gap-2">
                      <input
                        type="month"
                        aria-label="Reset Month"
                        value={resetTargetMonth}
                        onChange={(e) => setResetTargetMonth(e.target.value)}
                        className="rounded-lg border border-slate-300 bg-[#F8FAFC] px-3 py-2 text-xs font-bold text-[#0F172A]"
                      />
                      <button
                        type="button"
                        onClick={() => {
                          setResetActionError("");
                          setResetPasswordInput("");
                          setResetModal({
                            mode: "reset",
                            monthLabel: resetTargetMonth,
                          });
                        }}
                        className="inline-flex items-center gap-1.5 rounded-lg bg-[#DC2626] px-4 py-2 text-xs font-extrabold text-white hover:bg-red-700"
                      >
                        <Lock className="h-3.5 w-3.5" />
                        Reset Month
                      </button>
                    </div>
                  </div>

                  {/* Monthly Bin Table */}
                  <div className="rounded-xl border border-slate-200 bg-[#F8FAFC] p-4">
                    <div className="flex items-center justify-between">
                      <h3 className="text-xs font-extrabold uppercase tracking-wider text-[#0F172A]">
                        Monthly Bin (Archived History · Restore Anytime)
                      </h3>
                      <span className="rounded-full bg-slate-200 px-2.5 py-0.5 text-[11px] font-bold text-slate-700">
                        {(data.resetBins || []).length} archive(s)
                      </span>
                    </div>

                    {(data.resetBins || []).length === 0 ? (
                      <p className="mt-2 text-xs text-slate-500">
                        No monthly reset archives in the bin yet. When you run Reset Month, the cleared stock and transaction/shipment snapshot appears here for recovery.
                      </p>
                    ) : (
                      <div className="mt-3 overflow-x-auto">
                        <table className="w-full min-w-[680px] text-left text-xs">
                          <thead className="border-b border-slate-200 text-slate-500">
                            <tr>
                              <th className="px-2 py-2">Month</th>
                              <th className="px-2 py-2">Reset Date &amp; By</th>
                              <th className="px-2 py-2">Archived Records Stored in Bin</th>
                              <th className="px-2 py-2">Status</th>
                              <th className="px-2 py-2 text-right">Actions</th>
                            </tr>
                          </thead>
                          <tbody className="divide-y divide-slate-200">
                            {(data.resetBins || []).map((bin) => (
                              <tr key={bin.id} className="bg-white">
                                <td className="px-2 py-2.5 font-mono font-extrabold text-[#1E3A8A]">
                                  {bin.resetMonth}
                                </td>
                                <td className="px-2 py-2.5 text-[11px] text-slate-600">
                                  <div>{new Date(bin.createdAt).toLocaleString("en-IN")}</div>
                                  <div className="font-semibold text-slate-700">By {bin.resetBy}</div>
                                </td>
                                <td className="px-2 py-2.5 text-[11px] text-slate-700">
                                  <strong>{bin.summary.totalStockUnitsCleared}</strong> stock units ({bin.summary.productsZeroed} products) ·{" "}
                                  <strong>{bin.summary.ordersCount}</strong> orders/shipments ·{" "}
                                  <strong>{bin.summary.paymentsCount + bin.summary.billingPaymentsCount}</strong> payments ·{" "}
                                  <strong>{bin.summary.billingDocsCount}</strong> bills ·{" "}
                                  <strong>{bin.summary.movementsCount}</strong> movements ·{" "}
                                  <strong>{bin.summary.wastedCount}</strong> wastage
                                </td>
                                <td className="px-2 py-2.5">
                                  {bin.status === "in_bin" ? (
                                    <span className="inline-flex rounded-full bg-amber-100 px-2.5 py-0.5 text-[10px] font-extrabold text-amber-800">
                                      In Bin (Restorable)
                                    </span>
                                  ) : (
                                    <div className="space-y-0.5">
                                      <span className="inline-flex rounded-full bg-emerald-100 px-2.5 py-0.5 text-[10px] font-extrabold text-[#16A34A]">
                                        Restored
                                      </span>
                                      {bin.restoredAt && (
                                        <div className="text-[10px] text-slate-500">
                                          {new Date(bin.restoredAt).toLocaleString("en-IN")}
                                        </div>
                                      )}
                                    </div>
                                  )}
                                </td>
                                <td className="px-2 py-2.5 text-right">
                                  <div className="inline-flex items-center gap-1.5">
                                    {bin.status === "in_bin" && (
                                      <button
                                        type="button"
                                        onClick={() => {
                                          setResetActionError("");
                                          setResetPasswordInput("");
                                          setResetModal({
                                            mode: "restore",
                                            binId: bin.id,
                                            monthLabel: bin.resetMonth,
                                          });
                                        }}
                                        className="inline-flex items-center gap-1 rounded-lg bg-[#16A34A] px-2.5 py-1.5 text-[11px] font-bold text-white hover:bg-[#15803D]"
                                      >
                                        <RotateCcw className="h-3.5 w-3.5" /> Restore
                                      </button>
                                    )}
                                    <button
                                      type="button"
                                      onClick={() => {
                                        setResetActionError("");
                                        setResetPasswordInput("");
                                        setResetModal({
                                          mode: "delete",
                                          binId: bin.id,
                                          monthLabel: bin.resetMonth,
                                        });
                                      }}
                                      className="rounded-lg border border-red-200 bg-red-50 p-1.5 text-[#DC2626] hover:bg-red-100"
                                      title="Delete Bin Archive Permanently"
                                    >
                                      <Trash2 className="h-3.5 w-3.5" />
                                    </button>
                                  </div>
                                </td>
                              </tr>
                            ))}
                          </tbody>
                        </table>
                      </div>
                    )}
                  </div>
                </div>
              )}
            </div>
          ) : activeNav === "products" ? (
            <div className="space-y-4">
              <div className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-slate-200 bg-white p-4">
                <div className="flex flex-1 flex-wrap gap-2.5">
                  <div className="relative min-w-[200px] flex-1">
                    <Search className="absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
                    <input
                      type="text"
                      value={prodQuery}
                      onChange={(e) => setProdQuery(e.target.value)}
                      placeholder="Search by product name or SKU..."
                      className="w-full rounded-lg border border-slate-300 py-2 pl-9 pr-3 text-xs outline-none focus:border-[#0F172A]"
                    />
                  </div>
                  <select
                    value={prodCatFilter}
                    onChange={(e) => setProdCatFilter(e.target.value)}
                    className="rounded-lg border border-slate-300 bg-white px-3 py-2 text-xs font-semibold"
                  >
                    <option value="all">All Categories</option>
                    {data.categories.map((c) => (
                      <option key={c.id || c.slug} value={c.id}>
                        {c.name}
                      </option>
                    ))}
                  </select>
                  <select
                    value={prodAvailFilter}
                    onChange={(e) => setProdAvailFilter(e.target.value)}
                    className="rounded-lg border border-slate-300 bg-white px-3 py-2 text-xs font-semibold"
                  >
                    <option value="all">All Status</option>
                    <option value="in">In Stock</option>
                    <option value="out">Out of Stock</option>
                    <option value="published">Published</option>
                    <option value="draft">Draft</option>
                  </select>
                </div>

                <div className="flex flex-wrap items-center gap-2">
                  <button
                    type="button"
                    onClick={() => {
                      setAdjMode("add");
                      setAdjReason("Add Stock (Farm Restock)");
                      setShowProdAddStock((prev) => !prev);
                      setTimeout(() => {
                        prodAddStockRef.current?.scrollIntoView({
                          behavior: "smooth",
                          block: "nearest",
                        });
                      }, 50);
                    }}
                    className="inline-flex items-center gap-1.5 rounded-lg bg-[#16A34A] px-3.5 py-2 text-xs font-bold text-white hover:bg-[#15803D]"
                  >
                    <PackagePlus className="h-4 w-4" /> Add Stock
                  </button>
                  {initialAdmin.role === "super_admin" && (
                    <button
                      type="button"
                      onClick={() => {
                        prodWastageRef.current?.scrollIntoView({
                          behavior: "smooth",
                          block: "start",
                        });
                      }}
                      className="inline-flex items-center gap-1.5 rounded-lg border border-red-200 bg-red-50 px-3.5 py-2 text-xs font-bold text-[#DC2626] hover:bg-red-100"
                    >
                      <Skull className="h-4 w-4" /> Wastage Register
                    </button>
                  )}
                  <button
                    type="button"
                    onClick={() => setActiveNav("add-product")}
                    className="inline-flex items-center gap-1.5 rounded-lg bg-[#111111] px-4 py-2 text-xs font-bold text-white hover:bg-[#1E3A8A]"
                  >
                    <Plus className="h-4 w-4" /> Add New Product
                  </button>
                </div>
              </div>

              {showProdAddStock && (
                <form
                  ref={prodAddStockRef}
                  onSubmit={handleAdjustStock}
                  className={`rounded-2xl border-2 bg-white p-5 space-y-3 ${
                    adjMode === "wastage" ? "border-red-200" : "border-emerald-200"
                  }`}
                >
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div>
                      <h2 className="font-[family-name:var(--font-outfit)] text-base font-extrabold text-[#0F172A]">
                        {adjMode === "wastage"
                          ? "Inline Wastage Register (Deduct Stock & Record Loss)"
                          : "Quick Add Stock / Adjust Product Stock"}
                      </h2>
                      <p className="text-[11px] text-slate-500">
                        Automatically updates store stock, billing inventory, and Sales Report movements.
                      </p>
                    </div>
                    <div className="flex items-center gap-2">
                      <div className="flex flex-wrap rounded-lg bg-[#F5F7FA] p-1 text-xs font-bold gap-1">
                        <button
                          type="button"
                          onClick={() => {
                            setAdjMode("add");
                            setAdjReason("Add Stock (Farm Restock)");
                          }}
                          className={`rounded-md px-2.5 py-1 ${
                            adjMode === "add"
                              ? "bg-[#16A34A] text-white"
                              : "text-slate-600 hover:bg-white"
                          }`}
                        >
                          + Add Stock
                        </button>
                        <button
                          type="button"
                          onClick={() => {
                            setAdjMode("set");
                            setAdjReason("Manual Stock Adjustment");
                          }}
                          className={`rounded-md px-2.5 py-1 ${
                            adjMode === "set"
                              ? "bg-[#111111] text-white"
                              : "text-slate-600 hover:bg-white"
                          }`}
                        >
                          Set Exact
                        </button>
                        {initialAdmin.role === "super_admin" && (
                          <button
                            type="button"
                            onClick={() => {
                              setAdjMode("wastage");
                              setAdjStock("1");
                              setAdjReason("Fish Died / Tank Mortality");
                            }}
                            className={`rounded-md px-2.5 py-1 ${
                              adjMode === "wastage"
                                ? "bg-[#DC2626] text-white"
                                : "text-[#DC2626] hover:bg-red-50"
                            }`}
                          >
                            Wastage Register
                          </button>
                        )}
                      </div>
                      <button
                        type="button"
                        onClick={() => setShowProdAddStock(false)}
                        aria-label="Close Add Stock panel"
                        className="rounded-lg border border-slate-200 p-1.5 text-slate-500 hover:bg-slate-100"
                      >
                        <X className="h-4 w-4" />
                      </button>
                    </div>
                  </div>

                  <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-5 sm:items-end text-xs">
                    <div>
                      <label className="mb-1 block font-bold text-slate-700">Product *</label>
                      <select
                        value={adjProdId}
                        onChange={(e) => {
                          setAdjProdId(e.target.value);
                          setAdjVarId("");
                        }}
                        className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 font-semibold"
                      >
                        {data.products.map((p) => (
                          <option key={p.id} value={p.id}>
                            {p.name} (Stock: {p.stock})
                          </option>
                        ))}
                      </select>
                    </div>

                    {(() => {
                      const p = data.products.find((pr) => pr.id === adjProdId);
                      if (!p || !p.variations?.length) return null;
                      return (
                        <div>
                          <label className="mb-1 block font-bold text-slate-700">
                            Size Variation
                          </label>
                          <select
                            value={adjVarId}
                            onChange={(e) => setAdjVarId(e.target.value)}
                            className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 font-semibold"
                          >
                            <option value="">Select Size Variation...</option>
                            {p.variations.map((v) => (
                              <option key={v.id} value={v.id}>
                                {v.label} (Current: {v.stock})
                              </option>
                            ))}
                          </select>
                        </div>
                      );
                    })()}

                    <div>
                      <label className="mb-1 block font-bold text-slate-700">
                        {adjMode === "add"
                          ? "Quantity to Add *"
                          : adjMode === "wastage"
                          ? "Wasted Qty *"
                          : "New Exact Stock *"}
                      </label>
                      <input
                        type="number"
                        min={adjMode === "set" ? 0 : 1}
                        required
                        value={adjStock}
                        onChange={(e) => setAdjStock(e.target.value)}
                        className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm font-bold"
                      />
                    </div>

                    <div>
                      <label className="mb-1 block font-bold text-slate-700">Reason / Source *</label>
                      <input
                        type="text"
                        required
                        value={adjReason}
                        onChange={(e) => setAdjReason(e.target.value)}
                        className="w-full rounded-lg border border-slate-300 px-3 py-2"
                      />
                    </div>

                    <button
                      type="submit"
                      className={`rounded-lg py-2.5 px-4 text-xs font-extrabold text-white ${
                        adjMode === "add"
                          ? "bg-[#16A34A] hover:bg-[#15803D]"
                          : adjMode === "wastage"
                          ? "bg-[#DC2626] hover:bg-red-700"
                          : "bg-[#111111] hover:bg-[#1E3A8A]"
                      }`}
                    >
                      {adjMode === "add"
                        ? "Save Added Stock"
                        : adjMode === "wastage"
                        ? "Register Wasted Stock"
                        : "Update Exact Stock"}
                    </button>
                  </div>
                </form>
              )}

              {/* Responsive Products Table */}
              <div className="overflow-x-auto rounded-2xl border border-slate-200 bg-white">
                <table className="w-full min-w-[820px] text-left text-xs">
                  <thead className="border-b border-slate-200 bg-[#F5F7FA] font-bold uppercase text-slate-600">
                    <tr>
                      <th className="px-4 py-3">Product / SKU</th>
                      <th className="px-4 py-3">Category</th>
                      <th className="px-4 py-3">Selling Price</th>
                      <th className="px-4 py-3">Purchase (Private)</th>
                      <th className="px-4 py-3">Delivery</th>
                      <th className="px-4 py-3">Margin</th>
                      <th className="px-4 py-3">Stock</th>
                      <th className="px-4 py-3">Visibility</th>
                      <th className="px-4 py-3 text-right">Actions</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100">
                    {filteredProducts.map((p) => {
                      const margin = p.salePrice - p.purchasePrice;
                      return (
                        <tr key={p.id} className="hover:bg-slate-50/70">
                          <td className="px-4 py-3">
                            <div className="flex items-center gap-3">
                              <img src={p.images[0]} alt={p.name} className="h-12 w-9 rounded object-cover" />
                              <div>
                                <div className="font-bold text-[#111111]">{p.name}</div>
                                <div className="flex flex-wrap items-center gap-1.5 text-[11px] text-slate-400">
                                  <span>
                                    SKU: {p.sku} · {p.variations?.length || 0} size(s)
                                  </span>
                                  {p.videoUrl && (
                                    <span className="rounded bg-blue-50 px-1.5 py-0.5 text-[10px] font-bold text-[#1E3A8A]">
                                      Video
                                    </span>
                                  )}
                                </div>
                              </div>
                            </div>
                          </td>
                          <td className="px-4 py-3 font-medium text-slate-600">{p.categoryName}</td>
                          <td className="px-4 py-3 font-bold text-[#16A34A]">
                            {formatINR(p.salePrice)}
                            <span className="ml-1 text-[10px] font-normal text-slate-400 line-through">
                              {formatINR(p.regularPrice)}
                            </span>
                          </td>
                          <td className="px-4 py-3 font-bold text-[#DC2626]">
                            {formatINR(p.purchasePrice)}
                          </td>
                          <td className="px-4 py-3 font-semibold text-[#1E3A8A]">
                            {p.deliveryCharge !== null && p.deliveryCharge !== undefined
                              ? formatINR(p.deliveryCharge)
                              : "Auto (30km)"}
                          </td>
                          <td className="px-4 py-3 font-bold text-[#1E3A8A]">{formatINR(margin)}</td>
                          <td className="px-4 py-3 font-extrabold">
                            {p.stock <= 0 ? (
                              <span className="text-[#DC2626]">0 (Out)</span>
                            ) : (
                              p.stock
                            )}
                          </td>
                          <td className="px-4 py-3">
                            <div className="flex flex-col gap-1">
                              <button
                                type="button"
                                onClick={() =>
                                  handleQuickProductPatch(
                                    p.id,
                                    { status: p.status === "published" ? "draft" : "published" },
                                    "Updated publish status"
                                  )
                                }
                                className={`w-fit rounded-full px-2.5 py-0.5 text-[10px] font-bold ${
                                  p.status === "published"
                                    ? "bg-emerald-50 text-[#16A34A]"
                                    : "bg-slate-200 text-slate-600"
                                }`}
                              >
                                {p.status === "published" ? "Published" : "Draft"}
                              </button>
                              <button
                                type="button"
                                onClick={() =>
                                  handleQuickProductPatch(
                                    p.id,
                                    { isAvailable: !p.isAvailable },
                                    "Updated active availability"
                                  )
                                }
                                className={`w-fit rounded-full px-2.5 py-0.5 text-[10px] font-bold ${
                                  p.isAvailable ? "bg-blue-50 text-[#1E3A8A]" : "bg-red-50 text-[#DC2626]"
                                }`}
                              >
                                {p.isAvailable ? "Active" : "Inactive"}
                              </button>
                            </div>
                          </td>
                          <td className="px-4 py-3 text-right">
                            <div className="inline-flex flex-wrap justify-end gap-1.5">
                              <button
                                type="button"
                                onClick={() => {
                                  setAdjProdId(p.id);
                                  setAdjVarId("");
                                  setAdjMode("add");
                                  setAdjReason("Add Stock (Farm Restock)");
                                  setShowProdAddStock(true);
                                  setTimeout(() => {
                                    prodAddStockRef.current?.scrollIntoView({
                                      behavior: "smooth",
                                      block: "nearest",
                                    });
                                  }, 50);
                                }}
                                className="inline-flex items-center gap-1 rounded-lg border border-emerald-200 bg-emerald-50 px-2.5 py-1.5 font-bold text-[#16A34A] hover:bg-emerald-100"
                              >
                                <PackagePlus className="h-3.5 w-3.5" /> Add Stock
                              </button>
                              {initialAdmin.role === "super_admin" && (
                                <button
                                  type="button"
                                  onClick={() => {
                                    setAdjProdId(p.id);
                                    setAdjVarId("");
                                    setAdjMode("wastage");
                                    setAdjStock("1");
                                    setAdjReason("Fish Died / Tank Mortality");
                                    setShowProdAddStock(true);
                                    setWastePreselectProdId(p.id);
                                    setTimeout(() => {
                                      prodAddStockRef.current?.scrollIntoView({
                                        behavior: "smooth",
                                        block: "nearest",
                                      });
                                    }, 50);
                                  }}
                                  className="inline-flex items-center gap-1 rounded-lg border border-red-200 bg-red-50 px-2.5 py-1.5 font-bold text-[#DC2626] hover:bg-red-100"
                                >
                                  <Skull className="h-3.5 w-3.5" /> Wastage
                                </button>
                              )}
                              <button
                                type="button"
                                onClick={() => setEditingProduct(p)}
                                className="inline-flex items-center gap-1 rounded-lg border border-slate-300 bg-white px-2.5 py-1.5 font-bold text-[#111111] hover:bg-slate-100"
                              >
                                <Edit3 className="h-3.5 w-3.5" /> Edit
                              </button>
                              <button
                                type="button"
                                onClick={() => setConfirmDeleteProd(p)}
                                className="rounded-lg border border-red-200 bg-red-50 p-1.5 text-[#DC2626] hover:bg-red-100"
                              >
                                <Trash2 className="h-3.5 w-3.5" />
                              </button>
                            </div>
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>

              <div ref={prodWastageRef}>
                <WastageRegisterPanel
                  products={data.products}
                  wastedStock={data.wastedStock || []}
                  isSuperAdmin={initialAdmin.role === "super_admin"}
                  preselectedProductId={wastePreselectProdId}
                  onRefresh={fetchDashboard}
                  showToast={showToast}
                />
              </div>
            </div>
          ) : activeNav === "categories" ? (
            <div className="grid grid-cols-1 gap-6 lg:grid-cols-12">
              <form
                onSubmit={handleSaveCategory}
                className="h-fit space-y-4 rounded-2xl border border-slate-200 bg-white p-5 lg:col-span-5"
              >
                <h2 className="font-[family-name:var(--font-outfit)] text-lg font-extrabold text-[#0F172A]">
                  {editingCat ? `Edit Category: ${editingCat.name}` : "Add New Category"}
                </h2>
                {catError && (
                  <div className="rounded-xl border border-red-200 bg-red-50 p-3 text-xs font-semibold text-[#DC2626]">
                    {catError}
                  </div>
                )}
                <div>
                  <label className="mb-1 block text-xs font-bold text-slate-700">Category Name *</label>
                  <input
                    type="text"
                    required
                    value={catName}
                    onChange={(e) => setCatName(e.target.value)}
                    placeholder="e.g. Exotic Plecos"
                    className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
                  />
                </div>
                <div>
                  <label className="mb-1 block text-xs font-bold text-slate-700">
                    Parent Category (Optional for Subcategory)
                  </label>
                  <select
                    value={catParentId}
                    onChange={(e) => setCatParentId(e.target.value)}
                    className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm"
                  >
                    <option value="">None (Top-Level Category)</option>
                    {data.categories
                      .filter((c) => !c.parentId && c.id !== editingCat?.id)
                      .map((c) => (
                        <option key={c.id} value={c.id}>
                          {c.name}
                        </option>
                      ))}
                  </select>
                </div>
                <div>
                  <label className="mb-1 block text-xs font-bold text-slate-700">Description</label>
                  <textarea
                    rows={2}
                    value={catDesc}
                    onChange={(e) => setCatDesc(e.target.value)}
                    className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
                  />
                </div>
                <div>
                  <label className="mb-1 block text-xs font-bold text-slate-700">Category Picture</label>
                  <div className="flex items-center gap-3">
                    <img src={catImage} alt="Category preview" className="h-14 w-14 rounded-full object-cover border" />
                    <label className="inline-flex cursor-pointer items-center gap-1.5 rounded-lg border border-slate-300 bg-[#F5F7FA] px-3 py-2 text-xs font-bold text-[#111111]">
                      <ImagePlus className="h-4 w-4" /> Upload Picture
                      <input
                        type="file"
                        accept="image/jpeg,image/png,image/webp"
                        onChange={(e) => handleUploadCategoryImg(e.target.files)}
                        className="hidden"
                      />
                    </label>
                  </div>
                </div>
                <div className="flex flex-wrap gap-4 text-xs font-semibold">
                  <label className="flex items-center gap-2">
                    <input
                      type="checkbox"
                      checked={catVisible}
                      onChange={(e) => setCatVisible(e.target.checked)}
                      className="accent-[#111111]"
                    />
                    Visible on Storefront
                  </label>
                  <label className="flex items-center gap-2">
                    <input
                      type="checkbox"
                      checked={catStoryVisible}
                      onChange={(e) => setCatStoryVisible(e.target.checked)}
                      className="accent-[#111111]"
                    />
                    Show in Top Story Strip
                  </label>
                </div>
                <div className="flex gap-2">
                  <button
                    type="submit"
                    className="flex-1 rounded-lg bg-[#111111] py-2.5 text-xs font-bold text-white hover:bg-[#1E3A8A]"
                  >
                    {editingCat ? "Update Category" : "Create Category"}
                  </button>
                  {editingCat && (
                    <button
                      type="button"
                      onClick={() => {
                        setEditingCat(null);
                        setCatName("");
                        setCatDesc("");
                        setCatParentId("");
                      }}
                      className="rounded-lg border border-slate-300 px-4 py-2.5 text-xs font-bold"
                    >
                      Cancel
                    </button>
                  )}
                </div>
              </form>

              <div className="space-y-3 lg:col-span-7">
                {catError && (
                  <div className="rounded-xl border border-red-200 bg-red-50 p-3 text-xs font-semibold text-[#DC2626]">
                    {catError}
                  </div>
                )}
                <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                  {data.categories.map((c) => (
                    <div
                      key={c.id || c.slug}
                      className="flex items-center justify-between gap-3 rounded-xl border border-slate-200 bg-white p-3.5"
                    >
                      <div className="flex items-center gap-3 min-w-0">
                        <img src={c.image} alt={c.name} className="h-12 w-12 shrink-0 rounded-full object-cover" />
                        <div className="min-w-0">
                          <div className="truncate text-sm font-bold text-[#111111]">
                            {c.parentSlug ? `↳ ${c.name}` : c.name}
                          </div>
                          <div className="text-[11px] text-slate-500">
                            {c.productCount || 0} products · {c.isVisible ? "Visible" : "Hidden"}
                          </div>
                        </div>
                      </div>
                      <div className="flex shrink-0 gap-1.5">
                        <button
                          type="button"
                          onClick={() => {
                            setEditingCat(c);
                            setCatName(c.name);
                            setCatDesc(c.description);
                            setCatImage(c.image);
                            setCatParentId(c.parentId || "");
                            setCatVisible(c.isVisible !== false);
                            setCatStoryVisible(c.isStoryVisible !== false);
                          }}
                          className="rounded-lg border border-slate-200 p-2 text-slate-700 hover:bg-slate-100"
                        >
                          <Edit3 className="h-3.5 w-3.5" />
                        </button>
                        <button
                          type="button"
                          onClick={() => setConfirmDeleteCat(c)}
                          className="inline-flex items-center gap-1 rounded-lg border border-red-200 bg-red-50 px-2.5 py-2 text-[11px] font-bold text-[#DC2626] hover:bg-red-100"
                        >
                          <Trash2 className="h-3.5 w-3.5" />
                          <span>Delete Category</span>
                        </button>
                      </div>
                    </div>
                  ))}
                </div>
              </div>
            </div>
          ) : activeNav === "coupons" ? (
            <div className="grid grid-cols-1 gap-6 lg:grid-cols-12">
              <form
                onSubmit={handleSaveCoupon}
                className="h-fit space-y-4 rounded-2xl border border-slate-200 bg-white p-5 lg:col-span-5"
              >
                <div className="flex items-center justify-between gap-2">
                  <h2 className="font-[family-name:var(--font-outfit)] text-lg font-extrabold text-[#0F172A]">
                    {editingCoupon ? `Edit Promo: ${editingCoupon.code}` : "Create Active Promo Code"}
                  </h2>
                  <span className="rounded-full bg-emerald-50 px-2.5 py-0.5 text-[10px] font-extrabold text-[#16A34A]">
                    Live on Cart &amp; Checkout
                  </span>
                </div>

                {cpnError && (
                  <div className="rounded-xl border border-red-200 bg-red-50 p-3 text-xs font-semibold text-[#DC2626]">
                    {cpnError}
                  </div>
                )}

                <div className="grid grid-cols-1 gap-3 text-xs sm:grid-cols-2">
                  <div className="sm:col-span-2">
                    <label className="mb-1 block font-bold text-slate-700">Promo / Coupon Code *</label>
                    <input
                      type="text"
                      required
                      value={cpnCode}
                      onChange={(e) => setCpnCode(e.target.value.toUpperCase().replace(/\s+/g, ""))}
                      placeholder="e.g. FESTIVE20 or WELCOME100"
                      className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm font-extrabold uppercase tracking-wider outline-none focus:border-[#1E3A8A]"
                    />
                  </div>
                  <div>
                    <label className="mb-1 block font-bold text-slate-700">Discount Type *</label>
                    <select
                      value={cpnType}
                      onChange={(e) => setCpnType(e.target.value as "percent" | "flat")}
                      className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-xs font-bold"
                    >
                      <option value="percent">Percentage (% OFF)</option>
                      <option value="flat">Flat Amount (₹ OFF)</option>
                    </select>
                  </div>
                  <div>
                    <label className="mb-1 block font-bold text-slate-700">
                      {cpnType === "percent" ? "Discount % *" : "Discount Amount (₹) *"}
                    </label>
                    <input
                      type="number"
                      min={1}
                      max={cpnType === "percent" ? 95 : 100000}
                      required
                      value={cpnValue}
                      onChange={(e) => setCpnValue(e.target.value)}
                      className="w-full rounded-lg border border-slate-300 px-3 py-2 text-xs font-bold"
                    />
                  </div>
                  <div>
                    <label className="mb-1 block font-bold text-slate-700">
                      Min Order Subtotal (₹)
                    </label>
                    <input
                      type="number"
                      min={0}
                      value={cpnMinSubtotal}
                      onChange={(e) => setCpnMinSubtotal(e.target.value)}
                      placeholder="0"
                      className="w-full rounded-lg border border-slate-300 px-3 py-2 text-xs"
                    />
                  </div>
                  <div>
                    <label className="mb-1 block font-bold text-slate-700">
                      Max Discount Cap (₹, optional)
                    </label>
                    <input
                      type="number"
                      min={0}
                      value={cpnMaxDiscount}
                      onChange={(e) => setCpnMaxDiscount(e.target.value)}
                      placeholder="No cap"
                      className="w-full rounded-lg border border-slate-300 px-3 py-2 text-xs"
                    />
                  </div>
                  <div className="sm:col-span-2">
                    <label className="mb-1 block font-bold text-slate-700">
                      Expiry Date (optional)
                    </label>
                    <input
                      type="date"
                      value={cpnExpiresAt}
                      onChange={(e) => setCpnExpiresAt(e.target.value)}
                      className="w-full rounded-lg border border-slate-300 px-3 py-2 text-xs"
                    />
                  </div>
                  <div className="sm:col-span-2">
                    <label className="mb-1 block font-bold text-slate-700">
                      Offer Description (shown on cart/checkout)
                    </label>
                    <input
                      type="text"
                      value={cpnDesc}
                      onChange={(e) => setCpnDesc(e.target.value)}
                      placeholder="e.g. 20% OFF on Live Betta & Guppy orders"
                      className="w-full rounded-lg border border-slate-300 px-3 py-2 text-xs"
                    />
                  </div>
                </div>

                <label className="inline-flex cursor-pointer items-center gap-2 rounded-lg border border-slate-200 bg-[#F8FAFC] px-3 py-2 text-xs font-bold text-[#0F172A]">
                  <input
                    type="checkbox"
                    checked={cpnIsActive}
                    onChange={(e) => setCpnIsActive(e.target.checked)}
                    className="h-4 w-4 accent-[#16A34A]"
                  />
                  Active immediately on storefront Cart &amp; Checkout
                </label>

                <div className="flex gap-2">
                  <button
                    type="submit"
                    disabled={cpnSaving}
                    className="flex-1 rounded-lg bg-[#111111] py-2.5 text-xs font-extrabold text-white hover:bg-[#1E3A8A] disabled:opacity-50"
                  >
                    {cpnSaving
                      ? "Saving..."
                      : editingCoupon
                      ? "Save Promo Changes"
                      : "Create Promo Code"}
                  </button>
                  {editingCoupon && (
                    <button
                      type="button"
                      onClick={resetCouponForm}
                      className="rounded-lg border border-slate-300 px-4 py-2.5 text-xs font-bold"
                    >
                      Cancel
                    </button>
                  )}
                </div>
              </form>

              <div className="rounded-2xl border border-slate-200 bg-white p-5 lg:col-span-7">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div>
                    <h3 className="font-[family-name:var(--font-outfit)] text-lg font-extrabold text-[#0F172A]">
                      Active &amp; Saved Promo Codes ({data.coupons?.length || 0})
                    </h3>
                    <p className="text-[11px] text-slate-500">
                      Toggle active status in 1 click. Only active, unexpired promo codes can be
                      redeemed by customers.
                    </p>
                  </div>
                </div>

                <div className="mt-4 overflow-x-auto">
                  <table className="w-full min-w-[600px] text-left text-xs">
                    <thead className="border-b border-slate-200 bg-[#F5F7FA] uppercase text-slate-500">
                      <tr>
                        <th className="px-3 py-2.5">Code &amp; Offer</th>
                        <th className="px-3 py-2.5">Discount</th>
                        <th className="px-3 py-2.5">Min Bill</th>
                        <th className="px-3 py-2.5">Used</th>
                        <th className="px-3 py-2.5">Status</th>
                        <th className="px-3 py-2.5 text-right">Actions</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-100">
                      {!data.coupons || data.coupons.length === 0 ? (
                        <tr>
                          <td colSpan={6} className="px-3 py-8 text-center text-slate-500">
                            No coupons created yet. Use the form on the left to add one.
                          </td>
                        </tr>
                      ) : (
                        data.coupons.map((cpn) => {
                          const isExpired =
                            Boolean(cpn.expiresAt) &&
                            new Date(cpn.expiresAt!).getTime() < Date.now();
                          return (
                            <tr key={cpn.id}>
                              <td className="px-3 py-3">
                                <div className="flex flex-wrap items-center gap-1.5">
                                  <span className="rounded-md bg-[#0F172A] px-2 py-0.5 font-mono text-[11px] font-extrabold text-white">
                                    {cpn.code}
                                  </span>
                                  {isExpired && (
                                    <span className="rounded bg-amber-100 px-1.5 py-0.5 text-[10px] font-bold text-amber-800">
                                      Expired
                                    </span>
                                  )}
                                </div>
                                <div className="mt-1 text-[11px] text-slate-600">{cpn.description}</div>
                                {cpn.expiresAt && (
                                  <div className="text-[10px] text-slate-400">
                                    Expires: {new Date(cpn.expiresAt).toLocaleDateString("en-IN")}
                                  </div>
                                )}
                              </td>
                              <td className="px-3 py-3 font-extrabold text-[#1E3A8A]">
                                {cpn.type === "percent" ? `${cpn.value}% OFF` : formatINR(cpn.value)}
                                {cpn.maxDiscount ? (
                                  <div className="text-[10px] font-semibold text-slate-500">
                                    Max {formatINR(cpn.maxDiscount)}
                                  </div>
                                ) : null}
                              </td>
                              <td className="px-3 py-3">{formatINR(cpn.minSubtotal)}</td>
                              <td className="px-3 py-3 font-bold">{cpn.usageCount}</td>
                              <td className="px-3 py-3">
                                <button
                                  type="button"
                                  onClick={() => handleToggleCouponActive(cpn)}
                                  className={`rounded-full px-2.5 py-1 text-[11px] font-extrabold transition ${
                                    cpn.isActive
                                      ? "bg-emerald-100 text-[#16A34A] hover:bg-emerald-200"
                                      : "bg-slate-200 text-slate-600 hover:bg-slate-300"
                                  }`}
                                >
                                  {cpn.isActive ? "Active" : "Paused"}
                                </button>
                              </td>
                              <td className="px-3 py-3 text-right">
                                <div className="inline-flex gap-1.5">
                                  <button
                                    type="button"
                                    onClick={() => {
                                      setEditingCoupon(cpn);
                                      setCpnCode(cpn.code);
                                      setCpnDesc(cpn.description);
                                      setCpnType(cpn.type);
                                      setCpnValue(String(cpn.value));
                                      setCpnMinSubtotal(String(cpn.minSubtotal));
                                      setCpnMaxDiscount(
                                        cpn.maxDiscount ? String(cpn.maxDiscount) : ""
                                      );
                                      setCpnExpiresAt(cpn.expiresAt ? cpn.expiresAt.slice(0, 10) : "");
                                      setCpnIsActive(cpn.isActive);
                                      setCpnError("");
                                    }}
                                    className="rounded-lg border border-slate-200 p-1.5 text-slate-700 hover:bg-slate-100"
                                    title="Edit Promo Code"
                                  >
                                    <Edit3 className="h-3.5 w-3.5" />
                                  </button>
                                  <button
                                    type="button"
                                    onClick={() => setConfirmDeleteCoupon(cpn)}
                                    className="inline-flex items-center gap-1 rounded-lg border border-red-200 bg-red-50 px-2 py-1.5 text-[11px] font-bold text-[#DC2626] hover:bg-red-100"
                                  >
                                    <Trash2 className="h-3.5 w-3.5" />
                                    <span>Delete</span>
                                  </button>
                                </div>
                              </td>
                            </tr>
                          );
                        })
                      )}
                    </tbody>
                  </table>
                </div>
              </div>
            </div>
          ) : activeNav === "orders" ? (
            <div className="space-y-5">
              <div className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-slate-200 bg-white p-4">
                <h2 className="font-[family-name:var(--font-outfit)] text-lg font-extrabold text-[#0F172A]">
                  Order Management ({filteredOrders.length})
                </h2>
                <div className="flex flex-wrap gap-1.5">
                  {["all", ...ORDER_STATUSES].map((st) => (
                    <button
                      key={st}
                      type="button"
                      onClick={() => setOrderStatusFilter(st)}
                      className={`rounded-full px-3 py-1 text-xs font-bold transition ${
                        orderStatusFilter === st
                          ? "bg-[#0F172A] text-white"
                          : "bg-[#F5F7FA] text-slate-600 hover:bg-slate-200"
                      }`}
                    >
                      {st === "all" ? "All" : st}
                    </button>
                  ))}
                </div>
              </div>

              <div className="grid grid-cols-1 gap-5 lg:grid-cols-12">
                <div ref={orderListRef} className="space-y-3 lg:col-span-6">
                  {filteredOrders.map((o) => (
                    <div
                      key={o.dbId}
                      onClick={() => {
                        setSelectedOrder(o);
                        if (o.isUnreadAdmin) {
                          handleUpdateOrder(o.dbId, { markRead: true }, "Marked order as read");
                        }
                        if (typeof window !== "undefined" && window.innerWidth < 1024) {
                          setTimeout(() => {
                            orderDetailRef.current?.scrollIntoView({ behavior: "smooth", block: "start" });
                          }, 50);
                        }
                      }}
                      className={`cursor-pointer rounded-xl border bg-white p-4 transition ${
                        selectedOrder?.dbId === o.dbId
                          ? "border-[#1E3A8A] ring-2 ring-[#1E3A8A]/15"
                          : o.isUnreadAdmin
                          ? "border-red-300 bg-red-50/30"
                          : "border-slate-200 hover:border-slate-300"
                      }`}
                    >
                      <div className="flex items-start justify-between gap-2">
                        <div>
                          <div className="flex items-center gap-2">
                            <span className="font-mono text-sm font-extrabold text-[#1E3A8A]">
                              #{o.orderId}
                            </span>
                            {o.isUnreadAdmin && (
                              <span className="rounded bg-[#DC2626] px-1.5 py-0.5 text-[10px] font-bold text-white">
                                NEW
                              </span>
                            )}
                          </div>
                          <p className="mt-1 text-xs font-bold text-[#111111]">
                            {o.customerName} · {o.phone}
                          </p>
                          <p className="text-[11px] text-slate-500">
                            {o.city}, {o.state} - {o.pinCode}
                          </p>
                        </div>
                        <div className="text-right">
                          <div className="text-sm font-extrabold text-[#111111]">
                            {formatINR(o.total)}
                          </div>
                          <div className="text-[11px] font-bold text-[#16A34A]">
                            Profit: {formatINR(o.estimatedProfit)}
                          </div>
                          <span
                            className={`mt-1 inline-block rounded-full px-2 py-0.5 text-[10px] font-bold ${getOrderStatusBadgeClass(
                              o.status
                            )}`}
                          >
                            {o.status}
                          </span>
                          {o.refundAmount > 0 && (
                            <div className="mt-0.5 text-[10px] font-bold text-[#DC2626]">
                              Refunded: -{formatINR(o.refundAmount)}
                            </div>
                          )}
                        </div>
                      </div>

                      {o.status === "Pending" && (
                        <div
                          className="mt-3 flex gap-2 border-t border-slate-100 pt-2.5"
                          onClick={(e) => e.stopPropagation()}
                        >
                          <button
                            type="button"
                            onClick={() =>
                              handleUpdateOrder(
                                o.dbId,
                                {
                                  status: "Confirmed",
                                  markRead: true,
                                  note: "Order accepted by Admin",
                                },
                                `Order #${o.orderId} accepted!`
                              )
                            }
                            className="flex-1 rounded-lg bg-[#16A34A] py-1.5 text-[11px] font-bold text-white hover:bg-[#15803D]"
                          >
                            ✓ Accept Order
                          </button>
                          <button
                            type="button"
                            onClick={() => {
                              const reason =
                                window.prompt("Optional reason for declining order:", "Out of delivery range / stock unavailable") ??
                                "Declined by Admin";
                              handleUpdateOrder(
                                o.dbId,
                                {
                                  status: "Cancelled",
                                  markRead: true,
                                  note: `Order declined by Admin: ${reason}`,
                                },
                                `Order #${o.orderId} declined & stock restored`
                              );
                            }}
                            className="flex-1 rounded-lg border border-red-200 bg-red-50 py-1.5 text-[11px] font-bold text-[#DC2626] hover:bg-red-100"
                          >
                            ✕ Decline Order
                          </button>
                        </div>
                      )}
                    </div>
                  ))}
                </div>

                {/* Selected Order Detail Drawer / Panel */}
                <div ref={orderDetailRef} className="scroll-mt-20 lg:col-span-6">
                  {!selectedOrder ? (
                    <div className="rounded-2xl border border-slate-200 bg-white p-10 text-center text-xs text-slate-500">
                      Select an order on the left to inspect customer info, confidential profit breakdown, status controls &amp; timeline.
                    </div>
                  ) : (
                    <div className="space-y-4 rounded-2xl border border-slate-200 bg-white p-4 sm:p-5">
                      <button
                        type="button"
                        onClick={() => orderListRef.current?.scrollIntoView({ behavior: "smooth", block: "start" })}
                        className="inline-flex items-center gap-1 rounded-lg bg-[#F5F7FA] px-2.5 py-1 text-[11px] font-bold text-[#1E3A8A] lg:hidden"
                      >
                        ↑ Back to Orders List
                      </button>
                      <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-100 pb-3">
                        <div>
                          <span className="font-mono text-lg font-extrabold text-[#0F172A]">
                            #{selectedOrder.orderId}
                          </span>
                          <p className="text-[11px] text-slate-500">
                            Placed: {new Date(selectedOrder.createdAt).toLocaleString("en-IN")}
                          </p>
                        </div>
                        <div className="flex flex-wrap items-center gap-2">
                          <button
                            type="button"
                            onClick={() => downloadOrderInvoicePdf(selectedOrder)}
                            className="inline-flex items-center gap-1 rounded-lg border border-slate-300 bg-white px-3 py-2 text-xs font-bold text-[#111111] hover:border-[#1E3A8A] hover:text-[#1E3A8A]"
                          >
                            <Download className="h-3.5 w-3.5" />
                            {getInvoiceButtonLabel(selectedOrder.status, selectedOrder.refundAmount)}
                          </button>
                          {selectedOrder.status === "Pending" && (
                            <>
                              <button
                                type="button"
                                onClick={() =>
                                  handleUpdateOrder(
                                    selectedOrder.dbId,
                                    {
                                      status: "Confirmed",
                                      markRead: true,
                                      note: "Order accepted by Admin",
                                    },
                                    `Order #${selectedOrder.orderId} accepted!`
                                  )
                                }
                                className="rounded-lg bg-[#16A34A] px-3 py-2 text-xs font-bold text-white hover:bg-[#15803D]"
                              >
                                ✓ Accept Order
                              </button>
                              <button
                                type="button"
                                onClick={() => {
                                  const reason =
                                    window.prompt("Reason for declining order:", "Declined by store") ??
                                    "Declined by Admin";
                                  handleUpdateOrder(
                                    selectedOrder.dbId,
                                    {
                                      status: "Cancelled",
                                      markRead: true,
                                      note: `Order declined by Admin: ${reason}`,
                                    },
                                    `Order #${selectedOrder.orderId} declined & stock restored`
                                  );
                                }}
                                className="rounded-lg border border-red-200 bg-red-50 px-3 py-2 text-xs font-bold text-[#DC2626] hover:bg-red-100"
                              >
                                ✕ Decline Order
                              </button>
                            </>
                          )}
                          {(selectedOrder.status === "Confirmed" ||
                            selectedOrder.status === "Processing" ||
                            selectedOrder.status === "Shipped") && (
                            <button
                              type="button"
                              onClick={() =>
                                handleUpdateOrder(
                                  selectedOrder.dbId,
                                  {
                                    status: "Delivered",
                                    markRead: true,
                                    note: "Marked Delivered by Admin",
                                  },
                                  `Order #${selectedOrder.orderId} marked Delivered & bill updated!`
                                )
                              }
                              className="rounded-lg bg-[#16A34A] px-3 py-2 text-xs font-bold text-white hover:bg-[#15803D]"
                            >
                              ✓ Mark Delivered
                            </button>
                          )}
                          {selectedOrder.status !== "Cancelled" &&
                            selectedOrder.status !== "Refunded" &&
                            selectedOrder.status !== "Pending" && (
                              <button
                                type="button"
                                onClick={() => {
                                  const reason = window.prompt(
                                    "Reason for cancelling order:",
                                    "Cancelled by Admin"
                                  );
                                  if (reason === null) return;
                                  handleUpdateOrder(
                                    selectedOrder.dbId,
                                    {
                                      status: "Cancelled",
                                      markRead: true,
                                      note: reason || "Cancelled by Admin",
                                    },
                                    `Order #${selectedOrder.orderId} cancelled & bill updated!`
                                  );
                                }}
                                className="rounded-lg border border-red-200 bg-red-50 px-3 py-2 text-xs font-bold text-[#DC2626] hover:bg-red-100"
                              >
                                ✕ Cancel
                              </button>
                            )}
                          {selectedOrder.status !== "Refunded" && (
                            <button
                              type="button"
                              onClick={() => {
                                const rawAmt = window.prompt(
                                  `Enter refund amount in Rs. (Order Total: ${selectedOrder.total}):`,
                                  String(selectedOrder.total)
                                );
                                if (rawAmt === null) return;
                                const parsed = Math.max(0, Number(rawAmt) || 0);
                                const reason =
                                  window.prompt("Refund note / reference:", "Refund issued by Admin") ??
                                  "Refund issued by Admin";
                                handleUpdateOrder(
                                  selectedOrder.dbId,
                                  {
                                    status: "Refunded",
                                    paymentStatus: "Refunded",
                                    refundAmount: parsed,
                                    markRead: true,
                                    note: `${reason} (Rs. ${parsed})`,
                                  },
                                  `Refund of Rs. ${parsed} recorded on #${selectedOrder.orderId}!`
                                );
                              }}
                              className="rounded-lg border border-amber-300 bg-amber-50 px-3 py-2 text-xs font-bold text-amber-800 hover:bg-amber-100"
                            >
                              ↺ Issue Refund
                            </button>
                          )}
                          <select
                            value={selectedOrder.status}
                            onChange={(e) =>
                              handleUpdateOrder(
                                selectedOrder.dbId,
                                { status: e.target.value as OrderStatus },
                                `Order #${selectedOrder.orderId} updated to ${e.target.value}`
                              )
                            }
                            className="rounded-lg border border-slate-300 bg-[#F5F7FA] px-3 py-2 text-xs font-bold"
                          >
                            {ORDER_STATUSES.map((st) => (
                              <option key={st} value={st}>
                                {st}
                              </option>
                            ))}
                          </select>
                        </div>
                      </div>

                      {/* Customer Info */}
                      <div className="rounded-xl bg-[#F5F7FA] p-3.5 text-xs space-y-1">
                        <div className="font-extrabold text-[#0F172A]">Customer &amp; Delivery Info</div>
                        <p>
                          <strong>{selectedOrder.customerName}</strong> · {selectedOrder.email}
                        </p>
                        <p>
                          Phone: {selectedOrder.phone} · WhatsApp: {selectedOrder.whatsapp || selectedOrder.phone}
                        </p>
                        <p>
                          {selectedOrder.address}, {selectedOrder.city}, {selectedOrder.state} -{" "}
                          {selectedOrder.pinCode}
                        </p>
                      </div>

                      {/* Items with Selling & Confidential Purchase Price */}
                      <div className="space-y-2">
                        {selectedOrder.items.map((it) => (
                          <div
                            key={it.id}
                            className="flex items-center justify-between gap-2 rounded-lg border border-slate-100 p-2.5 text-xs"
                          >
                            <div className="flex items-center gap-2.5">
                              <img src={it.image} alt={it.name} className="h-12 w-9 rounded object-cover" />
                              <div>
                                <div className="font-bold text-[#111111]">{it.name}</div>
                                <div className="text-[11px] text-slate-500">
                                  Size: {it.variationLabel || it.unitLabel} · Qty: {it.quantity}
                                </div>
                                <div className="text-[11px] text-[#DC2626] font-semibold">
                                  Purchase Cost: {formatINR(it.purchasePrice)} / unit
                                </div>
                              </div>
                            </div>
                            <div className="text-right">
                              <div className="font-bold">{formatINR(it.lineTotal)}</div>
                              <div className="text-[11px] font-bold text-[#16A34A]">
                                +{formatINR(it.lineProfit)} profit
                              </div>
                            </div>
                          </div>
                        ))}
                      </div>

                      {/* Financial Breakdown */}
                      <div className="space-y-1 rounded-xl border border-slate-200 p-3.5 text-xs">
                        <div className="flex justify-between">
                          <span>Subtotal</span>
                          <span className="font-bold">{formatINR(selectedOrder.subtotal)}</span>
                        </div>
                        <div className="flex justify-between">
                          <span>Confirmed Delivery Charge</span>
                          <span className="font-bold">
                            {selectedOrder.shippingFee > 0
                              ? formatINR(selectedOrder.shippingFee)
                              : "To be confirmed via call"}
                          </span>
                        </div>
                        <form
                          onSubmit={handleSaveOrderDeliveryFee}
                          className="my-1.5 flex flex-wrap items-center gap-2 rounded-lg border border-slate-200 bg-[#F8FAFC] p-2"
                        >
                          <label className="text-[11px] font-bold text-slate-600">
                            Set Call-Agreed Delivery Fee (₹):
                          </label>
                          <input
                            type="number"
                            min={0}
                            step={1}
                            value={editShippingFee}
                            onChange={(e) => setEditShippingFee(e.target.value)}
                            className="h-7 w-24 rounded-md border border-slate-300 bg-white px-2 text-xs font-bold text-[#0F172A]"
                          />
                          <button
                            type="submit"
                            disabled={savingShippingFee}
                            className="rounded-md bg-[#0F172A] px-2.5 py-1 text-[11px] font-bold text-white hover:bg-[#1E3A8A] disabled:opacity-50"
                          >
                            {savingShippingFee ? "Saving..." : "Update Delivery Charge"}
                          </button>
                        </form>
                        <div className="flex justify-between">
                          <span>Discount</span>
                          <span className="font-bold">-{formatINR(selectedOrder.discount)}</span>
                        </div>
                        <div className="flex justify-between">
                          <span>Payment ({selectedOrder.paymentMethod})</span>
                          <span
                            className={`rounded-full px-2 py-0.5 text-[11px] font-bold ${getOrderStatusBadgeClass(
                              selectedOrder.status
                            )}`}
                          >
                            {selectedOrder.status} · {selectedOrder.paymentStatus} ·{" "}
                            {formatINR(selectedOrder.total)}
                          </span>
                        </div>
                        {Number(selectedOrder.codBalanceDue || 0) > 0 && (
                          <>
                            <div className="flex justify-between font-semibold text-[#16A34A]">
                              <span>COD Advance Pre-Paid (50% Bill)</span>
                              <span>{formatINR(Number(selectedOrder.advancePaid || 0))}</span>
                            </div>
                            <div className="flex justify-between font-bold text-amber-700">
                              <span>Remaining Balance Due Before Shipment</span>
                              <span>{formatINR(Number(selectedOrder.codBalanceDue))}</span>
                            </div>
                          </>
                        )}
                        {selectedOrder.refundAmount > 0 && (
                          <div className="flex justify-between font-bold text-[#DC2626]">
                            <span>Refunded Amount (Net: {formatINR(Math.max(0, selectedOrder.total - selectedOrder.refundAmount))})</span>
                            <span>-{formatINR(selectedOrder.refundAmount)}</span>
                          </div>
                        )}
                        <div className="border-t border-slate-100 pt-1.5 flex justify-between text-[#DC2626]">
                          <span>Actual Cost + Courier + Packaging</span>
                          <span className="font-bold">
                            -{formatINR(
                              selectedOrder.totalPurchaseCost +
                                selectedOrder.shippingExpenseActual +
                                selectedOrder.packagingExpense
                            )}
                          </span>
                        </div>
                        <div className="flex justify-between text-sm font-extrabold text-[#16A34A]">
                          <span>Net Estimated Profit</span>
                          <span>{formatINR(selectedOrder.estimatedProfit)}</span>
                        </div>
                      </div>

                      {/* Order History Timeline */}
                      <div>
                        <h4 className="text-xs font-extrabold uppercase tracking-wider text-slate-500">
                          Status History
                        </h4>
                        <ul className="mt-2 space-y-1.5 text-[11px]">
                          {selectedOrder.history.map((h) => (
                            <li key={h.id} className="flex justify-between text-slate-600">
                              <span>
                                <strong>{h.toStatus}</strong> — {h.note} ({h.changedBy})
                              </span>
                              <span className="text-slate-400">
                                {new Date(h.createdAt).toLocaleString("en-IN")}
                              </span>
                            </li>
                          ))}
                        </ul>
                      </div>
                    </div>
                  )}
                </div>
              </div>
            </div>
          ) : activeNav === "inventory" ? (
            <div className="space-y-6">
              <div className="grid grid-cols-1 gap-6 lg:grid-cols-12">
                <form
                  onSubmit={handleAdjustStock}
                  className="space-y-3 rounded-2xl border border-slate-200 bg-white p-5 lg:col-span-5"
                >
                  <h2 className="font-[family-name:var(--font-outfit)] text-lg font-extrabold text-[#0F172A]">
                    Add Stock / Adjust Inventory (Synced with Sales Report)
                  </h2>
                  <p className="text-xs text-slate-500">
                    Total Available Inventory: <strong>{data.stats.totalUnitsAvailable} units</strong>
                  </p>
                  <div
                    className={`grid gap-1.5 rounded-xl bg-[#F5F7FA] p-1 ${
                      initialAdmin.role === "super_admin" ? "grid-cols-3" : "grid-cols-2"
                    }`}
                  >
                    <button
                      type="button"
                      onClick={() => {
                        setAdjMode("add");
                        setAdjReason("Add Stock (Farm Restock)");
                      }}
                      className={`rounded-lg py-1.5 text-xs font-bold ${
                        adjMode === "add"
                          ? "bg-[#16A34A] text-white"
                          : "text-slate-600 hover:bg-white"
                      }`}
                    >
                      + Add Stock
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        setAdjMode("set");
                        setAdjReason("Manual Stock Adjustment");
                      }}
                      className={`rounded-lg py-1.5 text-xs font-bold ${
                        adjMode === "set"
                          ? "bg-[#111111] text-white"
                          : "text-slate-600 hover:bg-white"
                      }`}
                    >
                      Set Exact Stock
                    </button>
                    {initialAdmin.role === "super_admin" && (
                      <button
                        type="button"
                        onClick={() => {
                          setAdjMode("wastage");
                          setAdjStock("1");
                          setAdjReason("Fish Died / Tank Mortality");
                        }}
                        className={`rounded-lg py-1.5 text-xs font-bold ${
                          adjMode === "wastage"
                            ? "bg-[#DC2626] text-white"
                            : "text-[#DC2626] hover:bg-red-50"
                        }`}
                      >
                        Wastage Register
                      </button>
                    )}
                  </div>
                  <div>
                    <label className="mb-1 block text-xs font-bold text-slate-700">Product</label>
                    <select
                      value={adjProdId}
                      onChange={(e) => {
                        setAdjProdId(e.target.value);
                        setAdjVarId("");
                      }}
                      className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-xs font-semibold"
                    >
                      {data.products.map((p) => (
                        <option key={p.id} value={p.id}>
                          {p.name} (Stock: {p.stock})
                        </option>
                      ))}
                    </select>
                  </div>
                  {(() => {
                    const p = data.products.find((pr) => pr.id === adjProdId);
                    if (!p || !p.variations?.length) return null;
                    return (
                      <div>
                        <label className="mb-1 block text-xs font-bold text-slate-700">
                          Size Variation
                        </label>
                        <select
                          value={adjVarId}
                          onChange={(e) => setAdjVarId(e.target.value)}
                          className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-xs font-semibold"
                        >
                          <option value="">Select Size Variation...</option>
                          {p.variations.map((v) => (
                            <option key={v.id} value={v.id}>
                              {v.label} (Current: {v.stock})
                            </option>
                          ))}
                        </select>
                      </div>
                    );
                  })()}
                  <div className="grid grid-cols-2 gap-3">
                    <div>
                      <label className="mb-1 block text-xs font-bold text-slate-700">
                        {adjMode === "add"
                          ? "Quantity to Add"
                          : adjMode === "wastage"
                          ? "Wasted Qty"
                          : "New Exact Stock Qty"}
                      </label>
                      <input
                        type="number"
                        min={adjMode === "set" ? 0 : 1}
                        required
                        value={adjStock}
                        onChange={(e) => setAdjStock(e.target.value)}
                        className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm font-bold"
                      />
                    </div>
                    <div>
                      <label className="mb-1 block text-xs font-bold text-slate-700">
                        Date &amp; Time
                      </label>
                      <input
                        type="datetime-local"
                        required
                        value={adjDateTime}
                        onChange={(e) => setAdjDateTime(e.target.value)}
                        className="w-full rounded-lg border border-slate-300 px-2.5 py-2 text-xs font-semibold"
                      />
                    </div>
                  </div>
                  <div>
                    <label className="mb-1 block text-xs font-bold text-slate-700">Reason / Source</label>
                    <input
                      type="text"
                      required
                      value={adjReason}
                      onChange={(e) => setAdjReason(e.target.value)}
                      className="w-full rounded-lg border border-slate-300 px-3 py-2 text-xs"
                    />
                  </div>
                  <button
                    type="submit"
                    className={`w-full rounded-lg py-2.5 text-xs font-bold text-white ${
                      adjMode === "add"
                        ? "bg-[#16A34A] hover:bg-[#15803D]"
                        : adjMode === "wastage"
                        ? "bg-[#DC2626] hover:bg-red-700"
                        : "bg-[#111111] hover:bg-[#1E3A8A]"
                    }`}
                  >
                    {adjMode === "add"
                      ? "Add Stock & Record in Sales Report"
                      : adjMode === "wastage"
                      ? "Register Wasted Stock & Record Loss"
                      : "Update Exact Stock & Log Movement"}
                  </button>
                </form>

                <div className="rounded-2xl border border-slate-200 bg-white p-4 sm:p-5 lg:col-span-7">
                  <h2 className="font-[family-name:var(--font-outfit)] text-lg font-extrabold text-[#0F172A]">
                    Stock Movement History
                  </h2>
                  <div className="mt-3 overflow-x-auto">
                    <table className="w-full min-w-[540px] text-left text-xs">
                    <thead className="border-b border-slate-200 text-slate-500">
                      <tr>
                        <th className="px-2 py-2">Date &amp; Time</th>
                        <th className="px-2 py-2">Product</th>
                        <th className="px-2 py-2 text-right">Change</th>
                        <th className="px-2 py-2 text-right">New</th>
                        <th className="px-2 py-2">Reason</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-100">
                      {data.movements.slice(0, 25).map((m) => (
                        <tr key={m.id}>
                          <td className="whitespace-nowrap px-2 py-2 text-[11px] text-slate-500">
                            {new Date(m.createdAt).toLocaleString("en-IN")}
                          </td>
                          <td className="px-2 py-2 font-semibold">
                            {m.productName}
                            {m.variationLabel ? ` (${m.variationLabel})` : ""}
                          </td>
                          <td
                            className={`px-2 py-2 text-right font-bold ${
                              m.changeQty >= 0 ? "text-[#16A34A]" : "text-[#DC2626]"
                            }`}
                          >
                            {m.changeQty >= 0 ? `+${m.changeQty}` : m.changeQty}
                          </td>
                          <td className="px-2 py-2 text-right font-bold">{m.newStock}</td>
                          <td className="px-2 py-2 text-slate-500">{m.reason}</td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                  </div>
                </div>
              </div>

              <WastageRegisterPanel
                products={data.products}
                wastedStock={data.wastedStock || []}
                isSuperAdmin={initialAdmin.role === "super_admin"}
                preselectedProductId={adjProdId}
                onRefresh={fetchDashboard}
                showToast={showToast}
              />
            </div>
          ) : activeNav === "available-stock" ? (
            <AvailableStockPanel
              products={data.products}
              orders={data.orders}
              wastedStock={data.wastedStock || []}
              stockRequests={data.stockRequests || []}
              isSuperAdmin={initialAdmin.role === "super_admin"}
              onRefresh={fetchDashboard}
              showToast={showToast}
              onQuickAddStock={(productId) => {
                setAdjProdId(productId);
                setAdjVarId("");
                setAdjMode("add");
                setAdjReason("Add Stock (Farm Restock)");
                setActiveNav("inventory");
              }}
            />
          ) : activeNav === "customers" ? (
            <div className="space-y-4">
              <div className="rounded-2xl border border-slate-200 bg-white p-4 sm:p-5">
                <div className="flex flex-wrap items-center justify-between gap-3">
                  <div>
                    <h2 className="font-[family-name:var(--font-outfit)] text-lg font-extrabold text-[#0F172A]">
                      Customers ({data.customers.length})
                    </h2>
                    <p className="text-[11px] text-slate-500">
                      Register walk-in, WhatsApp, or storefront customers and manage customer directory records.
                    </p>
                  </div>
                  <div className="flex flex-wrap items-center gap-2">
                    <div className="relative">
                      <Search className="pointer-events-none absolute left-2.5 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-slate-400" />
                      <input
                        type="text"
                        value={custQuery}
                        onChange={(e) => setCustQuery(e.target.value)}
                        placeholder="Search customers..."
                        className="w-48 rounded-lg border border-slate-300 bg-[#F8FAFC] py-1.5 pl-8 pr-3 text-xs outline-none focus:border-[#1E3A8A] sm:w-56"
                      />
                    </div>
                    <button
                      type="button"
                      onClick={() => {
                        resetCustomerForm();
                        setRegCustModalOpen(true);
                      }}
                      className="inline-flex items-center gap-1.5 rounded-lg bg-[#1E3A8A] px-3.5 py-2 text-xs font-extrabold text-white shadow-sm hover:bg-[#0F172A]"
                    >
                      <UserPlus className="h-3.5 w-3.5" />
                      Register Customer
                    </button>
                  </div>
                </div>

                {custError && (
                  <div className="mt-3 rounded-xl border border-red-200 bg-red-50 p-3 text-xs font-semibold text-[#DC2626]">
                    {custError}
                  </div>
                )}

                <div className="mt-4 overflow-x-auto">
                  <table className="w-full min-w-[700px] text-left text-xs">
                  <thead className="border-b border-slate-200 bg-[#F5F7FA] uppercase text-slate-500">
                    <tr>
                      <th className="px-3 py-2.5">Customer</th>
                      <th className="px-3 py-2.5">Phone / WhatsApp</th>
                      <th className="px-3 py-2.5">Location</th>
                      <th className="px-3 py-2.5">Orders</th>
                      <th className="px-3 py-2.5 text-right">Total Spent</th>
                      <th className="px-3 py-2.5 text-right">Actions</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100">
                    {filteredCustomers.length === 0 ? (
                      <tr>
                        <td colSpan={6} className="px-3 py-8 text-center text-slate-500">
                          {custQuery.trim()
                            ? `No customers matching "${custQuery.trim()}".`
                            : "No customers registered yet."}
                        </td>
                      </tr>
                    ) : (
                      filteredCustomers.map((c) => {
                        const area = [c.city, c.state].filter(Boolean).join(", ");
                        const locationLabel = area
                          ? c.pinCode
                            ? `${area} - ${c.pinCode}`
                            : area
                          : c.pinCode || "—";
                        return (
                          <tr key={c.id}>
                            <td className="px-3 py-3">
                              <div className="flex flex-wrap items-center gap-1.5">
                                <span className="font-bold text-[#0F172A]">{c.name}</span>
                                {Boolean(c.hasAccount) && (
                                  <span className="rounded bg-blue-50 px-1.5 py-0.5 text-[10px] font-bold text-[#1E3A8A]">
                                    Portal Account
                                  </span>
                                )}
                              </div>
                              <div className="text-slate-500">{c.email}</div>
                            </td>
                            <td className="px-3 py-3">
                              <div>{c.phone || "—"}</div>
                              {c.whatsapp && c.whatsapp !== c.phone && (
                                <div className="text-[11px] text-slate-500">WA: {c.whatsapp}</div>
                              )}
                            </td>
                            <td className="px-3 py-3 text-slate-700">{locationLabel}</td>
                            <td className="px-3 py-3 font-bold">{c.orderCount}</td>
                            <td className="px-3 py-3 text-right font-extrabold text-[#16A34A]">
                              {formatINR(c.totalSpent)}
                            </td>
                            <td className="px-3 py-3 text-right">
                              {(initialAdmin.role === "super_admin" ||
                                initialAdmin.role === "manager") && (
                                <button
                                  type="button"
                                  onClick={() => {
                                    setCustError("");
                                    setConfirmDeleteCust(c);
                                  }}
                                  className="inline-flex items-center gap-1 rounded-lg border border-red-200 bg-red-50 px-2.5 py-1.5 text-[11px] font-bold text-[#DC2626] hover:bg-red-100"
                                >
                                  <Trash2 className="h-3.5 w-3.5" />
                                  <span>Delete</span>
                                </button>
                              )}
                            </td>
                          </tr>
                        );
                      })
                    )}
                  </tbody>
                </table>
                </div>
              </div>
            </div>
          ) : activeNav === "billing" ? (
            <BillingWorkspaceClient
              embedded
              onDataSynced={fetchDashboard}
              externalShowToast={showToast}
            />
          ) : activeNav === "sales-reports" ? (
            <SalesReportPanel
              orders={data.orders}
              products={data.products}
              movements={data.movements}
              byProduct={data.profitLoss.byProduct}
              isSuperAdmin={initialAdmin.role === "super_admin"}
              onRefresh={fetchDashboard}
              showToast={showToast}
            />
          ) : activeNav === "profit-loss" ? (
            <div className="grid grid-cols-1 gap-6 lg:grid-cols-12">
              <div className="rounded-2xl border border-slate-200 bg-white p-6 lg:col-span-7">
                <h2 className="font-[family-name:var(--font-outfit)] text-xl font-extrabold text-[#0F172A]">
                  Profit &amp; Loss Statement (Historical Cost Snapshot)
                </h2>
                <dl className="mt-4 divide-y divide-slate-100 text-sm">
                  {[
                    ["Total Product Sales", formatINR(data.profitLoss.totalSales), "text-[#111111]"],
                    ["Total Product Purchase Cost", `-${formatINR(data.profitLoss.totalPurchaseCost)}`, "text-[#DC2626]"],
                    ["Gross Product Profit", formatINR(data.profitLoss.grossProfit), "text-[#16A34A] font-bold"],
                    ["Delivery Charges Confirmed", formatINR(data.profitLoss.shippingChargesCollected), "text-[#111111]"],
                    ["Courier / Shipping Expenses", `-${formatINR(data.profitLoss.shippingExpenses)}`, "text-[#DC2626]"],
                    ["Insulated Packaging Expenses", `-${formatINR(data.profitLoss.packagingExpenses)}`, "text-[#DC2626]"],
                    ["Other Operational Expenses", `-${formatINR(data.profitLoss.otherExpenses)}`, "text-[#DC2626]"],
                    ["Coupon Discounts Given", `-${formatINR(data.profitLoss.discounts)}`, "text-amber-700"],
                    ["Customer Refunds Issued", `-${formatINR(data.profitLoss.refunds)}`, "text-[#DC2626]"],
                    [
                      "Wasted Stock Loss (Dead Fish / Mortality)",
                      `-${formatINR(data.profitLoss.wastedStockLoss || 0)}`,
                      "text-[#DC2626]",
                    ],
                  ].map(([lbl, val, cls]) => (
                    <div key={lbl} className="flex justify-between py-2.5">
                      <dt className="text-slate-600">{lbl}</dt>
                      <dd className={`font-bold ${cls}`}>{val}</dd>
                    </div>
                  ))}
                  <div className="flex justify-between pt-3 text-lg font-extrabold">
                    <dt>Net Estimated Profit / Loss</dt>
                    <dd className={data.profitLoss.netProfitLoss >= 0 ? "text-[#16A34A]" : "text-[#DC2626]"}>
                      {formatINR(data.profitLoss.netProfitLoss)}
                    </dd>
                  </div>
                </dl>
              </div>

              <form
                onSubmit={handleAddExpense}
                className="h-fit space-y-3 rounded-2xl border border-slate-200 bg-white p-5 lg:col-span-5"
              >
                <h3 className="font-[family-name:var(--font-outfit)] text-base font-extrabold text-[#0F172A]">
                  Record Operational Expense
                </h3>
                <div>
                  <label className="mb-1 block text-xs font-bold text-slate-700">Category</label>
                  <input
                    type="text"
                    required
                    value={expCategory}
                    onChange={(e) => setExpCategory(e.target.value)}
                    className="w-full rounded-lg border border-slate-300 px-3 py-2 text-xs"
                  />
                </div>
                <div>
                  <label className="mb-1 block text-xs font-bold text-slate-700">Description</label>
                  <input
                    type="text"
                    required
                    value={expDesc}
                    onChange={(e) => setExpDesc(e.target.value)}
                    placeholder="e.g. Oxygen cylinder refill / thermocol boxes"
                    className="w-full rounded-lg border border-slate-300 px-3 py-2 text-xs"
                  />
                </div>
                <div>
                  <label className="mb-1 block text-xs font-bold text-slate-700">Amount (₹)</label>
                  <input
                    type="number"
                    min={1}
                    required
                    value={expAmount}
                    onChange={(e) => setExpAmount(e.target.value)}
                    className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm font-bold"
                  />
                </div>
                <button
                  type="submit"
                  className="w-full rounded-lg bg-[#111111] py-2.5 text-xs font-bold text-white hover:bg-[#1E3A8A]"
                >
                  Add Expense to Ledger
                </button>
              </form>
            </div>
          ) : activeNav === "notifications" ? (
            <div className="space-y-4">
              <div className="rounded-2xl border border-slate-200 bg-white p-5">
                <div className="flex flex-wrap items-center justify-between gap-3">
                  <div>
                    <h2 className="font-[family-name:var(--font-outfit)] text-lg font-extrabold text-[#0F172A]">
                      WhatsApp Business Cloud API &amp; Order Notification Logs ({data.notifications.length})
                    </h2>
                    <p className="text-xs text-slate-500">
                      Owner WhatsApp: <strong>+91 {data.settings.whatsapp_owner_phone || "8240087372"}</strong> · Manage delivery retries and clean up logs below.
                    </p>
                  </div>

                  {/* Notify Customers + Delete in Date Range & Delete All (#15) */}
                  <div className="flex flex-wrap items-center gap-2 text-xs">
                    <button
                      type="button"
                      onClick={() => openNotifyCustomersModal()}
                      className="inline-flex items-center gap-1.5 rounded-lg bg-[#1E3A8A] px-3 py-1.5 font-bold text-white hover:bg-[#0F172A]"
                    >
                      <Megaphone className="h-3.5 w-3.5" />
                      Notify Customers
                    </button>
                    <div className="flex items-center gap-1.5 rounded-lg border border-slate-200 bg-[#F8FAFC] px-2.5 py-1.5">
                      <span className="font-semibold text-slate-500">From:</span>
                      <input
                        type="date"
                        value={notifFromDate}
                        onChange={(e) => setNotifFromDate(e.target.value)}
                        className="bg-transparent font-bold text-[#0F172A] outline-hidden"
                      />
                    </div>
                    <div className="flex items-center gap-1.5 rounded-lg border border-slate-200 bg-[#F8FAFC] px-2.5 py-1.5">
                      <span className="font-semibold text-slate-500">To:</span>
                      <input
                        type="date"
                        value={notifToDate}
                        onChange={(e) => setNotifToDate(e.target.value)}
                        className="bg-transparent font-bold text-[#0F172A] outline-hidden"
                      />
                    </div>
                    <button
                      type="button"
                      disabled={notifDeleting || data.notifications.length === 0}
                      onClick={() => handleDeleteNotifications({ mode: "date_range" })}
                      className="inline-flex items-center gap-1 rounded-lg border border-amber-300 bg-amber-50 px-3 py-1.5 font-bold text-amber-800 hover:bg-amber-100 disabled:opacity-50"
                    >
                      <Trash2 className="h-3.5 w-3.5" />
                      Delete in Date Range
                    </button>
                    <button
                      type="button"
                      disabled={notifDeleting || data.notifications.length === 0}
                      onClick={() => handleDeleteNotifications({ mode: "all" })}
                      className="inline-flex items-center gap-1 rounded-lg border border-red-300 bg-red-50 px-3 py-1.5 font-bold text-[#DC2626] hover:bg-red-100 disabled:opacity-50"
                    >
                      <Trash2 className="h-3.5 w-3.5" />
                      Delete All
                    </button>
                  </div>
                </div>

                <div className="mt-4 space-y-2.5">
                  {data.notifications.length === 0 ? (
                    <p className="py-8 text-center text-xs text-slate-500">
                      No order notifications logged yet. Place a test order to trigger an automated owner WhatsApp alert.
                    </p>
                  ) : (
                    data.notifications.map((n) => (
                      <div
                        key={n.id}
                        className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-slate-200 p-3.5 text-xs"
                      >
                        <div className="space-y-0.5">
                          <div className="flex flex-wrap items-center gap-2">
                            <span className="rounded bg-[#0F172A] px-2 py-0.5 text-[10px] font-bold uppercase text-white">
                              {n.channel}
                            </span>
                            <span className="font-mono font-bold text-[#1E3A8A]">
                              #{n.orderCode || "N/A"}
                            </span>
                            <span
                              className={`rounded-full px-2 py-0.5 text-[10px] font-bold ${
                                n.status === "sent"
                                  ? "bg-emerald-50 text-[#16A34A]"
                                  : "bg-red-50 text-[#DC2626]"
                              }`}
                            >
                              {n.status.toUpperCase()} (Attempts: {n.attempts})
                            </span>
                            <span className="text-[11px] text-slate-400">
                              {new Date(n.createdAt).toLocaleString("en-IN")}
                            </span>
                          </div>
                          <div className="text-slate-600">
                            Recipient: {n.recipient} · Template: {n.templateName || "text"}
                          </div>
                          {n.errorMessage && (
                            <div className="text-[11px] font-semibold text-[#DC2626]">
                              Error: {n.errorMessage}
                            </div>
                          )}
                        </div>
                        <div className="flex items-center gap-2">
                          {n.channel === "whatsapp" && n.status !== "sent" && (
                            <button
                              type="button"
                              onClick={() => handleRetryWhatsApp(n.id)}
                              className="inline-flex items-center gap-1.5 rounded-lg bg-[#16A34A] px-3.5 py-2 text-xs font-bold text-white hover:bg-[#15803D]"
                            >
                              <MessageCircle className="h-3.5 w-3.5" /> Retry WhatsApp
                            </button>
                          )}
                          <button
                            type="button"
                            disabled={notifDeleting}
                            onClick={() => handleDeleteNotifications({ mode: "single", id: n.id })}
                            className="inline-flex items-center gap-1 rounded-lg border border-slate-200 bg-white px-2.5 py-2 text-xs font-bold text-[#DC2626] hover:border-red-300 hover:bg-red-50 disabled:opacity-50"
                          >
                            <Trash2 className="h-3.5 w-3.5" /> Delete
                          </button>
                        </div>
                      </div>
                    ))
                  )}
                </div>
              </div>
            </div>
          ) : (
            <div className="space-y-6">
            <form
              onSubmit={handleSaveSettings}
              className="max-w-4xl space-y-4 rounded-2xl border border-slate-200 bg-white p-6"
            >
              <h2 className="font-[family-name:var(--font-outfit)] text-lg font-extrabold text-[#0F172A]">
                MBO Control &amp; Notification Settings
              </h2>
              <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 text-xs">
                <div>
                  <label className="mb-1 block font-bold text-slate-700">
                    Owner WhatsApp Number (Digits with 91)
                  </label>
                  <input
                    type="text"
                    value={settingsForm.whatsapp_owner_phone || "918240087372"}
                    onChange={(e) =>
                      setSettingsForm((s) => ({ ...s, whatsapp_owner_phone: e.target.value }))
                    }
                    className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
                  />
                </div>
                <div>
                  <label className="mb-1 block font-bold text-slate-700">
                    Default Packaging Expense per Order (₹)
                  </label>
                  <input
                    type="number"
                    value={settingsForm.default_packaging_cost || "35"}
                    onChange={(e) =>
                      setSettingsForm((s) => ({ ...s, default_packaging_cost: e.target.value }))
                    }
                    className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
                  />
                </div>
                <div>
                  <label className="mb-1 block font-bold text-slate-700">
                    Low Stock Warning Threshold
                  </label>
                  <input
                    type="number"
                    value={settingsForm.low_stock_threshold || "5"}
                    onChange={(e) =>
                      setSettingsForm((s) => ({ ...s, low_stock_threshold: e.target.value }))
                    }
                    className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
                  />
                </div>
                <div>
                  <label className="mb-1 block font-bold text-slate-700">
                    Inactive Session Auto-Expire (Minutes)
                  </label>
                  <input
                    type="number"
                    min={5}
                    value={settingsForm.session_idle_minutes || "30"}
                    onChange={(e) =>
                      setSettingsForm((s) => ({ ...s, session_idle_minutes: e.target.value }))
                    }
                    className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
                  />
                </div>
                <div>
                  <label className="mb-1 block font-bold text-slate-700">
                    Max Local Delivery Radius (km from Store PIN{" "}
                    {settingsForm.store_pin_code || STORE_ORIGIN.pinCode})
                  </label>
                  <input
                    type="number"
                    min={1}
                    max={500}
                    value={settingsForm.delivery_radius_km || "30"}
                    onChange={(e) =>
                      setSettingsForm((s) => ({ ...s, delivery_radius_km: e.target.value }))
                    }
                    className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm font-bold"
                  />
                </div>
              </div>

              {/* Select Store Location on Map */}
              <div className="rounded-xl border border-blue-200 bg-blue-50/50 p-4 space-y-3">
                <div className="flex flex-wrap items-center justify-between gap-3">
                  <div>
                    <div className="flex items-center gap-1.5 text-xs font-extrabold text-[#0F172A]">
                      <MapPin className="h-4 w-4 text-[#DC2626]" />
                      Store Location on Map (Delivery Origin &amp; Radius Center)
                    </div>
                    <p className="mt-0.5 text-[11px] text-slate-600">
                      Customer delivery distance and the {currentStoreOrigin.maxRadiusKm} km radius
                      zone at checkout are measured from this pinned store location.
                    </p>
                  </div>
                  <button
                    type="button"
                    onClick={() => setStoreMapModalOpen(true)}
                    className="inline-flex items-center gap-1.5 rounded-lg bg-[#1E3A8A] px-3.5 py-2 text-xs font-extrabold text-white shadow-xs hover:bg-[#0F172A]"
                  >
                    <MapPin className="h-3.5 w-3.5" />
                    Select Store Location on Map
                  </button>
                </div>

                <div className="grid grid-cols-1 gap-2.5 text-xs sm:grid-cols-3">
                  <div className="sm:col-span-2">
                    <label className="mb-1 block font-bold text-slate-700">
                      Store Location Label / Address
                    </label>
                    <input
                      type="text"
                      value={settingsForm.store_location_label || ""}
                      onChange={(e) =>
                        setSettingsForm((s) => ({ ...s, store_location_label: e.target.value }))
                      }
                      placeholder={STORE_ORIGIN.name}
                      className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-xs font-semibold"
                    />
                  </div>
                  <div>
                    <label className="mb-1 block font-bold text-slate-700">Store PIN Code</label>
                    <input
                      type="text"
                      value={settingsForm.store_pin_code || ""}
                      onChange={(e) =>
                        setSettingsForm((s) => ({ ...s, store_pin_code: e.target.value }))
                      }
                      placeholder={STORE_ORIGIN.pinCode}
                      className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-xs font-mono"
                    />
                  </div>
                  <div>
                    <label className="mb-1 block font-bold text-slate-700">Latitude</label>
                    <input
                      type="text"
                      value={settingsForm.store_lat || String(STORE_ORIGIN.lat)}
                      onChange={(e) =>
                        setSettingsForm((s) => ({ ...s, store_lat: e.target.value }))
                      }
                      className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-xs font-mono"
                    />
                  </div>
                  <div>
                    <label className="mb-1 block font-bold text-slate-700">Longitude</label>
                    <input
                      type="text"
                      value={settingsForm.store_lng || String(STORE_ORIGIN.lng)}
                      onChange={(e) =>
                        setSettingsForm((s) => ({ ...s, store_lng: e.target.value }))
                      }
                      className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-xs font-mono"
                    />
                  </div>
                  <div className="flex items-end">
                    <div className="w-full rounded-lg border border-blue-200 bg-white px-3 py-2 text-[11px] font-bold text-[#1E3A8A]">
                      Active Pin: {currentStoreOrigin.lat.toFixed(5)},{" "}
                      {currentStoreOrigin.lng.toFixed(5)}
                    </div>
                  </div>
                </div>
              </div>

              {/* Email SMTP Setup for Admin Forgot Password */}
              <div className="space-y-3 rounded-xl border border-slate-200 bg-[#F8FAFC] p-4">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div>
                    <div className="text-xs font-extrabold text-[#0F172A]">
                      Admin Recovery Email (SMTP Settings for Forgot Password)
                    </div>
                    <p className="text-[11px] text-slate-500">
                      For Gmail, use Host <code className="font-mono">smtp.gmail.com</code>, Port{" "}
                      <code className="font-mono">587</code>, and a 16-character Google App Password.
                    </p>
                  </div>
                  <button
                    type="button"
                    onClick={async () => {
                      const res = await fetch("/api/mbo-control/auth/forgot-password", {
                        method: "POST",
                        headers: { "Content-Type": "application/json" },
                        body: JSON.stringify({ mode: "direct_email" }),
                      });
                      const json = (await res.json()) as { message?: string; error?: string };
                      showToast(json.message || json.error || "Check SMTP status.");
                    }}
                    className="rounded-lg border border-[#1E3A8A] bg-white px-3 py-1.5 text-[11px] font-bold text-[#1E3A8A] hover:bg-blue-50"
                  >
                    Send Test Forgot-Password Email
                  </button>
                </div>

                <div className="grid grid-cols-1 gap-3 text-xs sm:grid-cols-2">
                  <div>
                    <label className="mb-1 block font-bold text-slate-700">SMTP Host</label>
                    <input
                      type="text"
                      placeholder="smtp.gmail.com"
                      value={settingsForm.smtp_host || ""}
                      onChange={(e) =>
                        setSettingsForm((s) => ({ ...s, smtp_host: e.target.value }))
                      }
                      className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-xs"
                    />
                  </div>
                  <div>
                    <label className="mb-1 block font-bold text-slate-700">SMTP Port</label>
                    <input
                      type="number"
                      placeholder="587"
                      value={settingsForm.smtp_port || "587"}
                      onChange={(e) =>
                        setSettingsForm((s) => ({ ...s, smtp_port: e.target.value }))
                      }
                      className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-xs"
                    />
                  </div>
                  <div>
                    <label className="mb-1 block font-bold text-slate-700">SMTP User / Gmail</label>
                    <input
                      type="email"
                      placeholder="themysteryandbeautyoftheocean@gmail.com"
                      value={settingsForm.smtp_user || ""}
                      onChange={(e) =>
                        setSettingsForm((s) => ({ ...s, smtp_user: e.target.value }))
                      }
                      className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-xs"
                    />
                  </div>
                  <div>
                    <label className="mb-1 block font-bold text-slate-700">
                      SMTP App Password{" "}
                      {settingsForm.smtp_pass_configured === "true" && (
                        <span className="text-[#16A34A]">(Configured)</span>
                      )}
                    </label>
                    <PasswordInput
                      placeholder={
                        settingsForm.smtp_pass_configured === "true"
                          ? "Saved — leave blank to keep current"
                          : "Enter 16-char Gmail App Password"
                      }
                      value={settingsForm.smtp_pass || ""}
                      onChange={(e) =>
                        setSettingsForm((s) => ({ ...s, smtp_pass: e.target.value }))
                      }
                      className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-xs"
                    />
                  </div>
                </div>
              </div>

              {/* Meta WhatsApp Business Cloud API Settings */}
              <div className="space-y-3 rounded-xl border border-slate-200 bg-[#F8FAFC] p-4">
                <div>
                  <div className="text-xs font-extrabold text-[#0F172A]">
                    Meta WhatsApp Business Cloud API Settings
                  </div>
                  <p className="text-[11px] text-slate-500">
                    Webhook callback URL:{" "}
                    <code className="font-mono">/api/webhooks/whatsapp</code> · Save credentials here or in{" "}
                    <code className="font-mono">.env.local</code>.
                  </p>
                </div>
                <div className="grid grid-cols-1 gap-3 text-xs sm:grid-cols-2">
                  <div>
                    <label className="mb-1 block font-bold text-slate-700">
                      Phone Number ID
                    </label>
                    <input
                      type="text"
                      placeholder="Meta WhatsApp Phone Number ID"
                      value={settingsForm.whatsapp_phone_number_id || ""}
                      onChange={(e) =>
                        setSettingsForm((s) => ({
                          ...s,
                          whatsapp_phone_number_id: e.target.value,
                        }))
                      }
                      className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 font-mono text-xs"
                    />
                  </div>
                  <div>
                    <label className="mb-1 block font-bold text-slate-700">
                      WhatsApp Cloud Access Token{" "}
                      {settingsForm.whatsapp_token_configured === "true" && (
                        <span className="text-[#16A34A]">(Configured)</span>
                      )}
                    </label>
                    <PasswordInput
                      placeholder={
                        settingsForm.whatsapp_token_configured === "true"
                          ? "Saved — leave blank to keep current"
                          : "EAAG..."
                      }
                      value={settingsForm.whatsapp_access_token || ""}
                      onChange={(e) =>
                        setSettingsForm((s) => ({
                          ...s,
                          whatsapp_access_token: e.target.value,
                        }))
                      }
                      className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 font-mono text-xs"
                    />
                  </div>
                </div>
              </div>

              {/* Razorpay Payment Gateway Settings */}
              <div className="space-y-3 rounded-xl border border-slate-200 bg-[#F8FAFC] p-4">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div>
                    <div className="text-xs font-extrabold text-[#0F172A]">
                      Razorpay Payment Gateway Settings (Checkout &amp; 50% COD Advance)
                    </div>
                    <p className="text-[11px] text-slate-500">
                      Webhook callback URL:{" "}
                      <code className="font-mono">/api/webhooks/payment</code> · Orders are blocked until Razorpay verifies payment capture.
                    </p>
                  </div>
                  <span
                    className={`rounded-full px-2.5 py-0.5 text-[11px] font-bold ${
                      settingsForm.razorpay_key_id && settingsForm.razorpay_secret_configured === "true"
                        ? "bg-emerald-100 text-[#16A34A]"
                        : "bg-amber-100 text-amber-800"
                    }`}
                  >
                    {settingsForm.razorpay_key_id && settingsForm.razorpay_secret_configured === "true"
                      ? "Razorpay Active"
                      : "Needs API Keys"}
                  </span>
                </div>
                <div className="grid grid-cols-1 gap-3 text-xs sm:grid-cols-3">
                  <div>
                    <label className="mb-1 block font-bold text-slate-700">
                      Razorpay Key ID
                    </label>
                    <input
                      type="text"
                      placeholder="rzp_live_... or rzp_test_..."
                      value={settingsForm.razorpay_key_id || ""}
                      onChange={(e) =>
                        setSettingsForm((s) => ({
                          ...s,
                          razorpay_key_id: e.target.value,
                        }))
                      }
                      className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 font-mono text-xs"
                    />
                  </div>
                  <div>
                    <label className="mb-1 block font-bold text-slate-700">
                      Razorpay Key Secret{" "}
                      {settingsForm.razorpay_secret_configured === "true" && (
                        <span className="text-[#16A34A]">(Configured)</span>
                      )}
                    </label>
                    <PasswordInput
                      placeholder={
                        settingsForm.razorpay_secret_configured === "true"
                          ? "Saved — leave blank to keep current"
                          : "Enter Razorpay Key Secret"
                      }
                      value={settingsForm.razorpay_key_secret || ""}
                      onChange={(e) =>
                        setSettingsForm((s) => ({
                          ...s,
                          razorpay_key_secret: e.target.value,
                        }))
                      }
                      className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 font-mono text-xs"
                    />
                  </div>
                  <div>
                    <label className="mb-1 block font-bold text-slate-700">
                      Webhook Secret (Optional){" "}
                      {settingsForm.razorpay_webhook_secret_configured === "true" && (
                        <span className="text-[#16A34A]">(Configured)</span>
                      )}
                    </label>
                    <PasswordInput
                      placeholder={
                        settingsForm.razorpay_webhook_secret_configured === "true"
                          ? "Saved — leave blank to keep current"
                          : "Razorpay Webhook Secret"
                      }
                      value={settingsForm.razorpay_webhook_secret || ""}
                      onChange={(e) =>
                        setSettingsForm((s) => ({
                          ...s,
                          razorpay_webhook_secret: e.target.value,
                        }))
                      }
                      className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 font-mono text-xs"
                    />
                  </div>
                </div>
              </div>

              {/* Super Admin SQLite Database Backup & Export */}
              {initialAdmin.role === "super_admin" && (
                <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-slate-200 bg-[#F8FAFC] p-4">
                  <div>
                    <div className="text-xs font-extrabold text-[#0F172A]">
                      Database Backup &amp; Operational Snapshot
                    </div>
                    <p className="text-[11px] text-slate-500">
                      Consistent SQLite hot snapshot (<code className="font-mono">VACUUM INTO</code>) or JSON archive.
                    </p>
                  </div>
                  <div className="flex flex-wrap gap-2">
                    <a
                      href="/api/mbo-control/backup?format=sqlite"
                      className="inline-flex items-center gap-1.5 rounded-lg bg-[#0F172A] px-3.5 py-2 text-xs font-bold text-white hover:bg-[#1E3A8A]"
                    >
                      <Download className="h-3.5 w-3.5" />
                      Download .sqlite Backup
                    </a>
                    <a
                      href="/api/mbo-control/backup?format=json"
                      className="inline-flex items-center gap-1.5 rounded-lg border border-slate-300 bg-white px-3.5 py-2 text-xs font-bold text-[#0F172A] hover:border-[#1E3A8A]"
                    >
                      <Download className="h-3.5 w-3.5" />
                      Download JSON Snapshot
                    </a>
                  </div>
                </div>
              )}

              <label className="flex items-center gap-2 text-xs font-bold text-slate-700">
                <Volume2 className="h-4 w-4 text-[#1E3A8A]" />
                <input
                  type="checkbox"
                  checked={settingsForm.notification_sound !== "false"}
                  onChange={(e) =>
                    setSettingsForm((s) => ({
                      ...s,
                      notification_sound: e.target.checked ? "true" : "false",
                    }))
                  }
                  className="accent-[#111111]"
                />
                Play audible chime for new incoming orders
              </label>
              <button
                type="submit"
                className="rounded-lg bg-[#111111] px-6 py-2.5 text-xs font-bold text-white hover:bg-[#1E3A8A]"
              >
                Save Settings
              </button>
            </form>

            <div className="mt-6 grid max-w-4xl grid-cols-1 gap-6 lg:grid-cols-2">
              {/* Change Registered Email (Requires Password) */}
              <form
                onSubmit={handleChangeRegisteredEmail}
                className="space-y-3.5 rounded-2xl border border-slate-200 bg-white p-6"
              >
                <div className="flex items-center gap-2 text-[#0F172A]">
                  <Mail className="h-5 w-5 text-[#1E3A8A]" />
                  <div>
                    <h3 className="font-[family-name:var(--font-outfit)] text-base font-extrabold">
                      Change Registered Email
                    </h3>
                    <p className="text-[11px] text-slate-500">
                      Current email: <strong className="text-[#0F172A]">{data?.admin?.email || adminEmailDisplay}</strong>
                    </p>
                  </div>
                </div>

                {emailErr && (
                  <div className="rounded-xl border border-red-200 bg-red-50 p-2.5 text-xs font-semibold text-[#DC2626]">
                    {emailErr}
                  </div>
                )}

                <div className="text-xs">
                  <label className="mb-1 block font-bold text-slate-700">
                    New Registered Email Address *
                  </label>
                  <input
                    type="email"
                    required
                    value={newRegEmail}
                    onChange={(e) => setNewRegEmail(e.target.value)}
                    placeholder="new-admin-email@gmail.com"
                    className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
                  />
                </div>
                <div className="text-xs">
                  <label className="mb-1 block font-bold text-slate-700">
                    Verify Current Administrator Password *
                  </label>
                  <PasswordInput
                    required
                    value={emailCurrentPwd}
                    onChange={(e) => setEmailCurrentPwd(e.target.value)}
                    placeholder="Enter current password to confirm"
                    className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
                  />
                </div>
                <button
                  type="submit"
                  disabled={savingEmail}
                  className="rounded-lg bg-[#0F172A] px-5 py-2.5 text-xs font-bold text-white hover:bg-[#1E3A8A] disabled:opacity-50"
                >
                  {savingEmail ? "Updating Email..." : "Update Registered Email"}
                </button>
              </form>

              {/* Change Administrator Password */}
              <form
                onSubmit={handleChangeAdminPassword}
                className="space-y-3.5 rounded-2xl border border-slate-200 bg-white p-6"
              >
                <div className="flex items-center gap-2 text-[#0F172A]">
                  <KeyRound className="h-5 w-5 text-[#1E3A8A]" />
                  <div>
                    <h3 className="font-[family-name:var(--font-outfit)] text-base font-extrabold">
                      Change Administrator Password
                    </h3>
                    <p className="text-[11px] text-slate-500">
                      Persists immediately across future logins &amp; server restarts.
                    </p>
                  </div>
                </div>

                {pwdErr && (
                  <div className="rounded-xl border border-red-200 bg-red-50 p-2.5 text-xs font-semibold text-[#DC2626]">
                    {pwdErr}
                  </div>
                )}

                <div className="text-xs">
                  <label className="mb-1 block font-bold text-slate-700">
                    Current Password *
                  </label>
                  <PasswordInput
                    required
                    value={currAdminPwd}
                    onChange={(e) => setCurrAdminPwd(e.target.value)}
                    placeholder="Enter current password"
                    className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
                  />
                </div>
                <div className="text-xs">
                  <label className="mb-1 block font-bold text-slate-700">
                    New Password (min 8 chars) *
                  </label>
                  <PasswordInput
                    required
                    minLength={8}
                    value={newAdminPwd}
                    onChange={(e) => setNewAdminPwd(e.target.value)}
                    placeholder="Enter new strong password"
                    className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
                  />
                </div>
                <div className="text-xs">
                  <label className="mb-1 block font-bold text-slate-700">
                    Confirm New Password *
                  </label>
                  <PasswordInput
                    required
                    minLength={8}
                    value={confirmAdminPwd}
                    onChange={(e) => setConfirmAdminPwd(e.target.value)}
                    placeholder="Re-enter new password"
                    className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
                  />
                </div>
                <button
                  type="submit"
                  disabled={savingPwd}
                  className="rounded-lg bg-[#111111] px-5 py-2.5 text-xs font-bold text-white hover:bg-[#1E3A8A] disabled:opacity-50"
                >
                  {savingPwd ? "Updating Password..." : "Update Admin Password"}
                </button>
              </form>
            </div>
          </div>
          )}
        </div>
      </div>

      {/* Prominent New Order Popup */}
      {newOrderPopup && (
        <div className="fixed bottom-5 right-5 z-50 w-88 max-w-[92vw] rounded-2xl border-2 border-[#16A34A] bg-white p-5 shadow-2xl">
          <div className="flex items-start justify-between gap-2">
            <div className="flex items-center gap-2 text-[#16A34A]">
              <Bell className="h-5 w-5 animate-bounce" />
              <span className="font-[family-name:var(--font-outfit)] text-sm font-extrabold">
                NEW MBO ORDER RECEIVED!
              </span>
            </div>
            <button type="button" onClick={() => setNewOrderPopup(null)}>
              <X className="h-4 w-4 text-slate-400" />
            </button>
          </div>
          <p className="mt-2 text-xs text-slate-700">
            <strong>#{newOrderPopup.orderId}</strong> from <strong>{newOrderPopup.customerName}</strong> ·{" "}
            <strong className="text-[#16A34A]">{formatINR(newOrderPopup.total)}</strong>
          </p>
          <div className="mt-3 flex gap-2">
            <button
              type="button"
              onClick={() => {
                handleUpdateOrder(
                  newOrderPopup.dbId,
                  { status: "Confirmed", markRead: true, note: "Order accepted by Admin" },
                  `Order #${newOrderPopup.orderId} accepted!`
                );
                setSelectedOrder(newOrderPopup);
                setActiveNav("orders");
                setNewOrderPopup(null);
              }}
              className="flex-1 rounded-lg bg-[#16A34A] py-2 text-xs font-bold text-white hover:bg-[#15803D]"
            >
              ✓ Accept
            </button>
            <button
              type="button"
              onClick={() => {
                handleUpdateOrder(
                  newOrderPopup.dbId,
                  { status: "Cancelled", markRead: true, note: "Order declined by Admin" },
                  `Order #${newOrderPopup.orderId} declined & stock restored`
                );
                setNewOrderPopup(null);
              }}
              className="flex-1 rounded-lg border border-red-200 bg-red-50 py-2 text-xs font-bold text-[#DC2626] hover:bg-red-100"
            >
              ✕ Decline
            </button>
            <button
              type="button"
              onClick={() => {
                setSelectedOrder(newOrderPopup);
                setActiveNav("orders");
                handleUpdateOrder(newOrderPopup.dbId, { markRead: true }, "Opened new order");
                setNewOrderPopup(null);
              }}
              className="rounded-lg bg-[#111111] px-3 py-2 text-xs font-bold text-white"
            >
              View
            </button>
          </div>
        </div>
      )}

      {/* Delete Product Confirmation Modal */}
      {confirmDeleteProd && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/55 p-4">
          <div className="w-full max-w-sm rounded-2xl bg-white p-6 shadow-2xl">
            <div className="flex items-center gap-2 text-[#DC2626]">
              <AlertTriangle className="h-5 w-5" />
              <h3 className="font-[family-name:var(--font-outfit)] text-base font-extrabold">
                Delete Product?
              </h3>
            </div>
            <p className="mt-2 text-xs text-slate-600">
              Remove <strong>{confirmDeleteProd.name}</strong> from the storefront? Historical order records and profit reports will remain completely intact.
            </p>
            <div className="mt-5 flex justify-end gap-2">
              <button
                type="button"
                onClick={() => setConfirmDeleteProd(null)}
                className="rounded-lg border border-slate-300 px-4 py-2 text-xs font-bold"
              >
                Cancel
              </button>
              <button
                type="button"
                onClick={handleDeleteProduct}
                className="rounded-lg bg-[#DC2626] px-4 py-2 text-xs font-bold text-white"
              >
                Confirm Delete
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Delete Category Confirmation Modal */}
      {confirmDeleteCat && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/55 p-4">
          <div className="w-full max-w-sm rounded-2xl bg-white p-6 shadow-2xl">
            <h3 className="font-[family-name:var(--font-outfit)] text-base font-extrabold text-[#DC2626]">
              Delete Category &ldquo;{confirmDeleteCat.name}&rdquo;?
            </h3>
            <p className="mt-2 text-xs text-slate-600">
              Categories containing products cannot be deleted until their products are reassigned.
            </p>
            <div className="mt-5 flex justify-end gap-2">
              <button
                type="button"
                onClick={() => setConfirmDeleteCat(null)}
                className="rounded-lg border border-slate-300 px-4 py-2 text-xs font-bold"
              >
                Cancel
              </button>
              <button
                type="button"
                onClick={handleDeleteCategory}
                className="rounded-lg bg-[#DC2626] px-4 py-2 text-xs font-bold text-white"
              >
                Delete Category
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Password-Protected Monthly Reset / Restore / Delete Bin Modal */}
      {resetModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/55 p-4">
          <form
            onSubmit={handleConfirmResetBinAction}
            className="w-full max-w-md rounded-2xl bg-white p-6 shadow-2xl space-y-4"
          >
            <div className="flex items-center gap-2">
              <div
                className={`flex h-9 w-9 items-center justify-center rounded-xl ${
                  resetModal.mode === "restore"
                    ? "bg-emerald-100 text-[#16A34A]"
                    : "bg-red-100 text-[#DC2626]"
                }`}
              >
                <Lock className="h-5 w-5" />
              </div>
              <div>
                <h3 className="font-[family-name:var(--font-outfit)] text-base font-extrabold text-[#0F172A]">
                  {resetModal.mode === "reset"
                    ? `Confirm Reset Month (${resetModal.monthLabel})`
                    : resetModal.mode === "restore"
                    ? `Restore History from Bin (${resetModal.monthLabel})`
                    : `Permanently Delete Bin (${resetModal.monthLabel})`}
                </h3>
                <p className="text-[11px] text-slate-500">Admin password verification required</p>
              </div>
            </div>

            <p className="rounded-lg border border-slate-200 bg-[#F8FAFC] p-3 text-xs text-slate-700">
              {resetModal.mode === "reset"
                ? "This will set all store and billing stock to 0 and move all order, payment, bill, wastage, movement, and shipment history into the Monthly Bin for restoration later."
                : resetModal.mode === "restore"
                ? "This will restore the snapshotted stock quantities, orders, payments, bills, wastage, and shipment records from this month's bin back into the active database."
                : "This permanently removes the archived bin backup and cannot be undone."}
            </p>

            {resetActionError && (
              <div className="rounded-lg border border-red-200 bg-red-50 px-3 py-2 text-xs font-bold text-[#DC2626]">
                {resetActionError}
              </div>
            )}

            <div>
              <label className="mb-1 block text-xs font-bold text-slate-700">
                Enter Admin Password *
              </label>
              <PasswordInput
                required
                autoFocus
                value={resetPasswordInput}
                onChange={(e) => setResetPasswordInput(e.target.value)}
                placeholder="Enter your administrator password"
                className="w-full rounded-lg border border-slate-300 px-3 py-2 text-xs font-semibold outline-none focus:border-[#0F172A]"
              />
            </div>

            <div className="flex justify-end gap-2 pt-1">
              <button
                type="button"
                disabled={resetSubmitting}
                onClick={() => {
                  setResetModal(null);
                  setResetPasswordInput("");
                  setResetActionError("");
                }}
                className="rounded-lg border border-slate-300 px-4 py-2 text-xs font-bold text-slate-700 hover:bg-slate-50"
              >
                Cancel
              </button>
              <button
                type="submit"
                disabled={resetSubmitting}
                className={`rounded-lg px-4 py-2 text-xs font-extrabold text-white disabled:opacity-50 ${
                  resetModal.mode === "restore"
                    ? "bg-[#16A34A] hover:bg-[#15803D]"
                    : "bg-[#DC2626] hover:bg-red-700"
                }`}
              >
                {resetSubmitting
                  ? "Verifying..."
                  : resetModal.mode === "reset"
                  ? "Verify & Reset Month"
                  : resetModal.mode === "restore"
                  ? "Verify & Restore Bin"
                  : "Verify & Delete Archive"}
              </button>
            </div>
          </form>
        </div>
      )}

      {notifyModalOpen && (
        <div className="no-print fixed inset-0 z-50 flex items-center justify-center bg-black/60 p-4 backdrop-blur-[1px]">
          <form
            onSubmit={handleSendCustomerBroadcast}
            className="max-h-[92vh] w-full max-w-2xl overflow-y-auto rounded-2xl border border-slate-200 bg-white p-6 shadow-2xl space-y-4"
          >
            <div className="flex items-start justify-between gap-3 border-b border-slate-100 pb-3">
              <div className="flex items-center gap-2.5">
                <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-blue-50 text-[#1E3A8A]">
                  <Megaphone className="h-5 w-5" />
                </div>
                <div>
                  <h3 className="font-[family-name:var(--font-outfit)] text-base font-extrabold text-[#0F172A]">
                    Notify Customers — New Stocks, Offers &amp; Sale
                  </h3>
                  <p className="text-[11px] text-slate-500">
                    {notifyStats
                      ? `Reachable Audience: ${notifyStats.phoneCount} WhatsApp number(s) · ${notifyStats.emailCount} Email address(es)`
                      : "Loading registered & previous customer contacts..."}
                  </p>
                </div>
              </div>
              <button
                type="button"
                onClick={() => setNotifyModalOpen(false)}
                aria-label="Close notify modal"
                className="rounded-lg p-1.5 text-slate-500 hover:bg-slate-100"
              >
                <X className="h-5 w-5" />
              </button>
            </div>

            <div className="space-y-2">
              <label className="block text-xs font-bold text-slate-700">Campaign Type &amp; Template</label>
              <div className="grid grid-cols-3 gap-2 text-xs">
                {(
                  [
                    { id: "new_stock", label: "New Stock Arrived" },
                    { id: "offer", label: "Special Offers" },
                    { id: "sale", label: "Flash Sale" },
                  ] as const
                ).map((tab) => (
                  <button
                    key={tab.id}
                    type="button"
                    onClick={() => applyBroadcastPreset(tab.id)}
                    className={`rounded-lg border px-3 py-2 font-bold transition ${
                      notifyCategory === tab.id
                        ? "border-[#0F172A] bg-[#0F172A] text-white"
                        : "border-slate-200 bg-[#F8FAFC] text-slate-700 hover:bg-slate-100"
                    }`}
                  >
                    {tab.label}
                  </button>
                ))}
              </div>
            </div>

            <div>
              <label className="mb-1 block text-xs font-bold text-slate-700">Headline / Subject *</label>
              <input
                type="text"
                required
                value={notifyTitle}
                onChange={(e) => setNotifyTitle(e.target.value)}
                placeholder="e.g. Fresh Albino Guppy & Shrimp Stock Arrived!"
                className="w-full rounded-lg border border-slate-300 px-3 py-2 text-xs font-semibold outline-none focus:border-[#0F172A]"
              />
            </div>

            <div>
              <label className="mb-1 block text-xs font-bold text-slate-700">Announcement Message *</label>
              <textarea
                rows={4}
                required
                value={notifyMessage}
                onChange={(e) => setNotifyMessage(e.target.value)}
                placeholder="Write details about new stock varieties, offer discounts, or coupon codes..."
                className="w-full rounded-lg border border-slate-300 px-3 py-2 text-xs outline-none focus:border-[#0F172A]"
              />
            </div>

            <div className="flex flex-wrap gap-4 rounded-xl border border-slate-200 bg-[#F8FAFC] p-3 text-xs">
              <label className="inline-flex cursor-pointer items-center gap-2 font-bold text-[#0F172A]">
                <input
                  type="checkbox"
                  checked={notifySendWhatsApp}
                  onChange={(e) => setNotifySendWhatsApp(e.target.checked)}
                  className="h-4 w-4 accent-[#16A34A]"
                />
                <MessageCircle className="h-4 w-4 text-[#16A34A]" />
                Send via WhatsApp ({notifyStats?.phoneCount ?? 0})
              </label>
              <label className="inline-flex cursor-pointer items-center gap-2 font-bold text-[#0F172A]">
                <input
                  type="checkbox"
                  checked={notifySendEmail}
                  onChange={(e) => setNotifySendEmail(e.target.checked)}
                  className="h-4 w-4 accent-[#1E3A8A]"
                />
                <Mail className="h-4 w-4 text-[#1E3A8A]" />
                Send via Email ({notifyStats?.emailCount ?? 0})
              </label>
            </div>

            {notifyError && (
              <div className="rounded-lg border border-red-200 bg-red-50 p-3 text-xs font-bold text-[#DC2626]">
                {notifyError}
              </div>
            )}

            {notifyResult && (
              <div className="space-y-3 rounded-xl border border-slate-200 bg-[#F5F7FA] p-4 text-xs">
                <div className="font-extrabold text-[#0F172A]">Notification Dispatch Summary</div>
                <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
                  {notifyResult.whatsappTargetCount > 0 && (
                    <div className="rounded-lg border border-slate-200 bg-white p-2.5">
                      <div className="font-bold text-[#16A34A]">
                        WhatsApp: {notifyResult.whatsappSent}/{notifyResult.whatsappTargetCount} sent
                      </div>
                      {!notifyResult.whatsappConfigured && (
                        <div className="text-[11px] text-amber-700">
                          Meta Cloud API not configured — use 1-click WhatsApp links below.
                        </div>
                      )}
                    </div>
                  )}
                  {notifyResult.emailTargetCount > 0 && (
                    <div className="rounded-lg border border-slate-200 bg-white p-2.5">
                      <div className="font-bold text-[#1E3A8A]">
                        Email: {notifyResult.emailSent}/{notifyResult.emailTargetCount} sent
                      </div>
                      {!notifyResult.emailConfigured && (
                        <div className="text-[11px] text-[#DC2626]">
                          SMTP unconfigured — add Gmail App Password in Settings.
                        </div>
                      )}
                    </div>
                  )}
                </div>

                {notifyResult.waMeLinks.length > 0 && !notifyResult.whatsappConfigured && (
                  <div className="space-y-1.5">
                    <div className="text-[11px] font-bold text-slate-600">
                      Quick Send via WhatsApp Web ({notifyResult.waMeLinks.length} customer(s)):
                    </div>
                    <div className="max-h-36 space-y-1 overflow-y-auto pr-1">
                      {notifyResult.waMeLinks.map((lnk) => (
                        <div
                          key={lnk.phone}
                          className="flex items-center justify-between rounded border border-slate-200 bg-white px-2.5 py-1.5 text-[11px]"
                        >
                          <span className="font-semibold text-[#0F172A]">
                            {lnk.name} ({lnk.phone})
                          </span>
                          <a
                            href={lnk.waMeUrl}
                            target="_blank"
                            rel="noopener noreferrer"
                            className="inline-flex items-center gap-1 rounded bg-[#16A34A] px-2.5 py-1 font-bold text-white hover:bg-[#15803D]"
                          >
                            Send <ArrowUpRight className="h-3 w-3" />
                          </a>
                        </div>
                      ))}
                    </div>
                  </div>
                )}
              </div>
            )}

            <div className="flex justify-end gap-2 pt-1">
              <button
                type="button"
                onClick={() => setNotifyModalOpen(false)}
                className="rounded-lg border border-slate-300 px-4 py-2 text-xs font-bold text-slate-700 hover:bg-slate-50"
              >
                Close
              </button>
              <button
                type="submit"
                disabled={notifySubmitting}
                className="inline-flex items-center gap-1.5 rounded-lg bg-[#111111] px-5 py-2 text-xs font-extrabold text-white hover:bg-[#1E3A8A] disabled:opacity-50"
              >
                <Megaphone className="h-3.5 w-3.5" />
                {notifySubmitting ? "Sending Notifications..." : "Send Notification Now"}
              </button>
            </div>
          </form>
        </div>
      )}

      {/* Register Customer Modal */}
      {regCustModalOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/55 p-4">
          <form
            onSubmit={handleRegisterCustomer}
            className="w-full max-w-lg max-h-[90vh] overflow-y-auto rounded-2xl bg-white p-6 shadow-2xl space-y-4"
          >
            <div className="flex items-start justify-between gap-3">
              <div className="flex items-center gap-2.5">
                <div className="flex h-9 w-9 items-center justify-center rounded-xl bg-blue-50 text-[#1E3A8A]">
                  <UserPlus className="h-5 w-5" />
                </div>
                <div>
                  <h3 className="font-[family-name:var(--font-outfit)] text-base font-extrabold text-[#0F172A]">
                    Register New Customer
                  </h3>
                  <p className="text-[11px] text-slate-500">
                    Add a customer to MBO CRM &amp; optionally enable their storefront login.
                  </p>
                </div>
              </div>
              <button
                type="button"
                onClick={() => setRegCustModalOpen(false)}
                className="rounded-lg p-1 text-slate-400 hover:bg-slate-100 hover:text-slate-600"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            <div className="grid grid-cols-1 gap-3 text-xs sm:grid-cols-2">
              <div className="sm:col-span-2">
                <label className="mb-1 block font-bold text-slate-700">Full Name *</label>
                <input
                  type="text"
                  required
                  value={regCustName}
                  onChange={(e) => setRegCustName(e.target.value)}
                  placeholder="e.g. Anirban Chatterjee"
                  className="w-full rounded-lg border border-slate-300 px-3 py-2 text-xs font-semibold outline-none focus:border-[#1E3A8A]"
                />
              </div>
              <div>
                <label className="mb-1 block font-bold text-slate-700">Email Address *</label>
                <input
                  type="email"
                  required
                  value={regCustEmail}
                  onChange={(e) => setRegCustEmail(e.target.value)}
                  placeholder="customer@example.com"
                  className="w-full rounded-lg border border-slate-300 px-3 py-2 text-xs outline-none focus:border-[#1E3A8A]"
                />
              </div>
              <div>
                <label className="mb-1 block font-bold text-slate-700">Phone Number *</label>
                <input
                  type="tel"
                  required
                  value={regCustPhone}
                  onChange={(e) => setRegCustPhone(e.target.value)}
                  placeholder="10-digit mobile number"
                  className="w-full rounded-lg border border-slate-300 px-3 py-2 text-xs outline-none focus:border-[#1E3A8A]"
                />
              </div>
              <div>
                <label className="mb-1 block font-bold text-slate-700">WhatsApp (optional)</label>
                <input
                  type="tel"
                  value={regCustWhatsapp}
                  onChange={(e) => setRegCustWhatsapp(e.target.value)}
                  placeholder="Same as phone if blank"
                  className="w-full rounded-lg border border-slate-300 px-3 py-2 text-xs outline-none focus:border-[#1E3A8A]"
                />
              </div>
              <div>
                <label className="mb-1 block font-bold text-slate-700">PIN Code</label>
                <input
                  type="text"
                  value={regCustPinCode}
                  onChange={(e) => setRegCustPinCode(e.target.value)}
                  placeholder="e.g. 743145"
                  className="w-full rounded-lg border border-slate-300 px-3 py-2 text-xs outline-none focus:border-[#1E3A8A]"
                />
              </div>
              <div className="sm:col-span-2">
                <label className="mb-1 block font-bold text-slate-700">Street Address</label>
                <input
                  type="text"
                  value={regCustAddress}
                  onChange={(e) => setRegCustAddress(e.target.value)}
                  placeholder="House / Street / Landmark"
                  className="w-full rounded-lg border border-slate-300 px-3 py-2 text-xs outline-none focus:border-[#1E3A8A]"
                />
              </div>
              <div>
                <label className="mb-1 block font-bold text-slate-700">City / Town</label>
                <input
                  type="text"
                  value={regCustCity}
                  onChange={(e) => setRegCustCity(e.target.value)}
                  placeholder="e.g. Kanchrapara"
                  className="w-full rounded-lg border border-slate-300 px-3 py-2 text-xs outline-none focus:border-[#1E3A8A]"
                />
              </div>
              <div>
                <label className="mb-1 block font-bold text-slate-700">State</label>
                <input
                  type="text"
                  value={regCustState}
                  onChange={(e) => setRegCustState(e.target.value)}
                  placeholder="West Bengal"
                  className="w-full rounded-lg border border-slate-300 px-3 py-2 text-xs outline-none focus:border-[#1E3A8A]"
                />
              </div>
              <div className="sm:col-span-2">
                <label className="mb-1 block font-bold text-slate-700">
                  Storefront Login Password (optional)
                </label>
                <PasswordInput
                  value={regCustPassword}
                  onChange={(e) => setRegCustPassword(e.target.value)}
                  minLength={6}
                  placeholder="Leave blank for directory only, or min 6 chars for /my-account login"
                  className="w-full rounded-lg border border-slate-300 px-3 py-2 text-xs outline-none focus:border-[#1E3A8A]"
                />
              </div>
            </div>

            {regCustError && (
              <div className="rounded-lg border border-red-200 bg-red-50 p-3 text-xs font-bold text-[#DC2626]">
                {regCustError}
              </div>
            )}

            <div className="flex justify-end gap-2 pt-1">
              <button
                type="button"
                onClick={() => setRegCustModalOpen(false)}
                className="rounded-lg border border-slate-300 px-4 py-2 text-xs font-bold text-slate-700 hover:bg-slate-50"
              >
                Cancel
              </button>
              <button
                type="submit"
                disabled={regCustSubmitting}
                className="inline-flex items-center gap-1.5 rounded-lg bg-[#1E3A8A] px-4 py-2 text-xs font-extrabold text-white hover:bg-[#0F172A] disabled:opacity-50"
              >
                <UserPlus className="h-3.5 w-3.5" />
                {regCustSubmitting ? "Registering..." : "Register Customer"}
              </button>
            </div>
          </form>
        </div>
      )}

      {/* Delete Customer Confirmation Modal */}
      {confirmDeleteCust && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/55 p-4">
          <div className="w-full max-w-sm rounded-2xl bg-white p-6 shadow-2xl">
            <div className="flex items-center gap-2 text-[#DC2626]">
              <AlertTriangle className="h-5 w-5" />
              <h3 className="font-[family-name:var(--font-outfit)] text-base font-extrabold">
                Delete Customer?
              </h3>
            </div>
            <p className="mt-2 text-xs text-slate-600">
              Delete <strong>{confirmDeleteCust.name}</strong> ({confirmDeleteCust.email}) from the
              customer directory{confirmDeleteCust.hasAccount ? " and remove their storefront login account" : ""}?
              {confirmDeleteCust.orderCount > 0
                ? ` Their ${confirmDeleteCust.orderCount} historical order(s), invoices, and revenue totals will remain completely intact.`
                : ""}
            </p>
            <div className="mt-5 flex justify-end gap-2">
              <button
                type="button"
                disabled={deletingCust}
                onClick={() => setConfirmDeleteCust(null)}
                className="rounded-lg border border-slate-300 px-4 py-2 text-xs font-bold"
              >
                Cancel
              </button>
              <button
                type="button"
                disabled={deletingCust}
                onClick={handleDeleteCustomer}
                className="rounded-lg bg-[#DC2626] px-4 py-2 text-xs font-bold text-white disabled:opacity-50"
              >
                {deletingCust ? "Deleting..." : "Confirm Delete"}
              </button>
            </div>
          </div>
        </div>
      )}

      <DeliveryMapPicker
        open={storeMapModalOpen}
        onClose={() => setStoreMapModalOpen(false)}
        mode="store"
        initialCoords={{ lat: currentStoreOrigin.lat, lng: currentStoreOrigin.lng }}
        storeOrigin={currentStoreOrigin}
        onConfirmLocation={handleConfirmStoreLocation}
      />

      {/* Delete Promo Code Confirmation Modal */}
      {confirmDeleteCoupon && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/55 p-4">
          <div className="w-full max-w-sm rounded-2xl bg-white p-6 shadow-2xl">
            <div className="flex items-center gap-2 text-[#DC2626]">
              <AlertTriangle className="h-5 w-5" />
              <h3 className="font-[family-name:var(--font-outfit)] text-base font-extrabold">
                Delete Promo Code &ldquo;{confirmDeleteCoupon.code}&rdquo;?
              </h3>
            </div>
            <p className="mt-2 text-xs text-slate-600">
              Customers will no longer be able to apply this code at checkout. Past orders that used
              it keep their historical discount record.
            </p>
            <div className="mt-5 flex justify-end gap-2">
              <button
                type="button"
                onClick={() => setConfirmDeleteCoupon(null)}
                className="rounded-lg border border-slate-300 px-4 py-2 text-xs font-bold"
              >
                Cancel
              </button>
              <button
                type="button"
                onClick={handleDeleteCoupon}
                className="rounded-lg bg-[#DC2626] px-4 py-2 text-xs font-bold text-white"
              >
                Delete Promo Code
              </button>
            </div>
          </div>
        </div>
      )}

      {toast && (
        <div className="fixed bottom-5 left-1/2 z-50 -translate-x-1/2 rounded-full bg-[#0F172A] px-5 py-2.5 text-xs font-bold text-white shadow-xl">
          <span className="inline-flex items-center gap-1.5">
            <CheckCircle2 className="h-4 w-4 text-[#16A34A]" /> {toast}
          </span>
        </div>
      )}
    </div>
  );
}

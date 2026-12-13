"use client";

import React, { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import { CartItem, Category, OrderRecord, Product } from "@/types/store";
import { CATEGORIES, PRODUCTS } from "@/data/catalog";
import {
  COUPON_RULES,
  type CouponRule,
  calculateChargeableShipping,
  evaluateCoupon,
} from "@/data/shipping";
import type { CheckoutPaymentMethodKey, RadiusCheckResult, StoreOriginConfig } from "@/data/delivery-radius";
import {
  STORE_ORIGIN,
  calculateHighestItemDeliveryFee,
  checkDeliveryRadius,
  checkMinDeliveryBill,
} from "@/data/delivery-radius";
import {
  WRONG_ACTION_EVENT,
  type NoticeTone,
  type WrongActionNoticePayload,
  inferNoticeTitle,
  isWrongActionMessage,
} from "@/lib/notice";

export interface UserProfile {
  name: string;
  email: string;
  phone: string;
  address: string;
  city: string;
  state: string;
  pinCode: string;
}

interface StoreContextValue {
  products: Product[];
  categories: Category[];
  cart: CartItem[];
  cartCount: number;
  cartSubtotal: number;
  cartRegularTotal: number;
  cartSavings: number;
  hasLivestockInCart: boolean;
  wishlist: string[];
  compareIds: string[];
  shippingState: string;
  shippingPin: string;
  storeOrigin: StoreOriginConfig;
  activeCoupons: CouponRule[];
  radiusCheck: RadiusCheckResult;
  minDeliveryCheck: ReturnType<typeof checkMinDeliveryBill>;
  shippingQuote: ReturnType<typeof calculateChargeableShipping> & { isManualProductCharge: boolean };
  couponCode: string;
  couponDiscount: number;
  couponMessage: string;
  orders: OrderRecord[];
  user: UserProfile | null;
  authChecked: boolean;
  isCartDrawerOpen: boolean;
  isSearchOpen: boolean;
  isExitPopupOpen: boolean;
  quickViewProduct: Product | null;
  toastMessage: string | null;
  centerNotice: WrongActionNoticePayload | null;
  hydrated: boolean;
  refreshStorefront: () => Promise<void>;
  getProduct: (id: string) => Product | undefined;
  addWholesaleInquiry: (inquiry: {
    fullName: string;
    email: string;
    mobile: string;
    buyerType: string;
    addressPin: string;
    requirements: string;
  }) => Promise<void>;
  addContactMessage: (msg: {
    name: string;
    email: string;
    phone: string;
    message: string;
  }) => Promise<void>;
  addToCart: (
    productId: string,
    quantity?: number,
    openDrawer?: boolean,
    variationId?: string
  ) => boolean;
  updateCartQty: (productId: string, quantity: number, variationId?: string) => void;
  removeFromCart: (productId: string, variationId?: string) => void;
  clearCart: () => void;
  toggleWishlist: (productId: string) => boolean;
  isInWishlist: (productId: string) => boolean;
  toggleCompare: (productId: string) => boolean;
  isInCompare: (productId: string) => boolean;
  setShippingState: (stateName: string) => void;
  setShippingPin: (pin: string) => void;
  applyCoupon: (code: string) => { valid: boolean; message: string };
  removeCoupon: () => void;
  placeOrder: (payload: {
    customerName: string;
    email: string;
    phone: string;
    whatsapp?: string;
    address: string;
    city: string;
    state: string;
    pinCode: string;
    paymentMethod: string;
    paymentMethodKey?: CheckoutPaymentMethodKey;
    codCreditCard?: boolean;
    paymentStatus?: "Paid" | "Pending";
    paymentVerificationId?: string;
    paymentVerificationToken?: string;
    transactionRef?: string;
    payerUpiId?: string;
    orderNotes?: string;
    deliveryCoordinates?: { lat: number; lng: number };
  }) => Promise<OrderRecord>;
  syncOrdersFromServer: (emailOverride?: string) => Promise<void>;
  performCustomerOrderAction: (payload: {
    orderId: string;
    email: string;
    action: "cancel" | "confirm_delivered" | "request_refund";
    note?: string;
  }) => Promise<OrderRecord>;
  loginUser: (profile: UserProfile, wishlistFromServer?: string[]) => void;
  updateUserProfile: (profile: UserProfile) => Promise<void>;
  logoutUser: () => void;
  openCartDrawer: () => void;
  closeCartDrawer: () => void;
  openSearch: () => void;
  closeSearch: () => void;
  openExitPopup: () => void;
  closeExitPopup: () => void;
  openQuickView: (product: Product) => void;
  closeQuickView: () => void;
  showToast: (msg: string, tone?: "default" | NoticeTone) => void;
  showCenterNotice: (message: string, title?: string, tone?: NoticeTone) => void;
  dismissCenterNotice: () => void;
}

const StoreContext = createContext<StoreContextValue | undefined>(undefined);

const STORAGE_KEYS = {
  cart: "mbo_cart_v2",
  wishlist: "mbo_wishlist_v1",
  compare: "mbo_compare_v1",
  shippingState: "mbo_ship_state_v1",
  shippingPin: "mbo_ship_pin_v1",
  coupon: "mbo_coupon_v1",
  orders: "mbo_orders_v1",
  user: "mbo_user_v1",
  exitShown: "mbo_exit_shown_v1",
};

function matchesCartItem(a: CartItem, productId: string, variationId?: string) {
  return a.productId === productId && (a.variationId || undefined) === (variationId || undefined);
}

export function StoreProvider({ children }: { children: React.ReactNode }) {
  const router = useRouter();
  const [hydrated, setHydrated] = useState(false);
  const [authChecked, setAuthChecked] = useState(false);
  const [products, setProducts] = useState<Product[]>(PRODUCTS);
  const [categories, setCategories] = useState<Category[]>(CATEGORIES);
  const [cart, setCart] = useState<CartItem[]>([]);
  const [wishlist, setWishlist] = useState<string[]>([]);
  const [compareIds, setCompareIds] = useState<string[]>([]);
  const [shippingState, setShippingStateState] = useState<string>("West Bengal");
  const [shippingPin, setShippingPinState] = useState<string>("743145");
  const [storeOrigin, setStoreOrigin] = useState<StoreOriginConfig>(STORE_ORIGIN);
  const [activeCoupons, setActiveCoupons] = useState<CouponRule[]>(COUPON_RULES);
  const [couponCode, setCouponCode] = useState<string>("");
  const [orders, setOrders] = useState<OrderRecord[]>([]);
  const [user, setUser] = useState<UserProfile | null>(null);
  const userRef = useRef<UserProfile | null>(null);
  userRef.current = user;

  const [isCartDrawerOpen, setIsCartDrawerOpen] = useState(false);
  const [isSearchOpen, setIsSearchOpen] = useState(false);
  const [isExitPopupOpen, setIsExitPopupOpen] = useState(false);
  const [quickViewProduct, setQuickViewProduct] = useState<Product | null>(null);
  const [toastMessage, setToastMessage] = useState<string | null>(null);
  const [centerNotice, setCenterNotice] = useState<WrongActionNoticePayload | null>(null);
  const lastInvalidNoticeAt = useRef<number>(0);

  const dismissCenterNotice = useCallback(() => {
    setCenterNotice(null);
  }, []);

  const showCenterNotice = useCallback(
    (message: string, title?: string, tone: NoticeTone = "error") => {
      const clean = message.trim();
      if (!clean) return;
      setCenterNotice({
        title: title || inferNoticeTitle(clean),
        message: clean,
        tone,
      });
    },
    []
  );

  const showToast = useCallback(
    (msg: string, tone?: "default" | NoticeTone) => {
      if (tone === "error" || tone === "warning" || (!tone && isWrongActionMessage(msg))) {
        showCenterNotice(msg, undefined, tone === "warning" ? "warning" : "error");
        return;
      }
      setToastMessage(msg);
    },
    [showCenterNotice]
  );

  useEffect(() => {
    if (!toastMessage) return;
    const t = setTimeout(() => setToastMessage(null), 3200);
    return () => clearTimeout(t);
  }, [toastMessage]);

  useEffect(() => {
    if (typeof window === "undefined") return;
    const handleNoticeEvent = (event: Event) => {
      const detail = (event as CustomEvent<WrongActionNoticePayload>).detail;
      if (!detail?.message) return;
      setCenterNotice({
        title: detail.title || inferNoticeTitle(detail.message),
        message: detail.message,
        tone: detail.tone || "error",
      });
    };
    const handleInvalidEvent = (event: Event) => {
      const now = Date.now();
      if (now - lastInvalidNoticeAt.current < 250) return;
      const target = event.target;
      if (
        !(target instanceof HTMLInputElement) &&
        !(target instanceof HTMLTextAreaElement) &&
        !(target instanceof HTMLSelectElement)
      ) {
        return;
      }
      lastInvalidNoticeAt.current = now;
      const labelText =
        target
          .closest("div")
          ?.querySelector("label")
          ?.textContent?.replace(/\*/g, "")
          .trim() ||
        target.getAttribute("aria-label") ||
        ("placeholder" in target ? target.placeholder : "") ||
        "Required field";
      const validationMsg = target.validationMessage || "Please enter a valid value.";
      setCenterNotice({
        title: "Please Check Your Input",
        message: `${labelText}: ${validationMsg}`,
        tone: "warning",
      });
    };

    window.addEventListener(WRONG_ACTION_EVENT, handleNoticeEvent);
    window.addEventListener("invalid", handleInvalidEvent, true);
    return () => {
      window.removeEventListener(WRONG_ACTION_EVENT, handleNoticeEvent);
      window.removeEventListener("invalid", handleInvalidEvent, true);
    };
  }, []);

  const refreshStorefront = useCallback(async () => {
    try {
      const res = await fetch("/api/storefront/products", { cache: "no-store" });
      if (!res.ok) return;
      const data = (await res.json()) as {
        products?: Product[];
        categories?: Category[];
        storeLocation?: StoreOriginConfig;
        coupons?: CouponRule[];
      };
      if (Array.isArray(data.products)) setProducts(data.products);
      if (Array.isArray(data.categories)) setCategories(data.categories);
      if (data.storeLocation && Number.isFinite(data.storeLocation.lat) && Number.isFinite(data.storeLocation.lng)) {
        setStoreOrigin(data.storeLocation);
      }
      if (Array.isArray(data.coupons)) {
        setActiveCoupons(data.coupons);
      }
    } catch {
      // Keep fallback data on transient fetch issue
    }
  }, []);

  useEffect(() => {
    refreshStorefront();
  }, [refreshStorefront]);

  useEffect(() => {
    setHydrated(true);

    // Authoritative session check against HTTP-only customer session cookie
    fetch("/api/account/session", { cache: "no-store" })
      .then((res) => (res.ok ? res.json() : null))
      .then((data: { authenticated?: boolean; account?: UserProfile & { wishlist?: string[] } } | null) => {
        if (data?.authenticated && data.account) {
          setUser({
            name: data.account.name,
            email: data.account.email,
            phone: data.account.phone,
            address: data.account.address,
            city: data.account.city,
            state: data.account.state,
            pinCode: data.account.pinCode,
          });
          if (Array.isArray(data.account.wishlist)) {
            setWishlist(data.account.wishlist);
          }
          try {
            const savedCart = localStorage.getItem(STORAGE_KEYS.cart);
            if (savedCart) setCart(JSON.parse(savedCart));

            const savedCompare = localStorage.getItem(STORAGE_KEYS.compare);
            if (savedCompare) setCompareIds(JSON.parse(savedCompare));

            const savedState = localStorage.getItem(STORAGE_KEYS.shippingState);
            if (savedState) setShippingStateState(savedState);

            const savedPin = localStorage.getItem(STORAGE_KEYS.shippingPin);
            if (savedPin) setShippingPinState(savedPin);

            const savedCoupon = localStorage.getItem(STORAGE_KEYS.coupon);
            if (savedCoupon) setCouponCode(savedCoupon);
          } catch {
            // Ignore storage errors
          }
        } else {
          setUser(null);
          setCart([]);
          setWishlist([]);
          setCompareIds([]);
          setOrders([]);
          try {
            localStorage.removeItem(STORAGE_KEYS.user);
            localStorage.removeItem(STORAGE_KEYS.orders);
            localStorage.removeItem(STORAGE_KEYS.wishlist);
          } catch {}
        }
      })
      .catch(() => {
        setUser(null);
      })
      .finally(() => {
        setAuthChecked(true);
      });
  }, []);

  useEffect(() => {
    if (!hydrated || !authChecked) return;
    try {
      if (user) {
        localStorage.setItem(STORAGE_KEYS.cart, JSON.stringify(cart));
        localStorage.setItem(STORAGE_KEYS.wishlist, JSON.stringify(wishlist));
        localStorage.setItem(STORAGE_KEYS.compare, JSON.stringify(compareIds));
        localStorage.setItem(STORAGE_KEYS.shippingState, shippingState);
        localStorage.setItem(STORAGE_KEYS.shippingPin, shippingPin);
        localStorage.setItem(STORAGE_KEYS.coupon, couponCode);
        localStorage.setItem(STORAGE_KEYS.orders, JSON.stringify(orders));
        localStorage.setItem(STORAGE_KEYS.user, JSON.stringify(user));
      } else {
        localStorage.removeItem(STORAGE_KEYS.user);
      }
    } catch {
      // Ignore storage errors
    }
  }, [hydrated, authChecked, cart, wishlist, compareIds, shippingState, shippingPin, couponCode, orders, user]);

  useEffect(() => {
    if (!hydrated) return;
    const handleMouseLeave = (e: MouseEvent) => {
      if (e.clientY <= 8) {
        const alreadyShown = sessionStorage.getItem(STORAGE_KEYS.exitShown);
        if (!alreadyShown) {
          sessionStorage.setItem(STORAGE_KEYS.exitShown, "1");
          setIsExitPopupOpen(true);
        }
      }
    };
    document.addEventListener("mouseleave", handleMouseLeave);
    return () => document.removeEventListener("mouseleave", handleMouseLeave);
  }, [hydrated]);

  const getProduct = useCallback(
    (id: string) => products.find((p) => p.id === id),
    [products]
  );

  const addWholesaleInquiry = useCallback(
    async (inquiry: {
      fullName: string;
      email: string;
      mobile: string;
      buyerType: string;
      addressPin: string;
      requirements: string;
    }) => {
      const res = await fetch("/api/inquiries", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ type: "wholesale", ...inquiry }),
      });
      if (!res.ok) {
        throw new Error("Could not submit wholesale inquiry");
      }
    },
    []
  );

  const addContactMessage = useCallback(
    async (msg: { name: string; email: string; phone: string; message: string }) => {
      const res = await fetch("/api/inquiries", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ type: "contact", ...msg }),
      });
      if (!res.ok) {
        throw new Error("Could not send message");
      }
    },
    []
  );

  const requireCustomerAuth = useCallback(
    (actionLabel: string): boolean => {
      if (userRef.current) return true;
      setQuickViewProduct(null);
      setIsCartDrawerOpen(false);
      setIsExitPopupOpen(false);
      showToast(`Please sign in first to ${actionLabel}.`);
      const nextUrl =
        typeof window !== "undefined"
          ? `${window.location.pathname}${window.location.search}`
          : "/";
      router.push(`/my-account?next=${encodeURIComponent(nextUrl)}`);
      return false;
    },
    [router, showToast]
  );

  const addToCart = useCallback(
    (productId: string, quantity = 1, openDrawer = true, variationId?: string): boolean => {
      if (!requireCustomerAuth("add items to cart")) return false;
      const product = getProduct(productId);
      if (!product || product.stock <= 0) {
        showToast("Sorry, this item is currently sold out.");
        return false;
      }

      const vars = product.variations || [];
      let chosenVar = variationId ? vars.find((v) => v.id === variationId) : undefined;
      if (!chosenVar && vars.length > 0) {
        chosenVar = vars.find((v) => v.stock > 0) || vars[0];
      }

      const availStock = chosenVar ? chosenVar.stock : product.stock;
      if (availStock <= 0) {
        showToast("Selected size is currently out of stock.");
        return false;
      }

      setCart((prev) => {
        const existing = prev.find((i) => matchesCartItem(i, productId, chosenVar?.id));
        if (existing) {
          const nextQty = Math.min(availStock, existing.quantity + quantity);
          return prev.map((i) =>
            matchesCartItem(i, productId, chosenVar?.id) ? { ...i, quantity: nextQty } : i
          );
        }
        return [
          ...prev,
          {
            productId,
            variationId: chosenVar?.id,
            variationLabel: chosenVar?.label,
            quantity: Math.min(availStock, quantity),
          },
        ];
      });
      showToast(
        `Added "${product.name}"${chosenVar ? ` (${chosenVar.label})` : ""} to your cart`
      );
      if (openDrawer) setIsCartDrawerOpen(true);
      return true;
    },
    [getProduct, requireCustomerAuth, showToast]
  );

  const updateCartQty = useCallback(
    (productId: string, quantity: number, variationId?: string) => {
      if (!requireCustomerAuth("update your cart")) return;
      const product = getProduct(productId);
      const chosenVar = variationId
        ? product?.variations?.find((v) => v.id === variationId)
        : undefined;
      const maxStock = chosenVar ? chosenVar.stock : product ? product.stock : 99;

      if (quantity <= 0) {
        setCart((prev) => prev.filter((i) => !matchesCartItem(i, productId, variationId)));
        return;
      }
      setCart((prev) =>
        prev.map((i) =>
          matchesCartItem(i, productId, variationId)
            ? { ...i, quantity: Math.min(maxStock, quantity) }
            : i
        )
      );
    },
    [getProduct, requireCustomerAuth]
  );

  const removeFromCart = useCallback(
    (productId: string, variationId?: string) => {
      if (!requireCustomerAuth("modify your cart")) return;
      setCart((prev) => prev.filter((i) => !matchesCartItem(i, productId, variationId)));
    },
    [requireCustomerAuth]
  );

  const clearCart = useCallback(() => {
    setCart([]);
    setCouponCode("");
  }, []);

  const toggleWishlist = useCallback(
    (productId: string): boolean => {
      if (!requireCustomerAuth("save items to wishlist")) return false;
      setWishlist((prev) => {
        const exists = prev.includes(productId);
        const next = exists ? prev.filter((id) => id !== productId) : [...prev, productId];
        showToast(exists ? "Removed from Wishlist" : "Saved to Wishlist");
        fetch("/api/account/profile", {
          method: "PUT",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ wishlist: next }),
        }).catch(() => {});
        return next;
      });
      return true;
    },
    [requireCustomerAuth, showToast]
  );

  const isInWishlist = useCallback((productId: string) => wishlist.includes(productId), [wishlist]);

  const toggleCompare = useCallback(
    (productId: string): boolean => {
      if (!requireCustomerAuth("compare products")) return false;
      setCompareIds((prev) => {
        const exists = prev.includes(productId);
        if (exists) {
          showToast("Removed from Compare");
          return prev.filter((id) => id !== productId);
        }
        if (prev.length >= 4) {
          showToast("Compare supports up to 4 items. Replace one first.");
          return prev;
        }
        showToast("Added to Compare");
        return [...prev, productId];
      });
      return true;
    },
    [requireCustomerAuth, showToast]
  );

  const isInCompare = useCallback((productId: string) => compareIds.includes(productId), [compareIds]);

  const setShippingState = useCallback((stateName: string) => {
    setShippingStateState(stateName);
  }, []);

  const setShippingPin = useCallback((pin: string) => {
    setShippingPinState(pin);
  }, []);

  const cartStats = useMemo(() => {
    let count = 0;
    let subtotal = 0;
    let regularTotal = 0;
    let hasLivestock = false;
    for (const item of cart) {
      const p = products.find((prod) => prod.id === item.productId);
      if (!p) continue;
      const v = item.variationId ? p.variations?.find((vr) => vr.id === item.variationId) : undefined;
      const unitSale = v ? v.sellingPrice : p.salePrice;
      const unitReg = v ? v.regularPrice : p.regularPrice;
      count += item.quantity;
      subtotal += unitSale * item.quantity;
      regularTotal += unitReg * item.quantity;
      if (p.isLiveStock) hasLivestock = true;
    }
    return {
      count,
      subtotal,
      regularTotal,
      savings: Math.max(0, regularTotal - subtotal),
      hasLivestock,
    };
  }, [cart, products]);

  const radiusCheck = useMemo(
    () =>
      checkDeliveryRadius(
        shippingPin,
        storeOrigin.maxRadiusKm,
        undefined,
        cartStats.subtotal,
        storeOrigin
      ),
    [shippingPin, cartStats.subtotal, storeOrigin]
  );
  const minDeliveryCheck = useMemo(() => checkMinDeliveryBill(cartStats.subtotal), [cartStats.subtotal]);

  const shippingQuote = useMemo(() => {
    const itemCharges = cart.map((item) => {
      const p = products.find((prod) => prod.id === item.productId);
      return p?.deliveryCharge ?? null;
    });
    const base = calculateChargeableShipping(shippingState, shippingPin, cartStats.subtotal);
    const zoneFallback = radiusCheck.eligible ? radiusCheck.baseCharge : base.fee;
    const { fee: highestFee, hasManualCharge } = calculateHighestItemDeliveryFee(
      itemCharges,
      zoneFallback
    );

    if (hasManualCharge) {
      return {
        ...base,
        fee: highestFee,
        zone: radiusCheck.eligible
          ? `Highest Item Delivery (${radiusCheck.areaLabel || "30 km Local"})`
          : "Highest Product Delivery Charge",
        estimatedDays: "Same / Next Day (Within 30 km)",
        isManualProductCharge: true,
      };
    }
    return {
      ...base,
      fee: highestFee,
      zone: radiusCheck.eligible
        ? `${radiusCheck.areaLabel} (${radiusCheck.distanceKm} km)`
        : "Outside 30 km Radius",
      estimatedDays: radiusCheck.eligible ? "Same / Next Day Local Dispatch" : "Not Eligible",
      isManualProductCharge: false,
    };
  }, [cart, products, shippingState, shippingPin, cartStats.subtotal, radiusCheck]);

  const couponEval = useMemo(() => {
    if (!couponCode) return { valid: false, discount: 0, message: "" };
    return evaluateCoupon(couponCode, cartStats.subtotal, activeCoupons);
  }, [couponCode, cartStats.subtotal, activeCoupons]);

  const applyCoupon = useCallback(
    (code: string) => {
      const res = evaluateCoupon(code, cartStats.subtotal, activeCoupons);
      if (res.valid && res.normalizedCode) {
        setCouponCode(res.normalizedCode);
        showToast(res.message);
      } else {
        showCenterNotice(res.message, "Coupon Not Applied", "error");
      }
      return { valid: res.valid, message: res.message };
    },
    [cartStats.subtotal, activeCoupons, showCenterNotice, showToast]
  );

  const removeCoupon = useCallback(() => {
    setCouponCode("");
    showToast("Coupon removed");
  }, [showToast]);

  const placeOrder = useCallback(
    async (payload: {
      customerName: string;
      email: string;
      phone: string;
      whatsapp?: string;
      address: string;
      city: string;
      state: string;
      pinCode: string;
      paymentMethod: string;
      paymentMethodKey?: CheckoutPaymentMethodKey;
      codCreditCard?: boolean;
      paymentStatus?: "Paid" | "Pending";
      paymentVerificationId?: string;
      paymentVerificationToken?: string;
      transactionRef?: string;
      payerUpiId?: string;
      orderNotes?: string;
      deliveryCoordinates?: { lat: number; lng: number };
    }) => {
      const res = await fetch("/api/orders", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          ...payload,
          items: cart.map((c) => ({
            productId: c.productId,
            variationId: c.variationId,
            quantity: c.quantity,
          })),
          couponCode: couponCode || undefined,
          paymentStatus: payload.paymentStatus || "Paid",
        }),
      });

      const data = (await res.json()) as { order?: OrderRecord; error?: string };
      if (!res.ok || !data.order) {
        throw new Error(data.error || "Order placement failed.");
      }

      setOrders((prev) => [data.order!, ...prev]);
      setCart([]);
      setCouponCode("");
      await refreshStorefront();
      return data.order;
    },
    [cart, couponCode, refreshStorefront]
  );

  const syncOrdersFromServer = useCallback(async () => {
    if (!userRef.current) {
      setOrders([]);
      return;
    }
    try {
      const res = await fetch("/api/orders/sync", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({}),
      });
      if (!res.ok) return;
      const data = (await res.json()) as { orders?: OrderRecord[] };
      if (!Array.isArray(data.orders)) return;
      setOrders(data.orders.sort((a, b) => b.createdAt.localeCompare(a.createdAt)));
    } catch {
      // Ignore transient network errors during background sync
    }
  }, []);

  useEffect(() => {
    if (!hydrated || !authChecked || !user) return;
    syncOrdersFromServer();
  }, [hydrated, authChecked, user, syncOrdersFromServer]);

  const performCustomerOrderAction = useCallback(
    async (payload: {
      orderId: string;
      email: string;
      action: "cancel" | "confirm_delivered" | "request_refund";
      note?: string;
    }) => {
      const res = await fetch("/api/orders/action", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(payload),
      });
      const data = (await res.json()) as { order?: OrderRecord; error?: string };
      if (!res.ok || !data.order) {
        throw new Error(data.error || "Could not update order.");
      }
      setOrders((prev) => {
        const idx = prev.findIndex(
          (o) => o.orderId.toLowerCase() === data.order!.orderId.toLowerCase()
        );
        if (idx === -1) return [data.order!, ...prev];
        const copy = [...prev];
        copy[idx] = data.order!;
        return copy;
      });
      await refreshStorefront();
      showToast(`Order #${data.order.orderId} updated: ${data.order.status}`);
      return data.order;
    },
    [refreshStorefront, showToast]
  );

  const loginUser = useCallback(
    (profile: UserProfile, wishlistFromServer?: string[]) => {
      userRef.current = profile;
      setUser(profile);
      if (Array.isArray(wishlistFromServer)) {
        setWishlist(wishlistFromServer);
      }
      syncOrdersFromServer();
      showToast(`Welcome back, ${profile.name}!`);
    },
    [showToast, syncOrdersFromServer]
  );

  const updateUserProfile = useCallback(
    async (profile: UserProfile) => {
      const res = await fetch("/api/account/profile", {
        method: "PUT",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(profile),
      });
      const json = (await res.json()) as { account?: UserProfile; error?: string };
      if (!res.ok || !json.account) {
        throw new Error(json.error || "Could not save profile.");
      }
      setUser({
        name: json.account.name,
        email: json.account.email,
        phone: json.account.phone,
        address: json.account.address,
        city: json.account.city,
        state: json.account.state,
        pinCode: json.account.pinCode,
      });
      showToast("Account profile & shipping address saved!");
    },
    [showToast]
  );

  const logoutUser = useCallback(() => {
    userRef.current = null;
    setUser(null);
    setCart([]);
    setWishlist([]);
    setCompareIds([]);
    setOrders([]);
    setCouponCode("");
    setIsCartDrawerOpen(false);
    try {
      localStorage.removeItem(STORAGE_KEYS.user);
      localStorage.removeItem(STORAGE_KEYS.cart);
      localStorage.removeItem(STORAGE_KEYS.wishlist);
      localStorage.removeItem(STORAGE_KEYS.compare);
      localStorage.removeItem(STORAGE_KEYS.orders);
      localStorage.removeItem(STORAGE_KEYS.coupon);
    } catch {}
    fetch("/api/account/logout", { method: "POST" }).catch(() => {});
    showToast("Signed out of MBO account");
  }, [showToast]);

  const value: StoreContextValue = {
    products,
    categories,
    cart,
    cartCount: cartStats.count,
    cartSubtotal: cartStats.subtotal,
    cartRegularTotal: cartStats.regularTotal,
    cartSavings: cartStats.savings,
    hasLivestockInCart: cartStats.hasLivestock,
    wishlist,
    compareIds,
    shippingState,
    shippingPin,
    storeOrigin,
    activeCoupons,
    radiusCheck,
    minDeliveryCheck,
    shippingQuote,
    couponCode,
    couponDiscount: couponEval.valid ? couponEval.discount : 0,
    couponMessage: couponEval.message,
    orders,
    user,
    authChecked,
    isCartDrawerOpen,
    isSearchOpen,
    isExitPopupOpen,
    quickViewProduct,
    toastMessage,
    centerNotice,
    hydrated,
    refreshStorefront,
    getProduct,
    addWholesaleInquiry,
    addContactMessage,
    addToCart,
    updateCartQty,
    removeFromCart,
    clearCart,
    toggleWishlist,
    isInWishlist,
    toggleCompare,
    isInCompare,
    setShippingState,
    setShippingPin,
    applyCoupon,
    removeCoupon,
    placeOrder,
    syncOrdersFromServer,
    performCustomerOrderAction,
    loginUser,
    updateUserProfile,
    logoutUser,
    openCartDrawer: () => setIsCartDrawerOpen(true),
    closeCartDrawer: () => setIsCartDrawerOpen(false),
    openSearch: () => setIsSearchOpen(true),
    closeSearch: () => setIsSearchOpen(false),
    openExitPopup: () => setIsExitPopupOpen(true),
    closeExitPopup: () => setIsExitPopupOpen(false),
    openQuickView: (p) => setQuickViewProduct(p),
    closeQuickView: () => setQuickViewProduct(null),
    showToast,
    showCenterNotice,
    dismissCenterNotice,
  };

  return <StoreContext.Provider value={value}>{children}</StoreContext.Provider>;
}

export function useStore() {
  const ctx = useContext(StoreContext);
  if (!ctx) throw new Error("useStore must be used inside StoreProvider");
  return ctx;
}

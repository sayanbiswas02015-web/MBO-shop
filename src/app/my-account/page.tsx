"use client";

import React, { Suspense, useEffect, useState } from "react";
import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import {
  ArrowLeft,
  CheckCircle2,
  Download,
  KeyRound,
  LogOut,
  MailCheck,
  Package,
  RefreshCw,
  RotateCcw,
  User,
  XCircle,
} from "lucide-react";
import { useStore } from "@/context/StoreContext";
import PasswordInput from "@/components/PasswordInput";
import { formatINR } from "@/data/catalog";
import { downloadOrderInvoicePdf } from "@/lib/invoice-pdf";
import { showWrongActionNotice } from "@/lib/notice";
import { getInvoiceButtonLabel, getOrderStatusBadgeClass } from "@/lib/order-status";

function MyAccountContent() {
  const router = useRouter();
  const searchParams = useSearchParams();
  const rawNext = searchParams.get("next") || "";
  const safeNext =
    rawNext.startsWith("/") && !rawNext.startsWith("//") && !rawNext.startsWith("/mbo-control")
      ? rawNext
      : "";
  const modeParam = searchParams.get("mode");
  const requestedMode: "login" | "register" | "forgot" =
    modeParam === "register" ? "register" : modeParam === "forgot" ? "forgot" : "login";

  const {
    user,
    authChecked,
    loginUser,
    updateUserProfile,
    logoutUser,
    orders,
    wishlist,
    syncOrdersFromServer,
    performCustomerOrderAction,
    showToast,
  } = useStore();
  const [authMode, setAuthMode] = useState<"login" | "register" | "forgot">(requestedMode);
  const [name, setName] = useState("");
  const [email, setEmail] = useState("");
  const [phone, setPhone] = useState("");
  const [password, setPassword] = useState("");
  const [authError, setAuthError] = useState("");
  const [authErrorCode, setAuthErrorCode] = useState("");
  const [authSuccess, setAuthSuccess] = useState("");
  const [authLoading, setAuthLoading] = useState(false);

  // Forgot password (Email OTP -> Verify OTP -> New Password) state
  const [forgotStep, setForgotStep] = useState<"email" | "otp" | "password">("email");
  const [forgotEmail, setForgotEmail] = useState("");
  const [forgotMaskedEmail, setForgotMaskedEmail] = useState("");
  const [forgotOtp, setForgotOtp] = useState("");
  const [forgotResetToken, setForgotResetToken] = useState("");
  const [forgotNewPassword, setForgotNewPassword] = useState("");
  const [forgotConfirmPassword, setForgotConfirmPassword] = useState("");
  const [forgotNotice, setForgotNotice] = useState("");
  const [forgotLoading, setForgotLoading] = useState(false);

  const [editingProfile, setEditingProfile] = useState(false);
  const [profForm, setProfForm] = useState({
    name: "",
    phone: "",
    address: "",
    city: "",
    state: "West Bengal",
    pinCode: "",
  });
  const [savingProfile, setSavingProfile] = useState(false);

  const [busyOrderId, setBusyOrderId] = useState<string | null>(null);
  const [syncing, setSyncing] = useState(false);

  useEffect(() => {
    setAuthMode(requestedMode);
  }, [requestedMode]);

  useEffect(() => {
    if (authChecked && user && safeNext) {
      router.replace(safeNext);
    }
  }, [authChecked, user, safeNext, router]);

  useEffect(() => {
    if (user?.email) {
      syncOrdersFromServer();
    }
  }, [user?.email, syncOrdersFromServer]);

  const handleRefreshOrders = async () => {
    setSyncing(true);
    try {
      await syncOrdersFromServer(user?.email);
      showToast("Orders & bills synced with MBO portal");
    } finally {
      setSyncing(false);
    }
  };

  const handleCustomerAction = async (
    orderId: string,
    orderEmail: string,
    action: "cancel" | "confirm_delivered" | "request_refund"
  ) => {
    let note: string | undefined;
    if (action === "cancel") {
      const reason = window.prompt("Optional reason for cancelling this order:", "Cancelled by customer");
      if (reason === null) return;
      note = reason;
    } else if (action === "request_refund") {
      const reason = window.prompt(
        "Enter refund / DOA issue details for MBO Admin review:",
        "Requesting refund / DOA replacement"
      );
      if (reason === null || !reason.trim()) return;
      note = reason;
    }

    setBusyOrderId(orderId);
    try {
      await performCustomerOrderAction({ orderId, email: orderEmail, action, note });
    } catch (err) {
      showToast(err instanceof Error ? err.message : "Could not update order.");
    } finally {
      setBusyOrderId(null);
    }
  };

  const reportAuthError = (msg: string, title = "Account Notice") => {
    setAuthError(msg);
    showWrongActionNotice(msg, title, "error");
  };

  const handleLoginOrRegister = async (e: React.FormEvent) => {
    e.preventDefault();
    const cleanEmail = email.trim();
    const isValidEmail = /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(cleanEmail);
    setAuthError("");
    setAuthErrorCode("");
    setAuthSuccess("");

    if (!cleanEmail || !isValidEmail) {
      setAuthErrorCode("INVALID_EMAIL");
      reportAuthError("Invalid email", "Invalid Email");
      return;
    }
    if (!password) {
      reportAuthError(
        authMode === "login" ? "Incorrect password" : "Password is required.",
        "Authentication Notice"
      );
      return;
    }
    if (authMode === "register" && !name.trim()) {
      reportAuthError("Full name is required.", "Registration Notice");
      return;
    }

    setAuthLoading(true);
    try {
      const endpoint =
        authMode === "register" ? "/api/account/register" : "/api/account/login";
      const res = await fetch(endpoint, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          name: name.trim(),
          email: cleanEmail,
          phone: phone.trim(),
          password,
        }),
      });
      const data = (await res.json()) as {
        error?: string;
        code?: string;
        account?: {
          name: string;
          email: string;
          phone: string;
          address: string;
          city: string;
          state: string;
          pinCode: string;
          wishlist?: string[];
        };
      };
      if (!res.ok || !data.account) {
        setAuthErrorCode(data.code || "");
        reportAuthError(data.error || "Authentication failed.", "Authentication Notice");
        return;
      }
      loginUser(
        {
          name: data.account.name,
          email: data.account.email,
          phone: data.account.phone,
          address: data.account.address,
          city: data.account.city,
          state: data.account.state,
          pinCode: data.account.pinCode,
        },
        data.account.wishlist
      );
      setPassword("");
      if (safeNext) {
        router.replace(safeNext);
      }
    } catch {
      reportAuthError("Network error while connecting to MBO server.", "Connection Error");
    } finally {
      setAuthLoading(false);
    }
  };

  const openForgotPasswordMode = () => {
    setAuthMode("forgot");
    setForgotStep("email");
    setForgotEmail((prev) => prev || email.trim());
    setForgotMaskedEmail("");
    setForgotOtp("");
    setForgotResetToken("");
    setForgotNewPassword("");
    setForgotConfirmPassword("");
    setForgotNotice("");
    setAuthError("");
    setAuthErrorCode("");
    setAuthSuccess("");
  };

  const handleSendResetOtp = async (e?: React.FormEvent) => {
    if (e) e.preventDefault();
    if (!forgotEmail.trim()) return;
    setAuthError("");
    setForgotNotice("");
    setForgotLoading(true);
    try {
      const res = await fetch("/api/account/forgot-password", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ email: forgotEmail.trim() }),
      });
      const data = (await res.json()) as {
        error?: string;
        message?: string;
        email?: string;
        maskedEmail?: string;
      };
      if (!res.ok) {
        reportAuthError(data.error || "Could not send verification OTP.", "OTP Notice");
        return;
      }
      if (data.email) setForgotEmail(data.email);
      setForgotMaskedEmail(data.maskedEmail || forgotEmail.trim());
      setForgotStep("otp");
      setForgotNotice(
        data.message || "A 6-digit verification OTP has been sent to your registered email."
      );
      showToast("OTP sent to your registered email");
    } catch {
      reportAuthError("Network error while sending OTP email.", "OTP Notice");
    } finally {
      setForgotLoading(false);
    }
  };

  const handleVerifyResetOtp = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!forgotEmail.trim() || !forgotOtp.trim()) return;
    setAuthError("");
    setForgotNotice("");
    setForgotLoading(true);
    try {
      const res = await fetch("/api/account/verify-otp", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          email: forgotEmail.trim(),
          otp: forgotOtp.trim(),
        }),
      });
      const data = (await res.json()) as {
        error?: string;
        resetToken?: string;
        message?: string;
      };
      if (!res.ok || !data.resetToken) {
        reportAuthError(data.error || "OTP verification failed.", "OTP Verification Failed");
        return;
      }
      setForgotResetToken(data.resetToken);
      setForgotStep("password");
      setForgotNotice(data.message || "OTP verified! Please create your new password.");
    } catch {
      reportAuthError("Network error while verifying OTP.", "OTP Notice");
    } finally {
      setForgotLoading(false);
    }
  };

  const handleCreateNewPassword = async (e: React.FormEvent) => {
    e.preventDefault();
    if (forgotNewPassword.length < 6) {
      reportAuthError("New password must be at least 6 characters long.", "Password Notice");
      return;
    }
    if (forgotNewPassword !== forgotConfirmPassword) {
      reportAuthError("New password and confirm password do not match.", "Password Mismatch");
      return;
    }
    setAuthError("");
    setForgotNotice("");
    setForgotLoading(true);
    try {
      const res = await fetch("/api/account/reset-password", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          email: forgotEmail.trim(),
          resetToken: forgotResetToken,
          newPassword: forgotNewPassword,
          confirmPassword: forgotConfirmPassword,
        }),
      });
      const data = (await res.json()) as { error?: string; message?: string; email?: string };
      if (!res.ok) {
        reportAuthError(data.error || "Could not create new password.", "Password Reset Failed");
        return;
      }
      setEmail(data.email || forgotEmail.trim());
      setPassword("");
      setAuthMode("login");
      setForgotStep("email");
      setForgotOtp("");
      setForgotResetToken("");
      setForgotNewPassword("");
      setForgotConfirmPassword("");
      setAuthSuccess(data.message || "Your new password has been saved! Please sign in.");
      showToast("Password updated! Sign in with your new password.");
    } catch {
      reportAuthError("Network error while updating password.", "Password Reset Error");
    } finally {
      setForgotLoading(false);
    }
  };

  const handleSaveProfile = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!user) return;
    setSavingProfile(true);
    try {
      await updateUserProfile({
        name: profForm.name.trim() || user.name,
        email: user.email,
        phone: profForm.phone.trim(),
        address: profForm.address.trim(),
        city: profForm.city.trim(),
        state: profForm.state.trim(),
        pinCode: profForm.pinCode.trim(),
      });
      setEditingProfile(false);
    } catch (err) {
      showToast(err instanceof Error ? err.message : "Could not save profile.");
    } finally {
      setSavingProfile(false);
    }
  };

  return (
    <div className="bg-gradient-to-b from-[#F8FAFC] to-white pb-16">
      <div className="border-b border-slate-200/70 bg-gradient-to-r from-[#F0F7FF] via-[#F8FAFC] to-white">
        <div className="mx-auto max-w-[1400px] px-4 py-7">
          <h1 className="font-[family-name:var(--font-outfit)] text-2xl font-extrabold tracking-tight text-[#0F172A] sm:text-3xl">
            My Account
          </h1>
          <p className="mt-1 text-xs text-slate-600">
            Manage your MBO aquarium orders, saved Indian shipping address &amp; wishlist.
          </p>
        </div>
      </div>

      <div className="mx-auto max-w-[1400px] px-4 py-8">
        {!user ? (
          <div className="mx-auto max-w-md rounded-3xl border border-slate-200/80 bg-white p-6 shadow-xl sm:p-8">
            <div className="flex items-center justify-between gap-2">
              <div className="flex items-center gap-2 text-[#0F172A]">
                {authMode === "forgot" ? (
                  <KeyRound className="h-5 w-5" />
                ) : (
                  <User className="h-5 w-5" />
                )}
                <h2 className="font-[family-name:var(--font-outfit)] text-lg font-bold">
                  {authMode === "register"
                    ? "Create MBO Account"
                    : authMode === "forgot"
                    ? "Reset Password via Email OTP"
                    : "Sign In to MBO"}
                </h2>
              </div>
              {authMode === "forgot" ? (
                <button
                  type="button"
                  onClick={() => {
                    setAuthMode("login");
                    setAuthError("");
                    setAuthErrorCode("");
                    setForgotNotice("");
                  }}
                  className="inline-flex items-center gap-1 text-xs font-bold text-[#1E3A8A] hover:underline"
                >
                  <ArrowLeft className="h-3.5 w-3.5" />
                  Sign In
                </button>
              ) : (
                <div className="inline-flex rounded-lg border border-slate-200 bg-white p-0.5 text-[11px] font-bold">
                  <button
                    type="button"
                    onClick={() => {
                      setAuthMode("login");
                      setAuthError("");
                      setAuthErrorCode("");
                      setAuthSuccess("");
                    }}
                    className={`rounded-md px-2.5 py-1 ${
                      authMode === "login" ? "bg-[#0F172A] text-white" : "text-slate-600"
                    }`}
                  >
                    Sign In
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      setAuthMode("register");
                      setAuthError("");
                      setAuthErrorCode("");
                      setAuthSuccess("");
                    }}
                    className={`rounded-md px-2.5 py-1 ${
                      authMode === "register" ? "bg-[#0F172A] text-white" : "text-slate-600"
                    }`}
                  >
                    Register
                  </button>
                </div>
              )}
            </div>

            {safeNext && authMode !== "forgot" && (
              <div className="mt-4 rounded-xl border border-blue-200 bg-blue-50 p-3 text-xs font-semibold text-[#1E3A8A]">
                Customer login required — sign in or create an account to continue.
              </div>
            )}

            {authSuccess && (
              <div className="mt-4 flex items-start gap-2 rounded-xl border border-emerald-200 bg-emerald-50 p-3 text-xs font-semibold text-[#16A34A]">
                <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0" />
                <span>{authSuccess}</span>
              </div>
            )}

            {authError && (
              <div className="mt-4 flex flex-wrap items-center justify-between gap-2 rounded-xl border border-red-200 bg-red-50 p-3 text-xs font-semibold text-[#DC2626]">
                <span>{authError}</span>
                {authErrorCode === "UNREGISTERED_EMAIL" && authMode === "login" && (
                  <button
                    type="button"
                    onClick={() => {
                      setAuthMode("register");
                      setAuthError("");
                      setAuthErrorCode("");
                    }}
                    className="rounded-md bg-[#0F172A] px-2.5 py-1 text-[11px] font-bold text-white hover:bg-[#1E3A8A]"
                  >
                    Register now
                  </button>
                )}
              </div>
            )}

            {authMode === "forgot" ? (
              <div className="mt-5 space-y-4">
                <div className="grid grid-cols-3 gap-1.5 text-[11px] font-bold">
                  {[
                    { id: "email", label: "1. Send OTP" },
                    { id: "otp", label: "2. Verify OTP" },
                    { id: "password", label: "3. New Password" },
                  ].map((s) => {
                    const active = forgotStep === s.id;
                    const passed =
                      (forgotStep === "otp" && s.id === "email") ||
                      (forgotStep === "password" && (s.id === "email" || s.id === "otp"));
                    return (
                      <div
                        key={s.id}
                        className={`rounded-lg border px-2 py-1.5 text-center ${
                          active
                            ? "border-[#0F172A] bg-[#0F172A] text-white"
                            : passed
                            ? "border-emerald-200 bg-emerald-50 text-[#16A34A]"
                            : "border-slate-200 bg-white text-slate-400"
                        }`}
                      >
                        {s.label}
                      </div>
                    );
                  })}
                </div>

                {forgotNotice && (
                  <div className="flex items-start gap-2 rounded-xl border border-emerald-200 bg-emerald-50 p-3 text-xs font-semibold text-[#16A34A]">
                    <MailCheck className="mt-0.5 h-4 w-4 shrink-0" />
                    <span>{forgotNotice}</span>
                  </div>
                )}

                {forgotStep === "email" && (
                  <form onSubmit={handleSendResetOtp} className="space-y-3.5">
                    <div>
                      <label className="mb-1 block text-xs font-bold text-slate-700">
                        Registered Email Address *
                      </label>
                      <input
                        type="email"
                        required
                        value={forgotEmail}
                        onChange={(e) => setForgotEmail(e.target.value)}
                        placeholder="you@example.com"
                        className="w-full rounded-lg border border-slate-300 bg-white px-3.5 py-2.5 text-sm outline-none focus:border-[#0F172A]"
                      />
                    </div>
                    <button
                      type="submit"
                      disabled={forgotLoading}
                      className="w-full rounded-lg bg-[#111111] py-3 text-xs font-bold text-white hover:bg-[#1E3A8A] disabled:opacity-50"
                    >
                      {forgotLoading ? "Sending OTP..." : "Send OTP to Registered Email"}
                    </button>
                  </form>
                )}

                {forgotStep === "otp" && (
                  <form onSubmit={handleVerifyResetOtp} className="space-y-3.5">
                    <div className="rounded-lg border border-slate-200 bg-white px-3 py-2 text-[11px] text-slate-600">
                      Registered Email: <strong className="text-[#0F172A]">{forgotMaskedEmail || forgotEmail}</strong>
                    </div>
                    <div>
                      <label className="mb-1 block text-xs font-bold text-slate-700">
                        Enter 6-Digit Email OTP *
                      </label>
                      <input
                        type="text"
                        inputMode="numeric"
                        maxLength={6}
                        required
                        value={forgotOtp}
                        onChange={(e) => setForgotOtp(e.target.value.replace(/\D/g, ""))}
                        placeholder="000000"
                        className="w-full rounded-lg border border-slate-300 bg-white px-3.5 py-2.5 text-center font-mono text-lg font-extrabold tracking-[0.4em] outline-none focus:border-[#0F172A]"
                      />
                    </div>
                    <button
                      type="submit"
                      disabled={forgotLoading || forgotOtp.length !== 6}
                      className="w-full rounded-lg bg-[#111111] py-3 text-xs font-bold text-white hover:bg-[#1E3A8A] disabled:opacity-50"
                    >
                      {forgotLoading ? "Verifying OTP..." : "Verify OTP"}
                    </button>
                    <div className="flex items-center justify-between text-[11px] font-bold">
                      <button
                        type="button"
                        disabled={forgotLoading}
                        onClick={() => void handleSendResetOtp()}
                        className="text-[#1E3A8A] hover:underline disabled:opacity-50"
                      >
                        Resend OTP
                      </button>
                      <button
                        type="button"
                        onClick={() => {
                          setForgotStep("email");
                          setForgotOtp("");
                          setForgotNotice("");
                          setAuthError("");
                        }}
                        className="text-slate-600 hover:underline"
                      >
                        Change Email
                      </button>
                    </div>
                  </form>
                )}

                {forgotStep === "password" && (
                  <form onSubmit={handleCreateNewPassword} className="space-y-3.5">
                    <div>
                      <label className="mb-1 block text-xs font-bold text-slate-700">
                        New Password * (min 6 chars)
                      </label>
                      <PasswordInput
                        required
                        minLength={6}
                        value={forgotNewPassword}
                        onChange={(e) => setForgotNewPassword(e.target.value)}
                        placeholder="Enter new password"
                        className="w-full rounded-lg border border-slate-300 bg-white px-3.5 py-2.5 text-sm outline-none focus:border-[#0F172A]"
                      />
                    </div>
                    <div>
                      <label className="mb-1 block text-xs font-bold text-slate-700">
                        Confirm New Password *
                      </label>
                      <PasswordInput
                        required
                        minLength={6}
                        value={forgotConfirmPassword}
                        onChange={(e) => setForgotConfirmPassword(e.target.value)}
                        placeholder="Re-enter new password"
                        className="w-full rounded-lg border border-slate-300 bg-white px-3.5 py-2.5 text-sm outline-none focus:border-[#0F172A]"
                      />
                    </div>
                    <button
                      type="submit"
                      disabled={forgotLoading}
                      className="w-full rounded-lg bg-[#16A34A] py-3 text-xs font-bold text-white hover:bg-[#15803D] disabled:opacity-50"
                    >
                      {forgotLoading ? "Saving New Password..." : "Create New Password"}
                    </button>
                  </form>
                )}
              </div>
            ) : (
            <form noValidate onSubmit={handleLoginOrRegister} className="mt-5 space-y-3.5">
              {authMode === "register" && (
                <>
                  <div>
                    <label className="mb-1 block text-xs font-bold text-slate-700">Full Name *</label>
                    <input
                      type="text"
                      required
                      value={name}
                      onChange={(e) => setName(e.target.value)}
                      placeholder="Your Name"
                      className="w-full rounded-lg border border-slate-300 bg-white px-3.5 py-2.5 text-sm outline-none focus:border-[#0F172A]"
                    />
                  </div>
                  <div>
                    <label className="mb-1 block text-xs font-bold text-slate-700">Mobile Number</label>
                    <input
                      type="tel"
                      maxLength={10}
                      value={phone}
                      onChange={(e) => setPhone(e.target.value.replace(/\D/g, ""))}
                      placeholder="10-digit Indian mobile"
                      className="w-full rounded-lg border border-slate-300 bg-white px-3.5 py-2.5 text-sm outline-none focus:border-[#0F172A]"
                    />
                  </div>
                </>
              )}
              <div>
                <label className="mb-1 block text-xs font-bold text-slate-700">Email Address *</label>
                <input
                  type="email"
                  required
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  placeholder="you@example.com"
                  className="w-full rounded-lg border border-slate-300 bg-white px-3.5 py-2.5 text-sm outline-none focus:border-[#0F172A]"
                />
              </div>
              <div>
                <div className="mb-1 flex items-center justify-between gap-2">
                  <label className="block text-xs font-bold text-slate-700">
                    Password * {authMode === "register" && "(min 6 chars)"}
                  </label>
                  {authMode === "login" && (
                    <button
                      type="button"
                      onClick={openForgotPasswordMode}
                      className="text-[11px] font-bold text-[#1E3A8A] hover:underline"
                    >
                      Forgot password?
                    </button>
                  )}
                </div>
                <PasswordInput
                  required
                  minLength={6}
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  placeholder="Enter password"
                  className="w-full rounded-lg border border-slate-300 bg-white px-3.5 py-2.5 text-sm outline-none focus:border-[#0F172A]"
                />
              </div>
              <button
                type="submit"
                disabled={authLoading}
                className="w-full rounded-lg bg-[#111111] py-3 text-xs font-bold text-white hover:bg-[#1E3A8A] disabled:opacity-50"
              >
                {authLoading
                  ? "Please wait..."
                  : authMode === "register"
                  ? "Create Account & Continue"
                  : "Sign In to Dashboard"}
              </button>
            </form>
            )}
          </div>
        ) : (
          <div className="grid grid-cols-1 gap-8 lg:grid-cols-12">
            <div className="space-y-4 lg:col-span-4">
              <div className="rounded-2xl border border-slate-200 bg-[#F5F7FA] p-6">
                {!editingProfile ? (
                  <>
                    <h2 className="font-[family-name:var(--font-outfit)] text-lg font-extrabold text-[#111111]">
                      {user.name}
                    </h2>
                    <p className="text-xs text-slate-600">{user.email}</p>
                    <p className="mt-1 text-xs text-slate-600">
                      {user.phone ? `+91 ${user.phone}` : "No mobile saved"}
                    </p>
                    <p className="mt-3 text-xs text-slate-700">
                      {[user.address, user.city, user.state, user.pinCode].filter(Boolean).join(", ") ||
                        "No saved shipping address yet"}
                    </p>

                    <div className="mt-5 flex flex-wrap gap-2">
                      <button
                        type="button"
                        onClick={() => {
                          setProfForm({
                            name: user.name,
                            phone: user.phone,
                            address: user.address,
                            city: user.city,
                            state: user.state || "West Bengal",
                            pinCode: user.pinCode,
                          });
                          setEditingProfile(true);
                        }}
                        className="rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-xs font-bold text-[#1E3A8A]"
                      >
                        Edit Address
                      </button>
                      <Link
                        href="/wishlist"
                        className="rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-xs font-bold text-[#111111]"
                      >
                        Wishlist ({wishlist.length})
                      </Link>
                      <button
                        type="button"
                        onClick={logoutUser}
                        className="inline-flex items-center gap-1 rounded-lg bg-[#111111] px-3 py-1.5 text-xs font-bold text-white"
                      >
                        <LogOut className="h-3.5 w-3.5" /> Sign Out
                      </button>
                    </div>
                  </>
                ) : (
                  <form onSubmit={handleSaveProfile} className="space-y-2.5 text-xs">
                    <div className="font-extrabold text-[#0F172A]">Edit Account &amp; Address</div>
                    <input
                      type="text"
                      required
                      placeholder="Full Name"
                      value={profForm.name}
                      onChange={(e) => setProfForm((f) => ({ ...f, name: e.target.value }))}
                      className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2"
                    />
                    <input
                      type="tel"
                      maxLength={10}
                      placeholder="10-digit Mobile"
                      value={profForm.phone}
                      onChange={(e) =>
                        setProfForm((f) => ({ ...f, phone: e.target.value.replace(/\D/g, "") }))
                      }
                      className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2"
                    />
                    <input
                      type="text"
                      placeholder="Street Address"
                      value={profForm.address}
                      onChange={(e) => setProfForm((f) => ({ ...f, address: e.target.value }))}
                      className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2"
                    />
                    <div className="grid grid-cols-2 gap-2">
                      <input
                        type="text"
                        placeholder="City"
                        value={profForm.city}
                        onChange={(e) => setProfForm((f) => ({ ...f, city: e.target.value }))}
                        className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2"
                      />
                      <input
                        type="text"
                        maxLength={6}
                        placeholder="PIN Code"
                        value={profForm.pinCode}
                        onChange={(e) =>
                          setProfForm((f) => ({ ...f, pinCode: e.target.value.replace(/\D/g, "") }))
                        }
                        className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2"
                      />
                    </div>
                    <div className="flex gap-2 pt-1">
                      <button
                        type="button"
                        onClick={() => setEditingProfile(false)}
                        className="rounded-lg border border-slate-300 bg-white px-3 py-1.5 font-bold"
                      >
                        Cancel
                      </button>
                      <button
                        type="submit"
                        disabled={savingProfile}
                        className="rounded-lg bg-[#0F172A] px-3.5 py-1.5 font-bold text-white"
                      >
                        {savingProfile ? "Saving..." : "Save"}
                      </button>
                    </div>
                  </form>
                )}
              </div>
            </div>

            <div className="lg:col-span-8">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <h2 className="font-[family-name:var(--font-outfit)] text-xl font-extrabold text-[#0F172A]">
                  Recent Orders &amp; Bills ({orders.length})
                </h2>
                <button
                  type="button"
                  onClick={handleRefreshOrders}
                  disabled={syncing}
                  className="inline-flex items-center gap-1.5 rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-xs font-bold text-[#111111] hover:bg-slate-50 disabled:opacity-50"
                >
                  <RefreshCw className={`h-3.5 w-3.5 ${syncing ? "animate-spin" : ""}`} />
                  {syncing ? "Syncing..." : "Refresh Portal Status"}
                </button>
              </div>
              <div className="mt-4 space-y-3">
                {orders.map((o) => {
                  const refundAmt = Number(o.refundAmount || 0);
                  const canCancel = o.status === "Pending" || o.status === "Confirmed";
                  const canConfirmDelivery = o.status === "Shipped";
                  const canRequestRefund = o.status === "Delivered" || o.status === "Completed";
                  const isBusy = busyOrderId === o.orderId;

                  return (
                    <div
                      key={o.orderId}
                      className="flex flex-wrap items-center justify-between gap-4 rounded-xl border border-slate-200 p-4"
                    >
                      <div>
                        <div className="flex flex-wrap items-center gap-2">
                          <Package className="h-4 w-4 text-[#1E3A8A]" />
                          <span className="font-mono text-sm font-extrabold text-[#111111]">
                            #{o.orderId}
                          </span>
                          <span
                            className={`rounded-full px-2.5 py-0.5 text-[11px] font-bold ${getOrderStatusBadgeClass(
                              o.status
                            )}`}
                          >
                            {o.status}
                          </span>
                          {o.paymentStatus && (
                            <span className="rounded-full bg-slate-100 px-2 py-0.5 text-[10px] font-semibold text-slate-600">
                              Payment: {o.paymentStatus}
                            </span>
                          )}
                        </div>
                        <p className="mt-1 text-xs text-slate-500">
                          {o.items.length} item(s) · Delivery Charge: {formatINR(o.shippingFee)}
                          {Number(o.codBalanceDue || 0) > 0 && (
                            <span className="ml-2 font-semibold text-amber-700">
                              · Advance: {formatINR(Number(o.advancePaid || 0))} · COD Due: {formatINR(Number(o.codBalanceDue))}
                            </span>
                          )}
                          {refundAmt > 0 && (
                            <span className="ml-2 font-bold text-[#DC2626]">
                              · Refunded: -{formatINR(refundAmt)} (Net: {formatINR(Math.max(0, o.total - refundAmt))})
                            </span>
                          )}
                        </p>
                      </div>
                      <div className="flex flex-col items-end gap-2 text-right">
                        <div className="text-sm font-extrabold text-[#111111]">
                          {refundAmt > 0
                            ? `${formatINR(Math.max(0, o.total - refundAmt))} net`
                            : formatINR(o.total)}
                        </div>
                        <div className="flex flex-wrap items-center justify-end gap-2">
                          {canCancel && (
                            <button
                              type="button"
                              disabled={isBusy}
                              onClick={() => handleCustomerAction(o.orderId, o.email, "cancel")}
                              className="inline-flex items-center gap-1 rounded-md border border-red-200 bg-red-50 px-2.5 py-1 text-[11px] font-bold text-[#DC2626] hover:bg-red-100 disabled:opacity-50"
                            >
                              <XCircle className="h-3 w-3" />
                              Cancel Order
                            </button>
                          )}
                          {canConfirmDelivery && (
                            <button
                              type="button"
                              disabled={isBusy}
                              onClick={() =>
                                handleCustomerAction(o.orderId, o.email, "confirm_delivered")
                              }
                              className="inline-flex items-center gap-1 rounded-md bg-[#16A34A] px-2.5 py-1 text-[11px] font-bold text-white hover:bg-[#15803D] disabled:opacity-50"
                            >
                              <CheckCircle2 className="h-3 w-3" />
                              Mark Delivered
                            </button>
                          )}
                          {canRequestRefund && (
                            <button
                              type="button"
                              disabled={isBusy}
                              onClick={() =>
                                handleCustomerAction(o.orderId, o.email, "request_refund")
                              }
                              className="inline-flex items-center gap-1 rounded-md border border-amber-300 bg-amber-50 px-2.5 py-1 text-[11px] font-bold text-amber-800 hover:bg-amber-100 disabled:opacity-50"
                            >
                              <RotateCcw className="h-3 w-3" />
                              Request Refund
                            </button>
                          )}
                          <button
                            type="button"
                            onClick={() => downloadOrderInvoicePdf(o)}
                            className="inline-flex items-center gap-1 rounded-md border border-slate-300 bg-white px-2.5 py-1 text-[11px] font-bold text-[#111111] hover:bg-slate-100"
                          >
                            <Download className="h-3 w-3" />
                            {getInvoiceButtonLabel(o.status, o.refundAmount)}
                          </button>
                          <Link
                            href="/track-order"
                            className="text-xs font-bold text-[#1E3A8A] hover:underline"
                          >
                            Track →
                          </Link>
                        </div>
                      </div>
                    </div>
                  );
                })}
              </div>
            </div>
          </div>
        )}
      </div>
    </div>
  );
}

export default function MyAccountPage() {
  return (
    <Suspense
      fallback={
        <div className="mx-auto max-w-[1400px] px-4 py-12 text-center text-xs text-slate-500">
          Loading account...
        </div>
      }
    >
      <MyAccountContent />
    </Suspense>
  );
}

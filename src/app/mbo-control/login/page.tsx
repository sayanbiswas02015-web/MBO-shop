"use client";

import React, { useState } from "react";
import Link from "next/link";
import { Lock, Mail, MailCheck, ShieldCheck } from "lucide-react";
import PasswordInput from "@/components/PasswordInput";
import { showWrongActionNotice } from "@/lib/notice";

export default function MboControlLoginPage() {
  const [password, setPassword] = useState("");
  const [error, setError] = useState("");
  const [infoMessage, setInfoMessage] = useState("");
  const [loading, setLoading] = useState(false);
  const [sendingForgot, setSendingForgot] = useState(false);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError("");
    setInfoMessage("");
    setLoading(true);
    try {
      const res = await fetch("/api/mbo-control/auth/login", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ password }),
      });
      const data = (await res.json()) as { error?: string };
      if (!res.ok) {
        const msg = data.error || "Invalid credentials.";
        setError(msg);
        showWrongActionNotice(msg, "Admin Login Notice", "error");
        return;
      }
      window.location.assign("/mbo-control");
    } catch {
      const msg = "Network error while authenticating.";
      setError(msg);
      showWrongActionNotice(msg, "Connection Error", "error");
    } finally {
      setLoading(false);
    }
  };

  const handleDirectForgotPassword = async () => {
    setError("");
    setInfoMessage("");
    setSendingForgot(true);
    try {
      const res = await fetch("/api/mbo-control/auth/forgot-password", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ mode: "direct_email" }),
      });
      const data = (await res.json()) as { message?: string; error?: string };
      if (!res.ok) {
        const msg = data.error || "Could not send password email.";
        setError(msg);
        showWrongActionNotice(msg, "Admin Password Notice", "error");
        return;
      }
      setInfoMessage(
        data.message || "Your administrator password has been sent directly to your registered email."
      );
    } catch {
      const msg = "Network error while sending password email.";
      setError(msg);
      showWrongActionNotice(msg, "Connection Error", "error");
    } finally {
      setSendingForgot(false);
    }
  };

  return (
    <div className="relative flex min-h-screen items-center justify-center overflow-hidden bg-gradient-to-br from-[#070D19] via-[#0F172A] to-[#1E3A8A] px-4 py-12">
      <div className="pointer-events-none absolute -left-24 -top-24 h-96 w-96 rounded-full bg-sky-500/15 blur-3xl" />
      <div className="pointer-events-none absolute -bottom-24 -right-24 h-96 w-96 rounded-full bg-blue-500/20 blur-3xl" />
      <div className="animate-modal-pop relative z-10 w-full max-w-md rounded-3xl border border-white/20 bg-white/95 p-7 shadow-2xl backdrop-blur-xl sm:p-9">
        <div className="flex flex-col items-center text-center">
          <img
            src="/images/mbo-logo.jpg"
            alt="MBO Aquarium Shop Logo"
            className="h-20 w-auto rounded-2xl border border-slate-200 object-cover shadow-md"
          />
          <span className="mt-3 inline-flex items-center gap-1 rounded-full bg-slate-100 px-3 py-1 text-[11px] font-bold uppercase tracking-wider text-[#0F172A]">
            <ShieldCheck className="h-3.5 w-3.5 text-[#16A34A]" /> Private Administrator Portal
          </span>
          <h1 className="mt-3 font-[family-name:var(--font-outfit)] text-2xl font-extrabold text-[#0F172A]">
            MBO Control Sign In
          </h1>
          <p className="mt-1 text-xs text-slate-500">
            THE MYSTERY &amp; BEAUTY OF THE OCEAN (MBO)
          </p>
        </div>

        {error && (
          <div className="mt-5 rounded-xl border border-red-200 bg-red-50 p-3 text-xs font-semibold text-[#DC2626]">
            {error}
          </div>
        )}

        {infoMessage && (
          <div className="mt-5 flex items-start gap-2 rounded-xl border border-emerald-200 bg-emerald-50 p-3 text-xs font-semibold text-[#16A34A]">
            <MailCheck className="mt-0.5 h-4 w-4 shrink-0" />
            <span>{infoMessage}</span>
          </div>
        )}

        <form onSubmit={handleSubmit} className="mt-6 space-y-4">
          <div>
            <div className="mb-1 flex items-center justify-between gap-2">
              <label className="block text-xs font-bold text-slate-700">
                Administrator Password
              </label>
              <button
                type="button"
                disabled={sendingForgot}
                onClick={handleDirectForgotPassword}
                className="inline-flex items-center gap-1 text-xs font-bold text-[#1E3A8A] hover:underline disabled:opacity-50"
              >
                <Mail className="h-3 w-3" />
                {sendingForgot ? "Sending Email..." : "Forgot Password?"}
              </button>
            </div>
            <PasswordInput
              required
              autoFocus
              autoComplete="current-password"
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              placeholder="Enter administrator password"
              className="w-full rounded-lg border border-slate-300 px-3.5 py-2.5 text-sm outline-none focus:border-[#0F172A]"
            />
          </div>

          <button
            type="submit"
            disabled={loading}
            className="flex w-full items-center justify-center gap-2 rounded-lg bg-[#111111] py-3 text-sm font-bold text-white transition hover:bg-[#1E3A8A] disabled:bg-slate-400"
          >
            <Lock className="h-4 w-4" />
            {loading ? "Signing In..." : "Sign In to MBO Control"}
          </button>
        </form>

        <div className="mt-4 text-center">
          <Link
            href="/mbo-control/forgot-password"
            className="text-[11px] font-semibold text-slate-500 hover:text-[#1E3A8A] hover:underline"
          >
            Need to send password to another verified admin email?
          </Link>
        </div>

        <p className="mt-4 text-center text-[11px] text-slate-400">
          Rate-limited · Direct Verified Mail Recovery · Auto-expiring inactive sessions
        </p>
      </div>
    </div>
  );
}

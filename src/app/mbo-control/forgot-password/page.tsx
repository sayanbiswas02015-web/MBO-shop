"use client";

import React, { useState } from "react";
import Link from "next/link";
import { ArrowLeft, MailCheck } from "lucide-react";
import { showWrongActionNotice } from "@/lib/notice";

export default function ForgotPasswordPage() {
  const [email, setEmail] = useState("");
  const [message, setMessage] = useState("");
  const [error, setError] = useState("");
  const [loading, setLoading] = useState(false);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError("");
    setMessage("");
    setLoading(true);
    try {
      const res = await fetch("/api/mbo-control/auth/forgot-password", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ email, mode: "direct_email" }),
      });
      const data = (await res.json()) as { message?: string; error?: string };
      if (!res.ok) {
        const msg = data.error || "Request failed.";
        setError(msg);
        showWrongActionNotice(msg, "Admin Recovery Notice", "error");
        return;
      }
      setMessage(data.message || "Your administrator password has been sent directly to your email.");
    } catch {
      const msg = "Network error while sending password email.";
      setError(msg);
      showWrongActionNotice(msg, "Connection Error", "error");
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="flex min-h-screen items-center justify-center bg-[#0F172A] px-4 py-12">
      <div className="w-full max-w-md rounded-2xl bg-white p-7 shadow-2xl sm:p-9">
        <Link
          href="/mbo-control/login"
          className="inline-flex items-center gap-1.5 text-xs font-bold text-[#1E3A8A] hover:underline"
        >
          <ArrowLeft className="h-3.5 w-3.5" /> Back to Sign In
        </Link>

        <h1 className="mt-4 font-[family-name:var(--font-outfit)] text-2xl font-extrabold text-[#0F172A]">
          Recover Admin Password via Email
        </h1>
        <p className="mt-1 text-xs text-slate-600">
          Enter your verified MBO administrator email address to receive your login password directly in your inbox.
        </p>

        {error && (
          <div className="mt-4 rounded-xl border border-red-200 bg-red-50 p-3 text-xs font-semibold text-[#DC2626]">
            {error}
          </div>
        )}

        {message && (
          <div className="mt-4 flex items-start gap-2.5 rounded-xl border border-emerald-200 bg-emerald-50 p-3.5 text-xs font-semibold text-[#16A34A]">
            <MailCheck className="mt-0.5 h-4 w-4 shrink-0" />
            <span>{message}</span>
          </div>
        )}

        <form onSubmit={handleSubmit} className="mt-5 space-y-4">
          <div>
            <label className="mb-1 block text-xs font-bold text-slate-700">
              Verified Administrator Email
            </label>
            <input
              type="email"
              required
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              placeholder="themysteryandbeautyoftheocean@gmail.com"
              className="w-full rounded-lg border border-slate-300 px-3.5 py-2.5 text-sm outline-none focus:border-[#0F172A]"
            />
          </div>
          <button
            type="submit"
            disabled={loading}
            className="w-full rounded-lg bg-[#111111] py-3 text-sm font-bold text-white transition hover:bg-[#1E3A8A] disabled:bg-slate-400"
          >
            {loading ? "Sending Email..." : "Send Password Directly to Email"}
          </button>
        </form>
      </div>
    </div>
  );
}

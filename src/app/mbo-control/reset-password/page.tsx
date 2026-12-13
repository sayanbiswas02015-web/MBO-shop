"use client";

import React, { Suspense, useState } from "react";
import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import { CheckCircle2, KeyRound } from "lucide-react";
import PasswordInput from "@/components/PasswordInput";
import { showWrongActionNotice } from "@/lib/notice";

function ResetPasswordForm() {
  const router = useRouter();
  const params = useSearchParams();
  const token = params.get("token") || "";

  const [newPassword, setNewPassword] = useState("");
  const [confirmPassword, setConfirmPassword] = useState("");
  const [error, setError] = useState("");
  const [done, setDone] = useState(false);
  const [loading, setLoading] = useState(false);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError("");
    if (newPassword.length < 8) {
      const msg = "Password must be at least 8 characters long.";
      setError(msg);
      showWrongActionNotice(msg, "Password Notice", "error");
      return;
    }
    if (newPassword !== confirmPassword) {
      const msg = "Passwords do not match.";
      setError(msg);
      showWrongActionNotice(msg, "Password Mismatch", "error");
      return;
    }

    setLoading(true);
    try {
      const res = await fetch("/api/mbo-control/auth/reset-password", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ token, newPassword }),
      });
      const data = (await res.json()) as { error?: string };
      if (!res.ok) {
        const msg = data.error || "Invalid or expired reset link.";
        setError(msg);
        showWrongActionNotice(msg, "Reset Link Notice", "error");
        return;
      }
      setDone(true);
      setTimeout(() => router.push("/mbo-control/login"), 2000);
    } catch {
      const msg = "Network error while updating password.";
      setError(msg);
      showWrongActionNotice(msg, "Connection Error", "error");
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="flex min-h-screen items-center justify-center bg-[#0F172A] px-4 py-12">
      <div className="w-full max-w-md rounded-2xl bg-white p-7 shadow-2xl sm:p-9">
        <div className="flex h-11 w-11 items-center justify-center rounded-xl bg-[#0F172A] text-white">
          <KeyRound className="h-5 w-5" />
        </div>
        <h1 className="mt-4 font-[family-name:var(--font-outfit)] text-2xl font-extrabold text-[#0F172A]">
          Set New Admin Password
        </h1>

        {done ? (
          <div className="mt-5 rounded-xl border border-emerald-200 bg-emerald-50 p-4 text-xs font-semibold text-[#16A34A]">
            <div className="flex items-center gap-2">
              <CheckCircle2 className="h-5 w-5" />
              <span>Password updated securely! Redirecting to login...</span>
            </div>
          </div>
        ) : !token ? (
          <div className="mt-5 space-y-3 text-xs text-slate-600">
            <p className="rounded-xl border border-red-200 bg-red-50 p-3 font-semibold text-[#DC2626]">
              Missing reset token. Please request a fresh password reset link.
            </p>
            <Link
              href="/mbo-control/forgot-password"
              className="inline-block font-bold text-[#1E3A8A] hover:underline"
            >
              Request Password Reset →
            </Link>
          </div>
        ) : (
          <form onSubmit={handleSubmit} className="mt-5 space-y-4">
            {error && (
              <div className="rounded-xl border border-red-200 bg-red-50 p-3 text-xs font-semibold text-[#DC2626]">
                {error}
              </div>
            )}
            <div>
              <label className="mb-1 block text-xs font-bold text-slate-700">New Password (min 8 chars)</label>
              <PasswordInput
                required
                value={newPassword}
                onChange={(e) => setNewPassword(e.target.value)}
                className="w-full rounded-lg border border-slate-300 px-3.5 py-2.5 text-sm outline-none focus:border-[#0F172A]"
              />
            </div>
            <div>
              <label className="mb-1 block text-xs font-bold text-slate-700">Confirm New Password</label>
              <PasswordInput
                required
                value={confirmPassword}
                onChange={(e) => setConfirmPassword(e.target.value)}
                className="w-full rounded-lg border border-slate-300 px-3.5 py-2.5 text-sm outline-none focus:border-[#0F172A]"
              />
            </div>
            <button
              type="submit"
              disabled={loading}
              className="w-full rounded-lg bg-[#111111] py-3 text-sm font-bold text-white transition hover:bg-[#1E3A8A]"
            >
              {loading ? "Updating..." : "Update Admin Password"}
            </button>
          </form>
        )}
      </div>
    </div>
  );
}

export default function ResetPasswordPage() {
  return (
    <Suspense fallback={<div className="min-h-screen bg-[#0F172A]" />}>
      <ResetPasswordForm />
    </Suspense>
  );
}

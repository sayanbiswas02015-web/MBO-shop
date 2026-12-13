"use client";

import React from "react";
import Link from "next/link";
import { Lock, UserPlus } from "lucide-react";

interface CustomerLoginGateProps {
  title: string;
  description: string;
  nextPath: string;
}

export default function CustomerLoginGate({
  title,
  description,
  nextPath,
}: CustomerLoginGateProps) {
  const safeNext = nextPath.startsWith("/") ? nextPath : "/";
  const signInHref = `/my-account?next=${encodeURIComponent(safeNext)}`;
  const registerHref = `/my-account?mode=register&next=${encodeURIComponent(safeNext)}`;
  const forgotHref = `/my-account?mode=forgot&next=${encodeURIComponent(safeNext)}`;

  return (
    <div className="mx-auto max-w-md px-4 py-12">
      <div className="rounded-3xl border border-slate-200/80 bg-gradient-to-b from-white to-[#F8FAFC] p-8 text-center shadow-xl">
        <div className="mx-auto flex h-14 w-14 items-center justify-center rounded-2xl bg-gradient-to-br from-[#0F172A] to-[#1E3A8A] text-white shadow-md">
          <Lock className="h-6 w-6" />
        </div>
        <h2 className="mt-4 font-[family-name:var(--font-outfit)] text-xl font-extrabold text-[#0F172A]">
          {title}
        </h2>
        <p className="mt-2 text-xs leading-relaxed text-slate-600">{description}</p>
        <div className="mt-6 flex flex-col gap-2.5 sm:flex-row sm:justify-center">
          <Link
            href={signInHref}
            className="inline-flex items-center justify-center gap-1.5 rounded-lg bg-[#111111] px-5 py-2.5 text-xs font-bold text-white transition hover:bg-[#1E3A8A]"
          >
            <Lock className="h-3.5 w-3.5" />
            Sign In to Continue
          </Link>
          <Link
            href={registerHref}
            className="inline-flex items-center justify-center gap-1.5 rounded-lg border border-slate-300 bg-white px-5 py-2.5 text-xs font-bold text-[#0F172A] transition hover:bg-slate-100"
          >
            <UserPlus className="h-3.5 w-3.5" />
            Create Account
          </Link>
        </div>
        <div className="mt-3">
          <Link
            href={forgotHref}
            className="text-[11px] font-bold text-[#1E3A8A] hover:underline"
          >
            Forgot password? Reset with Email OTP
          </Link>
        </div>
      </div>
    </div>
  );
}

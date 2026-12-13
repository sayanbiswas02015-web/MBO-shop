import type { Metadata } from "next";
import React from "react";
import { redirect } from "next/navigation";
import { getAuthenticatedAdmin } from "@/lib/auth";
import AdminDashboardClient from "@/components/mbo-control/AdminDashboardClient";

export const dynamic = "force-dynamic";

export const metadata: Metadata = {
  title: "MBO Control | Admin Dashboard",
};

export default async function MboControlPage() {
  const admin = await getAuthenticatedAdmin();
  if (!admin) {
    redirect("/mbo-control/login");
  }

  return <AdminDashboardClient initialAdmin={admin} />;
}

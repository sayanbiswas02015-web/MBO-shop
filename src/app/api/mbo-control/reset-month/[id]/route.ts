import { NextRequest, NextResponse } from "next/server";
import { requireAdmin } from "@/lib/auth";
import {
  deleteMonthlyResetBin,
  MonthlyResetError,
  restoreMonthlyResetBin,
} from "@/lib/monthly-reset-service";

export const dynamic = "force-dynamic";

export async function POST(
  req: NextRequest,
  context: { params: Promise<{ id: string }> }
) {
  const auth = await requireAdmin(["super_admin"]);
  if ("error" in auth) return auth.error;

  try {
    const { id } = await context.params;
    const body = (await req.json()) as { currentPassword?: string };

    const record = restoreMonthlyResetBin({
      binId: id,
      adminId: auth.admin.id,
      currentPassword: body.currentPassword || "",
    });

    return NextResponse.json({
      ok: true,
      bin: record,
      message: `Restored stock & transaction/shipment history from ${record.resetMonth} bin.`,
    });
  } catch (err) {
    if (err instanceof MonthlyResetError) {
      return NextResponse.json({ error: err.message }, { status: err.status });
    }
    return NextResponse.json(
      { error: "Failed to restore monthly bin." },
      { status: 500 }
    );
  }
}

export async function DELETE(
  req: NextRequest,
  context: { params: Promise<{ id: string }> }
) {
  const auth = await requireAdmin(["super_admin"]);
  if ("error" in auth) return auth.error;

  try {
    const { id } = await context.params;
    const body = (await req.json().catch(() => ({}))) as { currentPassword?: string };

    deleteMonthlyResetBin({
      binId: id,
      adminId: auth.admin.id,
      currentPassword: body.currentPassword || "",
    });

    return NextResponse.json({
      ok: true,
      message: "Permanently removed reset bin archive.",
    });
  } catch (err) {
    if (err instanceof MonthlyResetError) {
      return NextResponse.json({ error: err.message }, { status: err.status });
    }
    return NextResponse.json(
      { error: "Failed to delete reset bin archive." },
      { status: 500 }
    );
  }
}

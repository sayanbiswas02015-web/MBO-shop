import { NextRequest, NextResponse } from "next/server";
import { requireAdmin } from "@/lib/auth";
import {
  listMonthlyResetBins,
  MonthlyResetError,
  performMonthlyReset,
} from "@/lib/monthly-reset-service";

export const dynamic = "force-dynamic";

export async function GET() {
  const auth = await requireAdmin(["super_admin"]);
  if ("error" in auth) return auth.error;
  return NextResponse.json({ bins: listMonthlyResetBins() });
}

export async function POST(req: NextRequest) {
  const auth = await requireAdmin(["super_admin"]);
  if ("error" in auth) return auth.error;

  try {
    const body = (await req.json()) as {
      currentPassword?: string;
      resetMonth?: string;
    };

    const record = performMonthlyReset({
      adminId: auth.admin.id,
      currentPassword: body.currentPassword || "",
      resetMonth: body.resetMonth,
    });

    return NextResponse.json({
      ok: true,
      bin: record,
      message: `Reset completed for ${record.resetMonth}. All stock set to 0 and history archived in Bin.`,
    });
  } catch (err) {
    if (err instanceof MonthlyResetError) {
      return NextResponse.json({ error: err.message }, { status: err.status });
    }
    return NextResponse.json(
      { error: "Failed to reset monthly record history." },
      { status: 500 }
    );
  }
}

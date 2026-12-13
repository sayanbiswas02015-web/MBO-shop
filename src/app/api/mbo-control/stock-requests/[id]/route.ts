import { NextRequest, NextResponse } from "next/server";
import { requireAdmin } from "@/lib/auth";
import { deleteStockRequest, updateStockRequestStatus } from "@/lib/store-service";

export async function PATCH(
  req: NextRequest,
  context: { params: Promise<{ id: string }> }
) {
  const auth = await requireAdmin();
  if ("error" in auth) return auth.error;

  try {
    const { id } = await context.params;
    const body = (await req.json()) as { status?: "Pending" | "Notified" | "Fulfilled" };
    if (!body.status || !["Pending", "Notified", "Fulfilled"].includes(body.status)) {
      return NextResponse.json({ error: "Invalid request status." }, { status: 400 });
    }
    updateStockRequestStatus(id, body.status);
    return NextResponse.json({ ok: true });
  } catch (err) {
    return NextResponse.json(
      { error: err instanceof Error ? err.message : "Could not update stock request." },
      { status: 400 }
    );
  }
}

export async function DELETE(
  _req: NextRequest,
  context: { params: Promise<{ id: string }> }
) {
  const auth = await requireAdmin();
  if ("error" in auth) return auth.error;

  const { id } = await context.params;
  deleteStockRequest(id);
  return NextResponse.json({ ok: true });
}

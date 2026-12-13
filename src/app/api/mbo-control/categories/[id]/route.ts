import { NextRequest, NextResponse } from "next/server";
import { requireAdmin } from "@/lib/auth";
import { deleteCategorySafely } from "@/lib/store-service";

export async function DELETE(
  _req: NextRequest,
  context: { params: Promise<{ id: string }> }
) {
  const auth = await requireAdmin(["super_admin", "manager"]);
  if ("error" in auth) return auth.error;

  const { id } = await context.params;
  const res = deleteCategorySafely(id);
  if (!res.ok) {
    return NextResponse.json({ error: res.error }, { status: 409 });
  }
  return NextResponse.json({ ok: true });
}

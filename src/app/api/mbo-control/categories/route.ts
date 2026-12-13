import { NextRequest, NextResponse } from "next/server";
import { requireAdmin } from "@/lib/auth";
import { UpsertCategoryInput, listCategories, saveCategory } from "@/lib/store-service";

export const dynamic = "force-dynamic";

export async function GET() {
  const auth = await requireAdmin();
  if ("error" in auth) return auth.error;
  return NextResponse.json({ categories: listCategories(true) });
}

export async function POST(req: NextRequest) {
  const auth = await requireAdmin(["super_admin", "manager"]);
  if ("error" in auth) return auth.error;

  try {
    const body = (await req.json()) as UpsertCategoryInput;
    if (!body.name?.trim()) {
      return NextResponse.json({ error: "Category name is required." }, { status: 400 });
    }
    const category = saveCategory(body);
    return NextResponse.json({ category }, { status: 201 });
  } catch (err) {
    const msg = err instanceof Error ? err.message : "Could not save category.";
    return NextResponse.json({ error: msg }, { status: 400 });
  }
}

export async function PATCH(req: NextRequest) {
  const auth = await requireAdmin(["super_admin", "manager"]);
  if ("error" in auth) return auth.error;

  try {
    const body = (await req.json()) as UpsertCategoryInput;
    if (!body.id || !body.name?.trim()) {
      return NextResponse.json({ error: "Category ID and name are required." }, { status: 400 });
    }
    const category = saveCategory(body);
    return NextResponse.json({ category });
  } catch (err) {
    const msg = err instanceof Error ? err.message : "Could not update category.";
    return NextResponse.json({ error: msg }, { status: 400 });
  }
}

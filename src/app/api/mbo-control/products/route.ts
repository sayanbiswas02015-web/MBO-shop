import { NextRequest, NextResponse } from "next/server";
import { requireAdmin } from "@/lib/auth";
import { SaveProductInput, listAdminProducts, saveProduct } from "@/lib/store-service";

export const dynamic = "force-dynamic";

export async function GET() {
  const auth = await requireAdmin();
  if ("error" in auth) return auth.error;
  return NextResponse.json({ products: listAdminProducts() });
}

export async function POST(req: NextRequest) {
  const auth = await requireAdmin(["super_admin", "manager"]);
  if ("error" in auth) return auth.error;

  try {
    const body = (await req.json()) as SaveProductInput;
    if (!body.name?.trim() || !body.categoryId?.trim()) {
      return NextResponse.json({ error: "Product name and category are required." }, { status: 400 });
    }
    if (Number(body.regularPrice) <= 0 || Number(body.salePrice) <= 0) {
      return NextResponse.json({ error: "Valid selling prices are required." }, { status: 400 });
    }

    const saved = saveProduct(body, auth.admin.name);
    return NextResponse.json({ product: saved }, { status: 201 });
  } catch (err) {
    const msg = err instanceof Error ? err.message : "Failed to save product.";
    return NextResponse.json({ error: msg }, { status: 400 });
  }
}

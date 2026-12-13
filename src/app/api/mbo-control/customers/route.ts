import { NextRequest, NextResponse } from "next/server";
import { requireAdmin } from "@/lib/auth";
import { CustomerConflictError, registerCustomerByAdmin } from "@/lib/customer-service";
import { listAdminCustomers } from "@/lib/store-service";

export const dynamic = "force-dynamic";

export async function GET() {
  const auth = await requireAdmin();
  if ("error" in auth) return auth.error;
  return NextResponse.json({ customers: listAdminCustomers() });
}

export async function POST(req: NextRequest) {
  const auth = await requireAdmin(["super_admin", "manager", "staff"]);
  if ("error" in auth) return auth.error;

  try {
    const body = (await req.json()) as {
      name?: string;
      email?: string;
      phone?: string;
      whatsapp?: string;
      address?: string;
      city?: string;
      state?: string;
      pinCode?: string;
      password?: string;
    };

    const customer = registerCustomerByAdmin({
      name: body.name || "",
      email: body.email || "",
      phone: body.phone || "",
      whatsapp: body.whatsapp,
      address: body.address,
      city: body.city,
      state: body.state,
      pinCode: body.pinCode,
      password: body.password,
    });

    return NextResponse.json({ customer }, { status: 201 });
  } catch (err) {
    const status = err instanceof CustomerConflictError ? err.status : 400;
    const msg = err instanceof Error ? err.message : "Could not register customer.";
    return NextResponse.json({ error: msg }, { status });
  }
}

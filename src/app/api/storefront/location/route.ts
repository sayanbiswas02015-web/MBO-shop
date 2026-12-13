import { NextResponse } from "next/server";
import { getStoreLocationConfig } from "@/lib/store-service";

export const dynamic = "force-dynamic";

export async function GET() {
  return NextResponse.json({ storeLocation: getStoreLocationConfig() });
}

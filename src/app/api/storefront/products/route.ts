import { NextResponse } from "next/server";
import {
  getStoreLocationConfig,
  listActivePublicCoupons,
  listCategories,
  listPublicProducts,
} from "@/lib/store-service";

export const dynamic = "force-dynamic";

export async function GET() {
  const products = listPublicProducts();
  const categories = listCategories(false);
  const storeLocation = getStoreLocationConfig();
  const coupons = listActivePublicCoupons();
  return NextResponse.json({ products, categories, storeLocation, coupons });
}

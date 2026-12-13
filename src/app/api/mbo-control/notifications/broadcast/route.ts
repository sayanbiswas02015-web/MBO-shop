import { NextRequest, NextResponse } from "next/server";
import { requireAdmin } from "@/lib/auth";
import {
  BroadcastCategory,
  broadcastCustomerAnnouncement,
  listBroadcastRecipients,
} from "@/lib/broadcast-service";

export const dynamic = "force-dynamic";

export async function GET() {
  const auth = await requireAdmin(["super_admin", "manager"]);
  if ("error" in auth) return auth.error;

  const stats = listBroadcastRecipients();
  return NextResponse.json({
    totalUniqueCustomers: stats.totalUniqueCustomers,
    emailCount: stats.emailCount,
    phoneCount: stats.phoneCount,
  });
}

export async function POST(req: NextRequest) {
  const auth = await requireAdmin(["super_admin", "manager"]);
  if ("error" in auth) return auth.error;

  try {
    const body = (await req.json()) as {
      category?: BroadcastCategory;
      title?: string;
      message?: string;
      sendWhatsApp?: boolean;
      sendEmail?: boolean;
    };

    const category: BroadcastCategory =
      body.category === "offer" || body.category === "sale" ? body.category : "new_stock";
    const title = (body.title || "").trim();
    const message = (body.message || "").trim();
    const sendWhatsApp = body.sendWhatsApp !== false;
    const sendEmail = body.sendEmail !== false;

    if (!title || !message) {
      return NextResponse.json(
        { error: "Headline title and announcement message are required." },
        { status: 400 }
      );
    }
    if (!sendWhatsApp && !sendEmail) {
      return NextResponse.json(
        { error: "Select at least one delivery channel (WhatsApp or Email)." },
        { status: 400 }
      );
    }

    const origin = req.nextUrl.origin || process.env.NEXT_PUBLIC_BASE_URL || "http://localhost:3000";
    const shopPath = category === "sale" ? "/product-category/sale" : "/shop";

    const result = await broadcastCustomerAnnouncement({
      category,
      title,
      message,
      sendWhatsApp,
      sendEmail,
      shopUrl: `${origin}${shopPath}`,
    });

    return NextResponse.json({ ok: true, result });
  } catch (err) {
    const msg = err instanceof Error ? err.message : "Failed to send customer notification.";
    return NextResponse.json({ error: msg }, { status: 500 });
  }
}

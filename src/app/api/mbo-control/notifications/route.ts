import { NextRequest, NextResponse } from "next/server";
import { requireAdmin } from "@/lib/auth";
import {
  deleteAllNotifications,
  deleteNotificationById,
  deleteNotificationsInDateRange,
} from "@/lib/store-service";

export async function DELETE(req: NextRequest) {
  const auth = await requireAdmin();
  if ("error" in auth) return auth.error;

  try {
    const body = (await req.json()) as {
      mode?: "single" | "all" | "date_range";
      id?: string;
      fromDate?: string;
      toDate?: string;
    };

    if (body.mode === "single") {
      if (!body.id) {
        return NextResponse.json({ error: "Notification id is required." }, { status: 400 });
      }
      const deleted = deleteNotificationById(body.id);
      return NextResponse.json({ ok: true, deleted });
    }

    if (body.mode === "all") {
      const deleted = deleteAllNotifications();
      return NextResponse.json({ ok: true, deleted });
    }

    if (body.mode === "date_range") {
      if (!body.fromDate || !body.toDate) {
        return NextResponse.json(
          { error: "Both fromDate and toDate are required." },
          { status: 400 }
        );
      }
      if (body.fromDate > body.toDate) {
        return NextResponse.json(
          { error: "Start date must not be later than end date." },
          { status: 400 }
        );
      }
      const deleted = deleteNotificationsInDateRange(body.fromDate, body.toDate);
      return NextResponse.json({ ok: true, deleted });
    }

    return NextResponse.json({ error: "Invalid delete mode." }, { status: 400 });
  } catch (err) {
    const msg = err instanceof Error ? err.message : "Could not delete notifications.";
    return NextResponse.json({ error: msg }, { status: 400 });
  }
}

import crypto from "node:crypto";
import { NextRequest, NextResponse } from "next/server";
import { getDb } from "@/lib/db";
import { verifyHmacSha256 } from "@/lib/webhook-signature";

export async function GET(req: NextRequest) {
  const sp = req.nextUrl.searchParams;
  const mode = sp.get("hub.mode");
  const token = sp.get("hub.verify_token") || "";
  const challenge = sp.get("hub.challenge") || "";

  let expectedToken = process.env.WHATSAPP_VERIFY_TOKEN?.trim() || "";
  if (!expectedToken) {
    const row = getDb()
      .prepare("SELECT value FROM store_settings WHERE key = 'whatsapp_verify_token'")
      .get() as { value: string } | undefined;
    expectedToken = row?.value?.trim() || "";
  }

  if (!expectedToken) {
    return NextResponse.json({ error: "WhatsApp verify token not configured." }, { status: 503 });
  }

  if (
    mode === "subscribe" &&
    token.length === expectedToken.length &&
    crypto.timingSafeEqual(Buffer.from(token), Buffer.from(expectedToken))
  ) {
    return new NextResponse(challenge, { status: 200 });
  }

  return NextResponse.json({ error: "Webhook verification failed." }, { status: 403 });
}

export async function POST(req: NextRequest) {
  try {
    const rawBody = await req.text();
    const appSecret = process.env.WHATSAPP_APP_SECRET?.trim() || "";
    if (appSecret) {
      const sig = req.headers.get("x-hub-signature-256") || "";
      if (!verifyHmacSha256(rawBody, appSecret, sig)) {
        return NextResponse.json({ error: "Invalid Meta webhook signature." }, { status: 401 });
      }
    }

    const body = JSON.parse(rawBody) as {
      entry?: {
        changes?: {
          value?: {
            statuses?: {
              id?: string;
              status?: string;
              errors?: { title?: string }[];
            }[];
          };
        }[];
      }[];
    };

    const db = getDb();
    const now = new Date().toISOString();
    let updatedCount = 0;

    for (const entry of body.entry || []) {
      for (const chg of entry.changes || []) {
        for (const st of chg.value?.statuses || []) {
          if (!st.id) continue;
          const mapped = st.status === "failed" ? "failed" : "sent";
          const errMsg = st.errors?.[0]?.title || null;
          const res = db
            .prepare(
              `UPDATE notifications
               SET status = ?, error_message = COALESCE(?, error_message), updated_at = ?
               WHERE provider_message_id = ?`
            )
            .run(mapped, errMsg, now, st.id);
          if (res.changes > 0) updatedCount += Number(res.changes);
        }
      }
    }

    return NextResponse.json({ ok: true, updatedCount });
  } catch {
    return NextResponse.json({ error: "Invalid WhatsApp webhook payload." }, { status: 400 });
  }
}

import crypto from "node:crypto";
import { NextRequest, NextResponse } from "next/server";
import { getDb, makeId } from "@/lib/db";
import {
  checkLoginRateLimit,
  getClientIp,
  hashPassword,
  recordFailedLogin,
} from "@/lib/auth";
import { sendDirectAdminPasswordEmail } from "@/lib/mailer";

function maskEmail(email: string): string {
  const parts = email.split("@");
  if (parts.length !== 2) return email;
  const local = parts[0];
  const visible = local.slice(0, Math.min(2, local.length));
  return `${visible}***@${parts[1]}`;
}

function generateRecoveryPassword(): string {
  const chars = "ABCDEFGHJKLMNPQRSTUVWXYZabcdefghijkmnpqrstuvwxyz23456789@#";
  const bytes = crypto.randomBytes(10);
  let out = "MBO-";
  for (let i = 0; i < bytes.length; i++) {
    out += chars[bytes[i] % chars.length];
  }
  return out;
}

export async function POST(req: NextRequest) {
  try {
    const ip = getClientIp(req);
    const rate = checkLoginRateLimit(`forgot-pwd:${ip}`);
    if (!rate.allowed) {
      return NextResponse.json(
        {
          error: `Too many password recovery attempts. Try again in ${Math.ceil(
            rate.retryAfterSeconds / 60
          )} minute(s).`,
        },
        { status: 429 }
      );
    }

    let body: { email?: string; mode?: "direct_email" } = {};
    try {
      body = (await req.json()) as { email?: string; mode?: "direct_email" };
    } catch {
      // Allow empty body 1-click invocation from admin login page
    }

    recordFailedLogin(`forgot-pwd:${ip}`);

    const db = getDb();
    const requestedEmail = body.email?.trim().toLowerCase() || "";

    const admin = (
      requestedEmail
        ? db
            .prepare(
              `SELECT id, username, email, name, is_active
               FROM admin_users
               WHERE lower(email) = ? AND is_active = 1
               LIMIT 1`
            )
            .get(requestedEmail)
        : db
            .prepare(
              `SELECT id, username, email, name, is_active
               FROM admin_users
               WHERE role = 'super_admin' AND is_active = 1
               ORDER BY created_at ASC
               LIMIT 1`
            )
            .get()
    ) as
      | { id: string; username: string; email: string; name: string; is_active: number }
      | undefined;

    if (!admin) {
      return NextResponse.json(
        { error: "No active administrator account found for that email address." },
        { status: 404 }
      );
    }

    const customizedRow = db
      .prepare("SELECT value FROM store_settings WHERE key = 'admin_password_customized'")
      .get() as { value: string } | undefined;
    const isImmutable =
      process.env.ADMIN_PASSWORD_IMMUTABLE === "true" && customizedRow?.value !== "true";
    const configuredSeedPassword = process.env.ADMIN_SEED_PASSWORD?.trim() || "";

    let passwordToEmail = "";
    let isTemporary = false;

    if (isImmutable && configuredSeedPassword) {
      passwordToEmail = configuredSeedPassword;
      isTemporary = false;
    } else {
      passwordToEmail = generateRecoveryPassword();
      isTemporary = true;
    }

    const origin =
      req.nextUrl.origin || process.env.NEXT_PUBLIC_SITE_URL || "http://localhost:3000";
    const loginUrl = `${origin}/mbo-control/login`;

    const mailRes = await sendDirectAdminPasswordEmail({
      toEmail: admin.email,
      adminName: admin.name,
      username: admin.username,
      passwordValue: passwordToEmail,
      loginUrl,
      isTemporary,
    });

    const now = new Date().toISOString();
    const masked = maskEmail(admin.email);

    // Log non-sensitive audit entry in notifications table
    try {
      db.prepare(
        `INSERT INTO notifications (
          id, order_db_id, order_code, channel, recipient, template_name,
          payload_json, status, provider_message_id, error_message, attempts, created_at, updated_at
        ) VALUES (?, NULL, 'ADMIN-AUTH', 'email', ?, 'admin_forgot_password', ?, ?, NULL, ?, 1, ?, ?)`
      ).run(
        makeId("notif"),
        masked,
        JSON.stringify({ adminUsername: admin.username, isTemporary }),
        mailRes.delivered ? "sent" : "failed",
        mailRes.error || null,
        now,
        now
      );
    } catch {
      // Non-fatal audit log failure
    }

    if (!mailRes.delivered) {
      return NextResponse.json(
        {
          ok: false,
          mode: mailRes.mode,
          error:
            mailRes.mode === "unconfigured"
              ? mailRes.error
              : `Could not send email via SMTP: ${mailRes.error || "Check SMTP credentials."}`,
        },
        { status: mailRes.mode === "unconfigured" ? 503 : 502 }
      );
    }

    // Only update password hash AFTER SMTP confirms delivery so admin is never locked out on mail error
    if (isTemporary) {
      const newHash = hashPassword(passwordToEmail);
      db.prepare("UPDATE admin_users SET password_hash = ? WHERE id = ?").run(
        newHash,
        admin.id
      );
      db.prepare("DELETE FROM admin_sessions WHERE admin_id = ?").run(admin.id);
    }

    return NextResponse.json({
      ok: true,
      maskedEmail: masked,
      message: `Your administrator password has been sent directly to ${masked}. Check your inbox (and spam folder).`,
    });
  } catch {
    return NextResponse.json(
      { error: "Could not process forgot password email request." },
      { status: 500 }
    );
  }
}

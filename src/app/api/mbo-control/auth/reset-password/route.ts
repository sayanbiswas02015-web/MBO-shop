import { NextRequest, NextResponse } from "next/server";
import { getDb } from "@/lib/db";
import { hashPassword, hashToken } from "@/lib/auth";

export async function POST(req: NextRequest) {
  try {
    if (process.env.ADMIN_PASSWORD_IMMUTABLE === "true") {
      return NextResponse.json(
        { error: "Administrator password is locked as immutable and cannot be changed." },
        { status: 403 }
      );
    }

    const body = (await req.json()) as { token?: string; newPassword?: string };
    const token = body.token?.trim() || "";
    const newPassword = body.newPassword || "";

    if (!token || newPassword.length < 8) {
      return NextResponse.json(
        { error: "A valid reset token and a new password (min 8 characters) are required." },
        { status: 400 }
      );
    }

    const db = getDb();
    const tokenHash = hashToken(token);
    const reqRow = db
      .prepare(
        `SELECT id, admin_id, expires_at, used_at
         FROM password_reset_requests
         WHERE token_hash = ?`
      )
      .get(tokenHash) as
      | { id: string; admin_id: string; expires_at: string; used_at: string | null }
      | undefined;

    if (!reqRow || reqRow.used_at || new Date(reqRow.expires_at).getTime() <= Date.now()) {
      return NextResponse.json(
        { error: "Reset token is invalid or has expired. Please request a new reset link." },
        { status: 400 }
      );
    }

    const now = new Date().toISOString();
    const newHash = hashPassword(newPassword);

    db.exec("BEGIN IMMEDIATE");
    try {
      db.prepare("UPDATE admin_users SET password_hash = ? WHERE id = ?").run(newHash, reqRow.admin_id);
      db.prepare("UPDATE password_reset_requests SET used_at = ? WHERE id = ?").run(now, reqRow.id);
      // Invalidate all prior active sessions for security
      db.prepare("DELETE FROM admin_sessions WHERE admin_id = ?").run(reqRow.admin_id);
      db.exec("COMMIT");
    } catch (e) {
      db.exec("ROLLBACK");
      throw e;
    }

    return NextResponse.json({
      ok: true,
      message: "Password updated securely. You can now sign in with your new password.",
    });
  } catch {
    return NextResponse.json({ error: "Failed to reset password." }, { status: 500 });
  }
}

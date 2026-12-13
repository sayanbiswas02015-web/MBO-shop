import { NextRequest, NextResponse } from "next/server";
import { getDb } from "@/lib/db";
import {
  ADMIN_COOKIE_NAME,
  checkLoginRateLimit,
  clearFailedLogins,
  createAdminSession,
  getClientIp,
  recordFailedLogin,
  verifyPassword,
} from "@/lib/auth";
import { AdminRole } from "@/types/store";

export async function POST(req: NextRequest) {
  try {
    const ip = getClientIp(req);
    const rate = checkLoginRateLimit(ip);
    if (!rate.allowed) {
      return NextResponse.json(
        {
          error: `Too many failed login attempts. Try again in ${Math.ceil(rate.retryAfterSeconds / 60)} minute(s).`,
        },
        { status: 429 }
      );
    }

    const body = (await req.json()) as { identifier?: string; password?: string };
    const identifier = body.identifier?.trim().toLowerCase() || "";
    const password = body.password || "";

    if (!password) {
      return NextResponse.json({ error: "Administrator password is required." }, { status: 400 });
    }

    const db = getDb();
    const admin = (
      identifier
        ? db
            .prepare(
              `SELECT id, username, email, name, role, password_hash, is_active
               FROM admin_users
               WHERE lower(email) = ? OR lower(username) = ?`
            )
            .get(identifier, identifier)
        : db
            .prepare(
              `SELECT id, username, email, name, role, password_hash, is_active
               FROM admin_users
               WHERE role = 'super_admin' AND is_active = 1
               ORDER BY created_at ASC
               LIMIT 1`
            )
            .get()
    ) as
      | {
          id: string;
          username: string;
          email: string;
          name: string;
          role: AdminRole;
          password_hash: string;
          is_active: number;
        }
      | undefined;

    if (!admin || !admin.is_active) {
      if (identifier && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(identifier)) {
        return NextResponse.json(
          { error: "Invalid email", code: "INVALID_EMAIL" },
          { status: 400 }
        );
      }
      const fail = recordFailedLogin(ip);
      return NextResponse.json(
        {
          error: fail.locked
            ? "Account login temporarily locked for 15 minutes due to repeated failed attempts."
            : "Invalid credentials. Register now.",
          code: fail.locked ? "LOCKED" : "UNREGISTERED_EMAIL",
        },
        { status: fail.locked ? 429 : 401 }
      );
    }

    if (!verifyPassword(password, admin.password_hash)) {
      const fail = recordFailedLogin(ip);
      return NextResponse.json(
        {
          error: fail.locked
            ? "Account login temporarily locked for 15 minutes due to repeated failed attempts."
            : `Incorrect password. ${fail.remaining} attempt(s) remaining before temporary lock.`,
          code: fail.locked ? "LOCKED" : "INCORRECT_PASSWORD",
        },
        { status: fail.locked ? 429 : 401 }
      );
    }

    clearFailedLogins(ip);
    const { token, expiresAt } = await createAdminSession(
      admin.id,
      admin.role,
      ip,
      req.headers.get("user-agent") || ""
    );

    const res = NextResponse.json({
      admin: {
        id: admin.id,
        username: admin.username,
        email: admin.email,
        name: admin.name,
        role: admin.role,
      },
    });

    const isHttps =
      req.nextUrl.protocol === "https:" || req.headers.get("x-forwarded-proto") === "https";

    res.cookies.set(ADMIN_COOKIE_NAME, token, {
      httpOnly: true,
      sameSite: "lax",
      secure: isHttps,
      path: "/",
      expires: expiresAt,
    });

    return res;
  } catch {
    return NextResponse.json({ error: "Authentication service error." }, { status: 500 });
  }
}

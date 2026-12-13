import crypto from "node:crypto";
import bcrypt from "bcryptjs";
import { SignJWT, jwtVerify } from "jose";
import { cookies } from "next/headers";
import { NextRequest } from "next/server";
import { getDb, makeId } from "./db";
import { AdminRole, AdminUserPublic } from "@/types/store";

export const ADMIN_COOKIE_NAME = "mbo_admin_session";
const MAX_LOGIN_ATTEMPTS = 5;
const LOCK_WINDOW_MS = 15 * 60 * 1000;

function getSessionSecret(): Uint8Array {
  const secret = process.env.ADMIN_SESSION_SECRET || "mbo-fallback-dev-session-secret-change-in-prod";
  return new TextEncoder().encode(secret);
}

export function hashToken(raw: string): string {
  return crypto.createHash("sha256").update(raw).digest("hex");
}

export function hashPassword(password: string): string {
  return bcrypt.hashSync(password, 10);
}

export function verifyPassword(password: string, hash: string): boolean {
  return bcrypt.compareSync(password, hash);
}

export function getClientIp(req?: NextRequest | Request): string {
  if (!req) return "unknown";
  const fwd = req.headers.get("x-forwarded-for");
  if (fwd) return fwd.split(",")[0].trim();
  const realIp = req.headers.get("x-real-ip");
  return realIp || "127.0.0.1";
}

export function checkLoginRateLimit(ipKey: string): { allowed: boolean; retryAfterSeconds: number } {
  const db = getDb();
  const row = db
    .prepare("SELECT attempts, first_attempt_at, locked_until FROM login_rate_limits WHERE ip_key = ?")
    .get(ipKey) as { attempts: number; first_attempt_at: string; locked_until: string | null } | undefined;

  if (!row) return { allowed: true, retryAfterSeconds: 0 };

  const now = Date.now();
  if (row.locked_until) {
    const lockedUntilMs = new Date(row.locked_until).getTime();
    if (lockedUntilMs > now) {
      return { allowed: false, retryAfterSeconds: Math.ceil((lockedUntilMs - now) / 1000) };
    }
    db.prepare("DELETE FROM login_rate_limits WHERE ip_key = ?").run(ipKey);
    return { allowed: true, retryAfterSeconds: 0 };
  }

  const firstMs = new Date(row.first_attempt_at).getTime();
  if (now - firstMs > LOCK_WINDOW_MS) {
    db.prepare("DELETE FROM login_rate_limits WHERE ip_key = ?").run(ipKey);
    return { allowed: true, retryAfterSeconds: 0 };
  }

  return { allowed: true, retryAfterSeconds: 0 };
}

export function recordFailedLogin(ipKey: string): { locked: boolean; remaining: number } {
  const db = getDb();
  const nowIso = new Date().toISOString();
  const row = db
    .prepare("SELECT attempts, first_attempt_at FROM login_rate_limits WHERE ip_key = ?")
    .get(ipKey) as { attempts: number; first_attempt_at: string } | undefined;

  if (!row) {
    db.prepare(
      "INSERT INTO login_rate_limits (ip_key, attempts, first_attempt_at, locked_until) VALUES (?, 1, ?, NULL)"
    ).run(ipKey, nowIso);
    return { locked: false, remaining: MAX_LOGIN_ATTEMPTS - 1 };
  }

  const nextAttempts = row.attempts + 1;
  const lockedUntil =
    nextAttempts >= MAX_LOGIN_ATTEMPTS ? new Date(Date.now() + LOCK_WINDOW_MS).toISOString() : null;

  db.prepare("UPDATE login_rate_limits SET attempts = ?, locked_until = ? WHERE ip_key = ?").run(
    nextAttempts,
    lockedUntil,
    ipKey
  );

  return {
    locked: Boolean(lockedUntil),
    remaining: Math.max(0, MAX_LOGIN_ATTEMPTS - nextAttempts),
  };
}

export function clearFailedLogins(ipKey: string) {
  const db = getDb();
  db.prepare("DELETE FROM login_rate_limits WHERE ip_key = ?").run(ipKey);
}

export async function createAdminSession(
  adminId: string,
  role: AdminRole,
  ipAddress: string,
  userAgent: string
): Promise<{ token: string; expiresAt: Date }> {
  const db = getDb();
  const sessionId = makeId("sess");
  const rawToken = crypto.randomBytes(32).toString("hex");
  const tokenHash = hashToken(rawToken);
  const now = new Date();
  const expiresAt = new Date(now.getTime() + 12 * 60 * 60 * 1000); // 12h absolute cap

  db.prepare(
    `INSERT INTO admin_sessions (id, admin_id, token_hash, expires_at, last_activity_at, ip_address, user_agent, created_at)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?)`
  ).run(sessionId, adminId, tokenHash, expiresAt.toISOString(), now.toISOString(), ipAddress, userAgent, now.toISOString());

  db.prepare("UPDATE admin_users SET last_login_at = ? WHERE id = ?").run(now.toISOString(), adminId);

  const jwt = await new SignJWT({ sid: sessionId, uid: adminId, role, tok: rawToken })
    .setProtectedHeader({ alg: "HS256" })
    .setIssuedAt()
    .setExpirationTime("12h")
    .sign(getSessionSecret());

  return { token: jwt, expiresAt };
}

function getIdleTimeoutMinutes(): number {
  const db = getDb();
  const row = db.prepare("SELECT value FROM store_settings WHERE key = 'session_idle_minutes'").get() as
    | { value: string }
    | undefined;
  const parsed = Number(row?.value || process.env.ADMIN_SESSION_IDLE_MINUTES || "30");
  return Number.isFinite(parsed) && parsed > 0 ? parsed : 30;
}

export async function getAuthenticatedAdmin(): Promise<AdminUserPublic | null> {
  try {
    const cookieStore = await cookies();
    const token = cookieStore.get(ADMIN_COOKIE_NAME)?.value;
    if (!token) return null;

    const { payload } = await jwtVerify(token, getSessionSecret());
    const sid = String(payload.sid || "");
    const rawTok = String(payload.tok || "");
    if (!sid || !rawTok) return null;

    const db = getDb();
    const sess = db
      .prepare(
        `SELECT s.id, s.admin_id, s.token_hash, s.expires_at, s.last_activity_at,
                u.username, u.email, u.name, u.role, u.is_active, u.last_login_at
         FROM admin_sessions s
         JOIN admin_users u ON u.id = s.admin_id
         WHERE s.id = ?`
      )
      .get(sid) as
      | {
          id: string;
          admin_id: string;
          token_hash: string;
          expires_at: string;
          last_activity_at: string;
          username: string;
          email: string;
          name: string;
          role: AdminRole;
          is_active: number;
          last_login_at: string | null;
        }
      | undefined;

    if (!sess || !sess.is_active) return null;
    if (sess.token_hash !== hashToken(rawTok)) return null;

    const nowMs = Date.now();
    if (new Date(sess.expires_at).getTime() <= nowMs) {
      db.prepare("DELETE FROM admin_sessions WHERE id = ?").run(sess.id);
      return null;
    }

    const idleMs = getIdleTimeoutMinutes() * 60 * 1000;
    if (nowMs - new Date(sess.last_activity_at).getTime() > idleMs) {
      db.prepare("DELETE FROM admin_sessions WHERE id = ?").run(sess.id);
      return null;
    }

    // Sliding activity update
    db.prepare("UPDATE admin_sessions SET last_activity_at = ? WHERE id = ?").run(
      new Date(nowMs).toISOString(),
      sess.id
    );

    return {
      id: sess.admin_id,
      username: sess.username,
      email: sess.email,
      name: sess.name,
      role: sess.role,
      lastLoginAt: sess.last_login_at,
    };
  } catch {
    return null;
  }
}

export async function requireAdmin(
  allowedRoles: AdminRole[] = ["super_admin", "manager", "staff"]
): Promise<{ admin: AdminUserPublic } | { error: Response }> {
  const admin = await getAuthenticatedAdmin();
  if (!admin) {
    return {
      error: Response.json({ error: "Unauthorized: Admin session required or expired." }, { status: 401 }),
    };
  }
  if (!allowedRoles.includes(admin.role)) {
    return {
      error: Response.json({ error: "Forbidden: Insufficient role permissions." }, { status: 403 }),
    };
  }
  return { admin };
}

export async function getAdminSessionIdFromCookies(): Promise<string | null> {
  try {
    const cookieStore = await cookies();
    const token = cookieStore.get(ADMIN_COOKIE_NAME)?.value;
    if (!token) return null;
    const { payload } = await jwtVerify(token, getSessionSecret());
    return payload.sid ? String(payload.sid) : null;
  } catch {
    return null;
  }
}

export async function destroyCurrentAdminSession() {
  try {
    const cookieStore = await cookies();
    const token = cookieStore.get(ADMIN_COOKIE_NAME)?.value;
    if (token) {
      const { payload } = await jwtVerify(token, getSessionSecret());
      const sid = String(payload.sid || "");
      if (sid) {
        const db = getDb();
        db.prepare("DELETE FROM admin_sessions WHERE id = ?").run(sid);
      }
    }
  } catch {
    // Ignore invalid token on logout
  }
}

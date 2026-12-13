import crypto from "node:crypto";
import { SignJWT, jwtVerify } from "jose";
import { cookies } from "next/headers";
import { NextResponse } from "next/server";
import { getDb, makeId } from "@/lib/db";
import { hashToken } from "@/lib/auth";
import {
  authenticateCustomerCredentials,
  CustomerAccountPublic,
  mapCustomerPublic,
  RawCustomerAccountRow,
  registerCustomerAccount,
  updateCustomerAccountProfile,
  verifyCustomerLogin,
} from "@/lib/customer-service";

export {
  authenticateCustomerCredentials,
  registerCustomerAccount,
  updateCustomerAccountProfile,
  verifyCustomerLogin,
};
export type { CustomerAccountPublic };

export const CUSTOMER_COOKIE_NAME = "mbo_customer_session";

function getCustomerSecret(): Uint8Array {
  const secret =
    process.env.CUSTOMER_SESSION_SECRET ||
    process.env.ADMIN_SESSION_SECRET ||
    "mbo-fallback-dev-session-secret-change-in-prod";
  return new TextEncoder().encode(`cust:${secret}`);
}

export async function createCustomerSession(
  accountId: string,
  ipAddress: string,
  userAgent: string
): Promise<{ token: string; expiresAt: Date }> {
  const db = getDb();
  const sessionId = makeId("csess");
  const rawToken = crypto.randomBytes(32).toString("hex");
  const tokenHash = hashToken(rawToken);
  const now = new Date();
  const expiresAt = new Date(now.getTime() + 14 * 24 * 60 * 60 * 1000);

  db.prepare(
    `INSERT INTO customer_sessions (id, account_id, token_hash, expires_at, ip_address, user_agent, created_at)
     VALUES (?, ?, ?, ?, ?, ?, ?)`
  ).run(sessionId, accountId, tokenHash, expiresAt.toISOString(), ipAddress, userAgent, now.toISOString());

  db.prepare("UPDATE customer_accounts SET last_login_at = ?, updated_at = ? WHERE id = ?").run(
    now.toISOString(),
    now.toISOString(),
    accountId
  );

  const jwt = await new SignJWT({ sid: sessionId, uid: accountId, tok: rawToken })
    .setProtectedHeader({ alg: "HS256" })
    .setIssuedAt()
    .setExpirationTime("14d")
    .sign(getCustomerSecret());

  return { token: jwt, expiresAt };
}

export async function getCustomerFromCookies(): Promise<CustomerAccountPublic | null> {
  try {
    const cookieStore = await cookies();
    const rawJwt = cookieStore.get(CUSTOMER_COOKIE_NAME)?.value;
    if (!rawJwt) return null;

    const verified = await jwtVerify(rawJwt, getCustomerSecret());
    const { sid, uid, tok } = verified.payload as { sid?: string; uid?: string; tok?: string };
    if (!sid || !uid || !tok) return null;

    const db = getDb();
    const sess = db
      .prepare(
        `SELECT ca.*, cs.token_hash, cs.expires_at
         FROM customer_sessions cs
         JOIN customer_accounts ca ON ca.id = cs.account_id
         WHERE cs.id = ? AND ca.id = ? AND ca.is_active = 1`
      )
      .get(sid, uid) as (RawCustomerAccountRow & { token_hash: string; expires_at: string }) | undefined;

    if (!sess) return null;
    if (sess.token_hash !== hashToken(tok)) return null;
    if (new Date(sess.expires_at).getTime() <= Date.now()) {
      db.prepare("DELETE FROM customer_sessions WHERE id = ?").run(sid);
      return null;
    }

    return mapCustomerPublic(sess);
  } catch {
    return null;
  }
}

export async function requireCustomer(): Promise<
  { customer: CustomerAccountPublic } | { error: NextResponse }
> {
  const customer = await getCustomerFromCookies();
  if (!customer) {
    return {
      error: NextResponse.json(
        { error: "Customer login required. Please sign in to continue.", requiresAuth: true },
        { status: 401 }
      ),
    };
  }
  return { customer };
}

export async function revokeCustomerSessionFromCookies(): Promise<void> {
  try {
    const cookieStore = await cookies();
    const rawJwt = cookieStore.get(CUSTOMER_COOKIE_NAME)?.value;
    if (!rawJwt) return;
    const verified = await jwtVerify(rawJwt, getCustomerSecret());
    const { sid } = verified.payload as { sid?: string };
    if (sid) {
      getDb().prepare("DELETE FROM customer_sessions WHERE id = ?").run(sid);
    }
  } catch {
    // ignore invalid token
  }
}

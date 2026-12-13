import crypto from "node:crypto";
import bcrypt from "bcryptjs";
import { getDb, makeId } from "@/lib/db";
import type { AdminCustomerRecord } from "@/types/store";

export interface CustomerAccountPublic {
  id: string;
  customerId: string | null;
  name: string;
  email: string;
  phone: string;
  address: string;
  city: string;
  state: string;
  pinCode: string;
  wishlist: string[];
  lastLoginAt: string | null;
  createdAt: string;
}

export interface RawCustomerAccountRow {
  id: string;
  customer_id: string | null;
  name: string;
  email: string;
  phone: string;
  password_hash: string;
  address: string;
  city: string;
  state: string;
  pin_code: string;
  wishlist_json: string;
  is_active: number;
  last_login_at: string | null;
  created_at: string;
}

export function mapCustomerPublic(row: RawCustomerAccountRow): CustomerAccountPublic {
  let wishlist: string[] = [];
  try {
    const parsed = JSON.parse(row.wishlist_json || "[]");
    if (Array.isArray(parsed)) wishlist = parsed.map(String);
  } catch {
    wishlist = [];
  }

  return {
    id: row.id,
    customerId: row.customer_id,
    name: row.name,
    email: row.email,
    phone: row.phone,
    address: row.address,
    city: row.city,
    state: row.state,
    pinCode: row.pin_code,
    wishlist,
    lastLoginAt: row.last_login_at,
    createdAt: row.created_at,
  };
}

export function registerCustomerAccount(input: {
  name: string;
  email: string;
  phone?: string;
  password: string;
  address?: string;
  city?: string;
  state?: string;
  pinCode?: string;
}): CustomerAccountPublic {
  const db = getDb();
  const cleanEmail = input.email.trim().toLowerCase();
  const cleanName = input.name.trim();
  const cleanPhone = (input.phone || "").trim();

  if (!cleanEmail || !cleanEmail.includes("@")) {
    throw new Error("A valid email address is required.");
  }
  if (!cleanName) {
    throw new Error("Full name is required.");
  }
  if (!input.password || input.password.length < 6) {
    throw new Error("Password must be at least 6 characters long.");
  }

  const existing = db
    .prepare("SELECT id FROM customer_accounts WHERE lower(email) = ?")
    .get(cleanEmail) as { id: string } | undefined;
  if (existing) {
    throw new Error("An account with this email already exists. Please sign in instead.");
  }

  const now = new Date().toISOString();
  const pwHash = bcrypt.hashSync(input.password, 10);
  const accountId = makeId("cacct");

  db.exec("BEGIN IMMEDIATE");
  try {
    const custRow = db
      .prepare("SELECT id FROM customers WHERE lower(email) = ?")
      .get(cleanEmail) as { id: string } | undefined;
    let customerId = custRow?.id || null;

    if (!customerId) {
      customerId = makeId("cust");
      db.prepare(
        `INSERT INTO customers (id, name, email, phone, whatsapp, address, city, state, pin_code, created_at, updated_at)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`
      ).run(
        customerId,
        cleanName,
        cleanEmail,
        cleanPhone,
        cleanPhone,
        (input.address || "").trim(),
        (input.city || "").trim(),
        (input.state || "West Bengal").trim(),
        (input.pinCode || "").trim(),
        now,
        now
      );
    }

    db.prepare(
      `INSERT INTO customer_accounts (
        id, customer_id, name, email, phone, password_hash, address, city, state, pin_code,
        wishlist_json, is_active, last_login_at, created_at, updated_at
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, '[]', 1, ?, ?, ?)`
    ).run(
      accountId,
      customerId,
      cleanName,
      cleanEmail,
      cleanPhone,
      pwHash,
      (input.address || "").trim(),
      (input.city || "").trim(),
      (input.state || "West Bengal").trim(),
      (input.pinCode || "").trim(),
      now,
      now,
      now
    );
    db.exec("COMMIT");
  } catch (err) {
    db.exec("ROLLBACK");
    throw err;
  }

  const created = db
    .prepare("SELECT * FROM customer_accounts WHERE id = ?")
    .get(accountId) as unknown as RawCustomerAccountRow;
  return mapCustomerPublic(created);
}

export type CustomerLoginCheckResult =
  | { ok: true; account: CustomerAccountPublic }
  | {
      ok: false;
      code: "INVALID_EMAIL" | "UNREGISTERED_EMAIL" | "INCORRECT_PASSWORD";
      status: number;
      error: string;
    };

export function verifyCustomerLogin(
  email: string,
  password: string
): CustomerLoginCheckResult {
  const db = getDb();
  const cleanEmail = (email || "").trim().toLowerCase();
  if (!cleanEmail || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(cleanEmail)) {
    return {
      ok: false,
      code: "INVALID_EMAIL",
      status: 400,
      error: "Invalid email",
    };
  }

  const row = db
    .prepare("SELECT * FROM customer_accounts WHERE lower(email) = ? AND is_active = 1")
    .get(cleanEmail) as unknown as RawCustomerAccountRow | undefined;

  if (!row) {
    return {
      ok: false,
      code: "UNREGISTERED_EMAIL",
      status: 401,
      error: "Invalid credentials. Register now.",
    };
  }

  if (!password || !bcrypt.compareSync(password, row.password_hash)) {
    return {
      ok: false,
      code: "INCORRECT_PASSWORD",
      status: 401,
      error: "Incorrect password",
    };
  }

  return { ok: true, account: mapCustomerPublic(row) };
}

export function authenticateCustomerCredentials(
  email: string,
  password: string
): CustomerAccountPublic | null {
  const res = verifyCustomerLogin(email, password);
  return res.ok ? res.account : null;
}

export function updateCustomerAccountProfile(
  accountId: string,
  patch: Partial<{
    name: string;
    phone: string;
    address: string;
    city: string;
    state: string;
    pinCode: string;
    wishlist: string[];
  }>
): CustomerAccountPublic {
  const db = getDb();
  const row = db
    .prepare("SELECT * FROM customer_accounts WHERE id = ?")
    .get(accountId) as unknown as RawCustomerAccountRow | undefined;
  if (!row) throw new Error("Customer account not found.");

  const now = new Date().toISOString();
  const nextName = (patch.name ?? row.name).trim();
  const nextPhone = (patch.phone ?? row.phone).trim();
  const nextAddress = (patch.address ?? row.address).trim();
  const nextCity = (patch.city ?? row.city).trim();
  const nextState = (patch.state ?? row.state).trim();
  const nextPin = (patch.pinCode ?? row.pin_code).trim();
  const nextWishlist =
    patch.wishlist !== undefined
      ? JSON.stringify(Array.from(new Set(patch.wishlist.map(String))))
      : row.wishlist_json;

  db.exec("BEGIN IMMEDIATE");
  try {
    db.prepare(
      `UPDATE customer_accounts
       SET name = ?, phone = ?, address = ?, city = ?, state = ?, pin_code = ?, wishlist_json = ?, updated_at = ?
       WHERE id = ?`
    ).run(
      nextName,
      nextPhone,
      nextAddress,
      nextCity,
      nextState,
      nextPin,
      nextWishlist,
      now,
      accountId
    );

    if (row.customer_id) {
      db.prepare(
        `UPDATE customers
         SET name = ?, phone = ?, whatsapp = ?, address = ?, city = ?, state = ?, pin_code = ?, updated_at = ?
         WHERE id = ?`
      ).run(
        nextName,
        nextPhone,
        nextPhone,
        nextAddress,
        nextCity,
        nextState,
        nextPin,
        now,
        row.customer_id
      );
    }
    db.exec("COMMIT");
  } catch (err) {
    db.exec("ROLLBACK");
    throw err;
  }

  const updated = db
    .prepare("SELECT * FROM customer_accounts WHERE id = ?")
    .get(accountId) as unknown as RawCustomerAccountRow;
  return mapCustomerPublic(updated);
}

export class CustomerConflictError extends Error {
  status = 409;
}

export function registerCustomerByAdmin(input: {
  name: string;
  email: string;
  phone: string;
  whatsapp?: string;
  address?: string;
  city?: string;
  state?: string;
  pinCode?: string;
  password?: string;
}): AdminCustomerRecord {
  const db = getDb();
  const cleanName = (input.name || "").trim();
  const cleanEmail = (input.email || "").trim().toLowerCase();
  const cleanPhone = (input.phone || "").trim();
  const cleanWhatsapp = (input.whatsapp || input.phone || "").trim();
  const cleanAddress = (input.address || "").trim();
  const cleanCity = (input.city || "").trim();
  const cleanState = (input.state || "West Bengal").trim();
  const cleanPin = (input.pinCode || "").trim();
  const cleanPassword = (input.password || "").trim();

  if (!cleanName) {
    throw new Error("Customer full name is required.");
  }
  if (!cleanEmail || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(cleanEmail)) {
    throw new Error("A valid email address is required.");
  }
  if (!cleanPhone || cleanPhone.replace(/\D/g, "").length < 7) {
    throw new Error("A valid phone / WhatsApp number is required.");
  }
  if (cleanPassword && cleanPassword.length < 6) {
    throw new Error("Optional storefront password must be at least 6 characters long.");
  }

  const existingCust = db
    .prepare("SELECT id FROM customers WHERE lower(email) = ?")
    .get(cleanEmail) as { id: string } | undefined;
  if (existingCust) {
    throw new CustomerConflictError("A customer with this email already exists.");
  }

  if (cleanPassword) {
    const existingAcct = db
      .prepare("SELECT id FROM customer_accounts WHERE lower(email) = ?")
      .get(cleanEmail) as { id: string } | undefined;
    if (existingAcct) {
      throw new CustomerConflictError("A storefront account with this email already exists.");
    }
  }

  const now = new Date().toISOString();
  const customerId = makeId("cust");

  db.exec("BEGIN IMMEDIATE");
  try {
    db.prepare(
      `INSERT INTO customers (id, name, email, phone, whatsapp, address, city, state, pin_code, created_at, updated_at)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`
    ).run(
      customerId,
      cleanName,
      cleanEmail,
      cleanPhone,
      cleanWhatsapp,
      cleanAddress,
      cleanCity,
      cleanState,
      cleanPin,
      now,
      now
    );

    if (cleanPassword) {
      const pwHash = bcrypt.hashSync(cleanPassword, 10);
      db.prepare(
        `INSERT INTO customer_accounts (
          id, customer_id, name, email, phone, password_hash, address, city, state, pin_code,
          wishlist_json, is_active, last_login_at, created_at, updated_at
        ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, '[]', 1, NULL, ?, ?)`
      ).run(
        makeId("cacct"),
        customerId,
        cleanName,
        cleanEmail,
        cleanPhone,
        pwHash,
        cleanAddress,
        cleanCity,
        cleanState,
        cleanPin,
        now,
        now
      );
    }

    db.exec("COMMIT");
  } catch (err) {
    db.exec("ROLLBACK");
    throw err;
  }

  return {
    id: customerId,
    name: cleanName,
    email: cleanEmail,
    phone: cleanPhone,
    whatsapp: cleanWhatsapp,
    address: cleanAddress,
    city: cleanCity,
    state: cleanState,
    pinCode: cleanPin,
    orderCount: 0,
    totalSpent: 0,
    lastOrderAt: null,
    hasAccount: Boolean(cleanPassword),
  };
}

export function deleteCustomerById(customerId: string):
  | { ok: true; name: string; email: string }
  | { ok: false; status: number; error: string } {
  const db = getDb();
  const cleanId = (customerId || "").trim();
  if (!cleanId) {
    return { ok: false, status: 400, error: "Customer ID is required." };
  }

  const row = db
    .prepare("SELECT id, name, email FROM customers WHERE id = ?")
    .get(cleanId) as { id: string; name: string; email: string } | undefined;
  if (!row) {
    return { ok: false, status: 404, error: "Customer not found." };
  }

  db.exec("BEGIN IMMEDIATE");
  try {
    db.prepare("DELETE FROM customer_accounts WHERE customer_id = ? OR lower(email) = lower(?)").run(
      row.id,
      row.email
    );
    db.prepare("DELETE FROM customers WHERE id = ?").run(row.id);
    db.exec("COMMIT");
  } catch (err) {
    db.exec("ROLLBACK");
    throw err;
  }

  return { ok: true, name: row.name, email: row.email };
}

const OTP_TTL_MINUTES = 10;
const MAX_OTP_ATTEMPTS = 5;

function sha256Hex(raw: string): string {
  return crypto.createHash("sha256").update(raw).digest("hex");
}

function timingSafeHexEqual(a: string, b: string): boolean {
  const bufA = Buffer.from(a, "hex");
  const bufB = Buffer.from(b, "hex");
  if (bufA.length !== bufB.length) return false;
  return crypto.timingSafeEqual(bufA, bufB);
}

function ensureCustomerOtpTable() {
  const db = getDb();
  db.exec(`
    CREATE TABLE IF NOT EXISTS customer_password_otps (
      id TEXT PRIMARY KEY,
      account_id TEXT NOT NULL REFERENCES customer_accounts(id) ON DELETE CASCADE,
      email TEXT NOT NULL,
      otp_hash TEXT NOT NULL,
      reset_token_hash TEXT,
      attempts INTEGER NOT NULL DEFAULT 0,
      verified_at TEXT,
      consumed_at TEXT,
      expires_at TEXT NOT NULL,
      created_at TEXT NOT NULL
    );
    CREATE INDEX IF NOT EXISTS idx_cust_otp_email ON customer_password_otps(email, created_at DESC);
  `);
}

export function issueCustomerPasswordOtp(email: string):
  | {
      ok: true;
      otpId: string;
      otpCode: string;
      expiresMinutes: number;
      account: { id: string; name: string; email: string };
    }
  | { ok: false; status: number; error: string } {
  ensureCustomerOtpTable();
  const db = getDb();
  const cleanEmail = (email || "").trim().toLowerCase();
  if (!cleanEmail || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(cleanEmail)) {
    return { ok: false, status: 400, error: "Please enter a valid registered email address." };
  }

  const acct = db
    .prepare(
      `SELECT id, name, email
       FROM customer_accounts
       WHERE lower(email) = ? AND is_active = 1
       LIMIT 1`
    )
    .get(cleanEmail) as { id: string; name: string; email: string } | undefined;

  if (!acct) {
    return {
      ok: false,
      status: 404,
      error: "No registered customer account found for this email address.",
    };
  }

  const otpCode = String(crypto.randomInt(100000, 1000000));
  const otpHash = sha256Hex(`${cleanEmail}:${otpCode}`);
  const now = new Date();
  const expiresAt = new Date(now.getTime() + OTP_TTL_MINUTES * 60 * 1000).toISOString();
  const otpId = makeId("cotp");

  db.exec("BEGIN IMMEDIATE");
  try {
    // Invalidate older unconsumed OTPs for this customer account
    db.prepare(
      "DELETE FROM customer_password_otps WHERE account_id = ? AND consumed_at IS NULL"
    ).run(acct.id);

    db.prepare(
      `INSERT INTO customer_password_otps (
        id, account_id, email, otp_hash, reset_token_hash, attempts, verified_at, consumed_at, expires_at, created_at
      ) VALUES (?, ?, ?, ?, NULL, 0, NULL, NULL, ?, ?)`
    ).run(otpId, acct.id, cleanEmail, otpHash, expiresAt, now.toISOString());
    db.exec("COMMIT");
  } catch (err) {
    db.exec("ROLLBACK");
    throw err;
  }

  return {
    ok: true,
    otpId,
    otpCode,
    expiresMinutes: OTP_TTL_MINUTES,
    account: acct,
  };
}

export function deleteCustomerPasswordOtp(otpId: string) {
  ensureCustomerOtpTable();
  getDb().prepare("DELETE FROM customer_password_otps WHERE id = ?").run(otpId);
}

export function verifyCustomerPasswordOtp(
  email: string,
  otp: string
):
  | { ok: true; email: string; resetToken: string }
  | { ok: false; status: number; error: string } {
  ensureCustomerOtpTable();
  const db = getDb();
  const cleanEmail = (email || "").trim().toLowerCase();
  const cleanOtp = (otp || "").trim();

  if (!cleanEmail || !/^\d{6}$/.test(cleanOtp)) {
    return { ok: false, status: 400, error: "Enter a valid 6-digit OTP code." };
  }

  const row = db
    .prepare(
      `SELECT id, account_id, email, otp_hash, attempts, verified_at, consumed_at, expires_at
       FROM customer_password_otps
       WHERE lower(email) = ? AND consumed_at IS NULL
       ORDER BY created_at DESC
       LIMIT 1`
    )
    .get(cleanEmail) as
    | {
        id: string;
        account_id: string;
        email: string;
        otp_hash: string;
        attempts: number;
        verified_at: string | null;
        consumed_at: string | null;
        expires_at: string;
      }
    | undefined;

  if (!row) {
    return {
      ok: false,
      status: 404,
      error: "No active OTP request found. Please request a new OTP.",
    };
  }

  if (new Date(row.expires_at).getTime() <= Date.now()) {
    db.prepare("DELETE FROM customer_password_otps WHERE id = ?").run(row.id);
    return { ok: false, status: 400, error: "This OTP has expired. Please request a new OTP." };
  }

  if (row.attempts >= MAX_OTP_ATTEMPTS) {
    db.prepare("DELETE FROM customer_password_otps WHERE id = ?").run(row.id);
    return {
      ok: false,
      status: 429,
      error: "Too many incorrect OTP attempts. Please request a fresh OTP.",
    };
  }

  const expectedHash = sha256Hex(`${cleanEmail}:${cleanOtp}`);
  if (!timingSafeHexEqual(row.otp_hash, expectedHash)) {
    const nextAttempts = row.attempts + 1;
    db.prepare("UPDATE customer_password_otps SET attempts = ? WHERE id = ?").run(
      nextAttempts,
      row.id
    );
    const remaining = Math.max(0, MAX_OTP_ATTEMPTS - nextAttempts);
    if (remaining === 0) {
      db.prepare("DELETE FROM customer_password_otps WHERE id = ?").run(row.id);
      return {
        ok: false,
        status: 429,
        error: "Too many incorrect OTP attempts. Please request a fresh OTP.",
      };
    }
    return {
      ok: false,
      status: 400,
      error: `Invalid OTP. ${remaining} attempt(s) remaining.`,
    };
  }

  const resetToken = crypto.randomBytes(32).toString("hex");
  const resetTokenHash = sha256Hex(resetToken);
  const now = new Date();
  const extendedExpiry = new Date(now.getTime() + OTP_TTL_MINUTES * 60 * 1000).toISOString();

  db.prepare(
    `UPDATE customer_password_otps
     SET reset_token_hash = ?, verified_at = ?, expires_at = ?
     WHERE id = ?`
  ).run(resetTokenHash, now.toISOString(), extendedExpiry, row.id);

  return { ok: true, email: row.email, resetToken };
}

export function resetCustomerPasswordWithToken(input: {
  email: string;
  resetToken: string;
  newPassword: string;
}):
  | { ok: true; email: string }
  | { ok: false; status: number; error: string } {
  ensureCustomerOtpTable();
  const db = getDb();
  const cleanEmail = (input.email || "").trim().toLowerCase();
  const cleanToken = (input.resetToken || "").trim();
  const newPassword = input.newPassword || "";

  if (!cleanEmail || !cleanToken) {
    return {
      ok: false,
      status: 400,
      error: "OTP verification is required before creating a new password.",
    };
  }
  if (newPassword.length < 6) {
    return { ok: false, status: 400, error: "New password must be at least 6 characters long." };
  }

  const row = db
    .prepare(
      `SELECT id, account_id, email, reset_token_hash, verified_at, consumed_at, expires_at
       FROM customer_password_otps
       WHERE lower(email) = ? AND consumed_at IS NULL AND verified_at IS NOT NULL
       ORDER BY created_at DESC
       LIMIT 1`
    )
    .get(cleanEmail) as
    | {
        id: string;
        account_id: string;
        email: string;
        reset_token_hash: string | null;
        verified_at: string | null;
        consumed_at: string | null;
        expires_at: string;
      }
    | undefined;

  if (!row || !row.reset_token_hash) {
    return {
      ok: false,
      status: 400,
      error: "Invalid or unverified password reset session. Please verify OTP again.",
    };
  }

  if (new Date(row.expires_at).getTime() <= Date.now()) {
    db.prepare("DELETE FROM customer_password_otps WHERE id = ?").run(row.id);
    return {
      ok: false,
      status: 400,
      error: "Reset session expired. Please request a new OTP.",
    };
  }

  if (!timingSafeHexEqual(row.reset_token_hash, sha256Hex(cleanToken))) {
    return { ok: false, status: 400, error: "Invalid OTP verification token." };
  }

  const now = new Date().toISOString();
  const pwHash = bcrypt.hashSync(newPassword, 10);

  db.exec("BEGIN IMMEDIATE");
  try {
    db.prepare(
      "UPDATE customer_accounts SET password_hash = ?, updated_at = ? WHERE id = ?"
    ).run(pwHash, now, row.account_id);
    db.prepare("UPDATE customer_password_otps SET consumed_at = ? WHERE id = ?").run(now, row.id);
    db.prepare("DELETE FROM customer_sessions WHERE account_id = ?").run(row.account_id);
    db.exec("COMMIT");
  } catch (err) {
    db.exec("ROLLBACK");
    throw err;
  }

  return { ok: true, email: row.email };
}

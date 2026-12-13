import bcrypt from "bcryptjs";
import { getDb } from "@/lib/db";
import type { AdminRole, AdminUserPublic } from "@/types/store";

interface RawAdminUserRow {
  id: string;
  username: string;
  email: string;
  name: string;
  role: AdminRole;
  password_hash: string;
  is_active: number;
  last_login_at: string | null;
}

function mapAdminPublic(row: RawAdminUserRow): AdminUserPublic {
  return {
    id: row.id,
    username: row.username,
    email: row.email,
    name: row.name,
    role: row.role,
    lastLoginAt: row.last_login_at,
  };
}

export class AdminAuthError extends Error {
  status: number;
  constructor(message: string, status = 400) {
    super(message);
    this.status = status;
  }
}

export function changeAdminRegisteredEmail(input: {
  adminId: string;
  currentPassword: string;
  newEmail: string;
}): AdminUserPublic {
  const db = getDb();
  const cleanEmail = (input.newEmail || "").trim().toLowerCase();
  const currentPassword = input.currentPassword || "";

  if (!cleanEmail || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(cleanEmail)) {
    throw new AdminAuthError("Please enter a valid new email address.", 400);
  }
  if (!currentPassword) {
    throw new AdminAuthError("Current administrator password is required to change email.", 400);
  }

  const admin = db
    .prepare(
      "SELECT id, username, email, name, role, password_hash, is_active, last_login_at FROM admin_users WHERE id = ?"
    )
    .get(input.adminId) as unknown as RawAdminUserRow | undefined;

  if (!admin || !admin.is_active) {
    throw new AdminAuthError("Administrator account not found.", 404);
  }

  if (!bcrypt.compareSync(currentPassword, admin.password_hash)) {
    throw new AdminAuthError("Current administrator password is incorrect.", 401);
  }

  if (admin.email.toLowerCase() === cleanEmail) {
    throw new AdminAuthError("New email matches your current registered email.", 400);
  }

  const conflict = db
    .prepare("SELECT id FROM admin_users WHERE lower(email) = ? AND id != ?")
    .get(cleanEmail, admin.id) as unknown as { id: string } | undefined;
  if (conflict) {
    throw new AdminAuthError("That email address is already registered to another admin.", 409);
  }

  db.prepare("UPDATE admin_users SET email = ? WHERE id = ?").run(cleanEmail, admin.id);

  const updated = db
    .prepare(
      "SELECT id, username, email, name, role, password_hash, is_active, last_login_at FROM admin_users WHERE id = ?"
    )
    .get(admin.id) as unknown as RawAdminUserRow;
  return mapAdminPublic(updated);
}

export function changeAdminPassword(input: {
  adminId: string;
  currentPassword: string;
  newPassword: string;
  keepSessionId?: string | null;
}): { ok: true; revokedOtherSessions: number } {
  const db = getDb();
  const currentPassword = input.currentPassword || "";
  const newPassword = input.newPassword || "";

  if (!currentPassword) {
    throw new AdminAuthError("Current password is required.", 400);
  }
  if (newPassword.length < 8) {
    throw new AdminAuthError("New password must be at least 8 characters long.", 400);
  }

  const admin = db
    .prepare("SELECT id, password_hash, is_active FROM admin_users WHERE id = ?")
    .get(input.adminId) as unknown as { id: string; password_hash: string; is_active: number } | undefined;

  if (!admin || !admin.is_active) {
    throw new AdminAuthError("Administrator account not found.", 404);
  }

  if (!bcrypt.compareSync(currentPassword, admin.password_hash)) {
    throw new AdminAuthError("Current password is incorrect.", 401);
  }

  if (bcrypt.compareSync(newPassword, admin.password_hash)) {
    throw new AdminAuthError("New password must be different from your current password.", 400);
  }

  const newHash = bcrypt.hashSync(newPassword, 10);
  const now = new Date().toISOString();
  let revokedOtherSessions = 0;

  db.exec("BEGIN IMMEDIATE");
  try {
    db.prepare("UPDATE admin_users SET password_hash = ? WHERE id = ?").run(newHash, admin.id);
    db.prepare(
      `INSERT INTO store_settings (key, value, updated_at) VALUES ('admin_password_customized', 'true', ?)
       ON CONFLICT(key) DO UPDATE SET value = 'true', updated_at = excluded.updated_at`
    ).run(now);

    if (input.keepSessionId) {
      const delRes = db
        .prepare("DELETE FROM admin_sessions WHERE admin_id = ? AND id != ?")
        .run(admin.id, input.keepSessionId);
      revokedOtherSessions = Number(delRes.changes || 0);
    } else {
      const delRes = db
        .prepare("DELETE FROM admin_sessions WHERE admin_id = ?")
        .run(admin.id);
      revokedOtherSessions = Number(delRes.changes || 0);
    }
    db.exec("COMMIT");
  } catch (err) {
    db.exec("ROLLBACK");
    throw err;
  }

  return { ok: true, revokedOtherSessions };
}

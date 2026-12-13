import { describe, it } from "node:test";
import assert from "node:assert/strict";
import bcrypt from "bcryptjs";
import { getDb } from "../src/lib/db";
import {
  AdminAuthError,
  changeAdminPassword,
  changeAdminRegisteredEmail,
} from "../src/lib/admin-account-service";

describe("Admin Account Email & Password Updates", () => {
  it("changes registered email with password check and changes password persistently while preserving active session", () => {
    const db = getDb();
    const id = `admin-test-${Date.now()}`;
    const origEmail = `orig.${Date.now()}@example.com`;
    const nextEmail = `updated.${Date.now()}@example.com`;
    const now = new Date().toISOString();

    const prevCustomFlag = db
      .prepare("SELECT value FROM store_settings WHERE key = 'admin_password_customized'")
      .get() as { value: string } | undefined;

    try {
      db.prepare(
        `INSERT INTO admin_users (id, username, email, name, role, password_hash, is_active, created_at)
         VALUES (?, ?, ?, 'Test Admin', 'staff', ?, 1, ?)`
      ).run(id, `u_${Date.now()}`, origEmail, bcrypt.hashSync("InitPass#123", 10), now);

      // Two active sessions for this admin
      db.prepare(
        `INSERT INTO admin_sessions (id, admin_id, token_hash, expires_at, last_activity_at, created_at)
         VALUES ('sess-keep', ?, 'h1', '2099-01-01T00:00:00.000Z', ?, ?),
                ('sess-old', ?, 'h2', '2099-01-01T00:00:00.000Z', ?, ?)`
      ).run(id, now, now, id, now, now);

      // Wrong password rejected for email change
      assert.throws(
        () =>
          changeAdminRegisteredEmail({
            adminId: id,
            currentPassword: "WrongPassword",
            newEmail: nextEmail,
          }),
        (err: unknown) => err instanceof AdminAuthError && err.status === 401
      );

      // Valid password changes email
      const afterEmail = changeAdminRegisteredEmail({
        adminId: id,
        currentPassword: "InitPass#123",
        newEmail: nextEmail,
      });
      assert.equal(afterEmail.email, nextEmail);

      // Wrong current password rejected for password change
      assert.throws(
        () =>
          changeAdminPassword({
            adminId: id,
            currentPassword: "BadPassword",
            newPassword: "NewStrongPass#456",
            keepSessionId: "sess-keep",
          }),
        (err: unknown) => err instanceof AdminAuthError && err.status === 401
      );

      // Valid password change updates hash and revokes older session only
      const pwdRes = changeAdminPassword({
        adminId: id,
        currentPassword: "InitPass#123",
        newPassword: "NewStrongPass#456",
        keepSessionId: "sess-keep",
      });
      assert.equal(pwdRes.ok, true);
      assert.equal(pwdRes.revokedOtherSessions, 1);

      const row = db
        .prepare("SELECT email, password_hash FROM admin_users WHERE id = ?")
        .get(id) as { email: string; password_hash: string };
      assert.equal(row.email, nextEmail);
      assert.equal(bcrypt.compareSync("NewStrongPass#456", row.password_hash), true);

      const remainingSessions = db
        .prepare("SELECT id FROM admin_sessions WHERE admin_id = ?")
        .all(id) as { id: string }[];
      assert.deepEqual(
        remainingSessions.map((s) => s.id),
        ["sess-keep"]
      );
    } finally {
      db.prepare("DELETE FROM admin_sessions WHERE admin_id = ?").run(id);
      db.prepare("DELETE FROM admin_users WHERE id = ?").run(id);
      if (prevCustomFlag) {
        db.prepare("UPDATE store_settings SET value = ? WHERE key = 'admin_password_customized'").run(
          prevCustomFlag.value
        );
      } else {
        db.prepare("DELETE FROM store_settings WHERE key = 'admin_password_customized'").run();
      }
    }
  });
});

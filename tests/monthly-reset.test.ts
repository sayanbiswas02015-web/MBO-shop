import { describe, it } from "node:test";
import assert from "node:assert/strict";
import bcrypt from "bcryptjs";
import { getDb } from "../src/lib/db";
import {
  deleteMonthlyResetBin,
  MonthlyResetError,
  performMonthlyReset,
  restoreMonthlyResetBin,
} from "../src/lib/monthly-reset-service";

describe("Monthly Reset & Bin Restoration (Admin Password Protected)", () => {
  it("requires valid admin password, clears all stock to 0 & archives transactions/shipments, and restores losslessly from bin", () => {
    const db = getDb();
    const adminId = `reset-test-admin-${Date.now()}`;
    const adminPass = "ResetTest#Pass2026";
    const now = new Date().toISOString();
    let createdBinId: string | null = null;

    const beforeProductsTotal = Number(
      (db.prepare("SELECT COALESCE(SUM(stock), 0) as total FROM products").get() as { total: number }).total
    );
    const beforeOrdersCount = Number(
      (db.prepare("SELECT COUNT(*) as cnt FROM orders").get() as { cnt: number }).cnt
    );
    const beforeMovementsCount = Number(
      (db.prepare("SELECT COUNT(*) as cnt FROM inventory_movements").get() as { cnt: number }).cnt
    );

    try {
      db.prepare(
        `INSERT INTO admin_users (id, username, email, name, role, password_hash, is_active, created_at)
         VALUES (?, ?, ?, 'Reset Tester', 'super_admin', ?, 1, ?)`
      ).run(adminId, `reset_${Date.now()}`, `reset.${Date.now()}@example.com`, bcrypt.hashSync(adminPass, 10), now);

      // 1. Rejects wrong admin password without clearing anything
      assert.throws(
        () =>
          performMonthlyReset({
            adminId,
            currentPassword: "WrongPassword!",
            resetMonth: "2026-12",
          }),
        (err: unknown) => err instanceof MonthlyResetError && err.status === 401
      );

      assert.equal(
        Number((db.prepare("SELECT COALESCE(SUM(stock), 0) as total FROM products").get() as { total: number }).total),
        beforeProductsTotal
      );

      // 2. Clears all stock to 0 & moves transaction + shipment history to monthly bin
      const bin = performMonthlyReset({
        adminId,
        currentPassword: adminPass,
        resetMonth: "2026-12",
      });
      createdBinId = bin.id;

      assert.equal(bin.resetMonth, "2026-12");
      assert.equal(bin.status, "in_bin");
      assert.equal(bin.summary.ordersCount, beforeOrdersCount);
      assert.equal(bin.summary.totalStockUnitsCleared, beforeProductsTotal);

      assert.equal(
        Number((db.prepare("SELECT COALESCE(SUM(stock), 0) as total FROM products").get() as { total: number }).total),
        0
      );
      assert.equal(
        Number((db.prepare("SELECT COALESCE(SUM(stock), 0) as total FROM product_variations").get() as { total: number }).total),
        0
      );
      assert.equal(
        Number((db.prepare("SELECT COALESCE(SUM(stock_qty), 0) as total FROM billing_items").get() as { total: number }).total),
        0
      );
      assert.equal(
        Number((db.prepare("SELECT COUNT(*) as cnt FROM orders").get() as { cnt: number }).cnt),
        0
      );
      assert.equal(
        Number((db.prepare("SELECT COUNT(*) as cnt FROM payments").get() as { cnt: number }).cnt),
        0
      );
      assert.equal(
        Number((db.prepare("SELECT COUNT(*) as cnt FROM inventory_movements").get() as { cnt: number }).cnt),
        0
      );

      // 3. Rejects restore with wrong password
      assert.throws(
        () =>
          restoreMonthlyResetBin({
            binId: bin.id,
            adminId,
            currentPassword: "BadPassword",
          }),
        (err: unknown) => err instanceof MonthlyResetError && err.status === 401
      );

      // 4. Restores everything back losslessly with valid admin password
      const restored = restoreMonthlyResetBin({
        binId: bin.id,
        adminId,
        currentPassword: adminPass,
      });
      assert.equal(restored.status, "restored");

      assert.equal(
        Number((db.prepare("SELECT COALESCE(SUM(stock), 0) as total FROM products").get() as { total: number }).total),
        beforeProductsTotal
      );
      assert.equal(
        Number((db.prepare("SELECT COUNT(*) as cnt FROM orders").get() as { cnt: number }).cnt),
        beforeOrdersCount
      );
      assert.equal(
        Number((db.prepare("SELECT COUNT(*) as cnt FROM inventory_movements").get() as { cnt: number }).cnt),
        beforeMovementsCount
      );
    } finally {
      if (createdBinId) {
        try {
          deleteMonthlyResetBin({ binId: createdBinId, adminId, currentPassword: adminPass });
        } catch {}
      }
      db.prepare("DELETE FROM admin_users WHERE id = ?").run(adminId);
    }
  });
});

import { describe, it } from "node:test";
import assert from "node:assert/strict";
import crypto from "node:crypto";
import { getDb } from "../src/lib/db";
import {
  CustomerConflictError,
  authenticateCustomerCredentials,
  deleteCustomerById,
  registerCustomerAccount,
  registerCustomerByAdmin,
  updateCustomerAccountProfile,
  verifyCustomerLogin,
} from "../src/lib/customer-service";
import { verifyHmacSha256 } from "../src/lib/webhook-signature";
import {
  deleteCouponById,
  evaluateCouponFromDb,
  saveCouponByAdmin,
  setCouponActiveState,
} from "../src/lib/store-service";

describe("Customer Account Persistence & Webhook Security", () => {
  it("registers, authenticates, updates profile/wishlist cleanly and persists to SQLite", () => {
    const db = getDb();
    const testEmail = `custtest.${Date.now()}@example.com`;
    let createdAccountId: string | null = null;
    let createdCustId: string | null = null;

    try {
      const account = registerCustomerAccount({
        name: "Test Aquarist",
        email: testEmail,
        phone: "9876543219",
        password: "AquariumUser#99",
        address: "42 River Road",
        city: "Kanchrapara",
        state: "West Bengal",
        pinCode: "743145",
      });
      createdAccountId = account.id;
      createdCustId = account.customerId;

      assert.equal(account.email, testEmail);
      assert.ok(account.customerId);

      assert.throws(
        () =>
          registerCustomerAccount({
            name: "Duplicate",
            email: testEmail,
            password: "AnotherPassword1",
          }),
        /already exists/i
      );

      assert.equal(authenticateCustomerCredentials(testEmail, "WrongPass"), null);

      const signedIn = authenticateCustomerCredentials(testEmail, "AquariumUser#99");
      assert.ok(signedIn);
      assert.equal(signedIn.id, account.id);

      const updated = updateCustomerAccountProfile(account.id, {
        city: "Kalyani",
        pinCode: "741235",
        wishlist: ["mbo-001", "mbo-002"],
      });
      assert.equal(updated.city, "Kalyani");
      assert.equal(updated.pinCode, "741235");
      assert.deepEqual(updated.wishlist, ["mbo-001", "mbo-002"]);

      const custRow = db
        .prepare("SELECT city, pin_code FROM customers WHERE id = ?")
        .get(createdCustId!) as { city: string; pin_code: string };
      assert.equal(custRow.city, "Kalyani");
      assert.equal(custRow.pin_code, "741235");
    } finally {
      if (createdAccountId) {
        db.prepare("DELETE FROM customer_sessions WHERE account_id = ?").run(createdAccountId);
        db.prepare("DELETE FROM customer_accounts WHERE id = ?").run(createdAccountId);
      }
      if (createdCustId) {
        db.prepare("DELETE FROM customers WHERE id = ?").run(createdCustId);
      }
    }
  });

  it("verifies webhook HMAC-SHA256 signatures timing-safely and rejects tampering", () => {
    const payload = JSON.stringify({ event: "payment.captured", orderId: "MBO9999", amount: 500 });
    const secret = "webhook-secret-test-key";
    const validSig = crypto.createHmac("sha256", secret).update(payload, "utf8").digest("hex");

    assert.equal(verifyHmacSha256(payload, secret, validSig), true);
    assert.equal(verifyHmacSha256(payload, secret, `sha256=${validSig}`), true);
    assert.equal(verifyHmacSha256(payload + " ", secret, validSig), false);
    assert.equal(verifyHmacSha256(payload, "wrong-secret", validSig), false);
    assert.equal(verifyHmacSha256(payload, "", validSig), false);
  });

  it("supports admin customer registration (directory + optional portal login) and safe deletion", () => {
    const db = getDb();
    const ts = Date.now();
    const dirEmail = `crm.only.${ts}@example.com`;
    const portalEmail = `crm.portal.${ts}@example.com`;
    let dirId: string | null = null;
    let portalId: string | null = null;

    try {
      const crmOnly = registerCustomerByAdmin({
        name: "Walk In Buyer",
        email: dirEmail,
        phone: "9876500001",
        city: "Kanchrapara",
        state: "West Bengal",
        pinCode: "743145",
      });
      dirId = crmOnly.id;
      assert.equal(crmOnly.email, dirEmail);
      assert.equal(Boolean(crmOnly.hasAccount), false);

      assert.throws(
        () =>
          registerCustomerByAdmin({
            name: "Duplicate Buyer",
            email: dirEmail,
            phone: "9876500002",
          }),
        (err: unknown) => err instanceof CustomerConflictError
      );

      const withPortal = registerCustomerByAdmin({
        name: "Portal Registered Buyer",
        email: portalEmail,
        phone: "9876500003",
        password: "PortalUser#123",
      });
      portalId = withPortal.id;
      assert.equal(Boolean(withPortal.hasAccount), true);
      assert.ok(authenticateCustomerCredentials(portalEmail, "PortalUser#123"));

      const delPortal = deleteCustomerById(withPortal.id);
      assert.equal(delPortal.ok, true);
      portalId = null;

      assert.equal(
        db.prepare("SELECT id FROM customers WHERE id = ?").get(withPortal.id),
        undefined
      );
      assert.equal(
        db.prepare("SELECT id FROM customer_accounts WHERE lower(email) = ?").get(portalEmail),
        undefined
      );

      const delDir = deleteCustomerById(crmOnly.id);
      assert.equal(delDir.ok, true);
      dirId = null;

      const missingDel = deleteCustomerById("cust-does-not-exist");
      assert.equal(missingDel.ok, false);
      if (!missingDel.ok) {
        assert.equal(missingDel.status, 404);
      }
    } finally {
      if (dirId) db.prepare("DELETE FROM customers WHERE id = ?").run(dirId);
      if (portalId) {
        db.prepare("DELETE FROM customer_accounts WHERE customer_id = ?").run(portalId);
        db.prepare("DELETE FROM customers WHERE id = ?").run(portalId);
      }
    }
  });

  it("creates, evaluates, toggles active/paused state, and deletes admin promo codes", () => {
    const db = getDb();
    const code = `MBO${Date.now().toString().slice(-6)}`;
    let couponId: string | null = null;

    try {
      const created = saveCouponByAdmin({
        code,
        description: "Test 25% OFF (max ₹200)",
        type: "percent",
        value: 25,
        minSubtotal: 500,
        maxDiscount: 200,
        isActive: true,
      });
      couponId = created.id;
      assert.equal(created.code, code);
      assert.equal(created.isActive, true);

      // Reject below minSubtotal
      const underMin = evaluateCouponFromDb(code, 400);
      assert.equal(underMin.valid, false);
      assert.match(underMin.message, /Minimum order of ₹500/i);

      // Cap discount at maxDiscount (25% of 1000 = 250 -> capped at 200)
      const capped = evaluateCouponFromDb(code, 1000);
      assert.equal(capped.valid, true);
      assert.equal(capped.discount, 200);

      // Toggle paused -> rejects promo
      setCouponActiveState(created.id, false);
      const paused = evaluateCouponFromDb(code, 1000);
      assert.equal(paused.valid, false);
      assert.match(paused.message, /inactive/i);

      // Toggle active again -> works
      setCouponActiveState(created.id, true);
      const resumed = evaluateCouponFromDb(code, 600);
      assert.equal(resumed.valid, true);
      assert.equal(resumed.discount, 150);

      // Delete coupon
      const del = deleteCouponById(created.id);
      assert.equal(del.ok, true);
      couponId = null;
      assert.equal(evaluateCouponFromDb(code, 1000).valid, false);
    } finally {
      if (couponId) {
        db.prepare("DELETE FROM coupons WHERE id = ?").run(couponId);
      }
    }
  });

  it("distinguishes invalid email, unregistered email, and wrong password during login", () => {
    const db = getDb();
    const email = `login.err.${Date.now()}@example.com`;
    let accountId: string | null = null;
    let customerId: string | null = null;

    try {
      const created = registerCustomerAccount({
        name: "Login Validator",
        email,
        phone: "9876502233",
        password: "RightPassword#1",
      });
      accountId = created.id;
      customerId = created.customerId;

      const invalidEmail = verifyCustomerLogin("not-an-email", "Anything1");
      assert.equal(invalidEmail.ok, false);
      if (!invalidEmail.ok) {
        assert.equal(invalidEmail.code, "INVALID_EMAIL");
        assert.equal(invalidEmail.error, "Invalid email");
      }

      const unregistered = verifyCustomerLogin(`missing.${Date.now()}@example.com`, "Anything1");
      assert.equal(unregistered.ok, false);
      if (!unregistered.ok) {
        assert.equal(unregistered.code, "UNREGISTERED_EMAIL");
        assert.equal(unregistered.error, "Invalid credentials. Register now.");
      }

      const wrongPwd = verifyCustomerLogin(email, "WrongPassword#2");
      assert.equal(wrongPwd.ok, false);
      if (!wrongPwd.ok) {
        assert.equal(wrongPwd.code, "INCORRECT_PASSWORD");
        assert.equal(wrongPwd.error, "Incorrect password");
      }

      const ok = verifyCustomerLogin(email, "RightPassword#1");
      assert.equal(ok.ok, true);
    } finally {
      if (accountId) {
        db.prepare("DELETE FROM customer_sessions WHERE account_id = ?").run(accountId);
        db.prepare("DELETE FROM customer_accounts WHERE id = ?").run(accountId);
      }
      if (customerId) {
        db.prepare("DELETE FROM customers WHERE id = ?").run(customerId);
      }
    }
  });
});

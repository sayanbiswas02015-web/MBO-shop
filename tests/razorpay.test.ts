import { describe, it } from "node:test";
import assert from "node:assert/strict";
import crypto from "node:crypto";
import { getDb } from "../src/lib/db";
import { verifyRazorpayPaymentSignature } from "../src/lib/razorpay";
import { calculateCreditCardSurcharge } from "../src/data/delivery-radius";
import { verifyCustomerPaymentServer } from "../src/lib/store-service";

describe("Razorpay Payment Gateway Security & Verification", () => {
  it("verifies Razorpay HMAC-SHA256 signatures timing-safely and rejects tampering", () => {
    const secret = "rzp_test_secret_123456";
    const orderId = "order_P9xTest1234";
    const paymentId = "pay_P9xPay5678";
    const validSig = crypto
      .createHmac("sha256", secret)
      .update(`${orderId}|${paymentId}`)
      .digest("hex");

    assert.equal(
      verifyRazorpayPaymentSignature({
        orderId,
        paymentId,
        signature: validSig,
        keySecret: secret,
      }),
      true
    );

    assert.equal(
      verifyRazorpayPaymentSignature({
        orderId,
        paymentId,
        signature: `${validSig.slice(0, -1)}0`,
        keySecret: secret,
      }),
      false
    );

    assert.equal(
      verifyRazorpayPaymentSignature({
        orderId: "order_tampered",
        paymentId,
        signature: validSig,
        keySecret: secret,
      }),
      false
    );
  });

  it("blocks unpaid/fake-UTR verifications and verifies genuine captured Razorpay payments", async () => {
    const db = getDb();
    const product = db
      .prepare("SELECT id, sale_price, stock FROM products WHERE is_deleted = 0 AND is_available = 1 AND stock >= 1 LIMIT 1")
      .get() as { id: string; sale_price: number; stock: number } | undefined;

    assert.ok(product, "Expected at least one available product in SQLite");

    const prevKeyId = db
      .prepare("SELECT value FROM store_settings WHERE key = 'razorpay_key_id'")
      .get() as { value: string } | undefined;
    const prevKeySecret = db
      .prepare("SELECT value FROM store_settings WHERE key = 'razorpay_key_secret'")
      .get() as { value: string } | undefined;
    const prevEnvKeyId = process.env.RAZORPAY_KEY_ID;
    const prevEnvKeySecret = process.env.RAZORPAY_KEY_SECRET;
    const originalFetch = globalThis.fetch;

    const testKeyId = "rzp_test_UnitKey123";
    const testKeySecret = "rzp_test_UnitSecret999";
    const rzpOrderId = `order_test_${Date.now()}`;
    const rzpPaymentId = `pay_test_${Date.now()}`;

    try {
      delete process.env.RAZORPAY_KEY_ID;
      delete process.env.RAZORPAY_KEY_SECRET;
      db.prepare("DELETE FROM store_settings WHERE key IN ('razorpay_key_id', 'razorpay_key_secret')").run();

      // 1. Fails closed when Razorpay is not configured
      await assert.rejects(
        () =>
          verifyCustomerPaymentServer({
            items: [{ productId: product.id, quantity: 1 }],
            paymentMethodKey: "upi",
            razorpayOrderId: rzpOrderId,
            razorpayPaymentId: rzpPaymentId,
            razorpaySignature: "anything",
          }),
        /Razorpay is not configured/i
      );

      // Seed temporary Razorpay keys in store_settings
      const now = new Date().toISOString();
      db.prepare(
        "INSERT OR REPLACE INTO store_settings (key, value, updated_at) VALUES ('razorpay_key_id', ?, ?), ('razorpay_key_secret', ?, ?)"
      ).run(testKeyId, now, testKeySecret, now);

      // 2. Rejects tampered/fake signature
      await assert.rejects(
        () =>
          verifyCustomerPaymentServer({
            items: [{ productId: product.id, quantity: 1 }],
            paymentMethodKey: "upi",
            razorpayOrderId: rzpOrderId,
            razorpayPaymentId: rzpPaymentId,
            razorpaySignature: "0".repeat(64),
          }),
        /Invalid Razorpay payment signature/i
      );

      // Determine authoritative price (variation price if variations exist)
      const variation = db
        .prepare("SELECT id, selling_price FROM product_variations WHERE product_id = ? AND stock >= 1 ORDER BY sort_order ASC LIMIT 1")
        .get(product.id) as { id: string; selling_price: number } | undefined;
      const expectedInr = variation ? variation.selling_price : product.sale_price;

      // 3. Rejects un-captured / failed Razorpay payment from Razorpay API
      const validSig = crypto
        .createHmac("sha256", testKeySecret)
        .update(`${rzpOrderId}|${rzpPaymentId}`)
        .digest("hex");

      globalThis.fetch = (async () =>
        new Response(
          JSON.stringify({
            id: rzpPaymentId,
            entity: "payment",
            amount: Math.round(expectedInr * 100),
            currency: "INR",
            status: "failed",
            order_id: rzpOrderId,
            method: "upi",
            captured: false,
            error_description: "Payment failed at customer UPI app",
          }),
          { status: 200, headers: { "Content-Type": "application/json" } }
        )) as typeof fetch;

      await assert.rejects(
        () =>
          verifyCustomerPaymentServer({
            items: [{ productId: product.id, variationId: variation?.id, quantity: 1 }],
            paymentMethodKey: "upi",
            razorpayOrderId: rzpOrderId,
            razorpayPaymentId: rzpPaymentId,
            razorpaySignature: validSig,
          }),
        /Payment failed at customer UPI app/i
      );

      // 4. Accepts authentic captured Razorpay payment for exact INR amount
      globalThis.fetch = (async () =>
        new Response(
          JSON.stringify({
            id: rzpPaymentId,
            entity: "payment",
            amount: Math.round(expectedInr * 100),
            currency: "INR",
            status: "captured",
            order_id: rzpOrderId,
            method: "upi",
            captured: true,
            vpa: "customer@okaxis",
          }),
          { status: 200, headers: { "Content-Type": "application/json" } }
        )) as typeof fetch;

      const verified = await verifyCustomerPaymentServer({
        items: [{ productId: product.id, variationId: variation?.id, quantity: 1 }],
        paymentMethodKey: "upi",
        razorpayOrderId: rzpOrderId,
        razorpayPaymentId: rzpPaymentId,
        razorpaySignature: validSig,
        customerEmail: "buyer@example.com",
      });

      assert.ok(verified.verificationId);
      assert.ok(verified.verificationToken);
      assert.equal(verified.verifiedAmount, expectedInr);
      assert.equal(verified.transactionRef, rzpPaymentId);

      // 5. Rejects Credit Card via Card or UPI when 0%-fee method was selected
      const ccUpiPayId = `pay_ccupi_${Date.now()}`;
      const ccUpiSig = crypto
        .createHmac("sha256", testKeySecret)
        .update(`${rzpOrderId}|${ccUpiPayId}`)
        .digest("hex");
      globalThis.fetch = (async () =>
        new Response(
          JSON.stringify({
            id: ccUpiPayId,
            entity: "payment",
            amount: Math.round(expectedInr * 100),
            currency: "INR",
            status: "captured",
            order_id: rzpOrderId,
            method: "upi",
            captured: true,
            upi: { payer_account_type: "CREDIT_CARD" },
          }),
          { status: 200, headers: { "Content-Type": "application/json" } }
        )) as typeof fetch;

      await assert.rejects(
        () =>
          verifyCustomerPaymentServer({
            items: [{ productId: product.id, variationId: variation?.id, quantity: 1 }],
            paymentMethodKey: "upi",
            razorpayOrderId: rzpOrderId,
            razorpayPaymentId: ccUpiPayId,
            razorpaySignature: ccUpiSig,
          }),
        /3% surcharge/i
      );

      // 6. Applies +3% surcharge when paid via Credit Card or Credit Card via UPI
      const { surcharge, finalAmount } = calculateCreditCardSurcharge(expectedInr, true);
      assert.equal(surcharge, Number((expectedInr * 0.03).toFixed(2)));
      const ccPassPayId = `pay_ccok_${Date.now()}`;
      const ccPassSig = crypto
        .createHmac("sha256", testKeySecret)
        .update(`${rzpOrderId}|${ccPassPayId}`)
        .digest("hex");
      globalThis.fetch = (async () =>
        new Response(
          JSON.stringify({
            id: ccPassPayId,
            entity: "payment",
            amount: Math.round(finalAmount * 100),
            currency: "INR",
            status: "captured",
            order_id: rzpOrderId,
            method: "card",
            captured: true,
            card: { type: "credit", network: "Visa", last4: "4242" },
          }),
          { status: 200, headers: { "Content-Type": "application/json" } }
        )) as typeof fetch;

      const ccVerified = await verifyCustomerPaymentServer({
        items: [{ productId: product.id, variationId: variation?.id, quantity: 1 }],
        paymentMethodKey: "credit_card",
        razorpayOrderId: rzpOrderId,
        razorpayPaymentId: ccPassPayId,
        razorpaySignature: ccPassSig,
      });
      assert.equal(ccVerified.creditCardSurcharge, surcharge);
      assert.equal(ccVerified.verifiedAmount, finalAmount);
      db.prepare("DELETE FROM payment_verifications WHERE transaction_ref = ?").run(ccPassPayId);
    } finally {
      globalThis.fetch = originalFetch;
      if (prevEnvKeyId !== undefined) process.env.RAZORPAY_KEY_ID = prevEnvKeyId;
      else delete process.env.RAZORPAY_KEY_ID;
      if (prevEnvKeySecret !== undefined) process.env.RAZORPAY_KEY_SECRET = prevEnvKeySecret;
      else delete process.env.RAZORPAY_KEY_SECRET;

      db.prepare("DELETE FROM payment_verifications WHERE transaction_ref = ?").run(rzpPaymentId);
      if (prevKeyId) {
        db.prepare("INSERT OR REPLACE INTO store_settings (key, value, updated_at) VALUES ('razorpay_key_id', ?, ?)").run(
          prevKeyId.value,
          new Date().toISOString()
        );
      } else {
        db.prepare("DELETE FROM store_settings WHERE key = 'razorpay_key_id'").run();
      }
      if (prevKeySecret) {
        db.prepare("INSERT OR REPLACE INTO store_settings (key, value, updated_at) VALUES ('razorpay_key_secret', ?, ?)").run(
          prevKeySecret.value,
          new Date().toISOString()
        );
      } else {
        db.prepare("DELETE FROM store_settings WHERE key = 'razorpay_key_secret'").run();
      }
    }
  });
});

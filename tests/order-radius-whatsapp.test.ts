import { describe, it } from "node:test";
import assert from "node:assert/strict";
import { checkDeliveryRadius, OVER_30KM_MIN_ORDER_VALUE } from "../src/data/delivery-radius";
import { getDb } from "../src/lib/db";
import {
  createOrderTransactionally,
  getStoreLocationConfig,
  listPublicProducts,
} from "../src/lib/store-service";
import { formatCustomerOrderStatusMessage } from "../src/lib/whatsapp";

describe("Map Location Requirement, >30 km Min Order & Customer WhatsApp Statuses", () => {
  it("enforces ₹999 minimum order for distances over 30 km and reports exact shortfall", () => {
    const within = checkDeliveryRadius("743145", 30, { lat: 22.9442, lng: 88.4335 }, 250);
    assert.equal(within.withinStandardRadius, true);
    assert.equal(within.eligible, true);
    assert.equal(within.amountNeeded, 0);

    // Coordinates in Kolkata (~41+ km from Kanchrapara)
    const farUnder = checkDeliveryRadius("700001", 30, { lat: 22.5726, lng: 88.3639 }, 450);
    assert.equal(farUnder.withinStandardRadius, false);
    assert.equal(farUnder.requiresMinOrder, true);
    assert.equal(farUnder.minOrderAmount, OVER_30KM_MIN_ORDER_VALUE);
    assert.equal(farUnder.amountNeeded, 549);
    assert.equal(farUnder.eligible, false);
    assert.match(farUnder.message, /add ₹549 more/i);

    const farEligible = checkDeliveryRadius("700001", 30, { lat: 22.5726, lng: 88.3639 }, 999);
    assert.equal(farEligible.withinStandardRadius, false);
    assert.equal(farEligible.amountNeeded, 0);
    assert.equal(farEligible.eligible, true);
  });

  it("rejects online checkout orders missing mandatory map coordinates or failing >30 km ₹999 minimum", () => {
    const prod = listPublicProducts().find((p) => p.stock > 0 && p.salePrice < 999);
    assert.ok(prod, "Expected at least one in-stock product priced below ₹999");

    assert.throws(
      () =>
        createOrderTransactionally({
          customerName: "Test Buyer",
          email: "buyer@example.com",
          phone: "9876543210",
          address: "10 Main Rd",
          city: "Kanchrapara",
          state: "West Bengal",
          pinCode: "743145",
          items: [{ productId: prod.id, quantity: 1 }],
          paymentMethod: "UPI",
          paymentStatus: "Paid",
        }),
      /select your delivery location on the map/i
    );

    assert.throws(
      () =>
        createOrderTransactionally({
          customerName: "Test Buyer",
          email: "buyer@example.com",
          phone: "9876543210",
          address: "10 Park St",
          city: "Kolkata",
          state: "West Bengal",
          pinCode: "700001",
          deliveryCoordinates: { lat: 22.5726, lng: 88.3639 },
          items: [{ productId: prod.id, quantity: 1 }],
          paymentMethod: "UPI",
          paymentStatus: "Paid",
        }),
      /Minimum order value is ₹999/i
    );
  });

  it("formats clear customer WhatsApp messages for Accepted, Declined, Delivered, and Refunded", () => {
    const accepted = formatCustomerOrderStatusMessage({
      orderDbId: "ord-1",
      orderCode: "MBO9001",
      customerName: "Arjun",
      customerPhone: "9876543210",
      eventType: "accepted",
      totalAmount: 1200,
    });
    assert.match(accepted, /\*ACCEPTED\*/);

    const declined = formatCustomerOrderStatusMessage({
      orderDbId: "ord-1",
      orderCode: "MBO9001",
      customerName: "Arjun",
      customerPhone: "9876543210",
      eventType: "declined",
      totalAmount: 1200,
      paymentStatus: "Refunded",
      refundAmount: 1200,
    });
    assert.match(declined, /\*DECLINED\*/);
    assert.match(declined, /refund/i);

    const delivered = formatCustomerOrderStatusMessage({
      orderDbId: "ord-1",
      orderCode: "MBO9001",
      customerName: "Arjun",
      customerPhone: "9876543210",
      eventType: "delivered",
      totalAmount: 1200,
    });
    assert.match(delivered, /\*DELIVERED\*/);

    const refunded = formatCustomerOrderStatusMessage({
      orderDbId: "ord-1",
      orderCode: "MBO9001",
      customerName: "Arjun",
      customerPhone: "9876543210",
      eventType: "refunded",
      totalAmount: 1200,
      refundAmount: 1200,
    });
    assert.match(refunded, /\*REFUND\*/);
  });

  it("reads configured store location from store_settings and computes delivery radius from that origin", () => {
    const db = getDb();
    const prev = db
      .prepare(
        "SELECT key, value FROM store_settings WHERE key IN ('store_lat', 'store_lng', 'store_location_label', 'store_pin_code')"
      )
      .all() as { key: string; value: string }[];

    try {
      const now = new Date().toISOString();
      const upsert = db.prepare(
        "INSERT INTO store_settings (key, value, updated_at) VALUES (?, ?, ?) ON CONFLICT(key) DO UPDATE SET value = excluded.value, updated_at = excluded.updated_at"
      );
      // Set custom store origin near Kolkata BBD Bagh (22.5726, 88.3639)
      upsert.run("store_lat", "22.5726", now);
      upsert.run("store_lng", "88.3639", now);
      upsert.run("store_location_label", "Kolkata Hub", now);
      upsert.run("store_pin_code", "700001", now);

      const cfg = getStoreLocationConfig();
      assert.equal(cfg.lat, 22.5726);
      assert.equal(cfg.lng, 88.3639);
      assert.equal(cfg.name, "Kolkata Hub");
      assert.equal(cfg.pinCode, "700001");

      // Delivery at Kolkata BBD Bagh is now 0 km (within radius) rather than > 30 km
      const localCheck = checkDeliveryRadius(
        "700001",
        cfg.maxRadiusKm,
        { lat: 22.5726, lng: 88.3639 },
        200,
        cfg
      );
      assert.equal(localCheck.withinStandardRadius, true);
      assert.equal(localCheck.distanceKm, 0);
      assert.equal(localCheck.eligible, true);
    } finally {
      const now = new Date().toISOString();
      const restore = db.prepare(
        "INSERT INTO store_settings (key, value, updated_at) VALUES (?, ?, ?) ON CONFLICT(key) DO UPDATE SET value = excluded.value, updated_at = excluded.updated_at"
      );
      for (const row of prev) {
        restore.run(row.key, row.value, now);
      }
    }
  });
});

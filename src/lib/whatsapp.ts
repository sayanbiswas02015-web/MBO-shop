import { getDb, makeId } from "./db";
import { formatINR } from "@/data/catalog";

interface WhatsAppOrderPayload {
  orderDbId: string;
  orderCode: string;
  customerName: string;
  customerPhone: string;
  items: {
    name: string;
    variationLabel: string;
    quantity: number;
  }[];
  subtotal: number;
  shippingCharge: number;
  totalAmount: number;
  paymentStatus: string;
}

export type CustomerOrderWhatsAppEvent = "accepted" | "declined" | "delivered" | "refunded";

export interface CustomerStatusWhatsAppPayload {
  orderDbId: string;
  orderCode: string;
  customerName: string;
  customerPhone: string;
  customerWhatsapp?: string;
  eventType: CustomerOrderWhatsAppEvent;
  totalAmount: number;
  refundAmount?: number;
  paymentStatus?: string;
  note?: string;
}

export function formatWhatsAppPhone(rawPhone: string): string {
  const digits = (rawPhone || "").replace(/\D/g, "").replace(/^0+/, "");
  if (!digits) return "";
  if (digits.length === 10) return `91${digits}`;
  if (digits.startsWith("91") && digits.length === 12) return digits;
  return digits.startsWith("91") ? digits : `91${digits}`;
}

export function buildWaMeUrl(phone: string, messageText: string): string {
  const clean = formatWhatsAppPhone(phone);
  return `https://wa.me/${clean}?text=${encodeURIComponent(messageText)}`;
}

export function formatOwnerWhatsAppMessage(payload: WhatsAppOrderPayload): string {
  const firstItem = payload.items[0];
  const extraCount = payload.items.length > 1 ? ` (+${payload.items.length - 1} more item(s))` : "";
  const totalQty = payload.items.reduce((sum, i) => sum + i.quantity, 0);
  const productSummary = firstItem ? `${firstItem.name}${extraCount}` : "Aquarium Order";
  const sizeLabel = firstItem?.variationLabel || "Standard";

  return [
    "NEW MBO ORDER RECEIVED!",
    "",
    `Order ID: #${payload.orderCode}`,
    "",
    `Customer: ${payload.customerName}`,
    `Phone: ${payload.customerPhone}`,
    `Product: ${productSummary}`,
    `Size: ${sizeLabel}`,
    `Quantity: ${totalQty}`,
    "",
    `Order Amount: ${formatINR(payload.subtotal)}`,
    `Shipping: ${formatINR(payload.shippingCharge)}`,
    `Total: ${formatINR(payload.totalAmount)}`,
    "",
    `Payment Status: ${payload.paymentStatus}`,
    "",
    "Please log in to your MBO Admin Dashboard to process this order.",
  ].join("\n");
}

export function formatCustomerOrderStatusMessage(payload: CustomerStatusWhatsAppPayload): string {
  const refNote = payload.note?.trim() ? `\nNote: ${payload.note.trim()}` : "";
  switch (payload.eventType) {
    case "accepted":
      return [
        `Hello ${payload.customerName},`,
        "",
        `Great news! Your MBO Aquarium Shop order *#${payload.orderCode}* (Total: ${formatINR(payload.totalAmount)}) has been *ACCEPTED*.`,
        "Our aquarists are conditioning and preparing your order for safe dispatch.",
        "Max delivery time: 7 days.",
        refNote,
        "",
        "Thank you for choosing The Mystery & Beauty of the Ocean (MBO)!",
      ]
        .filter((line) => line !== "")
        .join("\n");
    case "declined": {
      const refundNote =
        (payload.refundAmount && payload.refundAmount > 0) || payload.paymentStatus === "Refunded"
          ? ` Any pre-paid amount (${formatINR(payload.refundAmount || payload.totalAmount)}) has been marked for refund.`
          : "";
      return [
        `Hello ${payload.customerName},`,
        "",
        `We are sorry — your MBO Aquarium Shop order *#${payload.orderCode}* could not be fulfilled and has been *DECLINED*.${refundNote}`,
        refNote,
        "",
        "For assistance or stock alternatives, reply here or call +91 8240087372.",
      ]
        .filter((line) => line !== "")
        .join("\n");
    }
    case "delivered":
      return [
        `Hello ${payload.customerName},`,
        "",
        `Your MBO Aquarium Shop order *#${payload.orderCode}* has been *DELIVERED*!`,
        "Please float-acclimatize livestock for 15–20 mins and record a continuous 360° unboxing video for DOA coverage.",
        refNote,
        "",
        "Thank you for shopping with The Mystery & Beauty of the Ocean (MBO)!",
      ]
        .filter((line) => line !== "")
        .join("\n");
    case "refunded":
      return [
        `Hello ${payload.customerName},`,
        "",
        `A *REFUND* of *${formatINR(payload.refundAmount || payload.totalAmount)}* for your MBO Aquarium Shop order *#${payload.orderCode}* has been processed.`,
        "Depending on your bank/UPI app, it typically reflects within 3–7 business days.",
        refNote,
        "",
        "Need help? Contact MBO Support at +91 8240087372.",
      ]
        .filter((line) => line !== "")
        .join("\n");
  }
}

function getOwnerWhatsAppPhone(): string {
  const db = getDb();
  const row = db
    .prepare("SELECT value FROM store_settings WHERE key = 'whatsapp_owner_phone'")
    .get() as { value: string } | undefined;
  return formatWhatsAppPhone(row?.value || process.env.WHATSAPP_OWNER_PHONE || "918240087372");
}

function resolveWhatsAppCloudSettings(): {
  phoneNumberId: string;
  accessToken: string;
  templateName: string;
  templateLang: string;
} {
  const db = getDb();
  const waRows = db
    .prepare("SELECT key, value FROM store_settings WHERE key LIKE 'whatsapp_%'")
    .all() as { key: string; value: string }[];
  const waSettings = Object.fromEntries(waRows.map((r) => [r.key, r.value]));

  return {
    phoneNumberId:
      process.env.WHATSAPP_PHONE_NUMBER_ID?.trim() ||
      waSettings.whatsapp_phone_number_id?.trim() ||
      "",
    accessToken:
      process.env.WHATSAPP_ACCESS_TOKEN?.trim() ||
      waSettings.whatsapp_access_token?.trim() ||
      "",
    templateName:
      process.env.WHATSAPP_TEMPLATE_NAME?.trim() ||
      waSettings.whatsapp_template_name?.trim() ||
      "",
    templateLang:
      process.env.WHATSAPP_TEMPLATE_LANG?.trim() ||
      waSettings.whatsapp_template_lang?.trim() ||
      "en",
  };
}

export function isWhatsAppCloudConfigured(): boolean {
  const cfg = resolveWhatsAppCloudSettings();
  return Boolean(cfg.phoneNumberId && cfg.accessToken);
}

async function sendMetaWhatsAppPayload(
  phoneNumberId: string,
  accessToken: string,
  bodyPayload: Record<string, unknown>
): Promise<{ status: "sent" | "failed"; providerMessageId: string | null; errorMessage: string | null }> {
  if (!phoneNumberId || !accessToken) {
    return {
      status: "failed",
      providerMessageId: null,
      errorMessage:
        "WhatsApp Business Cloud API credentials (WHATSAPP_PHONE_NUMBER_ID / WHATSAPP_ACCESS_TOKEN) are not configured on the server. Add them in Admin Settings or .env.local.",
    };
  }

  try {
    const endpoint = `https://graph.facebook.com/v21.0/${phoneNumberId}/messages`;
    const res = await fetch(endpoint, {
      method: "POST",
      headers: {
        Authorization: `Bearer ${accessToken}`,
        "Content-Type": "application/json",
      },
      body: JSON.stringify(bodyPayload),
    });

    const json = (await res.json()) as {
      messages?: { id: string }[];
      error?: { message?: string };
    };

    if (res.ok && json.messages?.[0]?.id) {
      return { status: "sent", providerMessageId: json.messages[0].id, errorMessage: null };
    }
    return {
      status: "failed",
      providerMessageId: null,
      errorMessage: json.error?.message || `Meta Cloud API HTTP ${res.status}`,
    };
  } catch (err) {
    return {
      status: "failed",
      providerMessageId: null,
      errorMessage: err instanceof Error ? err.message : "Network error calling WhatsApp Cloud API",
    };
  }
}

export async function dispatchOrderWhatsAppNotification(
  payload: WhatsAppOrderPayload,
  existingNotificationId?: string
): Promise<{
  notificationId: string;
  status: "sent" | "failed";
  providerMessageId: string | null;
  errorMessage: string | null;
}> {
  const db = getDb();
  const now = new Date().toISOString();
  const ownerPhone = getOwnerWhatsAppPhone();
  const { phoneNumberId, accessToken, templateName, templateLang } = resolveWhatsAppCloudSettings();

  if (!existingNotificationId) {
    const alreadySent = db
      .prepare(
        "SELECT id, provider_message_id FROM notifications WHERE order_db_id = ? AND channel = 'whatsapp' AND status = 'sent' AND (template_name IS NULL OR template_name NOT LIKE 'customer_order_%')"
      )
      .get(payload.orderDbId) as { id: string; provider_message_id: string | null } | undefined;

    if (alreadySent) {
      return {
        notificationId: alreadySent.id,
        status: "sent",
        providerMessageId: alreadySent.provider_message_id,
        errorMessage: null,
      };
    }
  }

  const messageText = formatOwnerWhatsAppMessage(payload);
  const notifId = existingNotificationId || makeId("notif");

  if (!existingNotificationId) {
    db.prepare(
      `INSERT INTO notifications (
        id, order_db_id, order_code, channel, recipient, template_name, payload_json,
        status, provider_message_id, error_message, attempts, created_at, updated_at
      ) VALUES (?, ?, ?, 'whatsapp', ?, ?, ?, 'pending', NULL, NULL, 0, ?, ?)`
    ).run(
      notifId,
      payload.orderDbId,
      payload.orderCode,
      `+${ownerPhone}`,
      templateName || "text_order_alert",
      JSON.stringify({ kind: "owner_order", ...payload, messageText }),
      now,
      now
    );
  }

  const firstItem = payload.items[0];
  const totalQty = payload.items.reduce((s, i) => s + i.quantity, 0);

  const bodyPayload = templateName
    ? {
        messaging_product: "whatsapp",
        to: ownerPhone,
        type: "template",
        template: {
          name: templateName,
          language: { code: templateLang },
          components: [
            {
              type: "body",
              parameters: [
                { type: "text", text: `#${payload.orderCode}` },
                { type: "text", text: payload.customerName },
                { type: "text", text: payload.customerPhone },
                { type: "text", text: firstItem?.name || "Aquarium Order" },
                { type: "text", text: firstItem?.variationLabel || "Standard" },
                { type: "text", text: String(totalQty) },
                { type: "text", text: formatINR(payload.totalAmount) },
                { type: "text", text: payload.paymentStatus },
              ],
            },
          ],
        },
      }
    : {
        messaging_product: "whatsapp",
        to: ownerPhone,
        type: "text",
        text: { body: messageText },
      };

  const res = await sendMetaWhatsAppPayload(phoneNumberId, accessToken, bodyPayload);

  db.prepare(
    `UPDATE notifications
     SET status = ?, provider_message_id = ?, error_message = ?, attempts = attempts + 1, updated_at = ?
     WHERE id = ?`
  ).run(res.status, res.providerMessageId, res.errorMessage, new Date().toISOString(), notifId);

  return { notificationId: notifId, ...res };
}

export async function dispatchCustomerWhatsAppStatusNotification(
  payload: CustomerStatusWhatsAppPayload,
  existingNotificationId?: string
): Promise<{
  notificationId: string;
  recipient: string;
  status: "sent" | "failed";
  providerMessageId: string | null;
  errorMessage: string | null;
  waMeUrl: string;
  messageText: string;
}> {
  const db = getDb();
  const now = new Date().toISOString();
  const targetPhone = formatWhatsAppPhone(payload.customerWhatsapp || payload.customerPhone);
  const messageText = formatCustomerOrderStatusMessage(payload);
  const waMeUrl = buildWaMeUrl(targetPhone, messageText);
  const templateTag = `customer_order_${payload.eventType}`;
  const notifId = existingNotificationId || makeId("notif");

  if (!existingNotificationId) {
    db.prepare(
      `INSERT INTO notifications (
        id, order_db_id, order_code, channel, recipient, template_name, payload_json,
        status, provider_message_id, error_message, attempts, created_at, updated_at
      ) VALUES (?, ?, ?, 'whatsapp', ?, ?, ?, 'pending', NULL, NULL, 0, ?, ?)`
    ).run(
      notifId,
      payload.orderDbId,
      payload.orderCode,
      `+${targetPhone}`,
      templateTag,
      JSON.stringify({ kind: "customer_status", ...payload, messageText }),
      now,
      now
    );
  }

  if (!targetPhone) {
    const errMsg = "Customer phone / WhatsApp number is missing.";
    db.prepare(
      `UPDATE notifications SET status = 'failed', error_message = ?, attempts = attempts + 1, updated_at = ? WHERE id = ?`
    ).run(errMsg, new Date().toISOString(), notifId);
    return {
      notificationId: notifId,
      recipient: "",
      status: "failed",
      providerMessageId: null,
      errorMessage: errMsg,
      waMeUrl: "",
      messageText,
    };
  }

  const { phoneNumberId, accessToken } = resolveWhatsAppCloudSettings();
  const res = await sendMetaWhatsAppPayload(phoneNumberId, accessToken, {
    messaging_product: "whatsapp",
    to: targetPhone,
    type: "text",
    text: { body: messageText },
  });

  db.prepare(
    `UPDATE notifications
     SET status = ?, provider_message_id = ?, error_message = ?, attempts = attempts + 1, updated_at = ?
     WHERE id = ?`
  ).run(res.status, res.providerMessageId, res.errorMessage, new Date().toISOString(), notifId);

  return {
    notificationId: notifId,
    recipient: `+${targetPhone}`,
    ...res,
    waMeUrl,
    messageText,
  };
}

export async function dispatchCustomerBroadcastWhatsAppMessage(
  params: {
    phone: string;
    customerName: string;
    messageText: string;
    campaignTag: string;
  },
  existingNotificationId?: string
): Promise<{
  notificationId: string;
  status: "sent" | "failed";
  providerMessageId: string | null;
  errorMessage: string | null;
  waMeUrl: string;
}> {
  const db = getDb();
  const now = new Date().toISOString();
  const targetPhone = formatWhatsAppPhone(params.phone);
  const waMeUrl = buildWaMeUrl(targetPhone, params.messageText);
  const notifId = existingNotificationId || makeId("notif");

  if (!existingNotificationId) {
    db.prepare(
      `INSERT INTO notifications (
        id, order_db_id, order_code, channel, recipient, template_name, payload_json,
        status, provider_message_id, error_message, attempts, created_at, updated_at
      ) VALUES (?, NULL, ?, 'whatsapp', ?, ?, ?, 'pending', NULL, NULL, 0, ?, ?)`
    ).run(
      notifId,
      params.campaignTag,
      `+${targetPhone}`,
      `broadcast_${params.campaignTag.toLowerCase()}`,
      JSON.stringify({ kind: "broadcast", ...params }),
      now,
      now
    );
  }

  const { phoneNumberId, accessToken } = resolveWhatsAppCloudSettings();
  const res = await sendMetaWhatsAppPayload(phoneNumberId, accessToken, {
    messaging_product: "whatsapp",
    to: targetPhone,
    type: "text",
    text: { body: params.messageText },
  });

  db.prepare(
    `UPDATE notifications
     SET status = ?, provider_message_id = ?, error_message = ?, attempts = attempts + 1, updated_at = ?
     WHERE id = ?`
  ).run(res.status, res.providerMessageId, res.errorMessage, new Date().toISOString(), notifId);

  return { notificationId: notifId, ...res, waMeUrl };
}

import { getDb, makeId } from "./db";
import { sendCustomerCampaignEmail } from "./mailer";
import {
  buildWaMeUrl,
  dispatchCustomerBroadcastWhatsAppMessage,
  formatWhatsAppPhone,
  isWhatsAppCloudConfigured,
} from "./whatsapp";

export type BroadcastCategory = "new_stock" | "offer" | "sale";

export interface BroadcastRecipientStats {
  totalUniqueCustomers: number;
  emailCount: number;
  phoneCount: number;
  emails: { name: string; email: string }[];
  phones: { name: string; phone: string }[];
}

export function listBroadcastRecipients(): BroadcastRecipientStats {
  const db = getDb();
  const emailMap = new Map<string, string>();
  const phoneMap = new Map<string, string>();

  const registerEmail = (email?: string | null, name?: string | null) => {
    const cleanEmail = (email || "").trim().toLowerCase();
    if (
      !cleanEmail ||
      !cleanEmail.includes("@") ||
      cleanEmail.endsWith(".local") ||
      cleanEmail === "offline-counter@mboaquarium.local"
    ) {
      return;
    }
    if (!emailMap.has(cleanEmail)) {
      emailMap.set(cleanEmail, (name || "").trim() || "Aquarium Enthusiast");
    }
  };

  const registerPhone = (rawPhone?: string | null, name?: string | null) => {
    const digits = (rawPhone || "").replace(/\D/g, "");
    if (digits.length < 10 || rawPhone === "0000000000") return;
    const formatted = formatWhatsAppPhone(digits);
    if (formatted.length < 12) return;
    if (!phoneMap.has(formatted)) {
      phoneMap.set(formatted, (name || "").trim() || "Aquarium Enthusiast");
    }
  };

  const accountRows = db
    .prepare("SELECT name, email, phone FROM customer_accounts")
    .all() as { name: string; email: string; phone: string }[];
  for (const r of accountRows) {
    registerEmail(r.email, r.name);
    registerPhone(r.phone, r.name);
  }

  const custRows = db
    .prepare("SELECT name, email, phone, whatsapp FROM customers")
    .all() as { name: string; email: string; phone: string; whatsapp: string }[];
  for (const r of custRows) {
    registerEmail(r.email, r.name);
    registerPhone(r.whatsapp || r.phone, r.name);
  }

  const orderRows = db
    .prepare("SELECT customer_name, email, phone, whatsapp FROM orders WHERE sale_channel != 'offline'")
    .all() as { customer_name: string; email: string; phone: string; whatsapp: string }[];
  for (const r of orderRows) {
    registerEmail(r.email, r.customer_name);
    registerPhone(r.whatsapp || r.phone, r.customer_name);
  }

  const emails = Array.from(emailMap.entries()).map(([email, name]) => ({ email, name }));
  const phones = Array.from(phoneMap.entries()).map(([phone, name]) => ({ phone, name }));

  return {
    totalUniqueCustomers: Math.max(emails.length, phones.length),
    emailCount: emails.length,
    phoneCount: phones.length,
    emails,
    phones,
  };
}

export async function broadcastCustomerAnnouncement(input: {
  category: BroadcastCategory;
  title: string;
  message: string;
  sendWhatsApp: boolean;
  sendEmail: boolean;
  shopUrl: string;
}): Promise<{
  category: BroadcastCategory;
  whatsappTargetCount: number;
  whatsappSent: number;
  whatsappFailed: number;
  whatsappConfigured: boolean;
  emailTargetCount: number;
  emailSent: number;
  emailFailed: number;
  emailConfigured: boolean;
  waMeLinks: { name: string; phone: string; waMeUrl: string }[];
  errors: string[];
}> {
  const recipients = listBroadcastRecipients();
  const badgeMap: Record<BroadcastCategory, string> = {
    new_stock: "NEW STOCKS ARRIVED",
    offer: "SPECIAL OFFER",
    sale: "FLASH SALE",
  };
  const tagMap: Record<BroadcastCategory, string> = {
    new_stock: "NEW_STOCK",
    offer: "SPECIAL_OFFER",
    sale: "MBO_SALE",
  };

  const badgeText = badgeMap[input.category];
  const campaignTag = tagMap[input.category];
  const fullWaText = [
    `*MBO AQUARIUM SHOP — ${badgeText}*`,
    `*${input.title.trim()}*`,
    "",
    input.message.trim(),
    "",
    `Shop now: ${input.shopUrl}`,
  ].join("\n");

  const errors = new Set<string>();
  const whatsappConfigured = isWhatsAppCloudConfigured();
  let whatsappSent = 0;
  let whatsappFailed = 0;
  const waMeLinks: { name: string; phone: string; waMeUrl: string }[] = [];

  if (input.sendWhatsApp) {
    for (const target of recipients.phones) {
      waMeLinks.push({
        name: target.name,
        phone: `+${target.phone}`,
        waMeUrl: buildWaMeUrl(target.phone, fullWaText),
      });
      const res = await dispatchCustomerBroadcastWhatsAppMessage({
        phone: target.phone,
        customerName: target.name,
        messageText: fullWaText,
        campaignTag,
      });
      if (res.status === "sent") {
        whatsappSent++;
      } else {
        whatsappFailed++;
        if (res.errorMessage) errors.add(res.errorMessage);
      }
    }
  }

  let emailSent = 0;
  let emailFailed = 0;
  let emailConfigured = true;

  if (input.sendEmail) {
    const db = getDb();
    for (const target of recipients.emails) {
      const emailRes = await sendCustomerCampaignEmail({
        toEmail: target.email,
        customerName: target.name,
        subject: `[MBO] ${input.title.trim()}`,
        headline: input.title.trim(),
        message: input.message.trim(),
        shopUrl: input.shopUrl,
        badgeText,
      });

      const now = new Date().toISOString();
      db.prepare(
        `INSERT INTO notifications (
          id, order_db_id, order_code, channel, recipient, template_name, payload_json,
          status, provider_message_id, error_message, attempts, created_at, updated_at
        ) VALUES (?, NULL, ?, 'email', ?, ?, ?, ?, NULL, ?, 1, ?, ?)`
      ).run(
        makeId("notif"),
        campaignTag,
        target.email,
        `broadcast_${campaignTag.toLowerCase()}`,
        JSON.stringify({ category: input.category, title: input.title, message: input.message }),
        emailRes.delivered ? "sent" : "failed",
        emailRes.error || null,
        now,
        now
      );

      if (emailRes.mode === "unconfigured") {
        emailConfigured = false;
      }
      if (emailRes.delivered) {
        emailSent++;
      } else {
        emailFailed++;
        if (emailRes.error) errors.add(emailRes.error);
      }
    }
  }

  return {
    category: input.category,
    whatsappTargetCount: input.sendWhatsApp ? recipients.phoneCount : 0,
    whatsappSent,
    whatsappFailed,
    whatsappConfigured,
    emailTargetCount: input.sendEmail ? recipients.emailCount : 0,
    emailSent,
    emailFailed,
    emailConfigured,
    waMeLinks,
    errors: Array.from(errors),
  };
}

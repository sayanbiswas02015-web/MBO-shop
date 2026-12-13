import nodemailer from "nodemailer";
import { getDb } from "@/lib/db";

export interface SmtpConfig {
  host: string;
  port: number;
  user: string;
  pass: string;
  from: string;
}

export interface EmailSendResult {
  delivered: boolean;
  mode: "smtp" | "unconfigured";
  error?: string;
}

function escapeHtml(text: string): string {
  return text
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&#39;");
}

export function resolveSmtpConfig(): SmtpConfig {
  let dbSettings: Record<string, string> = {};
  try {
    const db = getDb();
    const rows = db
      .prepare("SELECT key, value FROM store_settings WHERE key LIKE 'smtp_%'")
      .all() as { key: string; value: string }[];
    dbSettings = Object.fromEntries(rows.map((r) => [r.key, r.value]));
  } catch {
    dbSettings = {};
  }

  const envHost = process.env.SMTP_HOST?.trim() || "";
  const envUser = process.env.SMTP_USER?.trim() || "";
  const envPass = process.env.SMTP_PASS?.trim() || "";
  const useEnv = Boolean(envHost && envUser && envPass);

  let host = useEnv ? envHost : dbSettings.smtp_host?.trim() || "";
  const port = useEnv
    ? Number(process.env.SMTP_PORT || "587") || 587
    : Number(dbSettings.smtp_port || process.env.SMTP_PORT || "587") || 587;
  const user = useEnv ? envUser : dbSettings.smtp_user?.trim() || "";
  let pass = useEnv ? envPass : dbSettings.smtp_pass?.trim() || "";
  if (!host && user.toLowerCase().endsWith("@gmail.com") && pass) {
    host = "smtp.gmail.com";
  }
  if (host.toLowerCase().includes("gmail")) {
    pass = pass.replace(/\s+/g, "");
  }
  const from =
    (useEnv ? process.env.SMTP_FROM?.trim() : dbSettings.smtp_from?.trim()) ||
    process.env.SMTP_FROM?.trim() ||
    user ||
    "themysteryandbeautyoftheocean@gmail.com";

  return { host, port, user, pass, from };
}

function buildTransporter(cfg: SmtpConfig) {
  return nodemailer.createTransport({
    host: cfg.host,
    port: cfg.port,
    secure: cfg.port === 465,
    auth: { user: cfg.user, pass: cfg.pass },
    tls:
      cfg.host === "127.0.0.1" || cfg.host === "localhost"
        ? { rejectUnauthorized: false }
        : undefined,
  });
}

export async function sendDirectAdminPasswordEmail(params: {
  toEmail: string;
  adminName: string;
  username: string;
  passwordValue: string;
  loginUrl: string;
  isTemporary: boolean;
  smtpOverride?: SmtpConfig;
}): Promise<EmailSendResult> {
  const cfg = params.smtpOverride || resolveSmtpConfig();

  if (!cfg.host || !cfg.user || !cfg.pass) {
    return {
      delivered: false,
      mode: "unconfigured",
      error:
        "Email service is not configured yet. Please enter SMTP Host (e.g., smtp.gmail.com), SMTP User, and Gmail App Password in Admin Settings -> Email SMTP or .env.local.",
    };
  }

  try {
    const transporter = buildTransporter(cfg);
    const kindLabel = params.isTemporary
      ? "Temporary / Recovery Administrator Password"
      : "Verified Administrator Password";

    await transporter.sendMail({
      from: `"MBO Control Security" <${cfg.from}>`,
      to: params.toEmail,
      subject: "MBO Control - Admin Login Password",
      text: `Hello ${params.adminName},\n\nA Forgot Password request was triggered from MBO Control Sign In.\n\nUsername: ${params.username}\n${kindLabel}: ${params.passwordValue}\nLogin URL: ${params.loginUrl}\n\nPlease delete this email or update your credentials once signed in if you did not expect this request.`,
      html: `
        <div style="font-family:Arial,sans-serif;max-width:540px;margin:0 auto;padding:24px;border:1px solid #e2e8f0;border-radius:14px;background:#ffffff;">
          <div style="background:#0F172A;color:#ffffff;padding:16px 20px;border-radius:10px;margin-bottom:18px;">
            <h2 style="margin:0;font-size:18px;">THE MYSTERY &amp; BEAUTY OF THE OCEAN (MBO)</h2>
            <p style="margin:4px 0 0;font-size:12px;color:#cbd5e1;">Admin Portal Password Recovery</p>
          </div>
          <p style="color:#334155;font-size:14px;line-height:1.5;">
            Hello <strong>${escapeHtml(params.adminName)}</strong>,<br/>
            You requested your MBO Control administrator password directly via email.
          </p>
          <div style="background:#F8FAFC;border:1px solid #cbd5e1;border-radius:10px;padding:14px 16px;margin:16px 0;">
            <div style="font-size:12px;color:#64748b;margin-bottom:6px;">
              Username: <strong style="color:#0F172A;">${escapeHtml(params.username)}</strong>
            </div>
            <div style="font-size:12px;color:#64748b;margin-bottom:4px;">${escapeHtml(kindLabel)}:</div>
            <div style="font-family:monospace;font-size:18px;font-weight:bold;color:#0F172A;letter-spacing:0.5px;">
              ${escapeHtml(params.passwordValue)}
            </div>
          </div>
          <p style="margin:18px 0;">
            <a href="${escapeHtml(params.loginUrl)}" style="background:#0F172A;color:#ffffff;padding:11px 20px;border-radius:8px;text-decoration:none;font-weight:bold;font-size:13px;display:inline-block;">Sign In to MBO Control</a>
          </p>
          <p style="color:#64748b;font-size:11px;line-height:1.5;margin-bottom:0;">
            For security, please clear this message from your inbox after signing in.
          </p>
        </div>
      `,
    });

    return { delivered: true, mode: "smtp" };
  } catch (err) {
    const msg = err instanceof Error ? err.message : "Unknown SMTP error";
    return { delivered: false, mode: "smtp", error: msg };
  }
}

export async function sendPasswordResetEmail(
  toEmail: string,
  resetUrl: string
): Promise<EmailSendResult> {
  const cfg = resolveSmtpConfig();

  if (!cfg.host || !cfg.user || !cfg.pass) {
    return {
      delivered: false,
      mode: "unconfigured",
      error:
        "Email service is not configured yet. Please enter SMTP credentials in Admin Settings or .env.local.",
    };
  }

  try {
    const transporter = buildTransporter(cfg);

    await transporter.sendMail({
      from: `"MBO Control Security" <${cfg.from}>`,
      to: toEmail,
      subject: "MBO Admin Password Reset Request",
      text: `You requested a password reset for your MBO Admin account.\n\nOpen this verified link within 30 minutes:\n${resetUrl}\n\nIf you did not request this, please ignore this email.`,
      html: `
        <div style="font-family:sans-serif;max-width:520px;margin:0 auto;padding:24px;border:1px solid #e2e8f0;border-radius:12px;">
          <h2 style="color:#0F172A;margin-top:0;">MBO Admin Security — Password Reset</h2>
          <p style="color:#334155;font-size:14px;">Click the verified link below within <strong>30 minutes</strong> to set a new administrator password:</p>
          <p style="margin:20px 0;">
            <a href="${escapeHtml(resetUrl)}" style="background:#0F172A;color:#ffffff;padding:12px 20px;border-radius:8px;text-decoration:none;font-weight:bold;display:inline-block;">Reset MBO Admin Password</a>
          </p>
          <p style="color:#64748b;font-size:12px;">If you did not request this change, you can safely ignore this email.</p>
        </div>
      `,
    });

    return { delivered: true, mode: "smtp" };
  } catch (err) {
    const msg = err instanceof Error ? err.message : "Unknown SMTP error";
    return { delivered: false, mode: "smtp", error: msg };
  }
}

export async function sendCustomerCampaignEmail(params: {
  toEmail: string;
  customerName: string;
  subject: string;
  headline: string;
  message: string;
  shopUrl: string;
  badgeText: string;
}): Promise<EmailSendResult> {
  const cfg = resolveSmtpConfig();

  if (!cfg.host || !cfg.user || !cfg.pass) {
    return {
      delivered: false,
      mode: "unconfigured",
      error:
        "Email service is not configured yet. Add SMTP credentials in Admin Settings -> Email SMTP.",
    };
  }

  try {
    const transporter = buildTransporter(cfg);
    await transporter.sendMail({
      from: `"MBO Aquarium Shop" <${cfg.from}>`,
      to: params.toEmail,
      subject: params.subject,
      text: `Hello ${params.customerName},\n\n${params.headline}\n\n${params.message}\n\nExplore now: ${params.shopUrl}\n\nTHE MYSTERY & BEAUTY OF THE OCEAN (MBO) · Kanchrapara`,
      html: `
        <div style="font-family:Arial,sans-serif;max-width:580px;margin:0 auto;padding:24px;border:1px solid #e2e8f0;border-radius:14px;background:#ffffff;">
          <div style="background:#0F172A;color:#ffffff;padding:18px 20px;border-radius:10px;margin-bottom:18px;">
            <span style="display:inline-block;background:#1E3A8A;color:#ffffff;font-size:11px;font-weight:bold;padding:3px 10px;border-radius:999px;text-transform:uppercase;letter-spacing:0.5px;">${escapeHtml(params.badgeText)}</span>
            <h2 style="margin:10px 0 0;font-size:20px;">${escapeHtml(params.headline)}</h2>
            <p style="margin:4px 0 0;font-size:12px;color:#cbd5e1;">THE MYSTERY &amp; BEAUTY OF THE OCEAN (MBO)</p>
          </div>
          <p style="color:#334155;font-size:14px;line-height:1.6;">
            Hello <strong>${escapeHtml(params.customerName)}</strong>,
          </p>
          <div style="color:#1e293b;font-size:14px;line-height:1.65;white-space:pre-line;background:#F8FAFC;border:1px solid #e2e8f0;border-radius:10px;padding:16px;margin:14px 0;">
            ${escapeHtml(params.message)}
          </div>
          <p style="margin:20px 0;">
            <a href="${escapeHtml(params.shopUrl)}" style="background:#16A34A;color:#ffffff;padding:12px 22px;border-radius:8px;text-decoration:none;font-weight:bold;font-size:13px;display:inline-block;">Shop MBO Live Collection →</a>
          </p>
          <p style="color:#64748b;font-size:11px;line-height:1.5;margin-bottom:0;">
            Kanchrapara Aquarium Hub · WhatsApp Support: +91 8240087372
          </p>
        </div>
      `,
    });

    return { delivered: true, mode: "smtp" };
  } catch (err) {
    const msg = err instanceof Error ? err.message : "Unknown SMTP error";
    return { delivered: false, mode: "smtp", error: msg };
  }
}

export async function sendCustomerPasswordOtpEmail(params: {
  toEmail: string;
  customerName: string;
  otpCode: string;
  expiresMinutes?: number;
  smtpOverride?: SmtpConfig;
}): Promise<EmailSendResult> {
  const cfg = params.smtpOverride || resolveSmtpConfig();

  if (!cfg.host || !cfg.user || !cfg.pass) {
    return {
      delivered: false,
      mode: "unconfigured",
      error:
        "Email service is not configured yet. Please ask store admin to add SMTP credentials in Settings -> Email SMTP.",
    };
  }

  const validMins = params.expiresMinutes ?? 10;
  try {
    const transporter = buildTransporter(cfg);
    await transporter.sendMail({
      from: `"MBO Aquarium Shop" <${cfg.from}>`,
      to: params.toEmail,
      subject: `${params.otpCode} is your MBO password reset OTP`,
      text: `Hello ${params.customerName},\n\nYour One-Time Password (OTP) to reset your MBO customer account password is: ${params.otpCode}\n\nThis OTP is valid for ${validMins} minutes. Do not share this code with anyone.\n\nIf you did not request a password reset, you can safely ignore this email.`,
      html: `
        <div style="font-family:Arial,sans-serif;max-width:520px;margin:0 auto;padding:24px;border:1px solid #e2e8f0;border-radius:14px;background:#ffffff;">
          <div style="background:#0F172A;color:#ffffff;padding:16px 20px;border-radius:10px;margin-bottom:18px;">
            <h2 style="margin:0;font-size:18px;">THE MYSTERY &amp; BEAUTY OF THE OCEAN (MBO)</h2>
            <p style="margin:4px 0 0;font-size:12px;color:#cbd5e1;">Customer Account Password Reset</p>
          </div>
          <p style="color:#334155;font-size:14px;line-height:1.5;">
            Hello <strong>${escapeHtml(params.customerName)}</strong>,<br/>
            Use the 6-digit verification code below to verify your email and create a new password:
          </p>
          <div style="background:#F8FAFC;border:1px solid #cbd5e1;border-radius:10px;padding:18px;margin:16px 0;text-align:center;">
            <div style="font-size:11px;font-weight:bold;text-transform:uppercase;letter-spacing:1px;color:#64748b;margin-bottom:6px;">
              Verification OTP (Valid ${validMins} mins)
            </div>
            <div style="font-family:monospace;font-size:30px;font-weight:900;letter-spacing:6px;color:#0F172A;">
              ${escapeHtml(params.otpCode)}
            </div>
          </div>
          <p style="color:#64748b;font-size:12px;line-height:1.5;margin-bottom:0;">
            Do not share this OTP with anyone. If you did not request a password reset, you can safely ignore this email.
          </p>
        </div>
      `,
    });

    return { delivered: true, mode: "smtp" };
  } catch (err) {
    const msg = err instanceof Error ? err.message : "Unknown SMTP error";
    return { delivered: false, mode: "smtp", error: msg };
  }
}

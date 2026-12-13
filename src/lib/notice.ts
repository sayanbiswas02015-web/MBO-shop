export const WRONG_ACTION_EVENT = "mbo:wrong-action-notice";

export type NoticeTone = "error" | "warning";

export interface WrongActionNoticePayload {
  title?: string;
  message: string;
  tone?: NoticeTone;
}

const ERROR_KEYWORDS = [
  "invalid",
  "incorrect",
  "not found",
  "expired",
  "rejected",
  "failed",
  "could not",
  "cannot",
  "can't",
  "sold out",
  "out of stock",
  "minimum order",
  "supports up to",
  "please sign in",
  "please enter",
  "please complete",
  "please select",
  "please confirm",
  "please read and accept",
  "missing",
  "required",
  "unauthorized",
  "denied",
  "already exists",
  "already registered",
  "unregistered",
  "wrong",
  "mismatch",
  "do not match",
  "not configured",
  "was cancelled",
  "was canceled",
  "is disabled",
  "exceeds",
  "shortfall",
  "blocked",
  "only available",
];

export function isWrongActionMessage(message: string): boolean {
  const normalized = message.trim().toLowerCase();
  if (!normalized) return false;
  return ERROR_KEYWORDS.some((kw) => normalized.includes(kw));
}

export function inferNoticeTitle(message: string): string {
  const m = message.toLowerCase();
  if (m.includes("stock") || m.includes("sold out")) return "Stock Notice";
  if (m.includes("coupon") || m.includes("promo")) return "Coupon Not Applied";
  if (m.includes("sign in") || m.includes("password") || m.includes("credentials") || m.includes("otp") || m.includes("email")) {
    return "Authentication Notice";
  }
  if (m.includes("razorpay") || m.includes("payment") || m.includes("cod")) return "Payment Notice";
  if (m.includes("pin") || m.includes("map") || m.includes("radius") || m.includes("30 km") || m.includes("delivery")) {
    return "Delivery Notice";
  }
  return "Invalid Action";
}

export function showWrongActionNotice(
  message: string,
  title?: string,
  tone: NoticeTone = "error"
): void {
  const clean = message.trim();
  if (!clean || typeof window === "undefined") return;
  const payload: WrongActionNoticePayload = {
    title: title || inferNoticeTitle(clean),
    message: clean,
    tone,
  };
  window.dispatchEvent(new CustomEvent<WrongActionNoticePayload>(WRONG_ACTION_EVENT, { detail: payload }));
}

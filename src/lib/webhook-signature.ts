import crypto from "node:crypto";

export function verifyHmacSha256(rawBody: string, secret: string, providedSig: string): boolean {
  if (!secret || !providedSig) return false;
  const cleanProvided = providedSig.trim().replace(/^sha256=/i, "").toLowerCase();
  const expected = crypto.createHmac("sha256", secret).update(rawBody, "utf8").digest("hex").toLowerCase();
  if (cleanProvided.length !== expected.length) return false;
  return crypto.timingSafeEqual(Buffer.from(cleanProvided), Buffer.from(expected));
}

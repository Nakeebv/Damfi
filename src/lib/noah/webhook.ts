import crypto from "node:crypto";
import { getNoahConfig } from "./config";

/**
 * Noah signs webhook bodies with an EC public key. The provider's sandbox and
 * production keys are stable published values; NOAH_WEBHOOK_PUBLIC_KEY can
 * override them for a rotated key.
 */
export const NOAH_WEBHOOK_KEYS = {
  sandbox: `-----BEGIN PUBLIC KEY-----
MHYwEAYHKoZIzj0CAQYFK4EEACIDYgAEm8yBiD+kmVJ1Xc9sfRkDx0yo9+u8yiAD
PngI20KoEswz0gflp8o/z66Abqz/m9A1CBecixWdeT72pA8NZBJI6L6Osd8RV+yx
QArxeGKEVX/2QNrfPqeAKODHT5LdStGT
-----END PUBLIC KEY-----`,
  production: `-----BEGIN PUBLIC KEY-----
MHYwEAYHKoZIzj0CAQYFK4EEACIDYgAELKJhxcUGJr3XgRrf+laSAVHvp31wFhE2
XdicXvF0DAdKzSPN8bkSdjrsUA6nnVUq3M47Y7RUYugMfkagaYjUExQZVjpMFg0P
DnXWl9y0dXYDq+pzYhAgL+MNpnY0eJ78
-----END PUBLIC KEY-----`,
} as const;

export function verifyNoahSignature(raw: string, signature: string | null, publicKey?: string | null): boolean {
  if (!signature) return false;
  try {
    const config = getNoahConfig();
    const key = publicKey ?? config.webhookPublicKey ?? NOAH_WEBHOOK_KEYS[config.environment];
    const verifier = crypto.createVerify("SHA384");
    verifier.update(raw);
    return verifier.verify(key, Buffer.from(signature, "base64"));
  } catch {
    return false;
  }
}

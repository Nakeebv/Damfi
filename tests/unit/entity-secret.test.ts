import crypto from "node:crypto";
import { describe, expect, it } from "vitest";
import { encryptEntitySecret } from "@/lib/circle/entity-secret";

describe("Circle entity secret encryption", () => {
  it("encrypts the 32-byte secret with RSA-OAEP SHA-256", () => {
    const { publicKey, privateKey } = crypto.generateKeyPairSync("rsa", { modulusLength: 2048 });
    const pem = publicKey.export({ type: "spki", format: "pem" }).toString();
    const secretHex = crypto.randomBytes(32).toString("hex");

    const ciphertext = encryptEntitySecret(secretHex, pem);
    const decrypted = crypto.privateDecrypt(
      {
        key: privateKey,
        padding: crypto.constants.RSA_PKCS1_OAEP_PADDING,
        oaepHash: "sha256",
      },
      Buffer.from(ciphertext, "base64"),
    );

    expect(decrypted.toString("hex")).toBe(secretHex);
    expect(decrypted.length).toBe(32);
  });

  it("rejects a secret that is not exactly 32 bytes", () => {
    const { publicKey } = crypto.generateKeyPairSync("rsa", { modulusLength: 2048 });
    const pem = publicKey.export({ type: "spki", format: "pem" }).toString();
    expect(() => encryptEntitySecret("abcd", pem)).toThrow(/32 bytes/);
  });

  it("produces a different ciphertext each time (single-use requirement)", () => {
    const { publicKey } = crypto.generateKeyPairSync("rsa", { modulusLength: 2048 });
    const pem = publicKey.export({ type: "spki", format: "pem" }).toString();
    const secret = crypto.randomBytes(32).toString("hex");
    expect(encryptEntitySecret(secret, pem)).not.toBe(encryptEntitySecret(secret, pem));
  });
});

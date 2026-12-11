import crypto from "node:crypto";
import { afterAll, describe, expect, it } from "vitest";
import { verifyNoahSignature } from "@/lib/noah/webhook";

const { privateKey, publicKey } = crypto.generateKeyPairSync("ec", { namedCurve: "secp384r1" });
const pem = publicKey.export({ type: "spki", format: "pem" }).toString();
const previous = process.env.NOAH_WEBHOOK_PUBLIC_KEY;

afterAll(() => {
  if (previous === undefined) delete process.env.NOAH_WEBHOOK_PUBLIC_KEY;
  else process.env.NOAH_WEBHOOK_PUBLIC_KEY = previous;
});

function sign(body: string) {
  const signer = crypto.createSign("SHA384");
  signer.update(body);
  return signer.sign(privateKey).toString("base64");
}

describe("Noah webhook signature", () => {
  it("accepts a valid SHA384 signature over the raw body", () => {
    const body = JSON.stringify({ EventType: "FiatDeposit", Data: { ID: "x" } });
    process.env.NOAH_WEBHOOK_PUBLIC_KEY = pem;
    expect(verifyNoahSignature(body, sign(body), pem)).toBe(true);
  });

  it("rejects tampering and missing signatures", () => {
    const body = JSON.stringify({ EventType: "FiatDeposit", Data: { ID: "x" } });
    expect(verifyNoahSignature(`${body} `, sign(body), pem)).toBe(false);
    expect(verifyNoahSignature(body, null, pem)).toBe(false);
  });
});

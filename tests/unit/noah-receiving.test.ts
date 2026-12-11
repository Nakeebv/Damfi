import { describe, expect, it } from "vitest";
import { receivingPolicies, receivingPolicy } from "@/lib/receiving";

describe("Noah fiat receiving policy", () => {
  it("restricts EUR accounts for Nigeria-resident customers", () => {
    const policy = receivingPolicy("NG", "EUR");
    expect(policy.available).toBe(false);
    expect(policy.code).toBe("provider_policy_restricted");
  });

  it("allows USD attempts for Nigeria and EUR for other countries, subject to provider response", () => {
    expect(receivingPolicy("NG", "USD").available).toBe(true);
    expect(receivingPolicy("US", "EUR").available).toBe(true);
  });

  it("returns both currency policies", () => {
    expect(receivingPolicies("NG")).toMatchObject({
      USD: { available: true },
      EUR: { available: false, code: "provider_policy_restricted" },
    });
  });
});

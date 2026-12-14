import { describe, expect, it } from "vitest";
import { ROUTE_REGISTRY, ACTION_REGISTRY } from "@/lib/admin/route-registry";
import { FEATURES } from "@/lib/feature-definitions";

describe("admin control-plane registries", () => {
  it("registers every route exactly once with a valid access class", () => {
    const keys = ROUTE_REGISTRY.map((route) => `${route.method}:${route.path}`);
    expect(new Set(keys).size).toBe(keys.length);
    for (const route of ROUTE_REGISTRY) {
      expect(route.path.startsWith("/")).toBe(true);
      expect(["public", "customer", "admin", "system", "internal"]).toContain(route.access);
      expect(route.auth.length).toBeGreaterThan(0);
    }
  });

  it("registers only administrator actions with known API paths", () => {
    expect(ACTION_REGISTRY.length).toBeGreaterThan(0);
    for (const action of ACTION_REGISTRY) {
      expect(action.path.startsWith("/api/admin/")).toBe(true);
      expect(action.permission).toBe("admin");
      expect(action.audited).toBe(true);
    }
  });

  it("marks provider-dependent features as non-configurable", () => {
    expect(FEATURES.find((feature) => feature.key === "statements")?.configurable).toBe(true);
    expect(FEATURES.find((feature) => feature.key === "receipts")?.configurable).toBe(true);
    expect(FEATURES.find((feature) => feature.key === "crypto_withdrawals")?.configurable).toBe(false);
    expect(FEATURES.find((feature) => feature.key === "usd_accounts")?.configurable).toBe(false);
  });
});

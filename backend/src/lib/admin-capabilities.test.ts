import { describe, expect, it } from "vitest";
import {
  capabilitiesFromDbRow,
  effectiveCapabilities,
  withAdminBaselineCapabilities
} from "./admin-capabilities.js";

describe("withAdminBaselineCapabilities", () => {
  it("adds manage_wallets:write when missing", () => {
    expect(withAdminBaselineCapabilities(["withdrawals:read"])).toEqual([
      "withdrawals:read",
      "manage_wallets:write"
    ]);
  });

  it("leaves wildcard access unchanged", () => {
    expect(withAdminBaselineCapabilities(["*"])).toEqual(["*"]);
  });

  it("does not duplicate manage_wallets:write", () => {
    expect(withAdminBaselineCapabilities(["manage_wallets:write", "audit:read"])).toEqual([
      "manage_wallets:write",
      "audit:read"
    ]);
  });
});

describe("capabilitiesFromDbRow", () => {
  it("injects manage_wallets:write for explicit admin capability lists", () => {
    expect(capabilitiesFromDbRow("admin", ["operators:manage"])).toEqual([
      "operators:manage",
      "manage_wallets:write"
    ]);
  });
});

describe("effectiveCapabilities", () => {
  it("injects manage_wallets:write from JWT caps", () => {
    expect(
      effectiveCapabilities({
        sub: "u1",
        email: "a@b.com",
        role: "admin",
        adminCaps: ["users:read"]
      })
    ).toEqual(["users:read", "manage_wallets:write"]);
  });
});

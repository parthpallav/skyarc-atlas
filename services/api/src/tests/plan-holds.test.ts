import { describe, expect, it } from "vitest";
import { holdMinutesForPlan } from "../lib/media-planning/hold-policy.js";

describe("holdMinutesForPlan", () => {
  it("holds current plans and site requests for 72 hours, awaiting media owners", () => {
    expect(holdMinutesForPlan("APPROVED")).toBe(72 * 60);
    expect(holdMinutesForPlan("DRAFT")).toBe(72 * 60);
  });

  it("keeps the short hold for proposals nobody has chosen yet", () => {
    expect(holdMinutesForPlan("PROPOSED")).toBe(30);
  });

  it("can be configured, and ignores nonsense values", () => {
    expect(holdMinutesForPlan("APPROVED", "24")).toBe(24 * 60);
    expect(holdMinutesForPlan("APPROVED", "-1")).toBe(72 * 60);
    expect(holdMinutesForPlan("APPROVED", "abc")).toBe(72 * 60);
  });
});

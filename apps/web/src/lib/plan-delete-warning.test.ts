import { describe, expect, it } from "vitest";
import { completedPlanWarning } from "./plan-delete-warning";

describe("completedPlanWarning", () => {
  it("warns that a completed campaign loses its record", () => {
    expect(completedPlanWarning("COMPLETED")).toBe(" This campaign is completed, so this removes part of its record of what ran.");
  });
  it("adds nothing otherwise", () => {
    expect(completedPlanWarning("DRAFT")).toBe("");
    expect(completedPlanWarning(undefined)).toBe("");
  });
});

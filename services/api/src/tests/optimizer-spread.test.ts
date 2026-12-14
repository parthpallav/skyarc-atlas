import { describe, expect, it } from "vitest";
import { optimizeMediaPlan, type InventoryCandidate } from "../lib/media-planning/optimizer.js";

const site = (
  inventoryId: string,
  score: number,
  rateAmount: number,
  road: string,
  inventoryType = "STATIC_BILLBOARD"
): InventoryCandidate => ({
  inventoryId,
  locationId: inventoryId,
  score,
  rateAmount,
  road,
  inventoryType,
});

const catalog = [
  site("flagship", 92, 337_000, "Kalawad Road", "UNIPOLE"),
  site("digital", 86, 90_000, "150 Feet Ring Road", "DIGITAL_BILLBOARD"),
  site("kiosk", 82, 36_000, "Yagnik Road", "KIOSK"),
  site("board-a", 85, 80_000, "University Road"),
  site("board-b", 84, 75_000, "Gondal Road"),
  site("shelter", 80, 40_000, "Bedi Road", "BUS_SHELTER"),
  site("board-c", 83, 70_000, "Jamnagar Road"),
];

describe("optimizeMediaPlan spread", () => {
  const result = optimizeMediaPlan(catalog, { totalBudget: 500_000, maxLocations: 10 });

  it("does not let one site take most of the budget when there are alternatives", () => {
    expect(result.items.map((item) => item.inventoryId)).not.toContain("flagship");
  });

  it("builds a mixed plan of many sites inside the budget", () => {
    expect(result.items.length).toBeGreaterThanOrEqual(5);
    expect(result.totalAllocated).toBeLessThanOrEqual(500_000);
    expect(result.totalAllocated + result.remainingBudget).toBe(500_000);
  });

  it("ranks by the score the planner sees", () => {
    const scores = result.items.map(
      (item) => catalog.find((row) => row.inventoryId === item.inventoryId)!.score
    );
    expect(scores).toEqual([...scores].sort((a, b) => b - a));
    expect(result.items.map((item) => item.rank)).toEqual(result.items.map((_, i) => i + 1));
  });

  it("still buys an expensive site when it is the only choice", () => {
    const only = optimizeMediaPlan([catalog[0]!], { totalBudget: 500_000 });
    expect(only.items).toHaveLength(1);
  });
});

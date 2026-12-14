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

describe("optimizeMediaPlan per-slot preference", () => {
  const dear = [
    site("big-a", 93, 195_000, "Kalawad Road", "UNIPOLE"),
    site("big-b", 91, 132_000, "Yagnik Road", "DIGITAL_BILLBOARD"),
  ];
  const modest = Array.from({ length: 8 }, (_, i) =>
    site(`modest-${i}`, 84 - i * 0.5, 55_000 + i * 2_000, `Road ${i}`, i % 2 ? "KIOSK" : "STATIC_BILLBOARD")
  );

  it("chooses more, comparably good sites when there are enough of them", () => {
    const result = optimizeMediaPlan([...dear, ...modest], {
      totalBudget: 500_000,
      maxLocations: 8,
    });
    expect(result.items.length).toBeGreaterThanOrEqual(7);
    expect(result.totalAllocated).toBeLessThanOrEqual(500_000);
  });
});

describe("optimizeMediaPlan format mix", () => {
  const boards = Array.from({ length: 8 }, (_, i) =>
    site(`static-${i}`, 85 - i * 0.2, 55_000, `Road ${i}`)
  );
  const result = optimizeMediaPlan(
    [
      ...boards,
      site("screen", 83, 140_000, "Ring Road", "DIGITAL_BILLBOARD"),
      site("totem", 80, 36_000, "Yagnik Road", "KIOSK"),
      site("shelter-a", 86, 52_000, "Bedi Road", "BUS_SHELTER"),
      site("shelter-b", 86, 52_000, "Gondal Road", "BUS_SHELTER"),
    ],
    { totalBudget: 500_000, maxLocations: 8 }
  );

  it("includes hoarding, digital and kiosk when each is affordable and comparable", () => {
    const ids = result.items.map((item) => item.inventoryId);
    expect(ids).toContain("screen");
    expect(ids).toContain("totem");
    expect(ids.some((id) => id.startsWith("static"))).toBe(true);
  });
});

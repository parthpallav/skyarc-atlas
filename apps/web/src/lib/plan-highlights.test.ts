import { describe, expect, it } from "vitest";
import { planHighlights, swapDelta, spendByFormat } from "./plan-highlights";

const item = (id: string, road: string, type: string, cost: number, score: number, status = "PENDING") => ({
  id,
  inventoryType: type,
  budgetAllocated: cost,
  approvalStatus: status,
  location: { road, name: id },
  skyarcIndex: { overallScore: score },
});

const items = [
  item("a", "Kalawad Road", "UNIPOLE", 150_000, 90),
  item("b", "Yagnik Road", "KIOSK", 40_000, 82),
  item("c", "Kalawad Road", "DIGITAL_BILLBOARD", 90_000, 86),
];

describe("planHighlights", () => {
  const result = planHighlights({
    items,
    budget: 500_000,
    available: [{ rateAmount: 60_000 }, { rateAmount: 90_000 }, { rateAmount: 400_000 }],
  });

  it("counts sites, corridors and formats", () => {
    expect(result.summary).toBe("3 sites · 2 corridors · 1 hoarding, 1 digital, 1 kiosk");
  });

  it("says how much is unused and what it could still buy", () => {
    expect(result.unused).toBe(220_000);
    expect(result.roomForMore).toBe(2);
  });

  it("picks the strongest site and the cheapest score point", () => {
    expect(result.bestVisibilityId).toBe("a");
    expect(result.bestValueId).toBe("b");
  });

  it("lists what still needs a media owner", () => {
    expect(result.awaitingApproval).toBe(3);
  });

  it("reports overspend instead of unused money", () => {
    const over = planHighlights({ items, budget: 200_000, available: [] });
    expect(over.unused).toBe(0);
    expect(over.overBy).toBe(80_000);
  });
});

describe("swapDelta", () => {
  it("states the price and score change", () => {
    expect(swapDelta({ cost: 90_000, score: 86 }, { cost: 40_000, score: 88 })).toEqual({
      price: -50_000,
      score: 2,
    });
  });

  it("leaves unknown values out", () => {
    expect(swapDelta({ cost: 90_000, score: 86 }, {})).toEqual({ price: null, score: null });
  });
});

describe("spendByFormat", () => {
  it("splits the money by format and ignores empty formats", () => {
    expect(
      spendByFormat([
        { inventoryType: "UNIPOLE", budgetAllocated: 60_000 },
        { inventoryType: "UNIPOLE", budgetAllocated: 40_000 },
        { inventoryType: "DIGITAL_BILLBOARD", budgetAllocated: 100_000 },
      ])
    ).toEqual([
      { bucket: "hoarding", amount: 100_000 },
      { bucket: "digital", amount: 100_000 },
    ]);
  });
});

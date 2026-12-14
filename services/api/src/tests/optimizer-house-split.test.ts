import { describe, expect, it, vi } from "vitest";
import { optimizeMediaPlan, type InventoryCandidate } from "../lib/media-planning/optimizer.js";
import { buildOptimizerCandidates } from "../lib/media-planning/run-optimization.js";

// Pure calculations: no database needed (CI has none).
vi.mock("../lib/prisma.js", () => ({ prisma: {} }));

const site = (
  inventoryId: string,
  skyarcOwned: boolean,
  score: number,
  rateAmount: number
): InventoryCandidate => ({
  inventoryId,
  locationId: inventoryId,
  score,
  rateAmount,
  road: `Road ${inventoryId}`,
  inventoryType: "STATIC_BILLBOARD",
  skyarcOwned,
});

const skyarcShare = (ids: string[], catalog: InventoryCandidate[]) => {
  const picked = catalog.filter((row) => ids.includes(row.inventoryId));
  const total = picked.reduce((sum, row) => sum + row.rateAmount, 0);
  const own = picked.filter((row) => row.skyarcOwned).reduce((sum, row) => sum + row.rateAmount, 0);
  return Math.round((own / total) * 100);
};

const plan = (catalog: InventoryCandidate[]) =>
  optimizeMediaPlan(catalog, { totalBudget: 500_000, maxLocations: 8 }).items.map(
    (item) => item.inventoryId
  );

const group = (prefix: string, own: boolean, score: number, rate: number) =>
  Array.from({ length: 8 }, (_, i) => site(`${prefix}-${i}`, own, score - i * 0.1, rate));

describe("Skyarc 60/40 split", () => {
  it("puts about 60% on Skyarc even when partner sites score higher", () => {
    const catalog = [...group("partner", false, 92, 60_000), ...group("own", true, 80, 60_000)];
    const share = skyarcShare(plan(catalog), catalog);
    expect(share).toBeGreaterThanOrEqual(55);
    expect(share).toBeLessThanOrEqual(65);
  });

  it("keeps partner sites in the plan when Skyarc sites score higher", () => {
    const catalog = [...group("own", true, 92, 60_000), ...group("partner", false, 80, 60_000)];
    const share = skyarcShare(plan(catalog), catalog);
    expect(share).toBeGreaterThanOrEqual(55);
    expect(share).toBeLessThanOrEqual(65);
  });

  it("gets close to the split when prices differ", () => {
    const catalog = [...group("partner", false, 90, 45_000), ...group("own", true, 84, 90_000)];
    const share = skyarcShare(plan(catalog), catalog);
    expect(share).toBeGreaterThanOrEqual(50);
    expect(share).toBeLessThanOrEqual(70);
  });

  it("still plans when only one side has sites", () => {
    expect(plan(group("partner", false, 90, 60_000)).length).toBeGreaterThan(0);
    expect(plan(group("own", true, 90, 60_000)).length).toBeGreaterThan(0);
  });
});

describe("which sites are Skyarc's", () => {
  const row = (id: string, ownerType: string | null) => ({
    id,
    inventoryType: "UNIPOLE",
    screen: {
      locationId: `loc-${id}`,
      location: {
        name: "Site",
        road: "Yagnik Road",
        skyarcSiteCode: `SKY-${id}`,
        organization: ownerType ? { type: ownerType } : null,
        attributes: [],
        scores: [{ overallScore: 80, overallConfidence: 0.8, componentsJson: {} }],
      },
    },
    rateCards: [{ amount: 50_000 }],
  });

  it("is decided by the owning organisation, not the public site code", () => {
    const candidates = buildOptimizerCandidates([
      row("own", "INTERNAL"),
      row("vendor", "VENDOR"),
      row("unowned", null),
    ]);
    expect(candidates.map((candidate) => candidate.skyarcOwned)).toEqual([true, false, false]);
  });
});

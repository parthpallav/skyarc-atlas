import {
  DEFAULT_MIN_SKYARC_BUDGET_MIX_PERCENT,
  budgetMixPercent,
  inventoryTypeBucket,
} from "@skyarc/shared";

export interface MediaPlanConstraints {
  totalBudget: number;
  minLocations?: number;
  maxLocations?: number;
  /** Target % of allocated budget on Skyarc-owned sites; the rest goes to partners. */
  skyarcBudgetTargetPercent?: number;
}

export interface InventoryCandidate {
  inventoryId: string;
  locationId: string;
  score: number;
  rateAmount: number;
  road?: string | null;
  inventoryType?: string | null;
  goalFit?: number;
  skyarcOwned?: boolean;
  premiumSite?: boolean;
}

export interface PlanAlternative {
  inventoryId: string;
  locationId: string;
  score: number;
}

export interface OptimizerResult {
  items: Array<{
    inventoryId: string;
    locationId: string;
    budgetAllocated: number;
    rank: number;
    alternatives: PlanAlternative[];
  }>;
  totalAllocated: number;
  remainingBudget: number;
}

/** Split a budget across weights so the parts always sum to totalBudget. */
export function allocateBudgetByWeights(
  weights: number[],
  totalBudget: number
): number[] {
  if (weights.length === 0) return [];
  const safe = weights.map((weight) => (weight > 0 ? weight : 0));
  const sum = safe.reduce((total, weight) => total + weight, 0);
  if (sum <= 0) {
    const share = Math.floor(totalBudget / weights.length);
    return weights.map((_, index) =>
      index === weights.length - 1 ? totalBudget - share * (weights.length - 1) : share
    );
  }
  const shares = safe.map((weight) => Math.floor((totalBudget * weight) / sum));
  const leftover = totalBudget - shares.reduce((total, share) => total + share, 0);
  shares[shares.length - 1] += leftover;
  return shares;
}

function bucketOf(type?: string | null): string {
  const value = (type ?? "").toUpperCase();
  if (value.includes("KIOSK") || value === "STANDEE") return "kiosk";
  if (value.includes("DIGITAL")) return "digital";
  if (value.includes("BUS_SHELTER")) return "shelter";
  if (value.includes("STATIC") || value === "UNIPOLE" || value === "GANTRY" || value.includes("HOARDING")) {
    return "hoarding";
  }
  return "other";
}

function packScore(
  candidate: InventoryCandidate,
  usedRoads: Set<string>,
  usedBuckets: Set<string>
): number {
  const quality = candidate.goalFit ?? candidate.score;
  const road = (candidate.road ?? "").trim().toLowerCase();
  const bucket = bucketOf(candidate.inventoryType);
  const coverage = road && !usedRoads.has(road) ? 18 : 0;
  const mix = !usedBuckets.has(bucket) ? 12 : 0;
  const premium = candidate.premiumSite ? 14 : 0;
  const skyarc = candidate.skyarcOwned ? 6 : 0;
  return quality * 0.7 + coverage + mix + premium + skyarc;
}

function selectedMixPercent(selected: InventoryCandidate[]): number {
  return budgetMixPercent(
    selected.map((row) => ({
      budgetAllocated: row.rateAmount,
      included: row.skyarcOwned === true,
    }))
  );
}

function skyarcGap(selected: InventoryCandidate[], targetPercent: number): number {
  return Math.abs(selectedMixPercent(selected) - targetPercent);
}

/**
 * Exchange sites until the Skyarc share is as close to the target as the budget
 * allows, in either direction. Site count and budget limit are preserved.
 */
function balanceSkyarcShare(
  selected: InventoryCandidate[],
  pool: InventoryCandidate[],
  totalBudget: number,
  targetPercent: number
): InventoryCandidate[] {
  let working = selected;
  for (let attempt = 0; attempt < 40; attempt++) {
    const gap = skyarcGap(working, targetPercent);
    if (gap <= SPLIT_TOLERANCE_PERCENT) break;

    const spent = working.reduce((sum, row) => sum + row.rateAmount, 0);
    const spare = pool.filter(
      (row) => row.rateAmount > 0 && !working.some((pick) => pick.inventoryId === row.inventoryId)
    );
    const options = working.flatMap((victim) =>
      spare
        .filter(
          (row) =>
            row.skyarcOwned !== victim.skyarcOwned &&
            spent - victim.rateAmount + row.rateAmount <= totalBudget
        )
        .map((row) => {
          const next = working.map((pick) => (pick === victim ? row : pick));
          return { next, gap: skyarcGap(next, targetPercent), quality: qualityOf(row) };
        })
    );
    const best = options.sort((a, b) => a.gap - b.gap || b.quality - a.quality)[0];
    if (!best || best.gap >= gap) break;
    working = best.next;
  }
  return working;
}

function roadKey(candidate: InventoryCandidate): string {
  return (candidate.road ?? "").trim().toLowerCase();
}

/** No single site should take more than this share when others are available. */
const MAX_SITE_SHARE = 0.45;
/** A site may cost this many times an even split of the budget per requested site. */
const FAIR_SHARE_STRETCH = 1.8;
/** Plans rarely go past this, so it bounds how thin the even split gets. */
const TYPICAL_PLAN_SITES = 8;
/** How far from the Skyarc target a plan may sit before sites are exchanged. */
const SPLIT_TOLERANCE_PERCENT = 5;
/** Beyond the minimum, a site must be close in quality to those already chosen. */
const QUALITY_FLOOR = 0.8;
/** Kept unspent for the planner's own additions once the plan is nearly complete. */
const LEFTOVER_FLOOR = 40_000;

function qualityOf(row: InventoryCandidate): number {
  return row.goalFit ?? row.score;
}

function cheapestTotal(rows: InventoryCandidate[], count: number): number {
  if (count <= 0) return 0;
  return rows
    .map((row) => row.rateAmount)
    .sort((a, b) => a - b)
    .slice(0, count)
    .reduce((sum, rate) => sum + rate, 0);
}

/** Narrow a pool by a preference, but never to nothing. */
function prefer<Row extends InventoryCandidate>(
  pool: Row[],
  test: (row: Row) => boolean
): Row[] {
  const kept = pool.filter(test);
  return kept.length > 0 ? kept : pool;
}

/**
 * Packs a mix of roads and formats at real customer prices, up to the number of
 * sites asked for. Weak sites are never added just to use up the budget.
 */
export function optimizeMediaPlan(
  candidates: InventoryCandidate[],
  constraints: MediaPlanConstraints
): OptimizerResult {
  const normalized = candidates.map((row) => ({
    ...row,
    skyarcOwned: row.skyarcOwned === true,
    premiumSite: row.premiumSite === true,
  }));
  const remaining = [...normalized];
  const selected: InventoryCandidate[] = [];
  let leftover = constraints.totalBudget;
  const maxLocations = Math.min(constraints.maxLocations ?? 8, 50);
  const minLocations = Math.min(constraints.minLocations ?? 3, maxLocations);
  const usedRoads = new Set<string>();
  const usedBuckets = new Set<string>();
  const skyarcTarget =
    constraints.skyarcBudgetTargetPercent ?? DEFAULT_MIN_SKYARC_BUDGET_MIX_PERCENT;
  const fairCap =
    (constraints.totalBudget / Math.max(1, Math.min(maxLocations, TYPICAL_PLAN_SITES))) *
    FAIR_SHARE_STRETCH;
  // Only steer towards modest prices when there is a real choice of such sites.
  const enoughModestSites =
    remaining.filter((row) => row.rateAmount > 0 && row.rateAmount <= fairCap).length >=
    minLocations * 2;

  while (selected.length < maxLocations) {
    let pool = remaining.filter(
      (candidate) => candidate.rateAmount > 0 && candidate.rateAmount <= leftover
    );
    if (selected.length >= minLocations) {
      const average = selected.reduce((sum, row) => sum + qualityOf(row), 0) / selected.length;
      pool = pool.filter((candidate) => qualityOf(candidate) >= average * QUALITY_FLOOR);
    }
    if (pool.length === 0) break;

    // Leave enough to still reach the minimum number of sites.
    const stillNeeded = minLocations - selected.length - 1;
    pool = prefer(pool, (candidate) => {
      const others = remaining.filter((row) => row !== candidate && row.rateAmount > 0);
      return candidate.rateAmount + cheapestTotal(others, stillNeeded) <= leftover;
    });
    pool = prefer(
      pool,
      (candidate) => candidate.rateAmount <= constraints.totalBudget * MAX_SITE_SHARE
    );
    // Buy from whichever side is behind the Skyarc / partner split.
    const spent = selected.reduce((sum, row) => sum + row.rateAmount, 0);
    const ownSpent = selected
      .filter((row) => row.skyarcOwned)
      .reduce((sum, row) => sum + row.rateAmount, 0);
    const skyarcTurn = ownSpent * 100 <= spent * skyarcTarget;
    pool = prefer(pool, (candidate) => (candidate.skyarcOwned === true) === skyarcTurn);
    // Get one of each format the plan summary reports before doubling up.
    const covered = new Set(selected.map((row) => inventoryTypeBucket(row.inventoryType)));
    pool = prefer(pool, (candidate) => {
      const format = inventoryTypeBucket(candidate.inventoryType);
      return format !== "other" && !covered.has(format);
    });
    if (enoughModestSites) {
      pool = prefer(pool, (candidate) => candidate.rateAmount <= fairCap);
    }
    if (selected.length >= Math.max(1, minLocations - 1)) {
      pool = prefer(pool, (candidate) => leftover - candidate.rateAmount >= LEFTOVER_FLOOR);
    }

    pool.sort((a, b) => packScore(b, usedRoads, usedBuckets) - packScore(a, usedRoads, usedBuckets));
    const pick = pool[0]!;
    selected.push(pick);
    leftover -= pick.rateAmount;
    const road = roadKey(pick);
    if (road) usedRoads.add(road);
    usedBuckets.add(bucketOf(pick.inventoryType));
    const index = remaining.findIndex((row) => row.inventoryId === pick.inventoryId);
    if (index >= 0) remaining.splice(index, 1);
    if (leftover <= 0) break;
  }

  const balanced = balanceSkyarcShare(
    selected,
    normalized,
    constraints.totalBudget,
    skyarcTarget
  );

  const ranked = [...balanced].sort(
    (a, b) => b.score - a.score || qualityOf(b) - qualityOf(a)
  );
  const items = ranked.map((candidate, index) => ({
    inventoryId: candidate.inventoryId,
    locationId: candidate.locationId,
    budgetAllocated: Math.max(0, candidate.rateAmount),
    rank: index + 1,
    alternatives: [] as PlanAlternative[],
  }));
  const totalAllocated = items.reduce((sum, item) => sum + item.budgetAllocated, 0);

  return {
    items,
    totalAllocated,
    remainingBudget: Math.max(0, constraints.totalBudget - totalAllocated),
  };
}

export function candidatesThatFitRemaining(
  leftovers: InventoryCandidate[],
  remainingBudget: number
): InventoryCandidate[] {
  if (remainingBudget <= 0) return [];
  return leftovers
    .filter((candidate) => candidate.rateAmount > 0 && candidate.rateAmount <= remainingBudget)
    .sort((a, b) => (b.goalFit ?? b.score) - (a.goalFit ?? a.score));
}

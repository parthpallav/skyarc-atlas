import { inventoryTypeBucket } from "@skyarc/shared";

type HighlightItem = {
  id: string;
  inventoryType?: string | null;
  budgetAllocated: number;
  approvalStatus?: string;
  location?: { road?: string | null };
  skyarcIndex?: { overallScore?: number };
};

const plural = (count: number, word: string) => `${count} ${word}${count === 1 ? "" : "s"}`;

/** How many more sites the unused budget could buy, cheapest first. */
function countAffordable(prices: number[], budget: number): number {
  let left = budget;
  let count = 0;
  for (const price of [...prices].sort((a, b) => a - b)) {
    if (price <= 0 || price > left) continue;
    left -= price;
    count += 1;
  }
  return count;
}

/** Facts about a plan that are computed from its own lines, never guessed. */
export function planHighlights(input: {
  items: HighlightItem[];
  budget: number;
  available: Array<{ rateAmount: number }>;
}) {
  const { items, budget } = input;
  const allocated = items.reduce((sum, item) => sum + item.budgetAllocated, 0);
  const corridors = new Set(
    items.map((item) => item.location?.road?.trim().toLowerCase()).filter(Boolean)
  ).size;

  const formatCounts = (["hoarding", "digital", "kiosk", "other"] as const)
    .map((bucket) => ({
      bucket,
      count: items.filter((item) => inventoryTypeBucket(item.inventoryType) === bucket).length,
    }))
    .filter((row) => row.count > 0);
  const formats = formatCounts.map((row) => `${row.count} ${row.bucket}`).join(", ");

  const scored = items.filter((item) => (item.skyarcIndex?.overallScore ?? 0) > 0);
  const score = (item: HighlightItem) => item.skyarcIndex!.overallScore!;
  const bestVisibility = [...scored].sort((a, b) => score(b) - score(a))[0];
  const bestValue = [...scored]
    .filter((item) => item.budgetAllocated > 0)
    .sort((a, b) => a.budgetAllocated / score(a) - b.budgetAllocated / score(b))[0];

  const unused = Math.max(0, budget - allocated);
  return {
    summary: [
      plural(items.length, "site"),
      corridors > 0 ? plural(corridors, "corridor") : null,
      formats || null,
    ]
      .filter(Boolean)
      .join(" · "),
    siteCount: items.length,
    corridors,
    formatCounts,
    unused,
    overBy: budget > 0 ? Math.max(0, allocated - budget) : 0,
    roomForMore: countAffordable(
      input.available.map((site) => site.rateAmount),
      unused
    ),
    bestVisibilityId: bestVisibility?.id ?? null,
    bestValueId: items.length > 1 ? (bestValue?.id ?? null) : null,
    awaitingApproval: items.filter((item) => (item.approvalStatus ?? "PENDING") === "PENDING")
      .length,
  };
}

export function swapDelta(
  current: { cost: number; score?: number },
  next: { cost?: number; score?: number }
) {
  return {
    price: next.cost != null && next.cost > 0 ? next.cost - current.cost : null,
    score:
      next.score != null && current.score != null ? Math.round(next.score - current.score) : null,
  };
}

/** Money spent on each format, for the spend bar. */
export function spendByFormat(
  items: ReadonlyArray<{ inventoryType?: string | null; budgetAllocated: number }>
) {
  return (["hoarding", "digital", "kiosk", "other"] as const)
    .map((bucket) => ({
      bucket,
      amount: items
        .filter((item) => inventoryTypeBucket(item.inventoryType) === bucket)
        .reduce((sum, item) => sum + item.budgetAllocated, 0),
    }))
    .filter((row) => row.amount > 0);
}

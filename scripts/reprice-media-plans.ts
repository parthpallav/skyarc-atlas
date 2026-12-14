/**
 * Recalculate stored plan lines with the same function the app now uses.
 *
 *   pnpm tsx scripts/reprice-media-plans.ts           # dry run, prints changes
 *   pnpm tsx scripts/reprice-media-plans.ts --apply   # writes them
 *
 * Live, completed and cancelled campaigns are left alone: their amounts may
 * already be invoiced.
 */
import { PrismaClient } from "@prisma/client";
import { flightPriceForInventory } from "../services/api/src/lib/media-planning/rates.js";

const prisma = new PrismaClient();
const apply = process.argv.includes("--apply");

const inventoryInclude = {
  rateCards: { take: 1, orderBy: { effectiveFrom: "desc" as const } },
  screen: { include: { location: { select: { skyarcCommercialJson: true } } } },
};

async function main() {
  const items = await prisma.mediaPlanItem.findMany({
    where: {
      mediaPlan: {
        campaign: { lifecycleStatus: { notIn: ["ACTIVE", "COMPLETED", "CANCELLED"] } },
      },
    },
    include: {
      mediaPlan: { include: { campaign: true } },
      inventory: { include: inventoryInclude },
    },
  });

  let changed = 0;
  for (const item of items) {
    const { campaign } = item.mediaPlan;
    if (!campaign.startDate || !campaign.endDate) continue;
    const next = flightPriceForInventory(item.inventory, campaign);
    const current = Number(item.budgetAllocated);
    if (next <= 0 || next === current) continue;
    changed += 1;
    console.log(`${campaign.name} | ${item.mediaPlan.name} | ${item.id}: ${current} -> ${next}`);
    if (apply) {
      await prisma.mediaPlanItem.update({
        where: { id: item.id },
        data: { budgetAllocated: next },
      });
    }
  }
  console.log(`${changed} of ${items.length} lines ${apply ? "updated" : "would change (dry run)"}`);
}

main().finally(() => prisma.$disconnect());

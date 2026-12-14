import { parseSkyarcLocationCommercial } from "@skyarc/shared";

/** Minimal inventory shape for customer-facing list rates (no Prisma imports). */
export type RateInventoryRow = {
  rateCards: Array<{ amount: unknown; period?: string | null }>;
  screen: {
    location: {
      skyarcCommercialJson?: unknown;
    };
  };
};

export function customerRateForInventory(inv: RateInventoryRow): number {
  const commercial = parseSkyarcLocationCommercial(inv.screen.location.skyarcCommercialJson);
  if (commercial.clientRateAmount != null && commercial.clientRateAmount > 0) {
    return commercial.clientRateAmount;
  }
  return Number(inv.rateCards[0]?.amount ?? 0);
}

export function ratePeriodForInventory(inv: RateInventoryRow): string {
  const commercial = parseSkyarcLocationCommercial(inv.screen.location.skyarcCommercialJson);
  return (
    commercial.ratePeriod ??
    inv.rateCards[0]?.period ??
    "monthly"
  ).toLowerCase();
}

/** Flight dates are chosen in India; the web app stores them as UTC instants. */
const IST_OFFSET_MS = 330 * 60_000;
const DAY_MS = 86_400_000;
export const GST_PERCENT = 18;

function istDay(date: Date): number {
  return Math.floor((date.getTime() + IST_OFFSET_MS) / DAY_MS);
}

/** Inclusive campaign day count on the India calendar. */
export function campaignFlightDays(startDate: Date, endDate: Date): number {
  const days = istDay(endDate) - istDay(startDate) + 1;
  return days > 0 ? days : 0;
}

export type Flight = { startDate?: Date | null; endDate?: Date | null };

/**
 * Convert a stored face rate into an estimated flight cost for packing.
 * Monthly cards are pro-rated by days/30; daily cards multiply by days; play left as-is.
 */
export function flightCostFromStoredRate(input: {
  rateAmount: number;
  ratePeriod?: string | null;
  startDate: Date;
  endDate: Date;
}): number {
  const amount = Math.max(0, Number(input.rateAmount) || 0);
  if (amount <= 0) return 0;
  const days = campaignFlightDays(input.startDate, input.endDate);
  if (days <= 0) return amount;
  const period = (input.ratePeriod ?? "monthly").toLowerCase();
  if (period === "daily" || period === "day") {
    return Math.round(amount * days);
  }
  if (period === "play" || period === "slot") {
    return Math.round(amount);
  }
  // monthly (default) and unknown → pro-rate by 30-day commercial month
  return Math.round((amount * days) / 30);
}

/**
 * The only way to price a site for a campaign. Generate, add, swap, requests,
 * alternatives and exports all go through here so the numbers always agree.
 */
export function flightPriceForInventory(inv: RateInventoryRow, flight?: Flight): number {
  const rate = customerRateForInventory(inv);
  if (!flight?.startDate || !flight.endDate) return rate;
  return flightCostFromStoredRate({
    rateAmount: rate,
    ratePeriod: ratePeriodForInventory(inv),
    startDate: flight.startDate,
    endDate: flight.endDate,
  });
}

/** Subtotal, GST and total in whole rupees. */
export function proposalTotals(amounts: number[], gstPercent = GST_PERCENT) {
  const subtotal = amounts.reduce((sum, amount) => sum + Math.max(0, Math.round(amount)), 0);
  const gst = Math.round((subtotal * gstPercent) / 100);
  return { subtotal, gstPercent, gst, total: subtotal + gst };
}

/** What a plan actually spends: the sum of its stored site rates. */
export function plannedSpend(items: ReadonlyArray<{ budgetAllocated: unknown }>): number {
  return items.reduce((sum, item) => sum + Math.round(Number(item.budgetAllocated ?? 0)), 0);
}

import { INVENTORY_HOLD_TTL_MINUTES } from "@skyarc/shared";

const DEFAULT_PLAN_HOLD_HOURS = 72;

/**
 * Current plans and site requests wait on people (media owners), so they hold
 * inventory for days. Unchosen proposals keep the short cart-style hold.
 */
export function holdMinutesForPlan(
  planStatus: string,
  configuredHours: string | undefined = process.env.PLAN_HOLD_TTL_HOURS
): number {
  if (planStatus !== "APPROVED" && planStatus !== "DRAFT") return INVENTORY_HOLD_TTL_MINUTES;
  const hours = Number(configuredHours);
  return (hours > 0 ? hours : DEFAULT_PLAN_HOLD_HOURS) * 60;
}

export type ExistingVendorSite = {
  id: string;
  name: string;
  vendorMediaCode: string | null;
  status: string;
  cardRateAmount: number | null;
  hasActiveHoldOrBooking: boolean;
};

export type VendorReplaceRow = {
  name: string;
  vendorMediaCode?: string;
  area?: string;
  locationDescription?: string;
  city?: string;
  district?: string;
  state?: string;
  latitude?: number;
  longitude?: number;
  mediaType?: string;
  widthFt?: number;
  heightFt?: number;
  sqft?: number;
  lightingType?: string;
  cardRateAmount?: number;
  discountedRateAmount?: number;
  premium?: boolean;
};

export type VendorFullReplacePlan = {
  makeAvailable: string[];
  makeUnavailable: string[];
  create: VendorReplaceRow[];
  updates: Array<{ locationId: string; row: VendorReplaceRow }>;
  priceChanges: Array<{
    locationId: string;
    name: string;
    vendorMediaCode?: string;
    oldAmount: number;
    newAmount: number;
  }>;
  bookingConflicts: Array<{ locationId: string; name: string }>;
  skipped: Array<{ row: VendorReplaceRow; reason: string }>;
};

export function siteHasActiveBooking(input: {
  status: string;
  windows: Array<{ status: string; endDate: Date | string; expiresAt?: Date | string | null }>;
  now?: number;
}): boolean {
  if (input.status === "RESERVED") return true;
  const now = input.now ?? Date.now();
  return input.windows.some((window) => {
    const end = window.endDate instanceof Date ? window.endDate.getTime() : new Date(window.endDate).getTime();
    if (end < now) return false;
    if (window.status === "BOOKED" || window.status === "BLOCKED") return true;
    if (window.status === "HELD") {
      if (!window.expiresAt) return true;
      const expires = window.expiresAt instanceof Date ? window.expiresAt.getTime() : new Date(window.expiresAt).getTime();
      return expires > now;
    }
    return false;
  });
}

function rateOf(row: VendorReplaceRow): number | undefined {
  return row.cardRateAmount ?? row.discountedRateAmount;
}

function findMatch(existing: ExistingVendorSite[], row: VendorReplaceRow): ExistingVendorSite | undefined {
  if (row.vendorMediaCode) {
    const byCode = existing.find((site) => site.vendorMediaCode === row.vendorMediaCode);
    if (byCode) return byCode;
  }
  const name = row.name.trim().toLowerCase();
  return existing.find((site) => site.name.trim().toLowerCase() === name);
}

export function planVendorFullReplace(input: {
  existing: ExistingVendorSite[];
  rows: VendorReplaceRow[];
}): VendorFullReplacePlan {
  const plan: VendorFullReplacePlan = {
    makeAvailable: [],
    makeUnavailable: [],
    create: [],
    updates: [],
    priceChanges: [],
    bookingConflicts: [],
    skipped: [],
  };
  const matched = new Set<string>();

  for (const row of input.rows) {
    const site = findMatch(input.existing, row);
    if (!site) {
      if (row.latitude == null || row.longitude == null) {
        plan.skipped.push({ row, reason: "New site is missing coordinates." });
        continue;
      }
      if (rateOf(row) == null) {
        plan.skipped.push({ row, reason: "New site is missing a rate." });
        continue;
      }
      plan.create.push(row);
      continue;
    }

    matched.add(site.id);
    plan.makeAvailable.push(site.id);
    plan.updates.push({ locationId: site.id, row });
    const nextRate = rateOf(row);
    if (nextRate != null && site.cardRateAmount != null && nextRate !== site.cardRateAmount) {
      plan.priceChanges.push({
        locationId: site.id,
        name: site.name,
        vendorMediaCode: site.vendorMediaCode ?? undefined,
        oldAmount: site.cardRateAmount,
        newAmount: nextRate,
      });
    }
  }

  for (const site of input.existing) {
    if (matched.has(site.id)) continue;
    plan.makeUnavailable.push(site.id);
    if (site.hasActiveHoldOrBooking) {
      plan.bookingConflicts.push({ locationId: site.id, name: site.name });
    }
  }

  return plan;
}

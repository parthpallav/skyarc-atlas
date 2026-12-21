import { Prisma } from "@prisma/client";
import { buildSkyarcSiteCode, getMarketCity } from "@skyarc/shared";
import { prisma } from "../prisma.js";
import { invalidateLocationCaches } from "../cache/location-cache.js";
import type { VendorFullReplacePlan, VendorReplaceRow } from "./full-replace.js";
import type { VendorSheetApplyResult, VendorSheetStore } from "./vendor-sheet-apply.js";

function feetToMm(ft: number): number {
  return Math.round(ft * 304.8);
}

function latestRate(cards: Array<{ amount: Prisma.Decimal; effectiveFrom: Date }>): number | null {
  if (cards.length === 0) return null;
  const latest = [...cards].sort((a, b) => b.effectiveFrom.getTime() - a.effectiveFrom.getTime())[0];
  return latest ? Number(latest.amount) : null;
}

function hasActiveHoldOrBooking(
  windows: Array<{ status: string; endDate: Date; expiresAt: Date | null }>
): boolean {
  const now = Date.now();
  return windows.some((window) => {
    if (window.endDate.getTime() < now) return false;
    if (window.status === "BOOKED") return true;
    if (window.status === "HELD") {
      return !window.expiresAt || window.expiresAt.getTime() > now;
    }
    return false;
  });
}

async function creatorUserId(organizationId: string): Promise<string> {
  const member = await prisma.user.findFirst({
    where: { organizationId, deactivatedAt: null },
    orderBy: { createdAt: "asc" },
    select: { id: true },
  });
  if (member) return member.id;
  const admin = await prisma.user.findFirst({
    where: { role: { in: ["SUPERADMIN", "ADMIN"] }, deactivatedAt: null },
    orderBy: { createdAt: "asc" },
    select: { id: true },
  });
  if (!admin) throw new Error("No Atlas user is available to own a newly created site.");
  return admin.id;
}

async function setSiteStatus(locationId: string, status: "AVAILABLE" | "UNAVAILABLE") {
  const screens = await prisma.screen.findMany({
    where: { locationId },
    include: { inventories: true },
  });
  for (const screen of screens) {
    await prisma.screen.update({
      where: { id: screen.id },
      data: { inventoryStatus: status },
    });
    for (const inventory of screen.inventories) {
      await prisma.inventory.update({
        where: { id: inventory.id },
        data: { status },
      });
    }
  }
  invalidateLocationCaches(locationId);
}

async function updateSite(locationId: string, row: VendorReplaceRow) {
  const rate = row.cardRateAmount ?? row.discountedRateAmount;
  await prisma.location.update({
    where: { id: locationId },
    data: {
      name: row.name,
      ...(row.latitude != null ? { latitude: row.latitude } : {}),
      ...(row.longitude != null ? { longitude: row.longitude } : {}),
      ...(row.area ? { road: row.area } : {}),
      ...(row.locationDescription ? { address: row.locationDescription } : {}),
      ...(row.city ? { city: row.city } : {}),
      ...(row.district ? { district: row.district } : {}),
      ...(row.state ? { state: row.state } : {}),
      ...(row.vendorMediaCode ? { vendorMediaCode: row.vendorMediaCode } : {}),
      ...(rate != null
        ? {
            commercialJson: {
              defaultRateAmount: rate,
              ratePeriod: "monthly",
              currency: "INR",
            },
          }
        : {}),
    },
  });

  const screen = await prisma.screen.findFirst({
    where: { locationId },
    include: { inventories: { include: { rateCards: true } } },
  });
  const inventory = screen?.inventories[0];
  if (!inventory) return;

  await prisma.inventory.update({
    where: { id: inventory.id },
    data: {
      ...(row.mediaType ? { inventoryType: row.mediaType } : {}),
      ...(row.locationDescription ? { notes: row.locationDescription } : {}),
      staticSpecsJson: {
        widthFt: row.widthFt ?? null,
        heightFt: row.heightFt ?? null,
        sqft: row.sqft ?? null,
        lightingType: row.lightingType ?? null,
      },
    },
  });

  if (rate != null) {
    const current = latestRate(inventory.rateCards);
    if (current !== rate) {
      await prisma.rateCard.create({
        data: {
          inventoryId: inventory.id,
          currency: "INR",
          period: "monthly",
          amount: rate,
          effectiveFrom: new Date(),
          provenance: "USER_PROVIDED",
        },
      });
    }
  }
}

async function createSite(organizationId: string, row: VendorReplaceRow, sequence: number) {
  const cityName = row.city?.trim() || getMarketCity().name;
  const skyarcSiteCode = buildSkyarcSiteCode(cityName, sequence);
  const rate = row.cardRateAmount ?? row.discountedRateAmount ?? 0;
  const createdByUserId = await creatorUserId(organizationId);
  const location = await prisma.location.create({
    data: {
      name: row.name,
      skyarcSiteCode,
      vendorMediaCode: row.vendorMediaCode,
      latitude: row.latitude!,
      longitude: row.longitude!,
      road: row.area,
      address: row.locationDescription,
      city: cityName,
      district: row.district?.trim() || cityName,
      state: row.state?.trim() || getMarketCity(cityName).state,
      surveyStatus: "SUBMITTED",
      organizationId,
      createdByUserId,
      commercialJson: {
        defaultRateAmount: rate,
        ratePeriod: "monthly",
        currency: "INR",
      },
      screens: {
        create: {
          skyarcScreenCode: skyarcSiteCode.toUpperCase(),
          label: row.vendorMediaCode ?? row.name,
          inventoryStatus: "AVAILABLE",
          ...(row.widthFt && row.heightFt
            ? {
                specification: {
                  create: {
                    widthMm: feetToMm(row.widthFt),
                    heightMm: feetToMm(row.heightFt),
                    aspectRatio: `${row.widthFt}:${row.heightFt}`,
                  },
                },
              }
            : {}),
          inventories: {
            create: {
              productCode: row.vendorMediaCode ?? skyarcSiteCode,
              inventoryType: row.mediaType ?? "STATIC_BILLBOARD",
              status: "AVAILABLE",
              notes: row.locationDescription,
              staticSpecsJson: {
                widthFt: row.widthFt ?? null,
                heightFt: row.heightFt ?? null,
                sqft: row.sqft ?? null,
                lightingType: row.lightingType ?? null,
              },
              rateCards: {
                create: {
                  currency: "INR",
                  period: "monthly",
                  amount: rate,
                  effectiveFrom: new Date(),
                  provenance: "USER_PROVIDED",
                },
              },
            },
          },
        },
      },
    },
  });
  invalidateLocationCaches(location.id);
}

export function createPrismaVendorSheetStore(): VendorSheetStore {
  return {
    async findUploadByMessageId(providerMessageId) {
      const row = await prisma.vendorSheetUpload.findUnique({ where: { providerMessageId } });
      if (!row) return null;
      return { status: row.status, summary: row.summaryJson };
    },
    async findActiveLink(e164) {
      const link = await prisma.vendorWhatsAppLink.findFirst({
        where: { e164, active: true, organization: { status: "ACTIVE", type: "VENDOR" } },
        include: { organization: { select: { id: true, name: true } } },
      });
      if (!link) return null;
      return { organizationId: link.organization.id, organizationName: link.organization.name };
    },
    async saveUpload(input) {
      const row = await prisma.vendorSheetUpload.create({
        data: {
          organizationId: input.organizationId,
          fromE164: input.fromE164,
          providerMessageId: input.providerMessageId,
          filename: input.filename,
          csvText: input.csvText,
          status: input.status,
          summaryJson: input.summary as unknown as Prisma.InputJsonValue,
          appliedAt: input.status === "applied" ? new Date() : null,
        },
      });
      return { id: row.id };
    },
    async listVendorSites(organizationId) {
      const locations = await prisma.location.findMany({
        where: { organizationId, archivedAt: null },
        include: {
          screens: {
            include: {
              inventories: {
                include: { rateCards: true, availabilityWindows: true },
              },
            },
          },
        },
      });
      return locations.map((location) => {
        const inventory = location.screens[0]?.inventories[0];
        return {
          id: location.id,
          name: location.name,
          vendorMediaCode: location.vendorMediaCode,
          status: inventory?.status ?? "UNKNOWN",
          cardRateAmount: inventory ? latestRate(inventory.rateCards) : null,
          hasActiveHoldOrBooking: inventory
            ? hasActiveHoldOrBooking(inventory.availabilityWindows)
            : false,
        };
      });
    },
    async applyPlan(organizationId, plan: VendorFullReplacePlan) {
      for (const id of plan.makeAvailable) {
        await setSiteStatus(id, "AVAILABLE");
      }
      for (const id of plan.makeUnavailable) {
        await setSiteStatus(id, "UNAVAILABLE");
      }
      for (const update of plan.updates) {
        await updateSite(update.locationId, update.row);
      }
      let sequence = (await prisma.location.count()) + 1;
      for (const row of plan.create) {
        await createSite(organizationId, row, sequence++);
      }
    },
  };
}

export type { VendorSheetApplyResult };

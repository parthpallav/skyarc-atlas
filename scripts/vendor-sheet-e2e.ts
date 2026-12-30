/**
 * Dry-run vendor sheet scenarios against local Postgres.
 * Requires DATABASE_URL. Meta credentials are not used.
 */
import { PrismaClient } from "@prisma/client";
import { applyVendorSheet } from "../services/api/src/lib/inventory/vendor-sheet-apply.js";
import { createPrismaVendorSheetStore } from "../services/api/src/lib/inventory/vendor-sheet-store.js";
import { handleVendorSheetIntake } from "../services/pulse/src/lib/vendor-sheet-intake.js";
import { parseVendorSheet, vendorSheetRowsToCsv } from "../packages/inventory-sheet/dist/index.js";
import ExcelJS from "exceljs";

const prisma = new PrismaClient();
const store = createPrismaVendorSheetStore();

function assert(condition: unknown, message: string): asserts condition {
  if (!condition) throw new Error(message);
}

async function main() {
  if (!process.env.DATABASE_URL) {
    throw new Error("DATABASE_URL is required for vendor-sheet-e2e");
  }

  const stamp = Date.now();
  const admin = await prisma.user.create({
    data: {
      email: `e2e-admin-${stamp}@skyarc.test`,
      passwordHash: "x",
      name: "E2E Admin",
      role: "ADMIN",
    },
  });
  const vendor = await prisma.organization.create({
    data: { name: `Webpulse ${stamp}`, type: "VENDOR", status: "ACTIVE" },
  });
  const other = await prisma.organization.create({
    data: { name: `Other ${stamp}`, type: "VENDOR", status: "ACTIVE" },
  });
  const vendorPhone = `9198${String(stamp).slice(-8)}`;
  const opsPhone = "919811111111";
  await prisma.vendorWhatsAppLink.create({
    data: { organizationId: vendor.id, e164: vendorPhone, active: true },
  });

  async function addSite(orgId: string, name: string, code: string, rate: number) {
    const location = await prisma.location.create({
      data: {
        name,
        vendorMediaCode: code,
        latitude: 22.27,
        longitude: 70.75,
        city: "Rajkot",
        organizationId: orgId,
        createdByUserId: admin.id,
        screens: {
          create: {
            label: code,
            inventoryStatus: "AVAILABLE",
            inventories: {
              create: {
                productCode: code,
                inventoryType: "GANTRY",
                status: "AVAILABLE",
                rateCards: {
                  create: {
                    currency: "INR",
                    period: "monthly",
                    amount: rate,
                    effectiveFrom: new Date(),
                  },
                },
              },
            },
          },
        },
      },
      include: { screens: { include: { inventories: true } } },
    });
    return location;
  }

  const kept = await addSite(vendor.id, "Kalawad Gantry", "G-0029", 150000);
  const dropped = await addSite(vendor.id, "Ring Road", "G-1507", 180000);
  const foreign = await addSite(other.id, "Other Site", "X-1", 100000);
  const inventoryId = dropped.screens[0]!.inventories[0]!.id;
  const advertiser = await prisma.advertiser.create({
    data: { name: `Advertiser ${stamp}` },
  });
  const campaign = await prisma.campaign.create({
    data: {
      name: `Flight ${stamp}`,
      advertiserId: advertiser.id,
      lifecycleStatus: "ACTIVE",
      createdByUserId: admin.id,
      startDate: new Date(),
      endDate: new Date(Date.now() + 7 * 86400000),
    },
  });
  await prisma.availabilityWindow.create({
    data: {
      inventoryId,
      campaignId: campaign.id,
      startDate: new Date(),
      endDate: new Date(Date.now() + 7 * 86400000),
      status: "BOOKED",
    },
  });

  const notices: string[] = [];
  const csv = `${vendor.name}
IID,Site Name,Latitude,Longitude,Card Rate
G-0029,Kalawad Gantry,22.27,70.75,160000
`;

  const first = await handleVendorSheetIntake(
    {
      download: async () => ({ csvText: csv, filename: "sites.csv" }),
      apply: (input) => applyVendorSheet(store, input),
      send: async (input) => {
        notices.push(`${input.toE164}:${input.text}`);
        return { id: "dry" };
      },
      opsE164: opsPhone,
    },
    {
      fromE164: vendorPhone,
      providerMessageId: `wamid.${stamp}.1`,
      mediaId: "media-1",
      filename: "sites.csv",
      csvText: csv,
    }
  );

  assert(first.status === "applied", "scenario 1 apply");
  const keptAfter = await prisma.inventory.findFirst({ where: { screen: { locationId: kept.id } } });
  const droppedAfter = await prisma.inventory.findFirst({ where: { screen: { locationId: dropped.id } } });
  const foreignAfter = await prisma.inventory.findFirst({ where: { screen: { locationId: foreign.id } } });
  assert(keptAfter?.status === "AVAILABLE", "listed site stays available");
  assert(droppedAfter?.status === "UNAVAILABLE", "missing site becomes unavailable");
  assert(foreignAfter?.status === "AVAILABLE", "other vendor unchanged");
  const upload = await prisma.vendorSheetUpload.findFirst({ where: { providerMessageId: `wamid.${stamp}.1` } });
  assert(upload?.csvText.includes("G-0029"), "upload stored for web history");
  const booking = await prisma.availabilityWindow.findFirst({ where: { inventoryId, status: "BOOKED" } });
  assert(booking, "booking remains");
  assert(notices.some((line) => line.includes("150000") && line.includes("160000")), "price notice");
  assert(notices.some((line) => line.includes("Ring Road")), "booking conflict notice");

  const shorter = await applyVendorSheet(store, {
    fromE164: vendorPhone,
    providerMessageId: `wamid.${stamp}.2`,
    filename: "sites.csv",
    csvText: csv,
  });
  assert(shorter.unavailableCount === 1, "scenario 2 shorter list");

  const unknown = await applyVendorSheet(store, {
    fromE164: "919800000099",
    providerMessageId: `wamid.${stamp}.3`,
    filename: "sites.csv",
    csvText: csv,
  });
  assert(unknown.status === "held_unmatched", "scenario 5 unknown number");

  const mismatch = await applyVendorSheet(store, {
    fromE164: vendorPhone,
    providerMessageId: `wamid.${stamp}.4`,
    filename: "sites.csv",
    csvText: csv.replace(vendor.name, "Different Agency"),
  });
  assert(mismatch.status === "held_mismatch", "scenario 6 mismatch");

  const empty = await applyVendorSheet(store, {
    fromE164: vendorPhone,
    providerMessageId: `wamid.${stamp}.5`,
    filename: "empty.csv",
    csvText: "",
  });
  assert(empty.status === "rejected_empty", "scenario 7 empty");
  const stillAvailable = await prisma.inventory.findFirst({ where: { screen: { locationId: kept.id } } });
  assert(stillAvailable?.status === "AVAILABLE", "empty sheet does not full-replace");

  const dup = await applyVendorSheet(store, {
    fromE164: vendorPhone,
    providerMessageId: `wamid.${stamp}.1`,
    filename: "sites.csv",
    csvText: csv,
  });
  assert(dup.duplicate === true, "scenario 8 duplicate");

  const created = await applyVendorSheet(store, {
    fromE164: vendorPhone,
    providerMessageId: `wamid.${stamp}.6`,
    filename: "sites.csv",
    csvText: `${vendor.name}
IID,Site Name,Latitude,Longitude,Card Rate
G-0029,Kalawad Gantry,22.27,70.75,160000
N-9,New Site,22.28,70.76,90000
BAD,No Coords,,,80000
`,
  });
  assert(created.createdCount === 1, "scenario 9 create");
  assert(created.skipped.some((row) => row.name.includes("No Coords") || row.reason.toLowerCase().includes("coordinates")), "scenario 10 skip");

  const workbook = new ExcelJS.Workbook();
  const sheet = workbook.addWorksheet("Inventory");
  sheet.addRow([vendor.name]);
  sheet.addRow(["IID", "Site Name", "Latitude", "Longitude", "Card Rate"]);
  sheet.addRow(["G-0029", "Kalawad Gantry", 22.27, 70.75, 160000]);
  sheet.addRow(["N-9", "New Site", 22.28, 70.76, 90000]);
  const buffer = await workbook.xlsx.writeBuffer();
  const parsed = await parseVendorSheet({ filename: "sites.xlsx", bytes: buffer as ArrayBuffer });
  const xlsxApply = await applyVendorSheet(store, {
    fromE164: vendorPhone,
    providerMessageId: `wamid.${stamp}.7`,
    filename: "sites.xlsx",
    csvText: vendorSheetRowsToCsv(parsed.rows, parsed.vendorTitle),
  });
  assert(xlsxApply.status === "applied", "scenario 11 xlsx");

  assert(notices.some((line) => line.startsWith(`${vendorPhone}:`)), "scenario 12 dry-run vendor reply");

  const reserved = await addSite(vendor.id, "Reserved No Flight", "R-1", 100000);
  const bookedNoCampaign = await addSite(vendor.id, "Booked No Campaign", "B-1", 100000);
  const blockedNoCampaign = await addSite(vendor.id, "Blocked No Campaign", "X-1", 100000);
  await prisma.inventory.updateMany({
    where: { screen: { locationId: reserved.id } },
    data: { status: "RESERVED" },
  });
  const future = new Date(Date.now() + 7 * 86400000);
  await prisma.availabilityWindow.create({
    data: {
      inventoryId: bookedNoCampaign.screens[0]!.inventories[0]!.id,
      campaignId: null,
      startDate: new Date(),
      endDate: future,
      status: "BOOKED",
    },
  });
  await prisma.availabilityWindow.create({
    data: {
      inventoryId: blockedNoCampaign.screens[0]!.inventories[0]!.id,
      campaignId: null,
      startDate: new Date(),
      endDate: future,
      status: "BLOCKED",
    },
  });
  const noFlight = await applyVendorSheet(store, {
    fromE164: vendorPhone,
    providerMessageId: `wamid.${stamp}.8`,
    filename: "sites.csv",
    csvText: `${vendor.name}
IID,Site Name,Latitude,Longitude,Card Rate
G-0029,Kalawad Gantry,22.27,70.75,160000
`,
  });
  const conflictNames = noFlight.bookingConflicts.map((row) => row.name);
  assert(conflictNames.includes("Reserved No Flight"), "reserved site without flight is flagged");
  assert(conflictNames.includes("Booked No Campaign"), "booked window without campaign is flagged");
  assert(conflictNames.includes("Blocked No Campaign"), "blocked window without campaign is flagged");
  const reservedWindow = await prisma.availabilityWindow.findFirst({
    where: { inventoryId: bookedNoCampaign.screens[0]!.inventories[0]!.id, status: "BOOKED" },
  });
  assert(reservedWindow?.campaignId == null, "booking window without campaign stays");

  console.log("13 scenarios passed");
}

main()
  .catch((err) => {
    console.error(err);
    process.exitCode = 1;
  })
  .finally(async () => {
    await prisma.$disconnect();
  });

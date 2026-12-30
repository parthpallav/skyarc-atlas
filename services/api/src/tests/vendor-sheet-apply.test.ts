import { describe, expect, it } from "vitest";
import { applyVendorSheet, type VendorSheetStore } from "../lib/inventory/vendor-sheet-apply.js";

type Site = {
  id: string;
  organizationId: string;
  name: string;
  vendorMediaCode: string | null;
  status: string;
  cardRateAmount: number | null;
  hasActiveHoldOrBooking: boolean;
  latitude: number;
  longitude: number;
};

function memoryStore(seed: {
  links?: Array<{ e164: string; organizationId: string; organizationName: string }>;
  sites?: Site[];
}): VendorSheetStore & { sites: Site[]; uploads: Array<{ providerMessageId?: string; status: string; summary: unknown }> } {
  const sites = [...(seed.sites ?? [])];
  const uploads: Array<{ providerMessageId?: string; status: string; summary: unknown; csvText: string }> = [];
  const links = seed.links ?? [];
  return {
    sites,
    uploads,
    async findUploadByMessageId(providerMessageId) {
      const found = uploads.find((row) => row.providerMessageId === providerMessageId);
      return found ? { status: found.status, summary: found.summary } : null;
    },
    async findActiveLink(e164) {
      return links.find((link) => link.e164 === e164) ?? null;
    },
    async saveUpload(input) {
      uploads.push({
        providerMessageId: input.providerMessageId,
        status: input.status,
        summary: input.summary,
        csvText: input.csvText,
      });
      return { id: `upload-${uploads.length}` };
    },
    async listVendorSites(organizationId) {
      return sites.filter((site) => site.organizationId === organizationId);
    },
    async applyPlan(organizationId, plan) {
      for (const id of plan.makeAvailable) {
        const site = sites.find((row) => row.id === id && row.organizationId === organizationId);
        if (site) site.status = "AVAILABLE";
      }
      for (const id of plan.makeUnavailable) {
        const site = sites.find((row) => row.id === id && row.organizationId === organizationId);
        if (site) site.status = "UNAVAILABLE";
      }
      for (const change of plan.priceChanges) {
        const site = sites.find((row) => row.id === change.locationId);
        if (site) site.cardRateAmount = change.newAmount;
      }
      for (const row of plan.create) {
        sites.push({
          id: `new-${sites.length + 1}`,
          organizationId,
          name: row.name,
          vendorMediaCode: row.vendorMediaCode ?? null,
          status: "AVAILABLE",
          cardRateAmount: row.cardRateAmount ?? row.discountedRateAmount ?? null,
          hasActiveHoldOrBooking: false,
          latitude: row.latitude ?? 0,
          longitude: row.longitude ?? 0,
        });
      }
    },
  };
}

const csv = `Webpulse
IID,Site Name,Latitude,Longitude,Card Rate
G-0029,Kalawad Gantry,22.27,70.75,160000
`;

describe("applyVendorSheet", () => {
  it("full-replaces the linked vendor and leaves other vendors unchanged", async () => {
    const store = memoryStore({
      links: [{ e164: "919800000001", organizationId: "org-a", organizationName: "Webpulse" }],
      sites: [
        { id: "a", organizationId: "org-a", name: "Kalawad Gantry", vendorMediaCode: "G-0029", status: "AVAILABLE", cardRateAmount: 150000, hasActiveHoldOrBooking: false, latitude: 22.27, longitude: 70.75 },
        { id: "b", organizationId: "org-a", name: "Ring Road", vendorMediaCode: "G-1507", status: "AVAILABLE", cardRateAmount: 180000, hasActiveHoldOrBooking: true, latitude: 22.29, longitude: 70.78 },
        { id: "c", organizationId: "org-b", name: "Other Vendor Site", vendorMediaCode: "X-1", status: "AVAILABLE", cardRateAmount: 100000, hasActiveHoldOrBooking: false, latitude: 22.2, longitude: 70.7 },
      ],
    });

    const result = await applyVendorSheet(store, {
      fromE164: "+91 98000 00001",
      providerMessageId: "wamid.1",
      filename: "sites.csv",
      csvText: csv,
    });

    expect(result.status).toBe("applied");
    expect(store.sites.find((site) => site.id === "a")?.status).toBe("AVAILABLE");
    expect(store.sites.find((site) => site.id === "b")?.status).toBe("UNAVAILABLE");
    expect(store.sites.find((site) => site.id === "c")?.status).toBe("AVAILABLE");
    expect(result.priceChanges).toEqual([
      expect.objectContaining({ name: "Kalawad Gantry", oldAmount: 150000, newAmount: 160000 }),
    ]);
    expect(result.bookingConflicts).toEqual([{ locationId: "b", name: "Ring Road" }]);
    expect(store.sites.find((site) => site.id === "b")?.hasActiveHoldOrBooking).toBe(true);
  });

  it("holds an unknown number without changing inventory", async () => {
    const store = memoryStore({
      sites: [
        { id: "a", organizationId: "org-a", name: "Kalawad Gantry", vendorMediaCode: "G-0029", status: "AVAILABLE", cardRateAmount: 150000, hasActiveHoldOrBooking: false, latitude: 22.27, longitude: 70.75 },
      ],
    });
    const result = await applyVendorSheet(store, {
      fromE164: "919800000099",
      providerMessageId: "wamid.2",
      filename: "sites.csv",
      csvText: csv,
    });
    expect(result.status).toBe("held_unmatched");
    expect(store.sites[0]?.status).toBe("AVAILABLE");
    expect(store.sites[0]?.cardRateAmount).toBe(150000);
  });

  it("holds a sheet whose title names a different vendor", async () => {
    const store = memoryStore({
      links: [{ e164: "919800000001", organizationId: "org-a", organizationName: "Webpulse" }],
      sites: [
        { id: "a", organizationId: "org-a", name: "Kalawad Gantry", vendorMediaCode: "G-0029", status: "AVAILABLE", cardRateAmount: 150000, hasActiveHoldOrBooking: false, latitude: 22.27, longitude: 70.75 },
      ],
    });
    const result = await applyVendorSheet(store, {
      fromE164: "919800000001",
      filename: "sites.csv",
      csvText: csv.replace("Webpulse", "Other Agency"),
    });
    expect(result.status).toBe("held_mismatch");
    expect(store.sites[0]?.cardRateAmount).toBe(150000);
  });

  it("rejects an empty sheet without a full replace", async () => {
    const store = memoryStore({
      links: [{ e164: "919800000001", organizationId: "org-a", organizationName: "Webpulse" }],
      sites: [
        { id: "a", organizationId: "org-a", name: "Kalawad Gantry", vendorMediaCode: "G-0029", status: "AVAILABLE", cardRateAmount: 150000, hasActiveHoldOrBooking: false, latitude: 22.27, longitude: 70.75 },
      ],
    });
    const result = await applyVendorSheet(store, {
      fromE164: "919800000001",
      filename: "empty.csv",
      csvText: "",
    });
    expect(result.status).toBe("rejected_empty");
    expect(store.sites[0]?.status).toBe("AVAILABLE");
  });

  it("applies the same WhatsApp message only once", async () => {
    const store = memoryStore({
      links: [{ e164: "919800000001", organizationId: "org-a", organizationName: "Webpulse" }],
      sites: [
        { id: "a", organizationId: "org-a", name: "Kalawad Gantry", vendorMediaCode: "G-0029", status: "AVAILABLE", cardRateAmount: 150000, hasActiveHoldOrBooking: false, latitude: 22.27, longitude: 70.75 },
      ],
    });
    const input = {
      fromE164: "919800000001",
      providerMessageId: "wamid.dup",
      filename: "sites.csv",
      csvText: csv,
    };
    const first = await applyVendorSheet(store, input);
    const second = await applyVendorSheet(store, input);
    expect(first.status).toBe("applied");
    expect(second.status).toBe("applied");
    expect(second.duplicate).toBe(true);
    expect(store.uploads).toHaveLength(1);
  });
});

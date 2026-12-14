import { describe, expect, it, vi } from "vitest";
import { campaignFlightDays, flightPriceForInventory, proposalTotals, plannedSpend } from "../lib/media-planning/rates.js";
import { catalogSiteFromInventory } from "../lib/media-planning/run-optimization.js";

// Pure calculations: no database needed (CI has none).
vi.mock("../lib/prisma.js", () => ({ prisma: {} }));

/** The web app sends IST midnight and IST end-of-day, which are UTC on the previous day. */
const istFlight = {
  startDate: new Date("2027-01-03T18:30:00.000Z"), // 4 Jan 2027 IST
  endDate: new Date("2027-02-17T18:29:59.999Z"), // 17 Feb 2027 IST
};

const inventory = (clientRateAmount: number) => ({
  rateCards: [{ amount: 100_000, period: "monthly" }],
  screen: { location: { skyarcCommercialJson: { clientRateAmount } } },
});

describe("campaignFlightDays", () => {
  it("counts calendar days in India, not UTC", () => {
    expect(campaignFlightDays(istFlight.startDate, istFlight.endDate)).toBe(45);
  });

  it("keeps the count for flights stored at UTC midnight", () => {
    expect(
      campaignFlightDays(new Date("2027-01-01T00:00:00Z"), new Date("2027-03-31T00:00:00Z"))
    ).toBe(90);
  });

  it("counts a single day as 1", () => {
    expect(
      campaignFlightDays(new Date("2027-01-03T18:30:00Z"), new Date("2027-01-04T18:29:59Z"))
    ).toBe(1);
  });
});

describe("flightPriceForInventory", () => {
  it("prices a 45-day flight at one and a half months", () => {
    expect(flightPriceForInventory(inventory(220_000), istFlight)).toBe(330_000);
  });

  it("falls back to the card rate when the campaign has no dates", () => {
    expect(
      flightPriceForInventory(inventory(220_000), { startDate: null, endDate: null })
    ).toBe(220_000);
  });
});

describe("proposalTotals", () => {
  it("adds 18% GST and the parts sum to the total", () => {
    expect(proposalTotals([330_000, 132_001])).toEqual({
      subtotal: 462_001,
      gstPercent: 18,
      gst: 83_160,
      total: 545_161,
    });
  });

  it("is all zero for no sites", () => {
    expect(proposalTotals([])).toEqual({ subtotal: 0, gstPercent: 18, gst: 0, total: 0 });
  });
});

describe("add-site catalog", () => {
  it("lists flight prices and judges affordability with them", () => {
    const row = {
      id: "inv-1",
      inventoryType: "UNIPOLE",
      screen: {
        locationId: "loc-1",
        location: {
          name: "Site",
          road: "Yagnik Road",
          attributes: [],
          scores: [{ overallScore: 80, overallConfidence: 0.8, componentsJson: {} }],
          skyarcCommercialJson: { clientRateAmount: 100_000 },
        },
      },
      rateCards: [{ amount: 90_000, period: "monthly" }],
    };
    const site = catalogSiteFromInventory(row, 120_000, {}, istFlight);
    expect(site?.rateAmount).toBe(150_000);
    expect(site?.fitsRemaining).toBe(false);
  });
});

describe("plannedSpend", () => {
  it("adds the stored site rates, whatever their type", () => {
    expect(
      plannedSpend([{ budgetAllocated: "142500" }, { budgetAllocated: 78_000 }, { budgetAllocated: null }])
    ).toBe(220_500);
    expect(plannedSpend([])).toBe(0);
  });
});

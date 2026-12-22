import { describe, expect, it } from "vitest";
import { planVendorFullReplace, siteHasActiveBooking } from "../lib/inventory/full-replace.js";

const existing = [
  {
    id: "a",
    name: "Kalawad Gantry",
    vendorMediaCode: "G-0029",
    status: "AVAILABLE",
    cardRateAmount: 150000,
    hasActiveHoldOrBooking: false,
  },
  {
    id: "b",
    name: "Ring Road Unipole",
    vendorMediaCode: "G-1507",
    status: "AVAILABLE",
    cardRateAmount: 180000,
    hasActiveHoldOrBooking: true,
  },
];

describe("siteHasActiveBooking", () => {
  const future = new Date(Date.now() + 86400000);

  it("treats reserved status as booked even with no window or campaign", () => {
    expect(siteHasActiveBooking({ status: "RESERVED", windows: [] })).toBe(true);
  });

  it("treats a booked window with no campaign as booked", () => {
    expect(
      siteHasActiveBooking({
        status: "AVAILABLE",
        windows: [{ status: "BOOKED", endDate: future }],
      })
    ).toBe(true);
  });

  it("treats a blocked window with no campaign as booked", () => {
    expect(
      siteHasActiveBooking({
        status: "AVAILABLE",
        windows: [{ status: "BLOCKED", endDate: future }],
      })
    ).toBe(true);
  });
});

describe("planVendorFullReplace", () => {
  it("marks listed sites available and missing sites unavailable", () => {
    const plan = planVendorFullReplace({
      existing,
      rows: [
        {
          name: "Kalawad Gantry",
          vendorMediaCode: "G-0029",
          latitude: 22.27,
          longitude: 70.75,
          cardRateAmount: 160000,
        },
      ],
    });
    expect(plan.makeAvailable).toEqual(["a"]);
    expect(plan.makeUnavailable).toEqual(["b"]);
    expect(plan.priceChanges).toEqual([
      {
        locationId: "a",
        name: "Kalawad Gantry",
        vendorMediaCode: "G-0029",
        oldAmount: 150000,
        newAmount: 160000,
      },
    ]);
    expect(plan.bookingConflicts).toEqual([{ locationId: "b", name: "Ring Road Unipole" }]);
  });

  it("skips a new row that has no coordinates", () => {
    const plan = planVendorFullReplace({
      existing,
      rows: [{ name: "New Site", vendorMediaCode: "N-1", cardRateAmount: 90000 }],
    });
    expect(plan.create).toEqual([]);
    expect(plan.skipped[0]?.reason).toMatch(/coordinates/i);
  });

  it("skips a new row that has no rate", () => {
    const plan = planVendorFullReplace({
      existing: [],
      rows: [{ name: "New Site", vendorMediaCode: "N-1", latitude: 22.2, longitude: 70.7 }],
    });
    expect(plan.create).toEqual([]);
    expect(plan.skipped[0]?.reason).toMatch(/rate/i);
  });

  it("flags a missing reserved site even when it has no campaign window", () => {
    const plan = planVendorFullReplace({
      existing: [
        {
          id: "r",
          name: "Reserved No Flight",
          vendorMediaCode: "R-1",
          status: "RESERVED",
          cardRateAmount: 100000,
          hasActiveHoldOrBooking: true,
        },
      ],
      rows: [
        {
          name: "Other Site",
          vendorMediaCode: "O-1",
          latitude: 22.2,
          longitude: 70.7,
          cardRateAmount: 90000,
        },
      ],
    });
    expect(plan.makeUnavailable).toEqual(["r"]);
    expect(plan.bookingConflicts).toEqual([{ locationId: "r", name: "Reserved No Flight" }]);
  });

  it("creates a new row that has coordinates and a rate", () => {
    const plan = planVendorFullReplace({
      existing: [],
      rows: [
        {
          name: "New Site",
          vendorMediaCode: "N-1",
          latitude: 22.2,
          longitude: 70.7,
          cardRateAmount: 90000,
        },
      ],
    });
    expect(plan.create).toHaveLength(1);
    expect(plan.makeUnavailable).toEqual([]);
  });
});

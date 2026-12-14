import { describe, expect, it } from "vitest";
import {
  briefObjective,
  cityLabel,
  planHeadline,
  siteRowLabel,
  holdNote,
} from "../lib/media-planning/pdf-content.js";
import { artworkGuidanceForType } from "../lib/media-planning/pdf-proposal.js";

describe("briefObjective", () => {
  it("reads the single objective the campaign form saves", () => {
    expect(briefObjective({ objective: "Product launch" })).toBe("Product launch");
  });

  it("reads parsed objective lists", () => {
    expect(briefObjective({ objectives: ["Awareness", "Footfall"] })).toBe("Awareness; Footfall");
  });

  it("shows a dash when there is none", () => {
    expect(briefObjective(null)).toBe("—");
  });
});

describe("cityLabel", () => {
  it("names the cities of the planned sites, not a corridor from the brief", () => {
    expect(cityLabel(["Rajkot", "Rajkot"], { geographicFocus: ["Kalawad Road"] })).toBe("Rajkot");
  });

  it("falls back to brief cities", () => {
    expect(cityLabel([], { cities: ["Surat"] })).toBe("Surat");
  });
});

describe("planHeadline", () => {
  it("states counts and the average index without claiming reach", () => {
    expect(planHeadline({ sites: 3, corridors: 2, averageIndex: 81 })).toBe(
      "3 sites across 2 corridors · average Skyarc Index 81 of 100"
    );
  });

  it("handles one site with no score", () => {
    expect(planHeadline({ sites: 1, corridors: 1, averageIndex: null })).toBe(
      "1 site across 1 corridor"
    );
  });
});

describe("siteRowLabel", () => {
  it("does not repeat a code or road already in the name", () => {
    expect(siteRowLabel("SK-1", "SK-1 · Kalawad Road", "Kalawad Road")).toBe("SK-1 · Kalawad Road");
    expect(siteRowLabel("SK-2", "Big Bazaar face", "Yagnik Road")).toBe(
      "SK-2 · Big Bazaar face — Yagnik Road"
    );
  });
});

describe("holdNote", () => {
  it("only claims a hold when one exists", () => {
    expect(holdNote({ totalSites: 3, confirmed: 3, heldUntil: null })).toContain("confirmed");
    expect(
      holdNote({ totalSites: 3, confirmed: 1, heldUntil: new Date("2026-12-17T12:00:00Z") })
    ).toContain("held until 17 Dec 2026");
    expect(holdNote({ totalSites: 3, confirmed: 0, heldUntil: null })).toContain("not held");
  });
});

describe("artwork guidance for digital faces", () => {
  it("matches the face shape", () => {
    expect(artworkGuidanceForType("DIGITAL_BILLBOARD", { widthFt: 40, heightFt: 10 })).toContain(
      "1920 px width X 480 px Height"
    );
  });
});

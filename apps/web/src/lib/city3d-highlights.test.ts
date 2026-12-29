import { describe, expect, it } from "vitest";
import { isPlaceId } from "@skyarc/shared";
import { boardStyle } from "./hoarding";
import { isSitePlace, placeFromSite, placesOnMap, searchSitesToHighlight, siteIdForPlace, sitePlaceId, withFeatured } from "./site-highlights";

const pursuit = { id: "c313bf81-eaf2-4239-9d64-b3a0bc046964", name: "Skyarc Pursuit", junction: "Mavdi Circle", latitude: 22.2638, longitude: 70.7511 };
const gate = { id: "79591b38-0351-47f0-ba25-14f65617b490", name: "Rajkot Cricket Ground Gate", junction: "Birsa Munda Circle", latitude: 22.3019, longitude: 70.7919 };
const noPosition = { id: "11111111-2222-3333-4444-555555555555", name: "No Position", latitude: null, longitude: null };
const sites = [pursuit, gate, noPosition];
const smallLogo = "data:image/png;base64,iVBORw0KGgo=";

describe("sitePlaceId", () => {
  it("is a valid place id, the same every time, and different for each site", () => {
    const id = sitePlaceId(pursuit.id);
    expect(isPlaceId(id)).toBe(true);
    expect(sitePlaceId(pursuit.id)).toBe(id);
    expect(sitePlaceId(gate.id)).not.toBe(id);
  });
  it("marks the place as coming from a site", () => {
    expect(isSitePlace({ id: sitePlaceId(pursuit.id) })).toBe(true);
    expect(isSitePlace({ id: "kotecha" })).toBe(false);
  });
});

describe("placeFromSite", () => {
  it("copies the site's name and position and switches Highlight on", () => {
    expect(placeFromSite(pursuit, smallLogo)).toEqual({
      id: sitePlaceId(pursuit.id),
      name: "Skyarc Pursuit",
      nameLocal: null,
      latitude: 22.2638,
      longitude: 70.7511,
      highlight: true,
      logo: smallLogo,
    });
  });
  it("has no logo when the site has none", () => {
    expect(placeFromSite(pursuit, undefined)?.logo).toBeNull();
  });
  it("drops a logo too big for a highlight badge instead of failing", () => {
    const big = "data:image/png;base64," + "A".repeat(100_000);
    expect(placeFromSite(pursuit, big)?.logo).toBeNull();
  });
  it("drops a logo that is not an image data URL", () => {
    expect(placeFromSite(pursuit, "https://evil.example/x.png")?.logo).toBeNull();
  });
  it("cannot highlight a site that has no position", () => {
    expect(placeFromSite(noPosition, smallLogo)).toBeNull();
  });
});

describe("searchSitesToHighlight", () => {
  it("shows nothing until something is typed", () => {
    expect(searchSitesToHighlight(sites, "", [])).toEqual([]);
    expect(searchSitesToHighlight(sites, "  ", [])).toEqual([]);
  });
  it("finds sites by name or junction", () => {
    expect(searchSitesToHighlight(sites, "pursuit", []).map((r) => r.site.id)).toEqual([pursuit.id]);
    expect(searchSitesToHighlight(sites, "birsa", []).map((r) => r.site.id)).toEqual([gate.id]);
  });
  it("leaves out sites that have no position", () => {
    expect(searchSitesToHighlight(sites, "no position", [])).toEqual([]);
  });
  it("says which sites are already highlighted", () => {
    const added = [{ id: sitePlaceId(pursuit.id) }];
    expect(searchSitesToHighlight(sites, "r", added).map((r) => [r.site.id, r.added])).toEqual([
      [pursuit.id, true],
      [gate.id, false],
    ]);
  });
  it("shows at most the number asked for", () => {
    const many = Array.from({ length: 20 }, (_, i) => ({ id: `0000000${i}-0000-0000-0000-000000000000`, name: `Site ${i}`, latitude: 22.3, longitude: 70.8 }));
    expect(searchSitesToHighlight(many, "site", [], 8)).toHaveLength(8);
  });
});

describe("placesOnMap", () => {
  it("leaves out highlights made from a site, which the site's own pole already shows", () => {
    const places = [{ id: "kotecha" }, { id: sitePlaceId(pursuit.id) }];
    expect(placesOnMap(places)).toEqual([{ id: "kotecha" }]);
  });
});

describe("withFeatured", () => {
  const places = [
    { id: sitePlaceId(pursuit.id), highlight: true },
    { id: sitePlaceId(gate.id), highlight: false },
    { id: "kotecha", highlight: true },
  ];
  it("keeps a site lit only when its highlight is switched on", () => {
    expect(withFeatured([pursuit, gate].map((s) => ({ id: s.id })), places)).toEqual([
      { id: pursuit.id, featured: true },
      { id: gate.id, featured: false },
    ]);
  });
  it("does not change the sites it was given", () => {
    const input = [{ id: pursuit.id }];
    withFeatured(input, places);
    expect(input).toEqual([{ id: pursuit.id }]);
  });
  it("lights nothing when there are no highlights", () => {
    expect(withFeatured([{ id: pursuit.id }], [])[0].featured).toBe(false);
  });
});

describe("siteIdForPlace", () => {
  it("finds the site a highlight was made from", () => {
    expect(siteIdForPlace(sitePlaceId(gate.id), sites)).toBe(gate.id);
  });
  it("is null for a typed-in place or an unknown site", () => {
    expect(siteIdForPlace("kotecha", sites)).toBeNull();
    expect(siteIdForPlace(sitePlaceId("99999999-9999-9999-9999-999999999999"), sites)).toBeNull();
  });
});

describe("boardStyle for a featured site", () => {
  const base = { active: false, inPlan: false, planPicked: true, accent: "#6d28d9" };
  it("stays lit in the brand colour while other sites go dark", () => {
    expect(boardStyle({ ...base, featured: true })).toEqual({ frame: "#6d28d9", highlight: true });
    expect(boardStyle({ ...base })).toEqual({ frame: "#23262d", highlight: false });
  });
  it("still shows the picked and in-plan colours first", () => {
    expect(boardStyle({ ...base, featured: true, active: true }).frame).toBe("#0d9488");
    expect(boardStyle({ ...base, featured: true, inPlan: true }).frame).toBe("#ffb020");
  });
});

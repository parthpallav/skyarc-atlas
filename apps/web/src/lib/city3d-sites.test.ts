import { describe, expect, it } from "vitest";
import { filterSites, isInRajkot, setSiteIcon, siteIconState } from "./city3d-sites";

const sites = [
  { id: "a", name: "SKY-RAJ-037 Skyarc Pursuit", junction: "Mavdi Circle", faceCount: 2 },
  { id: "b", name: "H-0101 — 150 Feet Ring Road", junction: null, faceCount: 1, primaryFace: { widthFt: 20, heightFt: 20 } },
  { id: "c", name: "Race Course Gate", junction: "Birsa Munda Circle", faceCount: 1, primaryFace: { widthFt: 10, heightFt: 30 } },
];

describe("filterSites", () => {
  it("returns every site for an empty or blank search", () => {
    expect(filterSites(sites, "")).toHaveLength(3);
    expect(filterSites(sites, "   ")).toHaveLength(3);
  });
  it("matches the name without caring about case", () => {
    expect(filterSites(sites, "pursuit").map((s) => s.id)).toEqual(["a"]);
    expect(filterSites(sites, "RING ROAD").map((s) => s.id)).toEqual(["b"]);
  });
  it("matches the junction too", () => {
    expect(filterSites(sites, "birsa").map((s) => s.id)).toEqual(["c"]);
  });
  it("returns nothing when nothing matches", () => {
    expect(filterSites(sites, "zzz")).toEqual([]);
  });
});

describe("siteIconState", () => {
  it("is automatic by default, following screens and size", () => {
    expect(siteIconState(sites[0], {})).toEqual({ kind: "vshape", manual: false });
    expect(siteIconState(sites[1], {})).toEqual({ kind: "wide", manual: false });
    expect(siteIconState(sites[2], {})).toEqual({ kind: "tall", manual: false });
  });
  it("shows the manual choice and says it is manual", () => {
    expect(siteIconState(sites[1], { b: "double" })).toEqual({ kind: "double", manual: true });
  });
});

describe("setSiteIcon", () => {
  it("adds a choice without changing the map it was given", () => {
    const before = { a: "tall" } as const;
    const after = setSiteIcon(before, "b", "double");
    expect(after).toEqual({ a: "tall", b: "double" });
    expect(before).toEqual({ a: "tall" });
  });
  it("changes an existing choice", () => {
    expect(setSiteIcon({ a: "tall" }, "a", "wide")).toEqual({ a: "wide" });
  });
  it("puts a site back on automatic by removing its choice", () => {
    expect(setSiteIcon({ a: "tall", b: "wide" }, "a", null)).toEqual({ b: "wide" });
  });
});

describe("isInRajkot", () => {
  it("is true for the new Skyarc Pursuit position and the city centre", () => {
    expect(isInRajkot(22.26382, 70.75112)).toBe(true);
    expect(isInRajkot(22.2984, 70.7964)).toBe(true);
  });
  it("is false for another city or a missing position", () => {
    expect(isInRajkot(23.0225, 72.5714)).toBe(false);
    expect(isInRajkot(null, 70.8)).toBe(false);
    expect(isInRajkot(22.3, undefined)).toBe(false);
    expect(isInRajkot(Number.NaN, 70.8)).toBe(false);
  });
});

describe("sites just past the city data", () => {
  it("still shows a site on the southern edge, such as Pradhyuman Lawns", () => {
    expect(isInRajkot(22.25264974633064, 70.75575310374353)).toBe(true);
    expect(isInRajkot(22.2, 70.75)).toBe(false);
  });
});

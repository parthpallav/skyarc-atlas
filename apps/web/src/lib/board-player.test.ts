import { describe, expect, it } from "vitest";
import { DEFAULT_HOARDING_LOGO } from "./hoarding-icon";
import { boardFaces, pickAnimated, postersBySite, slotNow, withAds, type LiveAds } from "./board-player";

const slot = (poster: string, seconds = 10, number = 1) => ({ id: poster, slot: number, brandName: poster, poster, seconds, fit: "fit" as const, mediaType: null });
const screens = [
  { screenId: "a", label: "A", slots: [slot("mango"), slot("kiwi", 20, 2)] },
  { screenId: "b", label: "B", slots: [] },
];

describe("boardFaces", () => {
  it("gives each face its own screen, first label on the left", () => {
    const faces = boardFaces("vshape", { screens });
    expect(faces.map((f) => f.map((s) => s.src))).toEqual([["mango", "kiwi"], []]);
  });
  it("shows the one screen on both faces", () => {
    const faces = boardFaces("vshape", { screens: [screens[0]] });
    expect(faces[1]).toEqual(faces[0]);
  });
  it("falls back to plain logos, each face starting on the next one", () => {
    const faces = boardFaces("vshape", { screens: undefined, logos: ["x", "y"] });
    expect(faces.map((f) => f.map((s) => s.src))).toEqual([["x", "y"], ["y", "x"]]);
    expect(boardFaces("wide", {})).toEqual([[]]);
  });
});

describe("empty slots", () => {
  const srcs = (slotCount: number | undefined, slots: ReturnType<typeof slot>[]) =>
    boardFaces("wide", { screens: [{ screenId: "a", label: "A", slotCount, slots }] })[0].map((s) => s.src);
  it("show the Skyarc logo in their own turn", () => {
    expect(srcs(3, [slot("mango", 10, 2)])).toEqual([DEFAULT_HOARDING_LOGO, "mango", DEFAULT_HOARDING_LOGO]);
  });
  it("show it on a screen with nothing booked", () => {
    const faces = boardFaces("vshape", { screens: [screens[0], { ...screens[1], slotCount: 2 }] });
    expect(faces[1].map((s) => s.src)).toEqual([DEFAULT_HOARDING_LOGO, DEFAULT_HOARDING_LOGO]);
  });
  it("include the gaps before a filled slot when the server sends no count", () => {
    expect(srcs(undefined, [slot("mango", 10, 2)])).toEqual([DEFAULT_HOARDING_LOGO, "mango"]);
  });
});

describe("slotNow", () => {
  it("follows the clock and each slot's seconds", () => {
    const face = boardFaces("wide", { screens: [screens[0]] })[0];
    expect([0, 9999, 10_000, 29_999, 30_000].map((t) => slotNow(face, t)?.src)).toEqual(["mango", "mango", "kiwi", "kiwi", "mango"]);
    expect(slotNow([], 0)).toBeUndefined();
  });
});

describe("pickAnimated", () => {
  it("lets only the four largest move", () => {
    const sizes = new Map([["a", 60], ["b", 200], ["c", 90], ["d", 80], ["e", 300]]);
    expect([...pickAnimated(sizes)].sort()).toEqual(["b", "c", "d", "e"]);
  });
});

describe("live ads on sites", () => {
  const live: LiveAds = { s1: { screens } };
  it("adds screens to sites, and nothing when brands are hidden", () => {
    const sites = [{ id: "s1" }, { id: "s2" }];
    expect(withAds(sites, live, true).map((s) => s.screens)).toEqual([screens, undefined]);
    expect(withAds(sites, live, false).map((s) => s.screens)).toEqual([undefined, undefined]);
  });
  it("lists each site's posters", () => {
    expect(postersBySite(live)).toEqual({ s1: { logos: ["mango", "kiwi"] } });
  });
});

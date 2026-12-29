import { describe, expect, it } from "vitest";
import { markerScale, POLES, poleKind, markerHeight, placeArtwork, recommendedArtwork, boardStyle, fitContain, hoardingTag, visiblePlaces } from "./hoarding";

describe("hoarding", () => {
  it("fits a logo inside the face without stretching it", () => {
    expect(fitContain(100, 100, 400, 200)).toEqual({ x: 100, y: 0, width: 200, height: 200 });
    expect(fitContain(400, 100, 400, 200)).toEqual({ x: 0, y: 50, width: 400, height: 100 });
  });

  it("hides the name until the board is hovered or selected", () => {
    const base = { name: "Astron Chowk", number: null, hovered: false, active: false };
    expect(hoardingTag(base)).toBeNull();
    expect(hoardingTag({ ...base, hovered: true })).toEqual({ label: "Astron Chowk", number: null });
    expect(hoardingTag({ ...base, active: true })).toEqual({ label: "Astron Chowk", number: null });
  });

  it("keeps a plan site's number visible without its name", () => {
    expect(hoardingTag({ name: "Astron Chowk", number: 3, hovered: false, active: false })).toEqual({ label: "", number: 3 });
  });



  it("highlights every site by default, and only plan sites once a plan is picked", () => {
    const base = { active: false, inPlan: false, planPicked: false, accent: "#6d28d9" };
    expect(boardStyle(base)).toEqual({ frame: "#6d28d9", highlight: true });
    expect(boardStyle({ ...base, planPicked: true })).toEqual({ frame: "#23262d", highlight: false });
    expect(boardStyle({ ...base, planPicked: true, inPlan: true })).toEqual({ frame: "#ffb020", highlight: true });
    expect(boardStyle({ ...base, active: true })).toEqual({ frame: "#0d9488", highlight: true });
  });
});

describe("visiblePlaces", () => {
  const places = [{ id: "a", highlight: true }, { id: "b", highlight: false }];
  it("shows highlighted places, plus one that was picked", () => {
    expect(visiblePlaces(places, null).map((p) => p.id)).toEqual(["a"]);
    expect(visiblePlaces(places, "b").map((p) => p.id)).toEqual(["a", "b"]);
  });
});

describe("artwork on the board", () => {
  it("fits a whole logo with a margin, fills by cropping, or stretches to the edges", () => {
    const fit = placeArtwork("fit", 100, 100, 200, 100);
    expect(fit.width).toBeCloseTo(fit.height);
    expect(fit.height).toBeLessThan(100);
    expect(placeArtwork("fill", 100, 100, 200, 100)).toEqual({ x: 0, y: -50, width: 200, height: 200 });
    expect(placeArtwork("stretch", 100, 100, 200, 100)).toEqual({ x: 0, y: 0, width: 200, height: 100 });
  });

  it("recommends an artwork size that matches the screen", () => {
    expect(recommendedArtwork("wide")).toEqual({ width: 1024, height: 576 });
    expect(recommendedArtwork("tall")).toEqual({ width: 512, height: 1024 });
    expect(recommendedArtwork("double")).toEqual({ width: 1024, height: 512 });
  });
});

describe("pole design", () => {
  it("follows the site's shape, and draws dual facing sites as a V", () => {
    expect(poleKind(40, 20, 1)).toBe("wide");
    expect(poleKind(20, 20, 1)).toBe("wide");
    expect(poleKind(null, null, 1)).toBe("wide");
    expect(poleKind(10, 20, 1)).toBe("tall");
    expect(poleKind(20, 20, 2)).toBe("vshape");
    expect(POLES.double.screens).toHaveLength(2);
  });
});

describe("marker size", () => {
  it("is the real size in metres against the roads", () => {
    expect(markerHeight(0.5, 30)).toBe(60);
    expect(markerHeight(0.3, 30)).toBe(100);
  });

  it("stays visible from far away and never turns giant close up", () => {
    expect(markerHeight(20, 30)).toBe(52);
    expect(markerHeight(0.01, 30)).toBe(130);
  });

  it("keeps growing as you zoom in, up to a share of the map's height", () => {
    expect(markerHeight(0.01, 30, 600)).toBe(360);
    expect(markerHeight(0.01, 30, 1000)).toBe(560);
    expect(markerHeight(0.3, 30, 600)).toBe(100);
  });

  it("never shrinks below the usual ceiling on a small map", () => {
    expect(markerHeight(0.01, 30, 150)).toBe(130);
  });
});

describe("markers with two screens", () => {
  it("are drawn larger than one-screen markers at any zoom", () => {
    for (const kind of ["butterfly", "vshape", "double"] as const) expect(markerScale(kind)).toBeGreaterThan(1.3);
    expect(markerScale("wide")).toBe(1);
    expect(markerScale("tall")).toBe(1);
  });
});

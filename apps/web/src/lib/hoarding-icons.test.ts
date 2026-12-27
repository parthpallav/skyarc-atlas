import { describe, expect, it } from "vitest";
import { POLES, iconKindLabel, recommendedArtwork, resolvePoleKind, withIcons } from "./hoarding";

describe("resolvePoleKind", () => {
  it("uses the manual choice when there is one", () => {
    expect(resolvePoleKind("tall", 20, 10, 1)).toBe("tall");
    expect(resolvePoleKind("double", 20, 10, 1)).toBe("double");
  });
  it("falls back to the automatic rule with no choice", () => {
    expect(resolvePoleKind(undefined, 20, 10, 1)).toBe("wide");
    expect(resolvePoleKind(null, 10, 20, 1)).toBe("tall");
    expect(resolvePoleKind(undefined, 20, 10, 2)).toBe("vshape");
  });
  it("ignores a stored kind this build does not know", () => {
    expect(resolvePoleKind("round" as never, 20, 10, 2)).toBe("vshape");
  });
});

describe("withIcons", () => {
  const sites = [{ id: "a" }, { id: "b" }];
  it("adds the manual kind only to the sites that have one", () => {
    expect(withIcons(sites, { a: "double" })).toEqual([{ id: "a", iconKind: "double" }, { id: "b", iconKind: undefined }]);
  });
  it("does not change the sites it was given", () => {
    withIcons(sites, { a: "tall" });
    expect(sites).toEqual([{ id: "a" }, { id: "b" }]);
  });
  it("keeps every site when there are no choices", () => {
    expect(withIcons(sites, {}).map((s) => s.id)).toEqual(["a", "b"]);
  });
});

describe("iconKindLabel", () => {
  it("names each design in plain words", () => {
    expect(iconKindLabel("wide")).toBe("Wide board");
    expect(iconKindLabel("tall")).toBe("Tall board");
    expect(iconKindLabel("double")).toBe("Two screens");
  });
});

describe("V-shaped design", () => {
  it("is automatic for dual facing sites, and is named for the owner", () => {
    expect(resolvePoleKind("vshape", 20, 10, 1)).toBe("vshape");
    expect(resolvePoleKind(undefined, 10, 20, 2)).toBe("vshape");
    expect(iconKindLabel("vshape")).toBe("V-shaped");
  });
  it("wants a wide artwork for each of its two faces", () => {
    expect(recommendedArtwork("vshape")).toEqual({ width: 1024, height: 576 });
    for (const s of POLES.vshape.screens) expect(s.tr[0] - s.tl[0]).toBeGreaterThan(s.bl[1] - s.tl[1]);
  });
  it("has two faces that lean into the pole: the sides nearest the pole are shorter", () => {
    const [left, right] = POLES.vshape.screens;
    expect(left.tr[0]).toBeLessThan(right.tl[0]);
    expect(left.br[1] - left.tr[1]).toBeLessThan(left.bl[1] - left.tl[1]);
    expect(right.bl[1] - right.tl[1]).toBeLessThan(right.br[1] - right.tr[1]);
    for (const s of [left, right]) {
      expect(s.tl[0]).toBe(s.bl[0]);
      expect(s.tr[0]).toBe(s.br[0]);
    }
  });
});

describe("butterfly design", () => {
  it("is used only when chosen by hand, never automatically", () => {
    expect(resolvePoleKind("butterfly", 20, 10, 1)).toBe("butterfly");
    expect(resolvePoleKind(undefined, 10, 20, 2)).toBe("vshape");
  });
  it("is named for the owner", () => {
    expect(iconKindLabel("butterfly")).toBe("Butterfly");
  });
  it("wants a tall artwork for each of its two screens", () => {
    expect(recommendedArtwork("butterfly")).toEqual({ width: 512, height: 1024 });
  });
  it("has two upright screens side by side, left one first, inside the artwork", () => {
    const { screens, width, height } = POLES.butterfly;
    expect(screens).toHaveLength(2);
    const [left, right] = screens;
    expect(left.tr[0]).toBeLessThan(right.tl[0]);
    for (const s of screens) {
      expect(s.tl[0]).toBe(s.bl[0]);
      expect(s.tr[0]).toBe(s.br[0]);
      for (const [x, y] of [s.tl, s.tr, s.bl, s.br]) {
        expect(x).toBeGreaterThanOrEqual(0);
        expect(x).toBeLessThanOrEqual(width);
        expect(y).toBeGreaterThanOrEqual(0);
        expect(y).toBeLessThanOrEqual(height);
      }
      expect(s.bl[1]).toBeGreaterThan(s.tl[1]);
    }
  });
});

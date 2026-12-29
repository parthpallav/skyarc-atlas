import { describe, expect, it } from "vitest";
import { buildWalkIndex, nearestOnNet, clampToCorridor, roadLabel } from "./walkNet.js";

const road = (pts: number[][], half: number, name = "", type = "residential") => ({ pts, half, name, type });

describe("nearestOnNet", () => {
  const idx = buildWalkIndex([road([[0, 0], [100, 0]], 5, "Main Road")]);
  it("finds the closest point on the road centre line", () => {
    const n = nearestOnNet(idx, 40, 12, 200);
    expect(n!.x).toBeCloseTo(40);
    expect(n!.z).toBeCloseTo(0);
    expect(n!.dist).toBeCloseTo(12);
    expect(n!.name).toBe("Main Road");
  });
  it("reports the road direction as a unit vector", () => {
    const n = nearestOnNet(idx, 40, 12, 200);
    expect(Math.hypot(n!.dx, n!.dz)).toBeCloseTo(1);
    expect(Math.abs(n!.dx)).toBeCloseTo(1);
  });
  it("returns null when nothing is within range", () => {
    expect(nearestOnNet(idx, 40, 500, 100)).toBeNull();
  });
  it("clamps to the end of a road", () => {
    const n = nearestOnNet(idx, 160, 0, 200);
    expect(n!.x).toBeCloseTo(100);
  });
});

describe("roadLabel", () => {
  it("prefers the road's own name", () => {
    expect(roadLabel({ name: "Kalawad Road", type: "primary" }, null)).toBe("Kalawad Road");
  });
  it("uses a named road close by when this one has no name", () => {
    expect(roadLabel({ name: "", type: "residential" }, { name: "Nana Mava Road" })).toBe("Near Nana Mava Road");
  });
  it("falls back to the kind of road", () => {
    expect(roadLabel({ name: "", type: "trunk" }, null)).toBe("Main road");
    expect(roadLabel({ name: "", type: "residential" }, null)).toBe("Street");
    expect(roadLabel({ name: "", type: "service" }, null)).toBe("Service lane");
    expect(roadLabel(null, null)).toBe("");
  });
  it("carries the road type through the index", () => {
    const idx = buildWalkIndex([road([[0, 0], [10, 0]], 3, "", "tertiary")]);
    expect(nearestOnNet(idx, 5, 1, 50)!.type).toBe("tertiary");
  });
});

describe("clampToCorridor", () => {
  const idx = buildWalkIndex([road([[0, 0], [100, 0]], 5, "Main Road")]);
  it("leaves a point on the road alone", () => {
    const c = clampToCorridor(idx, 30, 3, 4);
    expect(c!.x).toBeCloseTo(30);
    expect(c!.z).toBeCloseTo(3);
  });
  it("leaves a point on the footpath alone (half width + margin)", () => {
    const c = clampToCorridor(idx, 30, 8.5, 4);
    expect(c!.z).toBeCloseTo(8.5);
  });
  it("pulls a point off the road back to the edge of the footpath", () => {
    const c = clampToCorridor(idx, 30, 40, 4);
    expect(c!.x).toBeCloseTo(30);
    expect(c!.z).toBeCloseTo(9);
  });
  it("keeps sliding along the road when pushed sideways", () => {
    const c = clampToCorridor(idx, 60, -40, 4);
    expect(c!.x).toBeCloseTo(60);
    expect(c!.z).toBeCloseTo(-9);
  });
  it("accepts a point inside a wide road even when a narrow road is nearer", () => {
    const two = buildWalkIndex([road([[0, 0], [100, 0]], 1, "Lane"), road([[0, 14], [100, 14]], 12, "Avenue")]);
    const c = clampToCorridor(two, 50, 6, 4);
    expect(c!.z).toBeCloseTo(6);
    expect(c!.name).toBe("Avenue");
  });
  it("returns null when there is no road nearby", () => {
    expect(clampToCorridor(idx, 50, 900, 4)).toBeNull();
  });
});

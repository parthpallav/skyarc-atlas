import { describe, expect, it } from "vitest";
import { fitLogoSize, slugifyPlaceId } from "./city3d-logo";

describe("fitLogoSize", () => {
  it("keeps small images as they are", () => {
    expect(fitLogoSize(80, 60, 128)).toEqual({ width: 80, height: 60 });
  });
  it("shrinks a wide image to the limit and keeps its shape", () => {
    expect(fitLogoSize(1024, 512, 128)).toEqual({ width: 128, height: 64 });
  });
  it("shrinks a tall image to the limit", () => {
    expect(fitLogoSize(300, 600, 128)).toEqual({ width: 64, height: 128 });
  });
  it("never returns zero", () => {
    expect(fitLogoSize(2000, 1, 128)).toEqual({ width: 128, height: 1 });
  });
});

describe("slugifyPlaceId", () => {
  it("makes a safe id from a name", () => {
    expect(slugifyPlaceId("Kotecha Chowk (Rajkot)")).toBe("kotecha-chowk-rajkot");
  });
  it("adds a number when the id is taken", () => {
    expect(slugifyPlaceId("Race Course", ["race-course"])).toBe("race-course-2");
  });
  it("falls back for names with no letters", () => {
    expect(slugifyPlaceId("રાજકોટ")).toBe("place");
  });
});

import { describe, expect, it } from "vitest";
import { siteFaceCount } from "../modules/locations/face-count";

describe("siteFaceCount", () => {
  it("counts a site's screens even before any inventory is added", () => {
    expect(siteFaceCount(2, 0)).toBe(2);
  });
  it("counts inventory records when they outnumber the screens", () => {
    expect(siteFaceCount(1, 3)).toBe(3);
  });
  it("is zero for a site with nothing yet", () => {
    expect(siteFaceCount(0, 0)).toBe(0);
  });
  it("treats a missing screen list as no screens", () => {
    expect(siteFaceCount(undefined, 2)).toBe(2);
    expect(siteFaceCount(undefined, 0)).toBe(0);
  });
});

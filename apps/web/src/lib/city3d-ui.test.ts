import { describe, expect, it } from "vitest";
import { canGoFullscreen, countPlanSitesOutsideCity, hasWebGl, outsideCityNote, planOptionLabel } from "./city3d-ui";

function fakeDoc(getContext: (kind: string) => unknown) {
  return { createElement: () => ({ getContext }) } as unknown as Pick<Document, "createElement">;
}

describe("hasWebGl", () => {
  it("is true when a webgl2 context can be made", () => {
    expect(hasWebGl(fakeDoc((k) => (k === "webgl2" ? {} : null)))).toBe(true);
  });
  it("falls back to webgl1", () => {
    expect(hasWebGl(fakeDoc((k) => (k === "webgl" ? {} : null)))).toBe(true);
  });
  it("is false when no context can be made", () => {
    expect(hasWebGl(fakeDoc(() => null))).toBe(false);
  });
  it("is false when making a context throws", () => {
    expect(
      hasWebGl(
        fakeDoc(() => {
          throw new Error("blocked");
        }),
      ),
    ).toBe(false);
  });
});

describe("canGoFullscreen", () => {
  it("needs the element method and an enabled document", () => {
    expect(canGoFullscreen({ requestFullscreen: () => Promise.resolve() }, { fullscreenEnabled: true })).toBe(true);
  });
  it("is false on browsers without the method (iPhone Safari)", () => {
    expect(canGoFullscreen({}, { fullscreenEnabled: true })).toBe(false);
  });
  it("is false when the document disallows it", () => {
    expect(canGoFullscreen({ requestFullscreen: () => Promise.resolve() }, { fullscreenEnabled: false })).toBe(false);
  });
  it("is false with no element yet", () => {
    expect(canGoFullscreen(null, { fullscreenEnabled: true })).toBe(false);
  });
});

describe("countPlanSitesOutsideCity", () => {
  it("counts plan sites that are not on the Rajkot map", () => {
    expect(countPlanSitesOutsideCity(["a", "b", "c"], new Set(["a"]))).toBe(2);
  });
  it("counts each site once", () => {
    expect(countPlanSitesOutsideCity(["a", "b", "b"], new Set(["a"]))).toBe(1);
  });
  it("is 0 when every site is on the map or the plan is empty", () => {
    expect(countPlanSitesOutsideCity(["a"], new Set(["a"]))).toBe(0);
    expect(countPlanSitesOutsideCity([], new Set(["a"]))).toBe(0);
  });
});

describe("outsideCityNote", () => {
  it("says nothing for 0", () => {
    expect(outsideCityNote(0)).toBeNull();
  });
  it("uses singular and plural wording", () => {
    expect(outsideCityNote(1)).toBe("1 site in this plan is outside Rajkot, so it is not shown on the map.");
    expect(outsideCityNote(3)).toBe("3 sites in this plan are outside Rajkot, so they are not shown on the map.");
  });
});

describe("planOptionLabel", () => {
  it("adds site count and date so same-named plans can be told apart", () => {
    expect(planOptionLabel({ name: "Winter Campaign — Plan", createdAt: "2026-12-20T09:00:00.000Z", siteCount: 7 })).toBe(
      "Winter Campaign — Plan · 7 sites · 20 Dec",
    );
  });
  it("uses the India date, not the UTC date", () => {
    expect(planOptionLabel({ name: "P", createdAt: "2026-12-19T20:00:00.000Z", siteCount: 1 })).toBe("P · 1 site · 20 Dec");
  });
  it("skips what it does not know", () => {
    expect(planOptionLabel({ name: "P" })).toBe("P");
    expect(planOptionLabel({ name: "P", createdAt: "not a date", siteCount: 0 })).toBe("P · 0 sites");
  });
});

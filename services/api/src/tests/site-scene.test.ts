import { describe, expect, it } from "vitest";
import { buildSiteScene, SITE_ILLUSTRATION_LABEL } from "@skyarc/shared";

describe("buildSiteScene", () => {
  it("is stable for one site", () => {
    expect(buildSiteScene("site-a", "UNIPOLE")).toEqual(buildSiteScene("site-a", "UNIPOLE"));
  });

  it("differs between sites of the same format", () => {
    const scenes = new Set(
      Array.from({ length: 40 }, (_, i) =>
        JSON.stringify(buildSiteScene(`site-${i}`, "STATIC_BILLBOARD"))
      )
    );
    expect(scenes.size).toBe(40);
  });

  it("draws each format differently and stays inside the frame", () => {
    const formats = ["UNIPOLE", "STATIC_BILLBOARD", "DIGITAL_BILLBOARD", "KIOSK", "BUS_SHELTER"];
    const scenes = formats.map((format) => buildSiteScene("same-site", format));
    expect(new Set(scenes.map((scene) => JSON.stringify(scene))).size).toBe(formats.length);
    for (const scene of scenes) {
      for (const shape of scene.shapes) {
        if (shape.kind !== "rect") continue;
        expect(shape.x).toBeGreaterThanOrEqual(0);
        expect(shape.x + shape.w).toBeLessThanOrEqual(scene.width);
        expect(shape.y + shape.h).toBeLessThanOrEqual(scene.height);
      }
    }
  });

  it("is always labelled as not being a photograph", () => {
    expect(SITE_ILLUSTRATION_LABEL).toMatch(/not a site photo/i);
  });
});

import { describe, expect, it } from "vitest";
import { CITY3D_ICON_KINDS, DEFAULT_CITY3D_CONFIG, parseCity3dConfig } from "@skyarc/shared";
import { city3dConfigBodySchema } from "@skyarc/validation";

const siteA = "c313bf81-eaf2-4239-9d64-b3a0bc046964";
const siteB = "79591b38-0351-47f0-ba25-14f65617b490";

describe("City 3D config: manual site icons", () => {
  it("offers the three pole designs", () => {
    expect([...CITY3D_ICON_KINDS]).toEqual(["wide", "tall", "double", "butterfly", "vshape"]);
  });

  it("starts with no manual choices, so every site stays automatic", () => {
    expect(DEFAULT_CITY3D_CONFIG.siteIcons).toEqual({});
    expect(parseCity3dConfig(null).siteIcons).toEqual({});
    expect(parseCity3dConfig({ siteIcons: "nonsense" }).siteIcons).toEqual({});
  });

  it("keeps valid choices", () => {
    const c = parseCity3dConfig({ siteIcons: { [siteA]: "double", [siteB]: "tall" } });
    expect(c.siteIcons).toEqual({ [siteA]: "double", [siteB]: "tall" });
  });

  it("drops an unknown icon kind and a malformed site id", () => {
    const c = parseCity3dConfig({ siteIcons: { [siteA]: "round", "not an id!": "wide", [siteB]: "wide" } });
    expect(c.siteIcons).toEqual({ [siteB]: "wide" });
  });

  it("does not let a stored config change the shared default", () => {
    parseCity3dConfig({ siteIcons: { [siteA]: "double" } });
    expect(DEFAULT_CITY3D_CONFIG.siteIcons).toEqual({});
  });
});

describe("City 3D config: save body with site icons", () => {
  it("accepts good choices", () => {
    expect(city3dConfigBodySchema.safeParse({ siteIcons: { [siteA]: "double" } }).success).toBe(true);
  });
  it("accepts an empty map, which clears every manual choice", () => {
    expect(city3dConfigBodySchema.safeParse({ siteIcons: {} }).success).toBe(true);
  });
  it("rejects an unknown kind", () => {
    expect(city3dConfigBodySchema.safeParse({ siteIcons: { [siteA]: "round" } }).success).toBe(false);
  });
  it("rejects a malformed site id", () => {
    expect(city3dConfigBodySchema.safeParse({ siteIcons: { "../x": "wide" } }).success).toBe(false);
  });

  it("accepts the butterfly design in settings and in a save request", () => {
    expect(parseCity3dConfig({ siteIcons: { [siteA]: "butterfly" } }).siteIcons).toEqual({ [siteA]: "butterfly" });
    expect(parseCity3dConfig({ siteIcons: { [siteA]: "vshape" } }).siteIcons).toEqual({ [siteA]: "vshape" });
    expect(city3dConfigBodySchema.safeParse({ siteIcons: { [siteA]: "vshape" } }).success).toBe(true);
    expect(city3dConfigBodySchema.safeParse({ siteIcons: { [siteA]: "butterfly" } }).success).toBe(true);
  });
});

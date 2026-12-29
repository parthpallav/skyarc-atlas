import { describe, expect, it } from "vitest";
import { DEFAULT_CITY3D_CONFIG, parseCity3dConfig } from "@skyarc/shared";
import { city3dConfigBodySchema } from "@skyarc/validation";

const logo = "data:image/png;base64,iVBORw0KGgo=";
const place = { id: "kotecha", name: "Kotecha Chowk", latitude: 22.2905, longitude: 70.7785, highlight: true, logo };

describe("City 3D config: parse (reading what is stored)", () => {
  it("falls back to defaults for empty or broken data", () => {
    expect(parseCity3dConfig(null)).toEqual(DEFAULT_CITY3D_CONFIG);
    expect(parseCity3dConfig("nonsense")).toEqual(DEFAULT_CITY3D_CONFIG);
    expect(parseCity3dConfig({ theme: 5, places: "x" })).toEqual(DEFAULT_CITY3D_CONFIG);
  });

  it("keeps valid colours and drops invalid ones", () => {
    const c = parseCity3dConfig({ theme: { roadMajor: "#112233", water: "blue" } });
    expect(c.theme.roadMajor).toBe("#112233");
    expect(c.theme.water).toBe(DEFAULT_CITY3D_CONFIG.theme.water);
  });

  it("drops places with no name or a position outside the world", () => {
    const c = parseCity3dConfig({
      places: [place, { ...place, id: "a", name: "" }, { ...place, id: "b", latitude: 999 }],
    });
    expect(c.places.map((p) => p.id)).toEqual(["kotecha"]);
  });

  it("drops a logo that is not an image data URL", () => {
    const c = parseCity3dConfig({ places: [{ ...place, logo: "https://evil.example/x.png" }] });
    expect(c.places[0].logo).toBeNull();
  });
});

describe("City 3D config: save body (strict)", () => {
  it("accepts a good config", () => {
    expect(city3dConfigBodySchema.safeParse({ theme: { roadMajor: "#111111" }, places: [place] }).success).toBe(true);
  });
  it("rejects a bad colour", () => {
    expect(city3dConfigBodySchema.safeParse({ theme: { roadMajor: "red" } }).success).toBe(false);
  });
  it("rejects a logo that is too large", () => {
    const big = "data:image/png;base64," + "A".repeat(120_000);
    expect(city3dConfigBodySchema.safeParse({ places: [{ ...place, logo: big }] }).success).toBe(false);
  });
  it("rejects a logo that is a link or an SVG", () => {
    expect(city3dConfigBodySchema.safeParse({ places: [{ ...place, logo: "https://x.test/a.png" }] }).success).toBe(false);
    expect(city3dConfigBodySchema.safeParse({ places: [{ ...place, logo: "data:image/svg+xml;base64,PHN2Zz4=" }] }).success).toBe(false);
  });
  it("rejects more than 60 places and duplicate ids", () => {
    const many = Array.from({ length: 61 }, (_, i) => ({ ...place, id: "p" + i }));
    expect(city3dConfigBodySchema.safeParse({ places: many }).success).toBe(false);
    expect(city3dConfigBodySchema.safeParse({ places: [place, place] }).success).toBe(false);
  });
});

import { describe, expect, it } from "vitest";
import { sitePreview } from "../lib/media-planning/site-preview.js";

const line = (id: string, organizationId: string) => ({
  inventory: { inventoryType: "UNIPOLE", screen: { location: { id, organizationId } } },
});

describe("sitePreview", () => {
  const items = [line("a", "mine"), line("b", "other"), line("c", "mine")];

  it("lists each site with what is needed to draw it", () => {
    expect(sitePreview(items)).toEqual([
      { id: "a", inventoryType: "UNIPOLE" },
      { id: "b", inventoryType: "UNIPOLE" },
      { id: "c", inventoryType: "UNIPOLE" },
    ]);
  });

  it("shows a media owner only its own sites", () => {
    expect(sitePreview(items, "mine").map((site) => site.id)).toEqual(["a", "c"]);
  });

  it("stays small", () => {
    expect(sitePreview(Array.from({ length: 20 }, (_, i) => line(String(i), "x")))).toHaveLength(6);
  });
});

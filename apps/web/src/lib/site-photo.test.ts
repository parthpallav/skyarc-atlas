import { afterEach, describe, expect, it, vi } from "vitest";
import { sitePhoto } from "./site-photo";

afterEach(() => vi.unstubAllEnvs());

describe("sitePhoto", () => {
  it("hides stored photos so the drawn illustration is used", () => {
    expect(sitePhoto("https://media.example/site.jpg")).toBeNull();
  });

  it("returns the photo again when photos are switched on", () => {
    vi.stubEnv("NEXT_PUBLIC_SHOW_SITE_PHOTOS", "true");
    expect(sitePhoto("https://media.example/site.jpg")).toBe("https://media.example/site.jpg");
  });

  it("returns null when there is no photo", () => {
    vi.stubEnv("NEXT_PUBLIC_SHOW_SITE_PHOTOS", "true");
    expect(sitePhoto(undefined)).toBeNull();
  });
});

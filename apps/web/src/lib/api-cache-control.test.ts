import { describe, expect, it } from "vitest";
import { apiCacheControl } from "./api-cache-control";

describe("apiCacheControl", () => {
  it("keeps signed-in data out of shared caches", () => {
    expect(apiCacheControl("GET", null)).toBe("private, no-store");
  });

  it("never caches writes", () => {
    expect(apiCacheControl("POST", null)).toBe("no-store");
    expect(apiCacheControl("DELETE", null)).toBe("no-store");
  });

  it("respects a rule the API sends itself, unless it is public", () => {
    expect(apiCacheControl("GET", "private, max-age=60")).toBe("private, max-age=60");
    expect(apiCacheControl("GET", "public, max-age=60")).toBe("private, max-age=60");
  });
});

import { describe, expect, it } from "vitest";
import { findClash, indiaDate, isLiveOn, mediaProblem } from "@skyarc/shared";

const ad = (startsOn: string, endsOn: string | null, slot = 1, screenId = "s1", id = "a") => ({ id, screenId, slot, startsOn, endsOn });
const bytes = (text: string, at = 0) => {
  const b = new Uint8Array(32);
  [...text].forEach((c, i) => { b[at + i] = c.charCodeAt(0); });
  return b;
};

describe("map ad dates", () => {
  it("uses the India date, which is ahead of UTC", () => {
    expect(indiaDate(Date.parse("2026-12-31T18:29:00Z"))).toBe("2026-12-31");
    expect(indiaDate(Date.parse("2026-12-31T18:30:00Z"))).toBe("2027-01-01");
  });
  it("includes the start and end days, and an empty end never ends", () => {
    const month = ad("2027-01-01", "2027-01-31");
    expect(["2026-12-31", "2027-01-01", "2027-01-31", "2027-02-01"].map((d) => isLiveOn(month, d))).toEqual([false, true, true, false]);
    expect(isLiveOn(ad("2027-01-01", null), "2030-01-01")).toBe(true);
  });
  it("finds a clash on the same screen and slot only", () => {
    const taken = [ad("2027-01-01", "2027-01-31")];
    const next = (startsOn: string, slot = 1, screenId = "s1", id = "b") => findClash(taken, ad(startsOn, null, slot, screenId, id));
    expect(next("2027-01-31")?.id).toBe("a");
    expect(next("2027-02-01")).toBeUndefined();
    expect(next("2027-01-10", 2)).toBeUndefined();
    expect(next("2027-01-10", 1, "s2")).toBeUndefined();
    expect(next("2027-01-10", 1, "s1", "a")).toBeUndefined(); // editing itself
  });
});

describe("map ad files", () => {
  it("accepts GIF, MP4 and WebM whose bytes match", () => {
    expect(mediaProblem("image/gif", 1000, bytes("GIF89a"))).toBeNull();
    expect(mediaProblem("video/mp4", 1000, bytes("ftyp", 4))).toBeNull();
    expect(mediaProblem("video/webm", 1000, new Uint8Array([0x1a, 0x45, 0xdf, 0xa3]))).toBeNull();
  });
  it("rejects a wrong type, wrong bytes, empty or too large", () => {
    expect(mediaProblem("text/html", 10, bytes("<html"))).toMatch(/GIF, MP4 or WebM/);
    expect(mediaProblem("video/mp4", 10, bytes("<html"))).toMatch(/not a video\/mp4/);
    expect(mediaProblem("image/gif", 0, bytes("GIF89a"))).toMatch(/empty/);
    expect(mediaProblem("image/gif", 10 * 1024 * 1024 + 1, bytes("GIF89a"))).toMatch(/10 MB/);
    expect(mediaProblem("video/mp4", 20 * 1024 * 1024 + 1, bytes("ftyp", 4))).toMatch(/20 MB/);
  });
});

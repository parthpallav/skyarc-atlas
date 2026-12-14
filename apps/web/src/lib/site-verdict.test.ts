import { describe, expect, it } from "vitest";
import { scoreWord, siteStrengths } from "./site-verdict";

describe("scoreWord", () => {
  it("turns a score into a word a buyer can act on", () => {
    expect(scoreWord(86)).toBe("Excellent");
    expect(scoreWord(72)).toBe("Good");
    expect(scoreWord(58)).toBe("Fair");
    expect(scoreWord(null)).toBe("Not rated");
  });
});

describe("siteStrengths", () => {
  const metric = (label: string, score: number) => ({ label, score });

  it("names the two strongest measures in one short line", () => {
    expect(
      siteStrengths([metric("Awareness", 58), metric("Visibility", 85), metric("Audience reach", 72)])
    ).toBe("Best for visibility and audience reach");
  });

  it("stays silent when nothing is strong enough", () => {
    expect(siteStrengths([metric("Visibility", 50)])).toBeNull();
    expect(siteStrengths([])).toBeNull();
  });
});

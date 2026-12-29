import { describe, expect, it } from "vitest";
import { parseCoordinates, bestFix } from "./coordinates";

const trikon = { latitude: 22.29345, longitude: 70.80012 };

describe("parseCoordinates", () => {
  it.each([
    "22.29345, 70.80012",
    "22.29345 70.80012",
    " (22.29345,70.80012) ",
    "https://www.google.com/maps/@22.29345,70.80012,18z",
    "https://maps.google.com/?q=22.29345,70.80012",
    "https://www.google.com/maps/place/X/@22.1,70.1,17z/data=!3d22.29345!4d70.80012",
  ])("reads %s", (text) => {
    expect(parseCoordinates(text)).toEqual(trikon);
  });
  it.each(["", "Trikon Baug", "22.29345", "95, 70.8", "22.29, 190", "https://maps.app.goo.gl/abc123"])("refuses %s", (text) => {
    expect(parseCoordinates(text)).toBeNull();
  });
});

describe("bestFix", () => {
  it("keeps the most accurate reading", () => {
    const rough = { ...trikon, accuracyM: 60 };
    const good = { ...trikon, accuracyM: 8 };
    expect(bestFix(null, rough)).toBe(rough);
    expect(bestFix(rough, good)).toBe(good);
    expect(bestFix(good, rough)).toBe(good);
  });
});

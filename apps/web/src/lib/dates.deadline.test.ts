import { describe, expect, it } from "vitest";
import { formatDeadline } from "./dates";

const now = new Date("2026-12-14T12:00:00Z");

describe("formatDeadline", () => {
  it("says how long is left", () => {
    expect(formatDeadline("2026-12-14T12:30:00Z", now)).toContain("in 30 min");
    expect(formatDeadline("2026-12-14T13:00:00Z", now)).toContain("in 1 hour");
    expect(formatDeadline("2026-12-17T12:00:00Z", now)).toContain("in 3 days");
    expect(formatDeadline("2026-12-17T11:58:00Z", now)).toContain("in 3 days");
  });

  it("flags a passed deadline", () => {
    expect(formatDeadline("2026-12-14T11:00:00Z", now)).toContain("expired");
  });
});

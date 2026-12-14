import { describe, expect, it } from "vitest";
import { awaitingText, siteConfirmation } from "./status-labels";

describe("siteConfirmation", () => {
  it("uses words a customer understands", () => {
    expect(siteConfirmation("PENDING").label).toBe("Awaiting confirmation");
    expect(siteConfirmation(undefined).label).toBe("Awaiting confirmation");
    expect(siteConfirmation("APPROVED").label).toBe("Confirmed");
    expect(siteConfirmation("REJECTED").label).toBe("Not available");
  });

  it("has a one-word form for small spaces", () => {
    expect(siteConfirmation("PENDING").short).toBe("Waiting");
    expect(siteConfirmation("APPROVED").short).toBe("Confirmed");
    expect(siteConfirmation("REJECTED").short).toBe("Unavailable");
  });

  it("never shows internal role words", () => {
    for (const status of ["PENDING", "APPROVED", "REJECTED", "other"]) {
      expect(siteConfirmation(status).label).not.toMatch(/vendor/i);
    }
  });
});

describe("awaitingText", () => {
  it("counts what is still unconfirmed", () => {
    expect(awaitingText(3)).toBe("3 awaiting confirmation");
    expect(awaitingText(0)).toBe("Awaiting confirmation");
  });
});

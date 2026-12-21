import { describe, expect, it, vi } from "vitest";
import { handleVendorSheetIntake } from "../lib/vendor-sheet-intake.js";

describe("handleVendorSheetIntake", () => {
  it("applies a linked vendor sheet and notifies the operator of a price change", async () => {
    const send = vi.fn(async () => ({ id: "msg", dryRun: true }));
    const result = await handleVendorSheetIntake(
      {
        download: async () => ({ csvText: "Webpulse\nIID,Card Rate\nG-0029,160000\n", filename: "sites.csv" }),
        apply: async () => ({
          status: "applied",
          availableCount: 1,
          unavailableCount: 1,
          createdCount: 0,
          skipped: [],
          priceChanges: [{ name: "Kalawad Gantry", oldAmount: 150000, newAmount: 160000 }],
          bookingConflicts: [],
          organizationName: "Webpulse",
        }),
        send,
        opsE164: "919811111111",
      },
      { fromE164: "919800000001", providerMessageId: "wamid.1", mediaId: "media-1", filename: "sites.csv" }
    );
    expect(result.status).toBe("applied");
    expect(send).toHaveBeenCalledWith(expect.objectContaining({ toE164: "919800000001" }));
    expect(send).toHaveBeenCalledWith(
      expect.objectContaining({
        toE164: "919811111111",
        text: expect.stringContaining("150000"),
      })
    );
  });

  it("tells an unknown sender the number is not linked", async () => {
    const send = vi.fn(async () => ({ id: "msg", dryRun: true }));
    const result = await handleVendorSheetIntake(
      {
        download: async () => ({ csvText: "IID,Card Rate\nG-0029,160000\n", filename: "sites.csv" }),
        apply: async () => ({
          status: "held_unmatched",
          availableCount: 0,
          unavailableCount: 0,
          createdCount: 0,
          skipped: [],
          priceChanges: [],
          bookingConflicts: [],
        }),
        send,
        opsE164: "919811111111",
      },
      { fromE164: "919800000099", providerMessageId: "wamid.9", mediaId: "media-9", filename: "sites.csv" }
    );
    expect(result.status).toBe("held_unmatched");
    expect(send).toHaveBeenCalledWith(
      expect.objectContaining({
        toE164: "919800000099",
        text: expect.stringContaining("not linked"),
      })
    );
    expect(send).toHaveBeenCalledWith(expect.objectContaining({ toE164: "919811111111" }));
  });
});

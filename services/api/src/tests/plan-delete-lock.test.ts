import { describe, expect, it } from "vitest";
import { isPlanDeleteLocked } from "@skyarc/shared";

const superadmin = { role: "SUPERADMIN" };
const admin = { role: "ADMIN" };

describe("deleting a media plan", () => {
  it("is open to a superadmin, and to nobody else, once the campaign is completed", () => {
    expect(isPlanDeleteLocked(superadmin, "COMPLETED")).toBe(false);
    expect(isPlanDeleteLocked(admin, "COMPLETED")).toBe(true);
    expect(isPlanDeleteLocked({ role: "MEDIA_PLANNER" }, "COMPLETED")).toBe(true);
  });
  it("stays locked for live and cancelled campaigns, even for a superadmin", () => {
    expect(isPlanDeleteLocked(superadmin, "ACTIVE")).toBe(true);
    expect(isPlanDeleteLocked(superadmin, "CANCELLED")).toBe(true);
  });
  it("is unchanged for campaigns still being planned", () => {
    for (const status of ["DRAFT", "PENDING_APPROVAL", null, undefined]) expect(isPlanDeleteLocked(admin, status)).toBe(false);
  });
});

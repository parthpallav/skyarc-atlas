import { describe, expect, it } from "vitest";
import {
  canRespondAsSiteOwner,
  canViewCampaign,
  clientCampaignWhere,
  redactBriefForSiteOwner,
  restrictPlanToSiteOwner,
} from "../lib/media-planning/campaign-access.js";

const client = { id: "u-client", role: "CLIENT_VIEWER", organizationId: "org-client" };
const planner = { id: "u-planner", role: "MEDIA_PLANNER", organizationId: "org-skyarc" };

describe("canViewCampaign", () => {
  it("lets a brand see only its own or shared campaigns", () => {
    expect(canViewCampaign(client as never, { createdByUserId: "u-client" })).toBe(true);
    expect(
      canViewCampaign(client as never, {
        createdByUserId: "u-planner",
        clientOrganizationId: "org-client",
      })
    ).toBe(true);
    expect(
      canViewCampaign(client as never, {
        createdByUserId: "u-planner",
        clientOrganizationId: "org-other",
      })
    ).toBe(false);
  });

  it("does not match a brand without an organisation to unshared campaigns", () => {
    const loose = { ...client, organizationId: null };
    expect(
      canViewCampaign(loose as never, { createdByUserId: "x", clientOrganizationId: null })
    ).toBe(false);
  });

  it("leaves internal users unrestricted", () => {
    expect(canViewCampaign(planner as never, { createdByUserId: "x" })).toBe(true);
  });

  it("builds the matching database filter", () => {
    expect(clientCampaignWhere(client as never)).toEqual({
      OR: [{ createdByUserId: "u-client" }, { clientOrganizationId: "org-client" }],
    });
  });
});

describe("restrictPlanToSiteOwner", () => {
  const item = (id: string, organizationId: string, budgetAllocated: number) => ({
    id,
    organizationId,
    budgetAllocated,
    inventoryBucket: "hoarding",
    alternatives: [{ inventoryId: "other" }],
  });
  const plan = {
    totalBudget: 900,
    remainingBudget: 100,
    overBudget: 0,
    mix: { sites: 2, hoardings: 2, digital: 0, kiosks: 0, other: 0, allocated: 800 },
    items: [item("mine", "org-a", 300), item("theirs", "org-b", 500)],
  };

  it("shows a media owner only its own lines and no client budget", () => {
    const result = restrictPlanToSiteOwner(plan, "org-a");
    expect(result.items.map((row) => row.id)).toEqual(["mine"]);
    expect(result.items[0]!.alternatives).toEqual([]);
    expect(result.totalBudget).toBeNull();
    expect(result.remainingBudget).toBe(0);
    expect(result.mix).toMatchObject({ sites: 1, hoardings: 1, allocated: 300 });
  });

  it("does not change the source plan", () => {
    restrictPlanToSiteOwner(plan, "org-a");
    expect(plan.items).toHaveLength(2);
    expect(plan.totalBudget).toBe(900);
  });
});

describe("redactBriefForSiteOwner", () => {
  it("removes the client budget and free text", () => {
    expect(
      redactBriefForSiteOwner({
        sourceText: "Budget 5 lakh",
        structuredRequirementsJson: { budget: 500000, objective: "Launch", constraints: ["x"] },
      })
    ).toEqual({ sourceText: "", structuredRequirementsJson: { objective: "Launch" } });
  });
});

describe("canRespondAsSiteOwner", () => {
  it("lets media owners and Skyarc staff confirm their own sites, not brands", () => {
    expect(canRespondAsSiteOwner({ id: "v", role: "VENDOR", organizationId: "o" } as never)).toBe(true);
    expect(canRespondAsSiteOwner(planner as never)).toBe(true);
    expect(canRespondAsSiteOwner(client as never)).toBe(false);
    expect(canRespondAsSiteOwner({ ...planner, organizationId: null } as never)).toBe(false);
  });
});

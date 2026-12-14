import {
  canRespondToSiteRequest,
  isClientUser,
  isInternalUser,
  type AuthUser,
} from "@skyarc/shared";

export type CampaignOwnership = {
  createdByUserId?: string | null;
  clientOrganizationId?: string | null;
};

/** Prisma filter: campaigns a brand user created, or that were shared with their organisation. */
export function clientCampaignWhere(user: Pick<AuthUser, "id" | "organizationId">) {
  return {
    OR: [
      { createdByUserId: user.id },
      ...(user.organizationId ? [{ clientOrganizationId: user.organizationId }] : []),
    ],
  };
}

/** Brand users are limited to their campaigns; other roles keep their existing route rules. */
export function canViewCampaign(user: AuthUser, campaign: CampaignOwnership): boolean {
  if (!isClientUser(user)) return true;
  if (campaign.createdByUserId === user.id) return true;
  return Boolean(user.organizationId) && campaign.clientOrganizationId === user.organizationId;
}

type OwnedLine = {
  organizationId: string | null;
  budgetAllocated: number;
  inventoryBucket?: string;
  alternatives?: unknown[];
};

/**
 * A media owner asked about someone else's campaign gets their own lines only:
 * no other owners' sites or rates, and no client budget.
 */
export function restrictPlanToSiteOwner<
  Line extends OwnedLine,
  Plan extends {
    items: Line[];
    totalBudget: number | null;
    remainingBudget?: number;
    overBudget?: number;
    mix: { sites: number; allocated: number };
  },
>(plan: Plan, organizationId: string): Plan {
  const items = plan.items
    .filter((item) => item.organizationId === organizationId)
    .map((item) => ({ ...item, alternatives: [] }));
  const count = (bucket: string) => items.filter((item) => item.inventoryBucket === bucket).length;
  return {
    ...plan,
    items,
    totalBudget: null,
    remainingBudget: 0,
    overBudget: 0,
    mix: {
      sites: items.length,
      hoardings: count("hoarding"),
      digital: count("digital"),
      kiosks: count("kiosk"),
      other: count("other"),
      allocated: items.reduce((sum, item) => sum + item.budgetAllocated, 0),
    },
  };
}

export function redactBriefForSiteOwner<
  Brief extends { sourceText?: string | null; structuredRequirementsJson?: unknown },
>(brief: Brief): Brief {
  const source =
    brief.structuredRequirementsJson && typeof brief.structuredRequirementsJson === "object"
      ? (brief.structuredRequirementsJson as Record<string, unknown>)
      : {};
  const { budget: _budget, constraints: _constraints, ...safe } = source;
  return { ...brief, sourceText: "", structuredRequirementsJson: safe };
}

/**
 * Media owners confirm their own sites. Skyarc staff do the same for Skyarc's
 * sites; the route limits everyone to lines owned by their organisation.
 */
export function canRespondAsSiteOwner(user: AuthUser): boolean {
  if (!user.organizationId) return false;
  return canRespondToSiteRequest(user) || isInternalUser(user);
}

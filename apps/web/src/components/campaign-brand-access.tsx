"use client";

import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { createWebApiClient } from "@/lib/api";

type BrandOrganization = { id: string; name: string };

/** Lets a planner give one brand account read access to this campaign. */
export function CampaignBrandAccess({
  campaignId,
  clientOrganizationId,
}: {
  campaignId: string;
  clientOrganizationId: string | null;
}) {
  const queryClient = useQueryClient();
  const brands = useQuery({
    queryKey: ["client-organizations"],
    queryFn: async () => {
      const result = await createWebApiClient().listClientOrganizations();
      return result.data as BrandOrganization[];
    },
  });
  const share = useMutation({
    mutationFn: (next: string | null) =>
      createWebApiClient().updateCampaign(campaignId, { clientOrganizationId: next }),
    onSuccess: () => queryClient.invalidateQueries({ queryKey: ["campaign", campaignId] }),
  });

  if (!brands.data?.length) return null;

  return (
    <section className="flex flex-wrap items-center gap-3 rounded-xl border px-4 py-3 text-sm">
      <label htmlFor="brand-access" className="font-medium">
        Brand access
      </label>
      <select
        id="brand-access"
        className="h-9 rounded-md border bg-background px-3"
        value={clientOrganizationId ?? ""}
        disabled={share.isPending}
        onChange={(event) => share.mutate(event.target.value || null)}
      >
        <option value="">Not shared</option>
        {brands.data.map((brand) => (
          <option key={brand.id} value={brand.id}>
            {brand.name}
          </option>
        ))}
      </select>
      <span className="text-muted-foreground">
        The brand can view this campaign, its plans and pricing.
      </span>
      {share.isError ? (
        <span role="alert" className="text-destructive">
          Could not update access. Try again.
        </span>
      ) : null}
    </section>
  );
}

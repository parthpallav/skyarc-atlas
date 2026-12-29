import { useQuery } from "@tanstack/react-query";
import { createWebApiClient } from "@/lib/api";

const REFRESH_MS = 30_000;

/** What is live on the boards, checked again every 30 seconds. `day` previews another date. */
export function useLiveMapAds(enabled = true, day = "") {
  return useQuery({
    queryKey: ["map-ads-live", day],
    queryFn: async () => (await createWebApiClient().getLiveMapAds(day || undefined)).data,
    refetchInterval: REFRESH_MS,
    enabled,
  });
}

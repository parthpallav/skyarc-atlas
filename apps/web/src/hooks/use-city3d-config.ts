import { useQuery } from "@tanstack/react-query";
import { DEFAULT_CITY3D_CONFIG, type City3dConfig } from "@skyarc/shared";
import { createWebApiClient } from "@/lib/api";

export const CITY3D_CONFIG_KEY = ["city3d-config"] as const;

export function useCity3dConfig() {
  return useQuery({
    queryKey: CITY3D_CONFIG_KEY,
    queryFn: async (): Promise<City3dConfig> => (await createWebApiClient().getCity3dConfig()).data,
    staleTime: 5 * 60_000,
    placeholderData: DEFAULT_CITY3D_CONFIG,
  });
}

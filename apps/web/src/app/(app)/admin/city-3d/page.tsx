"use client";

import { useEffect, useMemo, useState } from "react";
import Link from "next/link";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { Check } from "lucide-react";
import { DEFAULT_CITY3D_CONFIG, type City3dConfig } from "@skyarc/shared";
import { createWebApiClient, listAllLocations } from "@/lib/api";
import { PageHeader } from "@/components/page-header";
import { CityScene3d } from "@/components/city-3d-scene";
import { ThemeEditor } from "@/components/city3d-studio/theme-editor";
import { PlacesEditor } from "@/components/city3d-studio/places-editor";
import { SitesEditor } from "@/components/city3d-studio/sites-editor";
import { isInRajkot, type StudioSite } from "@/lib/city3d-sites";
import { placesOnMap, siteIdForPlace, sitePlaceId, withFeatured } from "@/lib/site-highlights";
import { useLiveMapAds } from "@/hooks/use-live-map-ads";
import { postersBySite, withAds } from "@/lib/board-player";
import { withIcons } from "@/lib/hoarding";
import { CITY3D_CONFIG_KEY, useCity3dConfig } from "@/hooks/use-city3d-config";
import { usePermissions } from "@/hooks/use-permissions";

interface SiteRow extends StudioSite {
  latitude: number | null;
  longitude: number | null;
  orientationDeg?: number | null;
}

/** Old saved settings may not have manual icons yet, so compare with an empty map filled in. */
const withIconMap = (c: City3dConfig | undefined) => (c ? { ...c, siteIcons: c.siteIcons ?? {} } : c);

export default function AdminCity3dPage() {
  const queryClient = useQueryClient();
  const { isAdmin, isSuperAdmin, isSiteOperator } = usePermissions();
  const canCustomise = isAdmin || isSuperAdmin;
  const canEdit = canCustomise || isSiteOperator;
  const { data: saved, isLoading, isPlaceholderData } = useCity3dConfig();
  const [draft, setDraft] = useState<City3dConfig>(DEFAULT_CITY3D_CONFIG);
  const [loaded, setLoaded] = useState(false);
  const [activePlaceId, setActivePlaceId] = useState<string | null>(null);
  const [activeSiteId, setActiveSiteId] = useState<string | null>(null);
  const [message, setMessage] = useState("");

  // The hook shows default settings while the real ones load. Never start editing from those,
  // or a save would overwrite the places and colours that are really stored.
  useEffect(() => {
    if (saved && !isLoading && !isPlaceholderData && !loaded) {
      setDraft(saved);
      setLoaded(true);
    }
  }, [saved, isLoading, isPlaceholderData, loaded]);

  const sitesQuery = useQuery({
    queryKey: ["locations-map"],
    queryFn: () => listAllLocations<SiteRow>({}),
    staleTime: 5 * 60_000,
  });
  const liveQuery = useLiveMapAds();
  const posters = useMemo(() => postersBySite(liveQuery.data ?? {}), [liveQuery.data]);
  const siteIcons = draft.siteIcons ?? {};
  // The preview shows the sites the way the page will: with your logos and your marker choices.
  const previewSites = useMemo(
    () =>
      withFeatured(withIcons(
        withAds(
          (sitesQuery.data ?? [])
            .filter((r) => isInRajkot(r.latitude, r.longitude))
            .map((r) => ({
              id: r.id,
              name: r.name,
              latitude: r.latitude as number,
              longitude: r.longitude as number,
              orientationDeg: r.orientationDeg,
              widthFt: r.primaryFace?.widthFt,
              heightFt: r.primaryFace?.heightFt,
              faces: r.faceCount,
            })),
          liveQuery.data ?? {},
          true,
        ),
        siteIcons,
      ), draft.places),
    [sitesQuery.data, liveQuery.data, siteIcons, draft.places],
  );

  const dirty = useMemo(
    () => loaded && JSON.stringify(withIconMap(draft)) !== JSON.stringify(withIconMap(saved)),
    [draft, saved, loaded],
  );

  const save = useMutation({
    mutationFn: async () => (await createWebApiClient().saveCity3dConfig({ theme: draft.theme, places: draft.places, siteIcons })).data,
    onSuccess: async (next) => {
      queryClient.setQueryData(CITY3D_CONFIG_KEY, next);
      setDraft(next);
      setMessage("Saved. Everyone sees this on the City 3D page.");
    },
    onError: (e) => setMessage(e instanceof Error ? e.message : "Could not save. Try again."),
  });

  if (!canEdit) {
    return (
      <div>
        <PageHeader title="Customise City 3D" description="Only admins can change how the city looks." />
        <p className="text-sm text-slate-600">Ask an admin to make changes. <Link href="/city-3d" className="font-semibold text-primary underline">Back to City 3D</Link></p>
      </div>
    );
  }

  return (
    <div>
      <PageHeader
        title="Customise City 3D"
        description={canCustomise ? "Brand the whole city and name the main places. The preview updates as you change things." : "Set each site's position and the ads on its boards."}
        action={
          <div className="flex items-center gap-2">
            <Link href="/city-3d" className="rounded-lg bg-white/10 px-3 py-2 text-xs font-semibold text-white hover:bg-white/20">View page</Link>
            {canCustomise ? <button
              type="button"
              onClick={() => { setMessage(""); save.mutate(); }}
              disabled={!dirty || save.isPending}
              className="inline-flex items-center gap-1.5 rounded-lg bg-amber-400 px-3.5 py-2 text-xs font-bold text-slate-900 disabled:opacity-50"
            >
              {save.isPending ? "Saving…" : dirty ? "Save changes" : (<><Check className="h-3.5 w-3.5" aria-hidden /> Saved</>)}
            </button> : null}
          </div>
        }
      />
      {!loaded ? <p role="status" className="mb-3 rounded-lg bg-slate-100 px-3 py-2 text-sm text-slate-700">Loading your saved settings…</p> : null}
      {message ? <p role="status" className="mb-3 rounded-lg bg-emerald-50 px-3 py-2 text-sm text-emerald-800">{message}</p> : null}
      <div className="grid gap-4 lg:grid-cols-[380px_1fr]">
        <div className="order-2 space-y-6 rounded-2xl border border-border bg-card p-4 lg:order-1 lg:max-h-[calc(100dvh-14rem)] lg:overflow-y-auto">
          {canCustomise ? <>
          <ThemeEditor theme={draft.theme} onChange={(theme) => setDraft((d) => ({ ...d, theme }))} />
          <PlacesEditor
            places={draft.places}
            sites={sitesQuery.data ?? []}
            siteLogos={posters}
            sitesLoading={sitesQuery.isLoading}
            activeId={activePlaceId ?? (activeSiteId ? sitePlaceId(activeSiteId) : null)}
            onChange={(places) => setDraft((d) => ({ ...d, places }))}
            onFocus={(id) => {
              // A highlight made from a site flies to that site's own pole.
              const siteId = siteIdForPlace(id, sitesQuery.data ?? []);
              setActiveSiteId(siteId);
              setActivePlaceId(siteId ? null : id);
            }}
          />
          </> : null}
          <SitesEditor
            sites={sitesQuery.data ?? []}
            icons={siteIcons}
            canChooseIcons={canCustomise}
            activeId={activeSiteId}
            loading={sitesQuery.isLoading}
            onIconsChange={(next) => setDraft((d) => ({ ...d, siteIcons: next }))}
            onFocus={(id) => { setActiveSiteId(id); setActivePlaceId(null); }}
          />
        </div>
        <div className="relative order-1 h-[56vh] min-h-[380px] overflow-hidden rounded-2xl lg:order-2 lg:h-[calc(100dvh-14rem)]">
          <CityScene3d
            sites={previewSites}
            highlightIds={[]}
            activeSiteId={activeSiteId}
            onSelectSite={(id) => { setActiveSiteId(id); setActivePlaceId(null); }}
            theme={draft.theme}
            places={placesOnMap(draft.places)}
            activePlaceId={activePlaceId}
            onSelectPlace={(id) => { setActivePlaceId(id); setActiveSiteId(null); }}
          />
        </div>
      </div>
    </div>
  );
}

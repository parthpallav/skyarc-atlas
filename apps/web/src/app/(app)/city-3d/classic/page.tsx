"use client";

import { useEffect, useMemo, useState } from "react";
import { useQuery } from "@tanstack/react-query";
import Link from "next/link";
import { MapPin } from "lucide-react";
import { createWebApiClient, listAllLocations } from "@/lib/api";
import { useCity3dConfig } from "@/hooks/use-city3d-config";
import { usePermissions } from "@/hooks/use-permissions";
import { visiblePlaces, withIcons, withLogos } from "@/lib/hoarding";
import { placesOnMap } from "@/lib/site-highlights";
import { PageHeader } from "@/components/page-header";
import { City3dMap, DEFAULT_CITY_LAYERS, type CityLayers, type CitySite } from "@/components/city-3d-map";
import { hasWebGl } from "@/lib/city3d-ui";
import { cn } from "@/lib/utils";

interface SiteRow {
  id: string;
  name: string;
  latitude: number | null;
  longitude: number | null;
  faceCount?: number;
  primaryFace?: { widthFt?: number | null; heightFt?: number | null } | null;
}

// The Rajkot data covers this box. Sites in other cities would be off the map.
const RAJKOT_AREA = { south: 22.255, north: 22.345, west: 70.72, east: 70.865 };

const hasPoint = (row: SiteRow): row is SiteRow & { latitude: number; longitude: number } =>
  Number.isFinite(row.latitude) && Number.isFinite(row.longitude);

export default function City3dPage() {
  const [focusId, setFocusId] = useState<string | null>(null);
  const [layers, setLayers] = useState<CityLayers>(DEFAULT_CITY_LAYERS);
  // null until the browser has been asked, so the server and first paint agree.
  const [webgl, setWebgl] = useState<boolean | null>(null);
  useEffect(() => setWebgl(hasWebGl()), []);
  const { data } = useQuery({
    queryKey: ["locations-map"],
    queryFn: () => listAllLocations<SiteRow>({}),
    staleTime: 5 * 60_000,
  });
  const sites: CitySite[] = useMemo(
    () =>
      (data ?? [])
        .filter(hasPoint)
        .filter(
          (r) =>
            r.latitude >= RAJKOT_AREA.south && r.latitude <= RAJKOT_AREA.north &&
            r.longitude >= RAJKOT_AREA.west && r.longitude <= RAJKOT_AREA.east,
        )
        .map((r) => ({ id: r.id, name: r.name, latitude: r.latitude, longitude: r.longitude, widthFt: r.primaryFace?.widthFt, heightFt: r.primaryFace?.heightFt, faces: r.faceCount })),
    [data],
  );
  const focused = sites.find((s) => s.id === focusId);
  const { isInternal } = usePermissions();
  const [showLogos, setShowLogos] = useState(true);
  const logosQuery = useQuery({
    queryKey: ["location-map-logos"],
    enabled: isInternal,
    queryFn: async () => (await createWebApiClient().getLocationMapLogos()).data,
  });
  const { data: config } = useCity3dConfig();
  // Our sites, then the highlighted places, all as hoardings.
  const mapSites: CitySite[] = useMemo(
    () => [
      ...withIcons(withLogos(sites, logosQuery.data ?? {}, isInternal && showLogos), config?.siteIcons ?? {}),
      ...visiblePlaces(placesOnMap(config?.places ?? []), null).map((p) => ({
        id: `place:${p.id}`, name: p.name, latitude: p.latitude, longitude: p.longitude, logos: p.logo ? [p.logo] : [],
      })),
    ],
    [sites, logosQuery.data, config?.places, config?.siteIcons, isInternal, showLogos],
  );

  return (
    <div>
      <PageHeader title="Rajkot, simple map" description="The lighter map with junctions and flyovers. Drag to look around, tilt with two fingers or Ctrl and drag." action={<div className="flex gap-2">{isInternal ? <button type="button" aria-pressed={showLogos} onClick={() => setShowLogos((v) => !v)} className="rounded-lg bg-white/10 px-3 py-2 text-xs font-semibold text-white hover:bg-white/20">Brand logos: {showLogos ? "on" : "off"}</button> : null}<Link href="/city-3d" className="rounded-lg bg-white/10 px-3 py-2 text-xs font-semibold text-white hover:bg-white/20">Full 3D city</Link></div>} />
      <div className="grid gap-4 lg:grid-cols-[1fr_300px]">
        {webgl === false ? (
          <div className="grid h-[62vh] min-h-[420px] place-items-center rounded-2xl bg-[#cfd8de] p-6 text-center lg:h-[calc(100dvh-15rem)]" role="alert">
            <div className="max-w-sm">
              <p className="text-base font-bold text-slate-800">The map can't open on this device</p>
              <p className="mt-1 text-sm text-slate-600">
                Your browser has graphics acceleration switched off. Pick a site from the list to open its details.
              </p>
            </div>
          </div>
        ) : webgl === null ? (
          <div className="grid h-[62vh] min-h-[420px] place-items-center rounded-2xl bg-[#cfd8de] text-sm font-medium text-slate-600 lg:h-[calc(100dvh-15rem)]" role="status">
            Opening the map…
          </div>
        ) : (
          <City3dMap sites={mapSites} focusId={focusId} onSelect={setFocusId} layers={layers} className="h-[62vh] min-h-[420px] lg:h-[calc(100dvh-15rem)]" />
        )}
        <aside className="flex min-h-0 flex-col rounded-2xl border border-border bg-card p-3 lg:h-[calc(100dvh-15rem)]">
          {webgl ? <h2 className="px-1 pb-1.5 text-sm font-bold text-foreground">Show on the map</h2> : null}
          <div className={cn("mb-3 flex flex-wrap gap-1.5 px-1", !webgl && "hidden")}>
            {([["signals", "Signals"], ["junctions", "Chowks"], ["flyovers", "Flyovers"]] as const).map(([key, label]) => (
              <button
                key={key}
                type="button"
                aria-pressed={layers[key]}
                onClick={() => setLayers((prev) => ({ ...prev, [key]: !prev[key] }))}
                className={cn(
                  "rounded-full border px-3 py-1 text-xs font-semibold transition-colors",
                  layers[key] ? "border-primary bg-primary text-primary-foreground" : "border-border bg-card text-slate-600 hover:bg-muted",
                )}
              >
                {label}
              </button>
            ))}
          </div>
          <h2 className="px-1 pb-2 text-sm font-bold text-foreground">{webgl === false ? "Our sites" : "Fly to a site"}</h2>
          <ul className="min-h-0 flex-1 space-y-1 overflow-y-auto">
            {sites.map((s) => (
              <li key={s.id}>
                <button
                  type="button"
                  onClick={() => setFocusId(s.id)}
                  className={cn(
                    "flex w-full items-center gap-2 rounded-lg px-2 py-2 text-left text-sm transition-colors hover:bg-muted",
                    s.id === focusId && "bg-amber-50 font-semibold text-foreground",
                  )}
                >
                  <MapPin className="h-4 w-4 shrink-0 text-amber-600" aria-hidden />
                  <span className="truncate">{s.name}</span>
                </button>
              </li>
            ))}
            {!sites.length ? <li className="px-2 py-3 text-sm text-slate-500">No Rajkot sites with a map position yet.</li> : null}
          </ul>
          {focused ? (
            <Link href={`/locations/${focused.id}`} className="mt-2 rounded-lg bg-primary px-3 py-2 text-center text-sm font-semibold text-primary-foreground">
              Open {focused.name}
            </Link>
          ) : null}
          <p className="mt-3 border-t border-border pt-2 text-xs leading-relaxed text-slate-500">
            Deeper violet is taller. Pale buildings have no known height and show as two floors. Heights are estimated from satellite data, so treat them as a guide.
          </p>
        </aside>
      </div>
    </div>
  );
}

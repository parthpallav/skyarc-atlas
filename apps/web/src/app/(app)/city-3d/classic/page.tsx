"use client";

import { useMemo, useState } from "react";
import { useQuery } from "@tanstack/react-query";
import Link from "next/link";
import { MapPin } from "lucide-react";
import { listAllLocations } from "@/lib/api";
import { PageHeader } from "@/components/page-header";
import { City3dMap, DEFAULT_CITY_LAYERS, type CityLayers, type CitySite } from "@/components/city-3d-map";
import { cn } from "@/lib/utils";

interface SiteRow {
  id: string;
  name: string;
  latitude: number | null;
  longitude: number | null;
}

// The Rajkot data covers this box. Sites in other cities would be off the map.
const RAJKOT_AREA = { south: 22.255, north: 22.345, west: 70.72, east: 70.865 };

const hasPoint = (row: SiteRow): row is SiteRow & { latitude: number; longitude: number } =>
  Number.isFinite(row.latitude) && Number.isFinite(row.longitude);

export default function City3dPage() {
  const [focusId, setFocusId] = useState<string | null>(null);
  const [layers, setLayers] = useState<CityLayers>(DEFAULT_CITY_LAYERS);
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
        .map((r) => ({ id: r.id, name: r.name, latitude: r.latitude, longitude: r.longitude })),
    [data],
  );
  const focused = sites.find((s) => s.id === focusId);

  return (
    <div>
      <PageHeader title="Rajkot, simple map" description="The lighter map with junctions and flyovers. Drag to look around, tilt with two fingers or Ctrl and drag." action={<Link href="/city-3d" className="rounded-lg bg-white/10 px-3 py-2 text-xs font-semibold text-white hover:bg-white/20">Full 3D city</Link>} />
      <div className="grid gap-4 lg:grid-cols-[1fr_300px]">
        <City3dMap sites={sites} focusId={focusId} onSelect={setFocusId} layers={layers} className="h-[62vh] min-h-[420px] lg:h-[calc(100dvh-15rem)]" />
        <aside className="flex min-h-0 flex-col rounded-2xl border border-border bg-card p-3 lg:h-[calc(100dvh-15rem)]">
          <h2 className="px-1 pb-1.5 text-sm font-bold text-foreground">Show on the map</h2>
          <div className="mb-3 flex flex-wrap gap-1.5 px-1">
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
          <h2 className="px-1 pb-2 text-sm font-bold text-foreground">Fly to a site</h2>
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
      <p className="mt-3 text-xs text-slate-500">
        Buildings and roads © OpenStreetMap contributors (ODbL) and Overture Maps Foundation. Heights: 3D-GloBFP 2020 (CC BY 4.0). Data prepared by Akshay Maru, MIT licence, github.com/maruakshay/rajkot.
      </p>
    </div>
  );
}

"use client";

import { useMemo, useState } from "react";
import Link from "next/link";
import { useQuery } from "@tanstack/react-query";
import { MapPin } from "lucide-react";
import { createWebApiClient, listAllLocations } from "@/lib/api";
import { PageHeader } from "@/components/page-header";
import { CityScene3d, type CityScene3dSite } from "@/components/city-3d-scene";
import { cn } from "@/lib/utils";

interface SiteRow {
  id: string;
  name: string;
  latitude: number | null;
  longitude: number | null;
  junction?: string | null;
}
interface PlanRow {
  id: string;
  name: string;
  campaignId: string;
}
interface PlanDetail {
  items?: { location?: { id: string } }[];
}

// The Rajkot data covers this box. Sites in other cities would be off the map.
const RAJKOT_AREA = { south: 22.255, north: 22.345, west: 70.72, east: 70.865 };

const inRajkot = (r: SiteRow): r is SiteRow & { latitude: number; longitude: number } =>
  Number.isFinite(r.latitude) &&
  Number.isFinite(r.longitude) &&
  (r.latitude as number) >= RAJKOT_AREA.south &&
  (r.latitude as number) <= RAJKOT_AREA.north &&
  (r.longitude as number) >= RAJKOT_AREA.west &&
  (r.longitude as number) <= RAJKOT_AREA.east;

export default function City3dPage() {
  const [activeId, setActiveId] = useState<string | null>(null);
  const [planKey, setPlanKey] = useState("");

  const sitesQuery = useQuery({
    queryKey: ["locations-map"],
    queryFn: () => listAllLocations<SiteRow>({}),
    staleTime: 5 * 60_000,
  });
  const plansQuery = useQuery({
    queryKey: ["media-plans", ""],
    queryFn: async () => (await createWebApiClient().listMediaPlans(1, 100)).data as PlanRow[],
    staleTime: 60_000,
  });
  const [campaignId, planId] = planKey.split("/");
  const planQuery = useQuery({
    queryKey: ["media-plan", campaignId, planId],
    enabled: Boolean(campaignId && planId),
    queryFn: async () => (await createWebApiClient().getMediaPlan(campaignId, planId)).data as PlanDetail,
    staleTime: 60_000,
  });

  const sites: CityScene3dSite[] = useMemo(
    () => (sitesQuery.data ?? []).filter(inRajkot).map((r) => ({ id: r.id, name: r.name, latitude: r.latitude, longitude: r.longitude })),
    [sitesQuery.data],
  );
  const highlightIds = useMemo(
    () => (planQuery.data?.items ?? []).map((i) => i.location?.id).filter((id): id is string => Boolean(id)),
    [planQuery.data],
  );
  const ordered = useMemo(() => {
    const rank = new Map(highlightIds.map((id, i) => [id, i]));
    return [...sites].sort((a, b) => (rank.get(a.id) ?? 999) - (rank.get(b.id) ?? 999));
  }, [sites, highlightIds]);
  const active = sites.find((s) => s.id === activeId);

  return (
    <div>
      <PageHeader
        title="Rajkot in 3D"
        description="Our sites on the whole city. Pick a plan to see its sites lit up in amber."
        action={
          <Link href="/city-3d/classic" className="rounded-lg bg-white/10 px-3 py-2 text-xs font-semibold text-white hover:bg-white/20">
            Simple map
          </Link>
        }
      />
      <div className="grid gap-4 lg:grid-cols-[1fr_300px]">
        <div className="relative h-[68vh] min-h-[460px] overflow-hidden rounded-2xl lg:h-[calc(100dvh-15rem)]">
          <CityScene3d sites={sites} highlightIds={highlightIds} activeSiteId={activeId} onSelectSite={setActiveId} />
        </div>
        <aside className="flex min-h-0 flex-col rounded-2xl border border-border bg-card p-3 lg:h-[calc(100dvh-15rem)]">
          <label htmlFor="plan-highlight" className="px-1 pb-1 text-sm font-bold text-foreground">
            Light up a plan
          </label>
          <select
            id="plan-highlight"
            value={planKey}
            onChange={(e) => setPlanKey(e.target.value)}
            className="mb-3 w-full rounded-lg border border-border bg-background px-2.5 py-2 text-sm"
          >
            <option value="">All our sites</option>
            {(plansQuery.data ?? []).map((p) => (
              <option key={p.id} value={`${p.campaignId}/${p.id}`}>
                {p.name}
              </option>
            ))}
          </select>
          <h2 className="px-1 pb-2 text-sm font-bold text-foreground">
            Our sites in Rajkot <span className="font-medium text-slate-500">({sites.length})</span>
          </h2>
          <ul className="min-h-0 flex-1 space-y-1 overflow-y-auto">
            {ordered.map((s) => {
              const n = highlightIds.indexOf(s.id) + 1;
              return (
                <li key={s.id}>
                  <button
                    type="button"
                    onClick={() => setActiveId(s.id)}
                    className={cn(
                      "flex w-full items-center gap-2 rounded-lg px-2 py-2 text-left text-sm transition-colors hover:bg-muted",
                      s.id === activeId && "bg-amber-50 font-semibold text-foreground",
                    )}
                  >
                    {n > 0 ? (
                      <span className="grid h-5 w-5 shrink-0 place-items-center rounded-full bg-amber-400 text-xs font-bold text-slate-900">{n}</span>
                    ) : (
                      <MapPin className="h-4 w-4 shrink-0 text-violet-700" aria-hidden />
                    )}
                    <span className="truncate">{s.name}</span>
                  </button>
                </li>
              );
            })}
            {!sites.length ? <li className="px-2 py-3 text-sm text-slate-500">No Rajkot sites with a map position yet.</li> : null}
          </ul>
          {active ? (
            <Link href={`/locations/${active.id}`} className="mt-2 rounded-lg bg-primary px-3 py-2 text-center text-sm font-semibold text-primary-foreground">
              Open {active.name}
            </Link>
          ) : null}
        </aside>
      </div>
      <p className="mt-3 text-xs text-slate-500">
        3D city engine by Akshay Maru (MIT licence, github.com/maruakshay/rajkot). Buildings and roads © OpenStreetMap contributors (ODbL) and Overture Maps Foundation. Heights: 3D-GloBFP 2020 (CC BY 4.0). Traffic shown is simulated from typical patterns.
      </p>
    </div>
  );
}

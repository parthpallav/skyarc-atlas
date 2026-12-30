"use client";

import { useState } from "react";
import { ImageIcon, Search } from "lucide-react";
import { PositionEditor } from "@/components/city3d-studio/position-editor";
import { MapAdPanel } from "@/components/map-ad-panel";
import { useLiveMapAds } from "@/hooks/use-live-map-ads";
import { postersBySite } from "@/lib/board-player";
import { filterSites, setSiteIcon, siteIconState, type SiteIcons, type StudioSite } from "@/lib/city3d-sites";
import { POLES, iconKindLabel, poleKind, type PoleKind } from "@/lib/hoarding";
import { cn } from "@/lib/utils";

interface SitesEditorProps {
  sites: StudioSite[];
  icons: SiteIcons;
  activeId: string | null;
  loading?: boolean;
  canChooseIcons?: boolean;
  onIconsChange: (next: Record<string, PoleKind>) => void;
  onFocus: (id: string) => void;
}

const KINDS = Object.keys(POLES) as PoleKind[];

/** Every site in one list: find it, pick its marker design, set its position, and change its ads. */
export function SitesEditor({ sites, icons, activeId, loading = false, canChooseIcons = true, onIconsChange, onFocus }: SitesEditorProps) {
  const [query, setQuery] = useState("");
  const [logoOpenId, setLogoOpenId] = useState<string | null>(null);
  const [positionOpenId, setPositionOpenId] = useState<string | null>(null);
  const liveQuery = useLiveMapAds();
  const posters = postersBySite(liveQuery.data ?? {});
  const shown = filterSites(sites, query);

  return (
    <section aria-labelledby="sites-heading" className="space-y-3">
      <div>
        <h2 id="sites-heading" className="text-sm font-bold text-slate-900">Our sites</h2>
        <p className="mt-1 text-xs text-muted">
          {canChooseIcons ? <>Pick how each site&apos;s marker looks and change its ads. Leave the design on <b>Automatic</b> and it follows the site&apos;s screens and size.</> : "Change each site's position and ads."}
        </p>
      </div>
      <label className="relative block">
        <span className="sr-only">Search sites</span>
        <Search className="pointer-events-none absolute left-2.5 top-2.5 h-4 w-4 text-slate-400" aria-hidden />
        <input
          type="search"
          value={query}
          onChange={(e) => setQuery(e.target.value)}
          placeholder="Search by site name or junction"
          className="w-full rounded-lg border border-border bg-card py-2 pl-8 pr-3 text-sm"
        />
      </label>
      <p role="status" className="text-xs text-muted">
        {loading ? "Loading sites…" : `${shown.length} of ${sites.length} sites`}
      </p>
      <ul className="space-y-2">
        {shown.map((site) => {
          const { kind, manual } = siteIconState(site, icons);
          const autoKind = poleKind(site.primaryFace?.widthFt, site.primaryFace?.heightFt, site.faceCount);
          const thumb = posters[site.id]?.logos[0];
          const open = logoOpenId === site.id;
          return (
            <li key={site.id} className={cn("rounded-xl border p-2.5", activeId === site.id ? "border-primary bg-primary/5" : "border-border bg-card")}>
              <div className="flex items-center gap-2.5">
                <span className="grid h-9 w-14 shrink-0 place-items-center overflow-hidden rounded-md border border-slate-300 bg-white">
                  {thumb ? (
                    // eslint-disable-next-line @next/next/no-img-element
                    <img src={thumb} alt="" className="max-h-full max-w-full object-contain" />
                  ) : (
                    <ImageIcon className="h-4 w-4 text-slate-300" aria-label="No brand logo yet" />
                  )}
                </span>
                <button type="button" onClick={() => onFocus(site.id)} className="min-w-0 flex-1 text-left" aria-label={`Show ${site.name} on the map`}>
                  <span className="block truncate text-sm font-semibold text-slate-900">{site.name}</span>
                  <span className="block truncate text-xs text-muted">{site.junction || "No junction set"}</span>
                </button>
              </div>
              <div className="mt-2 flex flex-wrap items-center gap-2">
                {canChooseIcons ? <label className="flex items-center gap-1.5 text-xs font-semibold text-slate-700">
                  Marker design
                  <select
                    value={manual ? kind : ""}
                    onChange={(e) => onIconsChange(setSiteIcon(icons, site.id, (e.target.value || null) as PoleKind | null))}
                    className="rounded-md border border-border bg-card px-2 py-1 text-xs font-medium"
                  >
                    <option value="">Automatic ({iconKindLabel(autoKind)})</option>
                    {KINDS.map((k) => (
                      <option key={k} value={k}>{iconKindLabel(k)}</option>
                    ))}
                  </select>
                </label> : null}
                {manual && canChooseIcons ? <span className="rounded-full bg-amber-100 px-2 py-0.5 text-[11px] font-bold text-amber-900">Chosen by you</span> : null}
                <button
                  type="button"
                  aria-expanded={positionOpenId === site.id}
                  onClick={() => { setPositionOpenId(positionOpenId === site.id ? null : site.id); onFocus(site.id); }}
                  className="ml-auto rounded-full border border-border bg-card px-3 py-1 text-xs font-semibold text-slate-700 hover:bg-slate-100"
                >
                  {positionOpenId === site.id ? "Close position" : "Position"}
                </button>
                <button
                  type="button"
                  aria-expanded={open}
                  onClick={() => setLogoOpenId(open ? null : site.id)}
                  className="rounded-full border border-border bg-card px-3 py-1 text-xs font-semibold text-slate-700 hover:bg-slate-100"
                >
                  {open ? "Close ads" : "Ads"}
                </button>
              </div>
              {positionOpenId === site.id ? (
                <div className="mt-2">
                  <PositionEditor key={site.id} siteId={site.id} latitude={site.latitude} longitude={site.longitude} />
                </div>
              ) : null}
              {open ? (
                <div className="mt-2">
                  <MapAdPanel key={site.id} locationId={site.id} />
                </div>
              ) : null}
            </li>
          );
        })}
      </ul>
      {!loading && shown.length === 0 ? <p className="text-sm text-muted">No site matches that search.</p> : null}
    </section>
  );
}

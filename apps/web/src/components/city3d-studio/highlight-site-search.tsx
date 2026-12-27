"use client";

import { useState } from "react";
import { Search, Star } from "lucide-react";
import type { City3dPlace } from "@skyarc/shared";
import type { StudioSite } from "@/lib/city3d-sites";
import { placeFromSite, searchSitesToHighlight } from "@/lib/site-highlights";

interface HighlightSiteSearchProps {
  sites: StudioSite[];
  /** Brand logos by site id, to give a new highlight the site's own logo. */
  logos: Record<string, { logos?: string[] }> | undefined;
  places: readonly City3dPlace[];
  full: boolean;
  loading: boolean;
  onAdd: (place: City3dPlace) => void;
}

/** Type a site's name or junction, then press Highlight to add it to the highlights. */
export function HighlightSiteSearch({ sites, logos, places, full, loading, onAdd }: HighlightSiteSearchProps) {
  const [query, setQuery] = useState("");
  const results = searchSitesToHighlight(sites, query, places);
  const typing = query.trim().length > 0;

  const add = (site: StudioSite) => {
    const place = placeFromSite(site, logos?.[site.id]?.logos?.[0]);
    if (!place) return;
    onAdd(place);
    setQuery("");
  };

  return (
    <div className="space-y-2">
      <label className="relative block">
        <span className="sr-only">Search sites to highlight</span>
        <Search className="pointer-events-none absolute left-2.5 top-2.5 h-4 w-4 text-slate-400" aria-hidden />
        <input
          type="search"
          value={query}
          onChange={(e) => setQuery(e.target.value)}
          placeholder={loading ? "Loading sites…" : "Search a site to highlight"}
          className="w-full rounded-lg border border-border bg-background py-2 pl-8 pr-3 text-sm"
        />
      </label>
      {typing ? (
        <ul aria-label="Matching sites" className="divide-y divide-border overflow-hidden rounded-lg border border-border bg-card">
          {results.map(({ site, added }) => (
            <li key={site.id} className="flex items-center gap-2 px-2.5 py-2">
              <span className="min-w-0 flex-1">
                <span className="block truncate text-sm font-semibold text-slate-900">{site.name}</span>
                <span className="block truncate text-xs text-slate-500">{site.junction || "No junction set"}</span>
              </span>
              <button
                type="button"
                disabled={added || full}
                onClick={() => add(site)}
                className="inline-flex shrink-0 items-center gap-1 rounded-full bg-amber-400 px-3 py-1 text-xs font-bold text-slate-900 disabled:bg-slate-200 disabled:text-slate-500"
              >
                <Star className="h-3.5 w-3.5" aria-hidden /> {added ? "Added" : "Highlight"}
              </button>
            </li>
          ))}
          {!results.length ? <li className="px-2.5 py-3 text-sm text-slate-500">No site matches that search.</li> : null}
        </ul>
      ) : null}
      {full ? <p className="text-xs text-red-600">The list is full. Remove one to add another.</p> : null}
    </div>
  );
}

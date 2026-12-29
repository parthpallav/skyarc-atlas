/** Highlights made from our sites in Customise City 3D. */
import { isLogoDataUrl, type City3dPlace } from "@skyarc/shared";
import { filterSites, type StudioSite } from "./city3d-sites";

const SITE_PLACE_PREFIX = "site-";

/** The id of the highlight made from a site. Always the same for the same site, so it is never added twice. */
export function sitePlaceId(siteId: string): string {
  return `${SITE_PLACE_PREFIX}${siteId.replace(/[^0-9a-zA-Z]/g, "").toLowerCase().slice(0, 32)}`;
}

/** True for a highlight that was made from a site, not typed in as a place. */
export function isSitePlace(place: { id: string }): boolean {
  return place.id.startsWith(SITE_PLACE_PREFIX);
}

/** A highlight for a site: its name, its position and its brand logo (when it fits a badge), with Highlight on. */
export function placeFromSite(
  site: Pick<StudioSite, "id" | "name" | "latitude" | "longitude">,
  logo: string | undefined,
): City3dPlace | null {
  if (typeof site.latitude !== "number" || typeof site.longitude !== "number") return null;
  return {
    id: sitePlaceId(site.id),
    name: site.name,
    nameLocal: null,
    latitude: site.latitude,
    longitude: site.longitude,
    highlight: true,
    logo: isLogoDataUrl(logo) ? logo : null,
  };
}

export interface HighlightSearchResult<T> {
  site: T;
  /** Already in the highlights list. */
  added: boolean;
}

/** Sites matching the search, for adding to the highlights. Sites with no position cannot be shown, so they are left out. */
export function searchSitesToHighlight<T extends StudioSite>(
  sites: readonly T[],
  query: string,
  places: readonly { id: string }[],
  limit = 8,
): HighlightSearchResult<T>[] {
  if (!query.trim()) return [];
  const taken = new Set(places.map((p) => p.id));
  return filterSites(sites, query)
    .filter((s) => typeof s.latitude === "number" && typeof s.longitude === "number")
    .slice(0, limit)
    .map((site) => ({ site, added: taken.has(sitePlaceId(site.id)) }));
}

/** Highlights typed in as places. A highlight made from a site is shown by the site's own pole, not a second board. */
export function placesOnMap<T extends { id: string }>(places: readonly T[]): T[] {
  return places.filter((p) => !isSitePlace(p));
}

/** Marks the sites that stay lit: those with a highlight that is switched on. Does not change the list it is given. */
export function withFeatured<T extends { id: string }>(sites: readonly T[], places: readonly { id: string; highlight: boolean }[]) {
  const lit = new Set(places.filter((p) => p.highlight).map((p) => p.id));
  return sites.map((s) => ({ ...s, featured: lit.has(sitePlaceId(s.id)) }));
}

/** The site a highlight was made from, so Show can fly to it. */
export function siteIdForPlace(placeId: string, sites: readonly { id: string }[]): string | null {
  return sites.find((s) => sitePlaceId(s.id) === placeId)?.id ?? null;
}

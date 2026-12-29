/** Logic for the Sites list on the Customise City 3D page. */
import { resolvePoleKind, type PoleKind } from "./hoarding";

export interface StudioSite {
  id: string;
  name: string;
  latitude?: number | null;
  longitude?: number | null;
  junction?: string | null;
  inventoryTypes?: string[];
  faceCount?: number;
  primaryFace?: { widthFt?: number | null; heightFt?: number | null; slotCapacity?: number | null } | null;
}

export type SiteIcons = Readonly<Record<string, PoleKind>>;

/** Sites whose name or junction contains the search text. A blank search keeps them all. */
export function filterSites<T extends { name: string; junction?: string | null }>(sites: readonly T[], query: string): T[] {
  const q = query.trim().toLowerCase();
  if (!q) return [...sites];
  return sites.filter((s) => s.name.toLowerCase().includes(q) || (s.junction ?? "").toLowerCase().includes(q));
}

/** The marker design a site uses now, and whether an admin chose it. */
export function siteIconState(site: StudioSite, icons: SiteIcons): { kind: PoleKind; manual: boolean } {
  const chosen = icons[site.id];
  return {
    kind: resolvePoleKind(chosen, site.primaryFace?.widthFt, site.primaryFace?.heightFt, site.faceCount),
    manual: Boolean(chosen),
  };
}

/** A new map with one site's choice set, or removed when `kind` is null (back to automatic). */
export function setSiteIcon(icons: SiteIcons, siteId: string, kind: PoleKind | null): Record<string, PoleKind> {
  const { [siteId]: _removed, ...rest } = icons;
  return kind ? { ...rest, [siteId]: kind } : rest;
}

/** The city data, plus about 1 km to the south where we have a site. Other cities would be off the map. */
const RAJKOT_AREA = { south: 22.245, north: 22.345, west: 70.72, east: 70.865 } as const;

export function isInRajkot(latitude: number | null | undefined, longitude: number | null | undefined): boolean {
  if (typeof latitude !== "number" || typeof longitude !== "number") return false;
  return (
    latitude >= RAJKOT_AREA.south && latitude <= RAJKOT_AREA.north && longitude >= RAJKOT_AREA.west && longitude <= RAJKOT_AREA.east
  );
}

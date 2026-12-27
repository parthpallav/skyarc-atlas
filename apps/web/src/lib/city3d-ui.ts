/** Small, testable checks used by the City 3D page. */

/** True when this browser can draw WebGL. The 3D city cannot run without it. */
export function hasWebGl(doc: Pick<Document, "createElement"> = document): boolean {
  try {
    const canvas = doc.createElement("canvas");
    return Boolean(canvas.getContext("webgl2") ?? canvas.getContext("webgl"));
  } catch {
    return false;
  }
}

interface FullscreenElement {
  requestFullscreen?: unknown;
}

/** iPhone Safari has no element full screen, so the button should be hidden there. */
export function canGoFullscreen(
  element: FullscreenElement | null,
  doc: { fullscreenEnabled?: boolean },
): boolean {
  return Boolean(element && typeof element.requestFullscreen === "function" && doc.fullscreenEnabled);
}

/** How many distinct plan sites are not on the Rajkot map. */
export function countPlanSitesOutsideCity(planSiteIds: readonly string[], mappedSiteIds: ReadonlySet<string>): number {
  return new Set(planSiteIds.filter((id) => !mappedSiteIds.has(id))).size;
}

export function outsideCityNote(count: number): string | null {
  if (count <= 0) return null;
  return count === 1
    ? "1 site in this plan is outside Rajkot, so it is not shown on the map."
    : `${count} sites in this plan are outside Rajkot, so they are not shown on the map.`;
}

interface PlanOption {
  name: string;
  createdAt?: string | null;
  siteCount?: number | null;
}

/** "Name · 7 sites · 20 Dec": plans often share a name, so add what differs. */
export function planOptionLabel(plan: PlanOption): string {
  const parts = [plan.name];
  if (typeof plan.siteCount === "number") parts.push(`${plan.siteCount} ${plan.siteCount === 1 ? "site" : "sites"}`);
  const made = plan.createdAt ? new Date(plan.createdAt) : null;
  if (made && !Number.isNaN(made.getTime())) {
    parts.push(made.toLocaleDateString("en-IN", { day: "numeric", month: "short", timeZone: "Asia/Kolkata" }));
  }
  return parts.join(" · ");
}

/**
 * How many faces a site has, for the City 3D marker: two or more get the two-screen pole.
 * A new site has its screens before it has any inventory, so screens count on their own.
 */
export function siteFaceCount(screenCount: number | undefined, inventoryCount: number): number {
  return Math.max(screenCount ?? 0, inventoryCount);
}

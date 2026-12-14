const PREVIEW_LIMIT = 6;

interface PreviewLine {
  inventory: {
    inventoryType?: string | null;
    screen: { location: { id: string; organizationId: string | null } };
  };
}

/** The first few sites of a plan, for picture strips on list cards. */
export function sitePreview(items: readonly PreviewLine[], onlyOwnerId?: string) {
  return items
    .filter((item) => !onlyOwnerId || item.inventory.screen.location.organizationId === onlyOwnerId)
    .slice(0, PREVIEW_LIMIT)
    .map((item) => ({
      id: item.inventory.screen.location.id,
      inventoryType: item.inventory.inventoryType ?? null,
    }));
}

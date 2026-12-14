import { SiteIllustration } from "@/components/site-illustration";

export interface PreviewSite {
  id: string;
  inventoryType?: string | null;
}

/** A row of the plan's hoardings, so a card shows what is being bought. */
export function SiteStrip({ sites, total }: { sites: PreviewSite[]; total: number }) {
  if (sites.length === 0) return null;
  const shown = sites.slice(0, 4);
  const more = total - shown.length;

  return (
    <div className="relative flex h-28 gap-px overflow-hidden bg-[var(--skyarc-night)] sm:h-32">
      {shown.map((site) => (
        <div key={site.id} className="min-w-0 flex-1">
          <SiteIllustration seed={site.id} inventoryType={site.inventoryType} compact />
        </div>
      ))}
      {more > 0 ? (
        <span className="absolute bottom-2 right-2 rounded-full bg-[var(--skyarc-night)] px-2 py-0.5 text-xs font-semibold text-white">
          +{more}
        </span>
      ) : null}
    </div>
  );
}

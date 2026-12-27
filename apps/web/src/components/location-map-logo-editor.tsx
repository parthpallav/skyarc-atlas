"use client";

import { useMemo, useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { MAP_LOGO_MAX_SLOTS } from "@skyarc/shared";
import { createWebApiClient } from "@/lib/api";
import { fileToLogoDataUrl } from "@/lib/city3d-logo";
import { cn } from "@/lib/utils";
import { resolvePoleKind, recommendedArtwork, type ArtworkFit, type PoleKind } from "@/lib/hoarding";
import {
  DEFAULT_SLOT_SECONDS, clearSlot, loopSeconds, resizeSlots, setSlotLogo, setSlotSeconds, slotCells, slotCountFor, toSavePayload, type SlotCell,
} from "@/lib/logo-slots";
import { SlotCellView } from "./location-map-slot-cell";

const HOARDING_LOGO_SIDE = 512;
const HOARDING_LOGO_CHARS = 180_000;
const FIT_CHOICES: [ArtworkFit, string][] = [["fit", "Fit"], ["fill", "Fill"], ["stretch", "Stretch"]];

type SavedLogos = Record<string, { logos: string[]; fit: ArtworkFit; seconds: number[]; slotCount: number | null }>;

interface Change {
  next?: SlotCell[];
  index?: number;
  file?: File;
  nextFit?: ArtworkFit;
}

/**
 * Upload, change and remove the brand logos on a site's hoarding. An LED site has a number of slots,
 * one logo for each, and each slot stays up for its own seconds (10 unless you change it).
 */
export function LocationMapLogoEditor({ locationId, digital, widthFt, heightFt, faces, iconKind, slotHint, compact = false }: {
  locationId: string;
  digital: boolean;
  widthFt?: number | null;
  heightFt?: number | null;
  faces?: number;
  /** Manual marker design, when an admin has picked one. */
  iconKind?: PoleKind;
  /** Slots the site's inventory has, to start the count from. */
  slotHint?: number | null;
  compact?: boolean;
}) {
  const queryClient = useQueryClient();
  const [error, setError] = useState("");
  const [draftCount, setDraftCount] = useState<number | null>(null);
  const query = useQuery({
    queryKey: ["location-map-logos"],
    queryFn: async () => (await createWebApiClient().getLocationMapLogos()).data,
  });
  const saved = query.data?.[locationId];
  const logos = saved?.logos ?? [];
  const fit: ArtworkFit = saved?.fit ?? "fit";
  const size = recommendedArtwork(resolvePoleKind(iconKind, widthFt, heightFt, faces));
  const count = digital ? (draftCount ?? slotCountFor(saved?.slotCount, logos, slotHint)) : 1;
  const cells = useMemo(
    () => slotCells(digital ? logos : logos.slice(0, 1), saved?.seconds ?? [], count),
    [digital, logos, saved?.seconds, count],
  );

  const change = useMutation({
    mutationFn: async ({ next, index, file, nextFit = fit }: Change) => {
      let out = next ?? cells;
      if (file && index !== undefined) out = setSlotLogo(cells, index, await fileToLogoDataUrl(file, HOARDING_LOGO_SIDE, HOARDING_LOGO_CHARS));
      const client = createWebApiClient();
      const payload = toSavePayload(out);
      const slotCount = digital ? out.length : null;
      if (!payload.logos.length) await client.removeLocationMapLogo(locationId);
      else await client.saveLocationMapLogo(locationId, payload.logos, nextFit, digital ? { seconds: payload.seconds, slotCount: out.length } : {});
      return { ...payload, fit: nextFit, slotCount };
    },
    onMutate: () => setError(""),
    onSuccess: async (saved) => {
      // Show what was just saved at once, so the next upload builds on it and not on the copy from before.
      queryClient.setQueryData<SavedLogos>(["location-map-logos"], (old) => {
        const { [locationId]: _gone, ...others } = old ?? {};
        return saved.logos.length ? { ...others, [locationId]: { logos: saved.logos, fit: saved.fit, seconds: saved.seconds, slotCount: saved.slotCount } } : others;
      });
      setDraftCount(null);
      await queryClient.invalidateQueries({ queryKey: ["location-map-logos"] });
    },
    onError: (e) => setError(e instanceof Error ? e.message : "Could not save the logo."),
  });
  const busy = change.isPending || query.isLoading;
  const filled = cells.filter((c) => c.logo);
  const loop = loopSeconds(filled.map((c) => c.seconds));

  function setSlotCount(value: number) {
    const next = resizeSlots(cells, Math.round(value));
    if (!logos.length) setDraftCount(next.length);
    else change.mutate({ next });
  }

  return (
    <section className={cn("card-surface", compact ? "p-3" : "p-5 sm:p-6")}>
      <h2 className={cn("font-semibold text-slate-900", compact && "text-sm")}>Brand logo on the map</h2>
      <p className={cn("mt-1 text-muted", compact ? "text-xs" : "text-sm")}>
        {digital
          ? `LED site: one logo for each slot, ${DEFAULT_SLOT_SECONDS} seconds each unless you change it.`
          : "Shown on this site's hoarding."}{" "}
        Your team only.
      </p>
      {digital ? (
        <label className="mt-3 flex items-center gap-2 text-sm font-semibold text-slate-800">
          Number of slots
          <input
            type="number"
            inputMode="numeric"
            min={1}
            max={MAP_LOGO_MAX_SLOTS}
            value={count}
            disabled={busy}
            aria-label="Number of slots"
            onChange={(e) => e.target.value && setSlotCount(Number(e.target.value))}
            className="w-16 rounded-md border border-border bg-card px-2 py-1 text-center text-sm font-normal text-slate-900"
          />
          <span className="text-xs font-normal text-muted">
            {slotHint ? `Inventory has ${slotHint} per screen. ` : ""}
            {!logos.length && draftCount !== null ? "Saved with the first logo." : ""}
          </span>
        </label>
      ) : null}
      <ul className="mt-3 flex flex-wrap gap-3">
        {cells.map((cell, index) => (
          <SlotCellView
            key={index}
            cell={cell}
            number={index + 1}
            timed={digital}
            busy={busy}
            compact={compact}
            onFile={(file) => change.mutate({ index, file })}
            onRemove={() => change.mutate({ next: clearSlot(cells, index) })}
            onSeconds={(seconds) => change.mutate({ next: setSlotSeconds(cells, index, seconds) })}
          />
        ))}
      </ul>
      {digital && filled.length ? (
        <p className={cn("mt-2 text-muted", compact ? "text-xs" : "text-sm")}>
          {filled.length} of {count} slots have a logo. The loop is <strong className="text-slate-900">{loop} seconds</strong>.
        </p>
      ) : null}
      <p className={cn("mt-2 text-muted", compact ? "text-xs" : "text-sm")}>
        Best size for this board: <strong className="text-slate-900">{size.width} × {size.height} px</strong>.
      </p>
      {logos.length ? (
        <div role="group" aria-label="How the artwork sits on the board" className="mt-2 flex gap-1.5">
          {FIT_CHOICES.map(([value, text]) => (
            <button
              key={value}
              type="button"
              aria-pressed={fit === value}
              disabled={busy}
              onClick={() => change.mutate({ nextFit: value })}
              className={cn(
                "rounded-full border px-3 py-1 text-xs font-semibold",
                fit === value ? "border-primary bg-primary text-primary-foreground" : "border-border bg-card text-slate-600 hover:bg-muted",
              )}
            >
              {text}
            </button>
          ))}
        </div>
      ) : null}
      {error || query.isError ? (
        <p role="alert" className="mt-2 text-sm text-rose-700">{error || "Could not load the logos."}</p>
      ) : null}
    </section>
  );
}

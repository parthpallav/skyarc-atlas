"use client";

import { useState } from "react";
import { useMutation } from "@tanstack/react-query";
import type { MapAdEntry } from "@skyarc/api-client";
import { createWebApiClient } from "@/lib/api";
import { AD_FILE_TYPES, readAdFile } from "@/lib/map-ad-file";
import { replaceArtwork } from "@/lib/replace-artwork";

const field = "mt-0.5 w-full rounded-md border border-border bg-card px-2 py-1 text-xs";

interface MapAdFormProps {
  ad: MapAdEntry;
  onDone: () => void;
  onChanged: () => Promise<unknown>;
  onUndo: (undo: { label: string; run: () => Promise<unknown> }) => void;
}

/** The artwork, dates, name and look of one entry. */
export function MapAdForm({ ad, onDone, onChanged, onUndo }: MapAdFormProps) {
  const [draft, setDraft] = useState({ brandName: ad.brandName, startsOn: ad.startsOn, endsOn: ad.endsOn ?? "", seconds: ad.seconds, fit: ad.fit });
  const set = (change: Partial<typeof draft>) => setDraft((d) => ({ ...d, ...change }));
  const save = useMutation({
    mutationFn: async () => {
      const api = createWebApiClient();
      await api.updateMapAd(ad.id, { ...draft, endsOn: draft.endsOn || null });
      const { brandName, startsOn, endsOn, seconds, fit } = ad;
      onUndo({ label: "that change", run: () => api.updateMapAd(ad.id, { brandName, startsOn, endsOn, seconds, fit }) });
      await onChanged();
      onDone();
    },
  });
  const remove = useMutation({
    mutationFn: async () => {
      const api = createWebApiClient();
      await api.removeMapAd(ad.id);
      onUndo({ label: "removing it", run: () => api.restoreMapAd(ad.id) });
      await onChanged();
      onDone();
    },
  });
  const replace = useMutation({
    mutationFn: async (file: File) => {
      const run = await replaceArtwork(createWebApiClient(), ad, await readAdFile(file));
      onUndo({ label: "the new artwork", run });
      onDone();
    },
    onSettled: onChanged,
  });
  const busy = save.isPending || remove.isPending || replace.isPending;
  const error = (save.error ?? remove.error ?? replace.error) as Error | null;

  return (
    <form className="space-y-2 rounded-lg border border-primary/40 bg-primary/5 p-2" onSubmit={(e) => { e.preventDefault(); save.mutate(); }}>
      {/* eslint-disable-next-line @next/next/no-img-element */}
      <img src={ad.poster} alt={`Current artwork: ${ad.brandName || "ad"}`} className="h-28 w-full rounded-md border border-border bg-white object-contain" />
      <label className="flex cursor-pointer items-center justify-center rounded-md border border-dashed border-primary/60 bg-card px-2 py-1.5 text-xs font-semibold text-primary focus-within:ring-2 focus-within:ring-primary">
        {replace.isPending ? "Uploading…" : "Replace picture or video"}
        <input type="file" accept={AD_FILE_TYPES} disabled={busy} className="sr-only"
          onChange={(e) => { const file = e.target.files?.[0]; e.target.value = ""; if (file) replace.mutate(file); }} />
      </label>
      <label className="block text-[11px] font-semibold text-slate-700">Brand
        <input className={field} maxLength={80} value={draft.brandName} onChange={(e) => set({ brandName: e.target.value })} />
      </label>
      <div className="grid grid-cols-2 gap-2">
        <label className="block text-[11px] font-semibold text-slate-700">Starts
          <input type="date" required className={field} value={draft.startsOn} onChange={(e) => set({ startsOn: e.target.value })} />
        </label>
        <label className="block text-[11px] font-semibold text-slate-700">Ends (empty: no end)
          <input type="date" min={draft.startsOn} className={field} value={draft.endsOn} onChange={(e) => set({ endsOn: e.target.value })} />
        </label>
        <label className="block text-[11px] font-semibold text-slate-700">Seconds
          <input type="number" min={1} max={300} required className={field} value={draft.seconds} onChange={(e) => set({ seconds: Number(e.target.value) })} />
        </label>
        <label className="block text-[11px] font-semibold text-slate-700">Fit
          <select className={field} value={draft.fit} onChange={(e) => set({ fit: e.target.value as MapAdEntry["fit"] })}>
            <option value="fit">Fit</option>
            <option value="fill">Fill</option>
            <option value="stretch">Stretch</option>
          </select>
        </label>
      </div>
      {error ? <p role="alert" className="text-xs text-red-700">{error.message}</p> : null}
      <div className="flex gap-2">
        <button type="submit" disabled={busy} className="rounded-full bg-primary px-3 py-1 text-xs font-semibold text-white">{save.isPending ? "Saving…" : "Save"}</button>
        <button type="button" onClick={onDone} className="rounded-full border border-border px-3 py-1 text-xs font-semibold">Cancel</button>
        <button type="button" onClick={() => remove.mutate()} disabled={busy} className="ml-auto rounded-full px-3 py-1 text-xs font-semibold text-red-700">Remove</button>
      </div>
    </form>
  );
}

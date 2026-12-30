"use client";

/** A site's screens and slots. Drop a file on a slot to put it on the map; click a filled slot to change it. */
import { useState } from "react";
import { DEFAULT_HOARDING_LOGO } from "@/lib/hoarding-icon";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { Plus, Undo2 } from "lucide-react";
import { MAP_LOGO_DEFAULT_SECONDS, MAP_LOGO_MAX_SLOTS, indiaDate, isLiveOn } from "@skyarc/shared";
import type { MapAdEntry } from "@skyarc/api-client";
import { MapAdForm } from "@/components/map-ad-form";
import { SlotDialog } from "@/components/slot-dialog";
import { createWebApiClient } from "@/lib/api";
import { AD_FILE_TYPES, readAdFile } from "@/lib/map-ad-file";
import { cn } from "@/lib/utils";

type Target = { screenId: string; slot: number };
type Undo = { label: string; run: () => Promise<unknown> };

export function MapAdPanel({ locationId, day }: { locationId: string; day?: string }) {
  const queryClient = useQueryClient();
  const [editingId, setEditingId] = useState<string | null>(null);
  const [extraSlots, setExtraSlots] = useState<Record<string, number>>({});
  const [undo, setUndo] = useState<Undo | null>(null);
  const shownDay = day || indiaDate(Date.now());
  const query = useQuery({
    queryKey: ["location-map-ads", locationId],
    queryFn: async () => (await createWebApiClient().getLocationMapAds(locationId)).data,
  });
  const refresh = () =>
    Promise.all([
      queryClient.invalidateQueries({ queryKey: ["location-map-ads", locationId] }),
      queryClient.invalidateQueries({ queryKey: ["map-ads-live"] }),
    ]);

  const add = useMutation({
    mutationFn: async ({ target, file }: { target: Target; file: File }) => {
      const api = createWebApiClient();
      const { poster, media } = await readAdFile(file);
      const { data } = await api.createMapAd({
        ...target, poster, brandName: file.name.replace(/\.[^.]+$/, "").slice(0, 80),
        startsOn: shownDay, endsOn: null, seconds: MAP_LOGO_DEFAULT_SECONDS, fit: "fit",
      });
      if (media) {
        try {
          await api.putMapAdMedia(data.id, media);
        } catch (error) {
          await api.removeMapAd(data.id); // Never leave a still picture pretending to be the video.
          throw error;
        }
      }
      setUndo({ label: "adding it", run: () => api.removeMapAd(data.id) });
    },
    onSettled: refresh,
  });
  const undoing = useMutation({
    mutationFn: async (last: Undo) => { await last.run(); setUndo(null); },
    onSettled: refresh,
  });

  if (query.isLoading) return <p role="status" className="text-xs text-muted">Loading screens…</p>;
  if (query.isError || !query.data) return <p role="alert" className="text-xs text-red-700">{(query.error as Error)?.message ?? "Could not load the screens."}</p>;
  const { screens, ads } = query.data;
  if (!screens.length) return <p className="text-xs text-muted">This site has no screen yet. Add one on the location page first.</p>;
  const editing = ads.find((a) => a.id === editingId);
  const error = (add.error ?? undoing.error) as Error | null;

  return (
    <div className="space-y-3">
      {screens.map((screen) => {
        const mine = ads.filter((a) => a.screenId === screen.screenId);
        const count = Math.min(MAP_LOGO_MAX_SLOTS, Math.max(screen.slotCount, extraSlots[screen.screenId] ?? 0, ...mine.map((a) => a.slot)));
        return (
          <section key={screen.screenId} aria-label={screen.label}>
            <h3 className="text-xs font-bold text-slate-900">{screen.label}</h3>
            <ul className="mt-1 grid grid-cols-3 gap-1.5">
              {Array.from({ length: count }, (_, i) => i + 1).map((slot) => {
                const inSlot = mine.filter((a) => a.slot === slot);
                const live = inSlot.find((a) => isLiveOn(a, shownDay));
                const later = inSlot.filter((a) => a.startsOn > shownDay);
                return (
                  <li key={slot} className="space-y-0.5">
                    <Slot
                      label={`${screen.label} slot ${slot}`} number={slot} ad={live} busy={add.isPending}
                      onFile={(file) => add.mutate({ target: { screenId: screen.screenId, slot }, file })}
                      onEdit={() => setEditingId(live!.id)}
                    />
                    {later.map((a) => (
                      <button key={a.id} type="button" onClick={() => setEditingId(a.id)} className="block w-full truncate text-left text-[10px] text-muted underline">
                        {a.brandName || "Ad"} from {a.startsOn}
                      </button>
                    ))}
                  </li>
                );
              })}
            </ul>
            {count < MAP_LOGO_MAX_SLOTS ? (
              <button type="button" onClick={() => setExtraSlots((e) => ({ ...e, [screen.screenId]: count + 1 }))} className="mt-1 text-[11px] font-semibold text-primary">
                Add a slot
              </button>
            ) : null}
          </section>
        );
      })}
      {add.isPending ? <p role="status" className="text-xs text-muted">Saving…</p> : null}
      {error ? <p role="alert" className="text-xs text-red-700">{error.message}</p> : null}
      {undo ? (
        <button type="button" onClick={() => undoing.mutate(undo)} disabled={undoing.isPending} className="inline-flex items-center gap-1 rounded-full border border-border bg-card px-3 py-1 text-xs font-semibold text-slate-700">
          <Undo2 className="h-3.5 w-3.5" aria-hidden /> Undo {undo.label}
        </button>
      ) : null}
      {editing ? (
        <SlotDialog title={`${screens.find((s) => s.screenId === editing.screenId)?.label ?? "Screen"}, slot ${editing.slot}`} onClose={() => setEditingId(null)}>
          <MapAdForm key={editing.id} ad={editing} onDone={() => setEditingId(null)} onUndo={setUndo} onChanged={refresh} />
        </SlotDialog>
      ) : null}
    </div>
  );
}

function Slot({ label, number, ad, busy, onFile, onEdit }: { label: string; number: number; ad?: MapAdEntry; busy: boolean; onFile: (file: File) => void; onEdit: () => void }) {
  const [over, setOver] = useState(false);
  const box = cn("relative grid aspect-video w-full place-items-center overflow-hidden rounded-md border bg-white", over ? "border-primary bg-primary/10" : "border-slate-300");
  if (ad) {
    return (
      <button type="button" onClick={onEdit} aria-label={`Change ${label}: ${ad.brandName || "ad"}`} className={box}>
        {/* eslint-disable-next-line @next/next/no-img-element */}
        <img src={ad.poster} alt="" className="max-h-full max-w-full object-contain" />
        {ad.mediaType ? <span className="absolute bottom-0 right-0 bg-slate-900/80 px-1 text-[9px] font-bold text-white">{ad.mediaType === "image/gif" ? "GIF" : "VIDEO"}</span> : null}
      </button>
    );
  }
  return (
    <label
      className={cn(box, "cursor-pointer border-dashed")}
      onDragOver={(e) => { e.preventDefault(); setOver(true); }}
      onDragLeave={() => setOver(false)}
      onDrop={(e) => { e.preventDefault(); setOver(false); const file = e.dataTransfer.files[0]; if (file && !busy) onFile(file); }}
    >
      {/* eslint-disable-next-line @next/next/no-img-element */}
      <img src={DEFAULT_HOARDING_LOGO} alt="" className="absolute inset-0 m-auto max-h-[70%] max-w-[70%] object-contain opacity-30" />
      <span className="absolute bottom-0 left-0 flex items-center gap-0.5 px-1 text-[11px] text-slate-500"><Plus className="h-3.5 w-3.5" aria-hidden />{number}</span>
      <input type="file" accept={AD_FILE_TYPES} disabled={busy} aria-label={`Add to ${label}`} className="sr-only"
        onChange={(e) => { const file = e.target.files?.[0]; e.target.value = ""; if (file) onFile(file); }} />
    </label>
  );
}

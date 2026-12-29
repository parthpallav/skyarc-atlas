"use client";

/** A site's coordinates: type or paste them, or take them from this device's GPS. */
import { useEffect, useRef, useState } from "react";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import { LocateFixed } from "lucide-react";
import { createWebApiClient } from "@/lib/api";
import { isInRajkot } from "@/lib/city3d-sites";
import { GPS_WARN_M, parseCoordinates, watchPosition, type Fix, type Position } from "@/lib/coordinates";

const asText = (p: Partial<Position> | null | undefined) =>
  typeof p?.latitude === "number" && typeof p.longitude === "number" ? `${p.latitude}, ${p.longitude}` : "";

export function PositionEditor({ siteId, latitude, longitude }: { siteId: string; latitude?: number | null; longitude?: number | null }) {
  const queryClient = useQueryClient();
  const saved = typeof latitude === "number" && typeof longitude === "number" ? { latitude, longitude } : null;
  const [text, setText] = useState(asText(saved));
  const [fix, setFix] = useState<Fix | null>(null);
  const [locating, setLocating] = useState(false);
  const [gpsError, setGpsError] = useState("");
  const [previous, setPrevious] = useState<Position | null>(null);
  const stop = useRef<() => void>(() => {});
  useEffect(() => () => stop.current(), []);

  const next = parseCoordinates(text);
  const fromGps = fix && text === asText(fix) ? fix : null;
  const save = useMutation({
    mutationFn: async ({ to }: { to: Position; from: Position | null }) => {
      const gps = fromGps && to.latitude === fromGps.latitude ? { accuracyM: fromGps.accuracyM, capturedAt: new Date().toISOString() } : {};
      await createWebApiClient().updateLocation(siteId, { latitude: to.latitude, longitude: to.longitude, ...gps });
    },
    onSuccess: async (_data, { to, from }) => {
      setPrevious(from);
      setText(asText(to));
      await queryClient.invalidateQueries({ queryKey: ["locations-map"] });
    },
  });

  function locate() {
    stop.current();
    setGpsError("");
    setFix(null);
    setLocating(true);
    stop.current = watchPosition(
      (best) => { setFix(best); setText(asText(best)); },
      () => setLocating(false),
      (message) => { setGpsError(message); setLocating(false); },
    );
  }

  return (
    <form className="space-y-1.5" onSubmit={(e) => { e.preventDefault(); if (next) save.mutate({ to: next, from: saved }); }}>
      <label className="block text-[11px] font-semibold text-slate-700">
        Latitude, longitude (or paste a Google Maps link)
        <input value={text} onChange={(e) => { stop.current(); setLocating(false); setText(e.target.value); }}
          className="mt-0.5 w-full rounded-md border border-border bg-card px-2 py-1 text-xs" />
      </label>
      <div className="flex flex-wrap items-center gap-2">
        <button type="button" onClick={locate} disabled={locating} className="inline-flex items-center gap-1 rounded-full border border-border px-3 py-1 text-xs font-semibold">
          <LocateFixed className="h-3.5 w-3.5" aria-hidden /> {locating ? "Finding you…" : "Use my location"}
        </button>
        <button type="submit" disabled={!next || text === asText(saved) || save.isPending} className="rounded-full bg-primary px-3 py-1 text-xs font-semibold text-white disabled:opacity-50">
          {save.isPending ? "Saving…" : "Save position"}
        </button>
        {previous ? (
          <button type="button" onClick={() => save.mutate({ to: previous, from: null })} className="text-xs font-semibold text-primary underline">Undo</button>
        ) : null}
      </div>
      {fromGps ? (
        <p role="status" className={fromGps.accuracyM > GPS_WARN_M ? "text-[11px] font-semibold text-amber-700" : "text-[11px] text-muted"}>
          Accurate to about {fromGps.accuracyM} m.{fromGps.accuracyM > GPS_WARN_M ? " That is rough; check it on the map or use a phone at the site." : " Press Save if you are at the site."}
        </p>
      ) : null}
      {text && !next ? <p role="alert" className="text-[11px] text-red-700">Enter two numbers, like 22.29345, 70.80012. Short goo.gl links do not hold them.</p> : null}
      {next && !isInRajkot(next.latitude, next.longitude) ? <p role="alert" className="text-[11px] font-semibold text-amber-700">This is outside Rajkot, so the site will not show on the 3D map.</p> : null}
      {gpsError ? <p role="alert" className="text-[11px] text-red-700">{gpsError}</p> : null}
      {save.error ? <p role="alert" className="text-[11px] text-red-700">{(save.error as Error).message}</p> : null}
    </form>
  );
}

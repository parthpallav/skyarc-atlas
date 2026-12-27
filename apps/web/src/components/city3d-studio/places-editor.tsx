"use client";

import { useEffect, useRef, useState } from "react";
import { ImagePlus, MapPin, Star, Trash2 } from "lucide-react";
import { CITY3D_MAX_PLACES, type City3dPlace } from "@skyarc/shared";
import { fileToLogoDataUrl, slugifyPlaceId } from "@/lib/city3d-logo";
import type { StudioSite } from "@/lib/city3d-sites";
import { isSitePlace } from "@/lib/site-highlights";
import { HighlightSiteSearch } from "@/components/city3d-studio/highlight-site-search";
import { cn } from "@/lib/utils";
// Sights list from the 3D engine, used as quick suggestions.
import { SIGHTS } from "@/features/city3d/sights.js";

interface Suggestion {
  name: string;
  latitude: number;
  longitude: number;
}
interface PlacesEditorProps {
  places: City3dPlace[];
  sites: StudioSite[];
  siteLogos: Record<string, { logos?: string[] }> | undefined;
  sitesLoading?: boolean;
  activeId: string | null;
  onChange: (next: City3dPlace[]) => void;
  onFocus: (id: string) => void;
}

const CITY_CENTRE = { latitude: 22.2984, longitude: 70.7964 };

function useSuggestions(): Suggestion[] {
  const [junctions, setJunctions] = useState<Suggestion[]>([]);
  useEffect(() => {
    let cancelled = false;
    fetch("/city3d/rajkot-junctions.json")
      .then((r) => (r.ok ? r.json() : null))
      .then((fc) => {
        if (cancelled || !fc?.features) return;
        const list: Suggestion[] = fc.features
          .filter((f: { properties: { k: string; main?: number } }) => f.properties.k === "junction" && f.properties.main === 1)
          .map((f: { properties: { n: string }; geometry: { coordinates: [number, number] } }) => ({
            name: f.properties.n,
            longitude: f.geometry.coordinates[0],
            latitude: f.geometry.coordinates[1],
          }));
        setJunctions(list);
      })
      .catch(() => undefined);
    return () => {
      cancelled = true;
    };
  }, []);
  const sights: Suggestion[] = (SIGHTS as { name: string; lat: number; lon: number }[]).map((s) => ({ name: s.name, latitude: s.lat, longitude: s.lon }));
  return [...sights, ...junctions];
}

export function PlacesEditor({ places, sites, siteLogos, sitesLoading = false, activeId, onChange, onFocus }: PlacesEditorProps) {
  const suggestions = useSuggestions();
  const [draftName, setDraftName] = useState("");
  const [customOpen, setCustomOpen] = useState(false);
  const [error, setError] = useState("");
  const full = places.length >= CITY3D_MAX_PLACES;

  const update = (id: string, patch: Partial<City3dPlace>) =>
    onChange(places.map((p) => (p.id === id ? { ...p, ...patch } : p)));

  const add = () => {
    const name = draftName.trim();
    if (!name || full) return;
    const match = suggestions.find((s) => s.name.toLowerCase() === name.toLowerCase());
    const place: City3dPlace = {
      id: slugifyPlaceId(name, places.map((p) => p.id)),
      name,
      nameLocal: null,
      latitude: match?.latitude ?? CITY_CENTRE.latitude,
      longitude: match?.longitude ?? CITY_CENTRE.longitude,
      highlight: false,
      logo: null,
    };
    onChange([...places, place]);
    setDraftName("");
    setError("");
    onFocus(place.id);
  };

  return (
    <section aria-labelledby="places-heading" className="space-y-3">
      <h2 id="places-heading" className="text-sm font-bold text-foreground">
        Highlights <span className="font-medium text-slate-500">({places.length}/{CITY3D_MAX_PLACES})</span>
      </h2>
      <p className="text-xs text-slate-500">
        Search one of your sites and press <b>Highlight</b>. A highlighted site gets a tall beam and its brand logo badge on the map.
      </p>

      <HighlightSiteSearch
        sites={sites}
        logos={siteLogos}
        places={places}
        full={full}
        loading={sitesLoading}
        onAdd={(place) => {
          onChange([...places, place]);
          onFocus(place.id);
          setError("");
        }}
      />

      <button type="button" aria-expanded={customOpen} onClick={() => setCustomOpen((o) => !o)} className="text-xs font-semibold text-primary hover:underline">
        {customOpen ? "Hide the place form" : "Add a place that is not a site"}
      </button>

      {customOpen ? <div className="flex gap-2">
        <input
          list="city3d-suggestions"
          value={draftName}
          onChange={(e) => setDraftName(e.target.value)}
          onKeyDown={(e) => e.key === "Enter" && add()}
          placeholder="Search a known place or type a new name"
          aria-label="New place name"
          className="min-w-0 flex-1 rounded-lg border border-border bg-background px-2.5 py-2 text-sm"
        />
        <datalist id="city3d-suggestions">
          {suggestions.map((s, i) => (
            <option key={`${s.name}-${i}`} value={s.name} />
          ))}
        </datalist>
        <button
          type="button"
          onClick={add}
          disabled={!draftName.trim() || full}
          className="rounded-lg bg-primary px-3 py-2 text-sm font-semibold text-primary-foreground disabled:opacity-50"
        >
          Add
        </button>
      </div> : null}

      <ul className="space-y-2">
        {places.map((p) => (
          <PlaceRow
            key={p.id}
            place={p}
            active={p.id === activeId}
            onFocus={() => onFocus(p.id)}
            onChange={(patch) => update(p.id, patch)}
            onRemove={() => onChange(places.filter((x) => x.id !== p.id))}
            onError={setError}
          />
        ))}
        {!places.length ? <li className="rounded-lg border border-dashed border-border px-3 py-4 text-center text-sm text-slate-500">No highlights yet. Search a site above and press Highlight.</li> : null}
      </ul>
      {error ? <p role="alert" className="text-sm text-red-600">{error}</p> : null}
    </section>
  );
}

function PlaceRow({
  place,
  active,
  onFocus,
  onChange,
  onRemove,
  onError,
}: {
  place: City3dPlace;
  active: boolean;
  onFocus: () => void;
  onChange: (patch: Partial<City3dPlace>) => void;
  onRemove: () => void;
  onError: (message: string) => void;
}) {
  const fileRef = useRef<HTMLInputElement>(null);
  const pickLogo = async (file: File | undefined) => {
    if (!file) return;
    try {
      onChange({ logo: await fileToLogoDataUrl(file) });
      onError("");
    } catch (e) {
      onError(e instanceof Error ? e.message : "Could not read that image.");
    }
  };
  const num = (v: string, fallback: number) => (Number.isFinite(Number(v)) && v.trim() !== "" ? Number(v) : fallback);
  // A highlight made from a site follows that site, so its name and position are not edited here.
  const fromSite = isSitePlace(place);

  return (
    <li className={cn("rounded-xl border p-2.5", active ? "border-primary bg-primary/5" : "border-border")}>
      <div className="flex items-center gap-2">
        <button
          type="button"
          onClick={() => fileRef.current?.click()}
          aria-label={place.logo ? `Change logo for ${place.name}` : `Upload logo for ${place.name}`}
          className="grid h-11 w-11 shrink-0 place-items-center overflow-hidden rounded-full border border-dashed border-border bg-white text-slate-400 hover:border-primary"
        >
          {place.logo ? (
            // eslint-disable-next-line @next/next/no-img-element
            <img src={place.logo} alt="" className="h-full w-full object-contain p-1" />
          ) : (
            <ImagePlus className="h-5 w-5" aria-hidden />
          )}
        </button>
        <input ref={fileRef} type="file" accept="image/png,image/jpeg,image/webp" className="hidden" onChange={(e) => { void pickLogo(e.target.files?.[0]); e.target.value = ""; }} />
        {fromSite ? (
          <div className="min-w-0 flex-1">
            <span className="block truncate text-sm font-semibold text-slate-900">{place.name}</span>
            <span className="mt-0.5 inline-block rounded-full bg-violet-100 px-2 py-0.5 text-[11px] font-bold text-violet-800">Our site</span>
          </div>
        ) : (
        <div className="min-w-0 flex-1 space-y-1">
          <input value={place.name} onChange={(e) => onChange({ name: e.target.value })} aria-label="Place name" className="w-full rounded-md border border-border bg-background px-2 py-1 text-sm font-semibold" />
          <input value={place.nameLocal ?? ""} onChange={(e) => onChange({ nameLocal: e.target.value || null })} placeholder="Second name, e.g. in Gujarati" aria-label="Second name" className="w-full rounded-md border border-border bg-background px-2 py-1 text-xs" />
        </div>
        )}
      </div>
      {fromSite ? null : <div className="mt-2 grid grid-cols-2 gap-2">
        <label className="text-xs text-slate-500">
          Latitude
          <input inputMode="decimal" defaultValue={place.latitude} key={`lat-${place.latitude}`} onBlur={(e) => onChange({ latitude: Math.max(-90, Math.min(90, num(e.target.value, place.latitude))) })} className="mt-0.5 w-full rounded-md border border-border bg-background px-2 py-1 text-sm text-foreground" />
        </label>
        <label className="text-xs text-slate-500">
          Longitude
          <input inputMode="decimal" defaultValue={place.longitude} key={`lng-${place.longitude}`} onBlur={(e) => onChange({ longitude: Math.max(-180, Math.min(180, num(e.target.value, place.longitude))) })} className="mt-0.5 w-full rounded-md border border-border bg-background px-2 py-1 text-sm text-foreground" />
        </label>
      </div>}
      <div className="mt-2 flex items-center justify-between gap-2">
        <button type="button" role="switch" aria-checked={place.highlight} onClick={() => onChange({ highlight: !place.highlight })} className={cn("inline-flex items-center gap-1.5 rounded-full px-2.5 py-1 text-xs font-semibold", place.highlight ? "bg-amber-400 text-slate-900" : "bg-muted text-slate-600")}>
          <Star className="h-3.5 w-3.5" aria-hidden /> Highlight
        </button>
        <div className="flex items-center gap-1">
          {place.logo ? (
            <button type="button" onClick={() => onChange({ logo: null })} className="rounded-md px-2 py-1 text-xs text-slate-500 hover:bg-muted">Remove logo</button>
          ) : null}
          <button type="button" onClick={onFocus} className="inline-flex items-center gap-1 rounded-md px-2 py-1 text-xs font-medium text-primary hover:bg-muted"><MapPin className="h-3.5 w-3.5" aria-hidden /> Show</button>
          <button type="button" onClick={onRemove} aria-label={`Delete ${place.name}`} className="rounded-md p-1.5 text-red-600 hover:bg-red-50"><Trash2 className="h-4 w-4" aria-hidden /></button>
        </div>
      </div>
    </li>
  );
}

"use client";

import { useEffect, useRef, useState } from "react";
import maplibregl from "maplibre-gl";
import "maplibre-gl/dist/maplibre-gl.css";
import { atlasStreetMapStyle } from "@/lib/map-style";
import { cn } from "@/lib/utils";

export interface CitySite {
  id: string;
  name: string;
  latitude: number;
  longitude: number;
}

export const CITY_3D_START = { center: [70.7964, 22.2984] as [number, number], zoom: 14.2, pitch: 58, bearing: -18 };
const BUILDINGS_URL = "/city3d/rajkot-buildings.json";

/**
 * Rajkot in 3D: every building raised to its estimated height, with our sites on top.
 * Taller buildings are deeper violet. Pale ones have no known height and use a 2-floor
 * default. Height colours are a ramp, not a legend of exact values.
 */
export function City3dMap({
  sites,
  focusId,
  onSelect,
  onReady,
  className,
}: {
  sites: CitySite[];
  focusId?: string | null;
  onSelect?: (id: string) => void;
  onReady?: () => void;
  className?: string;
}) {
  const container = useRef<HTMLDivElement>(null);
  const mapRef = useRef<maplibregl.Map | null>(null);
  const markers = useRef(new Map<string, HTMLButtonElement>());
  const select = useRef(onSelect);
  select.current = onSelect;
  const ready = useRef(onReady);
  ready.current = onReady;
  const [loaded, setLoaded] = useState(false);

  useEffect(() => {
    if (!container.current) return;
    // ?at=lat,lng opens the map on that spot, so a view can be shared as a link.
    const at = new URLSearchParams(window.location.search).get("at")?.split(",").map(Number);
    const start =
      at && at.length === 2 && at.every(Number.isFinite) && Math.abs(at[0]) <= 90 && Math.abs(at[1]) <= 180
        ? { ...CITY_3D_START, center: [at[1], at[0]] as [number, number], zoom: 17 }
        : CITY_3D_START;
    const map = new maplibregl.Map({
      container: container.current,
      style: atlasStreetMapStyle,
      ...start,
      maxPitch: 75,
      attributionControl: false,
    });
    map.addControl(new maplibregl.AttributionControl({ compact: true }));
    map.addControl(new maplibregl.NavigationControl({ visualizePitch: true }), "top-right");
    const observer = new ResizeObserver(() => map.resize());
    observer.observe(container.current);
    mapRef.current = map;

    map.on("load", () => {
      map.setPaintProperty("osm-tiles", "raster-saturation", -0.85);
      map.setPaintProperty("osm-tiles", "raster-brightness-max", 0.78);
      map.addSource("buildings", { type: "geojson", data: BUILDINGS_URL, tolerance: 0.6 });
      map.addLayer({
        id: "buildings-3d",
        type: "fill-extrusion",
        source: "buildings",
        minzoom: 13,
        paint: {
          "fill-extrusion-height": ["get", "h"],
          "fill-extrusion-base": 0,
          "fill-extrusion-opacity": 0.92,
          "fill-extrusion-vertical-gradient": true,
          "fill-extrusion-color": [
            "case",
            ["==", ["get", "k"], 0],
            "#d9d5e3",
            ["interpolate", ["linear"], ["get", "h"], 3, "#cdbdf2", 12, "#a58be0", 30, "#7a55cf", 70, "#4a2a9c"],
          ],
        },
      });
      map.on("sourcedata", (event) => {
        if (event.sourceId === "buildings" && map.isSourceLoaded("buildings")) {
          setLoaded(true);
          ready.current?.();
        }
      });
    });

    return () => {
      observer.disconnect();
      markers.current.clear();
      map.remove();
      mapRef.current = null;
    };
  }, []);

  // One amber pin per site; the focused site is larger.
  const key = sites.map((s) => `${s.id}:${s.latitude}:${s.longitude}`).join("|");
  useEffect(() => {
    const map = mapRef.current;
    if (!map) return;
    const created: maplibregl.Marker[] = [];
    markers.current.clear();
    for (const site of sites) {
      const el = document.createElement("button");
      el.type = "button";
      el.title = site.name;
      el.setAttribute("aria-label", site.name);
      el.className = "city3d-pin";
      el.addEventListener("click", () => select.current?.(site.id));
      markers.current.set(site.id, el);
      created.push(new maplibregl.Marker({ element: el, anchor: "bottom" }).setLngLat([site.longitude, site.latitude]).addTo(map));
    }
    return () => created.forEach((m) => m.remove());
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [key]);

  useEffect(() => {
    markers.current.forEach((el, id) => el.classList.toggle("is-focus", id === focusId));
    const site = sites.find((s) => s.id === focusId);
    if (site && mapRef.current) {
      mapRef.current.flyTo({ center: [site.longitude, site.latitude], zoom: 17.2, pitch: 62, duration: 1800, essential: true });
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [focusId]);

  return (
    <div className={cn("relative overflow-hidden rounded-2xl bg-[#17102b]", className)}>
      {/* MapLibre makes its container position:relative, so size it with a wrapper */}
      <div className="absolute inset-0">
        <div ref={container} className="h-full w-full" />
      </div>
      {!loaded ? (
        <div className="pointer-events-none absolute inset-0 grid place-items-center bg-[#17102b]/70 text-sm font-medium text-white" role="status">
          Raising 115,000 buildings…
        </div>
      ) : null}
    </div>
  );
}

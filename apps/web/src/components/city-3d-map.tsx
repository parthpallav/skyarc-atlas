"use client";

import { useEffect, useRef, useState } from "react";
import maplibregl from "maplibre-gl";
import "maplibre-gl/dist/maplibre-gl.css";
import type { ExpressionSpecification, StyleSpecification } from "maplibre-gl";
import { cn } from "@/lib/utils";
import { POLES, markerCanvas, markerHeight, resolvePoleKind, type PoleKind } from "@/lib/hoarding";
import { createIconCanvas, loadParts, paintHoarding } from "@/lib/hoarding-icon";
import { slotAt } from "@/lib/logo-slots";

export interface CitySite {
  id: string;
  name: string;
  latitude: number;
  longitude: number;
  logos?: string[];
  /** Seconds each of those logos stays up, in the same order. */
  logoSeconds?: number[];
  /** Manual marker design chosen by an admin. Missing means automatic. */
  iconKind?: PoleKind;
  logoFit?: "fit" | "fill" | "stretch";
  widthFt?: number | null;
  faces?: number;
  heightFt?: number | null;
}

export const CITY_3D_START = { center: [70.7964, 22.2984] as [number, number], zoom: 14.2, pitch: 58, bearing: -18 };
const BUILDINGS_URL = "/city3d/rajkot-buildings.json";
const LAYOUT_URL = "/city3d/rajkot-layout.json";
const JUNCTIONS_URL = "/city3d/rajkot-junctions.json";

export interface CityLayers {
  signals: boolean;
  junctions: boolean;
  flyovers: boolean;
}
export const DEFAULT_CITY_LAYERS: CityLayers = { signals: true, junctions: true, flyovers: true };

// Which map layers belong to each toggle.
const LAYER_IDS: Record<keyof CityLayers, string[]> = {
  signals: ["signals"],
  junctions: ["junction-rings", "junction-names"],
  flyovers: ["flyover-names"],
};
const LABEL_FONT = ["Open Sans Regular", "Arial Unicode MS Regular"];

// A flat ground. Roads, water, parks and buildings all come from the same Rajkot data,
// so they line up with each other.
const GROUND_STYLE: StyleSpecification = {
  version: 8,
  glyphs: "https://demotiles.maplibre.org/font/{fontstack}/{range}.pbf",
  sources: {},
  layers: [{ id: "ground", type: "background", paint: { "background-color": "#e6e0d3" } }],
};

/**
 * Road width in metres to pixels: about 72,430 / 2^zoom metres per pixel at Rajkot's latitude.
 * The zoomed-out end has a floor, so small streets stay visible instead of vanishing.
 */
const roadPx = (extraMetres = 0, floorPx = 1.3): ExpressionSpecification => [
  "interpolate", ["exponential", 2], ["zoom"],
  10, ["max", floorPx, ["*", ["+", ["get", "w"], extraMetres], 0.01414]],
  20, ["*", ["+", ["get", "w"], extraMetres], 14.48],
];

const MAJOR_TYPES = ["trunk", "trunk_link", "primary", "primary_link", "secondary", "secondary_link", "tertiary", "tertiary_link"];
// Dark asphalt, with a paved footpath either side of the main roads.
const ASPHALT_MAJOR = "#45474c";
const ASPHALT_MINOR = "#5d5f66";
const FOOTPATH = "#b9b2a6";

const ROAD_COLOR: ExpressionSpecification = ["match", ["get", "t"], MAJOR_TYPES, ASPHALT_MAJOR, ASPHALT_MINOR];

/** Pole height in pixels at this zoom: real size against the roads. */
function sizeMarkers(map: maplibregl.Map) {
  const metresPerPixel = (78_271.5 * Math.cos((map.getCenter().lat * Math.PI) / 180)) / 2 ** map.getZoom();
  map.getContainer().querySelectorAll<HTMLCanvasElement>(".city-hoarding canvas").forEach((canvas) => {
    const height = markerHeight(metresPerPixel, Number(canvas.dataset.metres), map.getContainer().clientHeight);
    canvas.style.height = `${height}px`;
    canvas.style.width = `${Math.round(height * Number(canvas.dataset.ratio))}px`;
  });
}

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
  layers = DEFAULT_CITY_LAYERS,
  className,
}: {
  sites: CitySite[];
  focusId?: string | null;
  onSelect?: (id: string) => void;
  onReady?: () => void;
  layers?: CityLayers;
  className?: string;
}) {
  const container = useRef<HTMLDivElement>(null);
  const mapRef = useRef<maplibregl.Map | null>(null);
  const markers = useRef(new Map<string, HTMLButtonElement>());
  const select = useRef(onSelect);
  const focused = useRef(focusId);
  focused.current = focusId;
  const repaint = useRef(new Map<string, () => void>());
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
      style: GROUND_STYLE,
      ...start,
      maxPitch: 75,
      attributionControl: false,
    });
    map.addControl(new maplibregl.AttributionControl({ compact: true }));
    map.addControl(new maplibregl.NavigationControl({ visualizePitch: true }), "top-right");
    const observer = new ResizeObserver(() => map.resize());
    observer.observe(container.current);
    mapRef.current = map;
    map.on("zoom", () => sizeMarkers(map));

    map.on("load", () => {
      map.addSource("layout", { type: "geojson", data: LAYOUT_URL, tolerance: 0.4 });
      const only = (layer: string): ExpressionSpecification => ["==", ["get", "layer"], layer];
      const road = (bridge: 0 | 1): ExpressionSpecification => ["all", only("road"), ["==", ["get", "b"], bridge]];
      map.addLayer({ id: "parks", type: "fill", source: "layout", filter: only("park"), paint: { "fill-color": "#cfe3bd" } });
      map.addLayer({ id: "water", type: "fill", source: "layout", filter: only("water"), paint: { "fill-color": "#a9cde8" } });
      map.addLayer({ id: "rivers", type: "line", source: "layout", filter: only("river"), paint: { "line-color": "#a9cde8", "line-width": roadPx(6) } });
      map.addLayer({ id: "rails", type: "line", source: "layout", filter: only("rail"), paint: { "line-color": "#9c978c", "line-width": 1.4, "line-dasharray": [3, 2] } });
      const major: ExpressionSpecification = ["in", ["get", "t"], ["literal", MAJOR_TYPES]];
      // Paved footpath under the main roads (not under flyovers).
      map.addLayer({ id: "footpaths", type: "line", source: "layout", filter: ["all", road(0), major], layout: { "line-cap": "butt", "line-join": "round" }, paint: { "line-color": FOOTPATH, "line-width": roadPx(5, 0) } });
      for (const [bridge, edge] of [[0, "#2b2c31"], [1, "#1f2025"]] as const) {
        const f = road(bridge);
        map.addLayer({ id: `road-casing-${bridge}`, type: "line", source: "layout", filter: f, layout: { "line-cap": "round", "line-join": "round" }, paint: { "line-color": edge, "line-width": roadPx(1.2, 2) } });
        map.addLayer({ id: `road-${bridge}`, type: "line", source: "layout", filter: f, layout: { "line-cap": "round", "line-join": "round" }, paint: { "line-color": ROAD_COLOR, "line-width": roadPx() } });
      }
      // Lane dashes on roads wide enough for two lanes.
      map.addLayer({
        id: "lane-dashes", type: "line", source: "layout", minzoom: 15.5,
        filter: ["all", only("road"), major, [">=", ["get", "w"], 8]],
        layout: { "line-cap": "butt" },
        paint: { "line-color": "#f1efe8", "line-width": ["interpolate", ["linear"], ["zoom"], 15.5, 0.4, 18, 1.4, 20, 3], "line-dasharray": [4, 4] },
      });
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
      map.addLayer({
        id: "road-names",
        type: "symbol",
        source: "layout",
        minzoom: 14.5,
        filter: ["all", only("road"), ["has", "n"], ["in", ["get", "t"], ["literal", ["trunk", "primary", "secondary"]]]],
        layout: { "symbol-placement": "line", "text-field": ["get", "n"], "text-size": 12, "text-font": ["Open Sans Regular", "Arial Unicode MS Regular"], "text-letter-spacing": 0.02 },
        paint: { "text-color": "#ffffff", "text-halo-color": "#3a3450", "text-halo-width": 1.6 },
      });
      // Junctions: signals as small red lights, named chowks as rings, flyovers as amber labels.
      map.addSource("junctions", { type: "geojson", data: JUNCTIONS_URL });
      const kind = (k: string): ExpressionSpecification => ["==", ["get", "k"], k];
      map.addLayer({
        id: "signals", type: "circle", source: "junctions", minzoom: 14.5, filter: kind("signal"),
        paint: {
          "circle-radius": ["interpolate", ["linear"], ["zoom"], 14.5, 2.5, 18, 6],
          "circle-color": "#e5484d", "circle-stroke-color": "#ffffff", "circle-stroke-width": 1.5,
        },
      });
      map.addLayer({
        id: "junction-rings", type: "circle", source: "junctions", minzoom: 13, filter: kind("junction"),
        paint: {
          // Junctions on main roads are bigger and appear first; side-street ones appear when zoomed in.
          "circle-radius": ["interpolate", ["linear"], ["zoom"], 13, ["case", ["==", ["get", "main"], 1], 4, 0], 16, ["case", ["==", ["get", "main"], 1], 7, 4], 18, ["case", ["==", ["get", "main"], 1], 11, 7]],
          "circle-color": "#ffffff", "circle-stroke-color": "#4a2a9c", "circle-stroke-width": 3,
        },
      });
      map.addLayer({
        id: "junction-names", type: "symbol", source: "junctions", minzoom: 13.5, filter: kind("junction"),
        layout: { "text-field": ["get", "n"], "text-size": ["case", ["==", ["get", "main"], 1], 14, 11], "symbol-sort-key": ["case", ["==", ["get", "main"], 1], 0, 1], "text-font": LABEL_FONT, "text-offset": [0, 1.3], "text-anchor": "top", "text-optional": true },
        paint: { "text-color": "#2a1a63", "text-halo-color": "#ffffff", "text-halo-width": 2 },
      });
      map.addLayer({
        id: "flyover-names", type: "symbol", source: "junctions", minzoom: 14, filter: kind("flyover"),
        layout: { "text-field": ["concat", "▲ ", ["get", "n"]], "text-size": 12, "text-font": LABEL_FONT, "text-optional": true, "text-allow-overlap": false },
        paint: { "text-color": "#1f1b2e", "text-halo-color": "#ffb020", "text-halo-width": 2.4 },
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

  // One hoarding per site, with its logo. Logos of a digital site take turns.
  const key = sites.map((s) => `${s.id}:${s.latitude}:${s.longitude}:${s.widthFt}:${s.heightFt}:${s.logoFit}:${(s.logos ?? []).map((l) => l.length + l.slice(-12)).join(",")}:${(s.logoSeconds ?? []).join(",")}`).join("|");
  useEffect(() => {
    const map = mapRef.current;
    if (!map) return;
    let live = true;
    const created: maplibregl.Marker[] = [];
    const painters: { paint: (slot?: number) => void; seconds: number[]; shown: number }[] = [];
    markers.current.clear();
    for (const site of sites) {
      const kind = resolvePoleKind(site.iconKind, site.widthFt, site.heightFt, site.faces);
      const layout = markerCanvas(kind);
      const canvas = createIconCanvas(kind);
      canvas.dataset.metres = String(POLES[kind].metres);
      canvas.dataset.ratio = String(layout.width / layout.height);
      const logos = site.logos ?? [];
      const seconds = site.logoSeconds ?? [];
      const paint = (slot = slotAt(Date.now(), seconds).index) => {
        void loadParts(kind, logos, slot).then((parts) => {
          if (live) paintHoarding(canvas, kind, { ...parts, fit: site.logoFit, frame: focused.current === site.id ? "#0d9488" : "#6d28d9", highlight: true });
        });
      };
      repaint.current.set(site.id, paint);
      paint();
      if (logos.length > 1) painters.push({ paint, seconds, shown: slotAt(Date.now(), seconds).index });
      const el = document.createElement("button");
      el.type = "button";
      el.setAttribute("aria-label", site.name);
      el.className = "city-hoarding";
      const name = document.createElement("span");
      name.textContent = site.name;
      el.append(canvas, name);
      el.addEventListener("click", () => select.current?.(site.id));
      markers.current.set(site.id, el);
      created.push(new maplibregl.Marker({ element: el, anchor: "bottom" }).setLngLat([site.longitude, site.latitude]).addTo(map));
    }
    sizeMarkers(map);
    let timer = 0;
    // Each site changes logo when its own slot's seconds are up, so one timer waits for the soonest change.
    const tick = () => {
      const now = Date.now();
      let wait = Infinity;
      for (const p of painters) {
        const { index, msLeft } = slotAt(now, p.seconds);
        if (index !== p.shown) {
          p.shown = index;
          p.paint(index);
        }
        wait = Math.min(wait, msLeft);
      }
      timer = window.setTimeout(tick, Math.max(50, wait + 20));
    };
    if (painters.length) tick();
    return () => {
      live = false;
      window.clearTimeout(timer);
      created.forEach((m) => m.remove());
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [key]);

  useEffect(() => {
    const map = mapRef.current;
    if (!map) return;
    const apply = () => {
      for (const key of Object.keys(LAYER_IDS) as (keyof CityLayers)[]) {
        for (const id of LAYER_IDS[key]) {
          if (map.getLayer(id)) map.setLayoutProperty(id, "visibility", layers[key] ? "visible" : "none");
        }
      }
    };
    if (map.isStyleLoaded()) apply();
    else map.once("idle", apply);
  }, [layers, loaded]);

  useEffect(() => {
    markers.current.forEach((el, id) => el.classList.toggle("is-focus", id === focusId));
    repaint.current.forEach((paint) => paint());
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

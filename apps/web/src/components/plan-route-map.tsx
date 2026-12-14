"use client";

import { useEffect, useRef } from "react";
import maplibregl from "maplibre-gl";
import "maplibre-gl/dist/maplibre-gl.css";
import { DEFAULT_MAP_CENTER, DEFAULT_MAP_ZOOM, atlasStreetMapStyle } from "@/lib/map-style";
import { cn } from "@/lib/utils";

export interface RoutePin {
  id: string;
  name: string;
  latitude?: number | null;
  longitude?: number | null;
}

const hasPoint = (pin: RoutePin): pin is RoutePin & { latitude: number; longitude: number } =>
  Number.isFinite(pin.latitude) && Number.isFinite(pin.longitude);

/**
 * The plan on the city: one numbered pin per site, numbered like the list. The
 * selected site lights up amber.
 */
export function PlanRouteMap({
  pins,
  selectedId,
  onSelect,
  className,
}: {
  pins: RoutePin[];
  selectedId?: string | null;
  onSelect?: (id: string) => void;
  className?: string;
}) {
  const container = useRef<HTMLDivElement>(null);
  const mapRef = useRef<maplibregl.Map | null>(null);
  const markers = useRef(new Map<string, HTMLButtonElement>());
  const select = useRef(onSelect);
  select.current = onSelect;
  const key = pins.map((pin) => `${pin.id}:${pin.latitude}:${pin.longitude}`).join("|");

  useEffect(() => {
    if (!container.current) return;
    const map = new maplibregl.Map({
      container: container.current,
      style: atlasStreetMapStyle,
      center: DEFAULT_MAP_CENTER,
      zoom: DEFAULT_MAP_ZOOM,
      attributionControl: false,
      scrollZoom: false,
    });
    map.addControl(new maplibregl.AttributionControl({ compact: true }));
    // Buttons, because sites on neighbouring roads can overlap when zoomed out.
    map.addControl(new maplibregl.NavigationControl({ showCompass: false }), "top-right");
    map.dragRotate.disable();
    map.touchZoomRotate.disableRotation();
    const observer = new ResizeObserver(() => map.resize());
    observer.observe(container.current);
    mapRef.current = map;

    const bounds = new maplibregl.LngLatBounds();
    const added = pins.flatMap((pin, index) => {
      if (!hasPoint(pin)) return [];
      const el = document.createElement("button");
      el.type = "button";
      el.textContent = String(index + 1);
      el.title = pin.name;
      el.setAttribute("aria-label", `Site ${index + 1}: ${pin.name}`);
      el.className = "route-pin";
      el.addEventListener("click", () => select.current?.(pin.id));
      markers.current.set(pin.id, el);
      bounds.extend([pin.longitude, pin.latitude]);
      return [new maplibregl.Marker({ element: el }).setLngLat([pin.longitude, pin.latitude]).addTo(map)];
    });
    if (added.length > 0) map.fitBounds(bounds, { padding: 44, maxZoom: 14, duration: 0 });

    const elements = markers.current;
    return () => {
      observer.disconnect();
      added.forEach((marker) => marker.remove());
      elements.clear();
      map.remove();
      mapRef.current = null;
    };
    // Rebuild only when the set of sites changes, not on every render.
  }, [key]);

  useEffect(() => {
    for (const [id, el] of markers.current) el.dataset.on = String(id === selectedId);
  }, [selectedId, key]);

  return (
    <div className={cn("relative overflow-hidden rounded-2xl bg-slate-200", className)}>
      <div ref={container} className="h-full w-full" aria-label="Map of the plan's sites" />
    </div>
  );
}

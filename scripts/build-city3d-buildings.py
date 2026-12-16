#!/usr/bin/env python3
"""Turn Rajkot building footprints into a GeoJSON file the City 3D page can draw.

Input is the building list from github.com/maruakshay/rajkot (MIT code; map data
from OpenStreetMap and Overture, heights from 3D-GloBFP). Rows are
[height_m, kind, x1, z1, x2, z2, ...] in metres from a centre point, x east and
z south. Height 0 means unknown.

Usage: build-city3d-buildings.py <overture.json> <buildings-out.json> [<rajkot.json> <layout-out.json>]
"""
import json
import math
import sys

CENTER_LAT, CENTER_LON = 22.2984, 70.7964
EARTH_R = 6378137
ASSUMED_HEIGHT_M = 6.0  # two floors, used only where no height is known


def to_lon_lat(x, z):
    k = math.cos(math.radians(CENTER_LAT))
    lat = CENTER_LAT - math.degrees(z / EARTH_R)
    lon = CENTER_LON + math.degrees(x / (EARTH_R * k))
    return [round(lon, 6), round(lat, 6)]


def convert(rows):
    features = []
    for row in rows:
        height, kind, flat = row[0], row[1], row[2:]
        ring = [to_lon_lat(flat[i], flat[i + 1]) for i in range(0, len(flat) - 1, 2)]
        if len(ring) < 4:
            continue
        if ring[0] != ring[-1]:
            ring.append(ring[0])
        known = height > 0
        features.append({
            "type": "Feature",
            "properties": {"h": round(height if known else ASSUMED_HEIGHT_M, 1), "k": 1 if known else 0},
            "geometry": {"type": "Polygon", "coordinates": [ring]},
        })
    return {"type": "FeatureCollection", "features": features}


# Width in metres where the data has none (it measured 7,979 of 15,080 roads).
DEFAULT_ROAD_WIDTH_M = {
    "motorway": 18.0, "trunk": 16.0, "primary": 14.0, "secondary": 11.0, "tertiary": 8.5,
    "motorway_link": 8.0, "trunk_link": 8.0, "primary_link": 8.0, "secondary_link": 7.0,
    "tertiary_link": 7.0, "unclassified": 6.0, "residential": 5.0, "living_street": 4.0, "service": 3.5,
}


def _line(pts):
    return {"type": "LineString", "coordinates": [to_lon_lat(x, z) for x, z in pts]}


def _polygon(pts):
    ring = [to_lon_lat(x, z) for x, z in pts]
    if ring[0] != ring[-1]:
        ring.append(ring[0])
    return {"type": "Polygon", "coordinates": [ring]}


def convert_layout(osm):
    """Roads, rails, rivers, water and parks as one GeoJSON, same layout as the source city."""
    features = []
    for road in osm["roads"]:
        kind = road["type"]
        props = {"layer": "road", "t": kind, "w": road.get("w") or DEFAULT_ROAD_WIDTH_M.get(kind, 5.0), "b": 1 if road.get("bridge") else 0}
        if road.get("name"):
            props["n"] = road["name"]
        features.append({"type": "Feature", "properties": props, "geometry": _line(road["pts"])})
    for rail in osm["rails"]:
        features.append({"type": "Feature", "properties": {"layer": "rail"}, "geometry": _line(rail["pts"])})
    for river in osm["rivers"]:
        features.append({"type": "Feature", "properties": {"layer": "river"}, "geometry": _line(river)})
    for ring in osm["water"]:
        features.append({"type": "Feature", "properties": {"layer": "water"}, "geometry": _polygon(ring)})
    for ring in osm["parks"]:
        features.append({"type": "Feature", "properties": {"layer": "park"}, "geometry": _polygon(ring)})
    return {"type": "FeatureCollection", "features": features}


if __name__ == "__main__":
    # Usage: build-city3d-buildings.py <overture.json> <buildings-out.json> [<rajkot.json> <layout-out.json>]
    src = json.load(open(sys.argv[1]))
    out = convert(src["buildings"])
    json.dump(out, open(sys.argv[2], "w"), separators=(",", ":"))
    known = sum(f["properties"]["k"] for f in out["features"])
    print(f"{len(out['features'])} buildings, {known} with a known height")
    if len(sys.argv) >= 5:
        layout = convert_layout(json.load(open(sys.argv[3])))
        json.dump(layout, open(sys.argv[4], "w"), separators=(",", ":"))
        print(f"{len(layout['features'])} layout features (roads, rails, water, parks)")

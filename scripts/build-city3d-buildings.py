#!/usr/bin/env python3
"""Turn Rajkot building footprints into a GeoJSON file the City 3D page can draw.

Input is the building list from github.com/maruakshay/rajkot (MIT code; map data
from OpenStreetMap and Overture, heights from 3D-GloBFP). Rows are
[height_m, kind, x1, z1, x2, z2, ...] in metres from a centre point, x east and
z south. Height 0 means unknown.

Usage: build-city3d-buildings.py <overture.json> <out.json>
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


if __name__ == "__main__":
    src = json.load(open(sys.argv[1]))
    out = convert(src["buildings"])
    json.dump(out, open(sys.argv[2], "w"), separators=(",", ":"))
    known = sum(f["properties"]["k"] for f in out["features"])
    print(f"{len(out['features'])} buildings, {known} with a known height")

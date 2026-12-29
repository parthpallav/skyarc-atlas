#!/usr/bin/env python3
"""Junctions, signals and flyovers for the City 3D map.

Sources: OpenStreetMap (traffic signals and named chowks/circles, via Overpass),
plus the flyover, circle and chowk names in the Rajkot data from
github.com/maruakshay/rajkot (MIT code; OpenStreetMap and Overture data).

Usage: build-city3d-junctions.py <signals.json> <named.json> <rajkot.json> <overture.json> <out.json>
"""
from collections import Counter
import importlib.util
import json
import math
import pathlib
import re
import sys

_spec = importlib.util.spec_from_file_location("b", pathlib.Path(__file__).with_name("build-city3d-buildings.py"))
_b = importlib.util.module_from_spec(_spec)
_spec.loader.exec_module(_b)

JUNCTION_RE = re.compile(r"chowk|chokdi|chowkdi|chowkadi|circle", re.I)
ROAD_WORD_RE = re.compile(r"\b(road|marg|highway|street|bypass)\s*(\(.*\))?$", re.I)
GENERIC_FLYOVERS = {"flyover", "overbridge", "underpass"}
MAJOR_ROADS = {"trunk", "trunk_link", "primary", "primary_link", "secondary", "secondary_link"}
MAIN_ROAD_M = 90.0
SAME_SPOT_M = 100.0
FLYOVER_RE = re.compile(r"flyover|overbridge|underpass", re.I)
DEDUPE_M = 150.0


# Words that, with "chowk", "circle" and so on, name a junction. Two-word names keep a leading
# word from this list, so "Race Course Circle" is not shortened to "Course".
LEAD_WORDS = {"mahila", "race", "nana", "bapa", "jubilee", "trikon", "indira", "haji", "lodhawad"}
NOT_NAMES = {"road", "near", "cross", "the", "ring", "main", "police", "at", "in", "of", "gate", "west", "new"}
SUFFIX = r"(?:circle|chowk|chokdi|chowkdi)"
SUFFIX_WORD = r"\b(circle|chowk|chokdi|chowkdi)\b"
STEM_RE = re.compile(r"([A-Za-z.']+(?:\s+[A-Za-z.']+)?)\s+" + SUFFIX + r"\b", re.I)
ALIASES = {"trikonbaug": "trikon baug", "trikon bagh": "trikon baug", "jubilee baug": "jubilee",
           "raiyachowk": "raiya", "bhaktinagar": "bhaktinagar", "sitaram": "bapa sitaram", "jyubeli": "jubilee"}
ANCHOR_CATS = {"historic site", "monument", "arts and entertainment", "religious organization", "hindu place of worship", "park", "landmark", "place"}
CLUSTER_M = 300.0


def junction_stem(name):
    """The junction a place name refers to ("Raiya" for "Pizza - Raiya Circle"), or None."""
    low = name.lower()
    for alias, stem in ALIASES.items():
        if alias in low and re.search(r"trikon|jubilee|jyubeli|raiyachowk", alias):
            return stem
    hits = STEM_RE.findall(name)
    if not hits:
        return None
    words = hits[-1].lower().split()
    words = words[-2:] if words[0] in LEAD_WORDS and len(words) == 2 else words[-1:]
    stem = " ".join(words)
    if stem in NOT_NAMES or len(stem) < 3:
        return None
    return ALIASES.get(stem, stem)


def _cluster_mentions(places):
    """For each junction name, the point where most mentions agree. Yields (stem, label, (x, z), (count, confidence))."""
    groups = {}
    for place in places:
        stem = junction_stem(place.get("name", ""))
        if stem:
            groups.setdefault(stem, []).append(place)
    for stem, items in groups.items():
        def anchor(it):
            return it.get("cat") in ANCHOR_CATS and junction_stem(it["name"]) == stem and bool(JUNCTION_RE.search(it["name"]) or "trikon" in it["name"].lower())

        def near(c, it):
            return math.hypot(c["p"][0] - it["p"][0], c["p"][1] - it["p"][1]) <= CLUSTER_M

        best = max(items, key=lambda c: (sum(near(c, it) for it in items), anchor(c)))
        members = [it for it in items if near(best, it)]
        pick = next((it for it in members if anchor(it)), best)
        confidence = "high" if len(members) >= 3 or anchor(pick) else "check"
        suffixes = Counter(m.group(1).lower() for it in members for m in [re.search(SUFFIX_WORD, it["name"], re.I)] if m)
        suffix = suffixes.most_common(1)[0][0].title() if suffixes else "Chowk"
        yield stem, f"{stem.title()} {suffix}", tuple(pick["p"]), (len(members), confidence)


def _clean(name):
    """Drop tails like "(Rajkot)" and "(Asspass)"."""
    return re.sub(r"\s*\([^)]*\)", "", name).strip(" ,-")


def _kind(name):
    if name.strip().lower() in GENERIC_FLYOVERS:
        return None
    if FLYOVER_RE.search(name):
        return "flyover"
    if JUNCTION_RE.search(name) and not ROAD_WORD_RE.search(name.strip()):
        return "junction"
    return None


def _metres(a, b):
    k = math.cos(math.radians(a[1]))
    return math.hypot((a[0] - b[0]) * 111320 * k, (a[1] - b[1]) * 110574)


def _feature(kind, lonlat, name=""):
    props = {"k": kind}
    if name:
        props["n"] = name
    return {"type": "Feature", "properties": props, "geometry": {"type": "Point", "coordinates": lonlat}}


def build_junctions(signals, named, roads, places, center):
    """Return a GeoJSON FeatureCollection of signal, junction and flyover points.

    Mapped names (OpenStreetMap, then road names in the Rajkot data) are authoritative: all pieces
    of one name become one point. Junction names guessed from place names are added only where no
    mapped junction is within 300 m. A junction counts as "main" when it is on a main road.
    """
    feats = [_feature("signal", [round(s["lon"], 6), round(s["lat"], 6)]) for s in signals]

    groups = {}  # (kind, lowercase name) -> {"name": shown name, "pts": [lonlat, ...]}

    def collect(name, lonlat):
        name = _clean(name)
        kind = _kind(name)
        if not kind:
            return
        entry = groups.setdefault((kind, name.lower()), {"name": name, "kind": kind, "pts": []})
        entry["pts"].append(lonlat)

    for el in named:
        lat = el.get("lat", (el.get("center") or {}).get("lat"))
        lon = el.get("lon", (el.get("center") or {}).get("lon"))
        if lat is not None and lon is not None:
            collect((el.get("tags") or {}).get("name", ""), [lon, lat])
    for road in roads:
        if road.get("name") and road.get("pts"):
            mid = road["pts"][len(road["pts"]) // 2]
            collect(road["name"], _b.to_lon_lat(*mid))

    major = [_b.to_lon_lat(x, z) for r in roads if r.get("type") in MAJOR_ROADS for x, z in r.get("pts", [])]

    def is_main(lonlat):
        return 1 if any(_metres(lonlat, v) <= MAIN_ROAD_M for v in major) else 0

    mapped = []
    for entry in groups.values():
        pts = entry["pts"]
        mean = [sum(p[0] for p in pts) / len(pts), sum(p[1] for p in pts) / len(pts)]
        if entry["kind"] == "flyover":
            at = min(pts, key=lambda p: _metres(p, mean))  # the piece nearest the middle
        else:
            at = [round(mean[0], 6), round(mean[1], 6)]
        if entry["kind"] == "junction" and any(_metres(at, m) <= SAME_SPOT_M for m in mapped):
            continue  # another spelling of a junction already added
        feat = _feature(entry["kind"], at, entry["name"])
        if entry["kind"] == "junction":
            feat["properties"]["main"] = is_main(at)
            mapped.append(at)
        feats.append(feat)

    for stem, label, pts, quality in _cluster_mentions(places):
        at = _b.to_lon_lat(*pts)
        if any(_metres(at, m) <= 300 for m in mapped) or any(f["properties"].get("n") == label for f in feats):
            continue
        feat = _feature("junction", at, label)
        feat["properties"].update({"m": quality[0], "c": quality[1], "main": is_main(at)})
        feats.append(feat)
    # "Nana Mava Circle Flyover" also names the circle underneath it. A flyover can be long, so this
    # only fills in circles that no mapped junction or real place already covers.
    taken = [f["geometry"]["coordinates"] for f in feats if f["properties"]["k"] == "junction"]
    for entry in [e for (k, _), e in groups.items() if k == "flyover" and JUNCTION_RE.search(e["name"])]:
        stem = re.sub(r"\s*(flyover|overbridge|underpass)\s*$", "", entry["name"], flags=re.I).strip()
        if not stem or _kind(stem) != "junction" or any(f["properties"].get("n") == stem for f in feats):
            continue
        pts = entry["pts"]
        mean = [sum(p[0] for p in pts) / len(pts), sum(p[1] for p in pts) / len(pts)]
        at = min(pts, key=lambda p: _metres(p, mean))
        if any(_metres(at, t) <= 300 for t in taken):
            continue
        feat = _feature("junction", at, stem)
        feat["properties"]["main"] = is_main(at)
        feats.append(feat)
    return {"type": "FeatureCollection", "features": feats}


if __name__ == "__main__":
    sig, nam, raj, ov, out = sys.argv[1:6]
    def elements(path):
        """Overpass elements, or none if the file is missing or an error page."""
        try:
            return json.load(open(path)).get("elements", [])
        except (OSError, ValueError):
            return []

    signals, named = elements(sig), elements(nam)
    roads = json.load(open(raj))["roads"]
    places = json.load(open(ov))["places"]
    fc = build_junctions(signals, named, roads, places, (22.2984, 70.7964))
    json.dump(fc, open(out, "w"), separators=(",", ":"))
    counts = {}
    for f in fc["features"]:
        counts[f["properties"]["k"]] = counts.get(f["properties"]["k"], 0) + 1
    print(counts)

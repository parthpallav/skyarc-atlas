import importlib.util, pathlib
spec = importlib.util.spec_from_file_location("b", pathlib.Path(__file__).with_name("build-city3d-buildings.py"))
b = importlib.util.module_from_spec(spec); spec.loader.exec_module(b)

def test_centre_maps_to_centre():
    assert b.to_lon_lat(0, 0) == [70.7964, 22.2984]

def test_east_is_larger_longitude_and_south_is_smaller_latitude():
    lon, lat = b.to_lon_lat(1000, 1000)
    assert lon > 70.7964 and lat < 22.2984

def test_unknown_height_is_assumed_and_flagged():
    f = b.convert([[0, "", 0, 0, 10, 0, 10, 10, 0, 10]])["features"][0]
    assert f["properties"] == {"h": 6.0, "k": 0}
    assert f["geometry"]["coordinates"][0][0] == f["geometry"]["coordinates"][0][-1]

def test_known_height_kept():
    f = b.convert([[12.34, "", 0, 0, 10, 0, 10, 10, 0, 10]])["features"][0]
    assert f["properties"] == {"h": 12.3, "k": 1}


def test_layout_roads_keep_width_type_and_bridge():
    osm = {"roads": [{"type": "primary", "name": "150 Foot Ring Road", "w": 21.5, "bridge": 1, "pts": [[0, 0], [100, 0]]},
                     {"type": "residential", "name": "", "pts": [[0, 0], [0, 50]]}],
           "rails": [], "water": [], "rivers": [], "parks": []}
    out = b.convert_layout(osm)
    roads = [f for f in out["features"] if f["properties"]["layer"] == "road"]
    assert roads[0]["properties"] == {"layer": "road", "t": "primary", "w": 21.5, "b": 1, "n": "150 Foot Ring Road"}
    assert roads[1]["properties"]["w"] == 5.0 and roads[1]["properties"]["b"] == 0 and "n" not in roads[1]["properties"]
    assert roads[0]["geometry"]["type"] == "LineString"


def test_layout_water_and_parks_are_closed_polygons():
    ring = [[0, 0], [10, 0], [10, 10]]
    out = b.convert_layout({"roads": [], "rails": [], "rivers": [[[0, 0], [5, 5]]], "water": [ring], "parks": [ring]})
    kinds = {f["properties"]["layer"]: f["geometry"] for f in out["features"]}
    assert kinds["water"]["type"] == "Polygon" and kinds["water"]["coordinates"][0][0] == kinds["water"]["coordinates"][0][-1]
    assert kinds["park"]["type"] == "Polygon" and kinds["river"]["type"] == "LineString"


def test_default_widths_follow_road_type():
    out = b.convert_layout({"roads": [{"type": "primary", "name": "", "pts": [[0, 0], [9, 0]]},
                                      {"type": "tertiary", "name": "", "pts": [[0, 0], [9, 0]]}],
                            "rails": [], "water": [], "rivers": [], "parks": []})
    assert [f["properties"]["w"] for f in out["features"]] == [14.0, 8.5]

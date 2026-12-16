import importlib.util, pathlib
spec = importlib.util.spec_from_file_location("j", pathlib.Path(__file__).with_name("build-city3d-junctions.py"))
j = importlib.util.module_from_spec(spec); spec.loader.exec_module(j)

def kinds(fc):
    return sorted((f["properties"]["k"], f["properties"].get("n", "")) for f in fc["features"])

def test_signals_become_signal_points():
    fc = j.build_junctions(signals=[{"lat": 22.3, "lon": 70.78}], named=[], roads=[], places=[], center=(22.2984, 70.7964))
    assert kinds(fc) == [("signal", "")]
    assert fc["features"][0]["geometry"]["coordinates"] == [70.78, 22.3]

def test_named_osm_nodes_are_classified():
    named = [{"lat": 22.29, "lon": 70.77, "tags": {"name": "Raiya Circle"}},
             {"lat": 22.28, "lon": 70.76, "tags": {"name": "Shree Ram Flyover"}},
             {"lat": 22.27, "lon": 70.75, "tags": {"name": "Sadar Road"}}]
    fc = j.build_junctions([], named, [], [], (22.2984, 70.7964))
    assert kinds(fc) == [("flyover", "Shree Ram Flyover"), ("junction", "Raiya Circle")]

def test_bridge_road_names_give_one_flyover_label_each():
    roads = [{"name": "Shree Ram Flyover", "bridge": 1, "pts": [[0, 0], [10, 0]]},
             {"name": "Shree Ram Flyover", "bridge": 1, "pts": [[10, 0], [20, 0]]}]
    fc = j.build_junctions([], [], roads, [], (22.2984, 70.7964))
    assert kinds(fc) == [("flyover", "Shree Ram Flyover")]

def test_overture_circle_places_count_and_nearby_duplicates_are_dropped():
    places = [{"name": "Kotecha Circle", "cat": "historic site", "p": [0, 0]}, {"name": "Kotecha Sales Corporation", "cat": "store", "p": [5, 5]}]
    named = [{"lat": 22.2984, "lon": 70.7964, "tags": {"name": "Kotecha Circle"}}]
    fc = j.build_junctions([], named, [], places, (22.2984, 70.7964))
    assert kinds(fc) == [("junction", "Kotecha Circle")]


def test_stem_pulls_the_junction_name_out_of_a_business_name():
    assert j.junction_stem("La Milano Pizzeria - Raiya Circle, Rajkot") == "raiya"
    assert j.junction_stem("Fabindia, Mahila College Chowk") == "mahila college"
    assert j.junction_stem("Hotel New Cross Road - Greenland Chowkdi") == "greenland"
    assert j.junction_stem("Race Course Circle") == "race course"
    assert j.junction_stem("Sahajanand Physiotherapy Center") is None


def test_spellings_of_the_same_junction_group_together_and_outliers_are_ignored():
    near = lambda x: {"name": "Cafe Raiya Chokdi", "cat": "cafe", "p": [x, 0]}
    places = [near(0), near(40), {"name": "Pizza Raiya Circle", "cat": "pizza", "p": [60, 10]}, {"name": "Far Raiya Chowk", "cat": "shop", "p": [5000, 5000]}]
    fc = j.build_junctions([], [], [], places, (22.2984, 70.7964))
    feats = [f for f in fc["features"] if f["properties"]["n"] == "Raiya Chokdi"]
    assert len(feats) == 1 and feats[0]["properties"]["m"] == 3 and feats[0]["properties"]["c"] == "high"


def test_a_landmark_named_after_the_junction_wins_and_single_mentions_need_a_check():
    places = [{"name": "Jubilee Baug Chowk", "cat": "historic site", "p": [0, 0]}, {"name": "Shop Jubilee Chowk", "cat": "shop", "p": [200, 0]},
              {"name": "Lonely Circle Cafe near Mokaji Circle", "cat": "cafe", "p": [900, 900]}]
    fc = j.build_junctions([], [], [], places, (22.2984, 70.7964))
    by = {f["properties"]["n"]: f for f in fc["features"]}
    assert by["Jubilee Chowk"]["geometry"]["coordinates"] == j._b.to_lon_lat(0, 0)
    assert by["Mokaji Circle"]["properties"]["c"] == "check"


C = (22.2984, 70.7964)


def by_name(fc):
    out = {}
    for f in fc["features"]:
        out.setdefault(f["properties"].get("n"), []).append(f)
    return out


def test_red_cross_and_road_names_are_not_junctions():
    named = [{"lat": 22.29, "lon": 70.79, "tags": {"name": "Red Cross Blood Bank, Rajkot"}},
             {"lat": 22.29, "lon": 70.79, "tags": {"name": "Astron Chowk Road"}}]
    fc = j.build_junctions([], named, [], [], C)
    assert [f for f in fc["features"] if f["properties"]["k"] != "signal"] == []


def test_one_label_per_flyover_and_generic_names_are_dropped():
    roads = [{"name": "Bhavnagar Circle Flyover", "bridge": 1, "pts": [[0, 0], [10, 0]]},
             {"name": "Bhavnagar Circle Flyover", "bridge": 1, "pts": [[3000, 0], [3010, 0]]},
             {"name": "Flyover", "bridge": 1, "pts": [[0, 0], [10, 0]]}]
    named = [{"center": {"lat": 22.2984, "lon": 70.7964}, "tags": {"name": "Bhavnagar Circle Flyover"}}]
    fc = j.build_junctions([], named, roads, [], C)
    assert [f["properties"]["n"] for f in fc["features"] if f["properties"]["k"] == "flyover"] == ["Bhavnagar Circle Flyover"]


def test_pieces_of_one_circle_become_one_point_at_their_centre():
    named = [{"center": {"lat": 22.30, "lon": 70.78}, "tags": {"name": "Race Course Circle"}},
             {"center": {"lat": 22.298, "lon": 70.7876}, "tags": {"name": "Race Course Circle"}},
             {"center": {"lat": 22.302, "lon": 70.7876}, "tags": {"name": "Race Course Circle (Rajkot)"}}]
    fc = j.build_junctions([], named, [], [], C)
    feats = by_name(fc)["Race Course Circle"]
    assert len(feats) == 1


def test_junctions_on_main_roads_are_marked_main():
    roads = [{"name": "", "type": "primary", "pts": [[0, 0], [100, 0]]}]
    named = [{"lat": 22.2984, "lon": 70.7964, "tags": {"name": "Alpha Chowk"}},
             {"lat": 22.2984 + 0.01, "lon": 70.7964, "tags": {"name": "Beta Chowk"}}]
    fc = j.build_junctions([], named, roads, [], C)
    flags = {f["properties"]["n"]: f["properties"]["main"] for f in fc["features"]}
    assert flags == {"Alpha Chowk": 1, "Beta Chowk": 0}


def test_a_guessed_junction_is_dropped_when_a_mapped_one_is_within_300_metres():
    named = [{"lat": 22.2984, "lon": 70.7964, "tags": {"name": "Raiya Telephone Exchage Circle"}}]
    places = [{"name": "Cafe Raiya Chowk", "cat": "historic site", "p": [100, 100]}]
    fc = j.build_junctions([], named, [], places, C)
    assert [f["properties"]["n"] for f in fc["features"]] == ["Raiya Telephone Exchage Circle"]


def test_two_spellings_at_one_spot_are_one_junction():
    named = [{"lat": 22.3117, "lon": 70.8289, "tags": {"name": "Green land chokdi"}},
             {"lat": 22.31171, "lon": 70.82891, "tags": {"name": "Greenland Chokdi"}}]
    fc = j.build_junctions([], named, [], [], C)
    assert len([f for f in fc["features"] if f["properties"]["k"] == "junction"]) == 1


def test_a_circle_flyover_also_marks_the_circle_junction():
    named = [{"center": {"lat": 22.2759, "lon": 70.7778}, "tags": {"name": "Nana Mava Circle Flyover"}}]
    fc = j.build_junctions([], named, [], [], C)
    kinds_ = sorted((f["properties"]["k"], f["properties"]["n"]) for f in fc["features"])
    assert kinds_ == [("flyover", "Nana Mava Circle Flyover"), ("junction", "Nana Mava Circle")]


def test_a_real_place_for_the_circle_beats_the_middle_of_a_long_flyover():
    named = [{"center": {"lat": 22.2984 + 0.002, "lon": 70.7964}, "tags": {"name": "Bhavnagar Circle Flyover"}}]
    places = [{"name": "Bhavnagar Circle", "cat": "historic site", "p": [0, 0]}]
    fc = j.build_junctions([], named, [], places, C)
    circle = [f for f in fc["features"] if f["properties"]["k"] == "junction"]
    assert len(circle) == 1 and circle[0]["geometry"]["coordinates"] == j._b.to_lon_lat(0, 0)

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

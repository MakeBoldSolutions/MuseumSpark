"""Tests for the list of towns that visitors can search from."""
import importlib.util

from helpers import PROJECT_ROOT

spec = importlib.util.spec_from_file_location("build_places", PROJECT_ROOT / "scripts" / "builders" / "build-places.py")
places = importlib.util.module_from_spec(spec)
spec.loader.exec_module(places)

REGIONS = "US.OR\tOregon\tOregon\t1\nUS.GA\tGeorgia\tGeorgia\t2\nCA.10\tQuebec\tQuebec\t3\n"


def town(name, region, people, country="US", kind="PPL", lat="45.52", lon="-122.68"):
    cells = [""] * 19
    cells[1], cells[4], cells[5], cells[7], cells[8], cells[10], cells[14] = name, lat, lon, kind, country, region, str(people)
    return "\t".join(cells)


def names(*towns, wanted=()):
    return {code: state["names"].split("|") for code, state in places.build("\n".join(towns), REGIONS, set(wanted)).items()}


def test_keeps_towns_and_rounds_positions():
    state = places.build(town("Portland", "OR", 650000), REGIONS, set())["OR"]
    assert state == {"name": "Oregon", "names": "Portland", "lat": [2276], "lon": [-6134], "size": "8"}


def test_leaves_out_small_and_abandoned_places_and_other_countries():
    assert names(town("Tiny", "OR", 900), town("Ghost", "OR", 9000, kind="PPLH"), town("District", "OR", 9000, kind="PPLX"),
                 town("London", "ENG", 9000000, country="GB"), town("Salem", "OR", 2500)) == {"OR": ["Salem"]}


def test_keeps_a_small_town_with_a_museum_in_the_right_state():
    towns = town("St. Helens", "OR", 900), town("St. Helens", "GA", 900)
    assert names(*towns, wanted=[("st helens", "Oregon")]) == {"OR": ["St. Helens"]}
    assert places.museum_towns([{"city": "Saint Helens", "state_province": "Oregon", "country": "USA"}]) == {("st helens", "Oregon")}


def test_uses_province_codes_and_the_larger_of_two_towns_with_one_name():
    assert names(town("Québec", "10", 500000, country="CA")) == {"QC": ["Québec"]}
    state = places.build("\n".join([town("Milton", "GA", 40000, lat="34"), town("Milton", "GA", 3000, lat="31")]), REGIONS, set())["GA"]
    assert state["lat"] == [1700]

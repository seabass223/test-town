#!/usr/bin/env python
"""Generate a deterministic, persistence-valid dense night-city QA fixture."""
from __future__ import annotations

import json
from pathlib import Path

ROOT = Path(__file__).resolve().parents[1]
SOURCE = ROOT / "tests" / "fixtures" / "night-developed-save.json"
OUTPUT = ROOT / "tests" / "fixtures" / "night-dense-showcase-save.json"

DISTRICT_MIN = 10
DISTRICT_MAX = 34
ROAD_COLUMNS = {11, 16, 21, 26, 31}
ROAD_ROWS = {12, 18, 24, 30}
RAIL_ROW = 15
RAIL_COLUMN = 28
STATION = (23, RAIL_ROW)

DEFINITIONS = {
    "residential-starter": ("building", "residential", 4, 16),
    "residential-townhouse": ("building", "residential", 6, 28),
    "residential-apartment": ("building", "residential", 10, 52),
    "commercial-starter": ("building", "commercial", 5, 22),
    "commercial-lowrise": ("building", "commercial", 5, 22),
    "commercial-tower": ("building", "commercial", 9, 48),
    "school": ("building", "residential", 12, 0),
    "residential-courtyard": ("building", "residential", 7, 34),
    "residential-walkup": ("building", "residential", 9, 44),
    "residential-gable-row": ("building", "residential", 6, 31),
    "commercial-night-cafe": ("building", "commercial", 6, 27),
    "commercial-workshop-row": ("building", "commercial", 7, 30),
    "commercial-mixed-slab": ("building", "commercial", 15, 64),
    "residential-mixed-slab": ("building", "residential", 16, 70),
    "commercial-lantern-tower": ("building", "commercial", 31, 132),
    "commercial-slate-tower": ("building", "commercial", 38, 158),
    "commercial-market-hall": ("building", "commercial", 11, 49),
    "industrial-warehouse": ("building", "industrial", 8, 34),
    "industrial-service-bay": ("building", "industrial", 7, 29),
    "industrial-logistics-loft": ("building", "industrial", 14, 58),
    "civic-library": ("building", "residential", 16, 0),
}


def building_type(x: int, y: int) -> str:
    distance = abs(x - 22) + abs(y - 22)
    variant = (x * 17 + y * 31 + x * y * 3) % 11
    if abs(y - RAIL_ROW) == 1 and 18 <= x <= 27:
        return "commercial-market-hall" if variant % 3 else "commercial-night-cafe"
    near_powered_road = min(abs(x - road) for road in ROAD_COLUMNS) == 1 or min(abs(y - road) for road in ROAD_ROWS) == 1
    if near_powered_road and variant == 0:
        return ("industrial-warehouse", "industrial-service-bay", "industrial-logistics-loft")[(x + y) % 3]
    # Two intentional tall/activity clusters rather than uniform high-rises.
    in_core = (16 <= x <= 25 and 14 <= y <= 26) or (25 <= x <= 31 and 20 <= y <= 29)
    if in_core and distance <= 13:
        return ("commercial-lantern-tower", "commercial-slate-tower", "commercial-mixed-slab", "residential-mixed-slab", "commercial-tower")[variant % 5]
    if distance <= 17:
        if variant == 0:
            return "civic-library"
        return ("residential-apartment", "residential-courtyard", "residential-walkup", "commercial-lowrise", "commercial-workshop-row")[variant % 5]
    return ("residential-starter", "residential-townhouse", "residential-gable-row", "commercial-starter", "commercial-night-cafe")[variant % 5]


def main() -> None:
    save = json.loads(SOURCE.read_text(encoding="utf-8"))
    world = save["world"]
    width = world["width"]
    world["entities"] = []
    for tile in world["tiles"]:
        tile.update({"road": False, "rail": False, "railStation": False, "zone": None, "pipe": False, "power": False, "entityId": None})

    # Clear a one-tile margin and make the showcase district projection-stable.
    for y in range(DISTRICT_MIN - 1, DISTRICT_MAX + 2):
        for x in range(DISTRICT_MIN - 1, DISTRICT_MAX + 2):
            tile = world["tiles"][y * width + x]
            tile.update({"terrain": "grass", "elevation": 2, "slope": "none", "road": False, "rail": False, "railStation": False,
                         "zone": None, "pipe": False, "power": False, "entityId": None})

    entity_sequence = 0
    road_count = 0
    zone_counts = {"residential": 0, "commercial": 0, "industrial": 0}
    for y in range(DISTRICT_MIN, DISTRICT_MAX + 1):
        for x in range(DISTRICT_MIN, DISTRICT_MAX + 1):
            tile = world["tiles"][y * width + x]
            is_road = x in ROAD_COLUMNS or y in ROAD_ROWS
            is_rail = y == RAIL_ROW or x == RAIL_COLUMN
            is_station_plaza = abs(y - STATION[1]) == 1 and abs(x - STATION[0]) <= 1
            if is_road:
                tile["road"] = True
                tile["power"] = True
                road_count += 1
            if is_rail:
                tile["rail"] = True
                tile["railStation"] = y == RAIL_ROW and abs(x - STATION[0]) <= 1
            if is_road or is_rail or is_station_plaza:
                continue
            kind = building_type(x, y)
            entity_kind, zone, upkeep, income = DEFINITIONS[kind]
            entity_id = f"showcase-{kind}-{x}-{y}-{entity_sequence}"
            entity_sequence += 1
            tile["zone"] = zone
            tile["entityId"] = entity_id
            zone_counts[zone] += 1
            world["entities"].append({
                "id": entity_id, "kind": entity_kind, "type": kind,
                "tile": {"x": x, "y": y}, "progress": 1, "upkeep": upkeep, "income": income,
            })

    # A real generator touches the connected lattice; zoned blocks conduct power from it.
    generator_tile = world["tiles"][(DISTRICT_MIN - 1) * width + 11]
    generator_id = "showcase-wind-11-9"
    generator_tile["entityId"] = generator_id
    world["entities"].append({
        "id": generator_id, "kind": "utility", "type": "wind-turbine",
        "tile": {"x": 11, "y": DISTRICT_MIN - 1}, "progress": 1, "upkeep": 7, "income": 0,
    })

    world.update({
        "seed": 37281,
        "money": 250000,
        "population": zone_counts["residential"] * 12,
        "jobs": (zone_counts["commercial"] + zone_counts["industrial"]) * 12,
        "happiness": 86,
        "powerCapacity": 72,
        "powerDemand": len(world["entities"]) * 12,
        "tick": 240,
        "year": 2002,
        "month": 8,
    })
    rail_count = sum(1 for tile in world["tiles"] if tile["rail"])
    grade_separations = sum(1 for tile in world["tiles"] if tile["rail"] and tile["road"])
    save["fixture"] = {
        "purpose": "deterministic dense visual QA; not a progression/balance proof",
        "district": [DISTRICT_MIN, DISTRICT_MAX],
        "buildingCount": entity_sequence,
        "roadCount": road_count,
        "railCount": rail_count,
        "railCorridors": [
            {"axis": "x", "fixed": RAIL_ROW, "from": DISTRICT_MIN, "to": DISTRICT_MAX},
            {"axis": "y", "fixed": RAIL_COLUMN, "from": DISTRICT_MIN, "to": DISTRICT_MAX},
        ],
        "gradeSeparations": grade_separations,
        "station": {"x": STATION[0], "y": STATION[1]},
        "massing": ["transit-commercial core", "mixed mid-rise belt", "low-rise service edge"],
    }
    assert entity_sequence >= 370
    assert road_count == 205
    assert rail_count == 49
    assert grade_separations >= 3
    OUTPUT.write_text(json.dumps(save, separators=(",", ":")) + "\n", encoding="utf-8")
    print(json.dumps({"output": str(OUTPUT), "buildings": entity_sequence, "roads": road_count,
                      "entities": len(world["entities"]), "zones": zone_counts}, sort_keys=True))


if __name__ == "__main__":
    main()

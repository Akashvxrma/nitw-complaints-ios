# /// script
# requires-python = ">=3.11"
# dependencies = ["shapely==2.*"]
# ///
"""Writes data/hostels/{mega,k18}.json from footprints.json (OpenStreetMap outlines, ODbL, in metres).

Run: uv run packages/shared/tools/build_hostels.py
Known: outline, floors, blocks, room totals. Assumed: where each room, washroom, lift and stair sits.
Rooms are packed along outside and courtyard walls, so each has a window. A wrong total stops the build.
Place ids are permanent once the database is seeded: change labels with a place override, not here.
"""
import json
import math
import sys
from pathlib import Path

from shapely.geometry import Point, Polygon
from shapely.ops import unary_union

HERE = Path(__file__).parent
OUT = HERE.parent / "data" / "hostels"
FOOT = json.loads((HERE / "footprints.json").read_text())
KIND = {"C": "CORRIDOR", "R": "ROOM", "W": "WASHROOM", "D": "WATER_POINT", "L": "LIFT", "S": "STAIRS", "H": "COMMON", "O": "OFFICE"}
WALL = 0.25


def ccw(ring):
    pts = [tuple(p) for p in ring[:-1]] if tuple(ring[0]) == tuple(ring[-1]) else [tuple(p) for p in ring]
    area = sum(a[0] * b[1] - b[0] * a[1] for a, b in zip(pts, pts[1:] + pts[:1]))
    return pts if area > 0 else pts[::-1]


def cells(ring, inward, width, depth, body, taken, doors):
    """Rectangles of width x depth standing on the inner side of each wall of `ring`."""
    found = []
    for p, q in zip(ring, ring[1:] + ring[:1]):
        length = math.dist(p, q)
        ux, uy = (q[0] - p[0]) / length, (q[1] - p[1]) / length
        nx, ny = (-uy * inward, ux * inward)
        x = 0.0
        while x + width <= length + 0.05:
            at = lambda s, t: (p[0] + ux * s + nx * t, p[1] + uy * s + ny * t)
            poly = Polygon([at(x, WALL), at(x + width, WALL), at(x + width, WALL + depth), at(x, WALL + depth)])
            l, m = x + width * 0.3, x + width * 0.7
            door = Polygon([at(l, WALL + depth + 0.03), at(m, WALL + depth + 0.03), at(m, WALL + depth + 1), at(l, WALL + depth + 1)])
            fits = body.buffer(0.02).contains(poly) and not any(poly.intersection(o).area > 0.02 for o in taken)
            # The metre outside each door stays clear floor, for this room and for its neighbours.
            if fits and body.contains(door) and not any(door.intersects(o) for o in taken) and not any(poly.intersects(d) for d in doors):
                taken.append(poly)
                doors.append(door)
                found.append(poly)
                x += width
            else:
                x += 0.1  # slide past the corner or the lift that is in the way
    return found


def spread(items, count):
    """`count` items evenly spaced through the list."""
    return [items[round(i * (len(items) - 1) / max(count - 1, 1))] for i in range(count)]


def slot(letter, n, block, poly, beds=0):
    return {"slot": f"{letter}{n}", "block": block, "kind": KIND[letter], "beds": beds,
            "poly": [[round(x, 2), round(y, 2)] for x, y in list(poly.exterior.coords)[:-1]]}


def corridor(centre, body, solids):
    """The free 5 x 1.4 m strip of floor nearest the middle of the part: one spot stands for the whole corridor."""
    blocked = unary_union(solids).buffer(0.1)
    floor = body.buffer(-0.3)
    spots = sorted((math.hypot(dx, dy), dx, dy) for dx in range(-45, 46) for dy in range(-45, 46))
    for _, dx, dy in spots:
        for deg in range(0, 180, 10):
            strip = Polygon(box(centre[0] + dx, centre[1] + dy, 5, 1.4, deg))
            if floor.contains(strip) and not strip.intersects(blocked):
                return strip
    sys.exit(f"no free corridor near {centre}")


def around(block_centre, polys):
    """Clockwise from north, so numbers climb as you walk the corridor."""
    cx, cy = block_centre
    return sorted(polys, key=lambda g: math.atan2(g.centroid.x - cx, g.centroid.y - cy) % (2 * math.pi))


def build(spec):
    rings = FOOT[spec["code"]]
    outer, holes = ccw(rings[0]), [ccw(r) for r in rings[1:]]
    body = Polygon(outer, holes)
    base, rooms_by_block, taken = [], {}, [Polygon(p) for _, _, p in spec["fixed"]]
    for g in taken:
        if not body.buffer(0.3).contains(g):
            sys.exit(f"{spec['code']}: fixed place at {g.centroid} leaves the building")
    for i, g in enumerate(taken):
        if any(g.intersection(o).area > 0.05 for o in taken[:i]):
            sys.exit(f"{spec['code']}: fixed place at {g.centroid} overlaps another")
    numbers = {}
    for letter, block, poly in spec["fixed"]:
        numbers[block, letter] = numbers.get((block, letter), 0) + 1
        base.append(slot(letter, numbers[block, letter], block, Polygon(poly)))

    doors = []
    found = cells(outer, 1, spec["width"], spec["depth"], body, taken, doors)
    for h in holes:
        if Polygon(h).area > spec["min_court"]:
            found += cells(h, -1, spec["width"], spec["depth"], body, taken, doors)
    keep_out = unary_union([Polygon(z) for z in spec["no_rooms"]]) if spec["no_rooms"] else Polygon()
    found = [g for g in found if not keep_out.contains(g.centroid)]
    for part in spec["parts"]:
        mine = [g for g in found if spec["owner"](g.centroid) == part["code"]]
        need = spec["rooms"]
        if len(mine) < need:
            sys.exit(f"{spec['code']} {part['code']}: only {len(mine)} cells for {need} places")
        print(spec["code"], part["code"], len(mine), "possible cells,", need, "used")
        mine = spread(around(part["centre"], mine), need)
        rooms_by_block[part["code"]] = mine

    for part in spec["parts"]:
        solids = taken + [g for polys in rooms_by_block.values() for g in polys]
        base.append(slot("C", 1, part["code"], corridor(part["centre"], body, solids)))

    plans, total = [], 0
    for plan in spec["plans"]:
        slots = [s for s in base if s["kind"] != "WATER_POINT" or plan["water"]]
        for code, polys in rooms_by_block.items():
            # A lower room count drops the first rooms (by the entrance); numbers keep their position.
            for n, g in enumerate(polys, 1):
                if n > plan.get("skip", 0):
                    slots.append(slot("R", n, code, g, 2))
        total += sum(s["kind"] == "ROOM" for s in slots) * len(plan["floors"])
        plans.append({"floors": plan["floors"], "slots": slots})
    if total != spec["total"]:
        sys.exit(f"{spec['code']}: {total} rooms, the institute lists {spec['total']}")
    if sorted(f for p in plans for f in p["floors"]) != list(range(spec["levels"])):
        sys.exit(f"{spec['code']}: floors do not cover the building")
    r2 = lambda ring: [[round(x, 2), round(y, 2)] for x, y in ring]
    layout = {k: spec[k] for k in ("code", "name", "shortName", "levels", "floorHeightM", "partWord", "parts")}
    layout |= {"outline": r2(outer), "courtyards": [r2(h) for h in holes], "plans": plans, "facts": spec["facts"]}
    OUT.mkdir(parents=True, exist_ok=True)
    (OUT / f"{spec['code'].lower()}.json").write_text(json.dumps(layout, separators=(",", ":")) + "\n")
    print(spec["code"], total, "rooms;", {k: len(v) for k, v in rooms_by_block.items()}, "per block and floor")


def box(cx, cy, w, h, deg=0.0):
    c, s = math.cos(math.radians(deg)), math.sin(math.radians(deg))
    return [(cx + x * c - y * s, cy + x * s + y * c) for x, y in ((-w / 2, -h / 2), (w / 2, -h / 2), (w / 2, h / 2), (-w / 2, h / 2))]


def fact(name, value, confidence, source):
    return {"fact": name, "value": value, "confidence": confidence, "source": source}


HOR = "https://nitw.ac.in/hor/halls-of-residence-capacity/"
MEDIA = "https://nitw.ac.in/media/media_library/files/"
OURS = "Layout generator, inside the OpenStreetMap outline"

K18 = {
    "code": "K18", "name": "1.8K Hostel (Ramappa Hall of Residence)", "shortName": "1.8K", "levels": 10, "floorHeightM": 3.2,
    "partWord": "Zone", "parts": [{"code": "A", "name": "Zone A", "centre": [-40, -2]}, {"code": "B", "name": "Zone B", "centre": [40, 1]}],
    "owner": lambda c: "A" if c.x < 0 else "B",
    # The two six-sided wings and the core hold shared rooms, lifts and stairs, not bedrooms.
    "no_rooms": [box(0, 0, 34, 90), box(-20, 25, 14, 23), box(20, -25, 14, 23)], "width": 3.9, "depth": 4.2, "min_court": 500, "rooms": 60, "total": 1194,
    "plans": [{"floors": [0], "skip": 3, "water": True}, {"floors": [4, 7], "water": True}, {"floors": [1, 2, 3, 5, 6, 8, 9], "water": False}],
    "fixed": [
        ("L", "A", box(-5.5, 3, 2.4, 2.4)), ("L", "A", box(-5.5, -3, 2.4, 2.4)), ("L", "B", box(5.5, 3, 2.4, 2.4)), ("L", "B", box(5.5, -3, 2.4, 2.4)),
        ("L", "A", box(-59.2, -6, 2.4, 2.4, 5)), ("L", "A", box(-59.6, -2.6, 2.4, 2.4, 5)), ("L", "B", box(59.0, 6, 2.4, 2.4, 5)), ("L", "B", box(59.4, 2.6, 2.4, 2.4, 5)),
        ("S", "A", [(-3 + 3 * math.cos(math.radians(a)) + 3, 3 * math.sin(math.radians(a))) for a in range(0, 360, 60)]),
        ("S", "A", box(-57.6, 24, 2.6, 4.6, -22.6)), ("S", "B", box(57.6, -24.6, 2.6, 4.6, -22.6)),
        ("W", "A", box(-58.1, -40.6, 9, 5.4, -56)), ("W", "A", box(-64.9, 26.7, 9, 5.4, 68)),
        ("W", "B", box(56.1, 40.6, 9, 5.4, -56)), ("W", "B", box(64.9, -27.6, 9, 5.4, 68)),
        ("D", "A", box(-12, 5.5, 1.6, 1)), ("D", "B", box(12, -5.5, 1.6, 1)),
        ("H", "A", box(-5, 30.4, 16, 5.4, 5.5)), ("H", "B", box(3, -30.2, 16, 5.4, 4.5)),
        ("O", "A", box(-6, 10, 6, 4)), ("O", "B", box(6, -10, 6, 4)),
    ],
    "facts": [
        fact("Floors", "Ground and 1 to 9", "confirmed", MEDIA + "uploadedtenderdocument_2025-12-11-15-57-46.pdf"),
        fact("Rooms", "1,194: 640 single and 554 double, 1,748 beds", "confirmed", HOR),
        fact("Parts", "Two, A and B (official papers say block, residents say zone)", "confirmed", MEDIA + "WARDENs_2022-7-15-21-45-16.pdf"),
        fact("Lifts", "8", "confirmed", MEDIA + "uploadedtenderdocument_2025-12-11-15-57-46.pdf"),
        fact("Lift positions", "4 in the centre, 2 at the outer edge of each wing", "reported", "https://pranavsingh99.blogspot.com"),
        fact("Door numbers", "Zone, floor, dash, room: B8-20. One published example", "reported", "https://pranavsingh99.blogspot.com"),
        fact("Drinking water", "Ground, 4th and 7th floors", "reported", "Quora, search summary only"),
        fact("Washrooms", "4 areas on each floor", "reported", "Quora, search summary only"),
        fact("Room positions", "60 for each zone and floor, 57 on the ground floor", "assumed", OURS),
        fact("Single or double", "Which rooms are single is not published; every room allows 2 until staff correct it", "assumed", OURS),
        fact("Which wing is A", "West wing drawn as A", "assumed", OURS),
        fact("Outline", "About 140 by 94 m", "reported", "OpenStreetMap relation 3169451, ODbL"),
    ],
}

CENTRES = {"A": (-29.5, 21.5), "B": (29.5, 28), "C": (6.5, -30.3)}
SHAFTS = {
    "A": [(-43.2, 32.7), (-18.5, 34.9), (-39.5, 7.8), (-15.2, 10.6)],
    "B": [(15.9, 39.4), (39.9, 42.1), (18.8, 14.5), (43.4, 17)],
    "C": [(-7.5, -19.5), (17.5, -17), (-5, -44.2), (20.5, -41)],
}
TILT = -40


def mega_fixed():
    out = [("L", "A", box(-0.5, 25.5, 2.2, 2.2, TILT)), ("O", "C", box(3.2, -11, 6, 3.6))]
    rings = FOOT["MEGA"]
    body = Polygon(ccw(rings[0]), [ccw(r) for r in rings[1:]])
    for code, (cx, cy) in CENTRES.items():
        # Lift, stairs and cooler stand in the ring round the courtyard, on alternate sides.
        for letter, side, off, w, h in (("L", 0, 0, 2.2, 2.2), ("S", 1, 0, 5, 2.6), ("D", 2, 0, 1.6, 0.9), ("H", 3, 0, 7, 3.4)):
            a = math.radians(TILT + 90 * side)
            d = 7.6 + h / 2 + 0.4
            out.append((letter, code, box(cx + math.cos(a) * d, cy + math.sin(a) * d, w, h, TILT + 90 * side - 90)))
        # One washroom beside each corner light well, on the side that faces the courtyard ring.
        for x, y in SHAFTS[code]:
            def toward(k):
                a = math.radians(TILT + 90 * k)
                return (cx - x) * math.cos(a) + (cy - y) * math.sin(a)

            for side in sorted(range(4), key=toward, reverse=True):
                a = math.radians(TILT + 90 * side)
                spot = box(x + math.cos(a) * 4.5, y + math.sin(a) * 4.5, 5.4, 3, TILT + 90 * side - 90)
                if body.contains(Polygon(spot)) and not any(Polygon(spot).intersects(Polygon(p)) for _, _, p in out):
                    out.append(("W", code, spot))
                    break
            else:
                sys.exit(f"MEGA {code}: no room for a washroom by the light well at {x}, {y}")
    return out


MEGA = {
    "code": "MEGA", "name": "Mega Hostel (Kakatiya Hall of Residence, 1K)", "shortName": "Mega", "levels": 7, "floorHeightM": 3.5,
    "partWord": "Block", "parts": [{"code": c, "name": f"Block {i}", "centre": list(CENTRES[c])} for i, c in enumerate("ABC", 1)],
    "owner": lambda c: min(CENTRES, key=lambda k: math.dist((c.x, c.y), CENTRES[k])),
    "no_rooms": [box(3, 0, 9, 13)], "width": 2.9, "depth": 3.7, "min_court": 15, "rooms": 50, "total": 1050,
    "plans": [{"floors": list(range(7)), "water": True}],
    "fixed": mega_fixed(),
    "facts": [
        fact("Floors", "Ground and 1 to 6", "confirmed", MEDIA + "NIT_No_23_2024-11-4-17-34-20.pdf"),
        fact("Rooms", "1,050, listed as single; some are let as double", "confirmed", HOR),
        fact("Blocks", "1, 2 and 3. Official papers name 1 and 3; 2 is implied", "reported", MEDIA + "WARDENs_2022-7-15-21-45-16.pdf"),
        fact("Lifts", "4", "confirmed", MEDIA + "NIT_No_23_2024-11-4-17-34-20.pdf"),
        fact("Door numbers", "Block, floor, two digits: 3001 is Block 3, ground floor", "reported", MEDIA + "Hostel_Room_Booking_Steps_2024-7-18-14-54-51.pdf"),
        fact("Room positions", "50 for each block and floor (1,050 shared out evenly)", "assumed", OURS),
        fact("Washrooms, stairs, coolers", "Nothing published; positions are placeholders", "assumed", OURS),
        fact("Which part is which block", "North-west 1, north-east 2, south 3", "assumed", OURS),
        fact("Outline", "About 112 by 112 m", "reported", "OpenStreetMap relation 5374013, ODbL"),
    ],
}

if __name__ == "__main__":
    build(MEGA)
    build(K18)

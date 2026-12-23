#!/usr/bin/env python3
"""
Fetch and preprocess real 0-540 Ma paleogeographic reconstruction data
from the GPlates Web Service (https://gws.gplates.org/) using the openly
licensed MERDITH2021 plate motion model (Merdith et al., 2021, Earth-Science
Reviews 214:103477, CC BY 4.0).

Outputs compact, 100%-offline JSON bundles in public/data/:
  - keyframes.json: 23 keyframe ages (0..540 Ma) with simplified coastline
    polygons and classified tectonic plate boundaries.
  - plates.json: 2.5-degree global plate-ID lookup grid + exact Euler pole
    and angle finite rotations for every plate ID across all 23 keyframes.
  - presets.json: Exact GPlates-reconstructed 0..540 Ma tracks for the 5
    built-in presets + New Delhi (for benchmark verification), including
    land/underwater classification and crust existence flags.
"""

import json
import math
import os
import sys
import time
import requests

MODEL = "MERDITH2021"
GWS = "https://gws.gplates.org"
KEYFRAMES = [0, 20, 40, 50, 70, 90, 120, 150, 180, 200, 220, 250, 280, 300, 330, 360, 380, 410, 440, 470, 500, 520, 540]

PRESETS = [
    {"id": "niles", "name": "Niles, Michigan", "shortName": "Niles, MI", "region": "USA", "lat": 41.8298, "lon": -86.2542},
    {"id": "tokyo", "name": "Tokyo", "shortName": "Tokyo", "region": "Japan", "lat": 35.6762, "lon": 139.6503},
    {"id": "reykjavik", "name": "Reykjavik", "shortName": "Reykjavik", "region": "Iceland", "lat": 64.1466, "lon": -21.9426},
    {"id": "cairo", "name": "Cairo", "shortName": "Cairo", "region": "Egypt", "lat": 30.0444, "lon": 31.2357},
    {"id": "sydney", "name": "Sydney", "shortName": "Sydney", "region": "Australia", "lat": -33.8688, "lon": 151.2093},
]

BENCHMARK_EXTRA = [
    {"id": "new-delhi", "name": "New Delhi", "shortName": "New Delhi", "region": "India", "lat": 28.6139, "lon": 77.2090},
]

SESSION = requests.Session()
SESSION.headers.update({"User-Agent": "DeepTimeAddressMachine/1.0 (https://github.com/westkitty/deep-time-address-machine)"})


def get_json(url, retries=4, timeout=45):
    for attempt in range(retries):
        try:
            r = SESSION.get(url, timeout=timeout)
            if r.status_code == 200:
                return r.json()
            print(f"  WARN {r.status_code} on {url[:90]}", file=sys.stderr)
        except Exception as e:
            print(f"  WARN attempt {attempt+1} error on {url[:90]}: {e}", file=sys.stderr)
        time.sleep(1.5 * (attempt + 1))
    raise RuntimeError(f"Failed to fetch {url}")


def pt_line_dist_sq(p, a, b):
    dx = b[0] - a[0]
    dy = b[1] - a[1]
    if dx == 0 and dy == 0:
        return (p[0] - a[0]) ** 2 + (p[1] - a[1]) ** 2
    t = max(0.0, min(1.0, ((p[0] - a[0]) * dx + (p[1] - a[1]) * dy) / (dx * dx + dy * dy)))
    px = a[0] + t * dx
    py = a[1] + t * dy
    return (p[0] - px) ** 2 + (p[1] - py) ** 2


def rdp(pts, eps):
    if len(pts) <= 3:
        return pts
    eps_sq = eps * eps
    stack = [(0, len(pts) - 1)]
    keep = [False] * len(pts)
    keep[0] = True
    keep[-1] = True
    while stack:
        s, e = stack.pop()
        max_d = -1.0
        idx = -1
        a, b = pts[s], pts[e]
        for i in range(s + 1, e):
            d = pt_line_dist_sq(pts[i], a, b)
            if d > max_d:
                max_d = d
                idx = i
        if max_d > eps_sq and idx != -1:
            keep[idx] = True
            stack.append((s, idx))
            stack.append((idx, e))
    return [pts[i] for i, k in enumerate(keep) if k]


def ring_area_deg2(ring):
    if len(ring) < 3:
        return 0.0
    area = 0.0
    for i in range(len(ring)):
        x1, y1 = ring[i]
        x2, y2 = ring[(i + 1) % len(ring)]
        area += x1 * y2 - x2 * y1
    return abs(area) * 0.5


def point_in_ring(lon, lat, ring):
    inside = False
    n = len(ring)
    j = n - 1
    for i in range(n):
        xi, yi = ring[i]
        xj, yj = ring[j]
        if ((yi > lat) != (yj > lat)) and (lon < (xj - xi) * (lat - yi) / ((yj - yi) or 1e-12) + xi):
            inside = not inside
        j = i
    return inside


def point_in_polygons(lon, lat, rings):
    for ring in rings:
        if point_in_ring(lon, lat, ring):
            return True
    return False


def classify_boundary(btype):
    t = (btype or "").lower()
    if "subduction" in t:
        return "S"
    if "ridge" in t or "spreading" in t:
        return "R"
    return "O"


def fetch_keyframes():
    keyframes_out = []
    full_rings_by_age = {}
    for age in KEYFRAMES:
        print(f"Fetching keyframe {age} Ma...")
        coast_data = get_json(f"{GWS}/reconstruct/coastlines/?time={age}&model={MODEL}")
        rings = []
        raw_rings_for_pip = []
        for feat in coast_data.get("features", []):
            geom = feat.get("geometry") or {}
            gtype = geom.get("type")
            coords = geom.get("coordinates") or []
            poly_list = []
            if gtype == "Polygon" and coords:
                poly_list = [coords[0]]
            elif gtype == "MultiPolygon":
                poly_list = [p[0] for p in coords if p]
            for ring in poly_list:
                if len(ring) < 4:
                    continue
                area = ring_area_deg2(ring)
                if area < 0.25:
                    continue
                raw_rings_for_pip.append(ring)
                simp = rdp(ring, 0.55)
                if len(simp) < 4:
                    continue
                flat = []
                for p in simp:
                    flat.append(round(p[0], 1))
                    flat.append(round(p[1], 1))
                rings.append(flat)
        full_rings_by_age[age] = raw_rings_for_pip

        bound_data = get_json(f"{GWS}/topology/plate_boundaries/?time={age}&model={MODEL}")
        boundaries = {"S": [], "R": [], "O": []}
        for feat in bound_data.get("features", []):
            geom = feat.get("geometry") or {}
            props = feat.get("properties") or {}
            cls = classify_boundary(props.get("type", ""))
            gtype = geom.get("type")
            coords = geom.get("coordinates") or []
            lines = []
            if gtype == "LineString":
                lines = [coords]
            elif gtype == "MultiLineString":
                lines = coords
            for line in lines:
                if len(line) < 2:
                    continue
                simp = rdp(line, 1.1)
                if len(simp) < 2:
                    continue
                flat = []
                for p in simp:
                    flat.append(round(p[0], 1))
                    flat.append(round(p[1], 1))
                boundaries[cls].append(flat)

        keyframes_out.append({
            "age": age,
            "coastlines": rings,
            "boundaries": boundaries,
        })
        print(f"  {age} Ma: {len(rings)} coastline rings, S={len(boundaries['S'])}, R={len(boundaries['R'])}, O={len(boundaries['O'])}")
    return keyframes_out, full_rings_by_age


def fetch_plate_grid_and_rotations():
    print("Building global 3-degree plate ID lookup grid...")
    step = 3
    lats = list(range(-87, 90, step))   # 59 rows
    lons = list(range(-180, 180, step)) # 120 cols => 7080 points
    all_pts = []
    for lat in lats:
        for lon in lons:
            all_pts.append((lon, lat))

    plate_ids = []
    batch_size = 400
    for i in range(0, len(all_pts), batch_size):
        batch = all_pts[i:i + batch_size]
        pts_str = ",".join(f"{lon},{lat}" for lon, lat in batch)
        res = get_json(f"{GWS}/reconstruct/assign_points_plate_ids/?points={pts_str}&model={MODEL}")
        plate_ids.extend(res)
        if (i // batch_size) % 5 == 0:
            print(f"  Grid batch {i // batch_size + 1}/{(len(all_pts) + batch_size - 1) // batch_size}")

    unique_pids = sorted(set(pid for pid in plate_ids if pid is not None and pid != 0))
    print(f"Found {len(unique_pids)} unique plate IDs on global grid.")

    # Fetch Euler pole & angle finite rotations for all unique plate IDs across all 23 keyframes
    times_str = ",".join(str(a) for a in KEYFRAMES)
    rotations = {}
    pid_batch = 35
    for i in range(0, len(unique_pids), pid_batch):
        chunk = unique_pids[i:i + pid_batch]
        pids_str = ",".join(str(p) for p in chunk)
        res = get_json(f"{GWS}/rotation/get_euler_pole_and_angle/?times={times_str}&pids={pids_str}&model={MODEL}")
        for age in KEYFRAMES:
            age_key = f"{float(age)}"
            age_map = res.get(age_key) or res.get(str(age)) or {}
            for pid in chunk:
                val = age_map.get(str(pid))
                if str(pid) not in rotations:
                    rotations[str(pid)] = {}
                if val and len(val) == 3:
                    rotations[str(pid)][str(age)] = [round(val[0], 4), round(val[1], 4), round(val[2], 4)]
                else:
                    rotations[str(pid)][str(age)] = [90.0, 0.0, 0.0]
        print(f"  Rotations batch {i // pid_batch + 1}/{(len(unique_pids) + pid_batch - 1) // pid_batch}")

    return {
        "model": MODEL,
        "stepDeg": step,
        "latMin": lats[0],
        "latCount": len(lats),
        "lonMin": lons[0],
        "lonCount": len(lons),
        "ages": KEYFRAMES,
        "grid": plate_ids,
        "rotations": rotations,
    }


def fetch_presets(full_rings_by_age):
    print("Fetching exact GPlates tracks for presets + benchmark points...")
    all_places = PRESETS + BENCHMARK_EXTRA
    pts_str = ",".join(f"{p['lon']},{p['lat']}" for p in all_places)
    pids = get_json(f"{GWS}/reconstruct/assign_points_plate_ids/?points={pts_str}&model={MODEL}")

    tracks = {p["id"]: [] for p in all_places}
    for age in KEYFRAMES:
        # With ignore_valid_time=true for continuous host-plate track
        r_all = get_json(f"{GWS}/reconstruct/reconstruct_points/?points={pts_str}&time={age}&model={MODEL}&ignore_valid_time=true")
        # With ignore_valid_time=false to know whether modern local crust existed yet
        r_valid = get_json(f"{GWS}/reconstruct/reconstruct_points/?points={pts_str}&time={age}&model={MODEL}")
        coords_all = r_all.get("coordinates", [])
        coords_valid = r_valid.get("coordinates", [])
        rings = full_rings_by_age[age]

        for idx, place in enumerate(all_places):
            c = coords_all[idx] if idx < len(coords_all) else [place["lon"], place["lat"]]
            cv = coords_valid[idx] if idx < len(coords_valid) else [999.99, 999.99]
            crust_existed = not (abs(cv[0]) > 360 or abs(cv[1]) > 90)
            lon, lat = round(c[0], 4), round(c[1], 4)
            is_land = point_in_polygons(lon, lat, rings)
            tracks[place["id"]].append({
                "age": age,
                "lat": lat,
                "lon": lon,
                "isLand": is_land,
                "crustExisted": crust_existed,
            })

    out_presets = []
    for idx, p in enumerate(PRESETS):
        out_presets.append({
            **p,
            "plateId": pids[idx],
            "track": tracks[p["id"]],
        })

    out_bench = []
    for idx, p in enumerate(BENCHMARK_EXTRA):
        out_bench.append({
            **p,
            "plateId": pids[len(PRESETS) + idx],
            "track": tracks[p["id"]],
        })

    return {"model": MODEL, "ages": KEYFRAMES, "presets": out_presets, "benchmarksExtra": out_bench}


def main():
    out_dir = os.path.join(os.path.dirname(os.path.dirname(os.path.abspath(__file__))), "public", "data")
    os.makedirs(out_dir, exist_ok=True)

    keyframes, full_rings_by_age = fetch_keyframes()
    kf_path = os.path.join(out_dir, "keyframes.json")
    with open(kf_path, "w") as f:
        json.dump({"model": MODEL, "ages": KEYFRAMES, "keyframes": keyframes}, f, separators=(",", ":"))
    print(f"Wrote {kf_path} ({os.path.getsize(kf_path) / 1024:.1f} KB)")

    plates = fetch_plate_grid_and_rotations()
    pl_path = os.path.join(out_dir, "plates.json")
    with open(pl_path, "w") as f:
        json.dump(plates, f, separators=(",", ":"))
    print(f"Wrote {pl_path} ({os.path.getsize(pl_path) / 1024:.1f} KB)")

    presets = fetch_presets(full_rings_by_age)
    pr_path = os.path.join(out_dir, "presets.json")
    with open(pr_path, "w") as f:
        json.dump(presets, f, separators=(",", ":"))
    print(f"Wrote {pr_path} ({os.path.getsize(pr_path) / 1024:.1f} KB)")


if __name__ == "__main__":
    main()

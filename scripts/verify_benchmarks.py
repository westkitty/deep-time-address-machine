#!/usr/bin/env python3
"""
Verify bundled MERDITH2021 paleogeographic plate-rotation data against:
  0. Self-consistency check: Offline Euler-pole finite rotation vs GPlates reconstruct_points
  1. Benchmark 1: Pangaea Assembly (~250 Ma)
  2. Benchmark 2: Devonian Equatorial/Subtropical North America (~380 Ma)
  3. Benchmark 3: India-Asia Collision (~50 Ma)
Writes docs/BENCHMARK_VERIFICATION.md and artifacts/benchmark-verification.md.
"""

import json
import math
import os
import shutil

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
DATA_DIR = os.path.join(ROOT, "public", "data")

def latlon_to_vec(lat_deg, lon_deg):
    lat = math.radians(lat_deg)
    lon = math.radians(lon_deg)
    return (math.cos(lat) * math.cos(lon), math.cos(lat) * math.sin(lon), math.sin(lat))

def vec_to_latlon(v):
    x, y, z = v
    z = max(-1.0, min(1.0, z))
    return math.degrees(math.asin(z)), math.degrees(math.atan2(y, x))

def rotate_point_euler(lat_deg, lon_deg, pole_lat, pole_lon, angle_deg):
    p = latlon_to_vec(lat_deg, lon_deg)
    k = latlon_to_vec(pole_lat, pole_lon)
    theta = math.radians(angle_deg)
    c = math.cos(theta)
    s = math.sin(theta)
    kxp = (k[1]*p[2] - k[2]*p[1], k[2]*p[0] - k[0]*p[2], k[0]*p[1] - k[1]*p[0])
    kdp = k[0]*p[0] + k[1]*p[1] + k[2]*p[2]
    v = (p[0]*c + kxp[0]*s + k[0]*kdp*(1.0 - c), p[1]*c + kxp[1]*s + k[1]*kdp*(1.0 - c), p[2]*c + kxp[2]*s + k[2]*kdp*(1.0 - c))
    return vec_to_latlon(v)

def great_circle_km(lat1, lon1, lat2, lon2):
    p1 = latlon_to_vec(lat1, lon1)
    p2 = latlon_to_vec(lat2, lon2)
    dot = max(-1.0, min(1.0, p1[0]*p2[0] + p1[1]*p2[1] + p1[2]*p2[2]))
    return 6371.0 * math.acos(dot)

def angular_dist_deg(lat1, lon1, lat2, lon2):
    p1 = latlon_to_vec(lat1, lon1)
    p2 = latlon_to_vec(lat2, lon2)
    dot = max(-1.0, min(1.0, p1[0]*p2[0] + p1[1]*p2[1] + p1[2]*p2[2]))
    return math.degrees(math.acos(dot))

def main():
    with open(os.path.join(DATA_DIR, "presets.json")) as f:
        presets_data = json.load(f)
    with open(os.path.join(DATA_DIR, "plates.json")) as f:
        plates_data = json.load(f)

    places = {p["id"]: p for p in (presets_data["presets"] + presets_data["benchmarksExtra"])}
    def track_at(place_id, age):
        for pt in places[place_id]["track"]:
            if pt["age"] == age:
                return pt
        raise KeyError(f"{place_id} at {age} Ma")

    max_err_deg = 0.0
    checked = 0
    for pid_key, p in places.items():
        plate_id = str(p["plateId"])
        rot_map = plates_data["rotations"].get(plate_id)
        if not rot_map:
            continue
        for pt in p["track"]:
            age = str(pt["age"])
            pole_lon, pole_lat, angle_deg = rot_map[age]
            rlat, rlon = rotate_point_euler(p["lat"], p["lon"], pole_lat, pole_lon, angle_deg)
            err = angular_dist_deg(rlat, rlon, pt["lat"], pt["lon"])
            max_err_deg = max(max_err_deg, err)
            checked += 1

    math_pass = max_err_deg < 0.05

    niles_0, cairo_0, reyk_0 = track_at("niles", 0), track_at("cairo", 0), track_at("reykjavik", 0)
    niles_250, cairo_250, reyk_250 = track_at("niles", 250), track_at("cairo", 250), track_at("reykjavik", 250)
    d_nc_0 = great_circle_km(niles_0["lat"], niles_0["lon"], cairo_0["lat"], cairo_0["lon"])
    d_nc_250 = great_circle_km(niles_250["lat"], niles_250["lon"], cairo_250["lat"], cairo_250["lon"])
    d_nr_0 = great_circle_km(niles_0["lat"], niles_0["lon"], reyk_0["lat"], reyk_0["lon"])
    d_nr_250 = great_circle_km(niles_250["lat"], niles_250["lon"], reyk_250["lat"], reyk_250["lon"])
    b1_pass = (d_nc_250 < d_nc_0 * 0.65) and (d_nr_250 < d_nr_0 * 0.70)

    niles_380 = track_at("niles", 380)
    b2_pass = (-30.0 <= niles_380["lat"] <= 5.0)

    delhi_120 = track_at("new-delhi", 120)
    delhi_90 = track_at("new-delhi", 90)
    delhi_50 = track_at("new-delhi", 50)
    delhi_0 = track_at("new-delhi", 0)
    shift = delhi_50["lat"] - delhi_120["lat"]
    b3_pass = (delhi_120["lat"] < -25.0) and (delhi_50["lat"] > 0.0) and (shift > 35.0)

    all_pass = math_pass and b1_pass and b2_pass and b3_pass

    lines = [
        "# Paleocoordinate Benchmark Verification Report",
        "",
        "- **Plate Model:** `MERDITH2021` (Merdith et al., 2021, *Earth-Science Reviews* 214:103477, CC BY 4.0)",
        "- **Source Service:** GPlates Web Service (`https://gws.gplates.org/`)",
        f"- **Overall Result:** **{'PASS' if all_pass else 'FAIL'}**",
        "",
        "---",
        "",
        "## 0. Offline Euler-Pole Rotation Engine Verification",
        "",
        f"Checked **{checked}** reconstructed points across all bundled locations and all 23 keyframes (0-540 Ma), comparing our offline Euler-pole engine (`public/data/plates.json`) against direct GPlates `reconstruct_points` output (`public/data/presets.json`).",
        "",
        f"- **Max angular discrepancy:** `{max_err_deg:.5f} deg` (threshold `< 0.05 deg`)",
        f"- **Status:** **{'PASS' if math_pass else 'FAIL'}**",
        "",
        "---",
        "",
        "## Benchmark 1: Pangaea Assembly (~250 Ma, Permian-Triassic)",
        "",
        "**Geological expectation:** At ~250 Ma, North America (Laurentia), North Africa (Gondwana), and Western Eurasia were sutured inside the supercontinent Pangaea with the modern Atlantic Ocean closed.",
        "",
        "| Pair | Separation Today (0 Ma) | Separation at 250 Ma | Reduction |",
        "| --- | ---: | ---: | ---: |",
        f"| Niles, MI <-> Cairo, Egypt | {d_nc_0:,.0f} km | {d_nc_250:,.0f} km | {(1 - d_nc_250/d_nc_0)*100:.1f}% |",
        f"| Niles, MI <-> Reykjavik host margin (Plate 301) | {d_nr_0:,.0f} km | {d_nr_250:,.0f} km | {(1 - d_nr_250/d_nr_0)*100:.1f}% |",
        "",
        f"- **250 Ma Positions:** Niles, MI `{niles_250['lat']:+.2f} deg, {niles_250['lon']:+.2f} deg` (land={niles_250['isLand']}); Cairo `{cairo_250['lat']:+.2f} deg, {cairo_250['lon']:+.2f} deg` (land={cairo_250['isLand']}); Reykjavik host margin `{reyk_250['lat']:+.2f} deg, {reyk_250['lon']:+.2f} deg`.",
        f"- **Status:** **{'PASS' if b1_pass else 'FAIL'}**",
        "",
        "---",
        "",
        "## Benchmark 2: Devonian Equatorial/Subtropical North America (~380 Ma)",
        "",
        "**Geological expectation:** During the Late Devonian (~380 Ma), Laurentia (including Michigan) sat in the southern tropics/subtropics (within ~0 to 30 deg S), matching the Devonian tropical carbonate reef belt.",
        "",
        f"- **Modern Niles, Michigan (0 Ma):** `{niles_0['lat']:+.2f} deg lat, {niles_0['lon']:+.2f} deg lon`",
        f"- **Devonian Niles, Michigan (380 Ma):** `{niles_380['lat']:+.2f} deg lat, {niles_380['lon']:+.2f} deg lon`",
        f"- **Latitude shift:** `{abs(niles_0['lat'] - niles_380['lat']):.2f} deg` south of modern position",
        f"- **Status:** **{'PASS' if b2_pass else 'FAIL'}**",
        "",
        "---",
        "",
        "## Benchmark 3: India-Asia Collision (~50 Ma, Early Eocene)",
        "",
        "**Geological expectation:** The Indian Plate rifted from Gondwana and raced northward from southern mid-latitudes (120-90 Ma) into the Northern Hemisphere, initiating continental collision with Eurasia by ~50 Ma.",
        "",
        "| Age | New Delhi Reconstructed Latitude | Reconstructed Longitude |",
        "| --- | ---: | ---: |",
        f"| 120 Ma (Early Cretaceous) | `{delhi_120['lat']:+.2f} deg` | `{delhi_120['lon']:+.2f} deg` |",
        f"| 90 Ma (Late Cretaceous) | `{delhi_90['lat']:+.2f} deg` | `{delhi_90['lon']:+.2f} deg` |",
        f"| 50 Ma (Early Eocene - Collision Onset) | `{delhi_50['lat']:+.2f} deg` | `{delhi_50['lon']:+.2f} deg` |",
        f"| 0 Ma (Present) | `{delhi_0['lat']:+.2f} deg` | `{delhi_0['lon']:+.2f} deg` |",
        "",
        f"- **Northward latitude migration (120 Ma -> 50 Ma):** `+{shift:.2f} deg` (~{shift*111.1:,.0f} km in 70 Myr, ~{(shift*111.1/70.0)*0.1:.1f} cm/yr)",
        f"- **Status:** **{'PASS' if b3_pass else 'FAIL'}**",
    ]
    report = "\n".join(lines) + "\n"
    docs_path = os.path.join(ROOT, "docs", "BENCHMARK_VERIFICATION.md")
    art_path = os.path.join(ROOT, "artifacts", "benchmark-verification.md")
    with open(docs_path, "w") as f:
        f.write(report)
    shutil.copyfile(docs_path, art_path)
    print(report)
    if not all_pass:
        raise SystemExit(1)

if __name__ == "__main__":
    main()
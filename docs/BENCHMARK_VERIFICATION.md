# Paleocoordinate Benchmark Verification Report

- **Plate Model:** `MERDITH2021` (Merdith et al., 2021, *Earth-Science Reviews* 214:103477, CC BY 4.0)
- **Source Service:** GPlates Web Service (`https://gws.gplates.org/`)
- **Overall Result:** **PASS**

---

## 0. Offline Euler-Pole Rotation Engine Verification

Checked **115** reconstructed points across all bundled locations and all 23 keyframes (0-540 Ma), comparing our offline Euler-pole engine (`public/data/plates.json`) against direct GPlates `reconstruct_points` output (`public/data/presets.json`).

- **Max angular discrepancy:** `0.00013 deg` (threshold `< 0.05 deg`)
- **Status:** **PASS**

---

## Benchmark 1: Pangaea Assembly (~250 Ma, Permian-Triassic)

**Geological expectation:** At ~250 Ma, North America (Laurentia), North Africa (Gondwana), and Western Eurasia were sutured inside the supercontinent Pangaea with the modern Atlantic Ocean closed.

| Pair | Separation Today (0 Ma) | Separation at 250 Ma | Reduction |
| --- | ---: | ---: | ---: |
| Niles, MI <-> Cairo, Egypt | 9,777 km | 6,065 km | 38.0% |
| Niles, MI <-> Reykjavik host margin (Plate 301) | 4,690 km | 2,906 km | 38.0% |

- **250 Ma Positions:** Niles, MI `+12.09 deg, -14.98 deg` (land=True); Cairo `-11.51 deg, +34.55 deg` (land=True); Reykjavik host margin `+28.68 deg, +6.69 deg`.
- **Status:** **PASS**

---

## Benchmark 2: Devonian Equatorial/Subtropical North America (~380 Ma)

**Geological expectation:** During the Late Devonian (~380 Ma), Laurentia (including Michigan) sat in the southern tropics/subtropics (within ~0 to 30 deg S), matching the Devonian tropical carbonate reef belt.

- **Modern Niles, Michigan (0 Ma):** `+41.83 deg lat, -86.25 deg lon`
- **Devonian Niles, Michigan (380 Ma):** `-27.01 deg lat, -67.45 deg lon`
- **Latitude shift:** `68.84 deg` south of modern position
- **Status:** **PASS**

---

## Benchmark 3: India-Asia Collision (~50 Ma, Early Eocene)

**Geological expectation:** The Indian Plate rifted from Gondwana and raced northward from southern mid-latitudes (120-90 Ma) into the Northern Hemisphere, initiating continental collision with Eurasia by ~50 Ma.

| Age | New Delhi Reconstructed Latitude | Reconstructed Longitude |
| --- | ---: | ---: |
| 120 Ma (Early Cretaceous) | `-36.78 deg` | `+56.01 deg` |
| 90 Ma (Late Cretaceous) | `-29.25 deg` | `+61.51 deg` |
| 50 Ma (Early Eocene - Collision Onset) | `+3.32 deg` | `+72.68 deg` |
| 0 Ma (Present) | `+28.61 deg` | `+77.21 deg` |

- **Northward latitude migration (120 Ma -> 50 Ma):** `+40.09 deg` (~4,454 km in 70 Myr, ~6.4 cm/yr)
- **Status:** **PASS**

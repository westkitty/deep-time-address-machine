# The Deep-Time Address Machine

An interactive 3D paleogeographic globe that tracks any modern location on Earth backward across **540 million years** of real plate tectonic reconstructions — from the Cambrian to Today.

**Live App:** https://westkitty.github.io/deep-time-address-machine/

## Highlights
- **Real Openly Licensed 540-Ma Plate Model:** Built from 23 simplified keyframe snapshots (0–540 Ma) of the peer-reviewed `MERDITH2021` full-plate model (Merdith et al., 2021, *Earth-Science Reviews*, CC BY 4.0) via the GPlates Web Service.
- **100% Offline Presets + Local Rotation Engine:** Instant one-tap presets (**Niles, Michigan**, **Tokyo**, **Reykjavik**, **Cairo**, **Sydney**) plus a bundled 3° global plate-ID grid and 389 plate Euler-pole finite rotations (verified to `< 0.0002°` against GPlates `reconstruct_points`).
- **Any-Place Search:** Search any city or landmark via OpenStreetMap Nominatim (rate-limited, ODbL 1.0) and compute its full 0–540 Ma track locally.
- **3D Globe & Ride Hometown Mode:** Smoothly crossfaded keyframe coastlines, glowing 3D tectonic plate boundaries (subduction zones & mid-ocean ridges), Equator & Tropics graticule, pulsing location beacon, 540-Ma drift trail, and Camera-Lock ("Ride Hometown").
- **Honest "Right Here, Back Then" Era Cards:** Reconstructed ancient latitude/longitude, land vs. marine setting, climate band, strictly sourced global ICS period organisms (no invented local fossils), and explicit keyframe vs. interpolated badges.

## Documentation & Verification
- [Dataset Sources, Licenses & Attribution](docs/DATASET_ATTRIBUTION.md)
- [3-Benchmark Paleocoordinate Verification Report](docs/BENCHMARK_VERIFICATION.md)

## Development
```bash
npm install
npm run dev
npm run build
```

# Dataset Sources, Licenses & Attribution

**The Deep-Time Address Machine** uses exclusively openly licensed, peer-reviewed paleogeographic plate-reconstruction datasets and open geographic services. No paleocoordinates, plate boundaries, or local fossils are fabricated.

---

## 1. Global Plate Tectonic & Paleogeographic Model (`MERDITH2021`)

- **Model Identifier:** `MERDITH2021` (1000 Ma – 0 Ma full-plate topological model; this application bundles the Phanerozoic 540 Ma – 0 Ma span)
- **Primary Peer-Reviewed Citation:**
  > Merdith, A. S., Williams, S. E., Collins, A. S., Tetley, M. G., Mulder, J. A., Blades, M. L., Young, A., Armistead, S. E., Cannon, J., Zahirovic, S., & Müller, R. D. (2021). Extending full-plate tectonic models into deep time: Linking the Neoproterozoic and the Phanerozoic. *Earth-Science Reviews*, 214, 103477. https://doi.org/10.1016/j.earscirev.2020.103477
- **Data Archive (Zenodo):** https://doi.org/10.5281/zenodo.4485738
- **License:** Creative Commons Attribution 4.0 International (**CC BY 4.0**) — https://creativecommons.org/licenses/by/4.0/
- **Access Endpoint Used for Preprocessing:** GPlates Web Service (`https://gws.gplates.org/`), operated by the EarthByte Group, University of Sydney.
  - Coastlines: `/reconstruct/coastlines/?time=<Ma>&model=MERDITH2021`
  - Topological plate boundaries: `/topology/plate_boundaries/?time=<Ma>&model=MERDITH2021`
  - Plate ID assignment: `/reconstruct/assign_points_plate_ids/?points=...&model=MERDITH2021`
  - Finite rotation Euler poles & angles: `/rotation/get_euler_pole_and_angle/?times=...&pids=...&model=MERDITH2021`
  - Exact point reconstructions (presets & benchmarks): `/reconstruct/reconstruct_points/?points=...&time=<Ma>&model=MERDITH2021`

### Preprocessing & Simplification Transparency
- **Bundled Keyframes (23 exact snapshots, 0–540 Ma):** `0, 20, 40, 50, 70, 90, 120, 150, 180, 200, 220, 250, 280, 300, 330, 360, 380, 410, 440, 470, 500, 520, 540 Ma`.
- **Coastline Simplification:** Ramer–Douglas–Peucker simplification (`0.55°` tolerance), tiny polygons `< 0.25 deg²` omitted for fast offline rendering, coordinates rounded to `0.1°`.
- **Plate Boundary Simplification:** Ramer–Douglas–Peucker simplification (`1.1°` tolerance), classified directly from GPlates `properties.type` into Subduction Zones, Mid-Ocean Ridges / Spreading Centers, and Transform / Other Boundaries.
- **Offline Plate Lookup & Rotation:** A 3° global plate-ID grid (`7,080` samples) plus exact `MERDITH2021` Euler poles and angles for all `389` plate IDs across all 23 keyframes are bundled in `public/data/plates.json` so both presets and searched places rotate instantaneously offline.
- **Interpolation Disclosure:** When the user scrubs to an age strictly between two keyframes (for example, `235 Ma` between `250 Ma` and `220 Ma`):
  - The tracked location's paleocoordinates are spherically interpolated (SLERP) along the great circle between the bracketing keyframe positions.
  - The 3D globe's coastline texture and tectonic plate-boundary lines are visually crossfaded between the two bracketing keyframe snapshots.
  - The UI explicitly labels whether the current view is an **Exact Keyframe** or **Interpolated between X Ma & Y Ma**.

---

## 2. Geological Time Scale & Era Lifeforms Context

- **Geological Period Boundaries (Ma):** International Chronostratigraphic Chart, International Commission on Stratigraphy (ICS) — https://stratigraphy.org/chart (CC BY 4.0).
- **Notable Period Organisms ("Right Here, Back Then" Cards):** Strictly globally documented, peer-reviewed period-level fauna and flora (e.g., Cambrian trilobites & anomalocaridids; Devonian placoderms, ammonoids, early tetrapods & *Archaeopteris* forests; Carboniferous lycopsid coal swamps; Permian synapsids; Triassic–Cretaceous archosaurs, dinosaurs, ammonites, early angiosperms; Cenozoic mammals). **No local site-specific fossils are invented or claimed for any user's town.**

---

## 3. Geocoding Service (Online Place Search Only)

- **Service:** OpenStreetMap Nominatim (`https://nominatim.openstreetmap.org/search`)
- **Data License:** Open Database License (**ODbL 1.0**) — © OpenStreetMap contributors (https://www.openstreetmap.org/copyright).
- **Usage Policy Compliance:** Client-side rate limited to `<= 1 request/second`, interactive user-initiated search only, proper `Accept` and referrer headers, and zero calls required for the 5 bundled offline presets.

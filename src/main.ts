import './style.css';
import type { ActivePlace, KeyframesDataset, PlatesDataset, PresetsDataset } from './types';
import { GEOLOGICAL_PERIODS, getClimateBand, getPeriodForAge } from './data/eras';
import { buildTrackForLocation, formatLat, formatLon, interpolateTrackAtAge } from './engine/paleoMath';
import { geocodePlace } from './engine/nominatim';
import { GlobeRenderer } from './globe/GlobeRenderer';

const BASE = import.meta.env.BASE_URL;

async function bootstrap(): Promise<void> {
  const [keyframes, plates, presetsData] = (await Promise.all([
    fetch(`${BASE}data/keyframes.json`).then((r) => r.json()),
    fetch(`${BASE}data/plates.json`).then((r) => r.json()),
    fetch(`${BASE}data/presets.json`).then((r) => r.json()),
  ])) as [KeyframesDataset, PlatesDataset, PresetsDataset];

  const canvasHost = document.getElementById('canvas-host')!;
  const globe = new GlobeRenderer(canvasHost, keyframes);

  const presets: ActivePlace[] = presetsData.presets.map((p) => ({
    id: p.id,
    name: p.name,
    shortName: p.shortName,
    region: p.region,
    modernLat: p.lat,
    modernLon: p.lon,
    plateId: p.plateId,
    isPreset: true,
    track: p.track,
  }));

  let activePlace: ActivePlace = presets[0]; // Niles, Michigan default
  let currentMa = 0; // 0 = Today, 540 = Cambrian
  let cameraLocked = true;
  let boundariesVisible = true;
  let isPlaying = false;
  const speeds = [0.5, 1, 2];
  let speedIdx = 1;

  // DOM refs
  const presetsRow = document.getElementById('presets-row')!;
  const searchForm = document.getElementById('search-form') as HTMLFormElement;
  const searchInput = document.getElementById('search-input') as HTMLInputElement;
  const searchStatus = document.getElementById('search-status')!;
  const btnCameraLock = document.getElementById('btn-camera-lock')!;
  const btnBoundaries = document.getElementById('btn-boundaries')!;
  const btnPlay = document.getElementById('btn-play')!;
  const btnSpeed = document.getElementById('btn-speed')!;
  const timeSlider = document.getElementById('time-slider') as HTMLInputElement;
  const eraBandsEl = document.getElementById('era-bands')!;
  const infoCard = document.getElementById('info-card')!;
  const btnCollapse = document.getElementById('btn-card-collapse')!;

  const cardPlace = document.getElementById('card-place')!;
  const cardAge = document.getElementById('card-age')!;
  const cardEra = document.getElementById('card-era')!;
  const cardInterp = document.getElementById('card-interp')!;
  const cardLat = document.getElementById('card-lat')!;
  const cardLon = document.getElementById('card-lon')!;
  const cardSurface = document.getElementById('card-surface')!;
  const cardClimate = document.getElementById('card-climate')!;
  const cardCrustNote = document.getElementById('card-crust-note')!;
  const cardWorld = document.getElementById('card-world')!;
  const cardOrganisms = document.getElementById('card-organisms')!;
  const timelineReadout = document.getElementById('timeline-readout')!;

  // Slider maps left=540 Ma (value 0) to right=0 Ma (value 540) so moving left->right travels forward in time
  const maToSlider = (ma: number) => String(540 - ma);
  const sliderToMa = (val: string) => Math.max(0, Math.min(540, 540 - Number(val)));

  // Build geological era color bands (left = 540 Ma Cambrian, right = 0 Ma Quaternary)
  for (const period of GEOLOGICAL_PERIODS) {
    const span = Math.min(540, period.startMa) - Math.max(0, period.endMa);
    const pct = (span / 540) * 100;
    const div = document.createElement('div');
    div.className = 'era-band';
    div.style.width = `${pct}%`;
    div.style.background = period.color;
    div.title = `${period.name} (${period.startMa}–${period.endMa} Ma)`;
    div.textContent = pct > 5.5 ? period.name.slice(0, pct > 9 ? 12 : 4) : '';
    const midMa = Math.round(((Math.min(540, period.startMa) + Math.max(0, period.endMa)) / 2));
    div.addEventListener('click', () => {
      setPlaying(false);
      setMa(midMa);
    });
    eraBandsEl.appendChild(div);
  }

  // Render preset chips
  const renderPresetChips = () => {
    presetsRow.innerHTML = '';
    for (const p of presets) {
      const btn = document.createElement('button');
      btn.type = 'button';
      btn.className = `preset-chip ${activePlace.id === p.id ? 'active' : ''}`;
      btn.textContent = p.shortName;
      btn.dataset.presetId = p.id;
      btn.addEventListener('click', () => selectPlace(p));
      presetsRow.appendChild(btn);
    }
  };

  let statusTimer = 0;
  const showStatus = (msg: string, durationMs = 4000) => {
    searchStatus.textContent = msg;
    searchStatus.classList.remove('hidden');
    window.clearTimeout(statusTimer);
    if (durationMs > 0) {
      statusTimer = window.setTimeout(() => searchStatus.classList.add('hidden'), durationMs);
    }
  };

  const renderAtAge = (ma: number) => {
    currentMa = Math.max(0, Math.min(540, ma));
    timeSlider.value = maToSlider(currentMa);

    const state = interpolateTrackAtAge(activePlace.track, currentMa);
    const period = getPeriodForAge(currentMa);
    const climateBand = getClimateBand(Math.abs(state.lat), period.regime);

    globe.updateState(state);

    // Update "Right Here, Back Then" card
    cardPlace.textContent = activePlace.name;
    cardAge.textContent = currentMa < 0.5 ? '0 Ma (Today)' : `${currentMa.toFixed(currentMa % 1 === 0 ? 0 : 1)} Ma`;
    cardEra.textContent = period.name;
    cardEra.style.background = period.color;

    cardInterp.textContent = state.keyframeStatus;
    cardInterp.className = `interp-badge ${state.isExactKeyframe ? '' : 'interpolated'}`;

    cardLat.textContent = formatLat(state.lat);
    cardLon.textContent = formatLon(state.lon);

    if (state.isLand) {
      cardSurface.textContent = 'Inland · Continental';
      cardSurface.className = 'metric-val land';
    } else {
      cardSurface.textContent = 'Underwater · Marine';
      cardSurface.className = 'metric-val water';
    }

    cardClimate.textContent = climateBand;

    if (!state.crustExisted) {
      cardCrustNote.textContent = `Note: Modern local crust at ${activePlace.shortName} had not yet formed at ${Math.round(currentMa)} Ma; tracking its host tectonic plate (Plate ${activePlace.plateId}).`;
      cardCrustNote.classList.remove('hidden');
    } else {
      cardCrustNote.classList.add('hidden');
    }

    cardWorld.textContent = `${period.regime} world · ${period.worldSummary}`;
    cardOrganisms.innerHTML = period.organisms.map((o) => `<li>${o}</li>`).join('');
    timelineReadout.textContent = `${period.name} · ${Math.round(currentMa)} Ma`;

    // Update read-only telemetry for Playwright verification
    window.__DEEP_TIME__ = {
      ready: true,
      currentMa,
      activePlace: activePlace.name,
      activePlaceId: activePlace.id,
      paleolat: Number(state.lat.toFixed(3)),
      paleolon: Number(state.lon.toFixed(3)),
      isLand: state.isLand,
      crustExisted: state.crustExisted,
      cameraLocked,
      boundariesVisible,
      keyframeStatus: state.keyframeStatus,
      eraName: period.name,
      setMa: (nextMa: number) => {
        setPlaying(false);
        setMa(nextMa);
        if (cameraLocked) globe.snapCameraToBeacon();
      },
      selectPreset: (id: string) => {
        const found = presets.find((p) => p.id === id);
        if (found) selectPlace(found);
      },
      setCameraLock: (locked: boolean) => setCameraLock(locked),
      setBoundariesVisible: (visible: boolean) => setBoundariesVisible(visible),
      setPlaying: (playing: boolean) => setPlaying(playing),
    };
  };

  const setMa = (ma: number) => renderAtAge(ma);

  const selectPlace = (place: ActivePlace) => {
    activePlace = place;
    globe.setTrack(place.track);
    renderPresetChips();
    renderAtAge(currentMa);
    if (cameraLocked) globe.snapCameraToBeacon();
  };

  const setCameraLock = (locked: boolean) => {
    cameraLocked = locked;
    globe.setCameraLock(locked);
    btnCameraLock.classList.toggle('active', locked);
    btnCameraLock.setAttribute('aria-pressed', String(locked));
    if (locked) globe.snapCameraToBeacon();
    renderAtAge(currentMa);
  };

  const setBoundariesVisible = (visible: boolean) => {
    boundariesVisible = visible;
    globe.setBoundariesVisible(visible);
    btnBoundaries.classList.toggle('active', visible);
    btnBoundaries.setAttribute('aria-pressed', String(visible));
    renderAtAge(currentMa);
  };

  const setPlaying = (playing: boolean) => {
    isPlaying = playing;
    btnPlay.textContent = playing ? '❚❚ Pause' : '▶ Play';
  };

  // Wire controls
  timeSlider.addEventListener('input', () => {
    setPlaying(false);
    setMa(sliderToMa(timeSlider.value));
  });

  btnCameraLock.addEventListener('click', () => setCameraLock(!cameraLocked));
  btnBoundaries.addEventListener('click', () => setBoundariesVisible(!boundariesVisible));

  btnPlay.addEventListener('click', () => {
    if (!isPlaying && currentMa <= 0.5) {
      setMa(540);
    }
    setPlaying(!isPlaying);
  });

  btnSpeed.addEventListener('click', () => {
    speedIdx = (speedIdx + 1) % speeds.length;
    btnSpeed.textContent = `${speeds[speedIdx]}×`;
  });

  document.querySelectorAll('#quick-jumps button').forEach((btn) => {
    btn.addEventListener('click', () => {
      const ma = Number((btn as HTMLElement).dataset.ma || '0');
      setPlaying(false);
      setMa(ma);
    });
  });

  btnCollapse.addEventListener('click', () => {
    infoCard.classList.toggle('collapsed');
    btnCollapse.textContent = infoCard.classList.contains('collapsed') ? '▴' : '▾';
  });

  // Start collapsed on narrow mobile screens so the 3D globe shines immediately
  if (window.innerWidth <= 768) {
    infoCard.classList.add('collapsed');
    btnCollapse.textContent = '▴';
  }

  searchForm.addEventListener('submit', async (e) => {
    e.preventDefault();
    const q = searchInput.value.trim();
    if (!q) return;
    showStatus(`Locating "${q}" via Nominatim…`, 0);
    try {
      const geo = await geocodePlace(q);
      const { plateId, track } = buildTrackForLocation(geo.lat, geo.lon, plates, keyframes);
      const customPlace: ActivePlace = {
        id: `custom-${Date.now()}`,
        name: geo.name,
        shortName: geo.shortName,
        region: geo.region,
        modernLat: geo.lat,
        modernLon: geo.lon,
        plateId,
        isPreset: false,
        track,
      };
      selectPlace(customPlace);
      showStatus(`Tracking ${geo.name} on Plate ${plateId} across 540 Ma (computed locally).`, 4500);
    } catch (err) {
      showStatus(err instanceof Error ? err.message : 'Search failed.', 5000);
    }
  });

  // Playback loop (advances from 540 Ma toward 0 Ma)
  let lastFrame = performance.now();
  const tick = (now: number) => {
    const dt = Math.min(0.1, (now - lastFrame) / 1000);
    lastFrame = now;
    if (isPlaying) {
      const maPerSec = 14 * speeds[speedIdx];
      const next = currentMa - dt * maPerSec;
      if (next <= 0) {
        setMa(0);
        setPlaying(false);
      } else {
        setMa(next);
      }
    }
    requestAnimationFrame(tick);
  };
  requestAnimationFrame(tick);

  // Initial load: Niles, Michigan at 0 Ma
  selectPlace(activePlace);
  globe.snapCameraToBeacon();
}

bootstrap().catch((err) => {
  console.error('Failed to initialize Deep-Time Address Machine:', err);
});

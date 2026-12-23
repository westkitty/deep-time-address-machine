export interface BoundaryGroups {
  S: number[][]; // Subduction zones (flat [lon, lat, lon, lat, ...])
  R: number[][]; // Mid-ocean ridges / spreading centers
  O: number[][]; // Transform / other boundaries
}

export interface KeyframeSnapshot {
  age: number;
  coastlines: number[][]; // array of polygon rings (flat [lon, lat, ...])
  boundaries: BoundaryGroups;
}

export interface KeyframesDataset {
  model: string;
  ages: number[];
  keyframes: KeyframeSnapshot[];
}

export interface PlatesDataset {
  model: string;
  stepDeg: number;
  latMin: number;
  latCount: number;
  lonMin: number;
  lonCount: number;
  ages: number[];
  grid: number[];
  rotations: Record<string, Record<string, [number, number, number]>>;
}

export interface TrackPoint {
  age: number;
  lat: number;
  lon: number;
  isLand: boolean;
  crustExisted: boolean;
}

export interface PresetPlace {
  id: string;
  name: string;
  shortName: string;
  region: string;
  lat: number;
  lon: number;
  plateId: number;
  track: TrackPoint[];
}

export interface PresetsDataset {
  model: string;
  ages: number[];
  presets: PresetPlace[];
  benchmarksExtra: PresetPlace[];
}

export interface ActivePlace {
  id: string;
  name: string;
  shortName: string;
  region: string;
  modernLat: number;
  modernLon: number;
  plateId: number;
  isPreset: boolean;
  track: TrackPoint[];
}

export interface InterpolatedState {
  age: number;
  lat: number;
  lon: number;
  isLand: boolean;
  crustExisted: boolean;
  isExactKeyframe: boolean;
  keyframeIndexA: number;
  keyframeIndexB: number;
  ageA: number;
  ageB: number;
  blend: number; // 0 = ageA (younger), 1 = ageB (older)
  keyframeStatus: string;
}

export interface DeepTimeTelemetry {
  ready: boolean;
  currentMa: number;
  activePlace: string;
  activePlaceId: string;
  paleolat: number;
  paleolon: number;
  isLand: boolean;
  crustExisted: boolean;
  cameraLocked: boolean;
  boundariesVisible: boolean;
  keyframeStatus: string;
  eraName: string;
  setMa: (ma: number) => void;
  selectPreset: (id: string) => void;
  setCameraLock: (locked: boolean) => void;
  setBoundariesVisible: (visible: boolean) => void;
  setPlaying: (playing: boolean) => void;
}

declare global {
  interface Window {
    __DEEP_TIME__?: DeepTimeTelemetry;
  }
}

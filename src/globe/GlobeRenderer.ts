import * as THREE from 'three';
import { OrbitControls } from 'three/examples/jsm/controls/OrbitControls.js';
import type { InterpolatedState, KeyframesDataset, KeyframeSnapshot, TrackPoint } from '../types';
import { interpolateTrackAtAge, latLonToVec3 } from '../engine/paleoMath';

const TEX_W = 1024;
const TEX_H = 512;

export class GlobeRenderer {
  private container: HTMLElement;
  private scene: THREE.Scene;
  private camera: THREE.PerspectiveCamera;
  private renderer: THREE.WebGLRenderer;
  private controls: OrbitControls;

  private keyframes: KeyframesDataset;
  private textureCache = new Map<number, THREE.CanvasTexture>();
  private boundaryCache = new Map<number, { group: THREE.Group; materials: THREE.LineBasicMaterial[] }>();
  private boundaryHost = new THREE.Group();

  private globeMaterial: THREE.ShaderMaterial;
  private beaconGroup = new THREE.Group();
  private pulseRing1!: THREE.Mesh;
  private pulseRing2!: THREE.Mesh;
  private trailLine: THREE.Line | null = null;

  private cameraLocked = true;
  private boundariesVisible = true;
  private targetDir = new THREE.Vector3(0, 0, 1);
  private currentIdxA = -1;
  private currentIdxB = -1;
  private rafId = 0;
  private clock = new THREE.Clock();

  constructor(container: HTMLElement, keyframes: KeyframesDataset) {
    this.container = container;
    this.keyframes = keyframes;

    this.scene = new THREE.Scene();

    const width = container.clientWidth || window.innerWidth;
    const height = container.clientHeight || window.innerHeight;
    this.camera = new THREE.PerspectiveCamera(42, width / height, 0.05, 100);
    const initDist = (width / height) < 0.8 ? 4.65 : 3.35;
    this.camera.position.set(0, 0.9, initDist);

    this.renderer = new THREE.WebGLRenderer({ antialias: true, alpha: false, powerPreference: 'high-performance' });
    this.renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
    this.renderer.setSize(width, height);
    this.renderer.setClearColor(0x030712, 1);
    this.renderer.toneMapping = THREE.ACESFilmicToneMapping;
    this.renderer.toneMappingExposure = 1.08;
    container.appendChild(this.renderer.domElement);

    this.controls = new OrbitControls(this.camera, this.renderer.domElement);
    this.controls.enableDamping = true;
    this.controls.dampingFactor = 0.07;
    this.controls.enablePan = false;
    this.controls.minDistance = 1.48;
    this.controls.maxDistance = 5.2;

    this.buildStarfield();
    this.globeMaterial = this.buildGlobeSphere();
    this.buildAtmosphere();
    this.buildGraticule();
    this.scene.add(this.boundaryHost);
    this.buildBeacon();

    window.addEventListener('resize', this.onResize);
    this.animate();
  }

  private buildStarfield(): void {
    const count = 1800;
    const positions = new Float32Array(count * 3);
    const colors = new Float32Array(count * 3);
    for (let i = 0; i < count; i++) {
      const r = 18 + Math.random() * 24;
      const u = Math.random() * 2 - 1;
      const phi = Math.random() * Math.PI * 2;
      const s = Math.sqrt(1 - u * u);
      positions[i * 3] = r * s * Math.cos(phi);
      positions[i * 3 + 1] = r * u;
      positions[i * 3 + 2] = r * s * Math.sin(phi);
      const tint = 0.72 + Math.random() * 0.28;
      colors[i * 3] = tint * (0.9 + Math.random() * 0.1);
      colors[i * 3 + 1] = tint * (0.92 + Math.random() * 0.08);
      colors[i * 3 + 2] = tint;
    }
    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.BufferAttribute(positions, 3));
    geo.setAttribute('color', new THREE.BufferAttribute(colors, 3));
    const mat = new THREE.PointsMaterial({
      size: 0.11,
      vertexColors: true,
      transparent: true,
      opacity: 0.85,
      depthWrite: false,
    });
    this.scene.add(new THREE.Points(geo, mat));
  }

  private buildGlobeSphere(): THREE.ShaderMaterial {
    const initialTex = this.getKeyframeTexture(0);
    const mat = new THREE.ShaderMaterial({
      uniforms: {
        uTexA: { value: initialTex },
        uTexB: { value: initialTex },
        uBlend: { value: 0 },
        uSunDir: { value: new THREE.Vector3(0.65, 0.45, 0.85).normalize() },
      },
      vertexShader: `
        varying vec2 vUv;
        varying vec3 vNormalWorld;
        varying vec3 vPosWorld;
        void main() {
          vUv = uv;
          vec4 wp = modelMatrix * vec4(position, 1.0);
          vPosWorld = wp.xyz;
          vNormalWorld = normalize(mat3(modelMatrix) * normal);
          gl_Position = projectionMatrix * viewMatrix * wp;
        }
      `,
      fragmentShader: `
        uniform sampler2D uTexA;
        uniform sampler2D uTexB;
        uniform float uBlend;
        uniform vec3 uSunDir;
        varying vec2 vUv;
        varying vec3 vNormalWorld;
        varying vec3 vPosWorld;

        void main() {
          vec3 colA = texture2D(uTexA, vUv).rgb;
          vec3 colB = texture2D(uTexB, vUv).rgb;
          float b = smoothstep(0.0, 1.0, uBlend);
          vec3 baseCol = mix(colA, colB, b);

          vec3 N = normalize(vNormalWorld);
          vec3 V = normalize(cameraPosition - vPosWorld);
          // Camera-following fill light + directional key light so continents stay crisp on every side
          vec3 L1 = normalize(V * 0.65 + vec3(0.45, 0.55, 0.35));
          float diff = max(dot(N, L1), 0.0);
          float lighting = 0.52 + 0.58 * diff;

          // Detect ocean pixels (blue-dominant) for subtle glossy specular sheen
          float oceanMask = clamp((baseCol.b - baseCol.r) * 3.2, 0.0, 1.0);
          vec3 H = normalize(L1 + V);
          float spec = pow(max(dot(N, H), 0.0), 36.0) * 0.28 * oceanMask;

          // Atmospheric limb scatter
          float fresnel = pow(1.0 - max(dot(N, V), 0.0), 3.0);
          vec3 rim = vec3(0.18, 0.62, 0.95) * fresnel * 0.42;

          vec3 finalCol = baseCol * lighting + vec3(0.75, 0.92, 1.0) * spec + rim;
          gl_FragColor = vec4(finalCol, 1.0);
        }
      `,
    });

    const sphere = new THREE.Mesh(new THREE.SphereGeometry(1, 72, 48), mat);
    this.scene.add(sphere);
    return mat;
  }

  private buildAtmosphere(): void {
    const mat = new THREE.ShaderMaterial({
      side: THREE.BackSide,
      transparent: true,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
      vertexShader: `
        varying vec3 vNormalWorld;
        varying vec3 vPosWorld;
        void main() {
          vec4 wp = modelMatrix * vec4(position, 1.0);
          vPosWorld = wp.xyz;
          vNormalWorld = normalize(mat3(modelMatrix) * normal);
          gl_Position = projectionMatrix * viewMatrix * wp;
        }
      `,
      fragmentShader: `
        varying vec3 vNormalWorld;
        varying vec3 vPosWorld;
        void main() {
          vec3 N = normalize(vNormalWorld);
          vec3 V = normalize(cameraPosition - vPosWorld);
          float intensity = pow(clamp(0.68 - dot(N, V), 0.0, 1.0), 3.2);
          gl_FragColor = vec4(0.22, 0.64, 1.0, intensity * 0.85);
        }
      `,
    });
    const shell = new THREE.Mesh(new THREE.SphereGeometry(1.095, 48, 32), mat);
    this.scene.add(shell);
  }

  private buildGraticule(): void {
    const group = new THREE.Group();
    const R = 1.0025;

    const addCircleLat = (lat: number, color: number, opacity: number) => {
      const pts: THREE.Vector3[] = [];
      for (let lon = -180; lon <= 180; lon += 3) {
        pts.push(latLonToVec3(lat, lon, R));
      }
      const geo = new THREE.BufferGeometry().setFromPoints(pts);
      const mat = new THREE.LineBasicMaterial({ color, transparent: true, opacity, depthWrite: false });
      group.add(new THREE.Line(geo, mat));
    };

    // Equator (warm amber-gold) and Tropics (soft teal)
    addCircleLat(0, 0xffbe55, 0.68);
    addCircleLat(23.5, 0x5eead4, 0.3);
    addCircleLat(-23.5, 0x5eead4, 0.3);

    // Subtle 30-degree parallels & meridians
    for (const lat of [-60, -30, 30, 60]) {
      addCircleLat(lat, 0x64748b, 0.17);
    }
    for (let lon = -180; lon < 180; lon += 30) {
      const pts: THREE.Vector3[] = [];
      for (let lat = -84; lat <= 84; lat += 4) {
        pts.push(latLonToVec3(lat, lon, R));
      }
      const geo = new THREE.BufferGeometry().setFromPoints(pts);
      const mat = new THREE.LineBasicMaterial({ color: 0x64748b, transparent: true, opacity: 0.15, depthWrite: false });
      group.add(new THREE.Line(geo, mat));
    }

    this.scene.add(group);
  }

  private buildBeacon(): void {
    // Core glowing orb
    const core = new THREE.Mesh(
      new THREE.SphereGeometry(0.019, 20, 16),
      new THREE.MeshBasicMaterial({ color: 0xfff3a1 })
    );
    this.beaconGroup.add(core);

    const halo = new THREE.Mesh(
      new THREE.SphereGeometry(0.032, 20, 16),
      new THREE.MeshBasicMaterial({ color: 0xff4d6d, transparent: true, opacity: 0.45 })
    );
    this.beaconGroup.add(halo);

    // Radial light spire pointing outward (+Z in local beacon frame)
    const spireGeo = new THREE.CylinderGeometry(0.002, 0.009, 0.15, 12);
    spireGeo.rotateX(Math.PI / 2);
    spireGeo.translate(0, 0, 0.075);
    const spire = new THREE.Mesh(
      spireGeo,
      new THREE.MeshBasicMaterial({ color: 0xffd166, transparent: true, opacity: 0.85 })
    );
    this.beaconGroup.add(spire);

    // Expanding surface pulse rings
    const ringGeo = new THREE.RingGeometry(0.028, 0.04, 36);
    this.pulseRing1 = new THREE.Mesh(
      ringGeo,
      new THREE.MeshBasicMaterial({ color: 0xff5c8a, side: THREE.DoubleSide, transparent: true, opacity: 0.9, depthWrite: false })
    );
    this.pulseRing2 = new THREE.Mesh(
      ringGeo.clone(),
      new THREE.MeshBasicMaterial({ color: 0xffd166, side: THREE.DoubleSide, transparent: true, opacity: 0.9, depthWrite: false })
    );
    this.beaconGroup.add(this.pulseRing1, this.pulseRing2);
    this.scene.add(this.beaconGroup);
  }

  private getKeyframeTexture(index: number): THREE.CanvasTexture {
    const cached = this.textureCache.get(index);
    if (cached) return cached;

    const kf = this.keyframes.keyframes[index];
    const canvas = document.createElement('canvas');
    canvas.width = TEX_W;
    canvas.height = TEX_H;
    const ctx = canvas.getContext('2d')!;

    // Deep pelagic ocean vertical gradient
    const oceanGrad = ctx.createLinearGradient(0, 0, 0, TEX_H);
    oceanGrad.addColorStop(0.0, '#071a30');
    oceanGrad.addColorStop(0.25, '#092544');
    oceanGrad.addColorStop(0.5, '#0c335a');
    oceanGrad.addColorStop(0.75, '#092544');
    oceanGrad.addColorStop(1.0, '#071a30');
    ctx.fillStyle = oceanGrad;
    ctx.fillRect(0, 0, TEX_W, TEX_H);

    // Helper to trace coastline polygon ring while splitting across antimeridian jumps
    const traceRing = (ring: number[]) => {
      const n = ring.length >> 1;
      if (n < 3) return;
      // Check if ring crosses antimeridian (any segment |dlon| > 180)
      let crossesDateLine = false;
      for (let i = 0; i < n; i++) {
        const lon1 = ring[i * 2];
        const lon2 = ring[((i + 1) % n) * 2];
        if (Math.abs(lon2 - lon1) > 180) {
          crossesDateLine = true;
          break;
        }
      }
      if (!crossesDateLine) {
        ctx.beginPath();
        for (let i = 0; i < n; i++) {
          const x = ((ring[i * 2] + 180) / 360) * TEX_W;
          const y = ((90 - ring[i * 2 + 1]) / 180) * TEX_H;
          if (i === 0) ctx.moveTo(x, y);
          else ctx.lineTo(x, y);
        }
        ctx.closePath();
      } else {
        // Draw shifted copies at -360 and +360 wrapped cleanly
        for (const shift of [-360, 0, 360]) {
          ctx.beginPath();
          let prevLon = ring[0];
          let unwrapped = prevLon;
          for (let i = 0; i < n; i++) {
            const lon = ring[i * 2];
            if (i > 0) {
              let d = lon - prevLon;
              if (d > 180) d -= 360;
              if (d < -180) d += 360;
              unwrapped += d;
              prevLon = lon;
            }
            const x = ((unwrapped + shift + 180) / 360) * TEX_W;
            const y = ((90 - ring[i * 2 + 1]) / 180) * TEX_H;
            if (i === 0) ctx.moveTo(x, y);
            else ctx.lineTo(x, y);
          }
          ctx.closePath();
          ctx.fill();
          ctx.stroke();
        }
        return false;
      }
      return true;
    };

    // Pass 1: Shallow continental shelf turquoise halo
    ctx.lineJoin = 'round';
    ctx.lineCap = 'round';
    ctx.fillStyle = 'rgba(32, 168, 178, 0.28)';
    ctx.strokeStyle = 'rgba(42, 198, 206, 0.34)';
    ctx.lineWidth = 9;
    for (const ring of kf.coastlines) {
      if (traceRing(ring)) {
        ctx.stroke();
      }
    }

    // Pass 2: Crisp inner marine shelf
    ctx.strokeStyle = 'rgba(94, 234, 212, 0.42)';
    ctx.lineWidth = 3.5;
    for (const ring of kf.coastlines) {
      if (traceRing(ring)) {
        ctx.stroke();
      }
    }

    // Pass 3: Crisp coastal ink under-stroke (only visible along true ocean shorelines)
    ctx.strokeStyle = '#1b2630';
    ctx.lineWidth = 2.6;
    for (const ring of kf.coastlines) {
      if (traceRing(ring)) {
        ctx.stroke();
      }
    }

    // Pass 4: Unified warm tactile continental landmass fill (merges adjacent craton polygons cleanly)
    const landGrad = ctx.createLinearGradient(0, 0, 0, TEX_H);
    landGrad.addColorStop(0.0, '#a3b3a2');
    landGrad.addColorStop(0.22, '#8fa675');
    landGrad.addColorStop(0.5, '#caa86a');
    landGrad.addColorStop(0.78, '#8fa675');
    landGrad.addColorStop(1.0, '#a3b3a2');
    ctx.fillStyle = landGrad;
    for (const ring of kf.coastlines) {
      if (traceRing(ring)) {
        ctx.fill();
      }
    }

    const tex = new THREE.CanvasTexture(canvas);
    tex.colorSpace = THREE.SRGBColorSpace;
    tex.wrapS = THREE.RepeatWrapping;
    tex.wrapT = THREE.ClampToEdgeWrapping;
    tex.anisotropy = 4;
    tex.needsUpdate = true;
    this.textureCache.set(index, tex);
    return tex;
  }

  private getBoundaryGroup(index: number): { group: THREE.Group; materials: THREE.LineBasicMaterial[] } {
    const cached = this.boundaryCache.get(index);
    if (cached) return cached;

    const kf: KeyframeSnapshot = this.keyframes.keyframes[index];
    const group = new THREE.Group();
    const materials: THREE.LineBasicMaterial[] = [];
    const R = 1.008;

    const buildSegments = (lines: number[][], color: number, baseOpacity: number) => {
      const verts: number[] = [];
      for (const line of lines) {
        const n = line.length >> 1;
        for (let i = 0; i < n - 1; i++) {
          const lon1 = line[i * 2];
          const lat1 = line[i * 2 + 1];
          const lon2 = line[(i + 1) * 2];
          const lat2 = line[(i + 1) * 2 + 1];
          if (Math.abs(lon2 - lon1) > 150) continue; // avoid wrap chords
          const spanDeg = Math.hypot(lon2 - lon1, lat2 - lat1);
          const steps = Math.max(1, Math.ceil(spanDeg / 2.0));
          for (let s = 0; s < steps; s++) {
            const t0 = s / steps;
            const t1 = (s + 1) / steps;
            const a = latLonToVec3(lat1 + (lat2 - lat1) * t0, lon1 + (lon2 - lon1) * t0, R);
            const b = latLonToVec3(lat1 + (lat2 - lat1) * t1, lon1 + (lon2 - lon1) * t1, R);
            verts.push(a.x, a.y, a.z, b.x, b.y, b.z);
          }
        }
      }
      const geo = new THREE.BufferGeometry();
      geo.setAttribute('position', new THREE.Float32BufferAttribute(verts, 3));
      const mat = new THREE.LineBasicMaterial({
        color,
        transparent: true,
        opacity: baseOpacity,
        blending: THREE.AdditiveBlending,
        depthWrite: false,
      });
      materials.push(mat);
      group.add(new THREE.LineSegments(geo, mat));
    };

    buildSegments(kf.boundaries.S, 0xff5232, 1.0); // Subduction: magma orange-red
    buildSegments(kf.boundaries.R, 0x38f2ff, 1.0); // Ridge: electric cyan
    buildSegments(kf.boundaries.O, 0xffd166, 0.72); // Transform/other: warm gold

    group.visible = false;
    this.boundaryHost.add(group);
    const entry = { group, materials };
    this.boundaryCache.set(index, entry);
    return entry;
  }

  public setTrack(track: TrackPoint[]): void {
    if (this.trailLine) {
      this.scene.remove(this.trailLine);
      this.trailLine.geometry.dispose();
      (this.trailLine.material as THREE.Material).dispose();
      this.trailLine = null;
    }

    const samples = 135;
    const pts: THREE.Vector3[] = [];
    const cols: number[] = [];
    const cOld = new THREE.Color(0xa78bfa); // Cambrian violet
    const cMid = new THREE.Color(0xfbbf24); // Pangaea amber
    const cNew = new THREE.Color(0x38bdf8); // Present cyan
    const tmp = new THREE.Color();

    for (let i = 0; i <= samples; i++) {
      const age = 540 * (1 - i / samples);
      const st = interpolateTrackAtAge(track, age);
      pts.push(latLonToVec3(st.lat, st.lon, 1.0075));
      const t = i / samples;
      if (t < 0.5) tmp.lerpColors(cOld, cMid, t * 2);
      else tmp.lerpColors(cMid, cNew, (t - 0.5) * 2);
      cols.push(tmp.r, tmp.g, tmp.b);
    }

    const geo = new THREE.BufferGeometry().setFromPoints(pts);
    geo.setAttribute('color', new THREE.Float32BufferAttribute(cols, 3));
    const mat = new THREE.LineBasicMaterial({
      vertexColors: true,
      transparent: true,
      opacity: 0.78,
      depthWrite: false,
    });
    this.trailLine = new THREE.Line(geo, mat);
    this.scene.add(this.trailLine);
  }

  public updateState(state: InterpolatedState): void {
    const texA = this.getKeyframeTexture(state.keyframeIndexA);
    const texB = this.getKeyframeTexture(state.keyframeIndexB);
    this.globeMaterial.uniforms.uTexA.value = texA;
    this.globeMaterial.uniforms.uTexB.value = texB;
    this.globeMaterial.uniforms.uBlend.value = state.blend;

    // Update visible boundary groups cleanly
    if (this.currentIdxA !== state.keyframeIndexA || this.currentIdxB !== state.keyframeIndexB) {
      for (const [idx, entry] of this.boundaryCache.entries()) {
        entry.group.visible =
          this.boundariesVisible && (idx === state.keyframeIndexA || idx === state.keyframeIndexB);
      }
      this.currentIdxA = state.keyframeIndexA;
      this.currentIdxB = state.keyframeIndexB;
    }

    const bA = this.getBoundaryGroup(state.keyframeIndexA);
    const bB = this.getBoundaryGroup(state.keyframeIndexB);
    bA.group.visible = this.boundariesVisible;
    bB.group.visible = this.boundariesVisible && state.keyframeIndexB !== state.keyframeIndexA;

    const baseOpacities = [1.0, 1.0, 0.72];
    const wA = state.keyframeIndexA === state.keyframeIndexB ? 1 : 1 - state.blend;
    const wB = state.keyframeIndexA === state.keyframeIndexB ? 0 : state.blend;
    bA.materials.forEach((m, i) => (m.opacity = baseOpacities[i] * wA));
    bB.materials.forEach((m, i) => (m.opacity = baseOpacities[i] * wB));

    // Position and orient pulsing beacon on sphere surface
    const surfacePos = latLonToVec3(state.lat, state.lon, 1.008);
    this.beaconGroup.position.copy(surfacePos);
    const outward = surfacePos.clone().normalize();
    this.beaconGroup.lookAt(surfacePos.clone().add(outward));

    // Camera-lock target slightly tilted for horizon drama
    this.targetDir.copy(outward);
  }

  public setCameraLock(locked: boolean): void {
    this.cameraLocked = locked;
  }

  public snapCameraToBeacon(): void {
    const aspect = (this.container.clientWidth || window.innerWidth) / (this.container.clientHeight || window.innerHeight);
    const defaultDist = aspect < 0.8 ? 4.65 : 3.35;
    const dist = this.camera.position.length() || defaultDist;
    this.camera.position.copy(this.targetDir).multiplyScalar(dist);
    this.camera.lookAt(0, 0, 0);
    this.controls.update();
  }

  public setBoundariesVisible(visible: boolean): void {
    this.boundariesVisible = visible;
    for (const [idx, entry] of this.boundaryCache.entries()) {
      entry.group.visible = visible && (idx === this.currentIdxA || idx === this.currentIdxB);
    }
  }

  private onResize = (): void => {
    const w = this.container.clientWidth || window.innerWidth;
    const h = this.container.clientHeight || window.innerHeight;
    this.camera.aspect = w / h;
    this.camera.updateProjectionMatrix();
    this.renderer.setSize(w, h);
  };

  private animate = (): void => {
    this.rafId = requestAnimationFrame(this.animate);
    const t = this.clock.getElapsedTime();

    // Animate concentric radar pulse rings
    const p1 = (t * 0.75) % 1;
    const p2 = (t * 0.75 + 0.5) % 1;
    this.pulseRing1.scale.setScalar(1 + p1 * 3.1);
    (this.pulseRing1.material as THREE.MeshBasicMaterial).opacity = (1 - p1) * 0.85;
    this.pulseRing2.scale.setScalar(1 + p2 * 3.1);
    (this.pulseRing2.material as THREE.MeshBasicMaterial).opacity = (1 - p2) * 0.85;

    if (this.cameraLocked) {
      const dist = this.camera.position.length();
      const desired = this.targetDir.clone().multiplyScalar(dist);
      this.camera.position.lerp(desired, 0.085);
      this.camera.position.setLength(dist);
      this.camera.lookAt(0, 0, 0);
    } else {
      this.controls.update();
    }

    this.renderer.render(this.scene, this.camera);
  };

  public dispose(): void {
    cancelAnimationFrame(this.rafId);
    window.removeEventListener('resize', this.onResize);
    this.controls.dispose();
    this.renderer.dispose();
  }
}

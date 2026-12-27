import * as THREE from 'three';

export const NUM_SET_WAVES = 4;

function clamp(v, lo, hi) {
  return Math.max(lo, Math.min(hi, v));
}

function lerp(a, b, t) {
  return a + (b - a) * t;
}

function smoothstep(edge0, edge1, x) {
  if (edge1 === edge0) return x < edge0 ? 0.0 : 1.0;
  const t = clamp((x - edge0) / (edge1 - edge0), 0.0, 1.0);
  return t * t * (3.0 - 2.0 * t);
}

function posMod(a, m) {
  return ((a % m) + m) % m;
}

/**
 * Undercurrent — High-Noon Outer-Reef Ledge Draw Simulation (Left-Hander default):
 * - Intense reef-ledge undercurrent sucks water off the shallow coral shelf, creating a deep
 *   trough and a thick, steep, fast-jacking outer-reef wall (2.2m -> 6.5m Cloudbreak Max).
 * - Living 3-swell cross-texture + breathing reef sections + traveling face ribs (CPU/GPU parity).
 */
export class WaveField {
  constructor(settings) {
    this.settings = settings;
    this.baseWaveHeight = 2.82;
    this.waveSpeed = 6.35;
    this.setPeriod = 60.0;
    this.waveSpacing = 12.6;
    this.zSpawn = -88.0;
    this.zFadeOut = 218.0;

    this.reefOriginX = 24.0;
    this.reefOriginZ = -14.0;
    this.reefSlope = 0.65;

    // Living 3-swell outer-reef texture
    this.swellAmp1 = 0.22;
    this.swellAmp2 = 0.14;
    this.swellAmp3 = 0.075;

    this.simTime = 8.4;
    this._uniforms = null;

    if (this.settings) {
      this.settings.onChange(() => this.pushUniforms());
    }
  }

  get breakDirection() {
    return this.settings ? this.settings.breakDirection : -1.0;
  }

  get heightScale() {
    return this.settings ? this.settings.getWaveHeightScale() : 1.14;
  }

  get steepness() {
    return this.settings && this.settings.getWaveSteepness ? this.settings.getWaveSteepness() : 1.20;
  }

  bindUniforms(uniforms) {
    this._uniforms = uniforms;
    this.pushUniforms();
  }

  pushUniforms() {
    if (!this._uniforms) return;
    this._uniforms.u_time.value = this.simTime;
    this._uniforms.u_break_dir.value = this.breakDirection;
    this._uniforms.u_base_height.value = this.baseWaveHeight * this.heightScale;
    this._uniforms.u_steepness.value = this.steepness;
    this._uniforms.u_wave_speed.value = this.waveSpeed;
    this._uniforms.u_set_period.value = this.setPeriod;
    this._uniforms.u_wave_spacing.value = this.waveSpacing;
    this._uniforms.u_z_spawn.value = this.zSpawn;
    this._uniforms.u_z_fade_out.value = this.zFadeOut;
    this._uniforms.u_reef_origin.value.set(this.reefOriginX, this.reefOriginZ);
    this._uniforms.u_reef_slope.value = this.reefSlope;
    this._uniforms.u_swell_amps.value.set(this.swellAmp1, this.swellAmp2, this.swellAmp3);
  }

  step(delta) {
    this.simTime += delta;
    if (this._uniforms) {
      this._uniforms.u_time.value = this.simTime;
    }
    if (this.settings) {
      this.settings.nextWaveEta = this.getNextWaveEtaAtLineup();
    }
  }

  /**
   * Dramatic outer-reef drop-off depth (meters): 16m abyssal indigo outer channel -> 0.95m glowing coral ledge!
   */
  sampleReefDepth(worldX, worldZ) {
    const bx = worldX * this.breakDirection;
    const bxShelf = (this.reefOriginX - 5.0) - (worldZ - this.reefOriginZ) / this.reefSlope;
    const across = bx - bxShelf;
    // Sharper drop-off ledge than Glass Off so the reef wall looks dramatic beneath the water!
    const shelfMask = smoothstep(-22.0, 9.0, across) * smoothstep(-28.0, 16.0, worldZ - this.reefOriginZ);
    return lerp(16.0, 0.95, shelfMask);
  }

  /**
   * Returns { height, foam, faceEnergy } matching evaluate_ocean_3d() in GLSL bit-for-bit.
   */
  evaluateRaw(worldX, worldZ, t = this.simTime) {
    const bdir = this.breakDirection;
    const bx = worldX * bdir;
    const effHeight = this.baseWaveHeight * this.heightScale;
    const steep = this.steepness;
    const sizeStretch = clamp(effHeight / 2.8, 0.78, 2.05);

    const ph1 = worldZ * 0.090 + bx * 0.022 - t * 0.82;
    const ph2 = worldZ * 0.165 - bx * 0.084 - t * 1.22;
    const ph3 = worldZ * 0.275 + bx * 0.135 + t * 1.54;
    let h =
      Math.sin(ph1) * this.swellAmp1 +
      Math.sin(ph2) * this.swellAmp2 +
      Math.sin(ph3) * this.swellAmp3;

    let foam = 0.0;
    let faceEnergy = 0.0;

    for (let i = 0; i < NUM_SET_WAVES; i++) {
      const age = posMod(t - i * this.waveSpacing, this.setPeriod);
      const zCrest = this.zSpawn + age * this.waveSpeed;

      const crestWobble = Math.sin(bx * 0.052 - t * 0.40 + i * 1.9) * 0.72;
      const wrapOffset = clamp((bx - (this.reefOriginX - 10.0)) * 0.044, -4.5, 4.5) + crestWobble;
      const localZCrest = zCrest - wrapOffset;
      const u = worldZ - localZCrest;

      if (u < -68.0 || u > 58.0) continue;

      const entryEnv = smoothstep(this.zSpawn + 6.0, this.zSpawn + 24.0, zCrest);
      const exitEnv = 1.0 - smoothstep(this.zFadeOut - 32.0, this.zFadeOut, zCrest);
      const lifeEnv = entryEnv * exitEnv;
      if (lifeEnv <= 0.001) continue;

      const bxPeel = (this.reefOriginX - 5.0) - (zCrest - this.reefOriginZ) / this.reefSlope;
      const shoal = smoothstep(-32.0, 11.0, zCrest - this.reefOriginZ);

      const p = bx - bxPeel;
      const crestSpill = smoothstep(-2.4, 7.2, p) * shoal;
      // Intense jacking outer-reef pocket right over the coral ledge!
      const pocket = Math.exp(-Math.pow((p + 4.2) / (13.8 * sizeStretch), 2.0)) * shoal;
      const shoulderEnv = smoothstep(-132.0, -18.0, p);

      const sectionPulse = 1.0 + 0.12 * Math.sin(bx * 0.092 - t * 0.62 + i * 2.3) * shoal;
      let lineAmp = lerp(0.52, 1.0, shoulderEnv) * sectionPulse;
      lineAmp += 0.22 * pocket;
      lineAmp = lerp(lineAmp, 0.80, crestSpill * 0.62);
      const waveAmp = effHeight * lerp(0.50, 1.0, shoal) * lineAmp * lifeEnv;

      let wFront = (lerp(9.6, 6.2, shoal) * sizeStretch) / steep;
      wFront = lerp(wFront, (5.5 * sizeStretch) / steep, pocket * 0.56);
      const wBack = 14.8 * sizeStretch;
      const width = lerp(wBack, wFront, smoothstep(-3.2, 3.2, u));

      const crestBell = Math.exp(-Math.pow(u / width, 2.0));
      // Deep reef-draw trough sucking water off the coral shelf ahead of the wave!
      const troughDepth = 0.28 * clamp(steep, 1.0, 1.45);
      const trough = -troughDepth * shoal * Math.exp(-Math.pow((u - 1.40 * wFront) / (0.88 * wFront), 2.0));
      const peakLift = (0.13 * steep) * pocket * Math.exp(-Math.pow((u - 0.22 * sizeStretch) / (2.0 * sizeStretch / steep), 2.0));
      const faceRib = Math.sin(bx * 0.22 - u * 0.34 + t * 1.35) * 0.052 * crestBell * shoal;

      h += waveAmp * (crestBell + trough + peakLift) + faceRib;

      const foamWidth = (1.36 * sizeStretch) / Math.sqrt(steep);
      const topBand = Math.exp(-Math.pow((u - 0.36 * sizeStretch / steep) / foamWidth, 2.0));
      const spillFoam = smoothstep(-4.8, 2.2, p) * (1.0 - smoothstep(13.0, 36.0, p)) * topBand * shoal * 0.88;
      const trailLace = crestSpill * Math.exp(-Math.pow((u - 1.06 * sizeStretch / steep) / (foamWidth * 1.25), 2.0)) * 0.44;
      foam = Math.max(foam, Math.max(spillFoam, trailLace) * lifeEnv);

      const onFrontFace = smoothstep(-1.0, 1.8, u) * (1.0 - smoothstep(wFront * 1.12, wFront * 1.88, u));
      const cleanFace = (1.0 - crestSpill * 0.14) * onFrontFace * shoal * lifeEnv * lineAmp;
      faceEnergy = Math.max(faceEnergy, cleanFace);
    }

    return { height: h, foam: clamp(foam, 0.0, 1.0), faceEnergy: clamp(faceEnergy, 0.0, 1.0) };
  }

  sampleHeight(worldX, worldZ, t = this.simTime) {
    return this.evaluateRaw(worldX, worldZ, t).height;
  }

  sampleFull(worldX, worldZ, t = this.simTime) {
    const center = this.evaluateRaw(worldX, worldZ, t);
    const eps = 0.28;
    const hxp = this.evaluateRaw(worldX + eps, worldZ, t).height;
    const hxm = this.evaluateRaw(worldX - eps, worldZ, t).height;
    const hzp = this.evaluateRaw(worldX, worldZ + eps, t).height;
    const hzm = this.evaluateRaw(worldX, worldZ - eps, t).height;

    const dhDx = (hxp - hxm) / (2.0 * eps);
    const dhDz = (hzp - hzm) / (2.0 * eps);
    const normal = new THREE.Vector3(-dhDx, 1.0, -dhDz).normalize();

    const shorePush = center.foam * 2.9 + center.faceEnergy * 2.25 + Math.max(center.height, 0.0) * 0.46;
    const lateralPeelFlow = -this.breakDirection * center.faceEnergy * 1.30;
    const waterVelocity = new THREE.Vector3(lateralPeelFlow, 0.0, shorePush);

    return {
      height: center.height,
      normal,
      waterVelocity,
      foam: center.foam,
      faceEnergy: center.faceEnergy,
    };
  }

  getActivePeelPoints(t = this.simTime) {
    const pts = [];
    for (let i = 0; i < NUM_SET_WAVES; i++) {
      const age = posMod(t - i * this.waveSpacing, this.setPeriod);
      const zCrest = this.zSpawn + age * this.waveSpeed;
      if (zCrest < this.reefOriginZ - 8.0 || zCrest > this.zFadeOut - 16.0) continue;
      const bxPeel = (this.reefOriginX - 5.0) - (zCrest - this.reefOriginZ) / this.reefSlope;
      const wx = bxPeel * this.breakDirection;
      const wy = this.sampleHeight(wx, zCrest, t);
      pts.push(new THREE.Vector3(wx, wy, zCrest));
    }
    return pts;
  }

  getActiveBarrels() {
    return [];
  }

  sampleBarrelState() {
    return { inBarrel: false, barrelDepth: 0.0, zCrest: 0.0, inCurtain: false };
  }

  getNextWaveEtaAtLineup() {
    let bestEta = this.setPeriod;
    const targetAge = (this.reefOriginZ - this.zSpawn) / this.waveSpeed;
    for (let i = 0; i < NUM_SET_WAVES; i++) {
      const age = posMod(this.simTime - i * this.waveSpacing, this.setPeriod);
      const deltaAge = posMod(targetAge - age, this.setPeriod);
      if (deltaAge < bestEta) bestEta = deltaAge;
    }
    return bestEta;
  }

  getLineupSpawnPosition() {
    const wx = (this.reefOriginX - 10.0) * this.breakDirection;
    const wz = this.reefOriginZ - 4.0;
    const wy = this.sampleHeight(wx, wz, this.simTime);
    return new THREE.Vector3(wx, wy, wz);
  }
}

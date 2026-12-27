import * as THREE from 'three';

const OCEAN_VERTEX_SHADER = /* glsl */ `
uniform float u_time;
uniform float u_break_dir;
uniform float u_base_height;
uniform float u_steepness;
uniform float u_wave_speed;
uniform float u_set_period;
uniform float u_wave_spacing;
uniform float u_z_spawn;
uniform float u_z_fade_out;
uniform vec2 u_reef_origin;
uniform float u_reef_slope;
uniform vec3 u_swell_amps;

varying vec3 v_world_pos;
varying vec3 v_world_normal;
varying float v_foam;
varying float v_face_energy;
varying float v_wave_height;

struct OceanEval {
  vec3 pos;
  float foam;
  float face_energy;
};

OceanEval evaluate_ocean_3d(float world_x, float world_z, float t) {
  float bx = world_x * u_break_dir;
  float steep = max(u_steepness, 0.8);
  float size_stretch = clamp(u_base_height / 2.8, 0.78, 2.05);

  float ph1 = world_z * 0.090 + bx * 0.022 - t * 0.82;
  float ph2 = world_z * 0.165 - bx * 0.084 - t * 1.22;
  float ph3 = world_z * 0.275 + bx * 0.135 + t * 1.54;
  float h =
    sin(ph1) * u_swell_amps.x +
    sin(ph2) * u_swell_amps.y +
    sin(ph3) * u_swell_amps.z;

  float dz_total = 0.0;
  float foam = 0.0;
  float face_energy = 0.0;

  for (int i = 0; i < 4; i++) {
    float fi = float(i);
    float age = mod(t - fi * u_wave_spacing, u_set_period);
    float z_crest = u_z_spawn + age * u_wave_speed;

    float crest_wobble = sin(bx * 0.052 - t * 0.40 + fi * 1.9) * 0.72;
    float wrap_offset = clamp((bx - (u_reef_origin.x - 10.0)) * 0.044, -4.5, 4.5) + crest_wobble;
    float local_z_crest = z_crest - wrap_offset;
    float u = world_z - local_z_crest;

    if (u < -68.0 || u > 58.0) {
      continue;
    }

    float entry_env = smoothstep(u_z_spawn + 6.0, u_z_spawn + 24.0, z_crest);
    float exit_env = 1.0 - smoothstep(u_z_fade_out - 32.0, u_z_fade_out, z_crest);
    float life_env = entry_env * exit_env;
    if (life_env <= 0.001) {
      continue;
    }

    float bx_peel = (u_reef_origin.x - 5.0) - (z_crest - u_reef_origin.y) / u_reef_slope;
    float shoal = smoothstep(-32.0, 11.0, z_crest - u_reef_origin.y);

    float p = bx - bx_peel;
    float crest_spill = smoothstep(-2.4, 7.2, p) * shoal;
    float pocket = exp(-pow((p + 4.2) / (13.8 * size_stretch), 2.0)) * shoal;
    float shoulder_env = smoothstep(-132.0, -18.0, p);

    float section_pulse = 1.0 + 0.12 * sin(bx * 0.092 - t * 0.62 + fi * 2.3) * shoal;
    float line_amp = mix(0.52, 1.0, shoulder_env) * section_pulse;
    line_amp += 0.22 * pocket;
    line_amp = mix(line_amp, 0.80, crest_spill * 0.62);
    float wave_amp = u_base_height * mix(0.50, 1.0, shoal) * line_amp * life_env;

    float w_front = (mix(9.6, 6.2, shoal) * size_stretch) / steep;
    w_front = mix(w_front, (5.5 * size_stretch) / steep, pocket * 0.56);
    float w_back = 14.8 * size_stretch;
    float width = mix(w_back, w_front, smoothstep(-3.2, 3.2, u));

    float crest_bell = exp(-pow(u / width, 2.0));
    float trough_depth = 0.28 * clamp(steep, 1.0, 1.45);
    float trough = -trough_depth * shoal * exp(-pow((u - 1.40 * w_front) / (0.88 * w_front), 2.0));
    float peak_lift = (0.13 * steep) * pocket * exp(-pow((u - 0.22 * size_stretch) / (2.0 * size_stretch / steep), 2.0));
    float face_rib = sin(bx * 0.22 - u * 0.34 + t * 1.35) * 0.052 * crest_bell * shoal;

    h += wave_amp * (crest_bell + trough + peak_lift) + face_rib;
    // Capped cleanly for VR comfort even on 6.5m Cloudbreak Max!
    dz_total += crest_bell * shoal * life_env * 0.44 * clamp(wave_amp / 2.85, 0.5, 1.75);

    float foam_width = (1.36 * size_stretch) / sqrt(steep);
    float top_band = exp(-pow((u - 0.36 * size_stretch / steep) / foam_width, 2.0));
    float spill_foam = smoothstep(-4.8, 2.2, p) * (1.0 - smoothstep(13.0, 36.0, p)) * top_band * shoal * 0.88;
    float trail_lace = crest_spill * exp(-pow((u - 1.06 * size_stretch / steep) / (foam_width * 1.25), 2.0)) * 0.44;
    foam = max(foam, max(spill_foam, trail_lace) * life_env);

    float on_front_face = smoothstep(-1.0, 1.8, u) * (1.0 - smoothstep(w_front * 1.12, w_front * 1.88, u));
    float clean_face = (1.0 - crest_spill * 0.14) * on_front_face * shoal * life_env * line_amp;
    face_energy = max(face_energy, clean_face);
  }

  OceanEval out_eval;
  out_eval.pos = vec3(world_x, h, world_z + dz_total);
  out_eval.foam = clamp(foam, 0.0, 1.0);
  out_eval.face_energy = clamp(face_energy, 0.0, 1.0);
  return out_eval;
}

void main() {
  vec4 wp = modelMatrix * vec4(position, 1.0);
  OceanEval center = evaluate_ocean_3d(wp.x, wp.z, u_time);

  const float eps = 0.26;
  vec3 p_xp = evaluate_ocean_3d(wp.x + eps, wp.z, u_time).pos;
  vec3 p_xm = evaluate_ocean_3d(wp.x - eps, wp.z, u_time).pos;
  vec3 p_zp = evaluate_ocean_3d(wp.x, wp.z + eps, u_time).pos;
  vec3 p_zm = evaluate_ocean_3d(wp.x, wp.z - eps, u_time).pos;

  vec3 dPdx = p_xp - p_xm;
  vec3 dPdz = p_zp - p_zm;
  v_world_normal = normalize(cross(dPdz, dPdx));

  v_world_pos = center.pos;
  v_foam = center.foam;
  v_face_energy = center.face_energy;
  v_wave_height = center.pos.y;

  gl_Position = projectionMatrix * viewMatrix * vec4(center.pos, 1.0);
}
`;

// Undercurrent — High-Noon Electric Tropical Coral-Drop-Off Ocean Shader:
// - Overhead midday sun punching straight into deep abyssal indigo -> electric turquoise reef water
// - Dramatic submerged coral drop-off shelf & vivid living coral bommies with razor-sharp midday caustics!
// - Two-Tone Midday Sky-Gradient Fresnel Reflections + neon backlit emerald-cyan wave lips.
const OCEAN_FRAGMENT_SHADER = /* glsl */ `
precision highp float;

uniform float u_time;
uniform float u_break_dir;
uniform float u_base_height;
uniform vec2 u_reef_origin;
uniform float u_reef_slope;
uniform sampler2D u_normal_map;
uniform vec3 u_sun_dir;
uniform vec3 u_sun_color;
uniform vec3 u_deep_color;
uniform vec3 u_mid_color;
uniform vec3 u_cyan_color;
uniform vec3 u_sky_reflect_color;
uniform vec3 u_sky_zenith_color;
uniform vec3 u_haze_color;

varying vec3 v_world_pos;
varying vec3 v_world_normal;
varying float v_foam;
varying float v_face_energy;
varying float v_wave_height;

vec2 rot2(vec2 p, float c, float s) {
  return vec2(p.x * c - p.y * s, p.x * s + p.y * c);
}

void main() {
  vec3 N = gl_FrontFacing ? normalize(v_world_normal) : -normalize(v_world_normal);
  vec3 L = normalize(u_sun_dir);
  vec3 V = normalize(cameraPosition - v_world_pos);
  vec3 H = normalize(L + V);

  float dist = length(v_world_pos.xz - cameraPosition.xz);
  float detail_fade = 1.0 - smoothstep(55.0, 220.0, dist);

  // 3 rotated seamless ocean normal-map tiles scrolling organically over the reef draw
  vec2 p = v_world_pos.xz;
  vec2 uv1 = p * 0.040 + vec2(u_time * 0.013, -u_time * 0.032);
  vec2 uv2 = rot2(p, 0.7986, 0.6018) * 0.084 + vec2(-u_time * 0.019, -u_time * 0.042);
  vec2 uv3 = rot2(p, 0.8746, -0.4848) * 0.175 + vec2(u_time * 0.025, u_time * 0.070);

  vec3 n1 = texture2D(u_normal_map, uv1).xyz * 2.0 - 1.0;
  vec3 n2 = texture2D(u_normal_map, uv2).xyz * 2.0 - 1.0;
  vec3 n3 = texture2D(u_normal_map, uv3).xyz * 2.0 - 1.0;

  vec2 bump_xz = (n1.xy * 0.38 + n2.xy * 0.32 + n3.xy * 0.22 * detail_fade) * (0.35 + 0.30 * detail_fade);
  vec3 N_rip = normalize(N + vec3(bump_xz.x, 0.0, bump_xz.y));

  float ndotl = clamp(dot(N_rip, L), 0.0, 1.0);
  float ndotv = clamp(dot(N_rip, V), 0.0, 1.0);
  float fresnel = 0.022 + 0.978 * pow(1.0 - ndotv, 4.5);

  // --- Dramatic Submerged Coral Reef Drop-Off Ledge & Vivid Midday Caustics ---
  float bx = v_world_pos.x * u_break_dir;
  float bx_shelf = (u_reef_origin.x - 5.0) - (v_world_pos.z - u_reef_origin.y) / u_reef_slope;
  float shelf_mask = smoothstep(-22.0, 9.0, bx - bx_shelf) * smoothstep(-28.0, 16.0, v_world_pos.z - u_reef_origin.y);
  float seabed_depth = mix(16.0, 0.95, shelf_mask) + max(v_wave_height, 0.0) * 0.62;

  // Refract coral seabed lookup through surface ripples
  vec2 bed_p = p + N_rip.xz * min(seabed_depth * 0.36, 1.7);
  float coral_a = texture2D(u_normal_map, rot2(bed_p, 0.92, 0.39) * 0.052).r;
  float coral_b = texture2D(u_normal_map, rot2(bed_p, 0.56, -0.83) * 0.135).g;
  float coral_mask = smoothstep(0.34, 0.64, coral_a * 0.62 + coral_b * 0.38);

  // Bright ivory-gold coral sand channels vs. rich living coral bommies (ochre, reef-plum & olive)
  vec3 sand_col = vec3(0.95, 0.90, 0.74);
  vec3 coral_bommie = mix(vec3(0.38, 0.24, 0.26), vec3(0.18, 0.40, 0.34), smoothstep(0.28, 0.74, coral_b));
  vec3 seabed_col = mix(sand_col, coral_bommie, coral_mask * 0.88);

  // Razor-sharp high-noon sunlight caustics dancing across the shallow coral ledge!
  float caustic_a = abs(n1.x - n2.y);
  float caustic_b = abs(n2.x + n3.y);
  float caustics = pow(clamp(1.0 - min(caustic_a, caustic_b) * 1.48, 0.0, 1.0), 3.8);
  seabed_col += vec3(0.55, 0.78, 0.72) * caustics * (0.50 + 0.50 * detail_fade) * smoothstep(8.5, 1.2, seabed_depth);

  // Beer-Lambert optical clarity: deep abyssal sapphire out back -> neon turquoise over the coral ledge!
  vec3 absorb = exp(-seabed_depth * vec3(0.44, 0.11, 0.08));
  float height_grad = clamp((v_wave_height + 0.60) / max(u_base_height * 1.08, 3.0), 0.0, 1.0);
  vec3 water_body = mix(u_deep_color, u_mid_color, smoothstep(0.05, 0.72, height_grad));
  water_body = mix(water_body, u_cyan_color, shelf_mask * 0.56);

  // Electric backlit neon-cyan / emerald wave crest subsurface glow
  float back_scatter = pow(clamp(dot(V, -L + N_rip * 0.45), 0.0, 1.0), 2.3);
  float thin_crest = smoothstep(0.22, 0.94, height_grad) * (0.45 + 0.55 * v_face_energy);
  float sss = clamp(thin_crest * (0.64 + 0.56 * back_scatter), 0.0, 1.0);
  water_body = mix(water_body, u_cyan_color * 1.22, sss * 0.82);

  float clarity = clamp((1.0 - fresnel) * smoothstep(12.5, 1.0, seabed_depth) * (0.48 + 0.52 * detail_fade), 0.0, 0.90);
  vec3 water_col = mix(water_body, seabed_col * absorb + water_body * (1.0 - absorb) * 0.52, clarity);

  float fluid_tone = (n1.z + n2.z) * 0.5;
  water_col *= (0.78 + 0.30 * ndotl + (fluid_tone - 0.85) * 0.24);

  // Two-Tone Midday Sky-Gradient Fresnel Reflection
  vec3 R = reflect(-V, N_rip);
  float refl_elev = clamp(R.y, 0.0, 1.0);
  vec3 sky_refl = mix(u_sky_reflect_color, u_sky_zenith_color, pow(refl_elev, 0.54));
  vec3 col = mix(water_col, sky_refl, clamp(fresnel * 0.88, 0.0, 0.86));

  // Crisp midday tropical diamond sun sparkle
  float spec_broad = pow(clamp(dot(N_rip, H), 0.0, 1.0), 36.0);
  float spec_sparkle = pow(clamp(dot(N_rip, H), 0.0, 1.0), 300.0);
  col += u_sun_color * (spec_broad * 0.28 + spec_sparkle * 1.65 * (0.45 + 0.55 * detail_fade));

  // --- Bright Electric Aqua Boil & Crisp Whitewater Lace ---
  float foam_pat = clamp(
    (n1.x * 0.34 + n2.y * 0.34 + n3.x * 0.32) * 0.55 + 0.52,
    0.0,
    1.0
  );
  float foam_val = v_foam + (foam_pat - 0.48) * 0.46;

  float aerated = smoothstep(0.16, 0.46, foam_val);
  col = mix(col, vec3(0.42, 0.94, 0.94), aerated * 0.56);

  float foam_core = smoothstep(0.42, 0.62, foam_val);
  float foam_lace = smoothstep(0.62, 0.80, foam_pat) * smoothstep(0.12, 0.42, v_foam) * 0.78;
  float total_foam = clamp(max(foam_core, foam_lace), 0.0, 1.0);
  vec3 foam_lit = mix(vec3(0.88, 0.94, 0.96), vec3(1.00, 1.00, 1.00), 0.45 + 0.55 * ndotl);
  col = mix(col, foam_lit, total_foam);

  // Crisp midday South Pacific horizon mist
  float haze = smoothstep(135.0, 278.0, dist);
  col = mix(col, u_haze_color, haze * 0.86);

  gl_FragColor = vec4(clamp(col, 0.02, 1.0), 1.0);
}
`;

export class OceanMesh {
  constructor(waveField, settings) {
    this.waveField = waveField;
    this.settings = settings;
    this.group = new THREE.Group();
    this.gridSegments = 176;
    this.halfExtent = 280.0;
    this.snapStep = 2.0;

    let normalTex = null;
    if (typeof document !== 'undefined') {
      const loader = new THREE.TextureLoader();
      normalTex = loader.load('./ocean-normal.png');
      normalTex.wrapS = THREE.RepeatWrapping;
      normalTex.wrapT = THREE.RepeatWrapping;
      normalTex.minFilter = THREE.LinearMipmapLinearFilter;
      normalTex.magFilter = THREE.LinearFilter;
      normalTex.generateMipmaps = true;
      normalTex.anisotropy = 4;
    }

    this.uniforms = {
      u_time: { value: 0.0 },
      u_break_dir: { value: -1.0 },
      u_base_height: { value: 3.21 },
      u_steepness: { value: 1.20 },
      u_wave_speed: { value: 6.35 },
      u_set_period: { value: 60.0 },
      u_wave_spacing: { value: 12.6 },
      u_z_spawn: { value: -88.0 },
      u_z_fade_out: { value: 218.0 },
      u_reef_origin: { value: new THREE.Vector2(24.0, -14.0) },
      u_reef_slope: { value: 0.65 },
      u_swell_amps: { value: new THREE.Vector3(0.22, 0.14, 0.075) },
      u_normal_map: { value: normalTex },
      // High-noon tropical sun punching straight down into the electric coral reef!
      u_sun_dir: { value: new THREE.Vector3(-0.12, 0.56, 0.82).normalize() },
      u_sun_color: { value: new THREE.Color(0xfffdf2) },
      u_deep_color: { value: new THREE.Color(0x031b42) },
      u_mid_color: { value: new THREE.Color(0x066c8e) },
      u_cyan_color: { value: new THREE.Color(0x1ce0cc) },
      u_sky_reflect_color: { value: new THREE.Color(0xd8f0f6) },
      u_sky_zenith_color: { value: new THREE.Color(0x1a68b8) },
      u_haze_color: { value: new THREE.Color(0xd2ecf2) },
    };

    this._buildMesh();
    this._buildLipSpray();
    this.waveField.bindUniforms(this.uniforms);
  }

  _buildMesh() {
    const n = this.gridSegments;
    const count = (n + 1) * (n + 1);
    const positions = new Float32Array(count * 3);
    const indices = [];

    let ptr = 0;
    for (let iz = 0; iz <= n; iz++) {
      const tz = (iz / n) * 2.0 - 1.0;
      const z = Math.sign(tz) * Math.pow(Math.abs(tz), 1.85) * this.halfExtent;
      for (let ix = 0; ix <= n; ix++) {
        const tx = (ix / n) * 2.0 - 1.0;
        const x = Math.sign(tx) * Math.pow(Math.abs(tx), 1.85) * this.halfExtent;
        positions[ptr++] = x;
        positions[ptr++] = 0.0;
        positions[ptr++] = z;
      }
    }

    for (let iz = 0; iz < n; iz++) {
      for (let ix = 0; ix < n; ix++) {
        const i00 = iz * (n + 1) + ix;
        const i10 = i00 + 1;
        const i01 = i00 + (n + 1);
        const i11 = i01 + 1;
        indices.push(i00, i01, i11);
        indices.push(i00, i11, i10);
      }
    }

    const geom = new THREE.BufferGeometry();
    geom.setAttribute('position', new THREE.BufferAttribute(positions, 3));
    geom.setIndex(indices);
    geom.boundingSphere = new THREE.Sphere(new THREE.Vector3(0, 0, 0), this.halfExtent * 1.5);

    const mat = new THREE.ShaderMaterial({
      uniforms: this.uniforms,
      vertexShader: OCEAN_VERTEX_SHADER,
      fragmentShader: OCEAN_FRAGMENT_SHADER,
      side: THREE.DoubleSide,
    });

    this.mesh = new THREE.Mesh(geom, mat);
    this.mesh.frustumCulled = false;
    this.group.add(this.mesh);
  }

  _buildLipSpray() {
    // Crisp trade-wind mist feathering back off the heavy outer-reef crest
    this._sprayCount = 155;
    const geo = new THREE.IcosahedronGeometry(0.14, 0);
    const mat = new THREE.MeshBasicMaterial({
      color: 0xf6feff,
      transparent: true,
      opacity: 0.45,
      depthWrite: false,
    });
    this._sprayMesh = new THREE.InstancedMesh(geo, mat, this._sprayCount);
    this._sprayMesh.frustumCulled = false;
    this._sprayData = [];
    for (let i = 0; i < this._sprayCount; i++) {
      this._sprayData.push({
        pos: new THREE.Vector3(0, -50, 0),
        vel: new THREE.Vector3(),
        life: Math.random(),
      });
    }
    this._dummy = new THREE.Object3D();
    this.group.add(this._sprayMesh);
  }

  update(delta, followPos) {
    if (followPos) {
      const gx = Math.round(followPos.x / this.snapStep) * this.snapStep;
      const gz = Math.round(followPos.z / this.snapStep) * this.snapStep;
      this.mesh.position.set(gx, 0.0, gz);
    }

    const peelPts = this.waveField.getActivePeelPoints();
    for (let i = 0; i < this._sprayCount; i++) {
      const s = this._sprayData[i];
      s.life += delta * 1.05;
      if (s.life >= 1.0 && peelPts.length > 0) {
        const pt = peelPts[i % peelPts.length];
        s.pos.set(
          pt.x + (Math.random() - 0.5) * 6.0,
          pt.y + 0.16 + Math.random() * 0.48,
          pt.z + (Math.random() - 0.5) * 1.2
        );
        s.vel.set((Math.random() - 0.5) * 2.0, 1.9 + Math.random() * 2.2, -2.8 - Math.random() * 2.2);
        s.life = 0.0;
      } else {
        s.vel.y -= 4.8 * delta;
        s.pos.addScaledVector(s.vel, delta);
      }

      const scale = peelPts.length > 0 ? Math.sin(Math.min(s.life, 1.0) * Math.PI) * 1.38 : 0.001;
      this._dummy.position.copy(s.pos);
      this._dummy.scale.setScalar(Math.max(scale, 0.001));
      this._dummy.updateMatrix();
      this._sprayMesh.setMatrixAt(i, this._dummy.matrix);
    }
    this._sprayMesh.instanceMatrix.needsUpdate = true;
  }
}

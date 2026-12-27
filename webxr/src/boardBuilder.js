import * as THREE from 'three';

function clamp(v, lo, hi) {
  return Math.max(lo, Math.min(hi, v));
}

function lerp(a, b, t) {
  return a + (b - a) * t;
}

function createSweptFinGeometry(baseLen, depth, thick) {
  const shape = new THREE.Shape();
  shape.moveTo(0, 0);
  shape.bezierCurveTo(baseLen * 0.34, -depth * 0.44, baseLen * 0.80, -depth * 0.94, baseLen * 1.18, -depth);
  shape.bezierCurveTo(baseLen * 1.00, -depth * 0.56, baseLen * 0.84, -depth * 0.22, baseLen * 0.74, 0);
  shape.closePath();

  const geo = new THREE.ExtrudeGeometry(shape, {
    depth: thick,
    bevelEnabled: true,
    bevelThickness: thick * 0.28,
    bevelSize: thick * 0.22,
    bevelSegments: 2,
  });
  geo.translate(-baseLen * 0.38, 0, -thick * 0.5);
  geo.rotateY(-Math.PI * 0.5);
  geo.computeVertexNormals();
  return geo;
}

function createLoftedHullGeometry(stations) {
  const ringPts = 24;
  const zMin = stations[0].z;
  const zMax = stations[stations.length - 1].z;

  const verts = [];
  const uvs = [];
  const indices = [];

  for (let i = 0; i < stations.length; i++) {
    const st = stations[i];
    const u = (st.z - zMin) / (zMax - zMin);
    const ht = st.th * 0.5;
    for (let j = 0; j < ringPts; j++) {
      const ang = (j / ringPts) * Math.PI * 2;
      const ca = Math.cos(ang);
      const sa = Math.sin(ang);
      const x = ca * st.hw;
      let y = sa * ht + st.rk;
      if (sa > 0) y = lerp(y, st.rk + ht * 0.88, 0.40);
      else y = lerp(y, st.rk - ht * 0.84, 0.22);

      verts.push(x, y, st.z);
      const v = (x / Math.max(st.hw, 0.04)) * 0.46 + 0.5;
      uvs.push(clamp(u, 0, 1), clamp(v, 0, 1));
    }
  }

  for (let i = 0; i < stations.length - 1; i++) {
    for (let j = 0; j < ringPts; j++) {
      const jn = (j + 1) % ringPts;
      const a = i * ringPts + j;
      const b = (i + 1) * ringPts + j;
      const c = (i + 1) * ringPts + jn;
      const d = i * ringPts + jn;
      indices.push(a, c, b);
      indices.push(a, d, c);
    }
  }

  const noseIdx = verts.length / 3;
  verts.push(0, stations[0].rk + 0.008, zMin - 0.024);
  uvs.push(0.0, 0.5);
  for (let j = 0; j < ringPts; j++) {
    const jn = (j + 1) % ringPts;
    indices.push(noseIdx, j, jn);
  }

  const tailIdx = verts.length / 3;
  const last = stations.length - 1;
  verts.push(0, stations[last].rk + 0.004, zMax + 0.014);
  uvs.push(1.0, 0.5);
  for (let j = 0; j < ringPts; j++) {
    const jn = (j + 1) % ringPts;
    indices.push(tailIdx, last * ringPts + jn, last * ringPts + j);
  }

  const geom = new THREE.BufferGeometry();
  geom.setAttribute('position', new THREE.Float32BufferAttribute(verts, 3));
  geom.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2));
  geom.setIndex(indices);
  geom.computeVertexNormals();
  return geom;
}

function createBoardTextures(spec) {
  if (typeof document === 'undefined') return { albedoTex: null, roughTex: null };

  const W = 1024;
  const H = 512;
  const p = spec.palette;
  const c = document.createElement('canvas');
  c.width = W;
  c.height = H;
  const ctx = c.getContext('2d');

  const baseGrad = ctx.createLinearGradient(0, 0, 0, H);
  baseGrad.addColorStop(0.0, p.railDark);
  baseGrad.addColorStop(0.14, p.railMid);
  baseGrad.addColorStop(0.24, p.deckEdge);
  baseGrad.addColorStop(0.50, p.deckCenter);
  baseGrad.addColorStop(0.76, p.deckEdge);
  baseGrad.addColorStop(0.86, p.railMid);
  baseGrad.addColorStop(1.0, p.railDark);
  ctx.fillStyle = baseGrad;
  ctx.fillRect(0, 0, W, H);

  if (p.isWoodgrain) {
    for (let y = 0; y < H; y += 3) {
      const wave = Math.sin(y * 0.07) * 0.06 + Math.cos(y * 0.19) * 0.04;
      ctx.fillStyle = `rgba(68, 34, 14, ${(0.08 + Math.abs(wave)).toFixed(3)})`;
      ctx.fillRect(0, y, W, 1.5);
    }
  } else {
    ctx.fillStyle = 'rgba(30, 50, 60, 0.032)';
    for (let x = 0; x < W; x += 6) ctx.fillRect(x, 0, 1, H);
    for (let y = 0; y < H; y += 6) ctx.fillRect(0, y, W, 1);

    ctx.save();
    ctx.fillStyle = p.panelColor;
    ctx.fillRect(0, 0, W * 0.13, H);
    ctx.fillStyle = p.stripeColor;
    ctx.fillRect(W * 0.13, 0, W * 0.020, H);
    ctx.fillStyle = p.pinColor;
    ctx.fillRect(W * 0.150, 0, W * 0.010, H);

    ctx.fillStyle = p.panelColor;
    ctx.fillRect(W * 0.87, 0, W * 0.13, H);
    ctx.fillStyle = p.stripeColor;
    ctx.fillRect(W * 0.850, 0, W * 0.020, H);
    ctx.fillStyle = p.pinColor;
    ctx.fillRect(W * 0.840, 0, W * 0.010, H);
    ctx.restore();
  }

  const cy = H * 0.5;
  ctx.fillStyle = p.stringerColor;
  ctx.fillRect(0, cy - 6, W, 12);
  ctx.fillStyle = '#18100c';
  ctx.fillRect(0, cy - 8, W, 2);
  ctx.fillRect(0, cy + 6, W, 2);
  if (spec.id === 'glider-106') {
    ctx.fillStyle = p.stringerColor;
    ctx.fillRect(0, cy - 64, W, 5);
    ctx.fillRect(0, cy + 59, W, 5);
  }

  // Shaper laminate medallion
  ctx.save();
  ctx.translate(W * 0.31, cy);
  ctx.rotate(Math.PI * 0.5);
  ctx.fillStyle = p.medallionBg;
  ctx.beginPath();
  ctx.ellipse(0, 0, 68, 34, 0, 0, Math.PI * 2);
  ctx.fill();
  ctx.strokeStyle = p.medallionStroke;
  ctx.lineWidth = 3.5;
  ctx.stroke();
  ctx.fillStyle = '#faf6ec';
  ctx.font = 'bold 15px Georgia, serif';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText(p.medallionTitle, 0, -7);
  ctx.fillStyle = p.medallionStroke;
  ctx.font = 'bold 10px monospace';
  ctx.fillText(p.medallionSub, 0, 11);
  ctx.restore();

  for (let i = 0; i < 620; i++) {
    const wx = W * (0.28 + ((i * 73) % 500) / 1000.0);
    const wy = H * (0.14 + ((i * 197) % 720) / 1000.0);
    const r = 1.5 + (i % 4) * 1.4;
    ctx.fillStyle = `rgba(255, 252, 244, ${(0.11 + (i % 5) * 0.03).toFixed(2)})`;
    ctx.beginPath();
    ctx.arc(wx, wy, r, 0, Math.PI * 2);
    ctx.fill();
  }

  const rc = document.createElement('canvas');
  rc.width = 512;
  rc.height = 256;
  const rctx = rc.getContext('2d');
  rctx.fillStyle = p.isWoodgrain ? '#484848' : '#202020';
  rctx.fillRect(0, 0, 512, 256);

  for (let i = 0; i < 1100; i++) {
    const wx = 512 * (0.28 + ((i * 79) % 500) / 1000.0);
    const wy = 256 * (0.14 + ((i * 193) % 720) / 1000.0);
    const r = 2.0 + (i % 5) * 1.6;
    rctx.fillStyle = `rgba(214, 214, 214, ${(0.34 + (i % 4) * 0.12).toFixed(2)})`;
    rctx.beginPath();
    rctx.arc(wx, wy, r, 0, Math.PI * 2);
    rctx.fill();
  }

  const albedoTex = new THREE.CanvasTexture(c);
  albedoTex.colorSpace = THREE.SRGBColorSpace;
  albedoTex.anisotropy = 4;

  const roughTex = new THREE.CanvasTexture(rc);
  roughTex.anisotropy = 4;

  return { albedoTex, roughTex };
}

/**
 * Builds a complete 3D surfboard THREE.Group (lofted hull, PBR textures, leash plug, and fin cluster)
 * for any spec from BOARD_QUIVER.
 */
export function buildQuiverBoardMeshGroup(spec) {
  const group = new THREE.Group();
  const hullGeo = createLoftedHullGeometry(spec.stations);
  const { albedoTex, roughTex } = createBoardTextures(spec);

  const hullMat = new THREE.MeshPhysicalMaterial({
    color: albedoTex ? 0xffffff : 0xf2dfb8,
    map: albedoTex || null,
    roughnessMap: roughTex || null,
    roughness: roughTex ? 1.0 : (spec.palette.isWoodgrain ? 0.34 : 0.15),
    metalness: 0.04,
    clearcoat: spec.palette.isWoodgrain ? 0.45 : 0.90,
    clearcoatRoughness: spec.palette.isWoodgrain ? 0.28 : 0.10,
  });
  group.add(new THREE.Mesh(hullGeo, hullMat));

  const zTail = spec.stations[spec.stations.length - 1].z;
  const plugMat = new THREE.MeshStandardMaterial({ color: 0x22201e, roughness: 0.50 });
  const leashPlug = new THREE.Mesh(new THREE.CylinderGeometry(0.014, 0.014, 0.010, 12), plugMat);
  leashPlug.position.set(0, 0.044, zTail - 0.12);
  group.add(leashPlug);

  const finMat = new THREE.MeshPhysicalMaterial({
    color: spec.palette.finColor || 0x1e303a,
    roughness: 0.14,
    metalness: 0.05,
    transparent: true,
    opacity: 0.88,
    clearcoat: 0.90,
  });

  if (spec.finSetup === 'single') {
    const depth = spec.length >= 2.8 ? 0.245 : 0.215;
    const f = new THREE.Mesh(createSweptFinGeometry(0.195, depth, 0.012), finMat);
    f.position.set(0, 0.002, zTail - 0.24);
    group.add(f);
  } else if (spec.finSetup === 'twin') {
    const keelGeo = createSweptFinGeometry(0.19, 0.145, 0.010);
    for (const s of [-1, 1]) {
      const f = new THREE.Mesh(keelGeo, finMat);
      f.position.set(s * 0.145, 0.004, zTail - 0.24);
      f.rotation.set(0, s * 0.06, -s * 0.10);
      group.add(f);
    }
  } else if (spec.finSetup === 'thruster') {
    const cFin = new THREE.Mesh(createSweptFinGeometry(0.115, 0.125, 0.009), finMat);
    cFin.position.set(0, 0.002, zTail - 0.14);
    group.add(cFin);
    const sGeo = createSweptFinGeometry(0.112, 0.120, 0.009);
    for (const s of [-1, 1]) {
      const f = new THREE.Mesh(sGeo, finMat);
      f.position.set(s * 0.135, 0.004, zTail - 0.30);
      f.rotation.set(0, s * 0.07, -s * 0.11);
      group.add(f);
    }
  } else if (spec.finSetup === 'twoplusone') {
    const cFin = new THREE.Mesh(createSweptFinGeometry(0.17, 0.195, 0.011), finMat);
    cFin.position.set(0, 0.002, zTail - 0.22);
    group.add(cFin);
    const biteGeo = createSweptFinGeometry(0.09, 0.095, 0.008);
    for (const s of [-1, 1]) {
      const f = new THREE.Mesh(biteGeo, finMat);
      f.position.set(s * 0.145, 0.004, zTail - 0.36);
      f.rotation.set(0, s * 0.06, -s * 0.10);
      group.add(f);
    }
  } else if (spec.finSetup === 'quad') {
    const fGeo = createSweptFinGeometry(0.112, 0.122, 0.009);
    const rGeo = createSweptFinGeometry(0.098, 0.108, 0.008);
    for (const s of [-1, 1]) {
      const front = new THREE.Mesh(fGeo, finMat);
      front.position.set(s * 0.145, 0.004, zTail - 0.34);
      front.rotation.set(0, s * 0.07, -s * 0.10);
      group.add(front);
      const rear = new THREE.Mesh(rGeo, finMat);
      rear.position.set(s * 0.095, 0.004, zTail - 0.18);
      rear.rotation.set(0, s * 0.04, -s * 0.08);
      group.add(rear);
    }
  } else if (spec.finSetup === 'bonzer5') {
    const cFin = new THREE.Mesh(createSweptFinGeometry(0.165, 0.178, 0.011), finMat);
    cFin.position.set(0, 0.002, zTail - 0.20);
    group.add(cFin);
    const rGeo = createSweptFinGeometry(0.11, 0.062, 0.008);
    const cfgs = [
      { x: -0.155, z: zTail - 0.40, cant: 0.34, toe: -0.07 },
      { x:  0.155, z: zTail - 0.40, cant: -0.34, toe:  0.07 },
      { x: -0.132, z: zTail - 0.24, cant: 0.34, toe: -0.06 },
      { x:  0.132, z: zTail - 0.24, cant: -0.34, toe:  0.06 },
    ];
    for (const rc of cfgs) {
      const f = new THREE.Mesh(rGeo, finMat);
      f.position.set(rc.x, 0.006, rc.z);
      f.rotation.set(0, rc.toe, rc.cant);
      group.add(f);
    }
  }
  // 'finless' intentionally adds zero fins!

  return group;
}

import * as THREE from 'three';
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js';
import {
  createBrickBrownstoneFacadeTexture,
  createBuildingFacadeTexture,
  createGlassCurtainFacadeTexture,
  createStorefrontTexture,
} from '../textures';
import type { ArenaBuildContext } from './arenaTypes';

const _mat4 = new THREE.Matrix4();
const _quat = new THREE.Quaternion();
const _scale = new THREE.Vector3();
const _v1 = new THREE.Vector3();
const _color = new THREE.Color();

export function buildCyberCitySkyline(ctx: ArenaBuildContext): {
  concreteTowerMat: THREE.MeshStandardMaterial;
  glassTowerMat: THREE.MeshStandardMaterial;
  brickStreetwallMat: THREE.MeshStandardMaterial;
  skylineBeaconMat: THREE.MeshStandardMaterial;
} {
  let concreteTowerMat!: THREE.MeshStandardMaterial;
  let glassTowerMat!: THREE.MeshStandardMaterial;
  let brickStreetwallMat!: THREE.MeshStandardMaterial;
  let skylineBeaconMat!: THREE.MeshStandardMaterial;
  const maxAniso = ctx.renderer.capabilities.getMaxAnisotropy();
  const {
    map: facadeMap,
    emissiveMap: facadeEmissive,
    roughnessMap: facadeRoughness,
    bumpMap: facadeBump,
  } = createBuildingFacadeTexture(maxAniso);
  ctx.track(facadeMap);
  ctx.track(facadeEmissive);
  ctx.track(facadeRoughness);
  ctx.track(facadeBump);

  concreteTowerMat = ctx.track(
    new THREE.MeshStandardMaterial({
      color: 0xaabed4,
      map: facadeMap,
      emissive: 0xd8f3f1,
      emissiveMap: facadeEmissive,
      emissiveIntensity: 0.26,
      roughness: 1.0,
      roughnessMap: facadeRoughness,
      bumpMap: facadeBump,
      bumpScale: 0.16,
      metalness: 0.14,
    }),
  );

  const crownMat = ctx.track(
    new THREE.MeshStandardMaterial({
      color: 0x0c1b2e,
      roughness: 0.90,
      metalness: 0.12,
    }),
  );

  // PPS Life Turquoise rooftop spires
  skylineBeaconMat = ctx.track(
    new THREE.MeshStandardMaterial({
      color: 0x3dc5bd,
      emissive: 0x3dc5bd,
      emissiveIntensity: 1.25,
      roughness: 0.35,
      metalness: 0.25,
    }),
  );

  const {
    map: glassMap,
    emissiveMap: glassEmissive,
    roughnessMap: glassRoughness,
    bumpMap: glassBump,
  } = createGlassCurtainFacadeTexture(maxAniso);
  ctx.track(glassMap);
  ctx.track(glassEmissive);
  ctx.track(glassRoughness);
  ctx.track(glassBump);

  glassTowerMat = ctx.track(
    new THREE.MeshStandardMaterial({
      color: 0x9ab4ce,
      map: glassMap,
      emissive: 0xdcf4f2,
      emissiveMap: glassEmissive,
      emissiveIntensity: 0.30,
      roughness: 1.0,
      roughnessMap: glassRoughness,
      bumpMap: glassBump,
      bumpScale: 0.12,
      metalness: 0.38,
    }),
  );

  // PPS Midnight Navy & slate-ashlar masonry streetwall texture for contiguous 4–7 storey avenue blocks
  const {
    map: brickMap,
    emissiveMap: brickEmissive,
    roughnessMap: brickRoughness,
    bumpMap: brickBump,
  } = createBrickBrownstoneFacadeTexture(maxAniso);
  ctx.track(brickMap);
  ctx.track(brickEmissive);
  ctx.track(brickRoughness);
  ctx.track(brickBump);

  brickStreetwallMat = ctx.track(
    new THREE.MeshStandardMaterial({
      color: 0x9cb4cc,
      map: brickMap,
      emissive: 0xdaf2f0,
      emissiveMap: brickEmissive,
      emissiveIntensity: 0.34,
      roughness: 0.94,
      roughnessMap: brickRoughness,
      bumpMap: brickBump,
      bumpScale: 0.18,
      metalness: 0.10,
    }),
  );

  // PPS Navy, Turquoise & Platinum ground-floor executive storefront texture
  const { map: storefrontMap, emissiveMap: storefrontEmissive } =
    createStorefrontTexture(maxAniso);
  ctx.track(storefrontMap);
  ctx.track(storefrontEmissive);

  const lobbyMat = ctx.track(
    new THREE.MeshStandardMaterial({
      color: 0xffffff,
      map: storefrontMap,
      emissive: 0xd8f2f0,
      emissiveMap: storefrontEmissive,
      emissiveIntensity: 0.62,
      roughness: 0.46,
      metalness: 0.22,
    }),
  );

  // 1. Contiguous shoulder-to-shoulder 4–7 storey PPS slate-navy masonry avenue streetwalls
  // Inner face strictly >= 20.68 so zero geometry ever touches sidewalk [17.85, 20.65] or road [10.89, 17.85]
  const STREETWALL_INNER_FACE = 20.68;
  interface MidRiseSpec {
    x: number;
    z: number;
    w: number;
    d: number;
    h: number;
    side: -1 | 1;
    tint: number;
  }
  const midRises: MidRiseSpec[] = [];
  const brickTintsLeft = [0x90a8c0, 0x829cb8, 0x9eb8ce, 0x8ba4be];
  const brickTintsRight = [0x9cb6ce, 0x8ca8c4, 0xa8c2d6, 0xb2c4d4];

  for (const side of [-1, 1] as const) {
    let cursorZ = 18.0;
    let bIdx = 0;
    while (cursorZ > -86.0) {
      const d = 7.4 + ((bIdx * 5 + (side > 0 ? 2 : 0)) % 4) * 0.95; // contiguous 7.4..10.25m streetfront width
      const w = 6.2 + ((bIdx * 3) % 3) * 0.8;
      const h = 11.8 + ((bIdx * 11 + (side > 0 ? 3 : 7)) % 9); // 4–7 storeys (11.8..19.8m)
      const centerZ = cursorZ - d / 2;
      const centerX = side * (STREETWALL_INNER_FACE + w / 2 + (bIdx % 2) * 0.25);
      const tints = side === -1 ? brickTintsLeft : brickTintsRight;
      midRises.push({
        x: centerX,
        z: centerZ,
        w,
        d,
        h,
        side,
        tint: tints[bIdx % tints.length],
      });
      cursorZ -= d + 0.32; // narrow 32cm historic urban alley reveal
      bIdx++;
    }
  }

  // High-resolution beveled architectural streetwall geometries + 3D belt-courses, pilasters & open-rail balconies
  const midBodyGeo = ctx.track(new RoundedBoxGeometry(1, 1, 1, 4, 0.03));
  const midStoreGeo = ctx.track(new RoundedBoxGeometry(1.03, 1, 0.99, 4, 0.025));
  const midCorniceGeo = ctx.track(new RoundedBoxGeometry(1.09, 0.46, 1.02, 4, 0.03));
  const midBeltGeo = ctx.track(new RoundedBoxGeometry(1.05, 0.22, 1.01, 3, 0.02));
  const balconySlabGeo = ctx.track(new RoundedBoxGeometry(1, 0.09, 1, 2, 0.02));
  const balconyRailGeo = ctx.track(new THREE.BoxGeometry(0.08, 0.56, 1));

  const midBodyInst = new THREE.InstancedMesh(
    midBodyGeo,
    brickStreetwallMat,
    midRises.length,
  );
  const midStoreInst = new THREE.InstancedMesh(midStoreGeo, lobbyMat, midRises.length);
  const midCorniceInst = new THREE.InstancedMesh(midCorniceGeo, crownMat, midRises.length);
  const midBeltInst = new THREE.InstancedMesh(midBeltGeo, crownMat, midRises.length);
  const fireEscapeMat = ctx.track(
    new THREE.MeshStandardMaterial({ color: 0x0e1928, roughness: 0.42, metalness: 0.82 }),
  );
  const balconySlabInst = new THREE.InstancedMesh(
    balconySlabGeo,
    fireEscapeMat,
    midRises.length * 2,
  );
  const balconyRailInst = new THREE.InstancedMesh(
    balconyRailGeo,
    fireEscapeMat,
    midRises.length * 2,
  );
  let feIdx = 0;

  midRises.forEach((m, idx) => {
    _quat.identity();
    // Upper ashlar masonry shaft
    _scale.set(m.w, m.h, m.d);
    _v1.set(m.x, m.h / 2, m.z);
    _mat4.compose(_v1, _quat, _scale);
    _color.setHex(m.tint);
    midBodyInst.setMatrixAt(idx, _mat4);
    midBodyInst.setColorAt(idx, _color);

    // Executive street-level storefront plinth (ground floor 3.4m)
    _scale.set(m.w, 3.4, m.d);
    _v1.set(m.x, 1.7, m.z);
    _mat4.compose(_v1, _quat, _scale);
    midStoreInst.setMatrixAt(idx, _mat4);

    // Projecting roofline stone cornice & mid-height architectural belt course
    _scale.set(m.w, 1, m.d);
    _v1.set(m.x, m.h + 0.22, m.z);
    _mat4.compose(_v1, _quat, _scale);
    midCorniceInst.setMatrixAt(idx, _mat4);

    _scale.set(m.w, 1, m.d);
    _v1.set(m.x, Math.min(m.h - 2.2, 7.6), m.z);
    _mat4.compose(_v1, _quat, _scale);
    midBeltInst.setMatrixAt(idx, _mat4);

    // Sleek architectural wrought-iron balcony slabs & top guardrails on street-facing facade
    const faceX = m.x - m.side * (m.w / 2 + 0.24);
    const balcZ = m.z + (idx % 2 === 0 ? 0.85 : -0.85);
    const balcLen = Math.min(2.8, m.d * 0.38);
    for (let tier = 0; tier < 2; tier++) {
      const by = 5.2 + tier * 3.5;
      _scale.set(0.52, 1, balcLen);
      _v1.set(faceX, by, balcZ);
      _mat4.compose(_v1, _quat, _scale);
      balconySlabInst.setMatrixAt(feIdx, _mat4);

      _scale.set(0.50, 0.56, balcLen);
      _v1.set(faceX - m.side * 0.21, by + 0.30, balcZ);
      _mat4.compose(_v1, _quat, _scale);
      balconyRailInst.setMatrixAt(feIdx, _mat4);
      feIdx++;
    }
  });

  midBodyInst.instanceMatrix.needsUpdate = true;
  if (midBodyInst.instanceColor) midBodyInst.instanceColor.needsUpdate = true;
  midStoreInst.instanceMatrix.needsUpdate = true;
  midCorniceInst.instanceMatrix.needsUpdate = true;
  midBeltInst.instanceMatrix.needsUpdate = true;
  balconySlabInst.instanceMatrix.needsUpdate = true;
  balconyRailInst.instanceMatrix.needsUpdate = true;
  midBodyInst.computeBoundingSphere();
  midStoreInst.computeBoundingSphere();
  midCorniceInst.computeBoundingSphere();
  midBeltInst.computeBoundingSphere();
  balconySlabInst.computeBoundingSphere();
  balconyRailInst.computeBoundingSphere();
  ctx.scene.add(
    midBodyInst,
    midStoreInst,
    midCorniceInst,
    midBeltInst,
    balconySlabInst,
    balconyRailInst,
  );

  // 2. Tall misty concrete & glass skyscrapers rising behind the historic streetwall & deep in the rainy canyon
  interface TowerSpec {
    x: number;
    z: number;
    w: number;
    d: number;
    h: number;
    tint: number;
  }

  const specs: TowerSpec[] = [];
  const palette = [0xb8cde0, 0x9ab4ce, 0xa6d1d0, 0xc9d6e2];

  // Second-tier tall skyscrapers behind left & right mid-rise streetwalls (|x| >= 30.2)
  for (let i = 0; i < 20; i++) {
    const side = i % 2 === 0 ? -1 : 1;
    const row = Math.floor(i / 2);
    const z = 12 - row * 11.5;
    const w = 6.5 + ((row * 5) % 5);
    const d = 6.5 + ((row * 9) % 5);
    const x = side * (30.2 + w / 2 + ((row * 7 + (side > 0 ? 3 : 0)) % 10));
    const h = 24 + ((row * 23 + i * 5) % 36);
    specs.push({ x, z, w, d, h, tint: palette[(i + 1) % palette.length] });
  }

  // Iconic stepped Art-Deco tower silhouette in the misty central canyon (matches center-back tower in reference photo!)
  specs.push({ x: 4.4, z: -96, w: 7.4, d: 7.4, h: 38, tint: 0xa4c8d8 });
  specs.push({ x: -6.8, z: -106, w: 6.8, d: 6.8, h: 44, tint: 0x96b6d2 });

  // Distant horizon towers placed strictly behind the road corridor (z <= -98) keeping avenue lanes clear
  for (let i = 0; i < 14; i++) {
    const spread = -48 + i * 7.4;
    if (Math.abs(spread) < 9.5) continue;
    if (Math.abs(spread) > 10.2 && Math.abs(spread) < 20.5) continue;
    const z = -98 - ((i * 13) % 26);
    const w = 5.8 + (i % 4);
    const d = 5.8 + ((i * 3) % 4);
    const h = 26 + ((i * 17) % 38);
    specs.push({ x: spread, z, w, d, h, tint: palette[(i + 2) % palette.length] });
  }

  const count = specs.length;
  const shaftGeo = ctx.track(new RoundedBoxGeometry(1, 1, 1, 4, 0.035));
  const crownGeo = ctx.track(new RoundedBoxGeometry(0.68, 1, 0.68, 4, 0.04));
  const spireGeo = ctx.track(new THREE.CylinderGeometry(0.045, 0.12, 1, 12));
  const hvacGeo = ctx.track(new RoundedBoxGeometry(0.28, 0.65, 0.24, 3, 0.03));

  const concreteSpecs = specs.filter((_, idx) => idx % 2 === 0);
  const glassSpecs = specs.filter((_, idx) => idx % 2 === 1);

  const concreteShaftInst = new THREE.InstancedMesh(
    shaftGeo,
    concreteTowerMat,
    concreteSpecs.length,
  );
  const glassShaftInst = new THREE.InstancedMesh(
    shaftGeo,
    glassTowerMat,
    glassSpecs.length,
  );
  const crownInst = new THREE.InstancedMesh(crownGeo, crownMat, count);
  const spireInst = new THREE.InstancedMesh(spireGeo, skylineBeaconMat, count);
  const hvacInst = new THREE.InstancedMesh(hvacGeo, crownMat, count);

  let concreteIdx = 0;
  let glassIdx = 0;

  specs.forEach((s, idx) => {
    _scale.set(s.w, s.h, s.d);
    _v1.set(s.x, s.h / 2, s.z);
    _quat.identity();
    _mat4.compose(_v1, _quat, _scale);
    _color.setHex(s.tint);
    if (idx % 2 === 0) {
      concreteShaftInst.setMatrixAt(concreteIdx, _mat4);
      concreteShaftInst.setColorAt(concreteIdx, _color);
      concreteIdx++;
    } else {
      glassShaftInst.setMatrixAt(glassIdx, _mat4);
      glassShaftInst.setColorAt(glassIdx, _color);
      glassIdx++;
    }

    // Stepped Art-Deco penthouse crown
    const crownH = 3.0 + (idx % 3) * 1.1;
    _scale.set(s.w, crownH, s.d);
    _v1.set(s.x, s.h + crownH / 2, s.z);
    _mat4.compose(_v1, _quat, _scale);
    crownInst.setMatrixAt(idx, _mat4);

    // Rooftop spire
    const spireH = 3.8 + (idx % 4) * 1.4;
    _scale.set(1, spireH, 1);
    _v1.set(s.x, s.h + crownH + spireH / 2, s.z);
    _mat4.compose(_v1, _quat, _scale);
    spireInst.setMatrixAt(idx, _mat4);

    // Asymmetric rooftop HVAC mechanical unit
    const hvacOffX = (idx % 2 === 0 ? 0.18 : -0.18) * s.w;
    const hvacOffZ = (idx % 3 === 0 ? 0.16 : -0.14) * s.d;
    _scale.set(s.w, 1.1 + (idx % 3) * 0.35, s.d);
    _v1.set(s.x + hvacOffX, s.h + crownH + 0.55, s.z + hvacOffZ);
    _mat4.compose(_v1, _quat, _scale);
    hvacInst.setMatrixAt(idx, _mat4);
  });

  concreteShaftInst.instanceMatrix.needsUpdate = true;
  if (concreteShaftInst.instanceColor) concreteShaftInst.instanceColor.needsUpdate = true;
  glassShaftInst.instanceMatrix.needsUpdate = true;
  if (glassShaftInst.instanceColor) glassShaftInst.instanceColor.needsUpdate = true;
  crownInst.instanceMatrix.needsUpdate = true;
  spireInst.instanceMatrix.needsUpdate = true;
  hvacInst.instanceMatrix.needsUpdate = true;

  concreteShaftInst.computeBoundingSphere();
  glassShaftInst.computeBoundingSphere();
  crownInst.computeBoundingSphere();
  spireInst.computeBoundingSphere();
  hvacInst.computeBoundingSphere();

  ctx.scene.add(
    concreteShaftInst,
    glassShaftInst,
    crownInst,
    spireInst,
    hvacInst,
  );
  return { concreteTowerMat, glassTowerMat, brickStreetwallMat, skylineBeaconMat };
}

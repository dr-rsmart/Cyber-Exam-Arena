import * as THREE from 'three';
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js';
import {
  createCobblestoneMedianTextures,
  createLampHaloTexture,
  createNeonGridTexture,
  createRainyAsphaltTextures,
  createWetLightStreakTexture,
} from '../textures';
import type { ArenaBuildContext } from './arenaTypes';

export function buildGroundAndDais(ctx: ArenaBuildContext): {
  gridTexture: THREE.CanvasTexture;
} {
  let gridTexture!: THREE.CanvasTexture;
  const maxAniso = ctx.renderer.capabilities.getMaxAnisotropy();
  gridTexture = ctx.track(createNeonGridTexture(maxAniso));

  // Rain-dampened dark basalt & asphalt urban plaza floor (no circular puddle spots)
  const groundGeo = ctx.track(new THREE.PlaneGeometry(240, 240, 1, 1));
  const groundMat = ctx.track(
    new THREE.MeshStandardMaterial({
      color: 0xc2cfdf,
      map: gridTexture,
      roughness: 0.54,
      metalness: 0.16,
    }),
  );
  const groundMesh = new THREE.Mesh(groundGeo, groundMat);
  groundMesh.rotation.x = -Math.PI / 2;
  groundMesh.position.y = 0;
  groundMesh.receiveShadow = !ctx.isSoftwareGl;
  ctx.scene.add(groundMesh);

  // Rain-slicked wet asphalt avenues (anisotropic longitudinal grain + wet clearcoat, zero circular spots!)
  const {
    map: wetAsphaltMap,
    roughnessMap: wetRoadRoughness,
    bumpMap: wetRoadBump,
  } = createRainyAsphaltTextures(maxAniso);
  ctx.track(wetAsphaltMap);
  ctx.track(wetRoadRoughness);
  ctx.track(wetRoadBump);

  const roadMat = ctx.track(
    new THREE.MeshPhysicalMaterial({
      color: 0xffffff,
      map: wetAsphaltMap,
      roughness: 0.92,
      roughnessMap: wetRoadRoughness,
      bumpMap: wetRoadBump,
      bumpScale: 0.055,
      metalness: 0.16,
      clearcoat: 0.92,
      clearcoatRoughness: 0.15,
    }),
  );

  // Raised wet granite cobblestone median strip + twin gleaming steel tram/drainage rails (signature centerpiece from reference image)
  const {
    map: cobbleMap,
    roughnessMap: cobbleRoughness,
    bumpMap: cobbleBump,
  } = createCobblestoneMedianTextures(maxAniso);
  ctx.track(cobbleMap);
  ctx.track(cobbleRoughness);
  ctx.track(cobbleBump);

  const cobbleMedianMat = ctx.track(
    new THREE.MeshPhysicalMaterial({
      color: 0xd8e2f0,
      map: cobbleMap,
      roughness: 0.95,
      roughnessMap: cobbleRoughness,
      bumpMap: cobbleBump,
      bumpScale: 0.15,
      metalness: 0.14,
      clearcoat: 0.96,
      clearcoatRoughness: 0.11,
    }),
  );
  const steelRailMat = ctx.track(
    new THREE.MeshStandardMaterial({
      color: 0x526073,
      roughness: 0.18,
      metalness: 0.90,
    }),
  );

  const tireTrackMat = ctx.track(
    new THREE.MeshBasicMaterial({
      color: 0x030508,
      transparent: true,
      opacity: 0.34,
    }),
  );
  const sidewalkMat = ctx.track(
    new THREE.MeshPhysicalMaterial({
      color: 0x171c24,
      roughness: 0.62,
      metalness: 0.08,
      clearcoat: 0.55,
      clearcoatRoughness: 0.28,
    }),
  );
  const curbStoneMat = ctx.track(
    new THREE.MeshPhysicalMaterial({
      color: 0x222936,
      roughness: 0.52,
      metalness: 0.12,
      clearcoat: 0.65,
      clearcoatRoughness: 0.22,
    }),
  );
  const edgeLineMat = ctx.track(
    new THREE.MeshBasicMaterial({
      color: 0x94a3b8,
      transparent: true,
      opacity: 0.18,
    }),
  );
  const poleMat = ctx.track(
    new THREE.MeshStandardMaterial({ color: 0x0e1d30, roughness: 0.38, metalness: 0.78 }),
  );
  const coolLampLensMat = ctx.track(new THREE.MeshBasicMaterial({ color: 0xe8f4ff }));
  const warmGlobeLensMat = ctx.track(new THREE.MeshBasicMaterial({ color: 0xe6e0cf }));
  const redSignalLensMat = ctx.track(new THREE.MeshBasicMaterial({ color: 0x3dc5bd }));

  const haloTex = ctx.track(createLampHaloTexture());
  const coolHaloMat = ctx.track(
    new THREE.SpriteMaterial({
      map: haloTex,
      color: 0xd8eeff,
      transparent: true,
      opacity: 0.48,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
    }),
  );
  const warmHaloMat = ctx.track(
    new THREE.SpriteMaterial({
      map: haloTex,
      color: 0xd6cab0,
      transparent: true,
      opacity: 0.48,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
    }),
  );
  const redHaloMat = ctx.track(
    new THREE.SpriteMaterial({
      map: haloTex,
      color: 0x3dc5bd,
      transparent: true,
      opacity: 0.52,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
    }),
  );

  // Horizontally rippled, vertically stretched wet-road reflection ribbons in PPS palette (zero circular spots!)
  const streakTex = ctx.track(createWetLightStreakTexture());
  const makeWetStreakMat = (hex: number, opacity: number) =>
    ctx.track(
      new THREE.MeshBasicMaterial({
        map: streakTex,
        color: hex,
        transparent: true,
        opacity,
        depthWrite: false,
        blending: THREE.AdditiveBlending,
      }),
    );
  const coolSilverStreakMat = makeWetStreakMat(0xcfe8ff, 0.30);
  const warmAmberStreakMat = makeWetStreakMat(0x3dc5bd, 0.34);
  const warmGoldStreakMat = makeWetStreakMat(0xc9b482, 0.24);
  const crimsonStreakMat = makeWetStreakMat(0x5cd4cd, 0.28);

  // Spatial Corridor Contract (strictly disjoint X zones from center outward):
  // Dais:        centered at (0, 0, -2.2), radius <= 10.35 (exposes wet cobblestone median in foreground z > 8.2!)
  // Inner Curb:  |x| in [10.55, 10.89] (center ±10.72)
  // Roadway:     |x| in [10.89, 17.85] (center ±14.37, width 6.96; lanes at ±12.42 and ±16.32; cobblestone median at ±14.37)
  // Sidewalk:    |x| in [17.85, 20.65] (center ±19.25, width 2.80)
  // Streetwall:  inner storefront/brick face >= 20.68 (zero encroachment on sidewalk or road)
  const roadGeo = ctx.track(new THREE.PlaneGeometry(6.96, 168));
  const cobbleMedianGeo = ctx.track(new RoundedBoxGeometry(0.84, 0.065, 166, 2, 0.02));
  const steelRailGeo = ctx.track(new THREE.BoxGeometry(0.055, 0.072, 166));
  const innerCurbGeo = ctx.track(new RoundedBoxGeometry(0.34, 0.13, 166, 2, 0.03));
  const trackGeo = ctx.track(new THREE.PlaneGeometry(0.95, 166));
  const sidewalkGeo = ctx.track(new RoundedBoxGeometry(2.80, 0.16, 168, 2, 0.04));
  const edgeLineGeo = ctx.track(new THREE.PlaneGeometry(0.07, 164));
  const streakPlaneGeo = ctx.track(new THREE.PlaneGeometry(1, 1));

  // Street furniture & tree geometries
  const tallPoleGeo = ctx.track(new THREE.CylinderGeometry(0.065, 0.095, 6.2, 8));
  const curvedArmGeo = ctx.track(new THREE.BoxGeometry(1.65, 0.07, 0.07));
  const cobraHeadGeo = ctx.track(new RoundedBoxGeometry(0.46, 0.09, 0.22, 2, 0.03));

  const vintagePostGeo = ctx.track(new THREE.CylinderGeometry(0.06, 0.11, 4.1, 8));
  const vintagePostBaseGeo = ctx.track(new THREE.CylinderGeometry(0.15, 0.19, 0.55, 8));
  const globeLanternGeo = ctx.track(new THREE.SphereGeometry(0.22, 12, 10));
  const globeCapGeo = ctx.track(new THREE.ConeGeometry(0.18, 0.16, 8));
  const bollardGeo = ctx.track(new THREE.CylinderGeometry(0.075, 0.085, 0.88, 8));
  const trashBinGeo = ctx.track(new THREE.CylinderGeometry(0.22, 0.21, 0.82, 10));

  const busSignBoardGeo = ctx.track(new THREE.BoxGeometry(0.05, 0.72, 0.44));
  const busSignHeaderMat = ctx.track(new THREE.MeshStandardMaterial({ color: 0xdce6f2, roughness: 0.5 }));
  const busSignBandMat = ctx.track(new THREE.MeshStandardMaterial({ color: 0x3dc5bd, roughness: 0.5 }));

  const awningGeo = ctx.track(new RoundedBoxGeometry(1.38, 0.12, 4.8, 2, 0.03));
  const burgundyAwningMat = ctx.track(
    new THREE.MeshStandardMaterial({ color: 0x0a223c, roughness: 0.82, metalness: 0.08 }),
  );
  const charcoalAwningMat = ctx.track(
    new THREE.MeshStandardMaterial({ color: 0x13304f, roughness: 0.82, metalness: 0.08 }),
  );
  const bladeSignGeo = ctx.track(new RoundedBoxGeometry(0.76, 1.18, 0.14, 2, 0.03));
  const bladeCapGeo = ctx.track(new THREE.ConeGeometry(0.42, 0.26, 4));
  const redBladeSignMat = ctx.track(
    new THREE.MeshStandardMaterial({
      color: 0x3dc5bd,
      emissive: 0x2ba8a0,
      emissiveIntensity: 1.15,
      roughness: 0.32,
    }),
  );
  const amberBladeSignMat = ctx.track(
    new THREE.MeshStandardMaterial({
      color: 0xb09555,
      emissive: 0x8f7740,
      emissiveIntensity: 0.95,
      roughness: 0.35,
    }),
  );

  // Multi-layered deciduous wet avenue tree geometries & materials
  const treeGrateGeo = ctx.track(new THREE.BoxGeometry(1.15, 0.03, 1.15));
  const trunkGeo = ctx.track(new THREE.CylinderGeometry(0.11, 0.16, 3.2, 14));
  const branchGeo = ctx.track(new THREE.CylinderGeometry(0.045, 0.075, 1.35, 10));
  const foliageGeo = ctx.track(new THREE.IcosahedronGeometry(0.95, 2));
  const trunkMat = ctx.track(
    new THREE.MeshStandardMaterial({ color: 0x1c1613, roughness: 0.78, metalness: 0.04 }),
  );
  const deepFoliageMat = ctx.track(
    new THREE.MeshStandardMaterial({ color: 0x1d2916, roughness: 0.72, metalness: 0.04 }),
  );
  const litFoliageMat = ctx.track(
    new THREE.MeshStandardMaterial({
      color: 0x45572c,
      emissive: 0x243015,
      emissiveIntensity: 0.32,
      roughness: 0.66,
      metalness: 0.05,
    }),
  );

  const addWetStreak = (
    x: number,
    z: number,
    w: number,
    len: number,
    mat: THREE.MeshBasicMaterial,
  ) => {
    const m = new THREE.Mesh(streakPlaneGeo, mat);
    m.rotation.x = -Math.PI / 2;
    m.scale.set(w, len, 1);
    m.position.set(x, 0.031, z);
    ctx.scene.add(m);
  };

  const addLeafyStreetTree = (tx: number, tz: number, scaleMult: number, coolLit: boolean) => {
    const tree = new THREE.Group();
    tree.position.set(tx, 0.16, tz);

    const grate = new THREE.Mesh(treeGrateGeo, poleMat);
    grate.position.y = 0.015;
    tree.add(grate);

    const trunk = new THREE.Mesh(trunkGeo, trunkMat);
    trunk.position.y = 1.6 * scaleMult;
    trunk.scale.set(scaleMult, scaleMult, scaleMult);
    tree.add(trunk);

    for (const bSide of [-1, 1]) {
      const limb = new THREE.Mesh(branchGeo, trunkMat);
      limb.position.set(bSide * 0.34 * scaleMult, 2.95 * scaleMult, bSide * 0.12);
      limb.rotation.z = -bSide * 0.48;
      limb.rotation.x = bSide * 0.18;
      tree.add(limb);
    }

    // 5 overlapping irregular foliage boughs (keeps lowest leaves >= 3.2m clear of traffic!)
    const puffs: Array<[number, number, number, number, boolean]> = [
      [0, 3.85, 0, 1.12, false],
      [-0.68, 3.55, 0.36, 0.88, false],
      [0.66, 3.65, -0.32, 0.92, coolLit],
      [-0.32, 4.55, -0.28, 0.95, coolLit],
      [0.42, 4.42, 0.38, 0.86, coolLit],
    ];
    puffs.forEach(([px, py, pz, rScale, isUpperLit], idx) => {
      const bough = new THREE.Mesh(foliageGeo, isUpperLit ? litFoliageMat : deepFoliageMat);
      bough.position.set(px * scaleMult, py * scaleMult, pz * scaleMult);
      bough.scale.set(rScale * 1.08 * scaleMult, rScale * 0.78 * scaleMult, rScale * 1.04 * scaleMult);
      bough.rotation.set(idx * 0.7, idx * 1.1, idx * 0.4);
      tree.add(bough);
    });

    ctx.scene.add(tree);
  };

  for (const side of [-1, 1]) {
    const roadX = side * 14.37;
    const road = new THREE.Mesh(roadGeo, roadMat);
    road.rotation.x = -Math.PI / 2;
    road.position.set(roadX, 0.02, -34);
    road.receiveShadow = !ctx.isSoftwareGl;
    ctx.scene.add(road);

    // Inner granite curbstone separating arena plaza from wet avenue
    const innerCurb = new THREE.Mesh(innerCurbGeo, curbStoneMat);
    innerCurb.position.set(side * 10.72, 0.065, -34);
    ctx.scene.add(innerCurb);

    // Raised wet granite cobblestone median strip + twin gleaming steel rails down center of each avenue
    const median = new THREE.Mesh(cobbleMedianGeo, cobbleMedianMat);
    median.position.set(roadX, 0.048, -34);
    median.receiveShadow = !ctx.isSoftwareGl;
    ctx.scene.add(median);

    for (const railOff of [-0.41, 0.41]) {
      const rail = new THREE.Mesh(steelRailGeo, steelRailMat);
      rail.position.set(roadX + railOff, 0.052, -34);
      ctx.scene.add(rail);
    }

    // Subtle wet white shoulder lines
    for (const edgeOff of [-3.22, 3.22]) {
      const wLine = new THREE.Mesh(edgeLineGeo, edgeLineMat);
      wLine.rotation.x = -Math.PI / 2;
      wLine.position.set(roadX + edgeOff, 0.026, -34);
      ctx.scene.add(wLine);
    }

    // Tire-wear polish tracks along each traffic lane (±1.95 from avenue center -> ±12.42 & ±16.32)
    for (const offset of [-1.95, 1.95]) {
      const track = new THREE.Mesh(trackGeo, tireTrackMat);
      track.rotation.x = -Math.PI / 2;
      track.position.set(roadX + offset, 0.024, -34);
      ctx.scene.add(track);
    }

    const sidewalk = new THREE.Mesh(sidewalkGeo, sidewalkMat);
    sidewalk.position.set(side * 19.25, 0.08, -34);
    sidewalk.receiveShadow = !ctx.isSoftwareGl;
    ctx.scene.add(sidewalk);

    if (side === -1) {
      // LEFT AVENUE: Cool silver-white curved cobra streetlights, lush wet leafy trees, transit signs & silver/crimson wet road sheen
      for (let z = 14; z >= -70; z -= 21) {
        const poleX = -18.32;
        const pole = new THREE.Mesh(tallPoleGeo, poleMat);
        pole.position.set(poleX, 3.1, z);
        ctx.scene.add(pole);

        const arm = new THREE.Mesh(curvedArmGeo, poleMat);
        arm.position.set(poleX + 0.78, 6.12, z);
        arm.rotation.z = -0.14;
        ctx.scene.add(arm);

        const head = new THREE.Mesh(cobraHeadGeo, coolLampLensMat);
        head.position.set(poleX + 1.52, 5.98, z);
        ctx.scene.add(head);

        const halo = new THREE.Sprite(coolHaloMat);
        halo.position.set(poleX + 1.52, 5.92, z);
        halo.scale.set(3.6, 3.6, 1);
        ctx.scene.add(halo);

        // Anisotropic cool-silver wet road reflection ribbon under each cobra streetlight
        addWetStreak(-16.15, z + 3.5, 2.45, 14.0, coolSilverStreakMat);
      }

      // Crimson brake-light / signal wet reflection ribbon in the misty left lane
      addWetStreak(-12.55, -24, 1.65, 18.0, crimsonStreakMat);
      addWetStreak(-15.85, -46, 1.50, 16.0, crimsonStreakMat);

      // Bus / Metro route sign & curbside cylindrical bin (foreground left detail from reference photo)
      for (const sz of [5, -37]) {
        const signPole = new THREE.Mesh(vintagePostGeo, poleMat);
        signPole.position.set(-18.22, 2.05, sz);
        ctx.scene.add(signPole);

        const board = new THREE.Mesh(busSignBoardGeo, busSignHeaderMat);
        board.position.set(-18.17, 3.35, sz);
        ctx.scene.add(board);

        const redBand = new THREE.Mesh(
          ctx.track(new THREE.BoxGeometry(0.06, 0.18, 0.45)),
          busSignBandMat,
        );
        redBand.position.set(-18.17, 3.48, sz);
        ctx.scene.add(redBand);

        const bin = new THREE.Mesh(trashBinGeo, poleMat);
        bin.position.set(-18.52, 0.57, sz + 2.4);
        ctx.scene.add(bin);
      }

      // Row of mature wet leafy avenue trees filtering the cool streetlights
      const leftTreeZ = [11, -2, -16, -30, -44, -58, -72];
      leftTreeZ.forEach((tz, idx) => {
        addLeafyStreetTree(-18.88, tz, 1.02 + (idx % 3) * 0.08, true);
      });
    } else {
      // RIGHT AVENUE: Warm vintage post-top globe lanterns, red vertical shop blade signs, burgundy awnings, bollards & warm amber/crimson wet reflections
      for (let z = 12; z >= -72; z -= 16.8) {
        const postX = 18.30;
        const base = new THREE.Mesh(vintagePostBaseGeo, poleMat);
        base.position.set(postX, 0.43, z);
        ctx.scene.add(base);

        const post = new THREE.Mesh(vintagePostGeo, poleMat);
        post.position.set(postX, 2.2, z);
        ctx.scene.add(post);

        const globe = new THREE.Mesh(globeLanternGeo, warmGlobeLensMat);
        globe.position.set(postX, 4.38, z);
        globe.scale.set(0.94, 1.20, 0.94);
        ctx.scene.add(globe);

        const cap = new THREE.Mesh(globeCapGeo, poleMat);
        cap.position.set(postX, 4.68, z);
        ctx.scene.add(cap);

        const halo = new THREE.Sprite(warmHaloMat);
        halo.position.set(postX, 4.38, z);
        halo.scale.set(3.8, 3.8, 1);
        ctx.scene.add(halo);

        // Rich warm golden-amber & storefront reflection ribbons shimmering across the wet right road
        addWetStreak(16.15, z + 3.2, 2.65, 14.5, warmAmberStreakMat);
        addWetStreak(12.65, z + 1.5, 2.05, 12.0, warmGoldStreakMat);
      }

      // Crimson storefront neon / taillight reflections on the wet right asphalt
      addWetStreak(16.45, 3.5, 1.55, 12.5, crimsonStreakMat);
      addWetStreak(15.95, -30.0, 1.65, 15.0, crimsonStreakMat);

      // Cast-iron sidewalk safety bollards along the right curb
      for (let bz = 15; bz >= -45; bz -= 7.5) {
        const bollard = new THREE.Mesh(bollardGeo, poleMat);
        bollard.position.set(18.10, 0.60, bz);
        ctx.scene.add(bollard);
      }

      // Slanted burgundy/charcoal storefront canvas awnings + glowing red/amber vertical blade signs
      for (let az = 8; az >= -64; az -= 12) {
        const isBurgundy = Math.abs(az) % 24 === 8;
        const awning = new THREE.Mesh(
          awningGeo,
          isBurgundy ? burgundyAwningMat : charcoalAwningMat,
        );
        awning.position.set(20.05, 3.18, az);
        awning.rotation.z = 0.34;
        ctx.scene.add(awning);

        const blade = new THREE.Mesh(
          bladeSignGeo,
          isBurgundy ? redBladeSignMat : amberBladeSignMat,
        );
        blade.position.set(19.95, 4.45, az + 3.2);
        ctx.scene.add(blade);

        const bladeRoof = new THREE.Mesh(bladeCapGeo, warmGlobeLensMat);
        bladeRoof.position.set(19.95, 5.18, az + 3.2);
        bladeRoof.rotation.y = Math.PI / 4;
        ctx.scene.add(bladeRoof);
      }

      // Occasional smaller sidewalk trees further down the right block
      addLeafyStreetTree(18.92, -25, 0.88, false);
      addLeafyStreetTree(18.92, -55, 0.92, false);
    }
  }

  // Continuous central rain-slicked boulevard & raised wet cobblestone tramway median (from camera foreground z = 26 straight through to z = -102!)
  const centralVistaRoad = new THREE.Mesh(
    ctx.track(new THREE.PlaneGeometry(21.1, 130)),
    roadMat,
  );
  centralVistaRoad.rotation.x = -Math.PI / 2;
  centralVistaRoad.position.set(0, 0.018, -38);
  centralVistaRoad.receiveShadow = !ctx.isSoftwareGl;
  ctx.scene.add(centralVistaRoad);

  const centralCobble = new THREE.Mesh(
    ctx.track(new RoundedBoxGeometry(0.92, 0.068, 128, 2, 0.02)),
    cobbleMedianMat,
  );
  centralCobble.position.set(0, 0.048, -38);
  centralCobble.receiveShadow = !ctx.isSoftwareGl;
  ctx.scene.add(centralCobble);

  const centralRailGeo = ctx.track(new THREE.BoxGeometry(0.058, 0.075, 128));
  for (const rOff of [-0.45, 0.45]) {
    const cRail = new THREE.Mesh(centralRailGeo, steelRailMat);
    cRail.position.set(rOff, 0.052, -38);
    ctx.scene.add(cRail);
  }

  // Foreground wet-asphalt reflection sheen flanking the cobblestone median (cool silver left, warm amber/crimson right)
  addWetStreak(-3.2, 13.5, 3.2, 11.5, coolSilverStreakMat);
  addWetStreak(3.2, 13.5, 3.4, 11.5, warmAmberStreakMat);
  addWetStreak(5.4, 11.5, 1.9, 9.5, crimsonStreakMat);

  // Glowing distant red traffic signals & wet crimson/amber reflection ribbons in the misty central canyon
  const signalBoxGeo = ctx.track(new RoundedBoxGeometry(0.28, 0.68, 0.22, 2, 0.03));
  const signalDotGeo = ctx.track(new THREE.SphereGeometry(0.085, 8, 8));
  for (const [sx, sz] of [
    [-11.2, -46],
    [11.2, -52],
    [-2.4, -64],
    [2.6, -74],
  ] as const) {
    const sBox = new THREE.Mesh(signalBoxGeo, poleMat);
    sBox.position.set(sx, 4.4, sz);
    ctx.scene.add(sBox);

    const sDot = new THREE.Mesh(signalDotGeo, redSignalLensMat);
    sDot.position.set(sx, 4.56, sz + 0.11);
    ctx.scene.add(sDot);

    const sHalo = new THREE.Sprite(redHaloMat);
    sHalo.position.set(sx, 4.56, sz + 0.15);
    sHalo.scale.set(2.4, 2.4, 1);
    ctx.scene.add(sHalo);
  }
  addWetStreak(-1.8, -38, 1.6, 22, crimsonStreakMat);
  addWetStreak(2.1, -44, 1.9, 24, warmAmberStreakMat);

  // Subtle overhead catenary streetcar / utility wires sagging gently across the rainy canyon
  const wireMat = ctx.track(
    new THREE.MeshBasicMaterial({
      color: 0x1e2633,
      transparent: true,
      opacity: 0.55,
    }),
  );
  for (const wz of [-4, -24, -46, -68]) {
    const curve = new THREE.QuadraticBezierCurve3(
      new THREE.Vector3(-20.6, 10.6, wz),
      new THREE.Vector3(0, 9.75, wz),
      new THREE.Vector3(20.6, 10.5, wz + 1.2),
    );
    const wireGeo = ctx.track(new THREE.TubeGeometry(curve, 20, 0.018, 4, false));
    const wire = new THREE.Mesh(wireGeo, wireMat);
    ctx.scene.add(wire);
  }

  // Multi-part Central Arena Dais (PPS Navy & Brushed Investment Gold trim — centered at z = -2.2 so foreground cobblestone median shines!)
  const daisGroup = new THREE.Group();
  daisGroup.position.set(0, 0, -2.2);
  const darkMetal = ctx.track(
    new THREE.MeshStandardMaterial({
      color: 0x091e35,
      roughness: 0.52,
      metalness: 0.64,
    }),
  );
  const brushedRim = ctx.track(
    new THREE.MeshStandardMaterial({
      color: 0x163152,
      roughness: 0.24,
      metalness: 0.86,
    }),
  );
  const conduitGlow = ctx.track(
    new THREE.MeshStandardMaterial({
      color: 0xd1b675,
      emissive: 0xb09555,
      emissiveIntensity: 1.25,
      roughness: 0.22,
      metalness: 0.72,
    }),
  );

  const lowerTier = new THREE.Mesh(
    ctx.track(new THREE.CylinderGeometry(9.6, 10.35, 0.24, 8)),
    darkMetal,
  );
  lowerTier.position.y = 0.12;
  lowerTier.receiveShadow = !ctx.isSoftwareGl;
  daisGroup.add(lowerTier);

  const upperTier = new THREE.Mesh(
    ctx.track(new THREE.CylinderGeometry(8.7, 9.3, 0.14, 8)),
    brushedRim,
  );
  upperTier.position.y = 0.31;
  upperTier.receiveShadow = !ctx.isSoftwareGl;
  daisGroup.add(upperTier);

  const trimRing = new THREE.Mesh(
    ctx.track(new THREE.TorusGeometry(8.9, 0.08, 10, 48)),
    conduitGlow,
  );
  trimRing.rotation.x = Math.PI / 2;
  trimRing.position.y = 0.39;
  daisGroup.add(trimRing);

  // Four perimeter scanner pylons grounded flush on the dais edge
  const pylonBaseGeo = ctx.track(new THREE.BoxGeometry(0.95, 0.6, 0.95));
  const pylonPostGeo = ctx.track(new THREE.BoxGeometry(0.45, 2.2, 0.45));
  const pylonCapGeo = ctx.track(new THREE.OctahedronGeometry(0.26, 0));
  const pylonAngles = [Math.PI * 0.22, Math.PI * 0.78, Math.PI * 1.22, Math.PI * 1.78];

  for (const angle of pylonAngles) {
    const px = Math.cos(angle) * 8.85;
    const pz = Math.sin(angle) * 8.85;
    const pylon = new THREE.Group();
    pylon.position.set(px, 0.38, pz);

    const base = new THREE.Mesh(pylonBaseGeo, darkMetal);
    base.position.y = 0.3;
    pylon.add(base);

    const post = new THREE.Mesh(pylonPostGeo, brushedRim);
    post.position.y = 1.4;
    pylon.add(post);

    const cap = new THREE.Mesh(pylonCapGeo, conduitGlow);
    cap.position.y = 2.75;
    pylon.add(cap);

    daisGroup.add(pylon);
  }

  ctx.scene.add(daisGroup);
  return { gridTexture };
}

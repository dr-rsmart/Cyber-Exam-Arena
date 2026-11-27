import * as THREE from 'three';
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js';
import {
  createAlloyWheelTexture,
  createCarWindshieldTexture,
  createCommercialBodyTexture,
  createContactShadowTexture,
  createTankerTrailerTexture,
  createVehicleFasciaTextures,
  createWetLightStreakTexture,
} from '../textures';
import type { ArenaBuildContext, TrafficCar } from './arenaTypes';

export function buildCityTraffic(ctx: ArenaBuildContext): TrafficCar[] {
  const trafficCars: TrafficCar[] = [];
  const maxAniso = ctx.renderer.capabilities.getMaxAnisotropy();

  // High-definition procedural automotive textures (wheels, glass with headrests/frit, fascias, tanker & coach liveries)
  const alloyWheelTex = ctx.track(createAlloyWheelTexture(maxAniso, false));
  const heavyWheelTex = ctx.track(createAlloyWheelTexture(maxAniso, true));
  const windshieldTex = ctx.track(createCarWindshieldTexture(maxAniso));
  const { rearMap, rearEmissive, frontMap, frontEmissive } =
    createVehicleFasciaTextures(maxAniso);
  ctx.track(rearMap);
  ctx.track(rearEmissive);
  ctx.track(frontMap);
  ctx.track(frontEmissive);
  const tankerTex = ctx.track(createTankerTrailerTexture(maxAniso));
  const { map: busSideMap, emissiveMap: busSideEmissive } = createCommercialBodyTexture(
    maxAniso,
    'bus',
  );
  ctx.track(busSideMap);
  ctx.track(busSideEmissive);
  const { map: boxSideMap, emissiveMap: boxSideEmissive } = createCommercialBodyTexture(
    maxAniso,
    'boxtruck',
  );
  ctx.track(boxSideMap);
  ctx.track(boxSideEmissive);

  // Realistic metallic clearcoat automotive finishes (catch night streetlamp & sky reflections cleanly like Attachment 2)
  const carColors = [0xb8c4d2, 0xd6dfe8, 0x56667a, 0x9aa8b8, 0x243852, 0xc4c0b4];
  const bodyMats = carColors.map((hex) =>
    ctx.track(
      new THREE.MeshPhysicalMaterial({
        color: hex,
        roughness: 0.22,
        metalness: 0.62,
        clearcoat: 1.0,
        clearcoatRoughness: 0.06,
      }),
    ),
  );
  const cabinGlassMat = ctx.track(
    new THREE.MeshPhysicalMaterial({
      color: 0xffffff,
      map: windshieldTex,
      roughness: 0.08,
      metalness: 0.18,
      clearcoat: 1.0,
      clearcoatRoughness: 0.04,
    }),
  );
  const sideGlassMat = ctx.track(
    new THREE.MeshPhysicalMaterial({
      color: 0x0b131e,
      roughness: 0.08,
      metalness: 0.22,
      clearcoat: 1.0,
      clearcoatRoughness: 0.04,
    }),
  );
  const rearFasciaMats = carColors.map((hex) =>
    ctx.track(
      new THREE.MeshStandardMaterial({
        color: hex,
        map: rearMap,
        emissive: 0xffffff,
        emissiveMap: rearEmissive,
        emissiveIntensity: 1.25,
        roughness: 0.28,
        metalness: 0.42,
      }),
    ),
  );
  const frontFasciaMats = carColors.map((hex) =>
    ctx.track(
      new THREE.MeshStandardMaterial({
        color: hex,
        map: frontMap,
        emissive: 0xffffff,
        emissiveMap: frontEmissive,
        emissiveIntensity: 1.35,
        roughness: 0.28,
        metalness: 0.42,
      }),
    ),
  );

  const busBodyMat = ctx.track(
    new THREE.MeshPhysicalMaterial({
      color: 0x16283e,
      roughness: 0.28,
      metalness: 0.42,
      clearcoat: 0.85,
      clearcoatRoughness: 0.10,
    }),
  );
  const busSidePanelMat = ctx.track(
    new THREE.MeshStandardMaterial({
      color: 0xffffff,
      map: busSideMap,
      emissive: 0xffffff,
      emissiveMap: busSideEmissive,
      emissiveIntensity: 0.58,
      roughness: 0.24,
      metalness: 0.32,
    }),
  );
  const busSignMat = ctx.track(new THREE.MeshBasicMaterial({ color: 0x3dc5bd }));

  const truckCabMat = ctx.track(
    new THREE.MeshPhysicalMaterial({
      color: 0xaab8c8,
      roughness: 0.26,
      metalness: 0.56,
      clearcoat: 0.90,
      clearcoatRoughness: 0.10,
    }),
  );
  const truckCargoMat = ctx.track(
    new THREE.MeshStandardMaterial({
      color: 0xd0dae5,
      roughness: 0.48,
      metalness: 0.28,
    }),
  );
  const boxSidePanelMat = ctx.track(
    new THREE.MeshStandardMaterial({
      color: 0xffffff,
      map: boxSideMap,
      emissive: 0xffffff,
      emissiveMap: boxSideEmissive,
      emissiveIntensity: 0.45,
      roughness: 0.42,
      metalness: 0.30,
    }),
  );
  const tankerBarrelMat = ctx.track(
    new THREE.MeshPhysicalMaterial({
      color: 0xffffff,
      map: tankerTex,
      roughness: 0.26,
      metalness: 0.72,
      clearcoat: 0.75,
      clearcoatRoughness: 0.14,
    }),
  );
  const tankerDomeMat = ctx.track(
    new THREE.MeshPhysicalMaterial({
      color: 0x94a3b8,
      roughness: 0.24,
      metalness: 0.78,
      clearcoat: 0.8,
      clearcoatRoughness: 0.12,
    }),
  );

  const bikeMat = ctx.track(
    new THREE.MeshPhysicalMaterial({
      color: 0x3dc5bd,
      roughness: 0.20,
      metalness: 0.62,
      clearcoat: 1.0,
      clearcoatRoughness: 0.06,
    }),
  );
  const riderMat = ctx.track(
    new THREE.MeshStandardMaterial({
      color: 0x111827,
      roughness: 0.85,
      metalness: 0.08,
    }),
  );
  const tireMat = ctx.track(
    new THREE.MeshStandardMaterial({
      color: 0x0d1016,
      roughness: 0.86,
      metalness: 0.06,
    }),
  );
  const alloyWheelFaceMat = ctx.track(
    new THREE.MeshStandardMaterial({
      map: alloyWheelTex,
      transparent: true,
      roughness: 0.24,
      metalness: 0.76,
    }),
  );
  const heavyWheelFaceMat = ctx.track(
    new THREE.MeshStandardMaterial({
      map: heavyWheelTex,
      transparent: true,
      roughness: 0.30,
      metalness: 0.72,
    }),
  );
  const darkTrimMat = ctx.track(
    new THREE.MeshStandardMaterial({ color: 0x0c1118, roughness: 0.68, metalness: 0.28 }),
  );
  const jeansMat = ctx.track(
    new THREE.MeshStandardMaterial({ color: 0x1e293b, roughness: 0.88, metalness: 0.04 }),
  );
  const chromeMat = ctx.track(
    new THREE.MeshStandardMaterial({ color: 0xe2e8f0, roughness: 0.14, metalness: 0.92 }),
  );
  const visorMat = ctx.track(
    new THREE.MeshPhysicalMaterial({
      color: 0x05080f,
      roughness: 0.08,
      metalness: 0.2,
      clearcoat: 1.0,
      clearcoatRoughness: 0.04,
    }),
  );
  const helmetShellMat = ctx.track(
    new THREE.MeshPhysicalMaterial({
      color: 0x1e2430,
      roughness: 0.20,
      metalness: 0.38,
      clearcoat: 1.0,
      clearcoatRoughness: 0.06,
    }),
  );
  const headlightMat = ctx.track(new THREE.MeshBasicMaterial({ color: 0xfff8e2 }));
  const taillightMat = ctx.track(new THREE.MeshBasicMaterial({ color: 0xe62419 }));
  const amberMarkerMat = ctx.track(new THREE.MeshBasicMaterial({ color: 0xf59e0b }));
  const plateMat = ctx.track(
    new THREE.MeshStandardMaterial({ color: 0x2b5b8c, roughness: 0.38, metalness: 0.2 }),
  );

  const shadowTex = ctx.track(createContactShadowTexture());
  const vehicleShadowMat = ctx.track(
    new THREE.MeshBasicMaterial({
      map: shadowTex,
      transparent: true,
      opacity: 0.88,
      depthWrite: false,
    }),
  );

  // Helper: extrude a smooth Bezier/spline automotive side-profile symmetrically across width X
  const extrudeSmoothShape = (
    shape: THREE.Shape,
    widthX: number,
    bevel = 0.065,
    bevelSegs = 5,
  ): THREE.BufferGeometry => {
    const geo = new THREE.ExtrudeGeometry(shape, {
      depth: widthX,
      bevelEnabled: bevel > 0,
      bevelThickness: bevel,
      bevelSize: bevel * 0.88,
      bevelSegments: bevelSegs,
      curveSegments: 28,
    });
    geo.translate(0, 0, -widthX / 2);
    geo.rotateY(-Math.PI / 2);
    geo.computeVertexNormals();
    return ctx.track(geo);
  };

  // 1. Smooth Bezier-curved Executive Sedan lower body & arched cabin greenhouse (modeled after Attachment 2 Crown Vic / Executive Sedan)
  const sedanBodyShape = new THREE.Shape();
  sedanBodyShape.moveTo(-1.88, 0.22);
  sedanBodyShape.quadraticCurveTo(-1.98, 0.23, -1.97, 0.42);
  sedanBodyShape.quadraticCurveTo(-1.94, 0.64, -1.78, 0.68);
  sedanBodyShape.lineTo(-1.18, 0.71);
  sedanBodyShape.lineTo(0.88, 0.68);
  sedanBodyShape.bezierCurveTo(1.38, 0.67, 1.78, 0.60, 1.92, 0.46);
  sedanBodyShape.quadraticCurveTo(1.98, 0.35, 1.92, 0.21);
  sedanBodyShape.closePath();
  const sedanLowerBodyGeo = extrudeSmoothShape(sedanBodyShape, 1.48, 0.08, 5);

  const sedanCabinShape = new THREE.Shape();
  sedanCabinShape.moveTo(-1.26, 0.67);
  sedanCabinShape.lineTo(0.84, 0.66);
  sedanCabinShape.bezierCurveTo(0.62, 0.92, 0.38, 1.13, 0.08, 1.15);
  sedanCabinShape.bezierCurveTo(-0.28, 1.16, -0.58, 1.15, -0.82, 1.06);
  sedanCabinShape.quadraticCurveTo(-1.06, 0.92, -1.26, 0.67);
  sedanCabinShape.closePath();
  const sedanSideGlassGeo = extrudeSmoothShape(sedanCabinShape, 1.30, 0.03, 4);
  const sedanRoofCapGeo = ctx.track(new RoundedBoxGeometry(1.28, 0.07, 0.96, 4, 0.03));
  const sedanBPillarGeo = ctx.track(new THREE.BoxGeometry(1.35, 0.42, 0.09));

  const sedanBumperGeo = ctx.track(new RoundedBoxGeometry(1.64, 0.23, 0.32, 5, 0.08));
  const sedanRubStripGeo = ctx.track(new RoundedBoxGeometry(1.66, 0.045, 0.34, 3, 0.015));
  const sedanSideRubGeo = ctx.track(new THREE.BoxGeometry(1.63, 0.04, 2.05));
  const sedanDoorHandleGeo = ctx.track(new RoundedBoxGeometry(1.64, 0.032, 0.14, 2, 0.01));
  const sedanFasciaPlaneGeo = ctx.track(new THREE.PlaneGeometry(1.48, 0.38));
  const sedanWindshieldPlaneGeo = ctx.track(new THREE.PlaneGeometry(1.22, 0.54));
  const sedanExhaustTipGeo = ctx.track(new THREE.CylinderGeometry(0.038, 0.038, 0.18, 14));
  sedanExhaustTipGeo.rotateX(Math.PI / 2);

  // 3D wraparound multi-chamber headlamp, tail-lamp, reverse, fog & CHMSL geometries (visible from all 360° angles!)
  const carWrapHeadGeo = ctx.track(new RoundedBoxGeometry(0.36, 0.13, 0.24, 3, 0.03));
  const carWrapTailGeo = ctx.track(new RoundedBoxGeometry(0.38, 0.16, 0.26, 3, 0.03));
  const suvWrapTailGeo = ctx.track(new RoundedBoxGeometry(0.24, 0.34, 0.24, 3, 0.03));
  const cornerAmberGeo = ctx.track(new RoundedBoxGeometry(0.07, 0.11, 0.18, 2, 0.02));
  const reverseLensGeo = ctx.track(new THREE.BoxGeometry(0.18, 0.06, 0.04));
  const chmslGeo = ctx.track(new THREE.BoxGeometry(0.46, 0.035, 0.04));
  const fogLampGeo = ctx.track(new RoundedBoxGeometry(0.16, 0.065, 0.05, 2, 0.015));
  const carGrilleFrameGeo = ctx.track(new RoundedBoxGeometry(0.76, 0.19, 0.06, 3, 0.02));
  const carGrilleCoreGeo = ctx.track(new RoundedBoxGeometry(0.68, 0.14, 0.07, 2, 0.015));
  const trunkGarnishGeo = ctx.track(new THREE.BoxGeometry(0.66, 0.035, 0.04));
  const reverseWhiteMat = ctx.track(new THREE.MeshBasicMaterial({ color: 0xeef6ff }));

  // 2. Smooth Bezier-curved Luxury Urban SUV (upright cabin, roof rails, tailgate spare wheel — like Attachment 2 center lane SUV)
  const suvBodyShape = new THREE.Shape();
  suvBodyShape.moveTo(-1.82, 0.28);
  suvBodyShape.quadraticCurveTo(-1.90, 0.45, -1.85, 0.78);
  suvBodyShape.lineTo(0.86, 0.76);
  suvBodyShape.bezierCurveTo(1.36, 0.75, 1.74, 0.70, 1.84, 0.54);
  suvBodyShape.quadraticCurveTo(1.88, 0.36, 1.78, 0.26);
  suvBodyShape.closePath();
  const suvLowerBodyGeo = extrudeSmoothShape(suvBodyShape, 1.54, 0.07, 5);

  const suvCabinShape = new THREE.Shape();
  suvCabinShape.moveTo(-1.76, 0.75);
  suvCabinShape.lineTo(0.78, 0.74);
  suvCabinShape.quadraticCurveTo(0.52, 1.24, 0.28, 1.32);
  suvCabinShape.lineTo(-1.54, 1.32);
  suvCabinShape.quadraticCurveTo(-1.68, 1.26, -1.76, 0.75);
  suvCabinShape.closePath();
  const suvSideGlassGeo = extrudeSmoothShape(suvCabinShape, 1.42, 0.03, 4);
  const suvRoofCapGeo = ctx.track(new RoundedBoxGeometry(1.42, 0.08, 1.86, 4, 0.03));
  const suvPillarGeo = ctx.track(new THREE.BoxGeometry(1.46, 0.54, 0.10));
  const suvRoofRailGeo = ctx.track(new THREE.BoxGeometry(0.05, 0.05, 1.65));
  const suvStepBoardGeo = ctx.track(new THREE.BoxGeometry(1.72, 0.05, 1.68));

  // 3. High-segment 32-sided Tires & Outward-Facing Textured Machined Alloy / Alcoa Wheel Discs
  const carTireGeo = ctx.track(new THREE.CylinderGeometry(0.29, 0.29, 0.21, 32));
  carTireGeo.rotateZ(Math.PI / 2);
  const carWheelDiscGeo = ctx.track(new THREE.CircleGeometry(0.288, 32));
  const carArchGeo = ctx.track(
    new THREE.CylinderGeometry(0.335, 0.335, 0.24, 24, 1, false, 0, Math.PI),
  );
  carArchGeo.rotateZ(Math.PI / 2);

  const suvTireGeo = ctx.track(new THREE.CylinderGeometry(0.33, 0.33, 0.23, 32));
  suvTireGeo.rotateZ(Math.PI / 2);
  const suvWheelDiscGeo = ctx.track(new THREE.CircleGeometry(0.328, 32));
  const suvArchGeo = ctx.track(
    new THREE.CylinderGeometry(0.38, 0.38, 0.28, 24, 1, false, 0, Math.PI),
  );
  suvArchGeo.rotateZ(Math.PI / 2);

  const heavyTireGeo = ctx.track(new THREE.CylinderGeometry(0.36, 0.36, 0.26, 32));
  heavyTireGeo.rotateZ(Math.PI / 2);
  const heavyWheelDiscGeo = ctx.track(new THREE.CircleGeometry(0.358, 32));

  // 4. Modern City Transit Coach & Commercial Box-Truck / Semi-Tanker Rig geometries
  const busBodyGeo = ctx.track(new RoundedBoxGeometry(1.96, 1.68, 6.45, 5, 0.13));
  const busSidePlaneGeo = ctx.track(new THREE.PlaneGeometry(6.10, 1.48));
  const busBumperGeo = ctx.track(new RoundedBoxGeometry(2.00, 0.28, 6.58, 4, 0.06));
  const busFrontWinGeo = ctx.track(new RoundedBoxGeometry(1.78, 0.78, 0.08, 4, 0.03));
  const busWiperGeo = ctx.track(new THREE.BoxGeometry(0.54, 0.025, 0.03));
  const busSignGeo = ctx.track(new RoundedBoxGeometry(1.26, 0.16, 0.06, 2, 0.02));
  const busAcPodGeo = ctx.track(new RoundedBoxGeometry(1.24, 0.20, 1.35, 4, 0.06));
  const mirrorGeo = ctx.track(new RoundedBoxGeometry(0.16, 0.26, 0.10, 3, 0.02));
  const carMirrorGeo = ctx.track(new RoundedBoxGeometry(0.17, 0.10, 0.12, 3, 0.03));

  // Aerodynamic Semi-Tractor & Box-Truck Cab (smooth sloped hood + sleeper cab like Attachment 2 tanker tractor!)
  const tractorCabShape = new THREE.Shape();
  tractorCabShape.moveTo(0.85, 0.42);
  tractorCabShape.lineTo(3.15, 0.42);
  tractorCabShape.quadraticCurveTo(3.24, 0.76, 3.08, 1.04);
  tractorCabShape.bezierCurveTo(2.82, 1.12, 2.52, 1.16, 2.34, 1.22);
  tractorCabShape.quadraticCurveTo(2.08, 1.66, 1.82, 1.92);
  tractorCabShape.quadraticCurveTo(1.42, 2.08, 0.85, 2.06);
  tractorCabShape.closePath();
  const tractorCabGeo = extrudeSmoothShape(tractorCabShape, 1.76, 0.08, 5);

  const truckChassisGeo = ctx.track(new THREE.BoxGeometry(1.06, 0.24, 6.55));
  const truckFuelTankGeo = ctx.track(new THREE.CylinderGeometry(0.21, 0.21, 1.15, 24));
  truckFuelTankGeo.rotateX(Math.PI / 2);
  const truckGrilleGeo = ctx.track(new RoundedBoxGeometry(1.12, 0.54, 0.07, 3, 0.03));
  const truckGrilleBarGeo = ctx.track(new THREE.BoxGeometry(1.04, 0.035, 0.085));
  const truckFenderGeo = ctx.track(new RoundedBoxGeometry(1.96, 0.36, 0.92, 4, 0.10));
  const truckStackGeo = ctx.track(new THREE.CylinderGeometry(0.052, 0.058, 1.86, 16));
  const truckStepGeo = ctx.track(new THREE.BoxGeometry(1.92, 0.06, 0.48));
  const truckBumperGeo = ctx.track(new RoundedBoxGeometry(1.96, 0.28, 0.30, 4, 0.05));
  const truckWindshieldGeo = ctx.track(new RoundedBoxGeometry(1.56, 0.52, 0.06, 3, 0.02));
  const truckSideWinGeo = ctx.track(new RoundedBoxGeometry(1.82, 0.46, 0.68, 2, 0.02));
  const mudflapGeo = ctx.track(new THREE.BoxGeometry(0.46, 0.34, 0.03));

  // Box Cargo Body + Cylindrical Brushed-Metal Semi-Tanker Trailer (Attachment 2!)
  const truckCargoGeo = ctx.track(new RoundedBoxGeometry(1.94, 1.92, 4.15, 4, 0.06));
  const boxSidePlaneGeo = ctx.track(new THREE.PlaneGeometry(3.98, 1.78));
  const truckDoorRodGeo = ctx.track(new THREE.CylinderGeometry(0.022, 0.022, 1.78, 12));

  const tankerCylinderGeo = ctx.track(new THREE.CylinderGeometry(0.78, 0.78, 4.35, 36));
  tankerCylinderGeo.rotateX(Math.PI / 2);
  const tankerDomeGeo = ctx.track(new THREE.SphereGeometry(0.78, 32, 22));
  const tankerSaddleGeo = ctx.track(new RoundedBoxGeometry(1.38, 0.42, 0.38, 3, 0.04));
  const tankerCatwalkGeo = ctx.track(new THREE.BoxGeometry(0.42, 0.05, 4.15));

  // 5. Sport Motorbike & Rider geometries
  const bikeTireGeo = ctx.track(new THREE.CylinderGeometry(0.27, 0.27, 0.14, 32));
  bikeTireGeo.rotateZ(Math.PI / 2);
  const bikeWheelDiscGeo = ctx.track(new THREE.CircleGeometry(0.268, 32));
  const bikeNoseShape = new THREE.Shape();
  bikeNoseShape.moveTo(0.14, 0.48);
  bikeNoseShape.quadraticCurveTo(0.64, 0.56, 0.62, 0.64);
  bikeNoseShape.quadraticCurveTo(0.46, 0.80, 0.12, 0.70);
  bikeNoseShape.closePath();
  const bikeNoseFairingGeo = extrudeSmoothShape(bikeNoseShape, 0.30, 0.03, 4);
  const bikeEngineGeo = ctx.track(new RoundedBoxGeometry(0.30, 0.30, 0.58, 3, 0.05));
  const bikeTankGeo = ctx.track(new RoundedBoxGeometry(0.34, 0.24, 0.50, 4, 0.08));
  const bikeSeatGeo = ctx.track(new RoundedBoxGeometry(0.28, 0.10, 0.48, 3, 0.04));
  const bikeTailGeo = ctx.track(new RoundedBoxGeometry(0.24, 0.14, 0.46, 3, 0.05));
  const bikeForkGeo = ctx.track(new THREE.CylinderGeometry(0.03, 0.025, 0.66, 14));
  const bikeWindscreenGeo = ctx.track(new RoundedBoxGeometry(0.28, 0.24, 0.04, 3, 0.015));
  const bikeExhaustGeo = ctx.track(new THREE.CylinderGeometry(0.042, 0.052, 0.70, 16));
  bikeExhaustGeo.rotateX(Math.PI / 2);
  const bikeHandleGeo = ctx.track(new THREE.BoxGeometry(0.66, 0.04, 0.045));
  const bikePegGeo = ctx.track(new THREE.BoxGeometry(0.52, 0.036, 0.036));

  const riderPelvisGeo = ctx.track(new RoundedBoxGeometry(0.31, 0.16, 0.22, 4, 0.06));
  const riderTorsoGeo = ctx.track(new THREE.CapsuleGeometry(0.145, 0.29, 10, 18));
  const riderThighGeo = ctx.track(new THREE.CapsuleGeometry(0.07, 0.27, 8, 14));
  const riderCalfGeo = ctx.track(new THREE.CapsuleGeometry(0.058, 0.27, 8, 14));
  const riderBootGeo = ctx.track(new RoundedBoxGeometry(0.10, 0.09, 0.21, 3, 0.03));
  const riderUpperArmGeo = ctx.track(new THREE.CapsuleGeometry(0.05, 0.21, 8, 14));
  const riderForearmGeo = ctx.track(new THREE.CapsuleGeometry(0.044, 0.21, 8, 14));
  const helmetGeo = ctx.track(new THREE.SphereGeometry(0.14, 24, 20));
  const helmetChinGeo = ctx.track(new RoundedBoxGeometry(0.18, 0.10, 0.14, 3, 0.04));
  const visorGeo = ctx.track(new RoundedBoxGeometry(0.21, 0.085, 0.10, 3, 0.03));

  const lensGeo = ctx.track(new RoundedBoxGeometry(0.28, 0.10, 0.05, 2, 0.015));
  const smallLensGeo = ctx.track(new RoundedBoxGeometry(0.15, 0.09, 0.05, 2, 0.015));
  const plateGeo = ctx.track(new THREE.BoxGeometry(0.38, 0.11, 0.02));

  const sedanShadowGeo = ctx.track(new THREE.PlaneGeometry(2.05, 4.35));
  const heavyShadowGeo = ctx.track(new THREE.PlaneGeometry(2.45, 7.25));
  const bikeShadowGeo = ctx.track(new THREE.PlaneGeometry(0.85, 2.05));

  const addRollingWheels = (
    group: THREE.Group,
    wheelsOut: Array<{ pivot: THREE.Group; radius: number }>,
    coords: [number, number][],
    radius: number,
    halfWidth: number,
    wGeo: THREE.BufferGeometry,
    discGeo: THREE.BufferGeometry,
    discMat: THREE.Material,
    bothSides = false,
  ) => {
    for (const [wx, wz] of coords) {
      const pivot = new THREE.Group();
      pivot.position.set(wx, radius, wz);

      const tire = new THREE.Mesh(wGeo, tireMat);
      pivot.add(tire);

      if (bothSides || wx >= 0) {
        const outerR = new THREE.Mesh(discGeo, discMat);
        outerR.position.x = halfWidth + 0.004;
        outerR.rotation.y = Math.PI / 2;
        pivot.add(outerR);
      }
      if (bothSides || wx <= 0) {
        const outerL = new THREE.Mesh(discGeo, discMat);
        outerL.position.x = -(halfWidth + 0.004);
        outerL.rotation.y = -Math.PI / 2;
        pivot.add(outerL);
      }

      group.add(pivot);
      wheelsOut.push({ pivot, radius });
    }
  };

  type VehicleKind = 'sedan' | 'suv' | 'tanker' | 'bus' | 'truck' | 'motorbike';

  const buildVehicle = (
    kind: VehicleKind,
    colorIdx: number,
  ): {
    root: THREE.Group;
    bodyRig: THREE.Group;
    wheels: Array<{ pivot: THREE.Group; radius: number }>;
    halfLen: number;
  } => {
    const root = new THREE.Group();
    const bodyRig = new THREE.Group();
    root.add(bodyRig);
    const wheels: Array<{ pivot: THREE.Group; radius: number }> = [];

    // Shared tractor-front helper for both Semi-Tanker & Box-Delivery rigs
    const buildTractorFront = () => {
      const cab = new THREE.Mesh(tractorCabGeo, truckCabMat);
      bodyRig.add(cab);

      const frontFender = new THREE.Mesh(truckFenderGeo, truckCabMat);
      frontFender.scale.set(1, 1, 1.18);
      frontFender.position.set(0, 0.56, 2.68);
      bodyRig.add(frontFender);

      const bumper = new THREE.Mesh(truckBumperGeo, chromeMat);
      bumper.position.set(0, 0.36, 3.22);
      bodyRig.add(bumper);

      const frontPlate = new THREE.Mesh(plateGeo, plateMat);
      frontPlate.position.set(0, 0.36, 3.38);
      bodyRig.add(frontPlate);

      const grille = new THREE.Mesh(truckGrilleGeo, darkTrimMat);
      grille.position.set(0, 0.76, 3.23);
      bodyRig.add(grille);
      for (let gy = 0.56; gy <= 0.96; gy += 0.10) {
        const bar = new THREE.Mesh(truckGrilleBarGeo, chromeMat);
        bar.position.set(0, gy, 3.24);
        bodyRig.add(bar);
      }

      const windshield = new THREE.Mesh(truckWindshieldGeo, cabinGlassMat);
      windshield.position.set(0, 1.54, 2.15);
      windshield.rotation.x = -0.44;
      bodyRig.add(windshield);

      const sideWin = new THREE.Mesh(truckSideWinGeo, sideGlassMat);
      sideWin.position.set(0, 1.52, 1.48);
      bodyRig.add(sideWin);

      const step = new THREE.Mesh(truckStepGeo, chromeMat);
      step.position.set(0, 0.38, 1.55);
      bodyRig.add(step);

      for (const tx of [-0.74, 0.74]) {
        const tank = new THREE.Mesh(truckFuelTankGeo, chromeMat);
        tank.position.set(tx, 0.48, 0.72);
        bodyRig.add(tank);

        const stack = new THREE.Mesh(truckStackGeo, chromeMat);
        stack.position.set(tx * 1.12, 1.54, 0.82);
        bodyRig.add(stack);

        const mirror = new THREE.Mesh(mirrorGeo, chromeMat);
        mirror.position.set(tx * 1.32, 1.52, 1.92);
        bodyRig.add(mirror);

        // Flush fender-mounted twin-beam headlamps + outer amber corner turn indicators
        const head = new THREE.Mesh(lensGeo, headlightMat);
        head.position.set(tx * 1.02, 0.58, 3.23);
        bodyRig.add(head);

        const sideAmber = new THREE.Mesh(cornerAmberGeo, amberMarkerMat);
        sideAmber.position.set(tx * 1.30, 0.58, 3.12);
        bodyRig.add(sideAmber);
      }

      // 3 amber roof clearance markers
      for (const mx of [-0.42, 0, 0.42]) {
        const marker = new THREE.Mesh(smallLensGeo, amberMarkerMat);
        marker.scale.set(0.55, 0.45, 0.6);
        marker.position.set(mx, 2.10, 1.62);
        bodyRig.add(marker);
      }
    };

    if (kind === 'tanker') {
      // Articulated Cylindrical Brushed-Metal Semi-Tanker Rig (modeled after Attachment 2!)
      const shadow = new THREE.Mesh(heavyShadowGeo, vehicleShadowMat);
      shadow.rotation.x = -Math.PI / 2;
      shadow.position.y = 0.015;
      root.add(shadow);

      addRollingWheels(
        root,
        wheels,
        [
          [-0.86, 2.52],
          [0.86, 2.52],
          [-0.86, 0.05],
          [0.86, 0.05],
          [-0.86, -0.78],
          [0.86, -0.78],
          [-0.86, -2.28],
          [0.86, -2.28],
          [-0.86, -3.10],
          [0.86, -3.10],
        ],
        0.36,
        0.13,
        heavyTireGeo,
        heavyWheelDiscGeo,
        heavyWheelFaceMat,
      );

      const chassis = new THREE.Mesh(truckChassisGeo, darkTrimMat);
      chassis.position.set(0, 0.46, -0.18);
      bodyRig.add(chassis);

      buildTractorFront();

      // Cylindrical stainless/slate tank barrel + hemispherical front/rear domes + saddle bolsters + top catwalk
      const barrel = new THREE.Mesh(tankerCylinderGeo, tankerBarrelMat);
      barrel.position.set(0, 1.48, -1.32);
      bodyRig.add(barrel);

      for (const dz of [0.85, -3.49]) {
        const dome = new THREE.Mesh(tankerDomeGeo, tankerDomeMat);
        dome.scale.set(1, 1, 0.42);
        dome.position.set(0, 1.48, dz);
        bodyRig.add(dome);
      }

      for (const sz of [0.15, -2.55]) {
        const saddle = new THREE.Mesh(tankerSaddleGeo, darkTrimMat);
        saddle.position.set(0, 0.78, sz);
        bodyRig.add(saddle);
      }

      const catwalk = new THREE.Mesh(tankerCatwalkGeo, chromeMat);
      catwalk.position.set(0, 2.28, -1.32);
      bodyRig.add(catwalk);

      const rearUnderride = new THREE.Mesh(truckBumperGeo, darkTrimMat);
      rearUnderride.position.set(0, 0.42, -3.52);
      bodyRig.add(rearUnderride);

      const rearPlate = new THREE.Mesh(plateGeo, plateMat);
      rearPlate.position.set(0, 0.44, -3.68);
      bodyRig.add(rearPlate);

      for (const lx of [-0.72, 0.72]) {
        const flap = new THREE.Mesh(mudflapGeo, darkTrimMat);
        flap.position.set(lx, 0.32, -3.48);
        bodyRig.add(flap);

        const tail = new THREE.Mesh(lensGeo, taillightMat);
        tail.position.set(lx * 0.88, 0.46, -3.68);
        bodyRig.add(tail);

        const turn = new THREE.Mesh(smallLensGeo, amberMarkerMat);
        turn.position.set(lx * 1.18, 0.46, -3.68);
        bodyRig.add(turn);

        // Upper rear tank bulkhead brake/clearance lamps
        const upperTail = new THREE.Mesh(smallLensGeo, taillightMat);
        upperTail.position.set(lx * 0.65, 1.72, -3.82);
        bodyRig.add(upperTail);
      }

      return { root, bodyRig, wheels, halfLen: 4.5 };
    }

    if (kind === 'bus') {
      const shadow = new THREE.Mesh(heavyShadowGeo, vehicleShadowMat);
      shadow.rotation.x = -Math.PI / 2;
      shadow.position.y = 0.015;
      root.add(shadow);

      addRollingWheels(
        root,
        wheels,
        [
          [-0.88, 1.98],
          [0.88, 1.98],
          [-0.88, -1.92],
          [0.88, -1.92],
        ],
        0.36,
        0.13,
        heavyTireGeo,
        heavyWheelDiscGeo,
        heavyWheelFaceMat,
      );

      const bumper = new THREE.Mesh(busBumperGeo, darkTrimMat);
      bumper.position.y = 0.42;
      bodyRig.add(bumper);

      const body = new THREE.Mesh(busBodyGeo, busBodyMat);
      body.position.y = 1.20;
      bodyRig.add(body);

      // 1024x512 textured coach side panels with seated passenger silhouettes & luggage bay doors
      for (const sx of [-0.985, 0.985]) {
        const sidePanel = new THREE.Mesh(busSidePlaneGeo, busSidePanelMat);
        sidePanel.position.set(sx, 1.20, 0);
        sidePanel.rotation.y = sx > 0 ? Math.PI / 2 : -Math.PI / 2;
        bodyRig.add(sidePanel);
      }

      const frontWin = new THREE.Mesh(busFrontWinGeo, cabinGlassMat);
      frontWin.position.set(0, 1.32, 3.22);
      frontWin.rotation.x = -0.08;
      bodyRig.add(frontWin);

      const rearWin = new THREE.Mesh(busFrontWinGeo, cabinGlassMat);
      rearWin.scale.set(0.88, 0.62, 1);
      rearWin.position.set(0, 1.48, -3.22);
      bodyRig.add(rearWin);

      for (const wx of [-0.36, 0.36]) {
        const wiper = new THREE.Mesh(busWiperGeo, darkTrimMat);
        wiper.position.set(wx, 0.98, 3.26);
        wiper.rotation.z = 0.14;
        bodyRig.add(wiper);
      }

      const destSign = new THREE.Mesh(busSignGeo, busSignMat);
      destSign.position.set(0, 1.82, 3.22);
      bodyRig.add(destSign);

      for (const az of [-1.3, 1.05]) {
        const ac = new THREE.Mesh(busAcPodGeo, truckCargoMat);
        ac.position.set(0, 2.12, az);
        bodyRig.add(ac);
      }
      for (const mx of [-1.06, 1.06]) {
        const mirror = new THREE.Mesh(mirrorGeo, darkTrimMat);
        mirror.position.set(mx, 1.50, 3.05);
        bodyRig.add(mirror);
      }

      const rearPlate = new THREE.Mesh(plateGeo, plateMat);
      rearPlate.position.set(0, 0.56, -3.30);
      bodyRig.add(rearPlate);

      for (const lx of [-0.66, 0.66]) {
        const head = new THREE.Mesh(lensGeo, headlightMat);
        head.position.set(lx, 0.56, 3.29);
        bodyRig.add(head);

        const tail = new THREE.Mesh(lensGeo, taillightMat);
        tail.position.set(lx, 0.64, -3.29);
        bodyRig.add(tail);

        const upperTail = new THREE.Mesh(smallLensGeo, taillightMat);
        upperTail.position.set(lx * 1.15, 1.82, -3.25);
        bodyRig.add(upperTail);
      }
      return { root, bodyRig, wheels, halfLen: 4.3 };
    }

    if (kind === 'truck') {
      const shadow = new THREE.Mesh(heavyShadowGeo, vehicleShadowMat);
      shadow.scale.set(0.96, 0.90, 1);
      shadow.rotation.x = -Math.PI / 2;
      shadow.position.y = 0.015;
      root.add(shadow);

      addRollingWheels(
        root,
        wheels,
        [
          [-0.86, 2.52],
          [0.86, 2.52],
          [-0.86, -1.15],
          [0.86, -1.15],
          [-0.86, -2.15],
          [0.86, -2.15],
        ],
        0.36,
        0.13,
        heavyTireGeo,
        heavyWheelDiscGeo,
        heavyWheelFaceMat,
      );

      const chassis = new THREE.Mesh(truckChassisGeo, darkTrimMat);
      chassis.scale.set(1, 1, 0.90);
      chassis.position.set(0, 0.46, 0.12);
      bodyRig.add(chassis);

      buildTractorFront();

      // 1024x512 Riveted Aluminum Box Trailer with Metro Logistics livery & rear barn-door lock rods
      const cargo = new THREE.Mesh(truckCargoGeo, truckCargoMat);
      cargo.position.set(0, 1.52, -1.24);
      bodyRig.add(cargo);

      for (const sx of [-0.975, 0.975]) {
        const sidePanel = new THREE.Mesh(boxSidePlaneGeo, boxSidePanelMat);
        sidePanel.position.set(sx, 1.52, -1.24);
        sidePanel.rotation.y = sx > 0 ? Math.PI / 2 : -Math.PI / 2;
        bodyRig.add(sidePanel);
      }

      for (const rx of [-0.36, 0.36]) {
        const rod = new THREE.Mesh(truckDoorRodGeo, chromeMat);
        rod.position.set(rx, 1.52, -3.33);
        bodyRig.add(rod);
      }

      const rearUnderride = new THREE.Mesh(truckBumperGeo, darkTrimMat);
      rearUnderride.position.set(0, 0.42, -3.26);
      bodyRig.add(rearUnderride);

      const rearPlate = new THREE.Mesh(plateGeo, plateMat);
      rearPlate.position.set(0, 0.44, -3.42);
      bodyRig.add(rearPlate);

      for (const lx of [-0.68, 0.68]) {
        const flap = new THREE.Mesh(mudflapGeo, darkTrimMat);
        flap.position.set(lx, 0.32, -3.22);
        bodyRig.add(flap);

        const tail = new THREE.Mesh(lensGeo, taillightMat);
        tail.position.set(lx, 0.50, -3.34);
        bodyRig.add(tail);

        const topMarker = new THREE.Mesh(smallLensGeo, taillightMat);
        topMarker.position.set(lx * 1.18, 2.38, -3.33);
        bodyRig.add(topMarker);
      }
      return { root, bodyRig, wheels, halfLen: 4.2 };
    }

    if (kind === 'motorbike') {
      const shadow = new THREE.Mesh(bikeShadowGeo, vehicleShadowMat);
      shadow.rotation.x = -Math.PI / 2;
      shadow.position.y = 0.015;
      root.add(shadow);

      addRollingWheels(
        root,
        wheels,
        [
          [0, 0.62],
          [0, -0.62],
        ],
        0.27,
        0.07,
        bikeTireGeo,
        bikeWheelDiscGeo,
        alloyWheelFaceMat,
        true,
      );

      const engine = new THREE.Mesh(bikeEngineGeo, darkTrimMat);
      engine.position.set(0, 0.38, 0.02);
      bodyRig.add(engine);

      const noseFairing = new THREE.Mesh(bikeNoseFairingGeo, bikeMat);
      bodyRig.add(noseFairing);

      const pegs = new THREE.Mesh(bikePegGeo, chromeMat);
      pegs.position.set(0, 0.30, -0.06);
      bodyRig.add(pegs);

      const seat = new THREE.Mesh(bikeSeatGeo, darkTrimMat);
      seat.position.set(0, 0.62, -0.18);
      bodyRig.add(seat);

      const tank = new THREE.Mesh(bikeTankGeo, bikeMat);
      tank.position.set(0, 0.65, 0.16);
      tank.rotation.x = 0.16;
      bodyRig.add(tank);

      const tailFairing = new THREE.Mesh(bikeTailGeo, bikeMat);
      tailFairing.position.set(0, 0.63, -0.50);
      tailFairing.rotation.x = -0.22;
      bodyRig.add(tailFairing);

      for (const fx of [-0.085, 0.085]) {
        const fork = new THREE.Mesh(bikeForkGeo, chromeMat);
        fork.position.set(fx, 0.50, 0.48);
        fork.rotation.x = -0.38;
        bodyRig.add(fork);
      }

      const windscreen = new THREE.Mesh(bikeWindscreenGeo, visorMat);
      windscreen.position.set(0, 0.80, 0.50);
      windscreen.rotation.x = -0.48;
      bodyRig.add(windscreen);

      const exhaust = new THREE.Mesh(bikeExhaustGeo, chromeMat);
      exhaust.position.set(0.19, 0.33, -0.36);
      exhaust.rotation.x = -0.18;
      bodyRig.add(exhaust);

      const handle = new THREE.Mesh(bikeHandleGeo, darkTrimMat);
      handle.position.set(0, 0.76, 0.38);
      bodyRig.add(handle);

      const pelvis = new THREE.Mesh(riderPelvisGeo, jeansMat);
      pelvis.position.set(0, 0.71, -0.18);
      bodyRig.add(pelvis);

      for (const side of [-1, 1]) {
        const thigh = new THREE.Mesh(riderThighGeo, jeansMat);
        thigh.position.set(side * 0.16, 0.62, -0.02);
        thigh.rotation.x = 1.15;
        thigh.rotation.z = -side * 0.12;
        bodyRig.add(thigh);

        const calf = new THREE.Mesh(riderCalfGeo, jeansMat);
        calf.position.set(side * 0.20, 0.44, 0.02);
        calf.rotation.x = -0.42;
        bodyRig.add(calf);

        const boot = new THREE.Mesh(riderBootGeo, darkTrimMat);
        boot.position.set(side * 0.21, 0.30, 0.01);
        bodyRig.add(boot);

        const upperArm = new THREE.Mesh(riderUpperArmGeo, riderMat);
        upperArm.position.set(side * 0.20, 0.95, 0.04);
        upperArm.rotation.x = 0.72;
        upperArm.rotation.z = side * 0.18;
        bodyRig.add(upperArm);

        const forearm = new THREE.Mesh(riderForearmGeo, riderMat);
        forearm.position.set(side * 0.25, 0.83, 0.24);
        forearm.rotation.x = 1.28;
        forearm.rotation.z = -side * 0.14;
        bodyRig.add(forearm);
      }

      const torso = new THREE.Mesh(riderTorsoGeo, riderMat);
      torso.position.set(0, 0.93, -0.08);
      torso.scale.set(1.12, 1.0, 0.82);
      torso.rotation.x = 0.44;
      bodyRig.add(torso);

      const helmet = new THREE.Mesh(helmetGeo, helmetShellMat);
      helmet.position.set(0, 1.20, 0.07);
      helmet.scale.set(0.95, 1.0, 1.14);
      bodyRig.add(helmet);

      const chin = new THREE.Mesh(helmetChinGeo, helmetShellMat);
      chin.position.set(0, 1.14, 0.16);
      bodyRig.add(chin);

      const visor = new THREE.Mesh(visorGeo, visorMat);
      visor.position.set(0, 1.21, 0.18);
      bodyRig.add(visor);

      const head = new THREE.Mesh(smallLensGeo, headlightMat);
      head.position.set(0, 0.65, 0.64);
      bodyRig.add(head);

      const tail = new THREE.Mesh(smallLensGeo, taillightMat);
      tail.position.set(0, 0.65, -0.72);
      bodyRig.add(tail);

      return { root, bodyRig, wheels, halfLen: 1.6 };
    }

    if (kind === 'suv') {
      // Rugged Luxury Urban SUV with roof rails, flared wheel arches & tailgate spare tire (Attachment 2 center lane!)
      const pIdx = colorIdx % bodyMats.length;
      const paintMat = bodyMats[pIdx];

      const underShadow = new THREE.Mesh(sedanShadowGeo, vehicleShadowMat);
      underShadow.rotation.x = -Math.PI / 2;
      underShadow.position.y = 0.015;
      root.add(underShadow);

      addRollingWheels(
        root,
        wheels,
        [
          [-0.78, 1.16],
          [0.78, 1.16],
          [-0.78, -1.16],
          [0.78, -1.16],
        ],
        0.33,
        0.115,
        suvTireGeo,
        suvWheelDiscGeo,
        alloyWheelFaceMat,
      );

      for (const [wx, wz] of [
        [-0.76, 1.16],
        [0.76, 1.16],
        [-0.76, -1.16],
        [0.76, -1.16],
      ] as const) {
        const arch = new THREE.Mesh(suvArchGeo, darkTrimMat);
        arch.position.set(wx, 0.34, wz);
        bodyRig.add(arch);
      }

      const stepBoard = new THREE.Mesh(suvStepBoardGeo, darkTrimMat);
      stepBoard.position.set(0, 0.26, 0);
      bodyRig.add(stepBoard);

      const body = new THREE.Mesh(suvLowerBodyGeo, paintMat);
      bodyRig.add(body);

      // Flush 3D smoked glass SUV greenhouse + body-colored roof cap + dark B/C pillars (zero clipping!)
      const sideGlass = new THREE.Mesh(suvSideGlassGeo, sideGlassMat);
      bodyRig.add(sideGlass);

      const roofCap = new THREE.Mesh(suvRoofCapGeo, paintMat);
      roofCap.position.set(0, 1.34, -0.64);
      bodyRig.add(roofCap);

      for (const pz of [-0.15, -0.95]) {
        const pillar = new THREE.Mesh(suvPillarGeo, darkTrimMat);
        pillar.position.set(0, 1.04, pz);
        bodyRig.add(pillar);
      }

      // Roof rack rails
      for (const rx of [-0.56, 0.56]) {
        const rail = new THREE.Mesh(suvRoofRailGeo, chromeMat);
        rail.position.set(rx, 1.40, -0.64);
        bodyRig.add(rail);
      }

      const frontWin = new THREE.Mesh(sedanWindshieldPlaneGeo, cabinGlassMat);
      frontWin.scale.set(1.08, 0.96, 1);
      frontWin.position.set(0, 1.05, 0.62);
      frontWin.rotation.x = -0.48;
      bodyRig.add(frontWin);

      const rearWin = new THREE.Mesh(sedanWindshieldPlaneGeo, cabinGlassMat);
      rearWin.scale.set(1.08, 0.88, 1);
      rearWin.position.set(0, 1.06, -1.76);
      rearWin.rotation.y = Math.PI;
      rearWin.rotation.x = 0.16;
      bodyRig.add(rearWin);

      // Bumpers + 3D grille + 3D wraparound headlights/taillights/foglights/CHMSL (proud of all body bevels!)
      const frontBumper = new THREE.Mesh(sedanBumperGeo, darkTrimMat);
      frontBumper.position.set(0, 0.36, 1.84);
      bodyRig.add(frontBumper);

      const rearBumper = new THREE.Mesh(sedanBumperGeo, darkTrimMat);
      rearBumper.position.set(0, 0.36, -1.84);
      bodyRig.add(rearBumper);

      const grilleFrame = new THREE.Mesh(carGrilleFrameGeo, chromeMat);
      grilleFrame.scale.set(1.12, 1.25, 1);
      grilleFrame.position.set(0, 0.60, 1.96);
      bodyRig.add(grilleFrame);

      const grilleCore = new THREE.Mesh(carGrilleCoreGeo, darkTrimMat);
      grilleCore.scale.set(1.12, 1.25, 1);
      grilleCore.position.set(0, 0.60, 1.97);
      bodyRig.add(grilleCore);

      const frontPlate = new THREE.Mesh(plateGeo, plateMat);
      frontPlate.position.set(0, 0.36, 2.02);
      bodyRig.add(frontPlate);

      const rearPlate = new THREE.Mesh(plateGeo, plateMat);
      rearPlate.position.set(-0.38, 0.62, -1.96);
      bodyRig.add(rearPlate);

      const chmsl = new THREE.Mesh(chmslGeo, taillightMat);
      chmsl.position.set(0, 1.32, -1.66);
      bodyRig.add(chmsl);

      for (const side of [-1, 1]) {
        // 3D wraparound xenon/LED SUV headlamps + amber corner indicators + lower fog lamps
        const head = new THREE.Mesh(carWrapHeadGeo, headlightMat);
        head.position.set(side * 0.62, 0.61, 1.88);
        bodyRig.add(head);

        const frontAmber = new THREE.Mesh(cornerAmberGeo, amberMarkerMat);
        frontAmber.position.set(side * 0.80, 0.61, 1.82);
        bodyRig.add(frontAmber);

        const fog = new THREE.Mesh(fogLampGeo, headlightMat);
        fog.position.set(side * 0.56, 0.35, 2.01);
        bodyRig.add(fog);

        // 3D vertical wraparound ruby SUV tail-lamp pillars + white reverse chambers + dual exhausts
        const tail = new THREE.Mesh(suvWrapTailGeo, taillightMat);
        tail.position.set(side * 0.72, 0.68, -1.86);
        bodyRig.add(tail);

        const rev = new THREE.Mesh(reverseLensGeo, reverseWhiteMat);
        rev.scale.set(0.85, 1, 1);
        rev.position.set(side * 0.72, 0.55, -1.99);
        bodyRig.add(rev);

        const exhaustTip = new THREE.Mesh(sedanExhaustTipGeo, chromeMat);
        exhaustTip.position.set(side * 0.52, 0.23, -1.98);
        bodyRig.add(exhaustTip);
      }

      // Tailgate full-size spare tire & alloy face (exact signature SUV detail from Attachment 2!)
      const spareTire = new THREE.Mesh(carTireGeo, tireMat);
      spareTire.rotation.y = Math.PI / 2;
      spareTire.position.set(0.26, 0.78, -2.02);
      bodyRig.add(spareTire);

      const spareDisc = new THREE.Mesh(carWheelDiscGeo, alloyWheelFaceMat);
      spareDisc.position.set(0.26, 0.78, -2.13);
      spareDisc.rotation.y = Math.PI;
      bodyRig.add(spareDisc);

      for (const mx of [-0.84, 0.84]) {
        const mirror = new THREE.Mesh(carMirrorGeo, darkTrimMat);
        mirror.position.set(mx, 0.82, 0.54);
        bodyRig.add(mirror);
      }

      return { root, bodyRig, wheels, halfLen: 2.8 };
    }

    // Default: Photorealistic Bezier-Sculpted Executive Sedan (modeled directly after Attachment 2 Crown Vic!)
    const pIdx = colorIdx % bodyMats.length;
    const paintMat = bodyMats[pIdx];

    const underShadow = new THREE.Mesh(sedanShadowGeo, vehicleShadowMat);
    underShadow.rotation.x = -Math.PI / 2;
    underShadow.position.y = 0.015;
    root.add(underShadow);

    addRollingWheels(
      root,
      wheels,
      [
        [-0.75, 1.18],
        [0.75, 1.18],
        [-0.75, -1.18],
        [0.75, -1.18],
      ],
      0.29,
      0.105,
      carTireGeo,
      carWheelDiscGeo,
      alloyWheelFaceMat,
    );

    for (const [wx, wz] of [
      [-0.73, 1.18],
      [0.73, 1.18],
      [-0.73, -1.18],
      [0.73, -1.18],
    ] as const) {
      const arch = new THREE.Mesh(carArchGeo, darkTrimMat);
      arch.position.set(wx, 0.30, wz);
      bodyRig.add(arch);
    }

    // Smooth Bezier-sculpted lower body + continuous 3D smoked glass greenhouse + body-colored roof cap + B-pillar
    const body = new THREE.Mesh(sedanLowerBodyGeo, paintMat);
    bodyRig.add(body);

    const sideGlass = new THREE.Mesh(sedanSideGlassGeo, sideGlassMat);
    bodyRig.add(sideGlass);

    const roofCap = new THREE.Mesh(sedanRoofCapGeo, paintMat);
    roofCap.position.set(0, 1.15, -0.36);
    bodyRig.add(roofCap);

    const bPillar = new THREE.Mesh(sedanBPillarGeo, darkTrimMat);
    bPillar.position.set(0, 0.90, -0.16);
    bodyRig.add(bPillar);

    // Front & rear windshields with ceramic frit border, defroster lines, interior headrests & sky reflection
    const frontWin = new THREE.Mesh(sedanWindshieldPlaneGeo, cabinGlassMat);
    frontWin.position.set(0, 0.93, 0.56);
    frontWin.rotation.x = -0.84;
    bodyRig.add(frontWin);

    const rearWin = new THREE.Mesh(sedanWindshieldPlaneGeo, cabinGlassMat);
    rearWin.position.set(0, 0.92, -1.09);
    rearWin.rotation.y = Math.PI;
    rearWin.rotation.x = 0.80;
    bodyRig.add(rearWin);

    // Curved front & rear bumpers with horizontal black rub-strip moldings + side body rub-strips & door handles
    const frontBumper = new THREE.Mesh(sedanBumperGeo, paintMat);
    frontBumper.position.set(0, 0.32, 1.92);
    bodyRig.add(frontBumper);

    const frontRub = new THREE.Mesh(sedanRubStripGeo, darkTrimMat);
    frontRub.position.set(0, 0.34, 1.94);
    bodyRig.add(frontRub);

    const rearBumper = new THREE.Mesh(sedanBumperGeo, paintMat);
    rearBumper.position.set(0, 0.33, -1.91);
    bodyRig.add(rearBumper);

    const rearRub = new THREE.Mesh(sedanRubStripGeo, darkTrimMat);
    rearRub.position.set(0, 0.35, -1.93);
    bodyRig.add(rearRub);

    const sideRub = new THREE.Mesh(sedanSideRubGeo, darkTrimMat);
    sideRub.position.set(0, 0.36, 0);
    bodyRig.add(sideRub);

    for (const hz of [0.22, -0.48]) {
      const handle = new THREE.Mesh(sedanDoorHandleGeo, chromeMat);
      handle.position.set(0, 0.62, hz);
      bodyRig.add(handle);
    }

    // Proud, unoccluded Front & Rear Fascias + 3D Wraparound Xenon Headlamps, Ruby Tail-Lamps, Amber Indicators, Fog Lamps & CHMSL
    const frontFascia = new THREE.Mesh(sedanFasciaPlaneGeo, frontFasciaMats[pIdx]);
    frontFascia.position.set(0, 0.48, 2.09);
    bodyRig.add(frontFascia);

    const rearFascia = new THREE.Mesh(sedanFasciaPlaneGeo, rearFasciaMats[pIdx]);
    rearFascia.position.set(0, 0.50, -2.08);
    rearFascia.rotation.y = Math.PI;
    bodyRig.add(rearFascia);

    const grilleFrame = new THREE.Mesh(carGrilleFrameGeo, chromeMat);
    grilleFrame.position.set(0, 0.53, 2.08);
    bodyRig.add(grilleFrame);

    const grilleCore = new THREE.Mesh(carGrilleCoreGeo, darkTrimMat);
    grilleCore.position.set(0, 0.53, 2.09);
    bodyRig.add(grilleCore);

    const frontPlate = new THREE.Mesh(plateGeo, plateMat);
    frontPlate.position.set(0, 0.30, 2.12);
    bodyRig.add(frontPlate);

    const trunkGarnish = new THREE.Mesh(trunkGarnishGeo, chromeMat);
    trunkGarnish.position.set(0, 0.60, -2.08);
    bodyRig.add(trunkGarnish);

    const rearPlate = new THREE.Mesh(plateGeo, plateMat);
    rearPlate.position.set(0, 0.51, -2.09);
    bodyRig.add(rearPlate);

    const chmsl = new THREE.Mesh(chmslGeo, taillightMat);
    chmsl.position.set(0, 1.09, -0.92);
    bodyRig.add(chmsl);

    for (const side of [-1, 1]) {
      const head = new THREE.Mesh(carWrapHeadGeo, headlightMat);
      head.position.set(side * 0.58, 0.53, 1.98);
      bodyRig.add(head);

      const frontAmber = new THREE.Mesh(cornerAmberGeo, amberMarkerMat);
      frontAmber.position.set(side * 0.76, 0.53, 1.92);
      bodyRig.add(frontAmber);

      const fog = new THREE.Mesh(fogLampGeo, headlightMat);
      fog.position.set(side * 0.54, 0.28, 2.10);
      bodyRig.add(fog);

      const tail = new THREE.Mesh(carWrapTailGeo, taillightMat);
      tail.position.set(side * 0.59, 0.55, -1.96);
      bodyRig.add(tail);

      const rearAmber = new THREE.Mesh(cornerAmberGeo, amberMarkerMat);
      rearAmber.position.set(side * 0.77, 0.55, -1.90);
      bodyRig.add(rearAmber);

      const rev = new THREE.Mesh(reverseLensGeo, reverseWhiteMat);
      rev.position.set(side * 0.42, 0.50, -2.09);
      bodyRig.add(rev);

      const mirror = new THREE.Mesh(carMirrorGeo, darkTrimMat);
      mirror.position.set(side * 0.82, 0.72, 0.48);
      bodyRig.add(mirror);

      const exhaustTip = new THREE.Mesh(sedanExhaustTipGeo, chromeMat);
      exhaustTip.position.set(side * 0.48, 0.21, -2.06);
      bodyRig.add(exhaustTip);
    }

    return { root, bodyRig, wheels, halfLen: 2.8 };
  };

  // Mixed realistic downtown traffic (sedans, SUVs, semi-tanker rigs, transit buses, box delivery trucks & motorbikes)
  const tailStreakTex = ctx.track(createWetLightStreakTexture());
  const tailReflectMat = ctx.track(
    new THREE.MeshBasicMaterial({
      map: tailStreakTex,
      color: 0xff261b,
      transparent: true,
      opacity: 0.48,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
    }),
  );
  const headReflectMat = ctx.track(
    new THREE.MeshBasicMaterial({
      map: tailStreakTex,
      color: 0xffeba8,
      transparent: true,
      opacity: 0.24,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
    }),
  );
  const reflectGeo = ctx.track(new THREE.PlaneGeometry(1.55, 4.2));

  const laneConfigs: Array<{
    x: number;
    speed: number;
    vehicles: Array<{ z: number; kind: VehicleKind }>;
  }> = [
    {
      x: -16.32,
      speed: 5.6,
      vehicles: [
        { z: -86, kind: 'bus' },
        { z: -56, kind: 'sedan' },
        { z: -26, kind: 'suv' },
        { z: 6, kind: 'tanker' },
      ],
    },
    {
      x: -12.42,
      speed: -6.2,
      vehicles: [
        { z: -78, kind: 'truck' },
        { z: -46, kind: 'motorbike' },
        { z: -14, kind: 'sedan' },
        { z: 18, kind: 'suv' },
      ],
    },
    {
      x: 12.42,
      speed: 6.4,
      vehicles: [
        { z: -88, kind: 'tanker' },
        { z: -54, kind: 'suv' },
        { z: -22, kind: 'motorbike' },
        { z: 10, kind: 'sedan' },
      ],
    },
    {
      x: 16.32,
      speed: -5.8,
      vehicles: [
        { z: -80, kind: 'motorbike' },
        { z: -48, kind: 'truck' },
        { z: -12, kind: 'bus' },
        { z: 20, kind: 'sedan' },
      ],
    },
  ];

  let colorIdx = 0;
  for (const lane of laneConfigs) {
    for (const v of lane.vehicles) {
      const built = buildVehicle(v.kind, colorIdx++);
      const tailReflect = new THREE.Mesh(reflectGeo, tailReflectMat);
      tailReflect.rotation.x = -Math.PI / 2;
      tailReflect.position.set(0, 0.014, -(built.halfLen + 1.4));
      built.root.add(tailReflect);

      const headReflect = new THREE.Mesh(reflectGeo, headReflectMat);
      headReflect.rotation.x = -Math.PI / 2;
      headReflect.position.set(0, 0.014, built.halfLen + 1.4);
      built.root.add(headReflect);

      if (lane.speed < 0) {
        built.root.rotation.y = Math.PI;
      }
      built.root.position.set(lane.x, 0.02, v.z);
      ctx.scene.add(built.root);
      trafficCars.push({
        group: built.root,
        bodyRig: built.bodyRig,
        wheels: built.wheels,
        speed: lane.speed,
        phase: colorIdx * 1.37,
        axis: 'z',
      });
    }
  }
  return trafficCars;
}

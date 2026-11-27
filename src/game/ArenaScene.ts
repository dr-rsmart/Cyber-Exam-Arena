import * as THREE from 'three';
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js';
import { hasStackedMathAst, parseMathAst } from './mathAst';
import { getSectorConfig } from './mathEngine';
import {
  createContactShadowTexture,
  createNightSkyTexture,
  drawNodeLabelCanvas,
} from './textures';
import { buildGroundAndDais as buildArenaGroundAndDais } from './arena/arenaGround';
import { buildCyberCitySkyline as buildArenaCyberCitySkyline } from './arena/arenaSkyline';
import { buildCityTraffic as buildArenaCityTraffic } from './arena/arenaTraffic';
import {
  detectSoftwareWebGL,
  NODE_LAYOUT_POSITIONS,
  type ArenaBuildContext,
  type ArenaSceneCallbacks,
  type ArenaSyncPayload,
  type EnergyNodeRig,
  type LaserPulse,
  type Particle,
  type ShockwaveRing,
  type ShotOrigin,
  type TrafficCar,
} from './arena/arenaTypes';
import type { CampaignId, GamePhase, SectorId } from './types';

export type { ArenaSceneCallbacks, ArenaSyncPayload };

// Pre-allocated scratch objects (zero GC in render loop)
const _v1 = new THREE.Vector3();
const _v2 = new THREE.Vector3();
const _v3 = new THREE.Vector3();
const _up = new THREE.Vector3(0, 1, 0);
const _mat4 = new THREE.Matrix4();
const _quat = new THREE.Quaternion();
const _euler = new THREE.Euler();
const _scale = new THREE.Vector3();
const _color = new THREE.Color();

export class ArenaScene {
  private container: HTMLElement;
  private callbacks: ArenaSceneCallbacks;
  private isSoftwareGl: boolean;

  private renderer: THREE.WebGLRenderer;
  private scene: THREE.Scene;
  private camera: THREE.PerspectiveCamera;
  private pmremTexture: THREE.Texture | null = null;

  // Dynamic visual groups
  private gateGroup!: THREE.Group;
  private gateRings: THREE.Mesh[] = [];
  private gateCoreMesh!: THREE.Mesh;
  private gateCoreMat!: THREE.MeshStandardMaterial;
  private gateRingMat!: THREE.MeshStandardMaterial;
  private gateLight!: THREE.PointLight;
  private leftAccentLight!: THREE.PointLight;
  private rightAccentLight!: THREE.PointLight;
  private gatePortalMesh!: THREE.Mesh;
  private gatePortalMat!: THREE.MeshBasicMaterial;
  private skylineBeaconMat!: THREE.MeshStandardMaterial;
  private skyDomeMat!: THREE.MeshBasicMaterial;
  private sectorSkyTextures: Record<SectorId, THREE.CanvasTexture> = {} as Record<
    SectorId,
    THREE.CanvasTexture
  >;
  private concreteTowerMat!: THREE.MeshStandardMaterial;
  private glassTowerMat!: THREE.MeshStandardMaterial;
  private brickStreetwallMat!: THREE.MeshStandardMaterial;
  private appliedBgSector: SectorId | null = null;

  // Zero-GC 3D falling rain curtain
  private rainInstanced!: THREE.InstancedMesh;
  private rainDrops: Array<{ x: number; y: number; z: number; speed: number; len: number }> = [];

  // Interactive 3D energy nodes
  private nodes: EnergyNodeRig[] = [];
  private interactables: THREE.Object3D[] = [];
  private hoveredSlot: number | null = null;
  private externalHoveredSlot: number | null = null;

  // Combat VFX (pooled particles, laser beams, shockwaves)
  private laserPulses: LaserPulse[] = [];
  private shockwaves: ShockwaveRing[] = [];
  private particles: Particle[] = [];
  private particleInstanced!: THREE.InstancedMesh;
  private particleCursor = 0;

  // Ambient irregular city traffic with subtle motion-blur streaks
  private trafficCars: TrafficCar[] = [];

  // Camera & scanner orbit rig
  private campaignId: CampaignId = 'classic';
  private phase: GamePhase = 'title';
  private sectorId: SectorId = 1;
  private targetYaw = 0;
  private currentYaw = 0;
  private targetPitch = 0.21;
  private currentPitch = 0.21;
  private targetDist = 20.6;
  private currentDist = 20.6;
  private cameraLookTarget = new THREE.Vector3(0, 5.1, -1.8);
  private currentLookTarget = new THREE.Vector3(-5.8, 5.2, -4.6);
  private titleTourTime = 0;

  // Juice timers
  private trauma = 0;
  private hitstopTimer = 0;
  private gateSurgeFlash = 0;
  private vaultSolved = false;

  // Input state
  private keysHeld = new Set<string>();
  private isDragging = false;
  private pointerDownPos = { x: 0, y: 0 };
  private lastPointerPos = { x: 0, y: 0 };
  private pointerMovedDist = 0;
  private raycaster = new THREE.Raycaster();
  private pointerNdc = new THREE.Vector2();
  private lastHoverRaycastMs = 0;

  // Loop management
  private frameId = 0;
  private lastTimestamp = 0;
  private renderedFrames = 0;
  private readyNotified = false;
  private disposed = false;
  private isCompactPortrait = false;
  private resizeObserver: ResizeObserver;

  // Reusable disposables list
  private disposables: Array<{ dispose: () => void }> = [];

  constructor(container: HTMLElement, callbacks: ArenaSceneCallbacks) {
    this.container = container;
    this.callbacks = callbacks;
    this.isSoftwareGl = detectSoftwareWebGL();

    const width = Math.max(container.clientWidth || window.innerWidth, 1);
    const height = Math.max(container.clientHeight || window.innerHeight, 1);

    this.renderer = new THREE.WebGLRenderer({
      antialias: !this.isSoftwareGl,
      powerPreference: 'high-performance',
      alpha: false,
    });
    this.renderer.setSize(width, height);
    const isMobileGpu =
      width < 768 ||
      (typeof window.matchMedia === 'function' && window.matchMedia('(pointer: coarse)').matches);
    const maxDpr = isMobileGpu ? 1.5 : 2.25;
    this.renderer.setPixelRatio(
      this.isSoftwareGl ? 1 : Math.min(window.devicePixelRatio || 1, maxDpr),
    );
    this.renderer.outputColorSpace = THREE.SRGBColorSpace;
    this.renderer.toneMapping = THREE.ACESFilmicToneMapping;
    this.renderer.toneMappingExposure = 1.12;
    this.renderer.shadowMap.enabled = !this.isSoftwareGl;
    this.renderer.shadowMap.type = THREE.PCFShadowMap;
    this.renderer.domElement.style.display = 'block';
    this.renderer.domElement.style.width = '100%';
    this.renderer.domElement.style.height = '100%';
    this.renderer.domElement.style.touchAction = 'none';
    this.renderer.domElement.setAttribute('data-testid', 'arena-canvas');

    container.appendChild(this.renderer.domElement);

    this.scene = new THREE.Scene();
    this.scene.background = new THREE.Color(0x070c14);
    // Subtle atmospheric perspective haze
    this.scene.fog = new THREE.FogExp2(0x070c14, 0.0155);

    // Pre-generate 4 distinct real-world city district skies (Midnight, Sunset Dusk, Coastal Harbour, Dawn)
    for (const sid of [1, 2, 3, 4] as const) {
      this.sectorSkyTextures[sid] = this.track(createNightSkyTexture(sid));
    }
    this.skyDomeMat = this.track(
      new THREE.MeshBasicMaterial({
        map: this.sectorSkyTextures[1],
        side: THREE.BackSide,
        fog: false,
        depthWrite: false,
      }),
    );
    const skyDome = new THREE.Mesh(
      this.track(new THREE.SphereGeometry(190, 64, 40)),
      this.skyDomeMat,
    );
    this.scene.add(skyDome);

    const initialAspect = width / height;
    // Match Tailwind's lg breakpoint (< 1024px) & portrait phones: Answer Pad is primary, no 3D answer diamonds
    this.isCompactPortrait = initialAspect < 0.85 || width < 1024;
    const initialFov =
      initialAspect < 1
        ? Math.min(68, Math.round(46 / Math.max(0.68, Math.pow(initialAspect, 0.4))))
        : 46;
    this.camera = new THREE.PerspectiveCamera(initialFov, initialAspect, 0.2, 260);
    // Start framed immediately on the illuminated Harmonic Gate & skyline (shifted right for Title negative space)
    this.camera.position.set(5.4, 7.6, 20.2);
    this.camera.lookAt(this.currentLookTarget);

    // Mandatory Studio PBR RoomEnvironment on every device
    const pmremGenerator = new THREE.PMREMGenerator(this.renderer);
    const roomEnv = new RoomEnvironment();
    const envRT = pmremGenerator.fromScene(roomEnv, 0.04);
    this.pmremTexture = envRT.texture;
    this.scene.environment = this.pmremTexture;
    roomEnv.dispose();
    pmremGenerator.dispose();

    this.buildLighting();
    this.buildGroundAndDais();
    this.buildCyberCitySkyline();
    this.buildCityTraffic();
    this.buildRainSystem();
    this.buildHarmonicGate();
    this.buildEnergyNodes();
    this.buildParticlePool();
    this.buildVfxPools();

    if (!this.isSoftwareGl) {
      this.renderer.compile(this.scene, this.camera);
    }

    this.bindEvents();
    this.resizeObserver = new ResizeObserver(() => this.handleResize());
    this.resizeObserver.observe(this.container);

    this.lastTimestamp = performance.now();
    this.tick();
  }

  private track<T extends { dispose: () => void }>(resource: T): T {
    this.disposables.push(resource);
    return resource;
  }

  private buildLighting(): void {
    // Sovereign turquoise sky / PPS deep navy ground fill
    const hemi = new THREE.HemisphereLight(0x3dc5bd, 0x07182a, 1.15);
    this.scene.add(hemi);

    // Warm Investment Gold architectural key light
    const keyLight = new THREE.DirectionalLight(0xe5c886, 1.9);
    keyLight.position.set(16, 28, 18);
    if (!this.isSoftwareGl) {
      keyLight.castShadow = true;
      keyLight.shadow.mapSize.set(2048, 2048);
      keyLight.shadow.camera.near = 4;
      keyLight.shadow.camera.far = 75;
      keyLight.shadow.camera.left = -24;
      keyLight.shadow.camera.right = 24;
      keyLight.shadow.camera.top = 24;
      keyLight.shadow.camera.bottom = -24;
      keyLight.shadow.bias = -0.0005;
      keyLight.shadow.normalBias = 0.02;
    }
    this.scene.add(keyLight);

    // Cobalt rim backlight separating the Harmonic Gate from night skyline
    const rimLight = new THREE.DirectionalLight(0x4c5ed4, 1.05);
    rimLight.position.set(-14, 15, -24);
    this.scene.add(rimLight);

    // 3 strategic unshadowed accent point lights (within budget <= 4)
    this.gateLight = new THREE.PointLight(0x3dc5bd, 24, 34, 1.5);
    this.gateLight.position.set(0, 6.2, -5.8);
    this.scene.add(this.gateLight);

    this.leftAccentLight = new THREE.PointLight(0x3dc5bd, 12, 26, 1.6);
    this.leftAccentLight.position.set(-11, 5.5, 4);
    this.scene.add(this.leftAccentLight);

    this.rightAccentLight = new THREE.PointLight(0xb09555, 11, 26, 1.6);
    this.rightAccentLight.position.set(11, 5.5, 4);
    this.scene.add(this.rightAccentLight);

    // PPS-harmonized rainy-canyon street lighting (cool Platinum-Silver left streetlights vs PPS Turquoise & Champagne-Ivory right storefronts)
    const coolLeftStreetWash = new THREE.PointLight(0xcfe8ff, 22, 54, 1.45);
    coolLeftStreetWash.position.set(-16.2, 7.2, -14);
    this.scene.add(coolLeftStreetWash);

    const ppsRightStorefrontWash = new THREE.PointLight(0x3dc5bd, 24, 54, 1.45);
    ppsRightStorefrontWash.position.set(17.2, 5.0, -14);
    this.scene.add(ppsRightStorefrontWash);

    const distantTurquoiseMistLight = new THREE.PointLight(0x3dc5bd, 14, 56, 1.6);
    distantTurquoiseMistLight.position.set(0, 3.2, -52);
    this.scene.add(distantTurquoiseMistLight);
  }

  private getBuildContext(): ArenaBuildContext {
    return {
      scene: this.scene,
      renderer: this.renderer,
      isSoftwareGl: this.isSoftwareGl,
      track: <T extends { dispose: () => void }>(item: T) => this.track(item),
    };
  }

  private buildGroundAndDais(): void {
    buildArenaGroundAndDais(this.getBuildContext());
  }

  private buildCyberCitySkyline(): void {
    const mats = buildArenaCyberCitySkyline(this.getBuildContext());
    this.concreteTowerMat = mats.concreteTowerMat;
    this.glassTowerMat = mats.glassTowerMat;
    this.brickStreetwallMat = mats.brickStreetwallMat;
    this.skylineBeaconMat = mats.skylineBeaconMat;
  }

  private buildCityTraffic(): void {
    this.trafficCars = buildArenaCityTraffic(this.getBuildContext());
  }

  private buildRainSystem(): void {
    const rainCount = this.isSoftwareGl ? 160 : 440;
    const dropGeo = this.track(new THREE.CylinderGeometry(0.008, 0.008, 1.0, 4));
    const dropMat = this.track(
      new THREE.MeshBasicMaterial({
        color: 0xbcd4ec,
        transparent: true,
        opacity: 0.28,
        depthWrite: false,
      }),
    );

    this.rainInstanced = new THREE.InstancedMesh(dropGeo, dropMat, rainCount);
    this.rainInstanced.frustumCulled = false;

    _euler.set(0.03, 0, -0.045); // subtle diagonal wind slant matching reference rain streaks
    _quat.setFromEuler(_euler);

    for (let i = 0; i < rainCount; i++) {
      // Distribute across the rainy street canyons & background vista, avoiding the immediate HUD/node center
      let rx = (((i * 73) % 1000) / 1000 - 0.5) * 68;
      const rz = 18 - (((i * 137 + 29) % 1000) / 1000) * 102;
      if (Math.abs(rx) < 9.5 && rz > -12) {
        rx = rx < 0 ? rx - 11.5 : rx + 11.5;
      }
      const ry = (((i * 59) % 1000) / 1000) * 28;
      const speed = 22 + (i % 7) * 2.1;
      const len = 1.15 + (i % 5) * 0.28;

      this.rainDrops.push({ x: rx, y: ry, z: rz, speed, len });
      _scale.set(1, len, 1);
      _v1.set(rx, ry, rz);
      _mat4.compose(_v1, _quat, _scale);
      this.rainInstanced.setMatrixAt(i, _mat4);
    }

    this.rainInstanced.instanceMatrix.needsUpdate = true;
    this.scene.add(this.rainInstanced);
  }

  private buildHarmonicGate(): void {
    this.gateGroup = new THREE.Group();
    this.gateGroup.position.set(0, 0.38, -7.8);

    const frameMat = this.track(
      new THREE.MeshStandardMaterial({
        color: 0x162038,
        roughness: 0.68,
        metalness: 0.65,
      }),
    );

    const chromeMat = this.track(
      new THREE.MeshStandardMaterial({
        color: 0x3b4d71,
        roughness: 0.22,
        metalness: 0.92,
      }),
    );

    this.gateRingMat = this.track(
      new THREE.MeshStandardMaterial({
        color: 0x22d3ee,
        emissive: 0x22d3ee,
        emissiveIntensity: 1.55,
        roughness: 0.25,
        metalness: 0.65,
      }),
    );

    this.gateCoreMat = this.track(
      new THREE.MeshStandardMaterial({
        color: 0x67e8f9,
        emissive: 0x22d3ee,
        emissiveIntensity: 2.1,
        roughness: 0.14,
        metalness: 0.85,
      }),
    );

    // 1. Grounded stepped gate plinth
    const pedestal = new THREE.Mesh(
      this.track(new THREE.BoxGeometry(12.4, 0.9, 3.6)),
      frameMat,
    );
    pedestal.position.y = 0.45;
    pedestal.receiveShadow = !this.isSoftwareGl;
    this.gateGroup.add(pedestal);

    // 2. Twin beveled architectural pylons flanking the Harmonic Gate (ExtrudeGeometry)
    const pylonShape = new THREE.Shape();
    pylonShape.moveTo(-1.1, 0);
    pylonShape.lineTo(1.1, 0);
    pylonShape.lineTo(0.75, 11.4);
    pylonShape.lineTo(-0.55, 12.2);
    pylonShape.lineTo(-1.1, 10.6);
    pylonShape.closePath();

    const pylonGeo = this.track(
      new THREE.ExtrudeGeometry(pylonShape, {
        depth: 1.4,
        bevelEnabled: true,
        bevelThickness: 0.16,
        bevelSize: 0.14,
        bevelSegments: 2,
      }),
    );
    pylonGeo.center();

    const leftPylon = new THREE.Mesh(pylonGeo, frameMat);
    leftPylon.position.set(-6.1, 6.4, 0);
    leftPylon.castShadow = !this.isSoftwareGl;
    this.gateGroup.add(leftPylon);

    const rightPylon = new THREE.Mesh(pylonGeo, frameMat);
    rightPylon.position.set(6.1, 6.4, 0);
    rightPylon.scale.x = -1;
    rightPylon.castShadow = !this.isSoftwareGl;
    this.gateGroup.add(rightPylon);

    // Accent metallic collars on pylons
    const collarGeo = this.track(new THREE.BoxGeometry(2.1, 0.35, 1.85));
    for (const sx of [-6.1, 6.1]) {
      for (const sy of [3.2, 7.6]) {
        const collar = new THREE.Mesh(collarGeo, chromeMat);
        collar.position.set(sx, sy, 0);
        this.gateGroup.add(collar);
      }
    }

    // 3. Outer stationary gantry arch ring
    const outerGantry = new THREE.Mesh(
      this.track(new THREE.TorusGeometry(5.15, 0.34, 14, 48)),
      chromeMat,
    );
    outerGantry.position.set(0, 6.4, 0);
    this.gateGroup.add(outerGantry);

    // 4. Three counter-rotating harmonic gyro rings
    const ringConfigs = [
      { radius: 4.55, tube: 0.13, segments: 48 },
      { radius: 3.75, tube: 0.11, segments: 40 },
      { radius: 2.95, tube: 0.09, segments: 36 },
    ];
    ringConfigs.forEach((rc) => {
      const ring = new THREE.Mesh(
        this.track(new THREE.TorusGeometry(rc.radius, rc.tube, 12, rc.segments)),
        this.gateRingMat,
      );
      ring.position.set(0, 6.4, 0);
      this.gateGroup.add(ring);
      this.gateRings.push(ring);
    });

    // 5. Energy aperture shimmer disc inside gate
    this.gatePortalMat = this.track(
      new THREE.MeshBasicMaterial({
        color: 0x22d3ee,
        transparent: true,
        opacity: 0.14,
        side: THREE.DoubleSide,
        depthWrite: false,
      }),
    );
    this.gatePortalMesh = new THREE.Mesh(
      this.track(new THREE.CircleGeometry(4.3, 36)),
      this.gatePortalMat,
    );
    this.gatePortalMesh.position.set(0, 6.4, -0.05);
    this.gateGroup.add(this.gatePortalMesh);

    // 6. Central Harmonic / Boss Prism Core
    this.gateCoreMesh = new THREE.Mesh(
      this.track(new THREE.IcosahedronGeometry(1.38, 0)),
      this.gateCoreMat,
    );
    this.gateCoreMesh.position.set(0, 6.4, 0);
    this.gateGroup.add(this.gateCoreMesh);

    const coreCage = new THREE.Mesh(
      this.track(new THREE.IcosahedronGeometry(1.75, 0)),
      this.track(
        new THREE.MeshBasicMaterial({
          color: 0xe0f2fe,
          wireframe: true,
          transparent: true,
          opacity: 0.42,
        }),
      ),
    );
    this.gateCoreMesh.add(coreCage);

    this.scene.add(this.gateGroup);
  }

  private buildEnergyNodes(): void {
    const coreGeo = this.track(new THREE.OctahedronGeometry(0.92, 0));
    const outerRingGeo = this.track(new THREE.TorusGeometry(1.26, 0.075, 10, 32));
    const innerRingGeo = this.track(new THREE.TorusGeometry(1.06, 0.055, 8, 28));
    const finGeo = this.track(new THREE.ConeGeometry(0.32, 0.56, 6));
    const colliderGeo = this.track(new THREE.SphereGeometry(1.72, 12, 12));
    const shadowGeo = this.track(new THREE.CircleGeometry(1.15, 24));
    const tetherGeo = this.track(new THREE.CylinderGeometry(0.065, 0.065, 1, 8));
    const colliderMat = this.track(
      new THREE.MeshBasicMaterial({ visible: false }),
    );
    const finMat = this.track(
      new THREE.MeshStandardMaterial({
        color: 0x334155,
        roughness: 0.65,
        metalness: 0.55,
      }),
    );
    const shadowTex = this.track(createContactShadowTexture());
    const shadowMat = this.track(
      new THREE.MeshBasicMaterial({
        map: shadowTex,
        transparent: true,
        opacity: 0.5,
        depthWrite: false,
      }),
    );

    for (let i = 0; i < 6; i++) {
      const [bx, by, bz] = NODE_LAYOUT_POSITIONS[i];
      const group = new THREE.Group();
      group.position.set(bx, by, bz);

      const coreMat = this.track(
        new THREE.MeshStandardMaterial({
          color: 0x38bdf8,
          emissive: 0x0ea5e9,
          emissiveIntensity: 1.15,
          roughness: 0.18,
          metalness: 0.72,
        }),
      );
      const ringMat = this.track(
        new THREE.MeshStandardMaterial({
          color: 0x94a3b8,
          emissive: 0x22d3ee,
          emissiveIntensity: 0.6,
          roughness: 0.32,
          metalness: 0.88,
        }),
      );

      const coreMesh = new THREE.Mesh(coreGeo, coreMat);
      coreMesh.castShadow = !this.isSoftwareGl;
      group.add(coreMesh);

      const outerRing = new THREE.Mesh(outerRingGeo, ringMat);
      group.add(outerRing);

      const innerRing = new THREE.Mesh(innerRingGeo, ringMat);
      innerRing.rotation.x = Math.PI / 2;
      group.add(innerRing);

      const topFin = new THREE.Mesh(finGeo, finMat);
      topFin.position.y = 1.38;
      group.add(topFin);

      const bottomFin = new THREE.Mesh(finGeo, finMat);
      bottomFin.position.y = -1.38;
      bottomFin.rotation.x = Math.PI;
      group.add(bottomFin);

      // Crisp HD 3D holographic label sprite (768x384 exact 2:1 aspect ratio)
      const labelCanvas = document.createElement('canvas');
      labelCanvas.width = 768;
      labelCanvas.height = 384;
      drawNodeLabelCanvas(labelCanvas, '0', i + 1, 'idle', '#22d3ee', false);
      const labelTexture = this.track(new THREE.CanvasTexture(labelCanvas));
      labelTexture.colorSpace = THREE.SRGBColorSpace;
      labelTexture.anisotropy = this.renderer.capabilities.getMaxAnisotropy();

      const labelMat = this.track(
        new THREE.SpriteMaterial({
          map: labelTexture,
          transparent: true,
          depthTest: false,
        }),
      );
      const labelSprite = new THREE.Sprite(labelMat);
      // Centered directly OVER the diamond crystal (matching user's preferred inline holographic overlay)
      labelSprite.position.set(0, 0, 0);
      labelSprite.scale.set(2.56, 1.28, 1);
      labelSprite.renderOrder = 10;
      group.add(labelSprite);

      // Invisible generous raycast sphere
      const collider = new THREE.Mesh(colliderGeo, colliderMat);
      collider.userData.slotIndex = i;
      group.add(collider);
      this.interactables.push(collider);

      // Contact shadow grounded directly on the central dais
      const shadowDisc = new THREE.Mesh(shadowGeo, shadowMat);
      shadowDisc.rotation.x = -Math.PI / 2;
      shadowDisc.position.set(bx, 0.41, bz);
      this.scene.add(shadowDisc);

      // Harmonic tether beam (visible when node is locked onto the Harmonic Gate)
      const tetherMat = this.track(
        new THREE.MeshBasicMaterial({
          color: 0x34d399,
          transparent: true,
          opacity: 0.78,
        }),
      );
      const tetherBeam = new THREE.Mesh(tetherGeo, tetherMat);
      tetherBeam.visible = false;
      this.scene.add(tetherBeam);

      this.scene.add(group);
      this.nodes.push({
        slotIndex: i,
        group,
        shadowDisc,
        coreMesh,
        coreMat,
        outerRing,
        innerRing,
        ringMat,
        labelSprite,
        labelCanvas,
        labelTexture,
        collider,
        tetherBeam,
        tetherMat,
        basePos: new THREE.Vector3(bx, by, bz),
        phaseOffset: i * 1.05,
        hitFlashTimer: 0,
        recoilOffset: 0,
        status: 'idle',
        labelText: '0',
      });
    }
  }

  private buildParticlePool(): void {
    const count = 120;
    const geo = this.track(new THREE.OctahedronGeometry(0.18, 0));
    const mat = this.track(
      new THREE.MeshBasicMaterial({
        color: 0xffffff,
        transparent: true,
        opacity: 0.92,
      }),
    );

    this.particleInstanced = new THREE.InstancedMesh(geo, mat, count);
    this.particleInstanced.frustumCulled = false;

    for (let i = 0; i < count; i++) {
      this.particles.push({
        active: false,
        pos: new THREE.Vector3(0, -100, 0),
        vel: new THREE.Vector3(),
        life: 0,
        maxLife: 0.6,
        size: 0.18,
        color: new THREE.Color(0x22d3ee),
      });
      _scale.set(0, 0, 0);
      _mat4.compose(_v1.set(0, -100, 0), _quat.identity(), _scale);
      this.particleInstanced.setMatrixAt(i, _mat4);
      this.particleInstanced.setColorAt(i, _color.setHex(0x22d3ee));
    }
    this.particleInstanced.instanceMatrix.needsUpdate = true;
    if (this.particleInstanced.instanceColor) {
      this.particleInstanced.instanceColor.needsUpdate = true;
    }
    this.scene.add(this.particleInstanced);
  }

  private buildVfxPools(): void {
    const laserGeo = this.track(new THREE.CylinderGeometry(0.08, 0.14, 1, 8));
    for (let i = 0; i < 4; i++) {
      const mat = this.track(
        new THREE.MeshBasicMaterial({
          color: 0x38bdf8,
          transparent: true,
          opacity: 0,
        }),
      );
      const mesh = new THREE.Mesh(laserGeo, mat);
      mesh.visible = false;
      this.scene.add(mesh);
      this.laserPulses.push({ mesh, mat, life: 0, maxLife: 0.26 });
    }

    const waveGeo = this.track(new THREE.RingGeometry(0.75, 1.0, 28));
    for (let i = 0; i < 4; i++) {
      const mat = this.track(
        new THREE.MeshBasicMaterial({
          color: 0x34d399,
          transparent: true,
          opacity: 0,
          side: THREE.DoubleSide,
          depthWrite: false,
        }),
      );
      const mesh = new THREE.Mesh(waveGeo, mat);
      mesh.visible = false;
      this.scene.add(mesh);
      this.shockwaves.push({ mesh, mat, life: 0, maxLife: 0.45 });
    }
  }

  public syncState(payload: ArenaSyncPayload): void {
    const prevPhase = this.phase;
    this.campaignId = payload.campaignId ?? 'classic';
    this.phase = payload.phase;
    this.sectorId = payload.sectorId;

    // Reset scanner vantage smoothly when entering playing from title
    if (prevPhase === 'title' && payload.phase === 'playing') {
      this.targetYaw = 0;
      this.targetPitch = 0.21;
      this.targetDist = 20.6;
    }

    const sectorConfig = getSectorConfig(payload.sectorId, this.campaignId);

    // Switch the city district sky, atmospheric fog, and skyline tone per sector
    if (this.appliedBgSector !== payload.sectorId) {
      this.appliedBgSector = payload.sectorId;
      this.skyDomeMat.map = this.sectorSkyTextures[payload.sectorId];
      this.skyDomeMat.needsUpdate = true;

      const districtLooks: Record<
        SectorId,
        {
          fogHex: number;
          fogDensity: number;
          concreteHex: number;
          glassHex: number;
          brickHex: number;
        }
      > = {
        // Sector 1: Deep PPS Midnight Navy Downpour
        1: {
          fogHex: 0x071322,
          fogDensity: 0.0175,
          concreteHex: 0x9ab4cc,
          glassHex: 0x8aa8c4,
          brickHex: 0x94b0c9,
        },
        // Sector 2: Sovereign Slate & Muted Champagne Twilight Rain
        2: {
          fogHex: 0x0c1b2e,
          fogDensity: 0.0165,
          concreteHex: 0xb0c2d4,
          glassHex: 0x9cb4c9,
          brickHex: 0xaabfd2,
        },
        // Sector 3: Coastal PPS Life-Turquoise Harbour Mist
        3: {
          fogHex: 0x071b26,
          fogDensity: 0.0185,
          concreteHex: 0x92bcc4,
          glassHex: 0x84b2be,
          brickHex: 0x96c2c8,
        },
        // Sector 4: Crisp Platinum-Azure Dawn Shower Over Citadel
        4: {
          fogHex: 0x0d1e34,
          fogDensity: 0.0158,
          concreteHex: 0xbfd0e0,
          glassHex: 0xa8c2da,
          brickHex: 0xb6cadc,
        },
      };

      const look = districtLooks[payload.sectorId];
      this.scene.background = new THREE.Color(look.fogHex);
      this.scene.fog = new THREE.FogExp2(look.fogHex, look.fogDensity);
      this.concreteTowerMat.color.setHex(look.concreteHex);
      this.glassTowerMat.color.setHex(look.glassHex);
      this.brickStreetwallMat.color.setHex(look.brickHex);
    }

    // Update arena lighting & Harmonic Gate palette (unified PPS Turquoise + Investment Gold; emerald when solved!)
    const gateColor = this.vaultSolved ? 0x34c759 : sectorConfig.accentColor;
    this.gateLight.color.setHex(gateColor);
    this.leftAccentLight.color.setHex(gateColor);
    this.rightAccentLight.color.setHex(this.vaultSolved ? 0x34c759 : sectorConfig.secondaryColor);
    this.gateRingMat.color.setHex(gateColor);
    this.gateRingMat.emissive.setHex(gateColor);
    this.gateCoreMat.color.setHex(gateColor);
    this.gateCoreMat.emissive.setHex(gateColor);
    this.gateCoreMat.emissiveIntensity = this.vaultSolved ? 3.4 : 2.1;
    this.gatePortalMat.color.setHex(gateColor);

    // Boss Core scales subtly with remaining Boss HP in Sector 4
    if (payload.sectorId === 4) {
      const hpRatio = Math.max(0.25, payload.bossHp / 100);
      const s = 0.95 + hpRatio * 0.45;
      this.gateCoreMesh.scale.setScalar(s);
    } else {
      this.gateCoreMesh.scale.setScalar(1);
    }

    // Update all 6 floating energy nodes
    for (let i = 0; i < this.nodes.length; i++) {
      const node = this.nodes[i];
      const opt = payload.options[i];
      const status = payload.nodeStatuses[i] ?? 'idle';
      const label = opt ? opt.label : '';
      const changed =
        node.status !== status ||
        node.labelText !== label ||
        node.group.userData.accentHex !== sectorConfig.accentHex;

      node.status = status;
      node.labelText = label;
      node.group.userData.accentHex = sectorConfig.accentHex;

      if (changed) {
        const isSpacious = label.length > 14 || hasStackedMathAst(parseMathAst(label));
        node.labelSprite.scale.set(isSpacious ? 2.88 : 2.56, isSpacious ? 1.44 : 1.28, 1);
        drawNodeLabelCanvas(
          node.labelCanvas,
          label,
          i + 1,
          status,
          sectorConfig.accentHex,
          this.getEffectiveHoveredSlot() === i,
        );
        node.labelTexture.needsUpdate = true;
      }

      if (status === 'locked') {
        node.coreMat.color.setHex(0x34c759);
        node.coreMat.emissive.setHex(0x22a847);
        node.coreMat.emissiveIntensity = 1.9;
        node.ringMat.emissive.setHex(0x34c759);
        node.tetherBeam.visible = true;
      } else if (status === 'wrong') {
        node.coreMat.color.setHex(0x7c2d1f);
        node.coreMat.emissive.setHex(0xd95338);
        node.coreMat.emissiveIntensity = 0.35;
        node.ringMat.emissive.setHex(0xa83823);
        node.tetherBeam.visible = false;
      } else {
        node.coreMat.color.setHex(sectorConfig.accentColor);
        node.coreMat.emissive.setHex(sectorConfig.accentColor);
        node.coreMat.emissiveIntensity = 1.15;
        node.ringMat.emissive.setHex(sectorConfig.accentColor);
        node.tetherBeam.visible = false;
      }

      // On mobile/tablet (< 1024px or portrait), Answer Pad is the sole answer interface:
      // hide 3D answer diamonds, labels, shadows, and side tether beams so shots only fire from the pad into the gate
      const show3DNodes = !this.isCompactPortrait;
      node.labelSprite.visible = payload.phase !== 'title' && show3DNodes;
      node.group.visible = payload.phase === 'title' || show3DNodes;
      node.shadowDisc.visible = payload.phase === 'title' || show3DNodes;
      if (!show3DNodes) {
        node.tetherBeam.visible = false;
      }
    }
  }

  public triggerShotEffect(
    slotIndex: number,
    kind: 'correct' | 'wrong' | 'sector_clear' | 'timeout',
    origin?: ShotOrigin,
  ): void {
    const node = this.nodes[slotIndex];
    const targetPos =
      !this.isCompactPortrait && node ? node.group.position : _v2.set(0, 6.2, -7.8);

    const beamColor =
      kind === 'wrong' || kind === 'timeout'
        ? 0xd95338
        : kind === 'sector_clear'
          ? 0xd1b675
          : 0x34c759;

    // 1. Fire 3D laser pulse:
    //    - On mobile (< 1024px), launch directly from the tapped Answer Pad button into the Sovereign Harmonic Gate
    //    - On desktop, launch from the bottom-center scanner rig to the targeted 3D diamond node
    const pulse = this.laserPulses.find((p) => p.life <= 0) ?? this.laserPulses[0];
    if (this.isCompactPortrait) {
      const rect = this.renderer.domElement.getBoundingClientRect();
      let ndcX = slotIndex % 2 === 0 ? -0.35 : 0.35;
      let ndcY = -0.62;
      if (origin && rect.width > 0 && rect.height > 0) {
        ndcX = THREE.MathUtils.clamp(((origin.clientX - rect.left) / rect.width) * 2 - 1, -0.88, 0.88);
        ndcY = THREE.MathUtils.clamp(-((origin.clientY - rect.top) / rect.height) * 2 + 1, -0.92, -0.15);
      }
      _v1.set(ndcX, ndcY, 0.5).unproject(this.camera).sub(this.camera.position).normalize();
      _v1.multiplyScalar(3.4).add(this.camera.position);
    } else {
      _v1.set(0, -1.65, -2.8).applyQuaternion(this.camera.quaternion).add(this.camera.position);
    }
    this.orientCylinderBetween(pulse.mesh, _v1, targetPos);
    pulse.mat.color.setHex(beamColor);
    pulse.mat.opacity = 0.95;
    pulse.life = pulse.maxLife;
    pulse.mesh.visible = true;

    // 2. Expanding shockwave ring at target
    const wave = this.shockwaves.find((w) => w.life <= 0) ?? this.shockwaves[0];
    wave.mesh.position.copy(targetPos);
    wave.mesh.lookAt(this.camera.position);
    wave.mesh.scale.setScalar(this.isCompactPortrait ? 0.95 : 0.6);
    wave.mat.color.setHex(beamColor);
    wave.mat.opacity = 0.92;
    wave.life = wave.maxLife;
    wave.mesh.visible = true;

    // 3. Burst pooled particles at impact target (gate core on mobile, diamond on desktop)
    const burstCount = kind === 'sector_clear' ? 32 : 20;
    this.spawnParticleBurst(targetPos, beamColor, burstCount);

    // 4. Node hit flash & recoil (desktop 3D nodes only)
    if (node && !this.isCompactPortrait) {
      node.hitFlashTimer = 0.08;
      node.recoilOffset = kind === 'wrong' ? 0.65 : -0.4;
    }

    if (kind === 'wrong' || kind === 'timeout') {
      this.trauma = Math.min(1, this.trauma + 0.58);
      this.hitstopTimer = 0.04;
    } else if (kind === 'sector_clear') {
      this.trauma = Math.min(1, this.trauma + 0.42);
      this.gateSurgeFlash = 1.0;
      this.hitstopTimer = 0.055;
      this.spawnParticleBurst(_v3.set(0, 6.8, -7.8), 0xfde047, 28);
    } else {
      this.trauma = Math.min(1, this.trauma + 0.25);
      this.gateSurgeFlash = Math.max(this.gateSurgeFlash, 0.55);
      this.hitstopTimer = 0.035;
    }
  }

  private orientCylinderBetween(mesh: THREE.Mesh, start: THREE.Vector3, end: THREE.Vector3): void {
    _v3.subVectors(end, start);
    const len = Math.max(_v3.length(), 0.01);
    mesh.position.copy(start).addScaledVector(_v3, 0.5);
    mesh.scale.set(1, len, 1);
    _v3.normalize();
    mesh.quaternion.setFromUnitVectors(_up, _v3);
  }

  private spawnParticleBurst(origin: THREE.Vector3, colorHex: number, count: number): void {
    for (let i = 0; i < count; i++) {
      const p = this.particles[this.particleCursor];
      this.particleCursor = (this.particleCursor + 1) % this.particles.length;

      p.active = true;
      p.pos.copy(origin);
      const theta = Math.random() * Math.PI * 2;
      const phi = Math.acos(2 * Math.random() - 1);
      const speed = 3.8 + Math.random() * 6.8;
      p.vel.set(
        Math.sin(phi) * Math.cos(theta) * speed,
        Math.sin(phi) * Math.sin(theta) * speed + 1.4,
        Math.cos(phi) * speed,
      );
      p.maxLife = 0.36 + Math.random() * 0.32;
      p.life = p.maxLife;
      p.size = 0.14 + Math.random() * 0.16;
      p.color.setHex(colorHex);
    }
  }

  private bindEvents(): void {
    const dom = this.renderer.domElement;
    dom.addEventListener('pointerdown', this.onPointerDown);
    window.addEventListener('pointermove', this.onPointerMove);
    window.addEventListener('pointerup', this.onPointerUp);
    dom.addEventListener('wheel', this.onWheel, { passive: false });
    window.addEventListener('keydown', this.onKeyDown);
    window.addEventListener('keyup', this.onKeyUp);
    window.addEventListener('blur', this.onWindowBlur);
    document.addEventListener('visibilitychange', this.onVisibilityChange);
    dom.addEventListener('webglcontextlost', this.onContextLost);
    dom.addEventListener('webglcontextrestored', this.onContextRestored);
  }

  private onContextLost = (e: Event): void => {
    e.preventDefault();
    this.callbacks.onWebGLContextLost?.();
  };

  private onContextRestored = (): void => {
    this.callbacks.onWebGLContextRestored?.();
  };

  private onWindowBlur = (): void => {
    this.keysHeld.clear();
    this.isDragging = false;
  };

  private onVisibilityChange = (): void => {
    if (document.hidden) {
      this.keysHeld.clear();
      this.isDragging = false;
    }
  };

  private onKeyDown = (e: KeyboardEvent): void => {
    if (this.phase !== 'playing') return;
    if (
      e.code === 'KeyW' ||
      e.code === 'KeyA' ||
      e.code === 'KeyS' ||
      e.code === 'KeyD' ||
      e.code === 'ArrowUp' ||
      e.code === 'ArrowDown' ||
      e.code === 'ArrowLeft' ||
      e.code === 'ArrowRight'
    ) {
      this.keysHeld.add(e.code);
    }
  };

  private onKeyUp = (e: KeyboardEvent): void => {
    this.keysHeld.delete(e.code);
  };

  private updatePointerNdc(clientX: number, clientY: number): boolean {
    const rect = this.renderer.domElement.getBoundingClientRect();
    if (rect.width <= 0 || rect.height <= 0) return false;
    this.pointerNdc.x = ((clientX - rect.left) / rect.width) * 2 - 1;
    this.pointerNdc.y = -((clientY - rect.top) / rect.height) * 2 + 1;
    return true;
  }

  private onPointerDown = (e: PointerEvent): void => {
    if (this.phase !== 'playing') return;
    if (e.button !== 0) return;
    this.isDragging = true;
    this.pointerMovedDist = 0;
    this.pointerDownPos = { x: e.clientX, y: e.clientY };
    this.lastPointerPos = { x: e.clientX, y: e.clientY };
  };

  private onPointerMove = (e: PointerEvent): void => {
    if (this.phase !== 'playing') return;

    if (this.isDragging) {
      const dx = e.clientX - this.lastPointerPos.x;
      const dy = e.clientY - this.lastPointerPos.y;
      this.lastPointerPos = { x: e.clientX, y: e.clientY };
      this.pointerMovedDist += Math.hypot(dx, dy);

      this.targetYaw = THREE.MathUtils.clamp(this.targetYaw - dx * 0.0052, -0.78, 0.78);
      this.targetPitch = THREE.MathUtils.clamp(this.targetPitch + dy * 0.0042, 0.06, 0.56);
      return;
    }

    // On compact portrait phones the 3D answer nodes are hidden in favor of the touch Answer Pad
    if (this.isCompactPortrait) return;

    // Throttled hover raycast (~20 Hz)
    const now = performance.now();
    if (now - this.lastHoverRaycastMs < 48) return;
    this.lastHoverRaycastMs = now;

    if (!this.updatePointerNdc(e.clientX, e.clientY)) return;
    this.raycaster.setFromCamera(this.pointerNdc, this.camera);
    const hits = this.raycaster.intersectObjects(this.interactables, false);
    const hitSlot = hits.length > 0 ? (hits[0].object.userData.slotIndex as number) : null;

    if (hitSlot !== this.hoveredSlot) {
      const prev = this.hoveredSlot;
      this.hoveredSlot = hitSlot;
      this.renderer.domElement.style.cursor = hitSlot !== null ? 'crosshair' : 'grab';
      this.refreshNodeLabelHover(prev);
      this.refreshNodeLabelHover(hitSlot);
      this.callbacks.onNodeHoverChange(hitSlot);
    }
  };

  public setVaultSolved(solved: boolean): void {
    this.vaultSolved = solved;
    if (solved) {
      this.gateSurgeFlash = 1.0;
      this.gateLight.color.setHex(0x34c759);
      this.leftAccentLight.color.setHex(0x34c759);
      this.rightAccentLight.color.setHex(0x34c759);
      this.gateRingMat.color.setHex(0x34c759);
      this.gateRingMat.emissive.setHex(0x34c759);
      this.gateCoreMat.color.setHex(0x34c759);
      this.gateCoreMat.emissive.setHex(0x34c759);
      this.gateCoreMat.emissiveIntensity = 3.4;
      this.gatePortalMat.color.setHex(0x34c759);
      this.skylineBeaconMat.emissive.setHex(0x34c759);
    }
  }

  public setExternalHoveredSlot(slotIndex: number | null): void {
    if (slotIndex === this.externalHoveredSlot) return;
    const prevEffective = this.getEffectiveHoveredSlot();
    this.externalHoveredSlot = slotIndex;
    const nextEffective = this.getEffectiveHoveredSlot();
    if (prevEffective !== nextEffective) {
      this.refreshNodeLabelHover(prevEffective);
      this.refreshNodeLabelHover(nextEffective);
    }
  }

  private getEffectiveHoveredSlot(): number | null {
    return this.externalHoveredSlot ?? this.hoveredSlot;
  }

  private refreshNodeLabelHover(slotIndex: number | null): void {
    if (slotIndex === null) return;
    const node = this.nodes[slotIndex];
    if (!node) return;
    const accent = getSectorConfig(this.sectorId, this.campaignId).accentHex;
    drawNodeLabelCanvas(
      node.labelCanvas,
      node.labelText,
      slotIndex + 1,
      node.status,
      accent,
      this.getEffectiveHoveredSlot() === slotIndex,
    );
    node.labelTexture.needsUpdate = true;
  }

  private onPointerUp = (e: PointerEvent): void => {
    if (!this.isDragging) return;
    this.isDragging = false;

    if (this.phase !== 'playing' || this.isCompactPortrait) return;

    // Short tap/click (< 10px travel) fires the scanner laser at a 3D node
    const totalMove = Math.hypot(
      e.clientX - this.pointerDownPos.x,
      e.clientY - this.pointerDownPos.y,
    );
    if (totalMove < 10 && this.pointerMovedDist < 12) {
      if (!this.updatePointerNdc(e.clientX, e.clientY)) return;
      this.raycaster.setFromCamera(this.pointerNdc, this.camera);
      const hits = this.raycaster.intersectObjects(this.interactables, false);
      if (hits.length > 0) {
        const slotIndex = hits[0].object.userData.slotIndex as number;
        this.callbacks.onNodeClick(slotIndex);
      }
    }
  };

  private onWheel = (e: WheelEvent): void => {
    if (this.phase !== 'playing') return;
    e.preventDefault();
    this.targetDist = THREE.MathUtils.clamp(this.targetDist + e.deltaY * 0.008, 13.5, 24.0);
  };

  private handleResize(): void {
    if (this.disposed) return;
    const width = Math.max(this.container.clientWidth || window.innerWidth, 1);
    const height = Math.max(this.container.clientHeight || window.innerHeight, 1);
    const aspect = width / height;
    this.isCompactPortrait = aspect < 0.85 || width < 1024;
    const show3DNodes = !this.isCompactPortrait;
    for (const node of this.nodes) {
      node.labelSprite.visible = this.phase !== 'title' && show3DNodes;
      node.group.visible = this.phase === 'title' || show3DNodes;
      node.shadowDisc.visible = this.phase === 'title' || show3DNodes;
      node.tetherBeam.visible = show3DNodes && node.status === 'locked' && this.phase !== 'title';
    }
    this.camera.aspect = aspect;
    // Widen vertical FOV on portrait/mobile viewports so the portal stays centered and uncluttered
    this.camera.fov =
      aspect < 1 ? Math.min(68, Math.round(46 / Math.max(0.68, Math.pow(aspect, 0.4)))) : 46;
    this.camera.updateProjectionMatrix();
    this.renderer.setSize(width, height);
    this.renderer.render(this.scene, this.camera);
  }

  private afterDraw(cb: () => void): void {
    const gl = this.renderer.getContext() as WebGL2RenderingContext;
    if (gl && typeof gl.fenceSync === 'function') {
      const sync = gl.fenceSync(gl.SYNC_GPU_COMMANDS_COMPLETE, 0);
      gl.flush();
      const poll = () => {
        if (this.disposed) {
          if (sync) gl.deleteSync(sync);
          return;
        }
        const status = sync && gl.getSyncParameter(sync, gl.SYNC_STATUS);
        if (status === gl.UNSIGNALED) {
          this.frameId = window.setTimeout(poll, 5);
        } else {
          if (sync) gl.deleteSync(sync);
          this.frameId = window.setTimeout(cb, 80);
        }
      };
      this.frameId = window.setTimeout(poll, 5);
    } else {
      this.frameId = window.setTimeout(cb, 80);
    }
  }

  private tick = (): void => {
    if (this.disposed) return;

    const now = performance.now();
    const rawDt = Math.max(0.001, (now - this.lastTimestamp) / 1000);
    this.lastTimestamp = now;
    const dt = Math.min(rawDt, 0.05);

    this.updateScene(dt);
    this.renderer.render(this.scene, this.camera);

    this.renderedFrames += 1;
    // Notify once frame 1 has presented and frame 2 renders cleanly through the live loop
    if (!this.readyNotified && this.renderedFrames >= 2) {
      this.readyNotified = true;
      this.callbacks.onRenderReady?.();
    }

    if (this.isSoftwareGl) {
      this.afterDraw(this.tick);
    } else {
      this.frameId = requestAnimationFrame(this.tick);
    }
  };

  private updateScene(dt: number): void {
    // Hitstop freezes simulation physics briefly while flashes & camera shake still tick
    let simDt = dt;
    if (this.hitstopTimer > 0) {
      this.hitstopTimer = Math.max(0, this.hitstopTimer - dt);
      simDt = 0;
    }

    const paused = this.phase === 'paused';
    const motionDt = paused ? 0 : simDt;

    // 1. Animate avenue traffic with physically accurate wheel rolling rotation (omega = v / r) & subtle suspension bob
    for (const car of this.trafficCars) {
      const linearDist = Math.abs(car.speed) * motionDt;
      if (car.axis === 'x') {
        car.group.position.x += car.speed * motionDt;
        if (car.speed > 0 && car.group.position.x > 64) {
          car.group.position.x = -64;
        } else if (car.speed < 0 && car.group.position.x < -64) {
          car.group.position.x = 64;
        }
      } else {
        car.group.position.z += car.speed * motionDt;
        if (car.speed > 0 && car.group.position.z > 34) {
          car.group.position.z = -94;
        } else if (car.speed < 0 && car.group.position.z < -94) {
          car.group.position.z = 34;
        }
      }

      if (linearDist > 0) {
        for (let w = 0; w < car.wheels.length; w++) {
          const wheel = car.wheels[w];
          wheel.pivot.rotation.x += linearDist / wheel.radius;
        }
        car.bodyRig.position.y = Math.sin(this.titleTourTime * 8.5 + car.phase) * 0.009;
      }
    }

    // 1b. Animate zero-GC falling night rain streaks across the avenues & canyon
    if (this.rainInstanced && motionDt > 0) {
      _euler.set(0.03, 0, -0.045);
      _quat.setFromEuler(_euler);
      for (let i = 0; i < this.rainDrops.length; i++) {
        const drop = this.rainDrops[i];
        drop.y -= drop.speed * motionDt;
        drop.x -= drop.speed * 0.045 * motionDt;
        if (drop.y < 0.2) {
          drop.y += 28.0;
          drop.x += 28.0 * 0.045;
        }
        _scale.set(1, drop.len, 1);
        _v1.set(drop.x, drop.y, drop.z);
        _mat4.compose(_v1, _quat, _scale);
        this.rainInstanced.setMatrixAt(i, _mat4);
      }
      this.rainInstanced.instanceMatrix.needsUpdate = true;
    }

    // 2. Rotate Harmonic Gate gyro rings & prism core
    this.gateSurgeFlash = Math.max(0, this.gateSurgeFlash - dt * 1.8);
    const gateSpeedMult = 1 + this.gateSurgeFlash * 3.5 + (this.sectorId === 4 ? 0.55 : 0);

    if (this.gateRings.length === 3) {
      this.gateRings[0].rotation.z += motionDt * 0.42 * gateSpeedMult;
      this.gateRings[1].rotation.z -= motionDt * 0.68 * gateSpeedMult;
      this.gateRings[1].rotation.x = Math.sin(this.titleTourTime * 0.8) * 0.18;
      this.gateRings[2].rotation.z += motionDt * 1.05 * gateSpeedMult;
      this.gateRings[2].rotation.y = Math.cos(this.titleTourTime * 0.9) * 0.24;
    }

    this.gateCoreMesh.rotation.y += motionDt * 0.85 * gateSpeedMult;
    this.gateCoreMesh.rotation.x += motionDt * 0.42 * gateSpeedMult;
    const titlePop = this.phase === 'title' ? 0.82 : 1.0;
    this.gatePortalMat.opacity = (0.14 + this.gateSurgeFlash * 0.45) * titlePop;
    this.gateLight.intensity = (24 + this.gateSurgeFlash * 32) * titlePop;
    this.gateRingMat.emissiveIntensity = this.phase === 'title' ? 1.18 : 1.55;

    // 3. Animate the 6 Floating Energy Nodes
    this.titleTourTime += motionDt;
    const gateCoreWorld = _v2.set(0, 6.78, -7.8);

    for (let i = 0; i < this.nodes.length; i++) {
      const node = this.nodes[i];
      const bob = Math.sin(this.titleTourTime * 1.7 + node.phaseOffset) * 0.34;
      node.recoilOffset = THREE.MathUtils.damp(node.recoilOffset, 0, 10, dt);

      node.group.position.set(
        node.basePos.x,
        node.basePos.y + bob,
        node.basePos.z + node.recoilOffset,
      );

      const isHovered = this.getEffectiveHoveredSlot() === i && this.phase === 'playing';
      const targetScale =
        node.status === 'wrong'
          ? 0.72
          : node.status === 'locked'
            ? 1.12
            : isHovered
              ? 1.16
              : 1.0;

      const s = THREE.MathUtils.damp(node.group.scale.x, targetScale, 12, dt);
      node.group.scale.setScalar(s);

      const spinRate = isHovered || node.status === 'locked' ? 2.5 : 0.9;
      node.coreMesh.rotation.y += motionDt * spinRate;
      node.outerRing.rotation.x += motionDt * spinRate * 0.65;
      node.outerRing.rotation.y -= motionDt * spinRate * 0.45;
      node.innerRing.rotation.z += motionDt * spinRate * 0.85;

      // Emissive hit flash & rich warm amber-gold target lock highlight (calibrated to avoid ACES white bleach)
      if (node.hitFlashTimer > 0) {
        node.hitFlashTimer = Math.max(0, node.hitFlashTimer - dt);
        node.coreMat.emissiveIntensity = 4.2;
      } else if (node.status === 'idle') {
        const sectorAccent = getSectorConfig(this.sectorId, this.campaignId).accentColor;
        node.coreMat.color.setHex(isHovered ? 0xf59e0b : sectorAccent);
        node.coreMat.emissive.setHex(isHovered ? 0xd97706 : sectorAccent);
        node.coreMat.emissiveIntensity = isHovered ? 1.25 : 1.15;
        node.ringMat.color.setHex(isHovered ? 0xf59e0b : 0x94a3b8);
        node.ringMat.emissive.setHex(isHovered ? 0xea880c : sectorAccent);
        node.ringMat.emissiveIntensity = isHovered ? 1.35 : 0.65;
      }

      // Keep locked tether connected cleanly between node and Harmonic Gate core
      if (node.tetherBeam.visible) {
        this.orientCylinderBetween(node.tetherBeam, node.group.position, gateCoreWorld);
      }
    }

    // 4. Update laser pulses & shockwaves
    for (const pulse of this.laserPulses) {
      if (pulse.life > 0) {
        pulse.life = Math.max(0, pulse.life - dt);
        const ratio = pulse.life / pulse.maxLife;
        pulse.mat.opacity = ratio;
        if (pulse.life <= 0) pulse.mesh.visible = false;
      }
    }

    for (const wave of this.shockwaves) {
      if (wave.life > 0) {
        wave.life = Math.max(0, wave.life - dt);
        const progress = 1 - wave.life / wave.maxLife;
        wave.mesh.scale.setScalar(0.6 + progress * 3.4);
        wave.mat.opacity = (1 - progress) * 0.85;
        if (wave.life <= 0) wave.mesh.visible = false;
      }
    }

    // 5. Update zero-GC pooled particles
    let anyParticleActive = false;
    for (let i = 0; i < this.particles.length; i++) {
      const p = this.particles[i];
      if (!p.active) continue;
      anyParticleActive = true;
      p.life -= dt;
      if (p.life <= 0) {
        p.active = false;
        _scale.set(0, 0, 0);
        _mat4.compose(_v1.set(0, -100, 0), _quat.identity(), _scale);
        this.particleInstanced.setMatrixAt(i, _mat4);
        continue;
      }
      p.pos.addScaledVector(p.vel, dt);
      p.vel.y -= 7.2 * dt;
      const ratio = p.life / p.maxLife;
      const sz = p.size * ratio;
      _scale.set(sz, sz, sz);
      _euler.set(p.life * 6, p.life * 8, 0);
      _quat.setFromEuler(_euler);
      _mat4.compose(p.pos, _quat, _scale);
      this.particleInstanced.setMatrixAt(i, _mat4);
      this.particleInstanced.setColorAt(i, p.color);
    }
    if (anyParticleActive) {
      this.particleInstanced.instanceMatrix.needsUpdate = true;
      if (this.particleInstanced.instanceColor) {
        this.particleInstanced.instanceColor.needsUpdate = true;
      }
    }

    // 6. Camera choreography (Title live world tour vs Playing orbital scanner)
    if (this.phase === 'title') {
      const tourAngle = Math.sin(this.titleTourTime * 0.20) * 0.14 + 0.24;
      const desiredX = Math.sin(tourAngle) * 16.5;
      const desiredZ = Math.cos(tourAngle) * 21.8;
      const desiredY = 7.2 + Math.sin(this.titleTourTime * 0.32) * 0.75;

      this.camera.position.x = THREE.MathUtils.damp(this.camera.position.x, desiredX, 3.5, dt);
      this.camera.position.y = THREE.MathUtils.damp(this.camera.position.y, desiredY, 3.5, dt);
      this.camera.position.z = THREE.MathUtils.damp(this.camera.position.z, desiredZ, 3.5, dt);

      // Frame the entire Arena cleanly to the right of the menu's dark fade so the Arena pops at 100% brightness
      this.currentLookTarget.x = THREE.MathUtils.damp(this.currentLookTarget.x, -5.8, 3.5, dt);
      this.currentLookTarget.y = THREE.MathUtils.damp(this.currentLookTarget.y, 5.2, 3.5, dt);
      this.currentLookTarget.z = THREE.MathUtils.damp(this.currentLookTarget.z, -4.6, 3.5, dt);
      this.camera.lookAt(this.currentLookTarget);
    } else {
      // WASD / Arrow keys orbit scanner smoothly
      const yawSpeed = 1.45;
      const pitchSpeed = 0.95;
      if (this.keysHeld.has('KeyA') || this.keysHeld.has('ArrowLeft')) {
        this.targetYaw = THREE.MathUtils.clamp(this.targetYaw - yawSpeed * dt, -0.78, 0.78);
      }
      if (this.keysHeld.has('KeyD') || this.keysHeld.has('ArrowRight')) {
        this.targetYaw = THREE.MathUtils.clamp(this.targetYaw + yawSpeed * dt, -0.78, 0.78);
      }
      if (this.keysHeld.has('KeyW') || this.keysHeld.has('ArrowUp')) {
        this.targetPitch = THREE.MathUtils.clamp(this.targetPitch + pitchSpeed * dt, 0.06, 0.56);
      }
      if (this.keysHeld.has('KeyS') || this.keysHeld.has('ArrowDown')) {
        this.targetPitch = THREE.MathUtils.clamp(this.targetPitch - pitchSpeed * dt, 0.06, 0.56);
      }

      this.currentYaw = THREE.MathUtils.damp(this.currentYaw, this.targetYaw, 8.5, dt);
      this.currentPitch = THREE.MathUtils.damp(this.currentPitch, this.targetPitch, 8.5, dt);
      this.currentDist = THREE.MathUtils.damp(this.currentDist, this.targetDist, 8.5, dt);

      const targetLookY = this.isCompactPortrait ? 5.6 : this.cameraLookTarget.y;
      const effectiveDist = this.isCompactPortrait ? this.currentDist + 2.2 : this.currentDist;

      this.currentLookTarget.x = THREE.MathUtils.damp(
        this.currentLookTarget.x,
        this.cameraLookTarget.x,
        7.5,
        dt,
      );
      this.currentLookTarget.y = THREE.MathUtils.damp(
        this.currentLookTarget.y,
        targetLookY,
        7.5,
        dt,
      );
      this.currentLookTarget.z = THREE.MathUtils.damp(
        this.currentLookTarget.z,
        this.cameraLookTarget.z,
        7.5,
        dt,
      );

      const horiz = Math.cos(this.currentPitch) * effectiveDist;
      const camX = this.currentLookTarget.x + Math.sin(this.currentYaw) * horiz;
      const camY = Math.max(2.2, this.currentLookTarget.y + Math.sin(this.currentPitch) * effectiveDist);
      const camZ = this.currentLookTarget.z + Math.cos(this.currentYaw) * horiz;

      // Trauma-squared rotational/positional shake
      this.trauma = Math.max(0, this.trauma - dt * 1.9);
      const shake = this.trauma * this.trauma;
      const sx = shake * (Math.sin(this.lastTimestamp * 0.075) * 0.36);
      const sy = shake * (Math.cos(this.lastTimestamp * 0.091) * 0.28);

      this.camera.position.set(camX + sx, camY + sy, camZ);
      this.camera.lookAt(this.currentLookTarget);
    }
  }

  public dispose(): void {
    this.disposed = true;
    cancelAnimationFrame(this.frameId);
    clearTimeout(this.frameId);
    this.resizeObserver.disconnect();

    const dom = this.renderer.domElement;
    dom.removeEventListener('pointerdown', this.onPointerDown);
    window.removeEventListener('pointermove', this.onPointerMove);
    window.removeEventListener('pointerup', this.onPointerUp);
    dom.removeEventListener('wheel', this.onWheel);
    window.removeEventListener('keydown', this.onKeyDown);
    window.removeEventListener('keyup', this.onKeyUp);
    window.removeEventListener('blur', this.onWindowBlur);
    document.removeEventListener('visibilitychange', this.onVisibilityChange);
    dom.removeEventListener('webglcontextlost', this.onContextLost);
    dom.removeEventListener('webglcontextrestored', this.onContextRestored);

    for (const item of this.disposables) {
      item.dispose();
    }
    this.disposables = [];

    if (this.pmremTexture) {
      this.pmremTexture.dispose();
      this.pmremTexture = null;
    }

    this.renderer.dispose();
    if (dom.parentElement === this.container) {
      this.container.removeChild(dom);
    }
  }
}

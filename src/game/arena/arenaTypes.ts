import type * as THREE from 'three';
import type { CampaignId, GamePhase, MathOption, NodeStatus, SectorId } from '../types';

export interface ArenaBuildContext {
  scene: THREE.Scene;
  renderer: THREE.WebGLRenderer;
  isSoftwareGl: boolean;
  track: <T extends { dispose: () => void }>(item: T) => T;
}

export interface ShotOrigin {
  clientX: number;
  clientY: number;
}

export interface ArenaRenderer {
  syncState(payload: ArenaSyncPayload): void;
  triggerShotEffect(
    slotIndex: number,
    kind: 'correct' | 'wrong' | 'sector_clear' | 'timeout',
    origin?: ShotOrigin,
  ): void;
  setVaultSolved(solved: boolean): void;
  setExternalHoveredSlot(slotIndex: number | null): void;
  dispose(): void;
}

export interface EnergyNodeRig {
  slotIndex: number;
  group: THREE.Group;
  shadowDisc: THREE.Mesh;
  coreMesh: THREE.Mesh;
  coreMat: THREE.MeshStandardMaterial;
  outerRing: THREE.Mesh;
  innerRing: THREE.Mesh;
  ringMat: THREE.MeshStandardMaterial;
  labelSprite: THREE.Sprite;
  labelCanvas: HTMLCanvasElement;
  labelTexture: THREE.CanvasTexture;
  collider: THREE.Mesh;
  tetherBeam: THREE.Mesh;
  tetherMat: THREE.MeshBasicMaterial;
  basePos: THREE.Vector3;
  phaseOffset: number;
  hitFlashTimer: number;
  recoilOffset: number;
  status: NodeStatus;
  labelText: string;
}

export interface LaserPulse {
  mesh: THREE.Mesh;
  mat: THREE.MeshBasicMaterial;
  life: number;
  maxLife: number;
}

export interface ShockwaveRing {
  mesh: THREE.Mesh;
  mat: THREE.MeshBasicMaterial;
  life: number;
  maxLife: number;
}

export interface Particle {
  active: boolean;
  pos: THREE.Vector3;
  vel: THREE.Vector3;
  life: number;
  maxLife: number;
  size: number;
  color: THREE.Color;
}

export interface TrafficCar {
  group: THREE.Group;
  bodyRig: THREE.Group;
  wheels: Array<{ pivot: THREE.Group; radius: number }>;
  speed: number;
  phase: number;
  axis?: 'z' | 'x';
}

export interface ArenaSceneCallbacks {
  onNodeClick: (slotIndex: number) => void;
  onNodeHoverChange: (slotIndex: number | null) => void;
  onWebGLContextLost?: () => void;
  onWebGLContextRestored?: () => void;
}

export interface ArenaSyncPayload {
  campaignId?: CampaignId;
  phase: GamePhase;
  sectorId: SectorId;
  options: MathOption[];
  nodeStatuses: NodeStatus[];
  bossHp: number;
}

export const NODE_LAYOUT_POSITIONS: [number, number, number][] = [
  [-8.6, 5.9, 0.3],
  [-8.0, 2.7, 1.8],
  [-3.7, 2.5, 2.7],
  [3.7, 2.5, 2.7],
  [8.0, 2.7, 1.8],
  [8.6, 5.9, 0.3],
];

export function detectSoftwareWebGL(): boolean {
  try {
    const probeCanvas = document.createElement('canvas');
    const gl = probeCanvas.getContext('webgl2') || probeCanvas.getContext('webgl');
    if (!gl) return true;
    const ext = gl.getExtension('WEBGL_debug_renderer_info');
    const param = ext ? ext.UNMASKED_RENDERER_WEBGL : gl.RENDERER;
    const gpu = String(gl.getParameter(param) || '');
    gl.getExtension('WEBGL_lose_context')?.loseContext();
    return /SwiftShader|llvmpipe|softpipe|Software|Basic Render/i.test(gpu);
  } catch {
    return true;
  }
}

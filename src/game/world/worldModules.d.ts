import type * as THREE from 'three';

export interface PurzaShelfSpec {
  section: string;
  x: number;
  z: number;
  length: number;
  levels: [number, number, number];
  sides: [number, number];
}

export interface PurzaShowroomSpot {
  x: number;
  y: number;
  z: number;
  ry: number;
  speed?: number;
}

export type PurzaSolidBox =
  | [number, number, number, number]
  | [number, number, number, number, number, number];

export interface PurzaUpperDeckSpec {
  minX: number;
  maxX: number;
  minZ: number;
  maxZ: number;
  y: number;
}

export interface PurzaStairSpec {
  minX: number;
  maxX: number;
  startZ: number;
  endZ: number;
  startY: number;
  endY: number;
}

export interface PurzaStoreRackSpec {
  x: number;
  z: number;
  tiers: [number, number];
  slotsX: [number, number];
}

export interface PurzaWorldInstance {
  solids: PurzaSolidBox[];
  upperDecks: PurzaUpperDeckSpec[];
  stairs: PurzaStairSpec[];
  isBlocked: (x: number, z: number, r?: number, y?: number) => boolean;
  shelves: PurzaShelfSpec[];
  storeRacks: PurzaStoreRackSpec[];
  turntables: Array<{ group: THREE.Group; spot: PurzaShowroomSpot }>;
  hemi: THREE.HemisphereLight;
  sun: THREE.DirectionalLight;
  plateRingMat: THREE.MeshBasicMaterial;
  update: (camera: THREE.Camera) => void;
  setQuality: (q: 'low' | 'high') => void;
  makePart: (id: string) => THREE.Group;
  spawn: { x: number; y: number; z: number; yaw: number };
  points: {
    entrance: [number, number];
    counters: Array<[number, number]>;
    computer: [number, number, number];
    upperComputer: [number, number, number];
    delivery: [number, number];
    workshopBays: Array<[number, number]>;
    showroomSpots: PurzaShowroomSpot[];
  };
}

declare module './purzaWorld.js' {
  export type {
    PurzaShelfSpec,
    PurzaStoreRackSpec,
    PurzaShowroomSpot,
    PurzaSolidBox,
    PurzaUpperDeckSpec,
    PurzaStairSpec,
    PurzaWorldInstance,
  };
  export function createPurzaWorld(
    R: THREE.WebGLRenderer,
    scene: THREE.Scene,
    options?: { stock?: boolean; envMap?: THREE.Texture | null }
  ): PurzaWorldInstance;
}

declare module './monitorModel.js' {
  export function createMonitor(options?: {
    width?: number;
    rotationY?: number;
  }): Promise<THREE.Group>;
}

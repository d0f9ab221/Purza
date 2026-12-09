import * as THREE from 'three';
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import * as SkeletonUtils from 'three/addons/utils/SkeletonUtils.js';
import { ensureAudio, isAudioMuted, setAudioMuted, SFX } from '../../audio/sfx';
import {
  BASE_CUSTOMER_SLOTS,
  BASE_STAFF_SLOTS,
  CCTV_SPECS,
  EXTRA_CUST_SHIRTS,
  EXTRA_CUST_SKINS,
  LANE_X,
  MARKETING_PRESETS,
  ONLINE_CUSTOMERS,
  PARTS_BY_ID,
  PARTS_CATALOG,
  PURZA_SHELF_LAYOUT,
  WAYPOINTS_COORDS,
  WAYPOINT_EDGES,
  fmtPKR,
  type CCTVSpec,
} from '../../data/catalog';
import { getLabeledBoxStickerTexture } from '../../data/partIcons';
import {
  clearSavedGameState,
  createDefaultState,
  deleteGLBFromIDB,
  hasCompletedTutorial,
  loadAllGLBRecordsFromIDB,
  loadNotesText,
  loadSavedGameState,
  markTutorialCompleted,
  persistGameState,
  resetTutorialCompleted,
  saveGLBToIDB,
  saveNotesText,
  syncOrdersToServer,
} from '../../storage/persistence';
import type {
  BillingItemUI,
  BillingSession,
  CartItem,
  CCTVTelemetrySnapshot,
  CharacterSlot,
  ClipRoles,
  GameSnapshot,
  GameState,
  GLBSlotRuntimeInfo,
  MapWaypoint,
  MarketingOrder,
  PlayerMapPose,
  QualityPreset,
  TruckCargoItem,
  TruckTelemetry,
  WholesaleOrder,
} from '../../types/game';
import { createMonitor } from '../world/monitorModel.js';
import { createPurzaWorld, type PurzaWorldInstance } from '../world/purzaWorld.js';
import {
  attachHeldObject,
  createCharacterAnimator,
  createProceduralCharacterRig,
  findStaticRightHandPos,
  type CharacterInstance,
} from './characterAnimator';
import {
  parseAndNormalizeGLBBuffer,
  ThumbnailStudio,
  type CustomCharGLBEntry,
} from './glbLoader';
import { createSharedMaterials, makeCanvasTex, type SharedMaterials } from './materials';
import {
  buildProceduralPart,
  createCarryBoxModel,
  createVIPPackingModel,
} from './parts3d';

import { FPSHandRig } from './fpsHandRig';
import { mergeStaticGroupByMaterial } from './geoBatch';

interface ColliderAABB {
  minX: number;
  maxX: number;
  minZ: number;
  maxZ: number;
  minY: number;
  maxY: number;
  label: string;
  disabled?: boolean;
}

interface CircleCollider {
  x: number;
  z: number;
  r: number;
  label: string;
}

interface InteractableEntry {
  getLabel: () => string;
  onUse: () => void;
}

interface ShelfSlotRuntime {
  partId: string;
  side: number;
  shelfIdx: number;
  lane: string;
  worldPos: THREE.Vector3;
  standPos: THREE.Vector3;
  lookAtPos: THREE.Vector3;
  itemsGroup: THREE.Group;
  tag: { canvas: HTMLCanvasElement; ctx: CanvasRenderingContext2D; tex: THREE.CanvasTexture };
  hlMesh: THREE.Mesh;
}

interface StoreRackSlotRuntime {
  partId: string;
  worldPos: THREE.Vector3;
  standPos: THREE.Vector3;
  boxesGroup: THREE.Group;
  tag: { canvas: HTMLCanvasElement; ctx: CanvasRenderingContext2D; tex: THREE.CanvasTexture };
  hlMesh: THREE.Mesh;
}

interface WorldBox {
  partId: string;
  qty: number;
  group: THREE.Group;
  mesh: THREE.Mesh;
}

interface CustomerBoughtItem {
  partId: string;
  price: number;
  scanned: boolean;
}

interface CustomerAgent {
  id: number;
  charId: string;
  rig: CharacterInstance;
  pos: THREE.Vector3;
  wantList: string[];
  boughtItems: CustomerBoughtItem[];
  targetIdx: number;
  state: 'to_shelf' | 'inspect' | 'pickup' | 'to_queue' | 'waiting_queue' | 'leaving';
  stateTimer: number;
  path: THREE.Vector3[];
  walkPhase: number;
  walkVariant: number;
  laneBias: number;
  speedMult: number;
  avoidSide: 1 | -1;
  queueSlot: number;
  gaveCash: number;
  hasVipPacking: boolean;
  pendingGrabPid: string | null;
  grabAttachTimer: number;
  stuckTimer: number;
  lastCheckPos: THREE.Vector3;
}

interface CCTVRigRuntime {
  spec: CCTVSpec;
  root: THREE.Group;
  headGroup: THREE.Group;
  recLed: THREE.Mesh;
  cam: THREE.PerspectiveCamera;
  panOffset: number;
  zoomFov: number;
  sweepDir: number;
}

export interface EngineCallbacks {
  onSnapshot: (snap: GameSnapshot) => void;
  onToast: (msg: string, durationMs?: number) => void;
  onOpenPC: () => void;
  onTogglePhone?: () => void;
  onOpenBilling: () => void;
  onCloseBilling: () => void;
  onError: (title: string, detail: string) => void;
}

const WAYPOINTS: Record<string, THREE.Vector3> = Object.fromEntries(
  Object.entries(WAYPOINTS_COORDS).map(([k, [x, y, z]]) => [k, new THREE.Vector3(x, y, z)])
);

function nearestWaypoint(
  pos: THREE.Vector3,
  canSee?: (ax: number, az: number, bx: number, bz: number) => boolean
): string {
  let bestVis = '';
  let bestVisD = Infinity;
  let bestAny = 'entrance_in';
  let bestAnyD = Infinity;
  for (const [k, v] of Object.entries(WAYPOINTS)) {
    const d = pos.distanceToSquared(v);
    if (d < bestAnyD) {
      bestAnyD = d;
      bestAny = k;
    }
    if (canSee && d < bestVisD && canSee(pos.x, pos.z, v.x, v.z)) {
      bestVisD = d;
      bestVis = k;
    }
  }
  return bestVis || bestAny;
}

function findWaypointPath(
  fromPos: THREE.Vector3,
  toPos: THREE.Vector3,
  options?: {
    canSee?: (ax: number, az: number, bx: number, bz: number) => boolean;
    corridorPref?: string;
    laneBias?: number;
  }
): THREE.Vector3[] {
  const canSee = options?.canSee;
  const start = nearestWaypoint(fromPos, canSee);
  const goal = nearestWaypoint(toPos, canSee);
  if (start === goal) return [toPos.clone()];

  const dist = new Map<string, number>([[start, 0]]);
  const prev = new Map<string, string>();
  const visited = new Set<string>();
  const pq: Array<{ id: string; cost: number }> = [{ id: start, cost: 0 }];

  while (pq.length > 0) {
    pq.sort((a, b) => a.cost - b.cost);
    const { id: cur } = pq.shift()!;
    if (visited.has(cur)) continue;
    visited.add(cur);
    if (cur === goal) break;

    const curPos = WAYPOINTS[cur];
    const baseCost = dist.get(cur) ?? Infinity;
    for (const nxt of WAYPOINT_EDGES[cur] || []) {
      if (visited.has(nxt)) continue;
      const nxtPos = WAYPOINTS[nxt];
      let edgeW = curPos.distanceTo(nxtPos);
      // Corridor preference diversity so NPCs choose different walkways around showroom cars
      if (options?.corridorPref && nxt.startsWith('showroom_')) {
        edgeW *= nxt.startsWith(options.corridorPref) ? 0.68 : 1.24;
      }
      const nextCost = baseCost + edgeW;
      if (nextCost < (dist.get(nxt) ?? Infinity)) {
        dist.set(nxt, nextCost);
        prev.set(nxt, cur);
        pq.push({ id: nxt, cost: nextCost });
      }
    }
  }

  const nodeIds: string[] = [];
  let trace: string | undefined = goal;
  while (trace) {
    nodeIds.unshift(trace);
    trace = prev.get(trace);
  }
  if (nodeIds[0] !== start) return [toPos.clone()];

  const laneBias = options?.laneBias ?? 0;
  const pts: THREE.Vector3[] = [];
  for (let idx = 0; idx < nodeIds.length; idx++) {
    const key = nodeIds[idx];
    const wp = WAYPOINTS[key].clone();
    // Apply lateral lane variation only on open walkways/corridors (never queue slots or narrow door)
    const isCorridor =
      key.startsWith('showroom_') ||
      key.startsWith('boulevard_') ||
      key.startsWith('front_L') ||
      key.startsWith('mid_L') ||
      key.startsWith('back_L') ||
      key.startsWith('street_');
    if (isCorridor && Math.abs(laneBias) > 0.05 && idx > 0 && idx < nodeIds.length - 1) {
      const prevPt = WAYPOINTS[nodeIds[idx - 1]];
      const nextPt = WAYPOINTS[nodeIds[idx + 1]];
      const tx = nextPt.x - prevPt.x;
      const tz = nextPt.z - prevPt.z;
      const len = Math.hypot(tx, tz) || 1;
      const nx = -tz / len;
      const nz = tx / len;
      const candX = wp.x + nx * laneBias;
      const candZ = wp.z + nz * laneBias;
      if (!canSee || (canSee(prevPt.x, prevPt.z, candX, candZ) && canSee(candX, candZ, nextPt.x, nextPt.z))) {
        wp.x = candX;
        wp.z = candZ;
      }
    }
    pts.push(wp);
  }
  pts.push(toPos.clone());
  return pts;
}

export class PurzaEngine {
  private host: HTMLElement;
  private cb: EngineCallbacks;

  private isSoftwareGl: boolean;
  private renderer: THREE.WebGLRenderer;
  private scene: THREE.Scene;
  private camera: THREE.PerspectiveCamera;
  private purzaWorld: PurzaWorldInstance;
  private worldSun: THREE.DirectionalLight | null = null;
  private maxAniso: number;
  private mats: SharedMaterials;
  private thumbStudio: ThumbnailStudio;

  private colliders: ColliderAABB[] = [];
  private circleColliders: CircleCollider[] = [];
  private interactables: THREE.Object3D[] = [];
  private partTemplateCache = new Map<string, THREE.Group>();
  private customGLBCache = new Map<string, THREE.Group>();
  private customCharGLBs = new Map<string, CustomCharGLBEntry>();
  private customGLBNames: Record<string, string> = {};
  private thumbnails: Record<string, string> = {};

  private gameState: GameState;
  private notesText: string;
  private quality: QualityPreset = 'medium';
  private sensitivity = 1.0;
  private gameStarted = false;
  private isFullscreen = false;
  private fps = 0;

  private shelfSlots: Record<string, ShelfSlotRuntime> = {};
  private storeRackSlots: Record<string, StoreRackSlotRuntime> = {};
  private heldBox: { partId: string; qty: number; source?: 'store' | 'rack' | 'drop' } | null = null;
  private fpsHandRig: FPSHandRig;
  private worldBoxes: WorldBox[] = [];

  private pcCart: CartItem[] = [];
  private wholesaleOrders: WholesaleOrder[] = [];
  private marketingOrders: MarketingOrder[] = [];
  private latestOrderNotification: MarketingOrder | null = null;
  private incomingOrderTimer = 2.4;
  private tutorialDone = hasCompletedTutorial();
  private tutorialStep = 0;

  // Delivery Truck state (TAM 80 Flatbed + real spinning wheels + visible cargo boxes + city route)
  private deliveryTruckGroup: THREE.Group;
  private defaultTruckTemplate: THREE.Group | null = null;
  private truckBedLayout = { x: 0, y: 1.11, z: -0.92 };
  private truckWheels: Array<{ pivot: THREE.Group; radius: number }> = [];
  private truckCargoGroup: THREE.Group | null = null;
  private truckCargoCrates: THREE.Group[] = [];
  private truckCargoStickerMats: THREE.MeshBasicMaterial[] = [];
  private truckLoadedBoxes: TruckCargoItem[] = [];
  private truckRoutePoints: Array<{
    x: number;
    z: number;
    maxSpeed: number;
    reverse?: boolean;
    stopIdx?: number;
    phase: 'dispatch' | 'return';
    label: string;
  }> = [
    { x: 14.5, z: 42.5, maxSpeed: 10.5, phase: 'dispatch', label: 'Purza Mart Exit' },
    { x: 25.0, z: 50.6, maxSpeed: 19.0, phase: 'dispatch', label: 'Expressway Merge' },
    { x: 84.0, z: 50.6, maxSpeed: 29.0, stopIdx: 0, phase: 'dispatch', label: 'Mega City Auto Plaza' },
    { x: 135.0, z: 50.6, maxSpeed: 28.0, phase: 'dispatch', label: 'East Junction' },
    { x: 135.0, z: -36.0, maxSpeed: 29.0, stopIdx: 1, phase: 'dispatch', label: 'Industrial Workshop Hub' },
    { x: 135.0, z: -125.0, maxSpeed: 28.0, phase: 'dispatch', label: 'North-East Corner' },
    { x: 0.0, z: -125.0, maxSpeed: 30.0, stopIdx: 2, phase: 'dispatch', label: 'North Ring Motor Market' },
    { x: -135.0, z: -125.0, maxSpeed: 28.0, phase: 'dispatch', label: 'North-West Corner' },
    { x: -135.0, z: -8.0, maxSpeed: 29.0, stopIdx: 3, phase: 'dispatch', label: 'West Saddar Parts Depot' },
    { x: -135.0, z: 45.4, maxSpeed: 28.0, phase: 'return', label: 'West Expressway Return' },
    { x: -24.0, z: 50.6, maxSpeed: 28.0, phase: 'return', label: 'Expressway Approach' },
    { x: 14.5, z: 43.2, maxSpeed: 13.0, phase: 'return', label: 'Purza Mart Driveway' },
    { x: 14.5, z: 30.5, maxSpeed: 5.5, reverse: true, phase: 'return', label: 'Backing into Dock' },
  ];
  private truckDropStops: MapWaypoint[] = [
    { id: 'stop_0', name: 'Mega City Auto Plaza', zone: 'Expressway East', x: 84.0, z: 50.6, kind: 'drop' },
    { id: 'stop_1', name: 'Industrial Workshop Hub', zone: 'East Avenue', x: 135.0, z: -36.0, kind: 'drop' },
    { id: 'stop_2', name: 'North Ring Motor Market', zone: 'North Ring Rd', x: 0.0, z: -125.0, kind: 'drop' },
    { id: 'stop_3', name: 'West Saddar Parts Depot', zone: 'West Avenue', x: -135.0, z: -8.0, kind: 'drop' },
  ];
  private truckAnim: {
    active: boolean;
    phase: 'idle' | 'dispatch' | 'return';
    timer: number;
    waypointIdx: number;
    pauseTimer: number;
    currentSpeed: number;
    targetOrders: MarketingOrder[];
    deliveredStops: number;
    loadedBoxes: number;
    earnedSoFar: number;
  } = {
    active: false,
    phase: 'idle',
    timer: 0,
    waypointIdx: 0,
    pauseTimer: 0,
    currentSpeed: 0,
    targetOrders: [],
    deliveredStops: 0,
    loadedBoxes: 8,
    earnedSoFar: 0,
  };
  private delivBayX: number;
  private delivBayZ: number;
  private showroomCarsGroup: THREE.Group;
  private showroomBmwMaterials: THREE.MeshStandardMaterial[] = [];

  // Ambient zero-lag road traffic cars (Dodge Charger, Police Car, Mazda RX-7, Lamborghini Aventador)
  private roadCarPool: Array<{
    id: string;
    group: THREE.Group;
    wheels: Array<{ pivot: THREE.Group; radius: number }>;
    inUse: boolean;
  }> = [];
  private roadLanes: Array<{
    z: number;
    dir: 1 | -1;
    carIdx: number;
    speed: number;
    currentSpeed: number;
    pauseTimer: number;
    blockedByPlayer: boolean;
    hornTimer: number;
    hornCount: number;
  }> = [
    {
      z: 45.4,
      dir: -1,
      carIdx: -1,
      speed: 14.5,
      currentSpeed: 14.5,
      pauseTimer: 0,
      blockedByPlayer: false,
      hornTimer: 0,
      hornCount: 0,
    },
    {
      z: 50.6,
      dir: 1,
      carIdx: -1,
      speed: 15.5,
      currentSpeed: 15.5,
      pauseTimer: 0.6,
      blockedByPlayer: false,
      hornTimer: 0,
      hornCount: 0,
    },
  ];
  private roadCarCursor = 0;

  // Lightweight roadside pedestrians on one side of the road (zero shadows, zero physics)
  private cheapRoadWalkers: Array<{
    group: THREE.Group;
    legL: THREE.Group;
    legR: THREE.Group;
    armL: THREE.Group;
    armR: THREE.Group;
    dir: 1 | -1;
    speed: number;
    phase: number;
  }> = [];
  private cheapWalkerDisposables: Array<{ dispose: () => void }> = [];

  // NPCs
  private mainCounterX: number;
  private mainCounterZ: number;
  private cashierGroup: THREE.Group;
  private cashierRig: CharacterInstance | null = null;
  private cashierState: { busy: boolean; timer: number; targetCust: CustomerAgent | null } = {
    busy: false,
    timer: 0,
    targetCust: null,
  };

  private workerGroup: THREE.Group;
  private workerRig: CharacterInstance | null = null;
  private workerState: {
    state:
      | 'idle'
      | 'to_box'
      | 'pickup_box'
      | 'to_shelf'
      | 'place_shelf'
      | 'to_store_rack'
      | 'pickup_store_rack'
      | 'to_truck'
      | 'place_truck'
      | 'to_rest';
    path: THREE.Vector3[];
    timer: number;
    actionTimer: number;
    targetBox: WorldBox | null;
    targetStorePartId: string | null;
    targetDeliverMode: 'shelf' | 'truck';
    carriedBox: { partId: string; qty: number } | null;
  } = {
    state: 'idle',
    path: [],
    timer: 0,
    actionTimer: 0,
    targetBox: null,
    targetStorePartId: null,
    targetDeliverMode: 'shelf',
    carriedBox: null,
  };

  private customers: CustomerAgent[] = [];
  private billingQueue: CustomerAgent[] = [];
  private customerSpawnTimer = 1.6;
  private custSpawnCursor = 0;
  private builtinCustomerReady = false;
  private builtinWaitElapsed = 0;
  private officialCustomerEntry: CustomCharGLBEntry | null = null;
  private officialCustomerEntryB: CustomCharGLBEntry | null = null;

  private activeBillingCust: CustomerAgent | null = null;
  private changeReturned = 0;

  // Monitor Screen
  private monitorScreenTex: THREE.CanvasTexture;
  private monitorScreenMat: THREE.MeshBasicMaterial;
  private lastScreenKey = '';

  // CCTV
  private cctvRigs: CCTVRigRuntime[] = [];
  private cctvSelectedCam = -1;
  private cctvAutoSweep = false;
  private cctvOsdAccum = 0;
  private cctvViewportEl: HTMLElement | null = null;
  private cctvClipHostEl: HTMLElement | null = null;
  private pcOpen = false;
  private phoneOpen = false;
  private anyModalOpen = false;
  private interactPulse = 0;
  private campaignTickAccum = 0;
  private campaignOrderDripAccum = 0;

  // Player & Input
  private player: {
    pos: THREE.Vector3;
    yaw: number;
    pitch: number;
    radius: number;
    speed: number;
    vel: THREE.Vector2;
    bobPhase: number;
  };
  private joyInput = { x: 0, y: 0 };
  private keys: Record<string, boolean> = Object.create(null);
  private raycaster = new THREE.Raycaster();
  private centerNDC = new THREE.Vector2(0, 0);
  private activeInteract: InteractableEntry | null = null;
  private lastInteractLabel: string | null = null;

  // Loop
  private disposed = false;
  private rafId: number | null = null;
  private clock = new THREE.Clock();
  private fpsFrames = 0;
  private fpsAccum = 0;
  private raycastTimer = 0;
  private dayClockAccum = 0;
  private wholesaleEmitAccum = 0;
  private mapTelemetryAccum = 0;
  private titleAngle = 0;
  private shadowRefreshAccum = 0;
  private shadowRefreshInterval = 0.25;
  private shelfCullAccum = 0;
  private npcAnimToggle = 0;

  // Scratch vectors (zero per-frame allocations)
  private readonly _fwd = new THREE.Vector3();
  private readonly _right = new THREE.Vector3();
  private readonly _wDir = new THREE.Vector3();
  private readonly _cDir = new THREE.Vector3();
  private readonly _sep = new THREE.Vector3();
  private readonly _vipParentQ = new THREE.Quaternion();
  private readonly _vipTargetQ = new THREE.Quaternion();
  private readonly _worldUpAxis = new THREE.Vector3(0, 1, 0);
  private readonly _cctvFwd = new THREE.Vector3();
  private readonly _cctvLookPt = new THREE.Vector3();
  private readonly _cctvArmEnd = new THREE.Vector3();

  private onKeyDownBound: (e: KeyboardEvent) => void;
  private onKeyUpBound: (e: KeyboardEvent) => void;
  private onResizeBound: () => void;
  private onBlurBound: () => void;

  constructor(host: HTMLElement, callbacks: EngineCallbacks) {
    this.host = host;
    this.cb = callbacks;
    this.gameState = loadSavedGameState();
    this.notesText = loadNotesText();

    this.isSoftwareGl = (() => {
      try {
        const probe = document.createElement('canvas');
        const gl =
          (probe.getContext('webgl2') as WebGL2RenderingContext | null) ||
          (probe.getContext('webgl') as WebGLRenderingContext | null);
        if (!gl) return true;
        const ext = gl.getExtension('WEBGL_debug_renderer_info');
        const param = ext ? ext.UNMASKED_RENDERER_WEBGL : gl.RENDERER;
        const gpu = String(gl.getParameter(param));
        gl.getExtension('WEBGL_lose_context')?.loseContext();
        return /SwiftShader|llvmpipe|softpipe|Software|Basic Render/i.test(gpu);
      } catch {
        return true;
      }
    })();

    this.renderer = new THREE.WebGLRenderer({
      antialias: !this.isSoftwareGl,
      powerPreference: 'high-performance',
      stencil: false,
    });
    this.renderer.outputColorSpace = THREE.SRGBColorSpace;
    this.renderer.toneMapping = THREE.ACESFilmicToneMapping;
    this.renderer.toneMappingExposure = 1.12;
    this.renderer.shadowMap.type = THREE.PCFShadowMap;
    this.renderer.shadowMap.autoUpdate = false;
    this.host.appendChild(this.renderer.domElement);

    this.scene = new THREE.Scene();
    this.scene.background = new THREE.Color(0xc8dcee);
    this.scene.fog = new THREE.Fog(0xc8dcee, 82, 460);

    this.camera = new THREE.PerspectiveCamera(
      68,
      window.innerWidth / Math.max(1, window.innerHeight),
      0.06,
      560
    );
    this.camera.rotation.order = 'YXZ';
    this.scene.add(this.camera);

    const pmremGenerator = new THREE.PMREMGenerator(this.renderer);
    const roomEnv = new RoomEnvironment();
    this.scene.environment = pmremGenerator.fromScene(roomEnv, 0.04).texture;
    roomEnv.dispose();
    pmremGenerator.dispose();

    this.purzaWorld = createPurzaWorld(this.renderer, this.scene, {
      stock: false,
      envMap: this.scene.environment,
    });
    this.worldSun = this.purzaWorld.sun || null;
    if (this.worldSun) {
      this.worldSun.shadow.mapSize.set(1024, 1024);
    }

    this.maxAniso = Math.min(4, this.renderer.capabilities.getMaxAnisotropy() || 1);
    this.mats = createSharedMaterials(this.maxAniso);
    this.thumbStudio = new ThumbnailStudio(this.scene.environment);

    // Import floor-aware world colliders + circular BMW turntable colliders + outer boundaries
    for (const s of this.purzaWorld.solids) {
      this.addCollider(s[0], s[1], s[2], s[3], 'world', s[4] ?? -1, s[5] ?? 12);
    }
    for (const sp of this.purzaWorld.points.showroomSpots || []) {
      this.circleColliders.push({
        x: sp.x,
        z: sp.z,
        r: 2.86,
        label: 'Showroom BMW i8 Turntable',
      });
    }
    this.addCollider(-45, -42, -45, 56, 'Boundary L');
    this.addCollider(42, 45, -45, 56, 'Boundary R');
    this.addCollider(-45, 45, -36, -33, 'Boundary Back');
    this.addCollider(-45, 45, 52, 55, 'Boundary Road');

    this.raycaster.far = 4.2;

    // 1. Display Shelves + Interactive Stock Store Room Racks
    this.setupShelves();
    this.setupStoreRoomRacks();

    // 2. Realistic First-Person Player Hand(s) + Held Box + 3D Handheld Smartphone
    this.fpsHandRig = new FPSHandRig(this.mats.cardboard);
    this.camera.add(this.fpsHandRig.root);

    // 3. Delivery Truck (TAM 80 Flatbed) + Loading Dock (Uses ONLY tam80FlatbedModel_ef1eb0d0.js — zero blocky fallback!)
    const [dx, dz] = this.purzaWorld.points.delivery;
    this.delivBayX = dx;
    this.delivBayZ = dz;
    this.deliveryTruckGroup = new THREE.Group();
    this.deliveryTruckGroup.position.set(14.5, 0, 30.5);
    this.deliveryTruckGroup.rotation.y = 0;
    this.scene.add(this.deliveryTruckGroup);
    this.refreshDeliveryTruckInWorld();
    void this.loadDefaultDeliveryTruckModel();

    const truckDockHitbox = this.addBox(
      3.1,
      2.4,
      6.5,
      new THREE.MeshBasicMaterial({ visible: false }),
      0,
      1.2,
      0
    );
    truckDockHitbox.parent?.remove(truckDockHitbox);
    this.deliveryTruckGroup.add(truckDockHitbox);
    truckDockHitbox.userData.interact = {
      getLabel: () => {
        if (this.truckAnim.active) {
          const wp = this.truckRoutePoints[this.truckAnim.waypointIdx];
          return `TAM 80 Flatbed (${wp ? wp.label : 'En Route'})`;
        }
        if (this.heldBox) {
          const partName = PARTS_BY_ID[this.heldBox.partId]?.name || this.heldBox.partId;
          return `TAM 80 Par Load Karein (${partName} • ${this.heldBox.qty} PCS) [${this.truckLoadedBoxes.length}/8]`;
        }
        if (this.truckLoadedBoxes.length > 0) {
          return `TAM 80 Flatbed • ${this.truckLoadedBoxes.length}/8 Boxes Loaded [Dispatch Truck]`;
        }
        const acceptedCount = this.marketingOrders.filter((o) => o.status === 'Accepted').length;
        return acceptedCount > 0
          ? 'TAM 80 Flatbed • Store Room se boxes 1-1 load karein'
          : 'TAM 80 Flatbed • Mobile par Order Accept karein';
      },
      onUse: () => {
        if (this.truckAnim.active) {
          this.cb.onToast('TAM 80 Truck abhi delivery route par hai — Phone GTA Map check karein!');
          return;
        }
        if (this.heldBox) {
          if (this.truckLoadedBoxes.length >= 8) {
            this.cb.onToast('TAM 80 Truck flatbed full (8/8 boxes) — pehle Dispatch karein!');
            SFX.error();
            return;
          }
          const loaded = this.loadBoxOntoTruck(this.heldBox.partId, this.heldBox.qty, false);
          if (loaded) {
            this.heldBox = null;
            this.syncCarryVisuals();
            this.emitSnapshot();
          }
          return;
        }
        this.dispatchDeliveryTruck();
      },
    } satisfies InteractableEntry;
    this.interactables.push(truckDockHitbox);

    // 3b. Showroom BMW i8 Display Cars & Ambient Road Traffic + Roadside Walkers
    this.showroomCarsGroup = new THREE.Group();
    this.scene.add(this.showroomCarsGroup);
    this.applyShowroomLights();
    void this.loadShowroomBmwI8Cars();
    void this.loadRoadTrafficCars();
    this.setupCheapRoadWalkers();

    // 4. Online Orders arrive 1-by-1 live (start clean; first order notification arrives smoothly)
    this.marketingOrders = [];
    this.tutorialDone = hasCompletedTutorial();
    this.tutorialStep = this.tutorialDone ? 4 : 0;
    syncOrdersToServer(this.marketingOrders);

    // 5. Cashier & Worker NPCs (Counters relocated along West Wall, facing East +X)
    const [cx, cz] = this.purzaWorld.points.counters[2];
    this.mainCounterX = cx;
    this.mainCounterZ = cz;

    this.cashierGroup = new THREE.Group();
    this.cashierGroup.position.set(this.mainCounterX - 0.98, 0, this.mainCounterZ);
    this.cashierGroup.rotation.y = Math.PI / 2;
    this.scene.add(this.cashierGroup);
    this.rebuildCashierNPC();

    this.workerGroup = new THREE.Group();
    this.workerGroup.position.copy(WAYPOINTS.worker_rest);
    this.scene.add(this.workerGroup);
    this.rebuildWorkerNPC();

    // Counter 3 Billing Hitbox (south half so monitor on north half stays clear)
    const counterBillHitbox = this.addBox(
      1.05,
      0.9,
      1.05,
      new THREE.MeshBasicMaterial({ visible: false }),
      this.mainCounterX,
      1.15,
      this.mainCounterZ + 0.65
    );
    counterBillHitbox.userData.interact = {
      getLabel: () => {
        if (this.gameState.autoCashier) return 'Auto Cashier Active (Click to Toggle / Inspect)';
        const frontCust = this.billingQueue[0];
        if (frontCust && frontCust.state === 'waiting_queue') {
          return `Bill Banayein (Customer #${frontCust.id})`;
        }
        return 'Billing Counter';
      },
      onUse: () => {
        if (this.gameState.autoCashier) {
          this.cb.onToast('Auto Cashier khud sab bill aur paise sambhal raha hai!');
          return;
        }
        const frontCust = this.billingQueue[0];
        if (frontCust && frontCust.state === 'waiting_queue') this.openBillingModal(frontCust);
        else this.cb.onToast('Abhi counter par koi customer nahi.');
      },
    } satisfies InteractableEntry;
    this.interactables.push(counterBillHitbox);

    // 6. CCTV Rigs
    this.setupCCTVRigs();

    // 7. Curved Monitors & PC Hitboxes
    this.monitorScreenTex = makeCanvasTex(512, 320, () => {}, this.maxAniso);
    this.monitorScreenMat = new THREE.MeshBasicMaterial({
      map: this.monitorScreenTex,
      side: THREE.DoubleSide,
    });
    void this.setupWorkstations();

    // 8. Player Spawn
    this.player = {
      pos: new THREE.Vector3(
        this.purzaWorld.spawn.x,
        this.purzaWorld.spawn.y,
        this.purzaWorld.spawn.z
      ),
      yaw: this.purzaWorld.spawn.yaw || 0,
      pitch: -0.02,
      radius: 0.38,
      speed: 4.8,
      vel: new THREE.Vector2(0, 0),
      bobPhase: 0,
    };

    // 9. Apply initial quality + generate thumbnails + load saved IDB GLBs
    this.applyQuality('medium', false);
    PARTS_CATALOG.forEach((p) => this.renderRealThumbnail(p.id));
    this.getAllCharacterSlots().forEach((c) => this.renderRealThumbnail(c.id));
    void this.loadAllSavedGLBs();
    this.updateMonitorScreens();

    if (!this.isSoftwareGl) {
      this.renderer.compile(this.scene, this.camera);
    }

    // 10. Window listeners
    this.onKeyDownBound = (e: KeyboardEvent) => {
      this.keys[e.code] = true;
      if (this.gameStarted && !this.pcOpen) {
        if (e.code === 'KeyP' && !e.repeat) {
          this.cb.onTogglePhone?.();
          return;
        }
        if (!this.anyModalOpen && (e.code === 'KeyE' || e.code === 'Space')) {
          this.triggerAction();
        }
      }
    };
    this.onKeyUpBound = (e: KeyboardEvent) => {
      this.keys[e.code] = false;
    };
    this.onResizeBound = () => {
      this.camera.aspect = window.innerWidth / Math.max(1, window.innerHeight);
      this.camera.updateProjectionMatrix();
      this.applyQuality(this.quality, false);
    };
    this.onBlurBound = () => this.clearInputs();

    window.addEventListener('keydown', this.onKeyDownBound);
    window.addEventListener('keyup', this.onKeyUpBound);
    window.addEventListener('resize', this.onResizeBound);
    window.addEventListener('blur', this.onBlurBound);

    this.emitSnapshot();
    this.tick();
  }

  private addCollider(
    minX: number,
    maxX: number,
    minZ: number,
    maxZ: number,
    label = 'obstacle',
    minY = -1,
    maxY = 12
  ) {
    this.colliders.push({ minX, maxX, minZ, maxZ, minY, maxY, label });
  }

  private addBox(
    w: number,
    h: number,
    d: number,
    mat: THREE.Material,
    x: number,
    y: number,
    z: number,
    shadowCast = false,
    shadowRecv = true,
    parent: THREE.Object3D = this.scene
  ): THREE.Mesh {
    const m = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), mat);
    m.position.set(x, y, z);
    m.castShadow = shadowCast;
    m.receiveShadow = shadowRecv;
    parent.add(m);
    return m;
  }

  // =========================================================
  // CHARACTER & PART HELPERS
  // =========================================================
  getAllCharacterSlots(): CharacterSlot[] {
    const extra = Array.isArray(this.gameState.extraCustomerSlots)
      ? this.gameState.extraCustomerSlots
      : [];
    return [...BASE_CUSTOMER_SLOTS, ...extra, ...BASE_STAFF_SLOTS];
  }

  getCharConfig(charId: string): CharacterSlot | null {
    return this.getAllCharacterSlots().find((c) => c.id === charId) || null;
  }

  private getCustomerSlotIds(): string[] {
    return this.getAllCharacterSlots()
      .filter((c) => c.role === 'Customer')
      .map((c) => c.id);
  }

  private ensureExtraCustomerSlot(charId: string): CharacterSlot | null {
    if (!charId) return null;
    const existing = this.getCharConfig(charId);
    if (existing) return existing;
    if (!/^char_cust_\d+$/.test(charId)) return null;
    const num = Number(charId.replace('char_cust_', '')) || 5;
    const slot: CharacterSlot = {
      id: charId,
      name: `Customer Model ${num}`,
      role: 'Customer',
      isExtra: true,
      shirt: EXTRA_CUST_SHIRTS[(num - 1) % EXTRA_CUST_SHIRTS.length],
      skin: EXTRA_CUST_SKINS[(num - 1) % EXTRA_CUST_SKINS.length],
    };
    if (!Array.isArray(this.gameState.extraCustomerSlots)) {
      this.gameState.extraCustomerSlots = [];
    }
    this.gameState.extraCustomerSlots.push(slot);
    return slot;
  }

  private getPartModel(partId: string): THREE.Group {
    if (this.customGLBCache.has(partId)) {
      return this.customGLBCache.get(partId)!.clone(true);
    }
    if (!this.partTemplateCache.has(partId)) {
      const proto = buildProceduralPart(partId, this.mats, this.purzaWorld);
      mergeStaticGroupByMaterial(proto, {
        castShadow: false,
        receiveShadow: true,
        frustumCulled: true,
      });
      this.partTemplateCache.set(partId, proto);
    }
    return this.partTemplateCache.get(partId)!.clone(true);
  }

  private buildCharacterInstance(charId: string): CharacterInstance {
    if (this.customCharGLBs.has(charId)) {
      const entry = this.customCharGLBs.get(charId)!;
      const cloned = SkeletonUtils.clone(entry.scene) as THREE.Group;
      const allowCustShadow = !this.isSoftwareGl && this.quality !== 'low';
      cloned.traverse((obj) => {
        const m = obj as THREE.Mesh;
        if (m.isMesh) {
          m.castShadow = allowCustShadow;
          m.receiveShadow = this.quality !== 'low';
          if ((m as THREE.SkinnedMesh).isSkinnedMesh) m.frustumCulled = false;
        }
      });
      const root = new THREE.Group();
      const shadowDisc = new THREE.Mesh(
        new THREE.PlaneGeometry(0.75, 0.75),
        new THREE.MeshBasicMaterial({
          map: this.mats.contactShadowTex,
          transparent: true,
          depthWrite: false,
        })
      );
      shadowDisc.rotation.x = -Math.PI / 2;
      shadowDisc.position.y = 0.014;
      root.add(shadowDisc, cloned);

      const useBuiltin =
        (charId === 'char_worker' && Boolean(this.gameState.workerUseBuiltinAnim)) ||
        Boolean(entry.autoRigged);
      const clipOverride = this.gameState.charClipMap?.[charId] || null;
      const animator = createCharacterAnimator(
        root,
        cloned,
        entry.animations,
        true,
        null,
        entry.clipMeta,
        useBuiltin,
        clipOverride
      );

      const handHoldAnchor = new THREE.Group();
      if (animator.handR) {
        const ws = new THREE.Vector3(1, 1, 1);
        animator.handR.updateMatrixWorld(true);
        animator.handR.getWorldScale(ws);
        const avgWs = Math.max((ws.x + ws.y + ws.z) / 3, 0.0001);
        handHoldAnchor.scale.set(
          1 / Math.max(ws.x, 0.0001),
          1 / Math.max(ws.y, 0.0001),
          1 / Math.max(ws.z, 0.0001)
        );
        const fingerChild = animator.handR.children.find(
          (c): c is THREE.Bone => (c as THREE.Bone).isBone
        );
        if (fingerChild) {
          const localDir = fingerChild.position.clone();
          const worldLen = localDir.clone().multiply(ws).length();
          if (worldLen > 0.004) {
            const targetWorldDist = Math.min(worldLen * 0.52, 0.048);
            localDir.multiplyScalar(targetWorldDist / worldLen);
            handHoldAnchor.position.copy(localDir);
          }
        } else {
          handHoldAnchor.position.set(0, 0, 0.015 / avgWs);
        }
        animator.handR.add(handHoldAnchor);
      } else if (animator.foreArmR) {
        const ws = new THREE.Vector3(1, 1, 1);
        animator.foreArmR.updateMatrixWorld(true);
        animator.foreArmR.getWorldScale(ws);
        handHoldAnchor.scale.set(
          1 / Math.max(ws.x, 0.0001),
          1 / Math.max(ws.y, 0.0001),
          1 / Math.max(ws.z, 0.0001)
        );
        handHoldAnchor.position.set(
          0,
          -0.2 / Math.max(ws.y, 0.0001),
          0.015 / Math.max(ws.z, 0.0001)
        );
        animator.foreArmR.add(handHoldAnchor);
      } else {
        handHoldAnchor.position.copy(findStaticRightHandPos(cloned));
        cloned.add(handHoldAnchor);
      }

      let boxCarryAnchor: THREE.Group | null = null;
      if (useBuiltin && animator.usingBoneGait) {
        boxCarryAnchor = new THREE.Group();
        boxCarryAnchor.position.set(0, 1.0, 0.34);
        cloned.add(boxCarryAnchor);
      }

      return { root, animPivot: cloned, handHoldAnchor, boxCarryAnchor, isCustomGLB: true, animator };
    }
    const cfg = this.getCharConfig(charId) || BASE_CUSTOMER_SLOTS[0];
    return createProceduralCharacterRig(cfg, this.mats);
  }

  private renderRealThumbnail(modelId: string): void {
    if (modelId === 'delivery_truck') return;
    const charCfg = this.getCharConfig(modelId);
    const isChar = Boolean(charCfg);
    let model: THREE.Object3D;
    let thumbInst: CharacterInstance | null = null;
    if (isChar) {
      thumbInst = this.buildCharacterInstance(modelId);
      for (let s = 0; s < 6; s++) {
        thumbInst.animator.update(0.1, 'counter_wait', 0, false);
      }
      model = thumbInst.root;
    } else {
      model = this.getPartModel(modelId);
    }
    const badgeText = isChar
      ? charCfg!.role.toUpperCase()
      : PARTS_BY_ID[modelId]?.cat.toUpperCase() || 'PART';
    this.thumbnails[modelId] = this.thumbStudio.renderSnapshot(
      this.renderer,
      model,
      isChar,
      badgeText,
      Boolean(this.customGLBNames[modelId])
    );
    thumbInst?.animator.dispose();
  }

  // =========================================================
  // SHELVES & TAGS
  // =========================================================
  private setupShelves(): void {
    PARTS_CATALOG.forEach((part) => {
      const layout = PURZA_SHELF_LAYOUT[part.id];
      const rack = this.purzaWorld.shelves[layout.shelfIdx];
      const worldX = rack.x + layout.side * 0.27;
      const worldZ = rack.z + layout.slotZ;
      const worldY = rack.levels[layout.tier];

      const slotGroup = new THREE.Group();
      slotGroup.position.set(worldX, worldY, worldZ);
      this.scene.add(slotGroup);

      const itemsGroup = new THREE.Group();
      slotGroup.add(itemsGroup);

      const canvas = document.createElement('canvas');
      canvas.width = 256;
      canvas.height = 64;
      const tex = new THREE.CanvasTexture(canvas);
      tex.colorSpace = THREE.SRGBColorSpace;
      const tag = { canvas, ctx: canvas.getContext('2d')!, tex };

      const tagMesh = new THREE.Mesh(
        new THREE.PlaneGeometry(0.62, 0.16),
        new THREE.MeshBasicMaterial({ map: tag.tex })
      );
      tagMesh.position.set(layout.side * 0.26, -0.05, 0);
      tagMesh.rotation.y = layout.side > 0 ? Math.PI / 2 : -Math.PI / 2;
      slotGroup.add(tagMesh);

      const hlMesh = new THREE.Mesh(new THREE.BoxGeometry(0.46, 0.54, 1.85), this.mats.highlightGlow);
      hlMesh.position.set(0, 0.26, 0);
      hlMesh.visible = false;
      slotGroup.add(hlMesh);

      const hit = new THREE.Mesh(
        new THREE.BoxGeometry(0.66, 0.64, 1.95),
        new THREE.MeshBasicMaterial({ visible: false })
      );
      hit.position.set(layout.side * 0.12, 0.28, 0);
      slotGroup.add(hit);

      const standX = rack.x + layout.side * 1.18;
      this.shelfSlots[part.id] = {
        partId: part.id,
        side: layout.side,
        shelfIdx: layout.shelfIdx,
        lane: layout.lane,
        worldPos: new THREE.Vector3(worldX, worldY, worldZ),
        standPos: new THREE.Vector3(standX, 0, worldZ),
        lookAtPos: new THREE.Vector3(worldX, 1.2, worldZ),
        itemsGroup,
        tag,
        hlMesh,
      };

      hit.userData.interact = {
        getLabel: () => {
          const qty = this.gameState.stock[part.id] || 0;
          const pr = this.gameState.prices[part.id];
          if (this.heldBox && this.heldBox.partId === part.id) {
            return `Rack Par Set Karein (${part.name} +${this.heldBox.qty} PCS)`;
          }
          if (!this.heldBox && qty > 0) {
            const pickQty = Math.min(part.boxQty, qty);
            return `Rack Se Pick Karein (${part.name} • ${pickQty} PCS) | Stock: ${qty}`;
          }
          return `${part.name} • Rs.${pr} (Empty Rack)`;
        },
        onUse: () => {
          if (this.heldBox) {
            if (this.heldBox.partId === part.id) {
              this.gameState.stock[part.id] =
                (this.gameState.stock[part.id] || 0) + this.heldBox.qty;
              this.cb.onToast(`${part.name} rack par set ho gaya (+${this.heldBox.qty} PCS)!`);
              this.heldBox = null;
              this.syncCarryVisuals();
              this.refreshShelfSlot(part.id);
              this.save();
              SFX.place();
              this.emitSnapshot();
            } else {
              this.cb.onToast(
                `Yeh box ${PARTS_BY_ID[this.heldBox.partId]?.name || 'part'} ka hai — matching rack ya TAM 80 Truck par rakhein!`
              );
              SFX.error();
            }
          } else {
            const curQty = this.gameState.stock[part.id] || 0;
            if (curQty > 0) {
              const pickQty = Math.min(part.boxQty, curQty);
              this.gameState.stock[part.id] = curQty - pickQty;
              this.heldBox = { partId: part.id, qty: pickQty, source: 'rack' };
              if (!this.tutorialDone && this.tutorialStep === 1) {
                this.tutorialStep = 2;
              }
              this.syncCarryVisuals();
              this.refreshShelfSlot(part.id);
              this.save();
              SFX.pickup();
              this.cb.onToast(
                `Rack se ${part.name} (${pickQty} PCS) pick kiya — Store ya TAM 80 Truck par load karein!`
              );
              this.emitSnapshot();
            } else {
              this.cb.onToast(
                `${part.name} rack khali hai! Back Store Room se box la kar set karein.`
              );
              SFX.error();
            }
          }
        },
      } satisfies InteractableEntry;
      this.interactables.push(hit);
      this.refreshShelfSlot(part.id);
    });
  }

  private setupStoreRoomRacks(): void {
    const racks = this.purzaWorld.storeRacks || [];
    if (racks.length === 0) return;

    PARTS_CATALOG.forEach((part, idx) => {
      const rackIdx = Math.floor(idx / 4) % racks.length;
      const inRackIdx = idx % 4;
      const tier = Math.floor(inRackIdx / 2); // 0 bottom, 1 middle
      const col = inRackIdx % 2; // 0 left, 1 right
      const rack = racks[rackIdx];

      const worldX = rack.x + rack.slotsX[col];
      const worldY = rack.tiers[tier];
      const worldZ = rack.z + 0.08;

      const slotGroup = new THREE.Group();
      slotGroup.position.set(worldX, worldY, worldZ);
      this.scene.add(slotGroup);

      const boxesGroup = new THREE.Group();
      slotGroup.add(boxesGroup);

      const canvas = document.createElement('canvas');
      canvas.width = 256;
      canvas.height = 64;
      const tex = new THREE.CanvasTexture(canvas);
      tex.colorSpace = THREE.SRGBColorSpace;
      const tag = { canvas, ctx: canvas.getContext('2d')!, tex };

      const tagMesh = new THREE.Mesh(
        new THREE.PlaneGeometry(0.95, 0.22),
        new THREE.MeshBasicMaterial({ map: tag.tex })
      );
      tagMesh.position.set(0, -0.02, 0.56);
      slotGroup.add(tagMesh);

      const hlMesh = new THREE.Mesh(new THREE.BoxGeometry(1.15, 0.96, 0.98), this.mats.highlightGlow);
      hlMesh.position.set(0, 0.48, 0.05);
      hlMesh.visible = false;
      slotGroup.add(hlMesh);

      const hit = new THREE.Mesh(
        new THREE.BoxGeometry(1.38, 1.04, 1.15),
        new THREE.MeshBasicMaterial({ visible: false })
      );
      hit.position.set(0, 0.48, 0.14);
      slotGroup.add(hit);

      this.storeRackSlots[part.id] = {
        partId: part.id,
        worldPos: new THREE.Vector3(worldX, worldY, worldZ),
        standPos: new THREE.Vector3(worldX, 0, rack.z + 1.55),
        boxesGroup,
        tag,
        hlMesh,
      };

      hit.userData.interact = {
        getLabel: () => {
          const boxes = this.gameState.storeStock?.[part.id] || 0;
          if (this.heldBox && this.heldBox.partId === part.id) {
            return `Store Rack Par Set Karein (${part.name} • ${this.heldBox.qty} PCS)`;
          }
          if (!this.heldBox && boxes > 0) {
            return `Store Box Uthayein (${part.name} • ${part.boxQty} PCS) [${boxes} Boxes]`;
          }
          return `Store Rack: ${part.name} (0 Boxes • PC/Phone se Order Karein)`;
        },
        onUse: () => {
          if (this.heldBox) {
            if (this.heldBox.partId === part.id) {
              if (!this.gameState.storeStock) this.gameState.storeStock = {};
              this.gameState.storeStock[part.id] = (this.gameState.storeStock[part.id] || 0) + 1;
              this.heldBox = null;
              this.syncCarryVisuals();
              this.refreshStoreRackSlot(part.id);
              this.save();
              SFX.place();
              this.cb.onToast(`${part.name} box Store Room rack par set ho gaya!`);
              this.emitSnapshot();
            } else {
              this.cb.onToast(
                `Yeh ${PARTS_BY_ID[this.heldBox.partId]?.name || 'part'} box hai — iske matching green rack par rakhein!`
              );
              SFX.error();
            }
            return;
          }

          const boxes = this.gameState.storeStock?.[part.id] || 0;
          if (boxes <= 0) {
            this.cb.onToast(`${part.name} Store Room mein khatam hai — Phone Store se order karein!`);
            SFX.error();
            return;
          }
          this.gameState.storeStock[part.id] = boxes - 1;
          this.heldBox = { partId: part.id, qty: part.boxQty, source: 'store' };
          if (!this.tutorialDone && this.tutorialStep === 1) {
            this.tutorialStep = 2;
          }
          this.syncCarryVisuals();
          this.refreshStoreRackSlot(part.id);
          this.save();
          SFX.pickup();
          this.cb.onToast(
            `Store se ${part.name} (${part.boxQty} PCS) box uthaya — TAM 80 Truck ya Shop Rack par rakhein!`
          );
          this.emitSnapshot();
        },
      } satisfies InteractableEntry;
      this.interactables.push(hit);
      this.refreshStoreRackSlot(part.id);
    });
  }

  private updateStoreSlotTag(partId: string): void {
    const slot = this.storeRackSlots[partId];
    if (!slot) return;
    const part = PARTS_BY_ID[partId];
    const boxes = this.gameState.storeStock?.[partId] || 0;
    const { ctx, canvas, tex } = slot.tag;
    ctx.fillStyle = boxes > 0 ? '#0f172a' : '#7f1d1d';
    ctx.fillRect(0, 0, canvas.width, canvas.height);
    ctx.strokeStyle = boxes > 0 ? '#38bdf8' : '#fca5a5';
    ctx.lineWidth = 4;
    ctx.strokeRect(2, 2, canvas.width - 4, canvas.height - 4);
    ctx.fillStyle = '#ffffff';
    ctx.font = '800 19px system-ui, sans-serif';
    ctx.fillText(part.name, 10, 24);
    ctx.fillStyle = boxes > 0 ? '#fbbf24' : '#fecaca';
    ctx.font = '700 17px system-ui, sans-serif';
    ctx.fillText(`${boxes} BOXES  •  ${part.boxQty} PCS/BOX`, 10, 50);
    tex.needsUpdate = true;
  }

  private refreshStoreRackSlot(partId: string): void {
    const slot = this.storeRackSlots[partId];
    if (!slot) return;
    const part = PARTS_BY_ID[partId];
    if (!part) return;
    while (slot.boxesGroup.children.length > 0) {
      slot.boxesGroup.remove(slot.boxesGroup.children[0]);
    }

    const boxes = Math.min(3, Math.max(0, this.gameState.storeStock?.[partId] || 0));
    const stickerTex = getLabeledBoxStickerTexture(part.id, part.name, part.boxQty, this.maxAniso);
    const stickerMat = new THREE.MeshBasicMaterial({ map: stickerTex });
    const strapMat = new THREE.MeshStandardMaterial({ color: 0xf59e0b, roughness: 0.45 });

    // Arrange boxes neatly side-by-side then stacked up to 3 visible boxes per Store Rack slot
    const offsets: Array<[number, number, number]> = [
      [-0.36, 0.21, 0.08],
      [0.36, 0.21, 0.08],
      [0.0, 0.63, 0.06],
    ];
    for (let i = 0; i < boxes; i++) {
      const [ox, oy, oz] = offsets[i];
      const bg = new THREE.Group();
      bg.position.set(ox, oy, oz);

      const boxMesh = new THREE.Mesh(new THREE.BoxGeometry(0.62, 0.4, 0.56), this.mats.cardboard);
      boxMesh.castShadow = true;
      boxMesh.receiveShadow = true;
      bg.add(boxMesh);

      const strap = new THREE.Mesh(new THREE.BoxGeometry(0.08, 0.412, 0.575), strapMat);
      bg.add(strap);

      const frontLbl = new THREE.Mesh(new THREE.PlaneGeometry(0.56, 0.28), stickerMat);
      frontLbl.position.set(0, 0, 0.283);
      bg.add(frontLbl);

      const topLbl = new THREE.Mesh(new THREE.PlaneGeometry(0.54, 0.27), stickerMat);
      topLbl.position.set(0, 0.203, 0);
      topLbl.rotation.x = -Math.PI / 2;
      bg.add(topLbl);

      slot.boxesGroup.add(bg);
    }
    this.updateStoreSlotTag(partId);
  }

  private updateSlotTag(partId: string): void {
    const slot = this.shelfSlots[partId];
    if (!slot) return;
    const part = PARTS_BY_ID[partId];
    const qty = this.gameState.stock[partId] || 0;
    const price = this.gameState.prices[partId] || part.sell;
    const { ctx, canvas, tex } = slot.tag;
    ctx.fillStyle = qty > 0 ? '#0f172a' : '#7f1d1d';
    ctx.fillRect(0, 0, canvas.width, canvas.height);
    ctx.strokeStyle = qty > 0 ? '#fbbf24' : '#fca5a5';
    ctx.lineWidth = 4;
    ctx.strokeRect(2, 2, canvas.width - 4, canvas.height - 4);
    ctx.fillStyle = '#ffffff';
    ctx.font = '800 20px system-ui, sans-serif';
    ctx.fillText(part.name, 10, 25);
    ctx.fillStyle = qty > 0 ? '#34d399' : '#fecaca';
    ctx.font = '700 18px system-ui, sans-serif';
    ctx.fillText(`Rs.${price}  •  Qty:${qty}`, 10, 52);
    tex.needsUpdate = true;
  }

  private refreshShelfSlot(partId: string): void {
    const slot = this.shelfSlots[partId];
    if (!slot) return;
    while (slot.itemsGroup.children.length > 0) {
      slot.itemsGroup.remove(slot.itemsGroup.children[0]);
    }
    const qty = this.gameState.stock[partId] || 0;
    const visibleCount = Math.min(qty, 4);
    const faceYaw = slot.side > 0 ? Math.PI / 2 : -Math.PI / 2;
    for (let i = 0; i < visibleCount; i++) {
      const m = this.getPartModel(partId);
      m.position.set(0, 0, (i - (visibleCount - 1) / 2) * 0.45);
      m.rotation.y = faceYaw;
      slot.itemsGroup.add(m);
    }
    this.updateSlotTag(partId);
  }

  private syncCarryVisuals(): void {
    Object.values(this.shelfSlots).forEach((s) => {
      s.hlMesh.visible = Boolean(this.heldBox && this.heldBox.partId === s.partId);
    });
    Object.values(this.storeRackSlots).forEach((sr) => {
      sr.hlMesh.visible = Boolean(this.heldBox && this.heldBox.partId === sr.partId);
    });
    if (this.heldBox) {
      const partName = PARTS_BY_ID[this.heldBox.partId]?.name || this.heldBox.partId;
      this.fpsHandRig.updateHeldBoxLabel(this.heldBox.partId, partName, this.heldBox.qty);
    }
  }

  private spawnDroppedBox(partId: string, qty: number, x: number, z: number): void {
    const part = PARTS_BY_ID[partId];
    if (!part) return;
    const g = new THREE.Group();
    g.position.set(x, 0.03, z);
    const boxMesh = new THREE.Mesh(new THREE.BoxGeometry(0.46, 0.34, 0.46), this.mats.cardboard);
    boxMesh.position.y = 0.17;
    boxMesh.castShadow = true;
    boxMesh.receiveShadow = true;
    g.add(boxMesh);

    const lblTex = getLabeledBoxStickerTexture(part.id, part.name, qty, this.maxAniso);
    const lblMat = new THREE.MeshBasicMaterial({ map: lblTex });
    const topLbl = new THREE.Mesh(new THREE.PlaneGeometry(0.4, 0.2), lblMat);
    topLbl.position.set(0, 0.344, 0);
    topLbl.rotation.x = -Math.PI / 2;
    g.add(topLbl);

    const frontLbl = new THREE.Mesh(new THREE.PlaneGeometry(0.38, 0.19), lblMat);
    frontLbl.position.set(0, 0.17, 0.233);
    g.add(frontLbl);

    this.scene.add(g);
    this.requestShadowUpdate();
    const rec: WorldBox = { partId, qty, group: g, mesh: boxMesh };
    this.worldBoxes.push(rec);

    boxMesh.userData.interact = {
      getLabel: () => `Box Uthayein (${part.name} • ${qty} PCS)`,
      onUse: () => {
        if (this.heldBox) {
          this.cb.onToast('Pehle haath wala box rack ya truck par rakhein!');
          SFX.error();
          return;
        }
        this.heldBox = { partId, qty, source: 'drop' };
        this.scene.remove(g);
        this.requestShadowUpdate();
        const idx = this.worldBoxes.indexOf(rec);
        if (idx >= 0) this.worldBoxes.splice(idx, 1);
        const iIdx = this.interactables.indexOf(boxMesh);
        if (iIdx >= 0) this.interactables.splice(iIdx, 1);
        this.syncCarryVisuals();
        SFX.pickup();
        this.cb.onToast(`${part.name} (${qty} PCS) utha liya — Shelf, Store ya TAM 80 Truck par rakhein!`);
        this.emitSnapshot();
      },
    } satisfies InteractableEntry;
    this.interactables.push(boxMesh);
  }

  // =========================================================
  // 3D DELIVERY TRUCK (ONLY TAM 80 MODEL) + LIVE ORDERS + CARGO
  // =========================================================
  private decorateIconicTam80Truck(truckRoot: THREE.Group): void {
    const tb = new THREE.Box3().setFromObject(truckRoot);
    if (tb.isEmpty()) return;
    const minX = tb.min.x;
    const maxX = tb.max.x;
    const maxY = tb.max.y;
    const minZ = tb.min.z;
    const maxZ = tb.max.z;
    const cx = (minX + maxX) * 0.5;
    const width = maxX - minX;

    // 1. Iconic Roof Amber Beacon Lightbar
    const barBase = new THREE.Mesh(
      new THREE.BoxGeometry(0.86, 0.06, 0.22),
      new THREE.MeshStandardMaterial({ color: 0x0f172a, roughness: 0.35, metalness: 0.7 })
    );
    barBase.position.set(cx, maxY + 0.03, maxZ - 1.32);
    truckRoot.add(barBase);

    const amberBeacon = new THREE.Mesh(
      new THREE.BoxGeometry(0.74, 0.08, 0.16),
      new THREE.MeshStandardMaterial({
        color: 0xf59e0b,
        emissive: 0xf59e0b,
        emissiveIntensity: 1.5,
        roughness: 0.2,
      })
    );
    amberBeacon.position.set(cx, maxY + 0.08, maxZ - 1.32);
    truckRoot.add(amberBeacon);

    // 2. Crisp "PURZA EXPRESS • TAM 80" Enamel Door Signage (Left & Right Cab Doors)
    const doorSignTex = makeCanvasTex(
      384,
      128,
      (ctx, w, h) => {
        ctx.fillStyle = '#0f172a';
        ctx.fillRect(0, 0, w, h);
        ctx.fillStyle = '#f59e0b';
        ctx.fillRect(0, 0, w, 14);
        ctx.fillRect(0, h - 14, w, 14);
        ctx.fillStyle = '#ffffff';
        ctx.textAlign = 'center';
        ctx.font = '900 34px system-ui, sans-serif';
        ctx.fillText('PURZA EXPRESS', w / 2, 56);
        ctx.fillStyle = '#fbbf24';
        ctx.font = '800 22px system-ui, sans-serif';
        ctx.fillText('TAM-80 CARGO FLEET', w / 2, 94);
      },
      this.maxAniso
    );
    const doorSignMat = new THREE.MeshBasicMaterial({ map: doorSignTex });
    for (const side of [-1, 1]) {
      const plate = new THREE.Mesh(new THREE.PlaneGeometry(0.92, 0.3), doorSignMat);
      plate.position.set(side * (width * 0.495), maxY * 0.46, maxZ - 1.25);
      plate.rotation.y = side > 0 ? Math.PI / 2 : -Math.PI / 2;
      truckRoot.add(plate);
    }

    // 3. Front & Rear Pakistani Commercial License Plates ("PK • TAM-80")
    const plateTex = makeCanvasTex(
      256,
      80,
      (ctx, w, h) => {
        ctx.fillStyle = '#f8fafc';
        ctx.fillRect(0, 0, w, h);
        ctx.fillStyle = '#047857';
        ctx.fillRect(0, 0, 44, h);
        ctx.fillStyle = '#ffffff';
        ctx.font = '900 20px system-ui, sans-serif';
        ctx.fillText('PK', 9, 47);
        ctx.fillStyle = '#0f172a';
        ctx.font = '900 32px monospace';
        ctx.fillText('TAM-80', 62, 50);
      },
      this.maxAniso
    );
    const plateMat = new THREE.MeshBasicMaterial({ map: plateTex });
    const frontPlate = new THREE.Mesh(new THREE.PlaneGeometry(0.46, 0.14), plateMat);
    frontPlate.position.set(cx, 0.56, maxZ + 0.02);
    truckRoot.add(frontPlate);

    const rearPlate = new THREE.Mesh(new THREE.PlaneGeometry(0.46, 0.14), plateMat);
    rearPlate.position.set(cx, 0.54, minZ - 0.02);
    rearPlate.rotation.y = Math.PI;
    truckRoot.add(rearPlate);

    // 4. Glowing LED Headlights & Red Taillights + Side Amber Marker Strips
    const headMat = new THREE.MeshBasicMaterial({ color: 0xfef9c3 });
    const tailMat = new THREE.MeshBasicMaterial({ color: 0xef4444 });
    const sideMat = new THREE.MeshBasicMaterial({ color: 0xf59e0b });
    for (const sx of [-1, 1]) {
      const hl = new THREE.Mesh(new THREE.BoxGeometry(0.24, 0.13, 0.05), headMat);
      hl.position.set(cx + sx * (width * 0.36), 0.78, maxZ - 0.02);
      truckRoot.add(hl);

      const tl = new THREE.Mesh(new THREE.BoxGeometry(0.26, 0.12, 0.05), tailMat);
      tl.position.set(cx + sx * (width * 0.38), 0.72, minZ + 0.01);
      truckRoot.add(tl);

      const sm = new THREE.Mesh(new THREE.BoxGeometry(0.04, 0.07, 0.24), sideMat);
      sm.position.set(cx + sx * (width * 0.49), 0.88, -1.6);
      truckRoot.add(sm);
    }
  }

  private async loadDefaultDeliveryTruckModel(): Promise<void> {
    try {
      const res = await fetch('/assets/aistudio/tam80FlatbedModel_ef1eb0d0.js');
      if (!res.ok) throw new Error(`HTTP ${res.status} while loading TAM 80 Flatbed`);
      const text = await res.text();
      if (this.disposed) return;

      const dataIdx = text.indexOf('DATA');
      if (dataIdx < 0) throw new Error('TAM 80 Flatbed GLB DATA payload not found');
      const eqIdx = text.indexOf('=', dataIdx);
      if (eqIdx < 0) throw new Error('TAM 80 Flatbed DATA assignment not found');
      let qStart = eqIdx + 1;
      while (qStart < text.length && /\s/.test(text[qStart])) qStart++;
      const quote = text[qStart];
      if (quote !== '"' && quote !== "'") throw new Error('TAM 80 Flatbed DATA quote delimiter not found');
      const b64Start = qStart + 1;
      const b64End = text.indexOf(quote, b64Start);
      if (b64End < 0) throw new Error('TAM 80 Flatbed DATA payload unterminated');

      const binStr = atob(text.slice(b64Start, b64End));
      const bytes = new Uint8Array(binStr.length);
      for (let i = 0; i < binStr.length; i++) bytes[i] = binStr.charCodeAt(i);

      let arrayBuf: ArrayBuffer;
      if (bytes[0] === 0x1f && bytes[1] === 0x8b && typeof DecompressionStream !== 'undefined') {
        const stream = new Blob([bytes]).stream().pipeThrough(new DecompressionStream('gzip'));
        arrayBuf = await new Response(stream).arrayBuffer();
      } else {
        arrayBuf = bytes.buffer;
      }

      const gltf = await new GLTFLoader().parseAsync(arrayBuf, '');
      if (this.disposed) return;

      const proto = gltf.scene;
      // Remove duplicate lower-LOD wheel meshes before bounds/pivoting so tyres never double-render
      const lodNodes: THREE.Object3D[] = [];
      proto.traverse((obj) => {
        if (/_lod/i.test(obj.name)) lodNodes.push(obj);
      });
      for (const ln of lodNodes) ln.parent?.remove(ln);

      proto.updateMatrixWorld(true);
      const rawBox = new THREE.Box3().setFromObject(proto);
      const rawDim = rawBox.getSize(new THREE.Vector3());
      const rawC = rawBox.getCenter(new THREE.Vector3());
      const targetLen = 6.25;
      const refLen = Math.max(rawDim.z, rawDim.x) || 1;
      const s = targetLen / refLen;

      const truckRoot = new THREE.Group();
      truckRoot.name = 'tam80_flatbed';
      proto.scale.setScalar(s);
      proto.position.set(-rawC.x * s, -rawBox.min.y * s, -rawC.z * s);
      truckRoot.add(proto);
      truckRoot.updateMatrixWorld(true);

      // Compute exact flatbed wooden floor surface bounds so cargo crates rest flush on the bed
      let bedMesh: THREE.Object3D | null = null;
      proto.traverse((obj) => {
        if (!bedMesh && /PickupBedBlueWood/i.test(obj.name)) bedMesh = obj;
      });
      if (bedMesh) {
        const bedBox = new THREE.Box3().setFromObject(bedMesh);
        if (!bedBox.isEmpty()) {
          this.truckBedLayout = {
            x: (bedBox.min.x + bedBox.max.x) * 0.5,
            y: bedBox.min.y + (bedBox.max.y - bedBox.min.y) * 0.44,
            z: (bedBox.min.z + bedBox.max.z) * 0.5,
          };
        }
      }

      truckRoot.traverse((obj) => {
        const m = obj as THREE.Mesh;
        if (!m.isMesh) return;
        m.castShadow = true;
        m.receiveShadow = true;
        const mats = Array.isArray(m.material) ? m.material : [m.material];
        for (const mat of mats) {
          if (!mat) continue;
          const std = mat as THREE.MeshStandardMaterial;
          if ('envMap' in std) {
            std.envMap = this.scene.environment;
            std.envMapIntensity =
              /TireRubber|BlackRubber/i.test(std.name)
                ? 0.16
                : /BluePaint|GenericMetal/i.test(std.name)
                  ? 1.15
                  : 0.48;
          }
          if (/TireRubber/i.test(std.name)) {
            std.color.setHex(0x16181c);
            std.roughness = 0.92;
            std.metalness = 0.0;
          }
        }
      });

      this.decorateIconicTam80Truck(truckRoot);
      this.defaultTruckTemplate = truckRoot;
      if (!this.customCharGLBs.has('delivery_truck')) {
        this.refreshDeliveryTruckInWorld();
      }
      this.requestShadowUpdate();
    } catch (err) {
      console.error('TAM 80 Flatbed truck load failed:', err);
    }
  }

  private buildTruckCargoStack(): THREE.Group {
    const rack = new THREE.Group();
    rack.name = 'tam80_cargo_rack';
    this.truckCargoCrates = [];
    this.truckCargoStickerMats = [];

    const crateMat = new THREE.MeshStandardMaterial({
      color: 0xc28a52,
      roughness: 0.86,
      metalness: 0.02,
      envMap: this.scene.environment,
      envMapIntensity: 0.18,
    });
    const crateAltMat = new THREE.MeshStandardMaterial({
      color: 0xab743e,
      roughness: 0.88,
      metalness: 0.02,
      envMap: this.scene.environment,
      envMapIntensity: 0.18,
    });
    const strapMat = new THREE.MeshStandardMaterial({
      color: 0xf59e0b,
      roughness: 0.42,
      metalness: 0.08,
    });
    const palletMat = new THREE.MeshStandardMaterial({ color: 0x7c532d, roughness: 0.9 });

    // Wooden pallet runner beneath boxes
    for (const px of [-0.46, 0, 0.46]) {
      const plank = new THREE.Mesh(new THREE.BoxGeometry(0.16, 0.05, 3.05), palletMat);
      plank.position.set(px, 0.025, 0);
      plank.castShadow = true;
      plank.receiveShadow = true;
      rack.add(plank);
    }

    const slots: Array<[number, number, number, number]> = [
      [-0.44, 0.31, 0.92, 0.03],
      [0.44, 0.31, 0.92, -0.02],
      [-0.44, 0.31, 0.02, -0.01],
      [0.44, 0.31, 0.02, 0.02],
      [-0.44, 0.31, -0.88, 0.02],
      [0.44, 0.31, -0.88, -0.03],
      [-0.36, 0.83, 0.44, 0.04],
      [0.36, 0.83, -0.34, -0.03],
    ];

    slots.forEach(([sx, sy, sz, rotY], idx) => {
      const boxGrp = new THREE.Group();
      boxGrp.position.set(sx, sy, sz);
      boxGrp.rotation.y = rotY;

      const body = new THREE.Mesh(
        new THREE.BoxGeometry(0.74, 0.52, 0.8),
        idx % 2 === 0 ? crateMat : crateAltMat
      );
      body.castShadow = true;
      body.receiveShadow = true;
      boxGrp.add(body);

      const strap = new THREE.Mesh(new THREE.BoxGeometry(0.11, 0.535, 0.815), strapMat);
      boxGrp.add(strap);

      const stickerMat = new THREE.MeshBasicMaterial({ color: 0xffffff });
      this.truckCargoStickerMats.push(stickerMat);

      const sideStickerL = new THREE.Mesh(new THREE.PlaneGeometry(0.64, 0.32), stickerMat);
      sideStickerL.position.set(-0.373, 0.02, 0);
      sideStickerL.rotation.y = -Math.PI / 2;
      boxGrp.add(sideStickerL);

      const sideStickerR = new THREE.Mesh(new THREE.PlaneGeometry(0.64, 0.32), stickerMat);
      sideStickerR.position.set(0.373, 0.02, 0);
      sideStickerR.rotation.y = Math.PI / 2;
      boxGrp.add(sideStickerR);

      const topSticker = new THREE.Mesh(new THREE.PlaneGeometry(0.58, 0.29), stickerMat);
      topSticker.position.set(0, 0.264, 0);
      topSticker.rotation.x = -Math.PI / 2;
      boxGrp.add(topSticker);

      rack.add(boxGrp);
      this.truckCargoCrates.push(boxGrp);
    });

    const { x, y, z } = this.truckBedLayout;
    rack.position.set(x, y, z);
    return rack;
  }

  private syncTruckCargoCrates(): void {
    if (!this.truckCargoGroup) return;
    let visibleCount = 0;
    if (this.truckAnim.active) {
      visibleCount = this.truckAnim.phase === 'dispatch' ? this.truckAnim.loadedBoxes : 0;
    } else {
      visibleCount = Math.min(this.truckCargoCrates.length, this.truckLoadedBoxes.length);
    }
    this.truckCargoGroup.visible = visibleCount > 0;
    for (let i = 0; i < this.truckCargoCrates.length; i++) {
      const isVis = i < visibleCount;
      this.truckCargoCrates[i].visible = isVis;
      if (isVis && this.truckCargoStickerMats[i]) {
        const cargo = this.truckLoadedBoxes[i] || {
          partId: PARTS_CATALOG[i % PARTS_CATALOG.length].id,
          partName: PARTS_CATALOG[i % PARTS_CATALOG.length].name,
          qty: PARTS_CATALOG[i % PARTS_CATALOG.length].boxQty,
        };
        const tex = getLabeledBoxStickerTexture(cargo.partId, cargo.partName, cargo.qty, this.maxAniso);
        if (this.truckCargoStickerMats[i].map !== tex) {
          this.truckCargoStickerMats[i].map = tex;
          this.truckCargoStickerMats[i].needsUpdate = true;
        }
      }
    }
  }

  private refreshDeliveryTruckInWorld(): void {
    const keepHitbox = this.deliveryTruckGroup.children.find((c) => Boolean(c.userData?.interact));
    while (this.deliveryTruckGroup.children.length > 0) {
      this.deliveryTruckGroup.remove(this.deliveryTruckGroup.children[0]);
    }
    this.truckWheels.length = 0;

    const customEntry = this.customCharGLBs.get('delivery_truck');
    const sourceRoot = customEntry?.scene || this.defaultTruckTemplate;

    if (!sourceRoot) {
      // Never construct a fake local blocky placeholder — wait until tam80FlatbedModel parses
      this.deliveryTruckGroup.visible = false;
      if (keepHitbox) this.deliveryTruckGroup.add(keepHitbox);
      return;
    }

    this.deliveryTruckGroup.visible = true;
    const localContainer = new THREE.Group();
    localContainer.name = 'truck_local_assembly';
    const cloneRoot = SkeletonUtils.clone(sourceRoot) as THREE.Group;
    localContainer.add(cloneRoot);
    localContainer.updateMatrixWorld(true);

    // Re-parent each wheel around its exact local-origin bounding-box axle center
    const wheelNodes: THREE.Object3D[] = [];
    const collectWheels = (node: THREE.Object3D) => {
      for (let i = 0; i < node.children.length; i++) {
        const ch = node.children[i];
        if (/_lod/i.test(ch.name)) continue;
        if (/wheel|tyre|tire/i.test(ch.name)) {
          wheelNodes.push(ch);
        } else {
          collectWheels(ch);
        }
      }
    };
    collectWheels(cloneRoot);

    for (const wObj of wheelNodes) {
      const wb = new THREE.Box3().setFromObject(wObj);
      if (wb.isEmpty()) continue;
      const wc = wb.getCenter(new THREE.Vector3());
      const radius = Math.max((wb.max.y - wb.min.y) * 0.5, 0.34);
      const pivot = new THREE.Group();
      pivot.name = `${wObj.name}_pivot`;
      pivot.position.copy(wc);
      localContainer.add(pivot);
      pivot.attach(wObj);
      this.truckWheels.push({ pivot, radius });
    }
    this.deliveryTruckGroup.add(localContainer);

    this.truckCargoGroup = this.buildTruckCargoStack();
    this.deliveryTruckGroup.add(this.truckCargoGroup);
    if (keepHitbox) this.deliveryTruckGroup.add(keepHitbox);
    this.syncTruckCargoCrates();
  }

  private getCurrentTruckDestinationLabel(): string {
    if (!this.truckAnim.active) return 'Purza Mart Loading Dock';
    const wp = this.truckRoutePoints[this.truckAnim.waypointIdx];
    return wp ? wp.label : 'Purza Mart Dock';
  }

  private getTruckRemainingEtaSec(): number {
    if (!this.truckAnim.active) return 0;
    let remDist = 0;
    let px = this.deliveryTruckGroup.position.x;
    let pz = this.deliveryTruckGroup.position.z;
    for (let i = this.truckAnim.waypointIdx; i < this.truckRoutePoints.length; i++) {
      const wp = this.truckRoutePoints[i];
      remDist += Math.hypot(wp.x - px, wp.z - pz);
      px = wp.x;
      pz = wp.z;
    }
    return Math.max(1, Math.round(remDist / 23.5));
  }

  private updateDeliveries(dt: number): void {
    let wholesaleChanged = false;
    for (let i = this.wholesaleOrders.length - 1; i >= 0; i--) {
      const ord = this.wholesaleOrders[i];
      ord.eta -= dt;
      if (ord.eta <= 0) {
        let bxOffset = 0;
        ord.items.forEach((it) => {
          const part = PARTS_BY_ID[it.partId];
          if (!part) return;
          for (let q = 0; q < it.qty; q++) {
            const bx = this.delivBayX - 1.3 + (bxOffset % 4) * 0.72;
            const bz = this.delivBayZ + 0.6 + Math.floor(bxOffset / 4) * 0.72;
            this.spawnDroppedBox(it.partId, part.boxQty, bx, bz);
            bxOffset++;
          }
        });
        this.wholesaleOrders.splice(i, 1);
        SFX.horn();
        this.cb.onToast(`Rider ${ord.id} darwaze par boxes rakh kar chala gaya!`);
        this.updateMonitorScreens();
        wholesaleChanged = true;
      }
    }

    if (this.truckAnim.active) {
      this.truckAnim.timer += dt;

      if (this.truckAnim.pauseTimer > 0) {
        this.truckAnim.pauseTimer -= dt;
        this.truckAnim.currentSpeed = THREE.MathUtils.damp(this.truckAnim.currentSpeed, 0, 10, dt);
        if (this.truckAnim.pauseTimer <= 0) {
          this.truckAnim.pauseTimer = 0;
          const finishedWp = this.truckRoutePoints[this.truckAnim.waypointIdx];
          if (finishedWp?.stopIdx !== undefined) {
            const stopIdx = finishedWp.stopIdx;
            this.truckAnim.deliveredStops = Math.max(this.truckAnim.deliveredStops, stopIdx + 1);
            // Unload cargo crates visibly at each stop
            const remainingFrac = Math.max(0, 1 - (stopIdx + 1) / this.truckDropStops.length);
            const startBoxes = Math.min(8, Math.max(1, this.truckAnim.targetOrders.length));
            this.truckAnim.loadedBoxes = Math.round(startBoxes * remainingFrac);

            if (stopIdx === this.truckDropStops.length - 1) {
              this.truckAnim.loadedBoxes = 0;
              this.truckAnim.phase = 'return';
              let earnings = 0;
              this.truckAnim.targetOrders.forEach((ord) => {
                earnings += ord.total;
                this.gameState.todayCustomers++;
                this.gameState.xp += ord.items.length * 20;
              });
              this.truckAnim.earnedSoFar = earnings;
              this.gameState.cash += earnings;
              this.gameState.todaySales += earnings;
              this.gameState.todayProfit += earnings * 0.35;
              this.gameState.rating = Math.min(5.0, this.gameState.rating + 0.15);
              this.gameState.level = 1 + Math.floor(this.gameState.xp / 200);
              SFX.cash();
              this.cb.onToast(
                `Tamam ${this.truckAnim.targetOrders.length} boxes deliver ho gaye! ${fmtPKR(earnings)} jama ho gaya, Truck wapas aa raha hai!`
              );
              this.save();
              this.updateMonitorScreens();
              wholesaleChanged = true;
            } else {
              SFX.beep();
              this.cb.onToast(`Delivery Stop ${stopIdx + 1}/4: ${finishedWp.label} drop-off complete!`);
            }
            this.syncTruckCargoCrates();
          }
          this.truckAnim.waypointIdx++;
        }
      } else if (this.truckAnim.waypointIdx < this.truckRoutePoints.length) {
        const wp = this.truckRoutePoints[this.truckAnim.waypointIdx];
        const dx = wp.x - this.deliveryTruckGroup.position.x;
        const dz = wp.z - this.deliveryTruckGroup.position.z;
        const dist = Math.hypot(dx, dz);
        const reachEps = wp.reverse ? 0.18 : 1.1;

        if (dist <= reachEps) {
          if (wp.reverse) {
            this.deliveryTruckGroup.position.set(14.5, 0, 30.5);
            this.deliveryTruckGroup.rotation.y = 0;
            this.truckAnim.active = false;
            this.truckAnim.phase = 'idle';
            this.truckAnim.currentSpeed = 0;
            this.truckAnim.waypointIdx = 0;
            this.truckAnim.loadedBoxes = Math.min(8, this.truckLoadedBoxes.length);
            this.syncTruckCargoCrates();
            SFX.horn();
            this.cb.onToast('TAM 80 Flatbed wapas Loading Dock par park ho gaya!');
            wholesaleChanged = true;
          } else if (wp.stopIdx !== undefined) {
            this.deliveryTruckGroup.position.x = wp.x;
            this.deliveryTruckGroup.position.z = wp.z;
            this.truckAnim.pauseTimer = 0.9;
            wholesaleChanged = true;
          } else {
            this.truckAnim.waypointIdx++;
          }
        } else {
          // Slow down neatly before tight corners & drop-off stops
          const cornerBrake = dist < 7 ? THREE.MathUtils.lerp(0.35, 1, dist / 7) : 1;
          const desiredSpeed = wp.maxSpeed * cornerBrake;
          this.truckAnim.currentSpeed = THREE.MathUtils.damp(
            this.truckAnim.currentSpeed,
            desiredSpeed,
            4.5,
            dt
          );
          const step = Math.min(dist, this.truckAnim.currentSpeed * dt);
          this.deliveryTruckGroup.position.x += (dx / dist) * step;
          this.deliveryTruckGroup.position.z += (dz / dist) * step;

          const targetYaw = wp.reverse ? 0 : Math.atan2(dx, dz);
          const curYaw = this.deliveryTruckGroup.rotation.y;
          const yawDiff = Math.atan2(Math.sin(targetYaw - curYaw), Math.cos(targetYaw - curYaw));
          this.deliveryTruckGroup.rotation.y = curYaw + yawDiff * Math.min(1, dt * 6.5);

          // Spin tyres accurately proportional to road travel (forward vs reverse)
          const wheelSign = wp.reverse ? -1 : 1;
          const travelDist = step * wheelSign;
          for (const w of this.truckWheels) {
            w.pivot.rotation.x += travelDist / Math.max(0.28, w.radius);
          }
        }
      }
    }

    if (this.wholesaleOrders.length > 0) {
      this.wholesaleEmitAccum += dt;
      if (this.wholesaleEmitAccum >= 0.45) {
        this.wholesaleEmitAccum = 0;
        wholesaleChanged = true;
      }
    }
    if (this.phoneOpen || this.truckAnim.active) {
      this.mapTelemetryAccum += dt;
      if (this.mapTelemetryAccum >= 0.14) {
        this.mapTelemetryAccum = 0;
        wholesaleChanged = true;
      }
    }
    if (wholesaleChanged) this.emitSnapshot();
  }

  // =========================================================
  // AUTO CASHIER, WORKER & CUSTOMERS AI
  // =========================================================
  private rebuildCashierNPC(): void {
    this.cashierRig?.animator.dispose();
    while (this.cashierGroup.children.length > 0) {
      this.cashierGroup.remove(this.cashierGroup.children[0]);
    }
    this.cashierRig = this.buildCharacterInstance('char_cashier');
    this.cashierGroup.add(this.cashierRig.root);
  }

  private getWorkerCarryAnchor(rig: CharacterInstance | null): THREE.Object3D | null {
    if (!rig) return null;
    return rig.boxCarryAnchor ? rig.boxCarryAnchor : rig.handHoldAnchor;
  }

  private clearWorkerBoxVisual(rig: CharacterInstance | null): void {
    [rig?.handHoldAnchor, rig?.boxCarryAnchor].forEach((anc) => {
      if (!anc) return;
      while (anc.children.length > 0) anc.remove(anc.children[0]);
    });
  }

  private rebuildWorkerNPC(): void {
    this.workerRig?.animator.dispose();
    while (this.workerGroup.children.length > 0) {
      this.workerGroup.remove(this.workerGroup.children[0]);
    }
    this.workerRig = this.buildCharacterInstance('char_worker');
    this.workerGroup.add(this.workerRig.root);
    if (this.workerState.carriedBox) {
      const anc = this.getWorkerCarryAnchor(this.workerRig);
      const boxM = createCarryBoxModel(
        this.workerState.carriedBox.partId,
        this.workerState.carriedBox.qty,
        this.mats,
        this.maxAniso
      );
      attachHeldObject(anc, boxM, this.workerRig.boxCarryAnchor ? 0.36 : 0.3, 'palm');
    }
  }

  private finalizeCustomerSale(cust: CustomerAgent, byAutoCashier = true): void {
    const total = cust.boughtItems.reduce((s, it) => s + it.price, 0);
    const cost = cust.boughtItems.reduce(
      (s, it) => s + (PARTS_BY_ID[it.partId]?.wholesale || 0),
      0
    );
    this.gameState.cash += total;
    this.gameState.todaySales += total;
    this.gameState.todayProfit += total - cost;
    this.gameState.todayCustomers++;
    this.gameState.rating = Math.min(5.0, this.gameState.rating + 0.08);
    this.gameState.xp += cust.boughtItems.length * 15;
    this.gameState.level = 1 + Math.floor(this.gameState.xp / 200);
    SFX.cash();

    cust.hasVipPacking = true;
    if (cust.rig.handHoldAnchor) {
      const vipBag = createVIPPackingModel(this.mats);
      attachHeldObject(cust.rig.handHoldAnchor, vipBag, 0.33, 'handle');
    }

    this.cb.onToast(
      byAutoCashier
        ? `Cashier: Customer #${cust.id} se ${fmtPKR(total)} wasool — VIP Packing mein rawana!`
        : `Sale Complete! +${fmtPKR(total)} (VIP Packing di gayi!)`
    );
    this.sendCustomerLeave(cust, null);
    this.updateMonitorScreens();
    this.save();
    this.emitSnapshot();
  }

  private updateCashier(dt: number): void {
    this.cashierGroup.visible = this.gameState.autoCashier;
    this.compactBillingQueue();
    if (!this.gameState.autoCashier) {
      this.cashierState.busy = false;
      this.cashierState.targetCust = null;
      return;
    }

    const frontCust = this.billingQueue[0] || null;
    if (!this.cashierState.busy) {
      if (frontCust && frontCust.state === 'waiting_queue') {
        this.cashierState.busy = true;
        this.cashierState.timer = 1.5;
        this.cashierState.targetCust = frontCust;
        SFX.beep();
      }
    } else {
      if (
        !this.cashierState.targetCust ||
        this.cashierState.targetCust !== frontCust ||
        this.cashierState.targetCust.state !== 'waiting_queue'
      ) {
        this.cashierState.busy = false;
        this.cashierState.targetCust = null;
        return;
      }
      this.cashierState.timer -= dt;
      if (this.cashierState.timer <= 0) {
        const doneCust = this.cashierState.targetCust;
        this.cashierState.busy = false;
        this.cashierState.targetCust = null;
        this.finalizeCustomerSale(doneCust, true);
      }
    }

    this.cashierRig?.animator.update(dt, this.cashierState.busy ? 'cashier_work' : 'idle', 0, false);
  }

  private isPointBlocked(x: number, z: number, radius: number): boolean {
    for (let i = 0; i < this.colliders.length; i++) {
      const c = this.colliders[i];
      if (c.disabled || c.minY > 2.2) continue;
      const cx = Math.max(c.minX, Math.min(x, c.maxX));
      const cz = Math.max(c.minZ, Math.min(z, c.maxZ));
      const dx = x - cx;
      const dz = z - cz;
      if (dx * dx + dz * dz < radius * radius) return true;
    }
    for (let i = 0; i < this.circleColliders.length; i++) {
      const cc = this.circleColliders[i];
      const dx = x - cc.x;
      const dz = z - cc.z;
      const minD = cc.r + radius;
      if (dx * dx + dz * dz < minD * minD) return true;
    }
    return false;
  }

  private hasLineOfSight = (
    ax: number,
    az: number,
    bx: number,
    bz: number,
    radius = 0.36
  ): boolean => {
    const dist = Math.hypot(bx - ax, bz - az);
    const steps = Math.max(2, Math.ceil(dist / 0.45));
    for (let s = 1; s < steps; s++) {
      const t = s / steps;
      const sx = ax + (bx - ax) * t;
      const sz = az + (bz - az) * t;
      if (this.isPointBlocked(sx, sz, radius)) return false;
    }
    return true;
  };

  private buildAgentPath(
    fromPos: THREE.Vector3,
    toPos: THREE.Vector3,
    laneBias = 0,
    corridorPref?: string
  ): THREE.Vector3[] {
    return findWaypointPath(fromPos, toPos, {
      canSee: (ax, az, bx, bz) => this.hasLineOfSight(ax, az, bx, bz, 0.48),
      laneBias,
      corridorPref,
    });
  }

  private steerAndMoveNPC(
    pos: THREE.Vector3,
    target: THREE.Vector3,
    desiredSpeed: number,
    dt: number,
    selfCustIdx: number, // -1 if worker
    avoidSide: 1 | -1,
    inQueue = false
  ): { dirX: number; dirZ: number } {
    let dirX = target.x - pos.x;
    let dirZ = target.z - pos.z;
    const dist = Math.hypot(dirX, dirZ) || 1;
    dirX /= dist;
    dirZ /= dist;

    // 1. Look-ahead solid obstacle probe (BMW i8 turntables, shelves, counters, walls)
    const probeR = 0.42;
    const blockedAhead =
      dist > 0.55 &&
      (this.isPointBlocked(pos.x + dirX * 0.72, pos.z + dirZ * 0.72, probeR) ||
        (dist > 1.25 && this.isPointBlocked(pos.x + dirX * 1.25, pos.z + dirZ * 1.25, probeR)));

    if (blockedAhead) {
      const baseAng = Math.atan2(dirZ, dirX);
      const offsets = [
        0.52 * avoidSide,
        -0.52 * avoidSide,
        1.0 * avoidSide,
        -1.0 * avoidSide,
        1.48 * avoidSide,
        -1.48 * avoidSide,
      ];
      for (const off of offsets) {
        const candX = Math.cos(baseAng + off);
        const candZ = Math.sin(baseAng + off);
        if (
          !this.isPointBlocked(pos.x + candX * 0.75, pos.z + candZ * 0.75, probeR) &&
          !this.isPointBlocked(pos.x + candX * 1.25, pos.z + candZ * 1.25, probeR)
        ) {
          dirX = candX;
          dirZ = candZ;
          break;
        }
      }
    }

    // 2. Pedestrian awareness: predictive sidestep + strong separation against NPCs, worker & player
    let sepX = 0;
    let sepZ = 0;
    let speedFactor = 1.0;

    const considerPedestrian = (ox: number, oz: number, personalSpace: number, canYield = true) => {
      const dx = pos.x - ox;
      const dz = pos.z - oz;
      const d2 = dx * dx + dz * dz;
      if (d2 < 0.0001 || d2 > 3.24) return; // > 1.8m ignore
      const d = Math.sqrt(d2);
      const invX = dx / d;
      const invZ = dz / d;

      // Check if the other person is roughly in front along our heading
      const forwardProj = (-dx * dirX + -dz * dirZ);
      if (forwardProj > 0.05 && d < 1.75) {
        // Lateral distance from our walking ray
        const lat = Math.abs(-dx * dirZ + dz * dirX);
        if (lat < 0.85) {
          const urgency = (1.75 - d) / 1.75;
          // Tangential right/left sidestep
          const tangX = -dirZ * avoidSide;
          const tangZ = dirX * avoidSide;
          sepX += tangX * urgency * 2.1;
          sepZ += tangZ * urgency * 2.1;
          if (canYield && d < 1.05 && !inQueue) {
            speedFactor = Math.min(speedFactor, 0.58 + 0.42 * (d / 1.05));
          }
        }
      }

      if (d < personalSpace) {
        const push = (personalSpace - d) / personalSpace;
        sepX += invX * push * 3.2;
        sepZ += invZ * push * 3.2;
      }
    };

    const nearQueueTarget = inQueue && dist < 1.35;
    const minSpace = nearQueueTarget ? 0.50 : inQueue ? 0.64 : 0.92;
    for (let j = 0; j < this.customers.length; j++) {
      if (j === selfCustIdx) continue;
      const otherC = this.customers[j];
      if (nearQueueTarget && otherC.state === 'waiting_queue') {
        considerPedestrian(otherC.pos.x, otherC.pos.z, 0.48, false);
      } else {
        considerPedestrian(otherC.pos.x, otherC.pos.z, minSpace, true);
      }
    }
    if (selfCustIdx !== -1 && this.workerGroup.visible) {
      considerPedestrian(this.workerGroup.position.x, this.workerGroup.position.z, 0.92, true);
    }
    if (this.cashierGroup.visible && !inQueue && pos.x < -13.6) {
      considerPedestrian(this.cashierGroup.position.x, this.cashierGroup.position.z, 0.9, false);
    }
    if (this.gameStarted) {
      considerPedestrian(this.player.pos.x, this.player.pos.z, nearQueueTarget ? 0.68 : 0.96, false);
    }

    let moveX = dirX * desiredSpeed * speedFactor + sepX;
    let moveZ = dirZ * desiredSpeed * speedFactor + sepZ;
    const maxStepSpeed = desiredSpeed * 1.38;
    const curMag = Math.hypot(moveX, moveZ);
    if (curMag > maxStepSpeed) {
      moveX = (moveX / curMag) * maxStepSpeed;
      moveZ = (moveZ / curMag) * maxStepSpeed;
    }

    pos.x += moveX * dt;
    pos.z += moveZ * dt;

    // 3. Hard pedestrian body overlap prevention (never walk through another person)
    const hardRadius = nearQueueTarget ? 0.42 : inQueue ? 0.54 : 0.76;
    for (let j = 0; j < this.customers.length; j++) {
      if (j === selfCustIdx) continue;
      const other = this.customers[j].pos;
      const dx = pos.x - other.x;
      const dz = pos.z - other.z;
      const d = Math.hypot(dx, dz);
      if (d > 0.0001 && d < hardRadius) {
        const pushScale = nearQueueTarget && this.customers[j].state === 'leaving' ? 0.25 : 0.55;
        const fix = (hardRadius - d) * pushScale;
        pos.x += (dx / d) * fix;
        pos.z += (dz / d) * fix;
      }
    }
    if (selfCustIdx !== -1 && this.workerGroup.visible) {
      const dx = pos.x - this.workerGroup.position.x;
      const dz = pos.z - this.workerGroup.position.z;
      const d = Math.hypot(dx, dz);
      if (d > 0.0001 && d < hardRadius) {
        const fix = hardRadius - d;
        pos.x += (dx / d) * fix;
        pos.z += (dz / d) * fix;
      }
    }
    if (this.gameStarted) {
      const playerHardR = nearQueueTarget ? 0.54 : 0.78;
      const dx = pos.x - this.player.pos.x;
      const dz = pos.z - this.player.pos.z;
      const d = Math.hypot(dx, dz);
      if (d > 0.0001 && d < playerHardR) {
        const fix = (playerHardR - d) * (nearQueueTarget ? 0.5 : 1.0);
        pos.x += (dx / d) * fix;
        pos.z += (dz / d) * fix;
      }
    }

    // 4. Hard world collider resolution (never clip into BMW i8, counters, shelves, sofa, or walls)
    this.resolveCollisions(pos, 0.40);

    const outMag = Math.hypot(moveX, moveZ);
    return outMag > 0.08 ? { dirX: moveX / outMag, dirZ: moveZ / outMag } : { dirX, dirZ };
  }

  private sendWorkerToBox(box: WorldBox): void {
    this.workerState.targetBox = box;
    this.workerState.targetStorePartId = null;
    this.workerState.targetDeliverMode = 'shelf';
    this.workerState.path = this.buildAgentPath(this.workerGroup.position, box.group.position, -0.35);
    this.workerState.state = 'to_box';
  }

  private sendWorkerToStoreRack(partId: string, deliverMode: 'shelf' | 'truck'): void {
    const slot = this.storeRackSlots[partId];
    if (!slot) {
      this.sendWorkerToRest();
      return;
    }
    this.workerState.targetBox = null;
    this.workerState.targetStorePartId = partId;
    this.workerState.targetDeliverMode = deliverMode;
    this.workerState.path = this.buildAgentPath(this.workerGroup.position, slot.standPos, 0);
    this.workerState.state = 'to_store_rack';
  }

  private findNextWorkerTask(): boolean {
    if (!this.gameState.autoWorker) return false;
    // 1. Loose wholesale boxes dropped outside
    if (this.worldBoxes.length > 0) {
      this.sendWorkerToBox(this.worldBoxes[0]);
      return true;
    }
    // 2. Load Accepted online order boxes 1-by-1 from Store Room onto TAM 80 Flatbed
    if (!this.truckAnim.active && this.truckLoadedBoxes.length < 8) {
      const acceptedOrd = this.marketingOrders.find(
        (o) => o.status === 'Accepted' && (o.loadedBoxes || 0) < (o.requiredBoxes || o.items.length)
      );
      if (acceptedOrd) {
        const neededItem =
          acceptedOrd.items.find(
            (it) => (it.loadedBoxes || 0) < 1 && (this.gameState.storeStock?.[it.partId] || 0) > 0
          ) ||
          PARTS_CATALOG.map((p) => ({ partId: p.id })).find(
            (p) => (this.gameState.storeStock?.[p.partId] || 0) > 0
          );
        if (neededItem) {
          this.sendWorkerToStoreRack(neededItem.partId, 'truck');
          return true;
        }
      }
    }
    // 3. Restock low shop display racks from Store Room reserve stock
    const lowPart = PARTS_CATALOG.find(
      (p) => (this.gameState.stock[p.id] || 0) <= 1 && (this.gameState.storeStock?.[p.id] || 0) > 0
    );
    if (lowPart) {
      this.sendWorkerToStoreRack(lowPart.id, 'shelf');
      return true;
    }
    return false;
  }

  private sendWorkerToRest(): void {
    this.workerState.targetBox = null;
    this.workerState.targetStorePartId = null;
    this.workerState.path = this.buildAgentPath(this.workerGroup.position, WAYPOINTS.worker_rest, -0.35);
    this.workerState.state = 'to_rest';
  }

  private shelfAisleNode(partId: string): THREE.Vector3 {
    const slot = this.shelfSlots[partId];
    const laneX = LANE_X[slot.lane] ?? -2.85;
    return new THREE.Vector3(laneX, 0, slot.worldPos.z);
  }

  private updateWorker(dt: number): void {
    const shouldShow = this.gameState.autoWorker || Boolean(this.workerState.carriedBox);
    this.workerGroup.visible = shouldShow;
    if (!shouldShow) {
      this.workerState.state = 'idle';
      this.workerState.targetBox = null;
      this.workerState.targetStorePartId = null;
      this.workerState.path = [];
      return;
    }

    if (this.workerState.state === 'idle') {
      if (!this.findNextWorkerTask()) {
        let diff = 0 - this.workerGroup.rotation.y;
        while (diff > Math.PI) diff -= Math.PI * 2;
        while (diff < -Math.PI) diff += Math.PI * 2;
        this.workerGroup.rotation.y += diff * Math.min(1, dt * 6);
      }
    } else if (this.workerState.state === 'to_box') {
      if (
        !this.gameState.autoWorker ||
        !this.workerState.targetBox ||
        !this.worldBoxes.includes(this.workerState.targetBox)
      ) {
        if (!this.findNextWorkerTask()) this.sendWorkerToRest();
      }
    } else if (this.workerState.state === 'to_rest' && this.gameState.autoWorker) {
      if (
        this.worldBoxes.length > 0 ||
        (!this.truckAnim.active &&
          this.truckLoadedBoxes.length < 8 &&
          this.marketingOrders.some((o) => o.status === 'Accepted'))
      ) {
        this.findNextWorkerTask();
      }
    }

    let moving = false;
    if (this.workerState.path.length > 0) {
      const target = this.workerState.path[0];
      this._wDir.subVectors(target, this.workerGroup.position);
      this._wDir.y = 0;
      const dist = this._wDir.length();
      if (dist < 0.24) {
        this.workerState.path.shift();
      } else {
        moving = true;
        const spd = this.workerRig?.animator ? this.workerRig.animator.getMoveSpeed() : 1.45;
        const steered = this.steerAndMoveNPC(
          this.workerGroup.position,
          target,
          spd,
          dt,
          -1,
          -1,
          false
        );
        const targetYaw = Math.atan2(steered.dirX, steered.dirZ);
        let diff = targetYaw - this.workerGroup.rotation.y;
        while (diff > Math.PI) diff -= Math.PI * 2;
        while (diff < -Math.PI) diff += Math.PI * 2;
        this.workerGroup.rotation.y += diff * Math.min(1, dt * 8);
      }
    }

    if (!moving && this.workerState.path.length === 0) {
      if (this.workerState.state === 'to_box') {
        const box = this.workerState.targetBox;
        if (!box || !this.worldBoxes.includes(box)) {
          if (!this.findNextWorkerTask()) this.sendWorkerToRest();
        } else {
          this.workerGroup.rotation.y = Math.atan2(
            box.group.position.x - this.workerGroup.position.x,
            box.group.position.z - this.workerGroup.position.z
          );
          const pickDur = this.workerRig?.animator
            ? this.workerRig.animator.getPickupDuration()
            : 0.7;
          this.workerState.state = 'pickup_box';
          this.workerState.timer = pickDur;
          this.workerState.actionTimer = pickDur * 0.45;
        }
      } else if (this.workerState.state === 'to_store_rack') {
        const pid = this.workerState.targetStorePartId;
        const slot = pid ? this.storeRackSlots[pid] : null;
        if (!pid || !slot || (this.gameState.storeStock?.[pid] || 0) <= 0) {
          if (!this.findNextWorkerTask()) this.sendWorkerToRest();
        } else {
          this.workerGroup.rotation.y = Math.atan2(
            slot.worldPos.x - this.workerGroup.position.x,
            slot.worldPos.z - this.workerGroup.position.z
          );
          const pickDur = this.workerRig?.animator
            ? this.workerRig.animator.getPickupDuration()
            : 0.7;
          this.workerState.state = 'pickup_store_rack';
          this.workerState.timer = pickDur;
          this.workerState.actionTimer = pickDur * 0.45;
        }
      } else if (this.workerState.state === 'pickup_store_rack') {
        this.workerState.timer -= dt;
        if (!this.workerState.carriedBox) {
          const pid = this.workerState.targetStorePartId;
          const part = pid ? PARTS_BY_ID[pid] : null;
          if (!pid || !part || (this.gameState.storeStock?.[pid] || 0) <= 0) {
            this.workerState.targetStorePartId = null;
            if (!this.findNextWorkerTask()) this.sendWorkerToRest();
          } else {
            this.workerState.actionTimer -= dt;
            if (this.workerState.actionTimer <= 0) {
              this.gameState.storeStock[pid] = Math.max(0, (this.gameState.storeStock[pid] || 0) - 1);
              this.refreshStoreRackSlot(pid);
              this.save();
              this.workerState.carriedBox = { partId: pid, qty: part.boxQty };
              this.workerState.targetStorePartId = null;
              const anc = this.getWorkerCarryAnchor(this.workerRig);
              const boxM = createCarryBoxModel(pid, part.boxQty, this.mats, this.maxAniso);
              attachHeldObject(anc, boxM, this.workerRig?.isCustomGLB ? 0.3 : 0.36, 'palm');
              SFX.pickup();
              this.emitSnapshot();
            }
          }
        }
        if (this.workerState.timer <= 0 && this.workerState.carriedBox) {
          if (this.workerState.targetDeliverMode === 'truck' && !this.truckAnim.active) {
            this.workerState.path = this.buildAgentPath(
              this.workerGroup.position,
              WAYPOINTS.truck_dock,
              0
            );
            this.workerState.state = 'to_truck';
          } else {
            const slot = this.shelfSlots[this.workerState.carriedBox.partId];
            const path = this.buildAgentPath(
              this.workerGroup.position,
              this.shelfAisleNode(this.workerState.carriedBox.partId),
              -0.35
            );
            path.push(slot.standPos.clone());
            this.workerState.path = path;
            this.workerState.state = 'to_shelf';
          }
        }
      } else if (this.workerState.state === 'pickup_box') {
        this.workerState.timer -= dt;
        if (!this.workerState.carriedBox) {
          const box = this.workerState.targetBox;
          if (!box || !this.worldBoxes.includes(box)) {
            this.workerState.targetBox = null;
            if (!this.findNextWorkerTask()) this.sendWorkerToRest();
          } else {
            this.workerState.actionTimer -= dt;
            if (this.workerState.actionTimer <= 0) {
              const idx = this.worldBoxes.indexOf(box);
              if (idx >= 0) this.worldBoxes.splice(idx, 1);
              const iIdx = this.interactables.indexOf(box.mesh);
              if (iIdx >= 0) this.interactables.splice(iIdx, 1);
              this.scene.remove(box.group);
              this.workerState.carriedBox = { partId: box.partId, qty: box.qty };
              this.workerState.targetBox = null;
              const anc = this.getWorkerCarryAnchor(this.workerRig);
              const boxM = createCarryBoxModel(box.partId, box.qty, this.mats, this.maxAniso);
              attachHeldObject(anc, boxM, this.workerRig?.isCustomGLB ? 0.3 : 0.36, 'palm');
              SFX.pickup();
            }
          }
        }
        if (this.workerState.timer <= 0 && this.workerState.carriedBox) {
          const slot = this.shelfSlots[this.workerState.carriedBox.partId];
          const path = this.buildAgentPath(
            this.workerGroup.position,
            this.shelfAisleNode(this.workerState.carriedBox.partId),
            -0.35
          );
          path.push(slot.standPos.clone());
          this.workerState.path = path;
          this.workerState.state = 'to_shelf';
        }
      } else if (this.workerState.state === 'to_truck') {
        this.workerGroup.rotation.y = Math.atan2(
          this.deliveryTruckGroup.position.x - this.workerGroup.position.x,
          this.deliveryTruckGroup.position.z - this.workerGroup.position.z
        );
        const pickDur = this.workerRig?.animator
          ? this.workerRig.animator.getPickupDuration()
          : 0.7;
        this.workerState.state = 'place_truck';
        this.workerState.timer = pickDur;
        this.workerState.actionTimer = pickDur * 0.48;
      } else if (this.workerState.state === 'place_truck') {
        this.workerState.timer -= dt;
        if (this.workerState.carriedBox) {
          this.workerState.actionTimer -= dt;
          if (this.workerState.actionTimer <= 0) {
            const { partId, qty } = this.workerState.carriedBox;
            this.workerState.carriedBox = null;
            this.clearWorkerBoxVisual(this.workerRig);
            if (!this.truckAnim.active && this.truckLoadedBoxes.length < 8) {
              this.loadBoxOntoTruck(partId, qty, true);
            } else {
              if (!this.gameState.storeStock) this.gameState.storeStock = {};
              this.gameState.storeStock[partId] = (this.gameState.storeStock[partId] || 0) + 1;
              this.refreshStoreRackSlot(partId);
              this.save();
            }
            this.emitSnapshot();
          }
        }
        if (this.workerState.timer <= 0) {
          if (!this.findNextWorkerTask()) this.sendWorkerToRest();
        }
      } else if (this.workerState.state === 'to_shelf') {
        const slot = this.workerState.carriedBox
          ? this.shelfSlots[this.workerState.carriedBox.partId]
          : null;
        if (!slot) {
          this.sendWorkerToRest();
        } else {
          this.workerGroup.rotation.y = Math.atan2(
            slot.lookAtPos.x - this.workerGroup.position.x,
            slot.lookAtPos.z - this.workerGroup.position.z
          );
          const pickDur = this.workerRig?.animator
            ? this.workerRig.animator.getPickupDuration()
            : 0.7;
          this.workerState.state = 'place_shelf';
          this.workerState.timer = pickDur;
          this.workerState.actionTimer = pickDur * 0.48;
        }
      } else if (this.workerState.state === 'place_shelf') {
        this.workerState.timer -= dt;
        if (this.workerState.carriedBox) {
          this.workerState.actionTimer -= dt;
          if (this.workerState.actionTimer <= 0) {
            const { partId, qty } = this.workerState.carriedBox;
            this.workerState.carriedBox = null;
            this.clearWorkerBoxVisual(this.workerRig);
            this.gameState.stock[partId] = (this.gameState.stock[partId] || 0) + qty;
            this.refreshShelfSlot(partId);
            this.save();
            SFX.place();
            this.cb.onToast(
              `Store Worker: ${PARTS_BY_ID[partId]?.name || partId} (+${qty} PCS) rack par set kar diya!`
            );
            this.emitSnapshot();
          }
        }
        if (this.workerState.timer <= 0) {
          if (!this.findNextWorkerTask()) this.sendWorkerToRest();
        }
      } else if (this.workerState.state === 'to_rest') {
        this.workerState.state = 'idle';
      }
    }

    if (this.workerRig?.animator) {
      const isPickAnim =
        this.workerState.state === 'pickup_box' ||
        this.workerState.state === 'pickup_store_rack' ||
        this.workerState.state === 'place_shelf' ||
        this.workerState.state === 'place_truck';
      const animState = moving ? 'walk' : isPickAnim ? 'pickup' : 'idle';
      const curSpd = moving ? this.workerRig.animator.getMoveSpeed() : 0;
      const heldMode = this.workerState.carriedBox
        ? this.workerRig.boxCarryAnchor
          ? 'box'
          : true
        : false;
      this.workerRig.animator.update(dt, animState, curSpd, heldMode);
    }
  }

  private getMarketingBoostMultiplier(): number {
    return this.gameState.activeCampaigns.reduce((maxM, c) => Math.max(maxM, c.multiplier), 1);
  }

  private spawnCustomer(): void {
    const boost = this.getMarketingBoostMultiplier();
    const maxCust = boost >= 2.5 ? 7 : boost > 1 ? 6 : 4;
    if (this.customers.length >= maxCust) return;
    const allCustIds = this.getCustomerSlotIds();
    const customCustIds = allCustIds.filter((id) => this.customCharGLBs.has(id));
    const poolIds = customCustIds.length > 0 ? customCustIds : allCustIds;
    const charId = poolIds[this.custSpawnCursor % poolIds.length] || 'char_cust_1';
    this.custSpawnCursor++;

    const rig = this.buildCharacterInstance(charId);
    const fromLeft = Math.random() < 0.5;
    const baseSpawn = fromLeft ? WAYPOINTS.street_L : WAYPOINTS.street_R;
    // Offset spawn laterally so arriving customers never stack on top of one another
    const spawnOffsetX = (Math.random() - 0.5) * 3.0;
    const spawnOffsetZ = (Math.random() - 0.5) * 1.4;
    rig.root.position.set(baseSpawn.x + spawnOffsetX, 0, baseSpawn.z + spawnOffsetZ);
    this.resolveCollisions(rig.root.position, 0.42);
    this.scene.add(rig.root);

    const count = Math.random() < 0.45 ? 1 : Math.random() < 0.78 ? 2 : 3;
    const pool = [...PARTS_CATALOG].sort(() => Math.random() - 0.5);
    const wantList = pool.slice(0, count).map((p) => p.id);

    const laneBias = ((this.custSpawnCursor % 5) - 2) * 0.28 + (Math.random() - 0.5) * 0.14;
    const speedMult = 0.88 + Math.random() * 0.28;
    const avoidSide: 1 | -1 = this.custSpawnCursor % 2 === 0 ? 1 : -1;

    const cust: CustomerAgent = {
      id: Math.floor(100 + Math.random() * 900),
      charId,
      rig,
      pos: rig.root.position,
      wantList,
      boughtItems: [],
      targetIdx: 0,
      state: 'to_shelf',
      stateTimer: 0,
      path: [],
      walkPhase: Math.random() * 6,
      walkVariant: this.custSpawnCursor % 2,
      laneBias,
      speedMult,
      avoidSide,
      queueSlot: -1,
      gaveCash: 0,
      hasVipPacking: false,
      pendingGrabPid: null,
      grabAttachTimer: 0,
      stuckTimer: 0,
      lastCheckPos: rig.root.position.clone(),
    };
    this.sendCustomerToCurrentShelf(cust);
    this.customers.push(cust);
  }

  private getCustomerCorridorPref(cust: CustomerAgent): string {
    const mod = cust.id % 3;
    return mod === 0 ? 'showroom_E' : mod === 1 ? 'showroom_C' : 'showroom_W';
  }

  private getQueueSlotPosition(slotIdx: number): THREE.Vector3 {
    if (slotIdx <= 3) {
      const key = 'queue_' + Math.max(0, slotIdx);
      if (WAYPOINTS[key]) return WAYPOINTS[key].clone();
    }
    const overflowIdx = Math.max(0, slotIdx - 3);
    const z = Math.min(18.2, 16.3 + overflowIdx * 1.05);
    return new THREE.Vector3(-11.75, 0, z);
  }

  private compactBillingQueue(): void {
    const seen = new Set<CustomerAgent>();
    this.billingQueue = this.billingQueue.filter((c) => {
      if (!c || seen.has(c)) return false;
      if (!this.customers.includes(c) || c.state === 'leaving') return false;
      seen.add(c);
      return true;
    });
    for (let i = 0; i < this.billingQueue.length; i++) {
      this.billingQueue[i].queueSlot = i;
    }
  }

  private sendCustomerToCurrentShelf(cust: CustomerAgent): void {
    const pid = cust.wantList[cust.targetIdx];
    const slot = this.shelfSlots[pid];
    const path = this.buildAgentPath(
      cust.pos,
      this.shelfAisleNode(pid),
      cust.laneBias,
      this.getCustomerCorridorPref(cust)
    );
    path.push(slot.standPos.clone());
    cust.path = path;
    cust.state = 'to_shelf';
    cust.stuckTimer = 0;
    cust.lastCheckPos.copy(cust.pos);
  }

  private sendCustomerToQueue(cust: CustomerAgent): void {
    this.compactBillingQueue();
    if (!this.billingQueue.includes(cust)) {
      this.billingQueue.push(cust);
    }
    const slotIdx = this.billingQueue.indexOf(cust);
    cust.queueSlot = slotIdx;
    const slotPos = this.getQueueSlotPosition(slotIdx);
    cust.path = this.buildAgentPath(
      cust.pos,
      slotPos,
      0,
      this.getCustomerCorridorPref(cust)
    );
    cust.state = 'to_queue';
    cust.stuckTimer = 0;
    cust.lastCheckPos.copy(cust.pos);
  }

  private shiftQueueForward(): void {
    this.compactBillingQueue();
    for (let i = 0; i < this.billingQueue.length; i++) {
      const mover = this.billingQueue[i];
      const targetPos = this.getQueueSlotPosition(i);
      mover.queueSlot = i;
      if (mover.pos.distanceTo(targetPos) > 0.36) {
        mover.path = this.buildAgentPath(mover.pos, targetPos, 0);
        mover.state = 'to_queue';
        mover.stuckTimer = 0;
        mover.lastCheckPos.copy(mover.pos);
      }
    }
  }

  private sendCustomerLeave(cust: CustomerAgent, complaint: string | null = null): void {
    const qIdx = this.billingQueue.indexOf(cust);
    if (qIdx >= 0) {
      this.billingQueue.splice(qIdx, 1);
    }
    cust.queueSlot = -1;
    cust.state = 'leaving';
    this.shiftQueueForward();

    if (complaint) {
      this.gameState.todayLost++;
      this.gameState.rating = Math.max(1.0, this.gameState.rating - 0.1);
      this.cb.onToast(complaint);
      this.save();
      this.emitSnapshot();
    }
    const baseExit = Math.random() < 0.5 ? WAYPOINTS.street_L : WAYPOINTS.street_R;
    const exitPt = new THREE.Vector3(
      baseExit.x + (Math.random() - 0.5) * 2.2,
      0,
      baseExit.z + (Math.random() - 0.5) * 1.2
    );
    const inCounterLane = cust.pos.x < -10.5 && cust.pos.z > 10.6 && cust.pos.z < 17.8;
    if (inCounterLane) {
      const sidestep = WAYPOINTS.counter_approach.clone();
      const tailPath = this.buildAgentPath(sidestep, exitPt, cust.laneBias, 'showroom_E');
      cust.path = [sidestep, ...tailPath];
    } else {
      cust.path = this.buildAgentPath(
        cust.pos,
        exitPt,
        cust.laneBias,
        this.getCustomerCorridorPref(cust)
      );
    }
    cust.stuckTimer = 0;
    cust.lastCheckPos.copy(cust.pos);
  }

  private updateCustomers(dt: number): void {
    const boost = this.getMarketingBoostMultiplier();
    if (!this.builtinCustomerReady && this.customers.length === 0) {
      this.builtinWaitElapsed += dt;
    }
    this.customerSpawnTimer -= dt * boost;
    if (
      this.customerSpawnTimer <= 0 &&
      (this.builtinCustomerReady || this.builtinWaitElapsed >= 2.5 || this.customers.length > 0)
    ) {
      this.spawnCustomer();
      this.customerSpawnTimer = (7.2 + Math.random() * 5.0) / Math.max(1, boost * 0.85);
    }

    this.npcAnimToggle = (this.npcAnimToggle + 1) & 1;
    const camPos = this.camera.position;

    for (let i = this.customers.length - 1; i >= 0; i--) {
      const c = this.customers[i];
      let moving = false;
      const activeWalkStyle = c.boughtItems.length > 0 || c.hasVipPacking ? 1 : c.walkVariant || 0;

      if (c.path.length > 0) {
        const target = c.path[0];
        this._cDir.subVectors(target, c.pos);
        this._cDir.y = 0;
        const dist = this._cDir.length();
        const arriveDist = c.state === 'to_queue' && c.path.length === 1 ? 0.36 : 0.24;
        if (dist < arriveDist) {
          c.path.shift();
          c.stuckTimer = 0;
          c.lastCheckPos.copy(c.pos);
        } else {
          moving = true;
          const spd = c.rig.animator.getMoveSpeed(activeWalkStyle) * (c.speedMult || 1);
          const steered = this.steerAndMoveNPC(
            c.pos,
            target,
            spd,
            dt,
            i,
            c.avoidSide || 1,
            c.state === 'to_queue'
          );
          const targetYaw = Math.atan2(steered.dirX, steered.dirZ);
          let diff = targetYaw - c.rig.root.rotation.y;
          while (diff > Math.PI) diff -= Math.PI * 2;
          while (diff < -Math.PI) diff += Math.PI * 2;
          c.rig.root.rotation.y += diff * Math.min(1, dt * 8);

          // Progress / anti-stuck watchdog so NPCs never deadlock around counters or shelves
          const movedSq =
            (c.pos.x - c.lastCheckPos.x) * (c.pos.x - c.lastCheckPos.x) +
            (c.pos.z - c.lastCheckPos.z) * (c.pos.z - c.lastCheckPos.z);
          if (movedSq > 0.026) {
            c.lastCheckPos.copy(c.pos);
            c.stuckTimer = 0;
          } else {
            c.stuckTimer += dt;
            if (c.state === 'to_queue') {
              const slotPos = this.getQueueSlotPosition(Math.max(0, c.queueSlot));
              const distSlot = Math.hypot(c.pos.x - slotPos.x, c.pos.z - slotPos.z);
              if (c.stuckTimer > 1.8 && distSlot < 1.35) {
                c.path = [];
                moving = false;
                c.stuckTimer = 0;
              } else if (c.stuckTimer > 5.2) {
                c.pos.copy(slotPos);
                this.resolveCollisions(c.pos, 0.4);
                c.path = [];
                moving = false;
                c.stuckTimer = 0;
              } else if (c.stuckTimer > 2.2) {
                c.avoidSide = c.avoidSide === 1 ? -1 : 1;
                c.path = this.buildAgentPath(c.pos, slotPos, 0);
                c.stuckTimer = 0.25;
              }
            } else if (c.state === 'to_shelf') {
              if (c.stuckTimer > 8.5) {
                c.targetIdx++;
                if (c.targetIdx < c.wantList.length) this.sendCustomerToCurrentShelf(c);
                else if (c.boughtItems.length > 0) this.sendCustomerToQueue(c);
                else this.sendCustomerLeave(c, null);
              } else if (c.stuckTimer > 2.8) {
                c.avoidSide = c.avoidSide === 1 ? -1 : 1;
                c.laneBias = -c.laneBias;
                this.sendCustomerToCurrentShelf(c);
                c.stuckTimer = 0.25;
              }
            } else if (c.state === 'leaving') {
              if (c.stuckTimer > 9.5) {
                c.path = [];
                moving = false;
              } else if (c.stuckTimer > 2.8) {
                c.avoidSide = c.avoidSide === 1 ? -1 : 1;
                const baseExit = Math.random() < 0.5 ? WAYPOINTS.street_L : WAYPOINTS.street_R;
                c.path = this.buildAgentPath(c.pos, baseExit, 0);
                c.stuckTimer = 0.25;
              }
            }
          }
        }
      }

      if (!moving && c.path.length === 0) {
        if (c.state === 'to_shelf') {
          c.state = 'inspect';
          c.stateTimer = 0.55;
          const slot = this.shelfSlots[c.wantList[c.targetIdx]];
          c.rig.root.rotation.y = Math.atan2(slot.lookAtPos.x - c.pos.x, slot.lookAtPos.z - c.pos.z);
        } else if (c.state === 'inspect') {
          c.stateTimer -= dt;
          if (c.stateTimer <= 0) {
            const pid = c.wantList[c.targetIdx];
            const part = PARTS_BY_ID[pid];
            const price = this.gameState.prices[pid] || part.sell;
            const stock = this.gameState.stock[pid] || 0;

            if (stock <= 0) {
              c.targetIdx++;
              if (c.targetIdx < c.wantList.length) this.sendCustomerToCurrentShelf(c);
              else if (c.boughtItems.length > 0) this.sendCustomerToQueue(c);
              else this.sendCustomerLeave(c, `Customer: "${part.name} stock mein nahi!"`);
            } else if (price > part.sell * 1.4) {
              c.targetIdx++;
              if (c.targetIdx < c.wantList.length) this.sendCustomerToCurrentShelf(c);
              else if (c.boughtItems.length > 0) this.sendCustomerToQueue(c);
              else this.sendCustomerLeave(c, `Customer: "${part.name} bohat mehnga hai!"`);
            } else {
              c.state = 'pickup';
              const pickDur = c.rig.animator.getPickupDuration();
              c.stateTimer = pickDur;
              c.pendingGrabPid = pid;
              c.grabAttachTimer = pickDur * 0.48;
              this.gameState.stock[pid] = stock - 1;
              this.refreshShelfSlot(pid);
              this.save();
              this.emitSnapshot();
              c.boughtItems.push({ partId: pid, price, scanned: false });
            }
          }
        } else if (c.state === 'pickup') {
          c.stateTimer -= dt;
          if (c.pendingGrabPid) {
            c.grabAttachTimer -= dt;
            if (c.grabAttachTimer <= 0) {
              if (c.rig.handHoldAnchor.children.length === 0) {
                const mini = this.getPartModel(c.pendingGrabPid);
                attachHeldObject(c.rig.handHoldAnchor, mini, 0.21, 'palm');
              }
              c.pendingGrabPid = null;
            }
          }
          if (c.stateTimer <= 0) {
            c.targetIdx++;
            if (c.targetIdx < c.wantList.length) this.sendCustomerToCurrentShelf(c);
            else this.sendCustomerToQueue(c);
          }
        } else if (c.state === 'to_queue') {
          c.state = 'waiting_queue';
          c.rig.root.rotation.y = Math.atan2(
            this.mainCounterX - c.pos.x,
            this.mainCounterZ - c.pos.z
          );
        } else if (c.state === 'leaving') {
          c.rig.animator.dispose();
          this.scene.remove(c.rig.root);
          this.customers.splice(i, 1);
          continue;
        }
      }

      const dxCam = c.pos.x - camPos.x;
      const dzCam = c.pos.z - camPos.z;
      const distSqCam = dxCam * dxCam + dzCam * dzCam;
      const farAnim = distSqCam > 256;
      if (!farAnim || (i & 1) === this.npcAnimToggle) {
        const animState = moving
          ? 'walk'
          : c.state === 'pickup'
            ? 'pickup'
            : c.state === 'waiting_queue'
              ? 'counter_wait'
              : c.state === 'inspect'
                ? 'inspect'
                : 'idle';
        const curSpd = moving ? c.rig.animator.getMoveSpeed(activeWalkStyle) : 0;
        c.rig.animator.update(
          farAnim ? dt * 2 : dt,
          animState,
          curSpd,
          c.boughtItems.length > 0 || c.hasVipPacking,
          activeWalkStyle
        );
      }

      if (c.hasVipPacking && c.rig.handHoldAnchor.children.length > 0) {
        c.rig.handHoldAnchor.updateWorldMatrix(true, false);
        c.rig.handHoldAnchor.getWorldQuaternion(this._vipParentQ);
        this._vipTargetQ.setFromAxisAngle(this._worldUpAxis, c.rig.root.rotation.y);
        c.rig.handHoldAnchor.children[0].quaternion
          .copy(this._vipParentQ)
          .invert()
          .multiply(this._vipTargetQ);
      }
    }
  }

  // =========================================================
  // WORKSTATIONS & MONITOR SCREEN
  // =========================================================
  private updateMonitorScreens(): void {
    const hrs = String(Math.floor(this.gameState.dayTime / 60)).padStart(2, '0');
    const mins = String(Math.floor(this.gameState.dayTime % 60)).padStart(2, '0');
    const lowCount = PARTS_CATALOG.filter((p) => (this.gameState.stock[p.id] || 0) <= 2).length;
    const mktReady = this.marketingOrders.length;
    const totalUnits = PARTS_CATALOG.reduce((s, p) => s + (this.gameState.stock[p.id] || 0), 0);
    const key = `${Math.round(this.gameState.cash)}_${this.gameState.todaySales}_${this.wholesaleOrders.length}_${mktReady}_${lowCount}_${totalUnits}_${this.customers.length}_${hrs}:${mins}`;
    if (key === this.lastScreenKey) return;
    this.lastScreenKey = key;

    const img = this.monitorScreenTex.image as HTMLCanvasElement;
    const ctx = img.getContext('2d');
    if (!ctx) return;

    // Live PurzaOS Telemetry Console (dynamic real-time metrics — no fake static screenshot)
    ctx.fillStyle = '#070e1c';
    ctx.fillRect(0, 0, 512, 320);

    // Subtle telemetry grid
    ctx.strokeStyle = 'rgba(56, 189, 248, 0.08)';
    ctx.lineWidth = 1;
    for (let x = 24; x < 512; x += 32) {
      ctx.beginPath();
      ctx.moveTo(x, 36);
      ctx.lineTo(x, 286);
      ctx.stroke();
    }
    for (let y = 52; y < 286; y += 32) {
      ctx.beginPath();
      ctx.moveTo(12, y);
      ctx.lineTo(500, y);
      ctx.stroke();
    }

    // Header bar
    ctx.fillStyle = '#0f172a';
    ctx.fillRect(0, 0, 512, 34);
    ctx.fillStyle = '#38bdf8';
    ctx.fillRect(14, 10, 6, 14);
    ctx.fillStyle = '#f8fafc';
    ctx.font = '800 13px system-ui, sans-serif';
    ctx.fillText('PURZABAZAAR OS • LIVE STORE TELEMETRY', 28, 22);
    ctx.fillStyle = '#34d399';
    ctx.font = '800 12px monospace';
    ctx.fillText(`D${this.gameState.day} ${hrs}:${mins}`, 426, 22);

    // Top 3 live KPI tiles
    const tiles = [
      { label: 'CASH BALANCE', val: fmtPKR(this.gameState.cash), col: '#34d399', x: 16 },
      { label: 'TODAY REVENUE', val: fmtPKR(this.gameState.todaySales), col: '#38bdf8', x: 178 },
      { label: 'STORE STOCK', val: `${totalUnits} UNITS`, col: lowCount > 0 ? '#fbbf24' : '#a7f3d0', x: 340 },
    ];
    tiles.forEach((t) => {
      ctx.fillStyle = '#111c33';
      ctx.fillRect(t.x, 46, 154, 62);
      ctx.strokeStyle = 'rgba(148,163,184,0.22)';
      ctx.strokeRect(t.x, 46, 154, 62);
      ctx.fillStyle = '#94a3b8';
      ctx.font = '700 10px system-ui, sans-serif';
      ctx.fillText(t.label, t.x + 10, 66);
      ctx.fillStyle = t.col;
      ctx.font = '800 16px system-ui, sans-serif';
      ctx.fillText(t.val, t.x + 10, 94, 134);
    });

    // Live category stock fill bars
    ctx.fillStyle = '#111c33';
    ctx.fillRect(16, 120, 478, 154);
    ctx.strokeStyle = 'rgba(56,189,248,0.22)';
    ctx.strokeRect(16, 120, 478, 154);

    ctx.fillStyle = '#e2e8f0';
    ctx.font = '800 11px system-ui, sans-serif';
    ctx.fillText('LIVE SHELF & WORKSHOP BAY TELEMETRY', 28, 140);

    const bars = [
      { label: 'Tyres & Wheels', pct: Math.min(1, ((this.gameState.stock.tyre || 0) + (this.gameState.stock.alloy_rim || 0)) / 8), col: '#38bdf8' },
      { label: 'Engine & Cooling', pct: Math.min(1, ((this.gameState.stock.engine || 0) + (this.gameState.stock.radiator || 0)) / 5), col: '#34d399' },
      { label: 'Filters & Brakes', pct: Math.min(1, ((this.gameState.stock.oil_filter || 0) + (this.gameState.stock.brake_disc || 0)) / 10), col: '#fbbf24' },
      { label: 'Body & Electrical', pct: Math.min(1, ((this.gameState.stock.battery || 0) + (this.gameState.stock.bumper || 0)) / 7), col: '#a78bfa' },
    ];
    bars.forEach((b, idx) => {
      const y = 156 + idx * 24;
      ctx.fillStyle = '#cbd5e1';
      ctx.font = '600 10.5px system-ui, sans-serif';
      ctx.fillText(b.label, 28, y + 11);
      ctx.fillStyle = '#1e293b';
      ctx.fillRect(156, y + 2, 260, 11);
      ctx.fillStyle = b.col;
      ctx.fillRect(156, y + 2, Math.max(6, Math.round(260 * b.pct)), 11);
      ctx.fillStyle = '#f8fafc';
      ctx.font = '700 10.5px monospace';
      ctx.fillText(`${Math.round(b.pct * 100)}%`, 428, y + 11);
    });

    ctx.fillStyle = '#38bdf8';
    ctx.font = '700 11px system-ui, sans-serif';
    ctx.fillText(
      `SHOPPERS: ${this.customers.length}  •  MKT ORDERS: ${mktReady}  •  2F DYNO BAY: READY`,
      28,
      264
    );

    // Bottom status bar
    ctx.fillStyle = '#0f172a';
    ctx.fillRect(0, 288, 512, 32);
    ctx.fillStyle = lowCount > 0 ? '#f59e0b' : '#10b981';
    ctx.fillText(
      lowCount > 0 ? `${lowCount} Low-Stock Alerts — Tap [E] to Open Terminal` : 'All Systems Nominal — Tap [E] to Open Terminal',
      16,
      308
    );

    this.monitorScreenTex.needsUpdate = true;
  }

  private bindCurvedMonitorScreen(monRoot: THREE.Object3D): void {
    monRoot.updateMatrixWorld(true);
    const invRoot = new THREE.Matrix4().copy(monRoot.matrixWorld).invert();
    const localM = new THREE.Matrix4();
    const v = new THREE.Vector3();
    monRoot.traverse((o) => {
      const m = o as THREE.Mesh;
      if (!m.isMesh) return;
      const mat = m.material as THREE.Material | undefined;
      const isScreen = m.name.includes('Material.002') || mat?.name === 'Material.002';
      if (!isScreen) return;
      const geom = m.geometry.clone();
      const posAttr = geom.getAttribute('position');
      if (!posAttr) return;
      localM.multiplyMatrices(invRoot, m.matrixWorld);
      let minX = Infinity;
      let maxX = -Infinity;
      let minY = Infinity;
      let maxY = -Infinity;
      for (let i = 0; i < posAttr.count; i++) {
        v.fromBufferAttribute(posAttr, i).applyMatrix4(localM);
        if (v.x < minX) minX = v.x;
        if (v.x > maxX) maxX = v.x;
        if (v.y < minY) minY = v.y;
        if (v.y > maxY) maxY = v.y;
      }
      const spanX = Math.max(0.0001, maxX - minX);
      const spanY = Math.max(0.0001, maxY - minY);
      const uvs = new Float32Array(posAttr.count * 2);
      for (let i = 0; i < posAttr.count; i++) {
        v.fromBufferAttribute(posAttr, i).applyMatrix4(localM);
        uvs[i * 2] = 1 - (v.x - minX) / spanX;
        uvs[i * 2 + 1] = (v.y - minY) / spanY;
      }
      geom.setAttribute('uv', new THREE.BufferAttribute(uvs, 2));
      m.geometry = geom;
      m.material = this.monitorScreenMat;
      m.castShadow = false;
      m.receiveShadow = false;
    });
  }

  private buildRealWorkstationRig(
    x: number,
    desktopY: number,
    z: number,
    yaw = 0,
    includeTower = true,
    monTemplate?: THREE.Group
  ): THREE.Group {
    const pcRig = new THREE.Group();
    pcRig.position.set(x, desktopY, z);
    pcRig.rotation.y = yaw;
    this.scene.add(pcRig);

    if (monTemplate) {
      const curvedMonitor = monTemplate.clone(true);
      curvedMonitor.position.set(0, 0, -0.02);
      pcRig.add(curvedMonitor);
      this.bindCurvedMonitorScreen(curvedMonitor);
    }

    this.addBox(0.64, 0.008, 0.24, this.mats.rubber, 0.04, 0.004, -0.25, false, true, pcRig);
    this.addBox(
      0.38,
      0.022,
      0.14,
      new THREE.MeshStandardMaterial({ map: this.mats.kbTex, roughness: 0.45 }),
      -0.04,
      0.018,
      -0.25,
      false,
      false,
      pcRig
    );
    this.addBox(0.065, 0.028, 0.1, this.mats.steelDark, 0.24, 0.02, -0.25, false, false, pcRig);

    if (includeTower) {
      this.addBox(0.2, 0.38, 0.34, this.mats.steelDark, 0.5, 0.19, -0.02, false, true, pcRig);
      this.addBox(
        0.015,
        0.24,
        0.22,
        new THREE.MeshBasicMaterial({ color: 0x38bdf8 }),
        0.402,
        0.2,
        -0.02,
        false,
        false,
        pcRig
      );
      this.addBox(
        0.02,
        0.02,
        0.02,
        new THREE.MeshBasicMaterial({ color: 0x10b981 }),
        0.5,
        0.34,
        -0.195,
        false,
        false,
        pcRig
      );
    }

    return pcRig;
  }

  private async setupWorkstations(): Promise<void> {
    const [pcX, , pcZ] = this.purzaWorld.points.computer;
    const [uPcX, uPcY, uPcZ] = this.purzaWorld.points.upperComputer;
    const monTemplate = await createMonitor({ width: 0.78, rotationY: Math.PI });
    if (this.disposed) return;
    monTemplate.traverse((obj) => {
      const m = obj as THREE.Mesh;
      if (!m.isMesh || !m.material || Array.isArray(m.material)) return;
      const mat = m.material as THREE.MeshStandardMaterial;
      if (mat.name === 'Material.002') return;
      if (mat.name === 'Material.001' || mat.name === '0024_OrangeRed') {
        mat.polygonOffset = true;
        mat.polygonOffsetFactor = 1;
        mat.polygonOffsetUnits = 1;
      } else {
        mat.polygonOffset = true;
        mat.polygonOffsetFactor = 3;
        mat.polygonOffsetUnits = 3;
      }
      mat.needsUpdate = true;
    });
    mergeStaticGroupByMaterial(monTemplate, {
      keepPredicate: (m) =>
        m.name.includes('Material.002') || (m.material as THREE.Material | undefined)?.name === 'Material.002',
      castShadow: false,
      receiveShadow: true,
      frustumCulled: true,
    });
    // West Counters facing East (+X operator stands on West side at x=-14.3, so yaw = +Math.PI/2)
    this.buildRealWorkstationRig(pcX, 1.08, pcZ, Math.PI / 2, true, monTemplate);
    this.buildRealWorkstationRig(-13.35, 1.08, 17.2, Math.PI / 2, false, monTemplate);
    this.buildRealWorkstationRig(-13.35, 1.08, 14.7, Math.PI / 2, false, monTemplate);
    // 1F Manager Office & 2F Tuning Lab Office PCs
    this.buildRealWorkstationRig(12.0, 0.95, -18.0, Math.PI, true, monTemplate);
    this.buildRealWorkstationRig(uPcX, uPcY, uPcZ, Math.PI, true, monTemplate);
    this.updateMonitorScreens();

    const registerPC = (
      hx: number,
      hy: number,
      hz: number,
      w: number,
      h: number,
      d: number,
      label: string
    ) => {
      const hb = this.addBox(w, h, d, new THREE.MeshBasicMaterial({ visible: false }), hx, hy, hz);
      hb.userData.interact = {
        getLabel: () => label,
        onUse: () => {
          this.clearInputs();
          SFX.pcBoot();
          this.cb.onOpenPC();
        },
      } satisfies InteractableEntry;
      this.interactables.push(hb);
    };

    registerPC(pcX, 1.42, pcZ, 1.0, 0.92, 1.15, 'Computer Chalayein (Windows 11 • PurzaShop)');
    registerPC(-13.35, 1.42, 17.2, 0.95, 0.85, 1.05, 'Counter 1 PC Kholain (Windows 11)');
    registerPC(-13.35, 1.42, 14.7, 0.95, 0.85, 1.05, 'Counter 2 PC Kholain (Windows 11)');
    registerPC(12.0, 1.32, -18.0, 1.2, 0.95, 1.0, 'Manager Office 1F PC Kholain (Windows 11)');
    registerPC(uPcX, uPcY + 0.35, uPcZ, 1.2, 0.95, 1.0, '2F Tuning Lab PC Kholain (Windows 11)');
  }

  private async loadShowroomBmwI8Cars(): Promise<void> {
    try {
      const res = await fetch('/assets/aistudio/bmwI8Model_074f5290.js');
      if (!res.ok) {
        throw new Error(`HTTP ${res.status} while loading BMW i8 asset`);
      }
      const text = await res.text();
      if (this.disposed) return;

      const dataIdx = text.indexOf('DATA');
      if (dataIdx < 0) throw new Error('BMW i8 GLB DATA payload not found');
      const eqIdx = text.indexOf('=', dataIdx);
      if (eqIdx < 0) throw new Error('BMW i8 GLB DATA assignment not found');
      let qStart = eqIdx + 1;
      while (qStart < text.length && /\s/.test(text[qStart])) qStart++;
      const quote = text[qStart];
      if (quote !== '"' && quote !== "'") {
        throw new Error('BMW i8 GLB DATA quote delimiter not found');
      }
      const b64Start = qStart + 1;
      const b64End = text.indexOf(quote, b64Start);
      if (b64End < 0) throw new Error('BMW i8 GLB DATA payload unterminated');

      const binStr = atob(text.slice(b64Start, b64End));
      const bytes = new Uint8Array(binStr.length);
      for (let i = 0; i < binStr.length; i++) {
        bytes[i] = binStr.charCodeAt(i);
      }

      const loader = new GLTFLoader();
      const gltf = await loader.parseAsync(bytes.buffer, '');
      if (this.disposed) return;

      const turntables = this.purzaWorld.turntables || [];
      const spots = this.purzaWorld.points.showroomSpots || [];
      const allowCast = !this.isSoftwareGl && this.quality !== 'low';
      const envIntensity = this.gameState.showroomLightsBoost ? 1.7 : 1.25;

      // Batch opaque BMW i8 sub-meshes by material once before placing onto turntables
      const proto = gltf.scene;
      proto.updateMatrixWorld(true);
      const rawBox = new THREE.Box3().setFromObject(proto);
      const rawDim = rawBox.getSize(new THREE.Vector3());
      const rawC = rawBox.getCenter(new THREE.Vector3());
      const ref = Math.max(rawDim.x, rawDim.y, rawDim.z) || 1;
      const s = 4.35 / ref;
      proto.position.set(-rawC.x * s, -rawBox.min.y * s, -rawC.z * s);
      proto.scale.setScalar(s);

      mergeStaticGroupByMaterial(proto, {
        keepPredicate: (m) => Boolean((m.material as THREE.Material | undefined)?.transparent),
        castShadow: allowCast,
        receiveShadow: true,
        frustumCulled: true,
      });

      this.showroomBmwMaterials = [];
      const seenMat = new Set<string>();
      proto.traverse((obj) => {
        const m = obj as THREE.Mesh;
        if (!m.isMesh) return;
        const mats = Array.isArray(m.material) ? m.material : [m.material];
        for (const mat of mats) {
          if (!mat) continue;
          const std = mat as THREE.MeshStandardMaterial;
          if ('envMap' in std && !seenMat.has(std.uuid)) {
            seenMat.add(std.uuid);
            std.envMap = this.scene.environment;
            std.envMapIntensity = envIntensity;
            this.showroomBmwMaterials.push(std);
          }
        }
      });

      const targets =
        turntables.length > 0
          ? turntables.map((tt) => ({ parent: tt.group, sp: tt.spot, local: true }))
          : spots.map((sp) => ({ parent: this.showroomCarsGroup, sp, local: false }));

      for (const { parent, sp, local } of targets) {
        const model = proto.clone(true);
        model.traverse((obj) => {
          const m = obj as THREE.Mesh;
          if (!m.isMesh) return;
          m.visible = true;
          m.frustumCulled = true;
          m.castShadow = allowCast;
          m.receiveShadow = true;
        });

        const carGroup = new THREE.Group();
        carGroup.name = 'showroom_bmw_i8';
        carGroup.add(model);
        if (local) {
          carGroup.position.set(0, sp.y, 0);
        } else {
          carGroup.position.set(sp.x, sp.y, sp.z);
        }
        carGroup.rotation.y = sp.ry;
        carGroup.updateMatrixWorld(true);
        parent.add(carGroup);
      }

      this.requestShadowUpdate();
    } catch (err) {
      const msg = err instanceof Error ? err.message : String(err);
      console.error('Showroom BMW i8 load failed:', err);
      this.cb.onError('Showroom BMW i8 Error', msg);
    }
  }

  private async loadRoadTrafficCars(): Promise<void> {
    const specs = [
      {
        id: 'dodge_charger',
        url: '/assets/aistudio/dodgeChargerByDavidSirera4b80hRVxqvvModel_d8e6dfa2.js',
        targetLen: 4.65,
      },
      {
        id: 'police_car',
        url: '/assets/aistudio/policeCarByQuaterniusBwwnUrWGmVModel_de7ed975.js',
        targetLen: 4.45,
      },
      {
        id: 'mazda_rx7',
        url: '/assets/aistudio/mazdaRX7ByIvOfficialSnIoWlh7S2Model_c6ac2c15.js',
        targetLen: 4.35,
      },
      {
        id: 'lambo_aventador',
        url: '/assets/aistudio/cARModelByIgnitionLabs5zUWP5UsLgModel_8e96fddc.js',
        targetLen: 4.65,
      },
    ];

    const results = await Promise.allSettled(
      specs.map((spec) => this.buildRoadTrafficCar(spec.id, spec.url, spec.targetLen))
    );
    if (this.disposed) return;

    for (const r of results) {
      if (r.status === 'fulfilled' && r.value) {
        r.value.group.visible = false;
        this.scene.add(r.value.group);
        this.roadCarPool.push(r.value);
      }
    }

    if (this.roadCarPool.length === 0) return;

    // Immediately launch cars on both lanes so player sees two-way traffic with spinning wheels
    const lane0CarIdx = 0;
    this.assignRoadLaneCar(0, lane0CarIdx, 24, 14.5);

    if (this.roadCarPool.length > 1) {
      const lane1CarIdx = 1;
      this.assignRoadLaneCar(1, lane1CarIdx, -36, 15.8);
    }
    this.roadCarCursor = Math.min(2, this.roadCarPool.length) % this.roadCarPool.length;
  }

  private async buildRoadTrafficCar(
    id: string,
    url: string,
    targetLen: number
  ): Promise<{
    id: string;
    group: THREE.Group;
    wheels: Array<{ pivot: THREE.Group; radius: number }>;
    inUse: boolean;
  } | null> {
    try {
      const res = await fetch(url);
      if (!res.ok) throw new Error(`HTTP ${res.status} while loading ${id}`);
      const text = await res.text();
      if (this.disposed) return null;

      const dataIdx = text.indexOf('DATA');
      if (dataIdx < 0) throw new Error(`${id} GLB DATA payload not found`);
      const eqIdx = text.indexOf('=', dataIdx);
      if (eqIdx < 0) throw new Error(`${id} GLB DATA assignment not found`);
      let qStart = eqIdx + 1;
      while (qStart < text.length && /\s/.test(text[qStart])) qStart++;
      const quote = text[qStart];
      if (quote !== '"' && quote !== "'") throw new Error(`${id} GLB DATA quote delimiter not found`);
      const b64Start = qStart + 1;
      const b64End = text.indexOf(quote, b64Start);
      if (b64End < 0) throw new Error(`${id} GLB DATA payload unterminated`);

      const binStr = atob(text.slice(b64Start, b64End));
      const bytes = new Uint8Array(binStr.length);
      for (let i = 0; i < binStr.length; i++) {
        bytes[i] = binStr.charCodeAt(i);
      }

      const loader = new GLTFLoader();
      const gltf = await loader.parseAsync(bytes.buffer, '');
      if (this.disposed) return null;

      const proto = gltf.scene;
      proto.updateMatrixWorld(true);
      const rawBox = new THREE.Box3().setFromObject(proto);
      const rawDim = rawBox.getSize(new THREE.Vector3());
      const rawC = rawBox.getCenter(new THREE.Vector3());
      const ref = Math.max(rawDim.x, rawDim.y, rawDim.z) || 1;
      const s = targetLen / ref;

      const carRoot = new THREE.Group();
      carRoot.name = `road_${id}`;
      proto.position.set(-rawC.x * s, -rawBox.min.y * s, -rawC.z * s);
      proto.scale.setScalar(s);
      carRoot.add(proto);
      carRoot.updateMatrixWorld(true);

      // Extract wheel objects cleanly without descending into a wheel's own sub-meshes
      const wheelObjs: THREE.Object3D[] = [];
      const isWheelName = (name: string) => /wheel|^circle/i.test(name);
      const collectWheels = (node: THREE.Object3D) => {
        for (let i = 0; i < node.children.length; i++) {
          const ch = node.children[i];
          if (isWheelName(ch.name)) {
            wheelObjs.push(ch);
          } else {
            collectWheels(ch);
          }
        }
      };
      collectWheels(proto);

      const wheels: Array<{ pivot: THREE.Group; radius: number }> = [];
      for (const wObj of wheelObjs) {
        const wb = new THREE.Box3().setFromObject(wObj);
        if (wb.isEmpty()) continue;
        const wc = wb.getCenter(new THREE.Vector3());
        const radius = Math.max((wb.max.y - wb.min.y) * 0.5, 0.24);
        const pivot = new THREE.Group();
        pivot.position.copy(wc);
        carRoot.add(pivot);
        pivot.attach(wObj);
        wheels.push({ pivot, radius });
      }

      // Statically batch remaining body/chassis meshes by material (minimal draw calls, zero shadows)
      mergeStaticGroupByMaterial(proto, {
        castShadow: false,
        receiveShadow: false,
        frustumCulled: true,
      });

      carRoot.traverse((obj) => {
        const m = obj as THREE.Mesh;
        if (!m.isMesh) return;
        m.castShadow = false;
        m.receiveShadow = false;
        m.frustumCulled = true;
        const mats = Array.isArray(m.material) ? m.material : [m.material];
        for (const mat of mats) {
          if (!mat) continue;
          const std = mat as THREE.MeshStandardMaterial;
          if ('envMap' in std) {
            std.envMap = this.scene.environment;
            std.envMapIntensity =
              std.roughness !== undefined && std.roughness > 0.78 && (std.metalness ?? 0) < 0.15
                ? 0.18
                : 1.1;
          }
          if (id === 'dodge_charger') {
            if (std.name === 'tire') {
              std.color.setHex(0x14161a);
              std.roughness = 0.94;
              std.metalness = 0.0;
              std.envMapIntensity = 0.12;
            } else if (std.name === 'grey') {
              std.color.setHex(0x707985);
              std.metalness = 0.68;
              std.roughness = 0.36;
              std.envMapIntensity = 0.65;
            } else if (std.name === 'black' || std.name === 'really_Black') {
              std.color.setHex(0x111317);
              std.envMapIntensity = 0.18;
            } else if (std.name === 'glass') {
              std.color.setHex(0x14222f);
              std.roughness = 0.08;
              std.metalness = 0.85;
              std.envMapIntensity = 0.95;
            }
          }
          if ('emissive' in std) {
            if (std.name === 'red_light' || std.name === 'TailLights' || std.name === 'Emission.001') {
              std.emissive.setHex(0xef4444);
              std.emissiveIntensity = 1.6;
            } else if (std.name === 'Headlights' || std.name === 'WhiteLights') {
              std.emissive.setHex(0xfef9c3);
              std.emissiveIntensity = 1.4;
            } else if (std.name === 'BlueLights') {
              std.emissive.setHex(0x3b82f6);
              std.emissiveIntensity = 2.0;
            }
          }
        }
      });

      return { id, group: carRoot, wheels, inUse: false };
    } catch (err) {
      console.error(`Road car ${id} load failed:`, err);
      return null;
    }
  }

  private assignRoadLaneCar(laneIdx: number, carIdx: number, startX: number, speed: number): void {
    const lane = this.roadLanes[laneIdx];
    const car = this.roadCarPool[carIdx];
    if (!lane || !car) return;
    car.inUse = true;
    lane.carIdx = carIdx;
    lane.speed = speed;
    lane.currentSpeed = speed;
    lane.pauseTimer = 0;
    lane.blockedByPlayer = false;
    lane.hornTimer = 0;
    lane.hornCount = 0;
    car.group.position.set(startX, -0.008, lane.z);
    car.group.rotation.y = lane.dir > 0 ? Math.PI / 2 : -Math.PI / 2;
    car.group.visible = true;
  }

  private updateRoadTrafficCars(dt: number): void {
    if (this.roadCarPool.length === 0) return;
    for (let li = 0; li < this.roadLanes.length; li++) {
      const lane = this.roadLanes[li];
      if (lane.carIdx >= 0) {
        const car = this.roadCarPool[lane.carIdx];
        const px = this.player.pos.x;
        const pz = this.player.pos.z;
        const aheadDist = (px - car.group.position.x) * lane.dir;
        const inLane = this.gameStarted && Math.abs(pz - lane.z) < 2.25;
        const blocked = inLane && aheadDist > -0.25 && aheadDist < 14.5;

        if (blocked) {
          const stopGap = 4.6;
          if (aheadDist <= stopGap) {
            lane.currentSpeed = 0;
          } else {
            const targetSpeed = lane.speed * Math.min(1, (aheadDist - stopGap) / (14.5 - stopGap));
            lane.currentSpeed = THREE.MathUtils.damp(lane.currentSpeed, targetSpeed, 9.5, dt);
            if (lane.currentSpeed < 0.25) lane.currentSpeed = 0;
          }

          const pitch =
            car.id === 'police_car'
              ? 0.93
              : car.id === 'mazda_rx7'
                ? 1.07
                : car.id === 'lambo_aventador'
                  ? 1.12
                  : 0.98;
          if (!lane.blockedByPlayer) {
            lane.blockedByPlayer = true;
            lane.hornCount = 1;
            SFX.carHorn('short', pitch);
            lane.hornTimer = 1.65 + Math.random() * 0.9;
          } else {
            lane.hornTimer -= dt;
            if (lane.hornTimer <= 0) {
              SFX.carHorn(lane.hornCount % 2 === 1 ? 'double' : 'short', pitch);
              lane.hornCount++;
              lane.hornTimer = 1.85 + Math.random() * 1.15;
            }
          }
        } else {
          lane.blockedByPlayer = false;
          lane.hornTimer = 0;
          lane.currentSpeed = THREE.MathUtils.damp(lane.currentSpeed, lane.speed, 3.0, dt);
        }

        let moveDist = Math.max(0, lane.currentSpeed * dt);
        if (blocked) {
          const maxForward = Math.max(0, aheadDist - 4.4);
          if (moveDist > maxForward) {
            moveDist = maxForward;
            lane.currentSpeed = 0;
          }
        }
        car.group.position.x += lane.dir * moveDist;

        for (let wi = 0; wi < car.wheels.length; wi++) {
          const w = car.wheels[wi];
          w.pivot.rotation.x += moveDist / w.radius;
        }
        if (
          (lane.dir < 0 && car.group.position.x < -94) ||
          (lane.dir > 0 && car.group.position.x > 94)
        ) {
          car.group.visible = false;
          car.inUse = false;
          lane.carIdx = -1;
          lane.blockedByPlayer = false;
          lane.pauseTimer = 1.0 + Math.random() * 1.4;
        }
      } else {
        lane.pauseTimer -= dt;
        if (lane.pauseTimer <= 0) {
          let chosenIdx = -1;
          for (let k = 0; k < this.roadCarPool.length; k++) {
            const probe = (this.roadCarCursor + k) % this.roadCarPool.length;
            if (!this.roadCarPool[probe].inUse) {
              chosenIdx = probe;
              this.roadCarCursor = (probe + 1) % this.roadCarPool.length;
              break;
            }
          }
          if (chosenIdx >= 0) {
            this.assignRoadLaneCar(
              li,
              chosenIdx,
              lane.dir > 0 ? -94 : 94,
              13.5 + Math.random() * 4.5
            );
          } else {
            lane.pauseTimer = 0.5;
          }
        }
      }
    }
  }

  private setupCheapRoadWalkers(): void {
    const torsoGeo = new THREE.BoxGeometry(0.42, 0.56, 0.24);
    const headGeo = new THREE.BoxGeometry(0.26, 0.27, 0.26);
    const hairGeo = new THREE.BoxGeometry(0.275, 0.09, 0.275);
    const armGeo = new THREE.BoxGeometry(0.14, 0.5, 0.14);
    const legGeo = new THREE.BoxGeometry(0.17, 0.66, 0.18);
    armGeo.translate(0, -0.22, 0);
    legGeo.translate(0, -0.33, 0);

    const pantsMat = new THREE.MeshLambertMaterial({ color: 0x1e293b });
    const hairMat = new THREE.MeshLambertMaterial({ color: 0x171717 });
    const skinMats = [
      new THREE.MeshLambertMaterial({ color: 0xf1c27d }),
      new THREE.MeshLambertMaterial({ color: 0xd9a066 }),
      new THREE.MeshLambertMaterial({ color: 0xe0ac69 }),
      new THREE.MeshLambertMaterial({ color: 0xc68642 }),
    ];
    const shirtColors = [0xdc2626, 0x2563eb, 0xca8a04, 0x059669];
    const shirtMats = shirtColors.map((c) => new THREE.MeshLambertMaterial({ color: c }));

    this.cheapWalkerDisposables.push(
      torsoGeo,
      headGeo,
      hairGeo,
      armGeo,
      legGeo,
      pantsMat,
      hairMat,
      ...skinMats,
      ...shirtMats
    );

    // 4 lightweight roadside walkers on the store-side curb/shoulder (Z ≈ 42.0..42.4)
    const configs: Array<{ x: number; z: number; dir: 1 | -1; speed: number }> = [
      { x: -24, z: 42.0, dir: 1, speed: 1.38 },
      { x: 18, z: 42.35, dir: -1, speed: 1.46 },
      { x: -56, z: 42.35, dir: 1, speed: 1.32 },
      { x: 52, z: 42.0, dir: -1, speed: 1.52 },
    ];

    configs.forEach((cfg, idx) => {
      const group = new THREE.Group();
      const skinM = skinMats[idx % skinMats.length];
      const shirtM = shirtMats[idx % shirtMats.length];

      const torso = new THREE.Mesh(torsoGeo, shirtM);
      torso.position.y = 0.96;
      torso.castShadow = false;
      torso.receiveShadow = false;

      const head = new THREE.Mesh(headGeo, skinM);
      head.position.y = 1.41;
      head.castShadow = false;
      head.receiveShadow = false;

      const hair = new THREE.Mesh(hairGeo, hairMat);
      hair.position.y = 1.54;

      const legL = new THREE.Group();
      legL.position.set(0.11, 0.68, 0);
      legL.add(new THREE.Mesh(legGeo, pantsMat));

      const legR = new THREE.Group();
      legR.position.set(-0.11, 0.68, 0);
      legR.add(new THREE.Mesh(legGeo, pantsMat));

      const armL = new THREE.Group();
      armL.position.set(0.29, 1.18, 0);
      armL.add(new THREE.Mesh(armGeo, shirtM));

      const armR = new THREE.Group();
      armR.position.set(-0.29, 1.18, 0);
      armR.add(new THREE.Mesh(armGeo, shirtM));

      group.add(torso, head, hair, legL, legR, armL, armR);
      group.position.set(cfg.x, -0.04, cfg.z);
      group.rotation.y = cfg.dir > 0 ? Math.PI / 2 : -Math.PI / 2;
      this.scene.add(group);

      this.cheapRoadWalkers.push({
        group,
        legL,
        legR,
        armL,
        armR,
        dir: cfg.dir,
        speed: cfg.speed,
        phase: idx * 1.4,
      });
    });
  }

  private updateCheapRoadWalkers(dt: number): void {
    for (let i = 0; i < this.cheapRoadWalkers.length; i++) {
      const w = this.cheapRoadWalkers[i];
      w.group.position.x += w.dir * w.speed * dt;
      if (w.dir > 0 && w.group.position.x > 78) {
        w.group.position.x = -78;
      } else if (w.dir < 0 && w.group.position.x < -78) {
        w.group.position.x = 78;
      }
      w.phase += dt * w.speed * 4.4;
      const swing = Math.sin(w.phase) * 0.56;
      w.legL.rotation.x = swing;
      w.legR.rotation.x = -swing;
      w.armL.rotation.x = -swing * 0.72;
      w.armR.rotation.x = swing * 0.72;
    }
  }

  // =========================================================
  // CCTV RIGS & HARDWARE-SCISSOR RENDERING
  // =========================================================
  private setupCCTVRigs(): void {
    const housingMat = new THREE.MeshStandardMaterial({
      color: 0xe2e8f0,
      roughness: 0.32,
      metalness: 0.35,
    });
    const mountMat = new THREE.MeshStandardMaterial({
      color: 0x1e293b,
      roughness: 0.45,
      metalness: 0.72,
    });
    const hoodMat = new THREE.MeshStandardMaterial({
      color: 0x0f172a,
      roughness: 0.5,
      metalness: 0.4,
    });
    const lensGlassMat = new THREE.MeshPhysicalMaterial({
      color: 0x090d16,
      roughness: 0.08,
      metalness: 0.85,
      clearcoat: 1.0,
    });
    const recLedMat = new THREE.MeshBasicMaterial({ color: 0xff2424 });

    this.cctvRigs = CCTV_SPECS.map((spec) => {
      const root = new THREE.Group();
      this.scene.add(root);
      const [mx, my, mz] = spec.mountPos;
      const [ax, ay, az] = spec.armVec;

      const wallNormal = new THREE.Vector3(ax, 0, az).normalize();
      const plate = new THREE.Mesh(new THREE.BoxGeometry(0.18, 0.18, 0.03), mountMat);
      plate.position.set(mx, my, mz);
      plate.lookAt(mx + wallNormal.x, my, mz + wallNormal.z);
      root.add(plate);

      for (const bx of [-0.06, 0.06]) {
        for (const by of [-0.06, 0.06]) {
          const bolt = new THREE.Mesh(
            new THREE.CylinderGeometry(0.01, 0.01, 0.04, 8),
            this.mats.chrome
          );
          bolt.rotation.x = Math.PI / 2;
          bolt.position.set(bx, by, 0.01);
          plate.add(bolt);
        }
      }

      const armLen = Math.hypot(ax, ay, az);
      const armMesh = new THREE.Mesh(
        new THREE.CylinderGeometry(0.028, 0.032, armLen, 10),
        this.mats.aluminum
      );
      armMesh.position.set(mx + ax * 0.5, my + ay * 0.5, mz + az * 0.5);
      this._cctvArmEnd.set(mx + ax, my + ay, mz + az);
      armMesh.quaternion.setFromUnitVectors(
        this._worldUpAxis,
        this._cctvArmEnd.clone().sub(new THREE.Vector3(mx, my, mz)).normalize()
      );
      root.add(armMesh);

      const knuckle = new THREE.Mesh(new THREE.SphereGeometry(0.046, 12, 10), mountMat);
      knuckle.position.copy(this._cctvArmEnd);
      root.add(knuckle);

      const headGroup = new THREE.Group();
      headGroup.position.copy(this._cctvArmEnd);
      root.add(headGroup);

      const body = new THREE.Mesh(new THREE.BoxGeometry(0.15, 0.135, 0.3), housingMat);
      body.position.set(0, 0.03, 0.11);
      headGroup.add(body);

      const hood = new THREE.Mesh(new THREE.BoxGeometry(0.175, 0.025, 0.35), hoodMat);
      hood.position.set(0, 0.105, 0.14);
      headGroup.add(hood);

      const rearCap = new THREE.Mesh(new THREE.CylinderGeometry(0.055, 0.06, 0.06, 12), mountMat);
      rearCap.rotation.x = Math.PI / 2;
      rearCap.position.set(0, 0.03, -0.05);
      headGroup.add(rearCap);

      const bezel = new THREE.Mesh(new THREE.CylinderGeometry(0.068, 0.072, 0.05, 16), hoodMat);
      bezel.rotation.x = Math.PI / 2;
      bezel.position.set(0, 0.03, 0.27);
      headGroup.add(bezel);

      const irRing = new THREE.Mesh(
        new THREE.TorusGeometry(0.048, 0.008, 8, 18),
        this.mats.steelDark
      );
      irRing.position.set(0, 0.03, 0.296);
      headGroup.add(irRing);

      const lens = new THREE.Mesh(new THREE.SphereGeometry(0.038, 14, 10), lensGlassMat);
      lens.scale.set(1, 1, 0.55);
      lens.position.set(0, 0.03, 0.292);
      headGroup.add(lens);

      const recLed = new THREE.Mesh(new THREE.SphereGeometry(0.012, 8, 8), recLedMat);
      recLed.position.set(0.045, -0.022, 0.285);
      headGroup.add(recLed);

      const cam = new THREE.PerspectiveCamera(spec.fov, 16 / 9, 0.25, 65);
      const rig: CCTVRigRuntime = {
        spec,
        root,
        headGroup,
        recLed,
        cam,
        panOffset: 0,
        zoomFov: spec.fov,
        sweepDir: 1,
      };
      this.syncCCTVCamTransform(rig);
      return rig;
    });
  }

  private syncCCTVCamTransform(rig: CCTVRigRuntime): void {
    const [tx, ty, tz] = rig.spec.target;
    const dx = tx - rig.headGroup.position.x;
    const dz = tz - rig.headGroup.position.z;
    const distXZ = Math.hypot(dx, dz) || 1;
    const baseAng = Math.atan2(dx, dz);
    const finalAng = baseAng + rig.panOffset;
    this._cctvLookPt.set(
      rig.headGroup.position.x + Math.sin(finalAng) * distXZ,
      ty,
      rig.headGroup.position.z + Math.cos(finalAng) * distXZ
    );
    rig.headGroup.lookAt(this._cctvLookPt);
    rig.headGroup.getWorldDirection(this._cctvFwd);
    rig.cam.position.copy(rig.headGroup.position).addScaledVector(this._cctvFwd, 0.34);
    rig.cam.lookAt(this._cctvLookPt);
    if (Math.abs(rig.cam.fov - rig.zoomFov) > 0.1) {
      rig.cam.fov = rig.zoomFov;
      rig.cam.updateProjectionMatrix();
    }
  }

  private renderCCTVLiveViewports(vpEl: HTMLElement): boolean {
    const rect = vpEl.getBoundingClientRect();
    const clipRect = this.cctvClipHostEl ? this.cctvClipHostEl.getBoundingClientRect() : rect;
    const left = Math.max(rect.left, clipRect.left, 0);
    const top = Math.max(rect.top, clipRect.top, 0);
    const right = Math.min(rect.right, clipRect.right, window.innerWidth);
    const bottom = Math.min(rect.bottom, clipRect.bottom, window.innerHeight);
    const w = right - left;
    const h = bottom - top;
    if (w < 12 || h < 12) return false;

    const prevShadowAuto = this.renderer.shadowMap.autoUpdate;

    // First render the live 3D store background behind the focused PC window
    this.renderer.setScissorTest(false);
    this.renderer.setViewport(0, 0, window.innerWidth, window.innerHeight);
    this.renderer.render(this.scene, this.camera);

    // Then scissor-render live CCTV feeds exclusively inside #cctv-viewport
    this.renderer.setScissorTest(true);
    if (this.cctvSelectedCam === -1) {
      const hw = w * 0.5;
      const hh = h * 0.5;
      const quadAspect = Math.max(0.4, hw / Math.max(1, hh));
      for (let i = 0; i < 4; i++) {
        const rig = this.cctvRigs[i];
        const qx = left + (i % 2) * hw;
        const row = i < 2 ? 0 : 1;
        const qy = window.innerHeight - (top + (row + 1) * hh);
        this.renderer.shadowMap.autoUpdate = i === 0 ? prevShadowAuto : false;
        if (Math.abs(rig.cam.aspect - quadAspect) > 0.005) {
          rig.cam.aspect = quadAspect;
          rig.cam.updateProjectionMatrix();
        }
        this.syncCCTVCamTransform(rig);
        rig.headGroup.visible = false;
        this.renderer.setViewport(qx, qy, hw, hh);
        this.renderer.setScissor(qx, qy, hw, hh);
        this.renderer.clearDepth();
        this.renderer.render(this.scene, rig.cam);
        rig.headGroup.visible = true;
      }
    } else {
      const rig = this.cctvRigs[this.cctvSelectedCam] || this.cctvRigs[0];
      const singleAspect = Math.max(0.4, w / Math.max(1, h));
      if (Math.abs(rig.cam.aspect - singleAspect) > 0.005) {
        rig.cam.aspect = singleAspect;
        rig.cam.updateProjectionMatrix();
      }
      this.syncCCTVCamTransform(rig);
      rig.headGroup.visible = false;
      const glY = window.innerHeight - (top + h);
      this.renderer.setViewport(left, glY, w, h);
      this.renderer.setScissor(left, glY, w, h);
      this.renderer.clearDepth();
      this.renderer.render(this.scene, rig.cam);
      rig.headGroup.visible = true;
    }

    this.renderer.shadowMap.autoUpdate = prevShadowAuto;
    this.renderer.setScissorTest(false);
    this.renderer.setViewport(0, 0, window.innerWidth, window.innerHeight);
    return true;
  }

  // =========================================================
  // CONTROLS, RAYCASTER, COLLISION & DOUBLE-STORY ELEVATION
  // =========================================================
  private getSurfaceHeightAt(x: number, z: number, curFootY: number): number {
    for (let i = 0; i < (this.purzaWorld.stairs || []).length; i++) {
      const st = this.purzaWorld.stairs[i];
      if (
        x >= st.minX - 0.14 &&
        x <= st.maxX + 0.14 &&
        z <= st.startZ + 0.35 &&
        z >= st.endZ - 0.35
      ) {
        if (z >= st.startZ - 2.3 || curFootY >= 1.1) {
          const t = THREE.MathUtils.clamp((st.startZ - z) / (st.startZ - st.endZ), 0, 1);
          return st.startY + t * (st.endY - st.startY);
        }
      }
    }
    if (curFootY >= 2.8) {
      for (let i = 0; i < (this.purzaWorld.upperDecks || []).length; i++) {
        const d = this.purzaWorld.upperDecks[i];
        if (x >= d.minX - 0.2 && x <= d.maxX + 0.2 && z >= d.minZ - 0.2 && z <= d.maxZ + 0.2) {
          return d.y;
        }
      }
    }
    return 0;
  }

  private resolveCollisions(pos: THREE.Vector3, radius: number): void {
    const footY = pos === this.player.pos ? Math.max(0, pos.y - 1.65) : 0;
    const headY = footY + 1.75;
    for (let pass = 0; pass < 2; pass++) {
      for (let i = 0; i < this.colliders.length; i++) {
        const c = this.colliders[i];
        if (c.disabled) continue;
        if (headY <= c.minY + 0.08 || footY >= c.maxY - 0.12) continue;
        const closestX = Math.max(c.minX, Math.min(pos.x, c.maxX));
        const closestZ = Math.max(c.minZ, Math.min(pos.z, c.maxZ));
        const dx = pos.x - closestX;
        const dz = pos.z - closestZ;
        const distSq = dx * dx + dz * dz;
        if (distSq < radius * radius) {
          const dist = Math.sqrt(distSq);
          if (dist > 0.0001) {
            const push = radius - dist;
            pos.x += (dx / dist) * push;
            pos.z += (dz / dist) * push;
          } else {
            const l = Math.abs(pos.x - c.minX);
            const r = Math.abs(c.maxX - pos.x);
            const t = Math.abs(pos.z - c.minZ);
            const b = Math.abs(c.maxZ - pos.z);
            const m = Math.min(l, r, t, b);
            if (m === l) pos.x = c.minX - radius;
            else if (m === r) pos.x = c.maxX + radius;
            else if (m === t) pos.z = c.minZ - radius;
            else pos.z = c.maxZ + radius;
          }
        }
      }
      if (footY < 3.6) {
        for (let i = 0; i < this.circleColliders.length; i++) {
          const cc = this.circleColliders[i];
          const dx = pos.x - cc.x;
          const dz = pos.z - cc.z;
          const minDist = cc.r + radius;
          const distSq = dx * dx + dz * dz;
          if (distSq < minDist * minDist) {
            const dist = Math.sqrt(distSq);
            if (dist > 0.0001) {
              const push = minDist - dist;
              pos.x += (dx / dist) * push;
              pos.z += (dz / dist) * push;
            } else {
              pos.x = cc.x + minDist;
            }
          }
        }
      }
      if (pos === this.player.pos && footY < 1.2 && pos.z > 40.5) {
        for (let li = 0; li < this.roadLanes.length; li++) {
          const lane = this.roadLanes[li];
          if (lane.carIdx < 0) continue;
          const car = this.roadCarPool[lane.carIdx];
          if (!car || !car.group.visible) continue;
          const cx = car.group.position.x;
          const cz = lane.z;
          const closestX = Math.max(cx - 2.45, Math.min(pos.x, cx + 2.45));
          const closestZ = Math.max(cz - 1.12, Math.min(pos.z, cz + 1.12));
          const dx = pos.x - closestX;
          const dz = pos.z - closestZ;
          const distSq = dx * dx + dz * dz;
          if (distSq < radius * radius) {
            const dist = Math.sqrt(distSq);
            if (dist > 0.0001) {
              const push = radius - dist;
              pos.x += (dx / dist) * push;
              pos.z += (dz / dist) * push;
            } else {
              pos.z = pos.z >= cz ? cz + 1.12 + radius : cz - 1.12 - radius;
            }
          }
        }
      }
    }
  }

  private updateInteractionTarget(): void {
    this.raycaster.setFromCamera(this.centerNDC, this.camera);
    const hits = this.raycaster.intersectObjects(this.interactables, false);
    let nextLabel: string | null = null;
    if (hits.length > 0 && hits[0].object.userData.interact) {
      this.activeInteract = hits[0].object.userData.interact as InteractableEntry;
      nextLabel = this.activeInteract.getLabel();
    } else {
      this.activeInteract = null;
    }
    if (nextLabel !== this.lastInteractLabel) {
      this.lastInteractLabel = nextLabel;
      this.emitSnapshot();
    }
  }

  triggerAction(): void {
    this.interactPulse = 1.0;
    if (this.activeInteract) this.activeInteract.onUse();
  }

  setJoystickInput(x: number, y: number): void {
    this.joyInput.x = x;
    this.joyInput.y = y;
  }

  addLookDelta(dx: number, dy: number, isTouch = false): void {
    const sens = (isTouch ? 0.0046 : 0.0038) * this.sensitivity;
    this.player.yaw -= dx * sens;
    this.player.pitch = THREE.MathUtils.clamp(this.player.pitch - dy * sens, -1.25, 1.25);
  }

  clearInputs(): void {
    this.joyInput.x = 0;
    this.joyInput.y = 0;
    for (const k in this.keys) this.keys[k] = false;
  }

  // =========================================================
  // PUBLIC API FOR REACT COMPONENTS
  // =========================================================
  startGame(): void {
    ensureAudio();
    this.gameStarted = true;
    if (this.marketingOrders.length === 0) {
      this.pushGeneratedMarketingOrders(1, true);
      this.incomingOrderTimer = 18 + Math.random() * 8;
    }
    this.updateMonitorScreens();
    this.emitSnapshot();
    this.cb.onToast('Purza Point Auto Mart mein khush amdeed! Top-Left New Order check karein.');
  }

  setFullscreenFlag(active: boolean): void {
    this.isFullscreen = active;
    this.emitSnapshot();
  }

  toggleMute(): void {
    setAudioMuted(!isAudioMuted());
    this.emitSnapshot();
  }

  private requestShadowUpdate(): void {
    if (!this.isSoftwareGl && this.quality !== 'low' && this.renderer.shadowMap.enabled) {
      this.renderer.shadowMap.needsUpdate = true;
    }
  }

  private applyShowroomLights(): void {
    const boost = Boolean(this.gameState.showroomLightsBoost);
    this.renderer.toneMappingExposure = boost ? 1.15 : 1.04;
    if (this.purzaWorld.hemi) {
      this.purzaWorld.hemi.intensity = (boost ? 0.74 : 0.6) * Math.PI;
    }
    if (this.worldSun) {
      this.worldSun.intensity = (boost ? 1.15 : 0.98) * Math.PI;
    }
    if (this.purzaWorld.plateRingMat) {
      this.purzaWorld.plateRingMat.color.setHex(boost ? 0xff9d00 : 0xd97706);
    }
    const envIntensity = boost ? 1.7 : 1.25;
    for (const mat of this.showroomBmwMaterials) {
      mat.envMapIntensity = envIntensity;
    }
  }

  applyQuality(q: QualityPreset, emit = true): void {
    this.quality = q;
    const dpr = window.devicePixelRatio || 1;
    this.purzaWorld.setQuality(q === 'low' ? 'low' : 'high');
    this.renderer.shadowMap.autoUpdate = false;

    let targetShadowSize = 1024;
    if (this.isSoftwareGl || q === 'low') {
      this.renderer.setPixelRatio(this.isSoftwareGl ? 1 : Math.min(dpr, 0.85));
      this.renderer.shadowMap.enabled = false;
      if (this.worldSun) this.worldSun.castShadow = false;
    } else if (q === 'medium') {
      this.renderer.setPixelRatio(Math.min(dpr, 1.0));
      this.renderer.shadowMap.enabled = true;
      this.renderer.shadowMap.type = THREE.PCFShadowMap;
      this.shadowRefreshInterval = 0.25; // 4 Hz smart cadence
      targetShadowSize = 1024;
      if (this.worldSun) this.worldSun.castShadow = true;
    } else {
      this.renderer.setPixelRatio(Math.min(dpr, 1.35));
      this.renderer.shadowMap.enabled = true;
      this.renderer.shadowMap.type = THREE.PCFShadowMap;
      this.shadowRefreshInterval = 0.10; // 10 Hz crisp cadence
      targetShadowSize = 2048;
      if (this.worldSun) this.worldSun.castShadow = true;
    }

    if (
      this.worldSun &&
      this.worldSun.castShadow &&
      (this.worldSun.shadow.mapSize.x !== targetShadowSize ||
        this.worldSun.shadow.mapSize.y !== targetShadowSize)
    ) {
      this.worldSun.shadow.mapSize.set(targetShadowSize, targetShadowSize);
      this.worldSun.shadow.map?.dispose();
      this.worldSun.shadow.map = null;
    }

    const allowCast = !this.isSoftwareGl && q !== 'low';
    this.showroomCarsGroup?.traverse((obj) => {
      const m = obj as THREE.Mesh;
      if (m.isMesh) m.castShadow = allowCast;
    });
    for (const tt of this.purzaWorld.turntables || []) {
      const carObj = tt.group.getObjectByName('showroom_bmw_i8');
      carObj?.traverse((obj) => {
        const m = obj as THREE.Mesh;
        if (m.isMesh) m.castShadow = allowCast;
      });
    }
    this.requestShadowUpdate();
    this.renderer.setSize(window.innerWidth, window.innerHeight);
    if (emit) this.emitSnapshot();
  }

  setSensitivity(val: number): void {
    this.sensitivity = THREE.MathUtils.clamp(val, 0.4, 2.2);
    this.emitSnapshot();
  }

  toggleAutoCashier(): void {
    this.gameState.autoCashier = !this.gameState.autoCashier;
    this.save();
    SFX.beep();
    this.cb.onToast(
      this.gameState.autoCashier ? 'Auto Cashier ON!' : 'Auto Cashier OFF (Manual billing)'
    );
    this.emitSnapshot();
  }

  toggleAutoWorker(): void {
    this.gameState.autoWorker = !this.gameState.autoWorker;
    this.save();
    SFX.beep();
    this.cb.onToast(
      this.gameState.autoWorker
        ? 'Auto Worker ON! Boxes khud shelf par set karega.'
        : 'Auto Worker OFF (Boxes khud rakhein)'
    );
    this.emitSnapshot();
  }

  toggleWorkerBuiltinAnim(): void {
    this.gameState.workerUseBuiltinAnim = !this.gameState.workerUseBuiltinAnim;
    this.save();
    this.rebuildWorkerNPC();
    this.renderRealThumbnail('char_worker');
    SFX.beep();
    this.cb.onToast(
      this.gameState.workerUseBuiltinAnim
        ? 'Worker Built-in Animation ON (GLB par bhi Worker ki apni walk & box-carry chalegi!)'
        : 'Worker GLB Clips Mode ON (GLB ki apni animation clips chalengi)'
    );
    this.emitSnapshot();
  }

  nextDay(): void {
    this.gameState.day++;
    this.gameState.dayTime = 9 * 60;
    this.gameState.todaySales = 0;
    this.gameState.todayProfit = 0;
    this.gameState.todayCustomers = 0;
    this.gameState.todayLost = 0;
    this.save();
    this.updateMonitorScreens();
    this.cb.onToast(`Day ${this.gameState.day} shuru ho gaya!`);
    this.emitSnapshot();
  }

  resetPlayerPosition(): void {
    this.player.pos.set(
      this.purzaWorld.spawn.x,
      this.purzaWorld.spawn.y,
      this.purzaWorld.spawn.z
    );
    this.player.yaw = this.purzaWorld.spawn.yaw || 0;
    this.player.pitch = -0.02;
  }

  resetGameSave(): void {
    clearSavedGameState();
    this.gameState = createDefaultState();
    this.truckLoadedBoxes = [];
    PARTS_CATALOG.forEach((p) => {
      this.refreshShelfSlot(p.id);
      this.refreshStoreRackSlot(p.id);
    });
    this.syncTruckCargoCrates();
    this.updateMonitorScreens();
    this.cb.onToast('Game save reset ho gayi!');
    this.emitSnapshot();
  }

  dropHeldBox(): void {
    if (!this.heldBox) return;
    const dropX = this.player.pos.x - Math.sin(this.player.yaw) * 0.65;
    const dropZ = this.player.pos.z - Math.cos(this.player.yaw) * 0.65;
    this.spawnDroppedBox(this.heldBox.partId, this.heldBox.qty, dropX, dropZ);
    this.heldBox = null;
    this.syncCarryVisuals();
    SFX.place();
    this.emitSnapshot();
  }

  // Cart & Orders
  addToCart(partId: string, count = 1): void {
    const ex = this.pcCart.find((i) => i.partId === partId);
    if (ex) ex.qty += count;
    else this.pcCart.push({ partId, qty: count });
    SFX.beep();
    this.cb.onToast(`${PARTS_BY_ID[partId]?.name || partId} box cart mein add ho gaya!`);
    this.emitSnapshot();
  }

  stepCartItem(idx: number, delta: number): void {
    if (!this.pcCart[idx]) return;
    this.pcCart[idx].qty += delta;
    if (this.pcCart[idx].qty <= 0) this.pcCart.splice(idx, 1);
    SFX.beep();
    this.emitSnapshot();
  }

  removeCartItem(idx: number): void {
    this.pcCart.splice(idx, 1);
    SFX.beep();
    this.emitSnapshot();
  }

  buyInstantBox(partId: string): void {
    const p = PARTS_BY_ID[partId];
    if (!p) return;
    const cost = p.wholesale * p.boxQty;
    if (this.gameState.cash < cost) {
      this.cb.onToast('Cash kam hai!');
      SFX.error();
      return;
    }
    this.gameState.cash -= cost;
    const order: WholesaleOrder = {
      id: 'ORD-' + Math.floor(1000 + Math.random() * 9000),
      items: [{ partId: p.id, qty: 1 }],
      eta: 6.5,
      totalEta: 6.5,
      status: 'Rider Aa Raha Hai',
    };
    this.wholesaleOrders.push(order);
    SFX.cash();
    this.save();
    this.updateMonitorScreens();
    this.cb.onToast(`1 Box ${p.name} order ho gaya! Rider 7 sec mein pahunchega.`);
    this.emitSnapshot();
  }

  placeCartOrder(): boolean {
    if (this.pcCart.length === 0) return false;
    const total = this.pcCart.reduce((s, it) => {
      const p = PARTS_BY_ID[it.partId];
      return s + (p ? p.wholesale * p.boxQty * it.qty : 0);
    }, 0);
    if (total > this.gameState.cash) return false;

    this.gameState.cash -= total;
    const order: WholesaleOrder = {
      id: 'ORD-' + Math.floor(1000 + Math.random() * 9000),
      items: this.pcCart.map((i) => ({ ...i })),
      eta: 6.5,
      totalEta: 6.5,
      status: 'Rider Aa Raha Hai',
    };
    this.wholesaleOrders.push(order);
    this.pcCart = [];
    SFX.cash();
    this.save();
    this.updateMonitorScreens();
    this.cb.onToast(`Order ${order.id} confirm! Rider 7 sec mein darwaze par aayega.`);
    this.emitSnapshot();
    return true;
  }

  private createSingleIncomingOrder(): MarketingOrder {
    const randCust = ONLINE_CUSTOMERS[Math.floor(Math.random() * ONLINE_CUSTOMERS.length)];
    const p1 = PARTS_CATALOG[Math.floor(Math.random() * PARTS_CATALOG.length)];
    const qty1 = 1 + Math.floor(Math.random() * 2);
    const price1 = (this.gameState.prices[p1.id] || p1.sell) * qty1;
    const items: MarketingOrder['items'] = [
      { partId: p1.id, qty: qty1, price: price1, loadedBoxes: 0 },
    ];
    if (Math.random() < 0.65) {
      let p2 = PARTS_CATALOG[Math.floor(Math.random() * PARTS_CATALOG.length)];
      if (p2.id === p1.id) {
        p2 = PARTS_CATALOG[(PARTS_CATALOG.indexOf(p1) + 3) % PARTS_CATALOG.length];
      }
      const qty2 = 1 + Math.floor(Math.random() * 2);
      const price2 = (this.gameState.prices[p2.id] || p2.sell) * qty2;
      items.push({ partId: p2.id, qty: qty2, price: price2, loadedBoxes: 0 });
    }
    const total = items.reduce((s, it) => s + it.price, 0);
    return {
      id: `MKT-${Math.floor(4000 + Math.random() * 5800)}`,
      customer: randCust,
      items,
      total,
      status: 'Pending Online Order',
      eta: 15,
      createdAt: Date.now(),
      requiredBoxes: items.length,
      loadedBoxes: 0,
    };
  }

  private pushGeneratedMarketingOrders(count: number, notifyLatest = true): void {
    let newest: MarketingOrder | null = null;
    for (let i = 0; i < count; i++) {
      const ord = this.createSingleIncomingOrder();
      this.marketingOrders.unshift(ord);
      if (i === 0) newest = ord;
    }
    if (this.marketingOrders.length > 36) {
      this.marketingOrders.length = 36;
    }
    if (notifyLatest && newest) {
      this.latestOrderNotification = newest;
    }
    syncOrdersToServer(this.marketingOrders);
  }

  dismissOrderNotification(): void {
    this.latestOrderNotification = null;
    this.emitSnapshot();
  }

  acceptMarketingOrder(orderId: string): void {
    const ord = this.marketingOrders.find((o) => o.id === orderId);
    if (!ord) return;
    if (ord.status === 'Pending Online Order') {
      ord.status = 'Accepted';
      if (!ord.requiredBoxes) ord.requiredBoxes = ord.items.length;
      if (ord.loadedBoxes === undefined) ord.loadedBoxes = 0;
      if (this.latestOrderNotification?.id === ord.id) {
        this.latestOrderNotification = null;
      }
      if (!this.tutorialDone && this.tutorialStep === 0) {
        this.tutorialStep = 1;
      }
      SFX.cash();
      syncOrdersToServer(this.marketingOrders);
      this.cb.onToast(
        `Order ${ord.id} Accept! Back Store Room se ${ord.requiredBoxes} box 1-1 utha kar TAM 80 Truck par load karein!`
      );
      this.emitSnapshot();
    }
  }

  declineMarketingOrder(orderId: string): void {
    const idx = this.marketingOrders.findIndex((o) => o.id === orderId);
    if (idx < 0) return;
    const removed = this.marketingOrders[idx];
    this.marketingOrders.splice(idx, 1);
    if (this.latestOrderNotification?.id === removed.id) {
      this.latestOrderNotification = null;
    }
    SFX.beep();
    syncOrdersToServer(this.marketingOrders);
    this.emitSnapshot();
  }

  loadBoxOntoTruck(partId: string, qty: number, byWorker = false): boolean {
    if (this.truckAnim.active || this.truckLoadedBoxes.length >= 8) return false;
    const partName = PARTS_BY_ID[partId]?.name || partId;

    // Match an Accepted order needing this part, or fall back to earliest Accepted order
    const exactOrd = this.marketingOrders.find(
      (o) =>
        o.status === 'Accepted' &&
        o.items.some((it) => it.partId === partId && (it.loadedBoxes || 0) < 1)
    );
    const anyOrd =
      exactOrd ||
      this.marketingOrders.find(
        (o) => o.status === 'Accepted' && (o.loadedBoxes || 0) < (o.requiredBoxes || o.items.length)
      );

    if (anyOrd) {
      const targetItem =
        anyOrd.items.find((it) => it.partId === partId && (it.loadedBoxes || 0) < 1) ||
        anyOrd.items.find((it) => (it.loadedBoxes || 0) < 1) ||
        anyOrd.items[0];
      if (targetItem) targetItem.loadedBoxes = 1;
      anyOrd.loadedBoxes = Math.min(
        anyOrd.requiredBoxes || anyOrd.items.length,
        (anyOrd.loadedBoxes || 0) + 1
      );
      if (anyOrd.loadedBoxes >= (anyOrd.requiredBoxes || anyOrd.items.length)) {
        anyOrd.status = 'Ready to Load';
      }
    }

    this.truckLoadedBoxes.push({
      partId,
      partName,
      qty,
      orderId: anyOrd?.id,
    });
    this.syncTruckCargoCrates();
    SFX.place();

    if (!this.tutorialDone && (this.tutorialStep === 1 || this.tutorialStep === 2)) {
      this.tutorialStep = 3;
    }

    const prefix = byWorker ? 'Store Worker' : 'Loaded';
    this.cb.onToast(
      `${prefix}: ${partName} (${qty} PCS) TAM 80 Flatbed par load! (${this.truckLoadedBoxes.length}/8 Boxes)`
    );
    syncOrdersToServer(this.marketingOrders);
    this.save();
    return true;
  }

  buyStoreStockBox(partId: string): boolean {
    const p = PARTS_BY_ID[partId];
    if (!p) return false;
    const cost = p.wholesale * p.boxQty;
    if (this.gameState.cash < cost) {
      this.cb.onToast('Store Room restock ke liye cash kam hai!');
      SFX.error();
      return false;
    }
    this.gameState.cash -= cost;
    if (!this.gameState.storeStock) this.gameState.storeStock = {};
    this.gameState.storeStock[partId] = (this.gameState.storeStock[partId] || 0) + 1;
    this.refreshStoreRackSlot(partId);
    SFX.cash();
    this.save();
    this.cb.onToast(`1 Box ${p.name} (${p.boxQty} PCS) Store Room rack par add ho gaya!`);
    this.emitSnapshot();
    return true;
  }

  skipTutorial(): void {
    this.tutorialDone = true;
    this.tutorialStep = 4;
    markTutorialCompleted();
    this.emitSnapshot();
  }

  restartTutorial(): void {
    resetTutorialCompleted();
    this.tutorialDone = false;
    this.tutorialStep = 0;
    this.emitSnapshot();
  }

  launchMarketingCampaign(presetId: string): boolean {
    const preset = MARKETING_PRESETS.find((p) => p.id === presetId);
    if (!preset) return false;
    if (this.gameState.activeCampaigns.some((c) => c.id === preset.id)) {
      this.cb.onToast(`${preset.name} pehle hi active chal rahi hai!`);
      SFX.error();
      return false;
    }
    if (this.gameState.cash < preset.cost) {
      this.cb.onToast(`Campaign ke liye ${fmtPKR(preset.cost)} chahiye — cash kam hai!`);
      SFX.error();
      return false;
    }
    this.gameState.cash -= preset.cost;
    this.gameState.marketingReachTotal += preset.reachGain;
    this.gameState.xp += 35;
    this.gameState.level = 1 + Math.floor(this.gameState.xp / 200);
    this.gameState.activeCampaigns.push({
      id: preset.id,
      name: preset.name,
      channel: preset.channel,
      cost: preset.cost,
      multiplier: preset.multiplier,
      remainingSec: preset.durationSec,
      totalSec: preset.durationSec,
      ordersGenerated: preset.instantOrders,
      reach: preset.reachGain,
    });
    this.pushGeneratedMarketingOrders(Math.min(3, preset.instantOrders), true);
    this.customerSpawnTimer = Math.min(this.customerSpawnTimer, 0.4);
    SFX.cash();
    this.save();
    this.updateMonitorScreens();
    this.cb.onToast(
      `📢 ${preset.name} LIVE! Naye Online Orders & ${preset.multiplier}x Showroom Traffic!`
    );
    this.emitSnapshot();
    return true;
  }

  packMarketingOrder(orderId: string): void {
    this.acceptMarketingOrder(orderId);
  }

  packAllMarketingOrders(): void {
    let accepted = 0;
    for (const ord of this.marketingOrders) {
      if (ord.status === 'Pending Online Order') {
        ord.status = 'Accepted';
        if (!ord.requiredBoxes) ord.requiredBoxes = ord.items.length;
        if (ord.loadedBoxes === undefined) ord.loadedBoxes = 0;
        accepted++;
      }
    }
    if (accepted === 0) {
      this.cb.onToast('Koi pending order nahi hai!');
      return;
    }
    if (!this.tutorialDone && this.tutorialStep === 0) {
      this.tutorialStep = 1;
    }
    this.latestOrderNotification = null;
    SFX.pickup();
    syncOrdersToServer(this.marketingOrders);
    this.cb.onToast(`${accepted} orders Accept ho gaye! Store Room se boxes 1-1 TAM 80 Truck par load karein!`);
    this.emitSnapshot();
  }

  restockLowItemsAuto(): boolean {
    const lowParts = PARTS_CATALOG.filter((p) => (this.gameState.stock[p.id] || 0) <= 2);
    if (lowParts.length === 0) {
      this.cb.onToast('Sab shelves par stock acha hai (Koi low stock alert nahi)!');
      return false;
    }
    const chosen: Array<{ partId: string; qty: number }> = [];
    let runningCost = 0;
    for (const p of lowParts) {
      const boxCost = p.wholesale * p.boxQty;
      if (runningCost + boxCost <= this.gameState.cash) {
        chosen.push({ partId: p.id, qty: 1 });
        runningCost += boxCost;
      }
    }
    if (chosen.length === 0) {
      this.cb.onToast('Low stock mangwane ke liye cash kam hai!');
      SFX.error();
      return false;
    }
    this.gameState.cash -= runningCost;
    const order: WholesaleOrder = {
      id: 'ORD-' + Math.floor(1000 + Math.random() * 9000),
      items: chosen,
      eta: 6.5,
      totalEta: 6.5,
      status: 'Rider Aa Raha Hai',
    };
    this.wholesaleOrders.push(order);
    SFX.cash();
    this.save();
    this.updateMonitorScreens();
    this.cb.onToast(
      `📦 ${chosen.length} low-stock boxes order (${fmtPKR(runningCost)})! Rider 7s mein aayega.`
    );
    this.emitSnapshot();
    return true;
  }

  setTurntableSpeed(mult: number): void {
    this.gameState.turntableSpeedMult = THREE.MathUtils.clamp(mult, 0, 2.5);
    this.save();
    SFX.beep();
    this.cb.onToast(
      mult === 0
        ? 'Showroom BMW i8 Turntables Paused'
        : `Showroom Turntables Speed: ${mult}x`
    );
    this.emitSnapshot();
  }

  toggleShowroomLights(): void {
    this.gameState.showroomLightsBoost = !this.gameState.showroomLightsBoost;
    this.applyShowroomLights();
    this.save();
    SFX.beep();
    this.cb.onToast(
      this.gameState.showroomLightsBoost
        ? 'Showroom High-Beam Spotlights ON!'
        : 'Showroom Ambient Mode'
    );
    this.emitSnapshot();
  }

  dispatchDeliveryTruck(): void {
    if (this.truckAnim.active) {
      this.cb.onToast('Truck pehle hi raste mein hai!');
      SFX.error();
      return;
    }
    const readyFirst = this.marketingOrders.filter((o) => o.status === 'Ready to Load');
    const acceptedOrds = this.marketingOrders.filter((o) => o.status === 'Accepted');
    const loadedOrderIds = new Set(
      this.truckLoadedBoxes.map((b) => b.orderId).filter((id): id is string => Boolean(id))
    );
    const matchingAccepted = acceptedOrds.filter((o) => loadedOrderIds.has(o.id));
    const batch =
      readyFirst.length > 0
        ? readyFirst.slice(0, 8)
        : matchingAccepted.length > 0
          ? matchingAccepted.slice(0, 8)
          : [];

    if (this.truckLoadedBoxes.length === 0 && batch.length === 0) {
      this.cb.onToast(
        'Pehle Store Room ya Shelf se boxes 1-by-1 utha kar TAM 80 Truck par load karein!'
      );
      SFX.error();
      return;
    }

    batch.forEach((ord) => {
      ord.status = 'Delivered';
      const idx = this.marketingOrders.indexOf(ord);
      if (idx >= 0) this.marketingOrders.splice(idx, 1);
    });

    // If loose boxes without attached orderId were loaded, create payout record from loaded items
    const dispatchOrders =
      batch.length > 0
        ? batch
        : [
            {
              id: `CARGO-${Math.floor(100 + Math.random() * 899)}`,
              customer: ONLINE_CUSTOMERS[0],
              items: this.truckLoadedBoxes.map((b) => ({
                partId: b.partId,
                qty: b.qty,
                price: (this.gameState.prices[b.partId] || PARTS_BY_ID[b.partId]?.sell || 1200) * 1,
              })),
              total: this.truckLoadedBoxes.reduce(
                (s, b) =>
                  s + (this.gameState.prices[b.partId] || PARTS_BY_ID[b.partId]?.sell || 1200),
                0
              ),
              status: 'Delivered' as const,
              eta: 0,
            },
          ];

    const loadedBoxes = Math.min(8, Math.max(1, this.truckLoadedBoxes.length || dispatchOrders.length));
    this.truckLoadedBoxes = [];

    if (!this.tutorialDone && this.tutorialStep <= 3) {
      this.tutorialStep = 4;
      this.tutorialDone = true;
      markTutorialCompleted();
    }

    this.truckAnim = {
      active: true,
      phase: 'dispatch',
      timer: 0,
      waypointIdx: 0,
      pauseTimer: 0,
      currentSpeed: 2.0,
      targetOrders: dispatchOrders,
      deliveredStops: 0,
      loadedBoxes,
      earnedSoFar: 0,
    };
    this.deliveryTruckGroup.position.set(14.5, 0, 30.5);
    this.deliveryTruckGroup.rotation.y = 0;
    this.syncTruckCargoCrates();
    SFX.horn();
    this.cb.onToast(
      `TAM 80 Flatbed ${loadedBoxes} cargo boxes ke sath GPS route par rawana! GTA Map par live track karein.`
    );
    this.save();
    syncOrdersToServer(this.marketingOrders);
    this.emitSnapshot();
  }

  setPartPrice(partId: string, nextPrice: number): void {
    this.gameState.prices[partId] = Math.max(50, Math.round(nextPrice));
    this.updateSlotTag(partId);
    this.save();
    SFX.beep();
    this.emitSnapshot();
  }

  stepPartPrice(partId: string, delta: number): void {
    const cur = this.gameState.prices[partId] || PARTS_BY_ID[partId]?.sell || 500;
    this.setPartPrice(partId, cur + delta);
  }

  applyGlobalMarkup(pctOrReset: number | 'market'): void {
    PARTS_CATALOG.forEach((p) => {
      const target =
        pctOrReset === 'market'
          ? p.sell
          : Math.round((p.wholesale * (1 + pctOrReset / 100)) / 50) * 50;
      this.gameState.prices[p.id] = Math.max(50, target);
      this.updateSlotTag(p.id);
    });
    this.save();
    SFX.cash();
    this.cb.onToast(
      pctOrReset === 'market'
        ? 'Tamam parts market MRP rate par reset ho gaye!'
        : `Tamam parts par +${pctOrReset}% wholesale margin apply ho gaya!`
    );
    this.emitSnapshot();
  }

  // Manual Billing
  private openBillingModal(cust: CustomerAgent): void {
    this.clearInputs();
    this.activeBillingCust = cust;
    const total = cust.boughtItems.reduce((s, it) => s + it.price, 0);
    const notes = [500, 1000, 2000, 5000, 10000, 20000, 40000, 50000];
    cust.gaveCash = notes.find((n) => n >= total) || Math.ceil(total / 1000) * 1000;
    this.changeReturned = 0;
    this.emitSnapshot();
    this.cb.onOpenBilling();
  }

  scanBillingItem(idx: number): void {
    if (!this.activeBillingCust || !this.activeBillingCust.boughtItems[idx]) return;
    this.activeBillingCust.boughtItems[idx].scanned = true;
    SFX.beep();
    this.emitSnapshot();
  }

  scanAllBillingItems(): void {
    if (!this.activeBillingCust) return;
    this.activeBillingCust.boughtItems.forEach((it) => {
      it.scanned = true;
    });
    SFX.beep();
    this.emitSnapshot();
  }

  addChangeNote(amount: number): void {
    if (!this.activeBillingCust) return;
    this.changeReturned += amount;
    SFX.beep();
    this.emitSnapshot();
  }

  setExactChange(): void {
    if (!this.activeBillingCust) return;
    const total = this.activeBillingCust.boughtItems.reduce((s, it) => s + it.price, 0);
    this.changeReturned = this.activeBillingCust.gaveCash - total;
    SFX.beep();
    this.emitSnapshot();
  }

  clearChange(): void {
    this.changeReturned = 0;
    this.emitSnapshot();
  }

  completeManualSale(): void {
    if (!this.activeBillingCust) return;
    const cust = this.activeBillingCust;
    if (cust.boughtItems.some((it) => !it.scanned)) {
      this.cb.onToast('Pehle items Scan karein!');
      SFX.error();
      return;
    }
    const total = cust.boughtItems.reduce((s, it) => s + it.price, 0);
    const due = cust.gaveCash - total;
    if (this.changeReturned !== due) {
      this.cb.onToast(`Sahi baqaya (${fmtPKR(due)}) dein!`);
      SFX.error();
      return;
    }
    this.activeBillingCust = null;
    this.cb.onCloseBilling();
    this.finalizeCustomerSale(cust, false);
  }

  closeManualBilling(): void {
    this.activeBillingCust = null;
    this.cb.onCloseBilling();
    this.emitSnapshot();
  }

  // Notes
  setNotes(text: string): void {
    this.notesText = text;
    saveNotesText(text);
    this.emitSnapshot();
  }

  // GLB Studio
  private getOfficialCustomerForSlot(slotId: string): {
    entry: CustomCharGLBEntry | null;
    label: string;
  } {
    const num = Number(slotId.replace('char_cust_', '')) || 1;
    if (num % 2 === 0 && this.officialCustomerEntryB) {
      return { entry: this.officialCustomerEntryB, label: 'Official Customer 2 (3D)' };
    }
    if (this.officialCustomerEntry) {
      return { entry: this.officialCustomerEntry, label: 'Official Customer (3D)' };
    }
    if (this.officialCustomerEntryB) {
      return { entry: this.officialCustomerEntryB, label: 'Official Customer 2 (3D)' };
    }
    return { entry: null, label: 'Official Customer (3D)' };
  }

  addCustomerSlot(): void {
    const existingNums = this.getCustomerSlotIds().map(
      (id) => Number(id.replace('char_cust_', '')) || 0
    );
    const nextNum = Math.max(4, ...existingNums) + 1;
    const slot = this.ensureExtraCustomerSlot(`char_cust_${nextNum}`);
    if (slot) {
      const def = this.getOfficialCustomerForSlot(slot.id);
      if (def.entry && !this.customCharGLBs.has(slot.id)) {
        this.customCharGLBs.set(slot.id, def.entry);
        this.customGLBNames[slot.id] = def.label;
      }
      this.renderRealThumbnail(slot.id);
    }
    this.save();
    SFX.beep();
    this.cb.onToast(`${slot?.name || 'Customer'} slot add ho gaya!`);
    this.emitSnapshot();
  }

  async deleteExtraCustomerSlot(id: string): Promise<void> {
    this.gameState.extraCustomerSlots = (this.gameState.extraCustomerSlots || []).filter(
      (s) => s.id !== id
    );
    this.customCharGLBs.delete(id);
    delete this.customGLBNames[id];
    if (this.gameState.charClipMap) delete this.gameState.charClipMap[id];
    this.save();
    await deleteGLBFromIDB(id).catch(() => {});
    this.customers.forEach((c) => {
      if (c.charId === id) c.charId = 'char_cust_1';
    });
    this.refreshCharacterSlotInWorld('char_cust_1');
    SFX.beep();
    this.emitSnapshot();
  }

  setClipRole(cid: string, roleKey: keyof ClipRoles, value: string): void {
    if (!this.gameState.charClipMap) this.gameState.charClipMap = {};
    if (!this.gameState.charClipMap[cid]) this.gameState.charClipMap[cid] = {};
    if (value) this.gameState.charClipMap[cid][roleKey] = value;
    else delete this.gameState.charClipMap[cid][roleKey];
    this.save();

    const entry = this.customCharGLBs.get(cid);
    if (entry) {
      const probe = createCharacterAnimator(
        entry.scene,
        entry.scene,
        entry.animations,
        true,
        null,
        entry.clipMeta,
        Boolean(entry.autoRigged),
        this.gameState.charClipMap[cid]
      );
      entry.animMode = `${probe.modeLabel} (${entry.inspect.boneCount} bones, ${entry.animations.length} clips)`;
      entry.clipRoles = probe.clipRoles;
      probe.dispose();
    }
    this.refreshCharacterSlotInWorld(cid);
    SFX.beep();
    this.emitSnapshot();
  }

  async importGLBFile(modelId: string, file: File): Promise<void> {
    try {
      const buf = await file.arrayBuffer();
      const charCfg = this.getCharConfig(modelId);
      const parsed = await parseAndNormalizeGLBBuffer(
        modelId,
        buf,
        charCfg,
        Boolean(this.gameState.workerUseBuiltinAnim),
        this.gameState.charClipMap?.[modelId]
      );

      if (parsed.kind === 'truck') {
        this.customCharGLBs.set('delivery_truck', {
          scene: parsed.root,
          animations: [],
          animMode: 'Truck',
          inspect: { boneCount: 0, skinnedMeshCount: 0, boneNames: [], clips: [] },
          clipMeta: { walkRootSpeed: {}, walkStepProfile: {} },
          autoRigged: false,
          clipRoles: {},
        });
        this.refreshDeliveryTruckInWorld();
        this.cb.onToast('Delivery Truck .GLB uploaded & active (Tyres ready)!');
      } else if (parsed.kind === 'character' && parsed.charEntry) {
        this.customCharGLBs.set(modelId, parsed.charEntry);
        this.refreshCharacterSlotInWorld(modelId);
        this.cb.onToast(`${charCfg?.name || modelId} GLB active (${parsed.charEntry.animMode})!`);
      } else {
        this.customGLBCache.set(modelId, parsed.root);
        this.refreshShelfSlot(modelId);
        this.cb.onToast(`${PARTS_BY_ID[modelId]?.name || modelId} GLB saved & preview updated!`);
      }

      await saveGLBToIDB(modelId, buf, file.name);
      this.customGLBNames[modelId] = file.name;
      this.renderRealThumbnail(modelId);
      SFX.cash();
      this.emitSnapshot();
    } catch (err) {
      const msg = err instanceof Error ? err.message : String(err);
      this.cb.onError('GLB Import Error', msg);
    }
  }

  async resetGLBSlot(id: string): Promise<void> {
    this.customGLBCache.delete(id);
    this.customCharGLBs.delete(id);
    delete this.customGLBNames[id];
    if (this.gameState.charClipMap) delete this.gameState.charClipMap[id];
    this.save();
    await deleteGLBFromIDB(id).catch(() => {});
    if (id.startsWith('char_cust_')) {
      const def = this.getOfficialCustomerForSlot(id);
      if (def.entry) {
        this.customCharGLBs.set(id, def.entry);
        this.customGLBNames[id] = def.label;
      }
    }
    this.renderRealThumbnail(id);
    if (id === 'delivery_truck') this.refreshDeliveryTruckInWorld();
    else if (this.getCharConfig(id)) this.refreshCharacterSlotInWorld(id);
    else if (PARTS_BY_ID[id]) this.refreshShelfSlot(id);
    SFX.beep();
    this.emitSnapshot();
  }

  private refreshCharacterSlotInWorld(charId: string): void {
    if (charId === 'char_cashier') {
      this.rebuildCashierNPC();
      return;
    }
    if (charId === 'char_worker') {
      this.rebuildWorkerNPC();
      return;
    }
    this.customers.forEach((c) => {
      if (c.charId === charId) {
        const oldPos = c.rig.root.position.clone();
        const oldRotY = c.rig.root.rotation.y;
        c.rig.animator.dispose();
        this.scene.remove(c.rig.root);
        c.rig = this.buildCharacterInstance(charId);
        c.rig.root.position.copy(oldPos);
        c.rig.root.rotation.y = oldRotY;
        c.pos = c.rig.root.position;
        if (c.hasVipPacking) {
          const vipBag = createVIPPackingModel(this.mats);
          attachHeldObject(c.rig.handHoldAnchor, vipBag, 0.33, 'handle');
        } else if (c.boughtItems.length > 0) {
          const mini = this.getPartModel(c.boughtItems[0].partId);
          attachHeldObject(c.rig.handHoldAnchor, mini, 0.21, 'palm');
        }
        this.scene.add(c.rig.root);
      }
    });
  }

  private async loadAllSavedGLBs(): Promise<void> {
    const records = await loadAllGLBRecordsFromIDB();
    for (const rec of records) {
      const modelId = rec.modelId;
      try {
        if (modelId === 'delivery_truck') {
          this.customGLBNames['delivery_truck'] = rec.filename || 'truck.glb';
          const parsed = await parseAndNormalizeGLBBuffer('delivery_truck', rec.buffer, null, true);
          if (parsed.kind === 'truck') {
            this.customCharGLBs.set('delivery_truck', {
              scene: parsed.root,
              animations: [],
              animMode: 'Truck',
              inspect: { boneCount: 0, skinnedMeshCount: 0, boneNames: [], clips: [] },
              clipMeta: { walkRootSpeed: {}, walkStepProfile: {} },
              autoRigged: false,
              clipRoles: {},
            });
            this.refreshDeliveryTruckInWorld();
          }
        } else {
          this.ensureExtraCustomerSlot(modelId);
          this.customGLBNames[modelId] = rec.filename || 'custom.glb';
          const charCfg = this.getCharConfig(modelId);
          const parsed = await parseAndNormalizeGLBBuffer(
            modelId,
            rec.buffer,
            charCfg,
            Boolean(this.gameState.workerUseBuiltinAnim),
            this.gameState.charClipMap?.[modelId]
          );
          if (parsed.kind === 'character' && parsed.charEntry) {
            this.customCharGLBs.set(modelId, parsed.charEntry);
            this.refreshCharacterSlotInWorld(modelId);
          } else {
            this.customGLBCache.set(modelId, parsed.root);
            this.refreshShelfSlot(modelId);
          }
          this.renderRealThumbnail(modelId);
        }
      } catch {
        // Ignore broken saved GLB
      }
    }
    await this.loadBuiltinCustomerGLB();
    this.emitSnapshot();
  }

  private async loadBuiltinCustomerAsset(
    url: string,
    slotId: string
  ): Promise<CustomCharGLBEntry | null> {
    const res = await fetch(url);
    if (!res.ok) throw new Error(`HTTP ${res.status} while loading customer model (${url})`);
    const text = await res.text();
    if (this.disposed) return null;

    const dataIdx = text.indexOf('DATA');
    if (dataIdx < 0) throw new Error('Customer GLB DATA payload not found');
    const eqIdx = text.indexOf('=', dataIdx);
    if (eqIdx < 0) throw new Error('Customer GLB DATA assignment not found');
    let qStart = eqIdx + 1;
    while (qStart < text.length && /\s/.test(text[qStart])) qStart++;
    const quote = text[qStart];
    if (quote !== '"' && quote !== "'") {
      throw new Error('Customer GLB DATA quote delimiter not found');
    }
    const b64Start = qStart + 1;
    const b64End = text.indexOf(quote, b64Start);
    if (b64End < 0) throw new Error('Customer GLB DATA payload unterminated');

    const binStr = atob(text.slice(b64Start, b64End));
    const bytes = new Uint8Array(binStr.length);
    for (let i = 0; i < binStr.length; i++) {
      bytes[i] = binStr.charCodeAt(i);
    }

    let arrayBuf: ArrayBuffer;
    if (bytes[0] === 0x1f && bytes[1] === 0x8b && typeof DecompressionStream !== 'undefined') {
      const ds = new DecompressionStream('gzip');
      arrayBuf = await new Response(new Blob([bytes]).stream().pipeThrough(ds)).arrayBuffer();
    } else {
      arrayBuf = bytes.buffer;
    }
    if (this.disposed) return null;

    const charCfg = this.getCharConfig(slotId);
    const parsed = await parseAndNormalizeGLBBuffer(
      slotId,
      arrayBuf,
      charCfg,
      false,
      this.gameState.charClipMap?.[slotId]
    );
    if (this.disposed) return null;
    return parsed.kind === 'character' && parsed.charEntry ? parsed.charEntry : null;
  }

  private async loadBuiltinCustomerGLB(): Promise<void> {
    try {
      const [entryA, entryB] = await Promise.all([
        this.loadBuiltinCustomerAsset('/assets/aistudio/walking1Model_e58704cd.js', 'char_cust_1'),
        this.loadBuiltinCustomerAsset('/assets/aistudio/walkingModel_f29e1605.js', 'char_cust_2'),
      ]);
      if (this.disposed) return;

      if (entryA) this.officialCustomerEntry = entryA;
      if (entryB) this.officialCustomerEntryB = entryB;

      const custSlots = this.getCustomerSlotIds();
      const updatedSlots: string[] = [];
      custSlots.forEach((slotId) => {
        if (!this.customCharGLBs.has(slotId)) {
          const def = this.getOfficialCustomerForSlot(slotId);
          if (def.entry) {
            this.customCharGLBs.set(slotId, def.entry);
            this.customGLBNames[slotId] = def.label;
            updatedSlots.push(slotId);
          }
        }
      });
      this.customers.forEach((c) => {
        if (!this.customCharGLBs.has(c.charId)) c.charId = 'char_cust_1';
      });
      updatedSlots.forEach((slotId) => {
        this.refreshCharacterSlotInWorld(slotId);
        this.renderRealThumbnail(slotId);
      });
    } catch (err) {
      const msg = err instanceof Error ? err.message : String(err);
      console.error('Builtin Customer GLB load failed:', err);
      this.cb.onError('Customer 3D Load Error', msg);
    } finally {
      this.builtinCustomerReady = true;
    }
  }

  // CCTV & Modal Controls
  setModalFlags(pcOpen: boolean, anyModalOpen: boolean, phoneOpen = false): void {
    this.pcOpen = pcOpen;
    this.phoneOpen = phoneOpen;
    this.anyModalOpen = anyModalOpen;
    this.fpsHandRig.root.visible = this.gameStarted && !pcOpen;
    if (pcOpen || anyModalOpen) this.clearInputs();
    this.updateMonitorScreens();
    this.emitSnapshot();
  }

  setCCTVDomElements(vpEl: HTMLElement | null, clipHostEl: HTMLElement | null): void {
    this.cctvViewportEl = vpEl;
    this.cctvClipHostEl = clipHostEl;
  }

  setCCTVCam(idx: number): void {
    this.cctvSelectedCam = idx;
    SFX.beep();
    this.emitSnapshot();
  }

  panCCTVCam(delta: number): void {
    if (this.cctvSelectedCam < 0) return;
    const rig = this.cctvRigs[this.cctvSelectedCam];
    if (!rig) return;
    rig.panOffset = delta === 0 ? 0 : THREE.MathUtils.clamp(rig.panOffset + delta, -0.58, 0.58);
    this.syncCCTVCamTransform(rig);
    SFX.beep();
    this.emitSnapshot();
  }

  toggleCCTVZoom(): void {
    if (this.cctvSelectedCam < 0) return;
    const rig = this.cctvRigs[this.cctvSelectedCam];
    if (!rig) return;
    rig.zoomFov = rig.zoomFov < 50 ? rig.spec.fov : 38;
    this.syncCCTVCamTransform(rig);
    SFX.beep();
    this.emitSnapshot();
  }

  toggleCCTVSweep(): void {
    this.cctvAutoSweep = !this.cctvAutoSweep;
    SFX.beep();
    this.emitSnapshot();
  }

  private save(): void {
    persistGameState(this.gameState, this.notesText);
  }

  getSnapshot(): GameSnapshot {
    const allCharSlots = this.getAllCharacterSlots();
    const glbInfo: Record<string, GLBSlotRuntimeInfo> = {};

    const collectIds = [
      'delivery_truck',
      ...allCharSlots.map((c) => c.id),
      ...PARTS_CATALOG.map((p) => p.id),
    ];
    collectIds.forEach((id) => {
      const entry = this.customCharGLBs.get(id);
      const charCfg = this.getCharConfig(id);
      const animMode =
        id === 'char_worker' && this.gameState.workerUseBuiltinAnim
          ? 'Worker Walk + Carry'
          : entry?.animMode || (charCfg?.role === 'Customer' ? 'Walk + Pick + Counter Wait' : 'Auto Walk');
      glbInfo[id] = {
        customName: this.customGLBNames[id] || null,
        animMode,
        clips: entry?.inspect.clips || [],
        clipRoles: {
          ...(entry?.clipRoles || {}),
          ...(this.gameState.charClipMap?.[id] || {}),
        },
      };
    });

    let billingSession: BillingSession | null = null;
    if (this.activeBillingCust) {
      const items: BillingItemUI[] = this.activeBillingCust.boughtItems.map((it) => ({
        partId: it.partId,
        name: PARTS_BY_ID[it.partId]?.name || it.partId,
        price: it.price,
        scanned: it.scanned,
      }));
      billingSession = {
        custId: this.activeBillingCust.id,
        items,
        total: items.reduce((s, i) => s + i.price, 0),
        gaveCash: this.activeBillingCust.gaveCash,
        changeReturned: this.changeReturned,
      };
    }

    const hrs = String(Math.floor(this.gameState.dayTime / 60)).padStart(2, '0');
    const mins = String(Math.floor(this.gameState.dayTime % 60)).padStart(2, '0');
    const activeRig =
      this.cctvSelectedCam >= 0 ? this.cctvRigs[this.cctvSelectedCam] || this.cctvRigs[0] : null;
    const cctv: CCTVTelemetrySnapshot = {
      selectedCam: this.cctvSelectedCam,
      autoSweep: this.cctvAutoSweep,
      clockTag: `DAY ${this.gameState.day} ${hrs}:${mins}`,
      panDeg: activeRig ? Math.round((activeRig.panOffset * 180) / Math.PI) : 0,
      zoomFov: activeRig ? activeRig.zoomFov : 60,
      defaultFov: activeRig ? activeRig.spec.fov : 60,
      customerCount: this.customers.length,
      zone: activeRig ? activeRig.spec.zone : 'QUAD',
      camId: activeRig ? activeRig.spec.id : 'QUAD',
    };

    const readyDockedCount = Math.min(8, this.truckLoadedBoxes.length);
    const truckTelemetry: TruckTelemetry = {
      active: this.truckAnim.active,
      phase: this.truckAnim.phase,
      x: this.deliveryTruckGroup.position.x,
      z: this.deliveryTruckGroup.position.z,
      yaw: this.deliveryTruckGroup.rotation.y,
      speedKmh: this.truckAnim.active ? Math.round(Math.abs(this.truckAnim.currentSpeed) * 2.9) : 0,
      progress: this.truckAnim.active
        ? Math.min(1, (this.truckAnim.waypointIdx + 0.5) / Math.max(1, this.truckRoutePoints.length))
        : 0,
      routeIndex: this.truckAnim.waypointIdx,
      loadedBoxes: this.truckAnim.active
        ? this.truckAnim.phase === 'dispatch'
          ? this.truckAnim.loadedBoxes
          : 0
        : readyDockedCount,
      deliveredStops: this.truckAnim.deliveredStops,
      totalStops: this.truckDropStops.length,
      destinationName: this.getCurrentTruckDestinationLabel(),
      etaSec: this.getTruckRemainingEtaSec(),
      waypoints: [
        { x: 14.5, z: 30.5 },
        ...this.truckRoutePoints.map((p) => ({ x: p.x, z: p.z })),
      ],
      dropStops: this.truckDropStops,
    };

    const px = this.player.pos.x;
    const pz = this.player.pos.z;
    const insideStore = px >= -15 && px <= 15 && pz >= -20 && pz <= 20;
    const playerPose: PlayerMapPose = {
      x: px,
      z: pz,
      yaw: this.player.yaw,
      floor: !insideStore ? 'OUTSIDE' : this.player.pos.y >= 4.2 ? '2F' : '1F',
    };

    return {
      gameStarted: this.gameStarted,
      isFullscreen: this.isFullscreen,
      isMuted: isAudioMuted(),
      quality: this.quality,
      sensitivity: this.sensitivity,
      fps: this.fps,
      phoneOpen: this.phoneOpen,
      gameState: {
        ...this.gameState,
        activeCampaigns: (this.gameState.activeCampaigns || []).map((c) => ({ ...c })),
        extraCustomerSlots: [...(this.gameState.extraCustomerSlots || [])],
        charClipMap: { ...(this.gameState.charClipMap || {}) },
        stock: { ...this.gameState.stock },
        storeStock: { ...(this.gameState.storeStock || {}) },
        prices: { ...this.gameState.prices },
      },
      heldBox: this.heldBox
        ? {
            partId: this.heldBox.partId,
            partName: PARTS_BY_ID[this.heldBox.partId]?.name || this.heldBox.partId,
            qty: this.heldBox.qty,
            source: this.heldBox.source,
          }
        : null,
      interactLabel: this.lastInteractLabel,
      marketingOrders: this.marketingOrders.map((o) => ({
        ...o,
        items: o.items.map((it) => ({ ...it })),
      })),
      latestOrderNotification: this.latestOrderNotification
        ? {
            ...this.latestOrderNotification,
            items: this.latestOrderNotification.items.map((it) => ({ ...it })),
          }
        : null,
      truckCargoItems: this.truckLoadedBoxes.map((b) => ({ ...b })),
      wholesaleOrders: this.wholesaleOrders.map((o) => ({ ...o })),
      truckActive: this.truckAnim.active,
      truckPhase: this.truckAnim.phase,
      truckTelemetry,
      playerPose,
      pcCart: this.pcCart.map((c) => ({ ...c })),
      thumbnails: { ...this.thumbnails },
      glbInfo,
      allCharSlots,
      billingSession,
      cctv,
      notes: this.notesText,
      tutorialStep: this.tutorialStep,
      tutorialDone: this.tutorialDone,
    };
  }

  private emitSnapshot(): void {
    if (this.disposed) return;
    this.cb.onSnapshot(this.getSnapshot());
  }

  // =========================================================
  // MAIN ANIMATION LOOP
  // =========================================================
  private afterDraw(cb: () => void): void {
    const gl = this.renderer.getContext() as WebGL2RenderingContext;
    const sync = gl.fenceSync ? gl.fenceSync(gl.SYNC_GPU_COMMANDS_COMPLETE, 0) : null;
    if (!sync) {
      setTimeout(cb, 80);
      return;
    }
    gl.flush();
    const poll = () => {
      if (this.disposed) {
        gl.deleteSync(sync);
        return;
      }
      const state = gl.getSyncParameter(sync, gl.SYNC_STATUS);
      if (state === gl.UNSIGNALED) setTimeout(poll, 5);
      else {
        gl.deleteSync(sync);
        setTimeout(cb, 80);
      }
    };
    setTimeout(poll, 5);
  }

  private tick = (): void => {
    if (this.disposed) return;
    const dt = Math.min(this.clock.getDelta(), 0.05);

    this.fpsFrames++;
    this.fpsAccum += dt;
    if (this.fpsAccum >= 0.65) {
      this.fps = Math.round(this.fpsFrames / this.fpsAccum);
      this.fpsFrames = 0;
      this.fpsAccum = 0;
      this.emitSnapshot();
    }

    this.fpsHandRig.root.visible = this.gameStarted && !this.pcOpen;

    if (!this.gameStarted) {
      this.titleAngle += dt * 0.16;
      this.camera.position.set(
        Math.sin(this.titleAngle) * 5.2,
        3.0,
        29.2 + Math.cos(this.titleAngle) * 1.6
      );
      this.camera.lookAt(-0.8, 2.2, 16.0);
    } else {
      const blocked = this.pcOpen || this.anyModalOpen;
      if (!blocked) {
        let ix = this.joyInput.x;
        let iy = this.joyInput.y;
        if (this.keys['KeyA'] || this.keys['ArrowLeft']) ix -= 1;
        if (this.keys['KeyD'] || this.keys['ArrowRight']) ix += 1;
        if (this.keys['KeyW'] || this.keys['ArrowUp']) iy -= 1;
        if (this.keys['KeyS'] || this.keys['ArrowDown']) iy += 1;
        const mag = Math.hypot(ix, iy);
        if (mag > 1) {
          ix /= mag;
          iy /= mag;
        }

        this._fwd.set(-Math.sin(this.player.yaw), 0, -Math.cos(this.player.yaw));
        this._right.set(Math.cos(this.player.yaw), 0, -Math.sin(this.player.yaw));
        this.player.vel.x = THREE.MathUtils.damp(
          this.player.vel.x,
          (this._right.x * ix + this._fwd.x * -iy) * this.player.speed,
          12,
          dt
        );
        this.player.vel.y = THREE.MathUtils.damp(
          this.player.vel.y,
          (this._right.z * ix + this._fwd.z * -iy) * this.player.speed,
          12,
          dt
        );
        this.player.pos.x += this.player.vel.x * dt;
        this.player.pos.z += this.player.vel.y * dt;
        this.resolveCollisions(this.player.pos, this.player.radius);

        const surfaceY = this.getSurfaceHeightAt(
          this.player.pos.x,
          this.player.pos.z,
          Math.max(0, this.player.pos.y - 1.65)
        );
        this.player.pos.y = THREE.MathUtils.damp(this.player.pos.y, surfaceY + 1.65, 16, dt);

        const spd = Math.hypot(this.player.vel.x, this.player.vel.y);
        if (spd > 0.25) this.player.bobPhase += dt * spd * 2.2;
        const bob = spd > 0.25 ? Math.sin(this.player.bobPhase) * 0.024 : 0;
        this.camera.position.set(this.player.pos.x, this.player.pos.y + bob, this.player.pos.z);
        this.camera.rotation.set(this.player.pitch, this.player.yaw, 0, 'YXZ');

        this.raycastTimer += dt;
        if (this.raycastTimer >= 0.09) {
          this.raycastTimer = 0;
          this.updateInteractionTarget();
        }
      }

      this.interactPulse = Math.max(0, this.interactPulse - dt * 5.2);
      const curSpd = blocked ? 0 : Math.hypot(this.player.vel.x, this.player.vel.y);
      const openOrdCount = this.marketingOrders.filter(
        (o) => o.status === 'Pending Online Order' || o.status === 'Accepted' || o.status === 'Ready to Load'
      ).length;
      this.fpsHandRig.updatePhoneScreen(this.gameState, openOrdCount);
      this.fpsHandRig.update(dt, {
        spd: curSpd,
        bobPhase: this.player.bobPhase,
        holdingBox: Boolean(this.heldBox),
        holdingPhone: this.phoneOpen,
        interactPulse: this.interactPulse,
      });

      // Live 1-by-1 incoming online orders stream (alerts Top-Left even when Phone is closed!)
      if (openOrdCount < 10) {
        this.incomingOrderTimer -= dt;
        if (this.incomingOrderTimer <= 0) {
          this.pushGeneratedMarketingOrders(1, true);
          SFX.beep();
          const hasCamp = this.gameState.activeCampaigns.length > 0;
          this.incomingOrderTimer = hasCamp ? 11 : 22 + Math.random() * 10;
          this.emitSnapshot();
        }
      }

      // Marketing campaigns countdown & trickle orders
      if (this.gameState.activeCampaigns.length > 0) {
        let campChanged = false;
        this.campaignOrderDripAccum += dt;
        if (this.campaignOrderDripAccum >= 11.0) {
          this.campaignOrderDripAccum = 0;
          this.pushGeneratedMarketingOrders(1, true);
          this.gameState.marketingReachTotal += Math.round(120 * this.getMarketingBoostMultiplier());
          campChanged = true;
        }
        for (let ci = this.gameState.activeCampaigns.length - 1; ci >= 0; ci--) {
          const camp = this.gameState.activeCampaigns[ci];
          camp.remainingSec = Math.max(0, camp.remainingSec - dt);
          if (camp.remainingSec <= 0) {
            this.gameState.activeCampaigns.splice(ci, 1);
            this.cb.onToast(`Marketing Campaign "${camp.name}" mukammal ho gayi!`);
            campChanged = true;
          }
        }
        this.campaignTickAccum += dt;
        if (campChanged || this.campaignTickAccum >= 1.0) {
          this.campaignTickAccum = 0;
          this.emitSnapshot();
        }
      }

      this.dayClockAccum += dt;
      if (this.dayClockAccum >= 2.0) {
        this.dayClockAccum = 0;
        this.gameState.dayTime += 2;
        if (this.gameState.dayTime >= 21 * 60) {
          this.gameState.day++;
          this.gameState.dayTime = 9 * 60;
          this.cb.onToast(`Naya Din Shuru: Day ${this.gameState.day}!`);
        }
        this.updateMonitorScreens();
        this.emitSnapshot();
      }

      this.updateDeliveries(dt);
      this.updateCashier(dt);
      this.updateWorker(dt);
      this.updateCustomers(dt);

      if (this.cctvAutoSweep) {
        for (let i = 0; i < 4; i++) {
          const rig = this.cctvRigs[i];
          rig.panOffset += rig.sweepDir * dt * 0.24;
          if (rig.panOffset > 0.42) {
            rig.panOffset = 0.42;
            rig.sweepDir = -1;
          } else if (rig.panOffset < -0.42) {
            rig.panOffset = -0.42;
            rig.sweepDir = 1;
          }
          this.syncCCTVCamTransform(rig);
        }
      }
    }

    const ttMult = this.gameState.turntableSpeedMult ?? 1;
    for (const tt of this.purzaWorld.turntables || []) {
      tt.group.rotation.y += dt * (tt.spot.speed ?? 0.35) * ttMult;
    }

    this.updateRoadTrafficCars(dt);
    this.updateCheapRoadWalkers(dt);

    // Distance-cull far shelf part groups (~10 Hz check)
    this.shelfCullAccum += dt;
    if (this.shelfCullAccum >= 0.14) {
      this.shelfCullAccum = 0;
      const maxShelfDistSq = this.quality === 'low' ? 17 * 17 : 25 * 25;
      const cx = this.camera.position.x;
      const cz = this.camera.position.z;
      for (const id in this.shelfSlots) {
        const s = this.shelfSlots[id];
        const dx = cx - s.worldPos.x;
        const dz = cz - s.worldPos.z;
        s.itemsGroup.visible = dx * dx + dz * dz < maxShelfDistSq;
      }
    }

    // Smart cadenced shadow map refresh (eliminates per-frame shadow depth re-render!)
    if (!this.isSoftwareGl && this.quality !== 'low' && this.renderer.shadowMap.enabled) {
      this.shadowRefreshAccum += dt;
      if (this.shadowRefreshAccum >= this.shadowRefreshInterval) {
        this.shadowRefreshAccum = 0;
        this.renderer.shadowMap.needsUpdate = true;
      }
    }

    this.purzaWorld.update(this.camera);
    let renderedCCTV = false;
    if (this.pcOpen && this.cctvViewportEl) {
      this.cctvOsdAccum += dt;
      if (this.cctvOsdAccum >= 0.45) {
        this.cctvOsdAccum = 0;
        this.emitSnapshot();
      }
      renderedCCTV = this.renderCCTVLiveViewports(this.cctvViewportEl);
    }

    if (!renderedCCTV) {
      this.renderer.setScissorTest(false);
      this.renderer.setViewport(0, 0, window.innerWidth, window.innerHeight);
      this.renderer.render(this.scene, this.camera);
    }

    if (this.isSoftwareGl) this.afterDraw(this.tick);
    else this.rafId = requestAnimationFrame(this.tick);
  };

  dispose(): void {
    this.disposed = true;
    if (this.rafId !== null) cancelAnimationFrame(this.rafId);
    window.removeEventListener('keydown', this.onKeyDownBound);
    window.removeEventListener('keyup', this.onKeyUpBound);
    window.removeEventListener('resize', this.onResizeBound);
    window.removeEventListener('blur', this.onBlurBound);
    this.cashierRig?.animator.dispose();
    this.workerRig?.animator.dispose();
    this.customers.forEach((c) => c.rig.animator.dispose());
    for (const rc of this.roadCarPool) {
      rc.group.traverse((obj) => {
        const m = obj as THREE.Mesh;
        if (!m.isMesh) return;
        m.geometry.dispose();
        const mats = Array.isArray(m.material) ? m.material : [m.material];
        mats.forEach((mat) => mat?.dispose());
      });
    }
    this.cheapWalkerDisposables.forEach((d) => d.dispose());
    this.fpsHandRig.dispose();
    this.thumbStudio.dispose();
    this.renderer.dispose();
    if (this.renderer.domElement.parentNode === this.host) {
      this.host.removeChild(this.renderer.domElement);
    }
  }
}

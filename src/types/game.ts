export type QualityPreset = 'low' | 'medium' | 'high';

export type W11AppId =
  | 'home'
  | 'catalog'
  | 'cart'
  | 'orders'
  | 'pricing'
  | 'analytics'
  | 'glb'
  | 'cctv'
  | 'staff'
  | 'calc'
  | 'notepad';

export interface PartConfig {
  id: string;
  name: string;
  cat: string;
  rack: string;
  side: number;
  tier: number;
  slotX: number;
  wholesale: number;
  sell: number;
  maxStock: number;
  boxQty: number;
  glb: {
    file: string;
    scale: number;
    rotY: number;
  };
}

export interface CharacterSlot {
  id: string;
  name: string;
  role: 'Customer' | 'Cashier' | 'Worker';
  shirt: number;
  skin: number;
  isExtra?: boolean;
}

export interface ClipRoles {
  walk1?: string | null;
  walk2?: string | null;
  pick?: string | null;
  wait?: string | null;
}

export interface GLBClipInfo {
  name: string;
  duration: number;
  trackCount: number;
  boundTracks: number;
  movingTracks: number;
}

export interface OnlineCustomer {
  name: string;
  city: string;
  avatarBg: string;
  avatarUrl: string;
  face?: string;
}

export interface MarketingOrderItem {
  partId: string;
  qty: number;
  price: number;
  loadedBoxes?: number;
}

export interface MarketingOrder {
  id: string;
  customer: OnlineCustomer;
  items: MarketingOrderItem[];
  total: number;
  status: 'Ready to Load' | 'Accepted' | 'Pending Online Order' | 'In Transit' | 'Delivered' | 'Declined';
  eta: number;
  createdAt?: number;
  requiredBoxes?: number;
  loadedBoxes?: number;
}

export interface WholesaleOrderItem {
  partId: string;
  qty: number;
}

export interface WholesaleOrder {
  id: string;
  items: WholesaleOrderItem[];
  eta: number;
  totalEta: number;
  status: string;
}

export interface CartItem {
  partId: string;
  qty: number;
}

export interface MarketingCampaign {
  id: string;
  name: string;
  channel: string;
  cost: number;
  multiplier: number;
  remainingSec: number;
  totalSec: number;
  ordersGenerated: number;
  reach: number;
}

export interface GameState {
  cash: number;
  day: number;
  dayTime: number;
  rating: number;
  xp: number;
  level: number;
  todaySales: number;
  todayProfit: number;
  todayCustomers: number;
  todayLost: number;
  autoCashier: boolean;
  autoWorker: boolean;
  workerUseBuiltinAnim: boolean;
  turntableSpeedMult: number;
  showroomLightsBoost: boolean;
  marketingReachTotal: number;
  activeCampaigns: MarketingCampaign[];
  extraCustomerSlots: CharacterSlot[];
  charClipMap: Record<string, ClipRoles>;
  stock: Record<string, number>;
  storeStock: Record<string, number>;
  prices: Record<string, number>;
}

export interface BillingItemUI {
  partId: string;
  name: string;
  price: number;
  scanned: boolean;
}

export interface BillingSession {
  custId: number;
  items: BillingItemUI[];
  total: number;
  gaveCash: number;
  changeReturned: number;
}

export interface GLBSlotRuntimeInfo {
  customName: string | null;
  animMode: string;
  clips: GLBClipInfo[];
  clipRoles: ClipRoles;
}

export interface CCTVTelemetrySnapshot {
  selectedCam: number;
  autoSweep: boolean;
  clockTag: string;
  panDeg: number;
  zoomFov: number;
  defaultFov: number;
  customerCount: number;
  zone: string;
  camId: string;
}

export interface MapWaypoint {
  id: string;
  name: string;
  zone: string;
  x: number;
  z: number;
  kind: 'mart' | 'drop' | 'highway';
}

export interface TruckCargoItem {
  partId: string;
  partName: string;
  qty: number;
  orderId?: string;
}

export interface TruckTelemetry {
  active: boolean;
  phase: 'idle' | 'dispatch' | 'return';
  x: number;
  z: number;
  yaw: number;
  speedKmh: number;
  progress: number;
  routeIndex: number;
  loadedBoxes: number;
  deliveredStops: number;
  totalStops: number;
  destinationName: string;
  etaSec: number;
  waypoints: Array<{ x: number; z: number }>;
  dropStops: MapWaypoint[];
}

export interface PlayerMapPose {
  x: number;
  z: number;
  yaw: number;
  floor: '1F' | '2F' | 'OUTSIDE';
}

export interface GameSnapshot {
  gameStarted: boolean;
  isFullscreen: boolean;
  isMuted: boolean;
  quality: QualityPreset;
  sensitivity: number;
  fps: number;
  phoneOpen: boolean;
  gameState: GameState;
  heldBox: { partId: string; partName: string; qty: number; source?: 'store' | 'rack' | 'drop' } | null;
  interactLabel: string | null;
  marketingOrders: MarketingOrder[];
  latestOrderNotification: MarketingOrder | null;
  truckCargoItems: TruckCargoItem[];
  wholesaleOrders: WholesaleOrder[];
  truckActive: boolean;
  truckPhase: 'idle' | 'dispatch' | 'return';
  truckTelemetry: TruckTelemetry;
  playerPose: PlayerMapPose;
  pcCart: CartItem[];
  thumbnails: Record<string, string>;
  glbInfo: Record<string, GLBSlotRuntimeInfo>;
  allCharSlots: CharacterSlot[];
  billingSession: BillingSession | null;
  cctv: CCTVTelemetrySnapshot;
  notes: string;
  tutorialStep: number;
  tutorialDone: boolean;
}

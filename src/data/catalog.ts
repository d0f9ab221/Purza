import type { CharacterSlot, OnlineCustomer, PartConfig, W11AppId } from '../types/game';

export const PARTS_CATALOG: PartConfig[] = [
  { id: 'oil_filter', name: 'Oil Filter', cat: 'Filters', rack: 'r1', side: -1, tier: 2, slotX: -0.95, wholesale: 650, sell: 950, maxStock: 6, boxQty: 4, glb: { file: 'oil_filter.glb', scale: 1, rotY: 0 } },
  { id: 'air_filter', name: 'Air Filter', cat: 'Filters', rack: 'r1', side: -1, tier: 1, slotX: -0.95, wholesale: 850, sell: 1250, maxStock: 6, boxQty: 4, glb: { file: 'air_filter.glb', scale: 1, rotY: 0 } },
  { id: 'spark_plug', name: 'Spark Plug', cat: 'Filters', rack: 'r1', side: -1, tier: 2, slotX: 0.95, wholesale: 450, sell: 700, maxStock: 8, boxQty: 6, glb: { file: 'spark_plug.glb', scale: 1, rotY: 0 } },
  { id: 'brake_disc', name: 'Brake Disc', cat: 'Brakes', rack: 'r1', side: 1, tier: 1, slotX: 0.95, wholesale: 2400, sell: 3300, maxStock: 4, boxQty: 2, glb: { file: 'brake_disc.glb', scale: 1, rotY: 0 } },

  { id: 'shock_absorber', name: 'Shock Absorber', cat: 'Brakes', rack: 'r2', side: -1, tier: 1, slotX: -0.95, wholesale: 3200, sell: 4400, maxStock: 4, boxQty: 2, glb: { file: 'shock_absorber.glb', scale: 1, rotY: 0 } },
  { id: 'radiator', name: 'Radiator', cat: 'Engine', rack: 'r2', side: -1, tier: 2, slotX: 0.95, wholesale: 6800, sell: 9200, maxStock: 3, boxQty: 2, glb: { file: 'radiator.glb', scale: 1, rotY: 0 } },
  { id: 'engine', name: 'Engine Block', cat: 'Engine', rack: 'r2', side: 1, tier: 0, slotX: -0.85, wholesale: 28000, sell: 36500, maxStock: 2, boxQty: 1, glb: { file: 'engine.glb', scale: 1, rotY: 0 } },
  { id: 'headlight', name: 'Headlight', cat: 'Lights', rack: 'r2', side: 1, tier: 2, slotX: 0.95, wholesale: 4200, sell: 5800, maxStock: 4, boxQty: 2, glb: { file: 'headlight.glb', scale: 1, rotY: 0 } },

  { id: 'tyre', name: 'Car Tyre', cat: 'Tyres', rack: 'r3', side: 1, tier: 0, slotX: -1.1, wholesale: 7500, sell: 10200, maxStock: 4, boxQty: 2, glb: { file: 'tyre.glb', scale: 1, rotY: 0 } },
  { id: 'alloy_rim', name: 'Alloy Rim', cat: 'Tyres', rack: 'r3', side: 1, tier: 1, slotX: 0.9, wholesale: 6200, sell: 8500, maxStock: 4, boxQty: 2, glb: { file: 'alloy_rim.glb', scale: 1, rotY: 0 } },
  { id: 'battery', name: 'Car Battery', cat: 'Electrical', rack: 'r3', side: 1, tier: 2, slotX: -1.0, wholesale: 8800, sell: 11800, maxStock: 4, boxQty: 2, glb: { file: 'battery.glb', scale: 1, rotY: 0 } },
  { id: 'steering_wheel', name: 'Steering Wheel', cat: 'Interior', rack: 'r3', side: 1, tier: 2, slotX: 1.0, wholesale: 3100, sell: 4300, maxStock: 4, boxQty: 2, glb: { file: 'steering_wheel.glb', scale: 1, rotY: 0 } },

  { id: 'silencer', name: 'Silencer', cat: 'Exhaust', rack: 'r4', side: -1, tier: 1, slotX: -1.1, wholesale: 3600, sell: 4900, maxStock: 4, boxQty: 2, glb: { file: 'silencer.glb', scale: 1, rotY: 0 } },
  { id: 'bumper', name: 'Front Bumper', cat: 'Body', rack: 'r4', side: -1, tier: 0, slotX: 0.95, wholesale: 5500, sell: 7600, maxStock: 3, boxQty: 2, glb: { file: 'bumper.glb', scale: 1, rotY: 0 } },
  { id: 'car_door', name: 'Car Door', cat: 'Body', rack: 'r4', side: -1, tier: 2, slotX: -1.0, wholesale: 11500, sell: 15500, maxStock: 2, boxQty: 1, glb: { file: 'car_door.glb', scale: 1, rotY: 0 } },
  { id: 'seat', name: 'Car Seat', cat: 'Interior', rack: 'r4', side: -1, tier: 2, slotX: 1.0, wholesale: 9200, sell: 12600, maxStock: 3, boxQty: 1, glb: { file: 'seat.glb', scale: 1, rotY: 0 } },
];

export const PARTS_BY_ID: Record<string, PartConfig> = Object.fromEntries(
  PARTS_CATALOG.map((p) => [p.id, p])
);

export const BASE_CUSTOMER_SLOTS: CharacterSlot[] = [
  { id: 'char_cust_1', name: 'Customer Model 1', role: 'Customer', shirt: 0x1d4ed8, skin: 0xd6a374 },
  { id: 'char_cust_2', name: 'Customer Model 2', role: 'Customer', shirt: 0x047857, skin: 0xc68b59 },
  { id: 'char_cust_3', name: 'Customer Model 3', role: 'Customer', shirt: 0x9f1239, skin: 0xe5b887 },
  { id: 'char_cust_4', name: 'Customer Model 4', role: 'Customer', shirt: 0x6d28d9, skin: 0xd6a374 },
];

export const BASE_STAFF_SLOTS: CharacterSlot[] = [
  { id: 'char_cashier', name: 'Auto Cashier Staff', role: 'Cashier', shirt: 0x065f46, skin: 0xd6a374 },
  { id: 'char_worker', name: 'Auto Stocking Worker', role: 'Worker', shirt: 0xd97706, skin: 0xc68b59 },
];

export const EXTRA_CUST_SHIRTS = [
  0x0284c7, 0xb45309, 0x0f766e, 0xbe123c, 0x4338ca, 0x15803d, 0x334155, 0x9333ea,
];
export const EXTRA_CUST_SKINS = [0xd6a374, 0xc68b59, 0xe5b887, 0xb67b50];

export const ONLINE_CUSTOMERS: OnlineCustomer[] = [
  { name: 'Alexander Wright', city: 'Clifton Block 4, Karachi', avatarBg: '#1e3a8a', avatarUrl: 'https://randomuser.me/api/portraits/men/11.jpg' },
  { name: 'Sophia Martinez', city: 'DHA Phase 5, Lahore', avatarBg: '#047857', avatarUrl: 'https://randomuser.me/api/portraits/women/12.jpg' },
  { name: 'Liam Vance', city: 'F-7/2 Islamabad', avatarBg: '#b45309', avatarUrl: 'https://randomuser.me/api/portraits/men/14.jpg' },
  { name: 'Fatima Khan', city: 'Gulberg III, Lahore', avatarBg: '#be123c', avatarUrl: 'https://randomuser.me/api/portraits/women/17.jpg' },
  { name: 'Ethan Brooks', city: 'Bahria Town, Islamabad', avatarBg: '#4338ca', avatarUrl: 'https://randomuser.me/api/portraits/men/18.jpg' },
  { name: 'Chloe Vance', city: 'Model Town, Lahore', avatarBg: '#0f766e', avatarUrl: 'https://randomuser.me/api/portraits/women/21.jpg' },
  { name: 'Noah Smith', city: 'PECHS Block 2, Karachi', avatarBg: '#7c3aed', avatarUrl: 'https://randomuser.me/api/portraits/men/22.jpg' },
  { name: 'Olivia Taylor', city: 'Cantt, Rawalpindi', avatarBg: '#c2410c', avatarUrl: 'https://randomuser.me/api/portraits/women/24.jpg' },
  { name: 'Mason Davis', city: 'Johar Town, Lahore', avatarBg: '#1d4ed8', avatarUrl: 'https://randomuser.me/api/portraits/men/26.jpg' },
  { name: 'Ava Wilson', city: 'Blue Area, Islamabad', avatarBg: '#047857', avatarUrl: 'https://randomuser.me/api/portraits/women/29.jpg' },
  { name: 'Lucas Brown', city: 'Saddar, Rawalpindi', avatarBg: '#475569', avatarUrl: 'https://randomuser.me/api/portraits/men/32.jpg' },
  { name: 'Isabella Moore', city: 'Defense Raya, Lahore', avatarBg: '#db2777', avatarUrl: 'https://randomuser.me/api/portraits/women/33.jpg' },
  { name: 'James Taylor', city: 'North Nazimabad, Karachi', avatarBg: '#0284c7', avatarUrl: 'https://randomuser.me/api/portraits/men/36.jpg' },
  { name: 'Mia Anderson', city: 'G-11 Markaz, Islamabad', avatarBg: '#16a34a', avatarUrl: 'https://randomuser.me/api/portraits/women/39.jpg' },
  { name: 'Benjamin Thomas', city: 'Samanabad, Lahore', avatarBg: '#ca8a04', avatarUrl: 'https://randomuser.me/api/portraits/men/41.jpg' },
  { name: 'Harper Jackson', city: 'Gulshan-e-Iqbal, Karachi', avatarBg: '#9333ea', avatarUrl: 'https://randomuser.me/api/portraits/women/44.jpg' },
  { name: 'Elijah White', city: 'Hayatabad, Peshawar', avatarBg: '#dc2626', avatarUrl: 'https://randomuser.me/api/portraits/men/45.jpg' },
  { name: 'Amelia Harris', city: 'University Town, Peshawar', avatarBg: '#0d9488', avatarUrl: 'https://randomuser.me/api/portraits/women/47.jpg' },
  { name: 'Logan Martin', city: 'Satellite Town, Rawalpindi', avatarBg: '#3b82f6', avatarUrl: 'https://randomuser.me/api/portraits/men/51.jpg' },
  { name: 'Charlotte Clark', city: 'Cantt, Lahore', avatarBg: '#e11d48', avatarUrl: 'https://randomuser.me/api/portraits/women/52.jpg' },
  { name: 'Alexander King', city: 'Clifton Block 2, Karachi', avatarBg: '#0f172a', avatarUrl: 'https://randomuser.me/api/portraits/men/54.jpg' },
  { name: 'Harper Lewis', city: 'DHA Phase 2, Islamabad', avatarBg: '#059669', avatarUrl: 'https://randomuser.me/api/portraits/women/58.jpg' },
  { name: 'Daniel Walker', city: 'F-10 Markaz, Islamabad', avatarBg: '#d97706', avatarUrl: 'https://randomuser.me/api/portraits/men/62.jpg' },
  { name: 'Evelyn Hall', city: 'Garden Town, Lahore', avatarBg: '#6366f1', avatarUrl: 'https://randomuser.me/api/portraits/women/63.jpg' },
  { name: 'Henry Allen', city: 'PECHS Block 6, Karachi', avatarBg: '#10b981', avatarUrl: 'https://randomuser.me/api/portraits/men/68.jpg' },
  { name: 'Abigail Young', city: 'Askari 11, Lahore', avatarBg: '#f59e0b', avatarUrl: 'https://randomuser.me/api/portraits/women/65.jpg' },
  { name: 'Sebastian Hernandez', city: 'I-8/4 Islamabad', avatarBg: '#8b5cf6', avatarUrl: 'https://randomuser.me/api/portraits/men/71.jpg' },
  { name: 'Emily King', city: 'Defence View, Karachi', avatarBg: '#ec4899', avatarUrl: 'https://randomuser.me/api/portraits/women/72.jpg' },
  { name: 'Jack Wright', city: 'Wapda Town, Lahore', avatarBg: '#14b8a6', avatarUrl: 'https://randomuser.me/api/portraits/men/75.jpg' },
  { name: 'Scarlett Lopez', city: 'Chaklala Scheme 3, Rawalpindi', avatarBg: '#f43f5e', avatarUrl: 'https://randomuser.me/api/portraits/women/79.jpg' },
  { name: 'Aiden Hill', city: 'H-8 Islamabad', avatarBg: '#3b82f6', avatarUrl: 'https://randomuser.me/api/portraits/men/83.jpg' },
  { name: 'Victoria Scott', city: 'Bahria Town, Lahore', avatarBg: '#10b981', avatarUrl: 'https://randomuser.me/api/portraits/women/85.jpg' },
];

export const PURZA_SHELF_LAYOUT: Record<
  string,
  { shelfIdx: number; side: number; tier: number; slotZ: number; lane: string }
> = {
  tyre: { shelfIdx: 0, side: 1, tier: 0, slotZ: -1.1, lane: 'lane1' },
  alloy_rim: { shelfIdx: 0, side: 1, tier: 1, slotZ: 1.1, lane: 'lane1' },
  engine: { shelfIdx: 1, side: -1, tier: 0, slotZ: -1.1, lane: 'lane1' },
  radiator: { shelfIdx: 1, side: 1, tier: 1, slotZ: 1.1, lane: 'lane2' },
  battery: { shelfIdx: 2, side: -1, tier: 1, slotZ: -1.1, lane: 'lane2' },
  headlight: { shelfIdx: 2, side: 1, tier: 2, slotZ: 1.1, lane: 'lane3' },
  brake_disc: { shelfIdx: 3, side: -1, tier: 1, slotZ: -1.1, lane: 'lane3' },
  silencer: { shelfIdx: 3, side: 1, tier: 1, slotZ: 1.1, lane: 'lane4' },
  shock_absorber: { shelfIdx: 4, side: 1, tier: 1, slotZ: -1.1, lane: 'lane1' },
  spark_plug: { shelfIdx: 4, side: 1, tier: 2, slotZ: 1.1, lane: 'lane1' },
  oil_filter: { shelfIdx: 5, side: -1, tier: 2, slotZ: -1.1, lane: 'lane1' },
  air_filter: { shelfIdx: 5, side: 1, tier: 1, slotZ: 1.1, lane: 'lane2' },
  bumper: { shelfIdx: 6, side: -1, tier: 0, slotZ: -1.1, lane: 'lane2' },
  car_door: { shelfIdx: 6, side: 1, tier: 1, slotZ: 1.1, lane: 'lane3' },
  steering_wheel: { shelfIdx: 7, side: -1, tier: 2, slotZ: -1.1, lane: 'lane3' },
  seat: { shelfIdx: 7, side: 1, tier: 0, slotZ: 1.1, lane: 'lane4' },
};

export interface CCTVSpec {
  id: string;
  zone: string;
  mountPos: [number, number, number];
  armVec: [number, number, number];
  target: [number, number, number];
  fov: number;
}

export const CCTV_SPECS: CCTVSpec[] = [
  {
    id: 'CAM 01',
    zone: 'BILLING & SHOWROOM',
    mountPos: [-14.78, 4.1, 18.8],
    armVec: [0.32, -0.08, -0.1],
    target: [-10.2, 1.15, 11.4],
    fov: 62,
  },
  {
    id: 'CAM 02',
    zone: 'PARTS AISLES',
    mountPos: [-14.78, 4.35, 4.5],
    armVec: [0.32, -0.08, -0.06],
    target: [-3.8, 1.35, -4.5],
    fov: 60,
  },
  {
    id: 'CAM 03',
    zone: 'ENTRANCE & DELIVERY',
    mountPos: [2.4, 3.55, 20.24],
    armVec: [0.0, -0.06, 0.44],
    target: [-0.4, 1.1, 25.2],
    fov: 62,
  },
  {
    id: 'CAM 04',
    zone: 'WORKSHOP BAYS 1F',
    mountPos: [14.78, 3.92, -13.2],
    armVec: [-0.32, -0.08, 0.08],
    target: [7.6, 1.15, 2.5],
    fov: 60,
  },
];

export const W11_APPS: Record<
  W11AppId,
  { icon: string; title: string; b2b: boolean; tb: string }
> = {
  home: { icon: 'store', title: 'PurzaShop — Auto Wholesale & Store Control', b2b: true, tb: 'home' },
  catalog: { icon: 'crate', title: 'PurzaShop — Buy Parts Stock', b2b: true, tb: 'home' },
  cart: { icon: 'cart', title: 'PurzaShop — My Order Cart', b2b: true, tb: 'home' },
  orders: { icon: 'delivery', title: 'PurzaShop — Online Marketing & Deliveries', b2b: true, tb: 'home' },
  pricing: { icon: 'tag', title: 'PurzaShop — Set Selling Prices', b2b: true, tb: 'home' },
  analytics: { icon: 'chart', title: 'PurzaShop — Store Earnings & Analytics', b2b: true, tb: 'home' },
  glb: { icon: 'cube3d', title: '3D Studio — Custom .GLB Asset Manager', b2b: true, tb: 'glb' },
  cctv: { icon: 'cctv', title: 'Store CCTV — Live Security Camera', b2b: false, tb: 'cctv' },
  staff: { icon: 'staff', title: 'Auto Staff & Graphics Control', b2b: false, tb: 'staff' },
  calc: { icon: 'calc', title: 'Calculator — Windows 11', b2b: false, tb: 'calc' },
  notepad: { icon: 'notes', title: 'Store Notes.txt — Notepad', b2b: false, tb: 'notepad' },
};

export const WAYPOINTS_COORDS: Record<string, [number, number, number]> = {
  street_L: [-16.0, 0, 24.4],
  street_R: [16.0, 0, 24.4],
  veranda_L: [-2.1, 0, 22.3],
  veranda_door: [0, 0, 22.0],
  veranda_R: [2.1, 0, 22.3],
  entrance_in: [0, 0, 17.8],

  // West billing counter queue & approach (Counters at x=-13.35, Turntables at x=-7.4 z=6.5/13.0)
  counter_approach: [-10.9, 0, 16.5],
  counter_front_W: [-11.35, 0, 17.4],
  counter_front_E: [-11.35, 0, 10.1],
  queue_0: [-11.85, 0, 12.4],
  queue_1: [-11.75, 0, 13.7],
  queue_2: [-11.75, 0, 15.0],
  queue_3: [-11.75, 0, 16.3],

  // Wide unobstructed center entrance boulevard + West showcase lane
  boulevard_S: [-1.2, 0, 15.8],
  showroom_E_S: [-3.1, 0, 12.6],
  showroom_E_M: [-3.1, 0, 6.6],
  boulevard_F: [1.35, 0, 3.2],
  boulevard_M: [1.35, 0, -5.5],
  boulevard_B: [1.35, 0, -14.2],

  showroom_C_S: [-4.6, 0, 16.9],
  showroom_C_M: [-2.5, 0, 9.6],
  showroom_W_S: [-11.45, 0, 12.6],
  showroom_W_M: [-11.45, 0, 6.6],

  front_L1: [-10.65, 0, 3.2],
  front_L2: [-6.75, 0, 3.2],
  front_L3: [-2.85, 0, 3.2],
  front_L4: [1.35, 0, 3.2],

  f_L1: [-10.65, 0, -1.5],
  f_L2: [-6.75, 0, -1.5],
  f_L3: [-2.85, 0, -1.5],
  f_L4: [1.35, 0, -1.5],

  mid_L1: [-10.65, 0, -5.5],
  mid_L2: [-6.75, 0, -5.5],
  mid_L3: [-2.85, 0, -5.5],
  mid_L4: [1.35, 0, -5.5],

  b_L1: [-10.65, 0, -9.5],
  b_L2: [-6.75, 0, -9.5],
  b_L3: [-2.85, 0, -9.5],
  b_L4: [1.35, 0, -9.5],

  back_L1: [-10.65, 0, -14.0],
  back_L2: [-6.75, 0, -14.0],
  back_L3: [-2.85, 0, -14.0],
  back_L4: [1.35, 0, -14.0],

  store_entry: [0.2, 0, -15.6],
  store_R_C: [-5.0, 0, -16.8],
  store_R_W: [-11.2, 0, -16.8],
  worker_rest: [3.2, 0, -16.5],

  truck_approach: [7.2, 0, 23.6],
  truck_dock: [11.8, 0, 29.6],
};

export const WAYPOINT_EDGES: Record<string, string[]> = {
  street_L: ['veranda_L', 'veranda_door'],
  street_R: ['veranda_R', 'veranda_door'],
  veranda_L: ['street_L', 'veranda_door'],
  veranda_R: ['street_R', 'veranda_door', 'truck_approach'],
  veranda_door: ['street_L', 'street_R', 'veranda_L', 'veranda_R', 'entrance_in', 'truck_approach'],
  truck_approach: ['veranda_R', 'veranda_door', 'truck_dock'],
  truck_dock: ['truck_approach'],
  entrance_in: ['veranda_door', 'boulevard_S', 'showroom_C_S', 'showroom_E_S'],

  showroom_C_S: ['entrance_in', 'boulevard_S', 'counter_approach', 'showroom_E_S'],
  counter_approach: ['showroom_C_S', 'counter_front_W', 'queue_3', 'queue_2', 'queue_1', 'queue_0'],
  counter_front_W: ['counter_approach', 'showroom_C_S', 'queue_3', 'queue_2'],
  counter_front_E: ['queue_0', 'showroom_W_M', 'front_L1'],

  queue_0: ['counter_front_E', 'queue_1', 'counter_approach'],
  queue_1: ['queue_0', 'queue_2', 'counter_approach'],
  queue_2: ['queue_1', 'queue_3', 'counter_approach', 'counter_front_W'],
  queue_3: ['queue_2', 'counter_approach', 'counter_front_W'],

  boulevard_S: ['entrance_in', 'showroom_C_S', 'showroom_E_S', 'showroom_C_M'],
  showroom_E_S: ['boulevard_S', 'showroom_C_S', 'showroom_C_M', 'showroom_E_M'],
  showroom_C_M: ['showroom_E_S', 'showroom_E_M', 'boulevard_S'],
  showroom_E_M: ['showroom_E_S', 'showroom_C_M', 'front_L3', 'boulevard_F'],
  boulevard_F: ['showroom_E_M', 'boulevard_M', 'front_L4'],
  boulevard_M: ['boulevard_F', 'boulevard_B', 'mid_L4'],
  boulevard_B: ['boulevard_M', 'back_L4', 'store_entry'],

  showroom_W_S: ['showroom_W_M', 'queue_0', 'queue_1', 'counter_front_E'],
  showroom_W_M: ['showroom_W_S', 'counter_front_E', 'front_L1'],

  front_L1: ['front_L2', 'f_L1', 'showroom_W_M', 'counter_front_E'],
  front_L2: ['front_L1', 'front_L3', 'f_L2', 'showroom_E_M'],
  front_L3: ['front_L2', 'front_L4', 'f_L3', 'showroom_E_M'],
  front_L4: ['front_L3', 'boulevard_F', 'f_L4'],

  f_L1: ['front_L1', 'mid_L1'],
  f_L2: ['front_L2', 'mid_L2'],
  f_L3: ['front_L3', 'mid_L3'],
  f_L4: ['front_L4', 'mid_L4'],

  mid_L1: ['f_L1', 'b_L1', 'mid_L2'],
  mid_L2: ['f_L2', 'b_L2', 'mid_L1', 'mid_L3'],
  mid_L3: ['f_L3', 'b_L3', 'mid_L2', 'mid_L4'],
  mid_L4: ['f_L4', 'b_L4', 'mid_L3', 'boulevard_M'],

  b_L1: ['mid_L1', 'back_L1'],
  b_L2: ['mid_L2', 'back_L2'],
  b_L3: ['mid_L3', 'back_L3'],
  b_L4: ['mid_L4', 'back_L4'],

  back_L1: ['b_L1', 'back_L2'],
  back_L2: ['b_L2', 'back_L1', 'back_L3'],
  back_L3: ['b_L3', 'back_L2', 'back_L4'],
  back_L4: ['b_L4', 'back_L3', 'boulevard_B', 'store_entry'],

  store_entry: ['boulevard_B', 'back_L4', 'store_R_C', 'worker_rest'],
  store_R_C: ['store_entry', 'store_R_W', 'worker_rest'],
  store_R_W: ['store_R_C'],
  worker_rest: ['store_entry', 'store_R_C'],
};

export const LANE_X: Record<string, number> = {
  lane1: -10.65,
  lane2: -6.75,
  lane3: -2.85,
  lane4: 1.35,
};

export interface MarketingPreset {
  id: string;
  name: string;
  channel: string;
  summary: string;
  cost: number;
  durationSec: number;
  multiplier: number;
  instantOrders: number;
  reachGain: number;
}

export const MARKETING_PRESETS: MarketingPreset[] = [
  {
    id: 'wa_status',
    name: 'WhatsApp Local Broadcast',
    channel: 'WhatsApp & SMS',
    summary: 'Nearby workshops & car owners ko flash deals bhejain',
    cost: 1500,
    durationSec: 55,
    multiplier: 1.5,
    instantOrders: 3,
    reachGain: 850,
  },
  {
    id: 'ig_reels',
    name: 'BMW i8 Showroom Reels',
    channel: 'Instagram & TikTok',
    summary: 'Rotating i8 showroom reels se young enthusiasts attract karein',
    cost: 3800,
    durationSec: 85,
    multiplier: 2.0,
    instantOrders: 6,
    reachGain: 2400,
  },
  {
    id: 'yt_sponsor',
    name: 'Auto Vlogger Review Ad',
    channel: 'YouTube Automotive',
    summary: 'City-wide genuine OEM purza & performance campaign',
    cost: 7500,
    durationSec: 120,
    multiplier: 2.5,
    instantOrders: 10,
    reachGain: 5600,
  },
  {
    id: 'mega_expo',
    name: 'Purza Mart Mega Sale',
    channel: 'Multi-Channel Promo',
    summary: 'Full digital billboards + express online orders wave',
    cost: 12000,
    durationSec: 150,
    multiplier: 3.0,
    instantOrders: 15,
    reachGain: 11200,
  },
];

export function fmtPKR(n: number): string {
  const safe = Number.isFinite(n) ? n : 0;
  return 'Rs. ' + Math.round(safe).toLocaleString('en-PK');
}

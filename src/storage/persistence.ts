import { PARTS_CATALOG } from '../data/catalog';
import type { GameState, MarketingOrder } from '../types/game';

export const SAVE_KEY = 'purzabazaar_save_v2';
export const NOTE_SAVE_KEY = 'purzabazaar_notes_v1';
export const ASSET_PACK_KEY = 'purzabazaar_asset_pack_v1';
export const TUTORIAL_DONE_KEY = 'purzabazaar_tutorial_done_v1';

const DB_NAME = 'purzabazaar_glb_db';
const DB_STORE = 'models';

export const DEFAULT_NOTE_TEXT =
  'Purza Point Daily Notes:\n- Store Room racks mein reserve boxes check karein\n- Mobile par naya order Accept karke 1-1 box TAM 80 Truck par load karein\n- Auto Worker boxes ko racks aur truck par set karne mein madad karta hai\n- GTA Map par live delivery truck track karein';

export function hasCompletedTutorial(): boolean {
  try {
    return localStorage.getItem(TUTORIAL_DONE_KEY) === 'done_v1';
  } catch {
    return false;
  }
}

export function markTutorialCompleted(): void {
  try {
    localStorage.setItem(TUTORIAL_DONE_KEY, 'done_v1');
  } catch {}
}

export function resetTutorialCompleted(): void {
  try {
    localStorage.removeItem(TUTORIAL_DONE_KEY);
  } catch {}
}

export function createDefaultState(): GameState {
  const stock: Record<string, number> = {};
  const storeStock: Record<string, number> = {};
  const prices: Record<string, number> = {};
  PARTS_CATALOG.forEach((p) => {
    stock[p.id] = p.id === 'engine' || p.id === 'car_door' ? 2 : 3;
    storeStock[p.id] = 2; // 2 reserve boxes per part inside the Store Room
    prices[p.id] = p.sell;
  });
  return {
    cash: 45000,
    day: 1,
    dayTime: 9 * 60,
    rating: 4.5,
    xp: 0,
    level: 1,
    todaySales: 0,
    todayProfit: 0,
    todayCustomers: 0,
    todayLost: 0,
    autoCashier: true,
    autoWorker: true,
    workerUseBuiltinAnim: true,
    turntableSpeedMult: 1,
    showroomLightsBoost: true,
    marketingReachTotal: 1240,
    activeCampaigns: [],
    extraCustomerSlots: [],
    charClipMap: {},
    stock,
    storeStock,
    prices,
  };
}

export function loadSavedGameState(): GameState {
  const def = createDefaultState();
  try {
    const raw = localStorage.getItem(SAVE_KEY);
    if (!raw) return def;
    const parsed = JSON.parse(raw) as Partial<GameState>;
    return {
      ...def,
      ...parsed,
      turntableSpeedMult:
        typeof parsed.turntableSpeedMult === 'number' ? parsed.turntableSpeedMult : 1,
      showroomLightsBoost:
        typeof parsed.showroomLightsBoost === 'boolean' ? parsed.showroomLightsBoost : true,
      marketingReachTotal:
        typeof parsed.marketingReachTotal === 'number' ? parsed.marketingReachTotal : 1240,
      activeCampaigns: Array.isArray(parsed.activeCampaigns) ? parsed.activeCampaigns : [],
      extraCustomerSlots: Array.isArray(parsed.extraCustomerSlots) ? parsed.extraCustomerSlots : [],
      charClipMap:
        parsed.charClipMap && typeof parsed.charClipMap === 'object' ? parsed.charClipMap : {},
      stock: { ...def.stock, ...(parsed.stock || {}) },
      storeStock: { ...def.storeStock, ...(parsed.storeStock || {}) },
      prices: { ...def.prices, ...(parsed.prices || {}) },
    };
  } catch {
    return def;
  }
}

let serverSyncTimer: ReturnType<typeof setTimeout> | null = null;

export function persistGameState(state: GameState, notes?: string): void {
  try {
    localStorage.setItem(SAVE_KEY, JSON.stringify(state));
  } catch {
    // Ignore storage quota errors
  }

  if (serverSyncTimer) clearTimeout(serverSyncTimer);
  serverSyncTimer = setTimeout(() => {
    fetch('/api/store/state', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        cash: state.cash,
        day: state.day,
        timeMins: state.dayTime,
        rating: state.rating,
        xp: state.xp,
        level: state.level,
        todayCustomers: state.todayCustomers,
        todaySales: state.todaySales,
        todayProfit: state.todayProfit,
        autoCashier: state.autoCashier,
        autoWorker: state.autoWorker,
        stock: state.stock,
        prices: state.prices,
        notes: notes ?? loadNotesText(),
      }),
    }).catch(() => {});
  }, 600);
}

export function syncOrdersToServer(orders: MarketingOrder[]): void {
  fetch('/api/marketing/orders', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ orders }),
  }).catch(() => {});
}

export function clearSavedGameState(): void {
  try {
    localStorage.removeItem(SAVE_KEY);
  } catch {}
}

export function loadNotesText(): string {
  try {
    return localStorage.getItem(NOTE_SAVE_KEY) || DEFAULT_NOTE_TEXT;
  } catch {
    return DEFAULT_NOTE_TEXT;
  }
}

export function saveNotesText(text: string): void {
  try {
    localStorage.setItem(NOTE_SAVE_KEY, text);
  } catch {}
}

export function hasDownloadedAssetPack(): boolean {
  try {
    return localStorage.getItem(ASSET_PACK_KEY) === 'ready_v1';
  } catch {
    return false;
  }
}

export function markAssetPackDownloaded(): void {
  try {
    localStorage.setItem(ASSET_PACK_KEY, 'ready_v1');
  } catch {}
}

export interface StoredGLBRecord {
  modelId: string;
  buffer: ArrayBuffer;
  filename: string;
}

export function openGLBDB(): Promise<IDBDatabase> {
  return new Promise((resolve, reject) => {
    const req = indexedDB.open(DB_NAME, 1);
    req.onupgradeneeded = () => {
      if (!req.result.objectStoreNames.contains(DB_STORE)) {
        req.result.createObjectStore(DB_STORE);
      }
    };
    req.onsuccess = () => resolve(req.result);
    req.onerror = () => reject(req.error);
  });
}

export async function saveGLBToIDB(
  modelId: string,
  buffer: ArrayBuffer,
  filename: string
): Promise<void> {
  const db = await openGLBDB();
  return new Promise((resolve, reject) => {
    const tx = db.transaction(DB_STORE, 'readwrite');
    tx.objectStore(DB_STORE).put({ buffer, filename }, modelId);
    tx.oncomplete = () => resolve();
    tx.onerror = () => reject(tx.error);
  });
}

export async function deleteGLBFromIDB(modelId: string): Promise<void> {
  const db = await openGLBDB();
  return new Promise((resolve, reject) => {
    const tx = db.transaction(DB_STORE, 'readwrite');
    tx.objectStore(DB_STORE).delete(modelId);
    tx.oncomplete = () => resolve();
    tx.onerror = () => reject(tx.error);
  });
}

export async function loadAllGLBRecordsFromIDB(): Promise<StoredGLBRecord[]> {
  try {
    const db = await openGLBDB();
    return await new Promise((resolve) => {
      const tx = db.transaction(DB_STORE, 'readonly');
      const store = tx.objectStore(DB_STORE);
      const keysReq = store.getAllKeys();
      keysReq.onsuccess = () => {
        const keys = keysReq.result as string[];
        if (!keys || keys.length === 0) {
          resolve([]);
          return;
        }
        const results: StoredGLBRecord[] = [];
        let pending = keys.length;
        keys.forEach((modelId) => {
          const recReq = db
            .transaction(DB_STORE, 'readonly')
            .objectStore(DB_STORE)
            .get(modelId);
          recReq.onsuccess = () => {
            const rec = recReq.result as { buffer?: ArrayBuffer; filename?: string } | undefined;
            if (rec && rec.buffer) {
              results.push({
                modelId: String(modelId),
                buffer: rec.buffer,
                filename: rec.filename || 'custom.glb',
              });
            }
            pending--;
            if (pending === 0) resolve(results);
          };
          recReq.onerror = () => {
            pending--;
            if (pending === 0) resolve(results);
          };
        });
      };
      keysReq.onerror = () => resolve([]);
    });
  } catch {
    return [];
  }
}

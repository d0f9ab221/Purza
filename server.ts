import 'dotenv/config';
import express, { type Request, type Response } from 'express';
import fs from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const DATA_DIR = path.resolve(__dirname, '.data');
const STORE_FILE = path.resolve(DATA_DIR, 'store.json');

interface ServerSavePayload {
  cash: number;
  day: number;
  timeMins: number;
  rating: number;
  xp: number;
  level: number;
  todayCustomers: number;
  todaySales: number;
  todayProfit: number;
  autoCashier: boolean;
  autoWorker: boolean;
  stock: Record<string, number>;
  prices: Record<string, number>;
  notes: string;
  updatedAt: string;
}

function ensureStoreFile(): void {
  if (!STORE_FILE.startsWith(DATA_DIR + path.sep)) {
    throw new Error('Invalid store file path');
  }
  if (!fs.existsSync(DATA_DIR)) {
    fs.mkdirSync(DATA_DIR, { recursive: true });
  }
  if (!fs.existsSync(STORE_FILE)) {
    fs.writeFileSync(STORE_FILE, JSON.stringify({ save: null, orders: [] }, null, 2), 'utf8');
  }
}

function readStore(): { save: ServerSavePayload | null; orders: unknown[] } {
  try {
    ensureStoreFile();
    const raw = fs.readFileSync(STORE_FILE, 'utf8');
    const parsed = JSON.parse(raw) as { save?: ServerSavePayload | null; orders?: unknown[] };
    return {
      save: parsed && typeof parsed.save === 'object' ? parsed.save : null,
      orders: Array.isArray(parsed?.orders) ? parsed.orders : [],
    };
  } catch {
    return { save: null, orders: [] };
  }
}

function writeStore(data: { save: ServerSavePayload | null; orders: unknown[] }): void {
  ensureStoreFile();
  fs.writeFileSync(STORE_FILE, JSON.stringify(data, null, 2), 'utf8');
}

function sanitizeNumberMap(input: unknown, min: number, max: number): Record<string, number> {
  const out: Record<string, number> = {};
  if (!input || typeof input !== 'object' || Array.isArray(input)) return out;
  const entries = Object.entries(input as Record<string, unknown>);
  for (const [k, v] of entries) {
    if (!/^[a-z0-9_]{1,40}$/i.test(k)) continue;
    const num = typeof v === 'number' && Number.isFinite(v) ? v : 0;
    out[k] = Math.max(min, Math.min(max, Math.round(num)));
  }
  return out;
}

function sanitizeSavePayload(body: unknown): ServerSavePayload | null {
  if (!body || typeof body !== 'object' || Array.isArray(body)) return null;
  const b = body as Record<string, unknown>;
  const num = (v: unknown, def: number, min: number, max: number) =>
    typeof v === 'number' && Number.isFinite(v) ? Math.max(min, Math.min(max, v)) : def;

  return {
    cash: num(b.cash, 45000, 0, 999_999_999),
    day: Math.round(num(b.day, 1, 1, 9999)),
    timeMins: num(b.timeMins, 540, 0, 1440),
    rating: num(b.rating, 4.5, 1, 5),
    xp: Math.round(num(b.xp, 0, 0, 99_999_999)),
    level: Math.round(num(b.level, 1, 1, 999)),
    todayCustomers: Math.round(num(b.todayCustomers, 0, 0, 100_000)),
    todaySales: num(b.todaySales, 0, 0, 999_999_999),
    todayProfit: num(b.todayProfit, 0, -999_999_999, 999_999_999),
    autoCashier: Boolean(b.autoCashier),
    autoWorker: Boolean(b.autoWorker),
    stock: sanitizeNumberMap(b.stock, 0, 500),
    prices: sanitizeNumberMap(b.prices, 10, 500_000),
    notes: typeof b.notes === 'string' ? b.notes.slice(0, 8000) : '',
    updatedAt: new Date().toISOString(),
  };
}

async function startServer(): Promise<void> {
  const app = express();
  app.use(express.json({ limit: '512kb' }));

  app.get('/api/health', (_req: Request, res: Response) => {
    res.json({ ok: true, service: 'purzabazaar-server', timestamp: Date.now() });
  });

  app.get('/api/store/state', (_req: Request, res: Response) => {
    const store = readStore();
    res.json({ ok: true, save: store.save });
  });

  app.post('/api/store/state', (req: Request, res: Response) => {
    const clean = sanitizeSavePayload(req.body);
    if (!clean) {
      res.status(400).json({ ok: false, error: 'Invalid store payload' });
      return;
    }
    const store = readStore();
    store.save = clean;
    writeStore(store);
    res.json({ ok: true, updatedAt: clean.updatedAt });
  });

  app.get('/api/marketing/orders', (_req: Request, res: Response) => {
    const store = readStore();
    res.json({ ok: true, orders: store.orders });
  });

  app.post('/api/marketing/orders', (req: Request, res: Response) => {
    const body = req.body as { orders?: unknown } | undefined;
    if (!body || !Array.isArray(body.orders) || body.orders.length > 100) {
      res.status(400).json({ ok: false, error: 'Invalid orders array' });
      return;
    }
    const store = readStore();
    store.orders = body.orders.slice(0, 64);
    writeStore(store);
    res.json({ ok: true, count: store.orders.length });
  });

  const isProd = process.env.NODE_ENV === 'production';
  if (!isProd) {
    const { createServer: createViteServer } = await import('vite');
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    const distDir = path.resolve(__dirname, 'dist');
    app.use(express.static(distDir));
    app.get('*', (_req: Request, res: Response) => {
      res.sendFile(path.join(distDir, 'index.html'));
    });
  }

  const port = Number(process.env.PORT) || 3000;
  app.listen(port, '0.0.0.0', () => {
    console.log(`PurzaBazaar server listening on http://0.0.0.0:${port}`);
  });
}

startServer().catch((err) => {
  console.error('Failed to start server:', err);
  process.exit(1);
});

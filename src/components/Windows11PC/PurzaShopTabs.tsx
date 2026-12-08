import React, { useEffect, useRef, useState } from 'react';
import { CCTV_SPECS, MARKETING_PRESETS, PARTS_BY_ID, PARTS_CATALOG, fmtPKR } from '../../data/catalog';
import type { PurzaEngine } from '../../game/engine/PurzaEngine';
import type { ClipRoles, GameSnapshot, W11AppId } from '../../types/game';
import { W11Icon } from './W11Icons';

interface PurzaShopTabsProps {
  activeTab: W11AppId;
  searchQuery: string;
  snapshot: GameSnapshot;
  engine: PurzaEngine | null;
  clipHostRef: React.RefObject<HTMLDivElement | null>;
  onNavigateTab: (tab: W11AppId) => void;
  onSearchChange: (q: string) => void;
  onPickGLBFile: (modelId: string) => void;
}

const CATEGORIES = ['All', 'Filters', 'Brakes', 'Engine', 'Tyres', 'Electrical', 'Body', 'Interior', 'Exhaust', 'Lights'];

const FALLBACK_ONLINE_CUST = {
  name: 'Valued Customer',
  city: 'Pakistan',
  avatarBg: '#1e3a8a',
  avatarUrl: 'https://randomuser.me/api/portraits/men/11.jpg',
};

// Safe arithmetic expression evaluator (no eval / no Function constructor)
function evaluateCalculatorExpr(raw: string): number {
  const s = raw.replace(/\s+/g, '');
  let pos = 0;

  const peek = () => s[pos];
  const consume = () => s[pos++];

  const parseNumber = (): number => {
    let sign = 1;
    if (peek() === '-') {
      consume();
      sign = -1;
    } else if (peek() === '+') {
      consume();
    }
    if (peek() === '(') {
      consume();
      const val = parseExpr();
      if (peek() === ')') consume();
      return sign * val;
    }
    const start = pos;
    while (pos < s.length && ((s[pos] >= '0' && s[pos] <= '9') || s[pos] === '.')) {
      pos++;
    }
    if (pos === start) throw new Error('Invalid number');
    const num = Number(s.slice(start, pos));
    if (!Number.isFinite(num)) throw new Error('Invalid number');
    return sign * num;
  };

  const parseTerm = (): number => {
    let val = parseNumber();
    while (pos < s.length && (peek() === '*' || peek() === '/')) {
      const op = consume();
      const rhs = parseNumber();
      val = op === '*' ? val * rhs : val / rhs;
    }
    return val;
  };

  const parseExpr = (): number => {
    let val = parseTerm();
    while (pos < s.length && (peek() === '+' || peek() === '-')) {
      const op = consume();
      const rhs = parseTerm();
      val = op === '+' ? val + rhs : val - rhs;
    }
    return val;
  };

  if (!s) return 0;
  const result = parseExpr();
  if (pos < s.length || !Number.isFinite(result)) {
    throw new Error('Syntax error');
  }
  return result;
}

export const PurzaShopTabs: React.FC<PurzaShopTabsProps> = ({
  activeTab,
  searchQuery,
  snapshot,
  engine,
  clipHostRef,
  onNavigateTab,
  onSearchChange,
  onPickGLBFile,
}) => {
  const [catalogCat, setCatalogCat] = useState('All');
  const [calcExpr, setCalcExpr] = useState('0');
  const cctvVpRef = useRef<HTMLDivElement | null>(null);

  const {
    gameState,
    wholesaleOrders,
    marketingOrders,
    truckActive,
    truckPhase,
    pcCart,
    thumbnails,
    glbInfo,
    allCharSlots,
    cctv,
    notes,
  } = snapshot;

  // Bind live hardware-scissor CCTV viewport when CCTV tab is open
  useEffect(() => {
    if (activeTab === 'cctv') {
      engine?.setCCTVDomElements(cctvVpRef.current, clipHostRef.current);
      return () => {
        engine?.setCCTVDomElements(null, null);
      };
    }
    engine?.setCCTVDomElements(null, null);
    return undefined;
  }, [activeTab, engine, clipHostRef]);

  const handleCalcPress = (btn: string) => {
    if (btn === 'C') {
      setCalcExpr('0');
      return;
    }
    if (btn === '⌫') {
      setCalcExpr((prev) => (prev.length > 1 ? prev.slice(0, -1) : '0'));
      return;
    }
    if (btn === '=') {
      try {
        const res = evaluateCalculatorExpr(calcExpr);
        setCalcExpr(String(Number.isInteger(res) ? res : Number(res.toFixed(4))));
      } catch {
        setCalcExpr('Error');
      }
      return;
    }
    setCalcExpr((prev) => (prev === '0' || prev === 'Error' ? btn : prev + btn));
  };

  if (activeTab === 'home') {
    const lowStock = PARTS_CATALOG.filter((p) => (gameState.stock[p.id] || 0) <= 2);
    const totalItemsInStore = PARTS_CATALOG.reduce((s, p) => s + (gameState.stock[p.id] || 0), 0);
    const maxCap = PARTS_CATALOG.reduce((s, p) => s + p.maxStock, 0);
    const fillPct = Math.min(100, Math.round((totalItemsInStore / Math.max(1, maxCap)) * 100));
    const profitMargin =
      gameState.todaySales > 0
        ? Math.round((gameState.todayProfit / gameState.todaySales) * 100)
        : 0;
    return (
      <>
        <div className="sh-kpi-grid">
          <div className="sh-card">
            <div className="sh-kpi-label">Store Balance</div>
            <div className="sh-kpi-val" style={{ color: '#047857' }}>
              {fmtPKR(gameState.cash)}
            </div>
          </div>
          <div className="sh-card">
            <div className="sh-kpi-label">Today Sales</div>
            <div className="sh-kpi-val">{fmtPKR(gameState.todaySales)}</div>
            <div style={{ fontSize: 10.5, color: '#0369a1', fontWeight: 700, marginTop: 2 }}>
              Margin: {profitMargin}% ({fmtPKR(gameState.todayProfit)} net)
            </div>
          </div>
          <div className="sh-card">
            <div className="sh-kpi-label">Shelf Capacity ({fillPct}%)</div>
            <div className="sh-kpi-val">{totalItemsInStore}/{maxCap} Parts</div>
          </div>
          <div className="sh-card">
            <div className="sh-kpi-label">Fleet & Shoppers</div>
            <div className="sh-kpi-val">
              {marketingOrders.length} Online • {wholesaleOrders.length} Rider
            </div>
          </div>
        </div>

        <div
          className="sh-card"
          style={{
            display: 'flex',
            flexWrap: 'wrap',
            justifyContent: 'space-between',
            alignItems: 'center',
            gap: 10,
            background: '#f8fafc',
          }}
        >
          <div>
            <div style={{ fontSize: 12.5, fontWeight: 800, color: '#0f172a' }}>
              Live Operations • 1F Mart + 2F Dyno & Showroom
            </div>
            <div style={{ fontSize: 11, color: '#64748b' }}>
              Active Shoppers: <b>{cctv.customerCount}</b> • Showroom Turntables:{' '}
              <b>{gameState.turntableSpeedMult === 0 ? 'Paused' : `${gameState.turntableSpeedMult}x`}</b>
            </div>
          </div>
          <div style={{ display: 'flex', flexWrap: 'wrap', gap: 6 }}>
            {[
              { lbl: 'Pause Cars', spd: 0 },
              { lbl: '1x Spin', spd: 1 },
              { lbl: '2x Spin', spd: 2 },
            ].map((sp) => (
              <button
                key={sp.lbl}
                type="button"
                className={gameState.turntableSpeedMult === sp.spd ? 'sh-btn-green' : 'sh-btn-outline'}
                onClick={() => engine?.setTurntableSpeed(sp.spd)}
              >
                {sp.lbl}
              </button>
            ))}
            <button
              type="button"
              className={gameState.showroomLightsBoost ? 'sh-btn-green' : 'sh-btn-outline'}
              onClick={() => engine?.toggleShowroomLights()}
            >
              Showroom Lights: {gameState.showroomLightsBoost ? 'BOOST' : 'STD'}
            </button>
            <button
              type="button"
              className={gameState.autoCashier ? 'sh-btn-green' : 'sh-btn-outline'}
              onClick={() => engine?.toggleAutoCashier()}
            >
              Cashier: {gameState.autoCashier ? 'AUTO' : 'MANUAL'}
            </button>
            <button
              type="button"
              className={gameState.autoWorker ? 'sh-btn-green' : 'sh-btn-outline'}
              onClick={() => engine?.toggleAutoWorker()}
            >
              Worker: {gameState.autoWorker ? 'AUTO' : 'OFF'}
            </button>
          </div>
        </div>

        <div className="sh-card">
          <div
            style={{
              display: 'flex',
              justifyContent: 'space-between',
              alignItems: 'center',
              flexWrap: 'wrap',
              gap: 8,
              marginBottom: 8,
            }}
          >
            <strong style={{ fontSize: 13.5 }}>
              Low Stock Alerts ({lowStock.length}) — Quick Wholesale Order
            </strong>
            <div style={{ display: 'flex', gap: 6, flexWrap: 'wrap' }}>
              {lowStock.length > 0 && (
                <button
                  type="button"
                  className="sh-btn-green"
                  onClick={() => engine?.restockLowItemsAuto()}
                >
                  <W11Icon name="bolt" size={14} /> Auto-Restock All ({lowStock.length})
                </button>
              )}
              <button
                type="button"
                className="sh-btn-outline"
                onClick={() => onNavigateTab('catalog')}
              >
                <W11Icon name="crate" size={14} /> Full Wholesale Catalog
              </button>
            </div>
          </div>
          {lowStock.length === 0 ? (
            <div style={{ color: '#047857', fontSize: 12.5, fontWeight: 600 }}>
              <W11Icon name="check" size={14} /> Sabhi shelves bhare hue hain! Koi low stock alert nahi.
            </div>
          ) : (
            <div className="sh-table-wrap">
              <table className="sh-table">
                <thead>
                  <tr>
                    <th>Purza</th>
                    <th>Shelf Stock</th>
                    <th>1 Box Rate</th>
                    <th>Quick Action</th>
                  </tr>
                </thead>
                <tbody>
                  {lowStock.map((p) => (
                    <tr key={p.id}>
                      <td>
                        <b>{p.name}</b>
                        <div style={{ fontSize: 10.5, color: '#64748b' }}>
                          {p.cat} • Box={p.boxQty} pcs
                        </div>
                      </td>
                      <td style={{ color: '#dc2626', fontWeight: 700 }}>
                        {gameState.stock[p.id] || 0}/{p.maxStock}
                      </td>
                      <td>{fmtPKR(p.wholesale * p.boxQty)}</td>
                      <td>
                        <div style={{ display: 'flex', gap: 6 }}>
                          <button
                            type="button"
                            className="sh-btn-green"
                            onClick={() => engine?.buyInstantBox(p.id)}
                          >
                            1-Tap Buy
                          </button>
                          <button
                            type="button"
                            className="sh-btn-outline"
                            onClick={() => engine?.addToCart(p.id, 1)}
                          >
                            + Cart
                          </button>
                        </div>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </div>
      </>
    );
  }

  if (activeTab === 'catalog') {
    const q = searchQuery.trim().toLowerCase();
    const list = PARTS_CATALOG.filter(
      (p) =>
        (catalogCat === 'All' || p.cat === catalogCat) &&
        (!q || p.name.toLowerCase().includes(q) || p.cat.toLowerCase().includes(q))
    );

    return (
      <>
        <div className="sh-cat-bar">
          {CATEGORIES.map((c) => (
            <button
              key={c}
              type="button"
              className={`sh-cat-btn ${catalogCat === c ? 'active' : ''}`}
              onClick={() => setCatalogCat(c)}
            >
              {c}
            </button>
          ))}
        </div>

        <div className="sh-catalog-grid">
          {list.map((p) => {
            const boxCost = p.wholesale * p.boxQty;
            const st = gameState.stock[p.id] || 0;
            const pct = Math.min(100, Math.round((st / Math.max(1, p.maxStock)) * 100));
            const curSell = gameState.prices[p.id] ?? p.sell;
            const unitProfit = curSell - p.wholesale;
            return (
              <div key={p.id} className="sh-prod-card">
                <div className="sh-prod-thumb">
                  {thumbnails[p.id] ? (
                    <img src={thumbnails[p.id]} alt={p.name} />
                  ) : (
                    <span style={{ fontSize: 11, color: '#64748b' }}>3D</span>
                  )}
                </div>
                <div style={{ fontSize: 13, fontWeight: 700, color: '#0f172a' }}>{p.name}</div>
                <div style={{ fontSize: 10.5, color: '#64748b' }}>
                  {p.cat} • Box: <b>{p.boxQty} pcs</b> • Margin: +{fmtPKR(unitProfit)}/pc
                </div>
                <div style={{ fontSize: 10.5, color: st <= 1 ? '#dc2626' : '#0f766e', fontWeight: 700 }}>
                  Stock: {st}/{p.maxStock}
                  <div style={{ height: 4, background: '#e2e8f0', borderRadius: 4, marginTop: 3, overflow: 'hidden' }}>
                    <div style={{ width: `${pct}%`, height: '100%', background: st <= 1 ? '#dc2626' : '#059669' }} />
                  </div>
                </div>
                <div style={{ fontSize: 13, fontWeight: 800, color: '#047857' }}>
                  {fmtPKR(boxCost)}{' '}
                  <small style={{ fontWeight: 400, color: '#64748b' }}>/box</small>
                </div>
                <div style={{ display: 'flex', gap: 5 }}>
                  <button
                    type="button"
                    className="sh-btn-green"
                    style={{ flex: 1 }}
                    onClick={() => engine?.buyInstantBox(p.id)}
                  >
                    Buy 1 Box
                  </button>
                  <button
                    type="button"
                    className="sh-btn-outline"
                    onClick={() => engine?.addToCart(p.id, 1)}
                  >
                    + Cart
                  </button>
                </div>
              </div>
            );
          })}
        </div>
      </>
    );
  }

  if (activeTab === 'cart') {
    const total = pcCart.reduce((s, it) => {
      const p = PARTS_BY_ID[it.partId];
      return s + (p ? p.wholesale * p.boxQty * it.qty : 0);
    }, 0);

    return (
      <div className="sh-card">
        <div style={{ fontSize: 14, fontWeight: 800, marginBottom: 10 }}>
          Wholesale Order Cart
        </div>
        {pcCart.length === 0 ? (
          <div style={{ fontSize: 12.5, color: '#64748b' }}>
            Cart khali hai. Buy Stock Catalog se boxes add karein.
          </div>
        ) : (
          <>
            <div className="sh-table-wrap">
              <table className="sh-table">
                <thead>
                  <tr>
                    <th>Purza</th>
                    <th>Boxes</th>
                    <th>Total Parts</th>
                    <th>Subtotal</th>
                    <th></th>
                  </tr>
                </thead>
                <tbody>
                  {pcCart.map((it, idx) => {
                    const p = PARTS_BY_ID[it.partId];
                    if (!p) return null;
                    return (
                      <tr key={it.partId}>
                        <td>
                          <b>{p.name}</b>
                        </td>
                        <td>
                          <button
                            type="button"
                            className="sh-btn-outline"
                            onClick={() => engine?.stepCartItem(idx, -1)}
                          >
                            -
                          </button>
                          <b style={{ margin: '0 8px' }}>{it.qty}</b>
                          <button
                            type="button"
                            className="sh-btn-outline"
                            onClick={() => engine?.stepCartItem(idx, 1)}
                          >
                            +
                          </button>
                        </td>
                        <td>{p.boxQty * it.qty} pcs</td>
                        <td style={{ fontWeight: 700 }}>
                          {fmtPKR(p.wholesale * p.boxQty * it.qty)}
                        </td>
                        <td>
                          <button
                            type="button"
                            className="sh-btn-outline"
                            style={{ color: '#dc2626', borderColor: '#fecaca' }}
                            onClick={() => engine?.removeCartItem(idx)}
                          >
                            ✕
                          </button>
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
            <div
              style={{
                display: 'flex',
                justifyContent: 'space-between',
                alignItems: 'center',
                marginTop: 12,
                paddingTop: 10,
                borderTop: '1px solid #e2e8f0',
              }}
            >
              <div style={{ fontSize: 14, fontWeight: 800 }}>
                Total Payable: <span style={{ color: '#047857' }}>{fmtPKR(total)}</span>
              </div>
              <button
                type="button"
                className="sh-btn-green"
                onClick={() => {
                  const ok = engine?.placeCartOrder();
                  if (ok) onNavigateTab('orders');
                }}
              >
                <W11Icon name="delivery" size={15} /> Order Karein (Rider Bhejein)
              </button>
            </div>
          </>
        )}
      </div>
    );
  }

  if (activeTab === 'orders') {
    const readyCount = marketingOrders.filter(
      (o) => o.status === 'Ready to Load' || o.status === 'Pending Online Order'
    ).length;

    return (
      <>
        <div className="sh-card" style={{ marginBottom: 12 }}>
          <div style={{ fontSize: 13.5, fontWeight: 800, marginBottom: 8 }}>
            Active Wholesale Stock Deliveries ({wholesaleOrders.length})
          </div>
          {wholesaleOrders.length === 0 ? (
            <div style={{ fontSize: 12, color: '#64748b' }}>
              Koi wholesale stock delivery raste mein nahi hai. Buy Stock se boxes mangwayein.
            </div>
          ) : (
            wholesaleOrders.map((ord) => {
              const totalSec = ord.totalEta || 6.5;
              const pct = Math.min(100, Math.max(8, Math.round(((totalSec - ord.eta) / totalSec) * 100)));
              const label = ord.items
                .map((i) => `${PARTS_BY_ID[i.partId]?.name || i.partId} x${i.qty} box`)
                .join(', ');
              return (
                <div
                  key={ord.id}
                  style={{
                    padding: '9px 0',
                    borderBottom: '1px solid #e2e8f0',
                    fontSize: 12,
                  }}
                >
                  <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                    <span>
                      <b>{ord.id}</b> — {label}
                    </span>
                    <span style={{ color: '#047857', fontWeight: 700, fontVariantNumeric: 'tabular-nums' }}>
                      <W11Icon name="delivery" size={14} /> Rider Raste Mein (~
                      {Math.max(1, Math.ceil(ord.eta))}s)
                    </span>
                  </div>
                  <div className="rider-track">
                    <div className="rider-fill" style={{ width: `${pct}%` }} />
                  </div>
                </div>
              );
            })
          )}
        </div>

        <div className="sh-card">
          <div
            style={{
              display: 'flex',
              justifyContent: 'space-between',
              alignItems: 'center',
              flexWrap: 'wrap',
              gap: 10,
              marginBottom: 12,
              paddingBottom: 10,
              borderBottom: '1px solid #e2e8f0',
            }}
          >
            <div>
              <div style={{ fontSize: 14.5, fontWeight: 800, color: '#0f172a' }}>
                🚚 PurzaCart Online Marketing & Delivery Fleet ({marketingOrders.length} Orders)
              </div>
              <div style={{ fontSize: 11.5, color: '#64748b', marginTop: 2 }}>
                Verified Online Customer Profiles • Truck 1 baar mein up to 8 online orders load
                karke deliver karega
              </div>
            </div>
            <div style={{ display: 'flex', gap: 6, flexWrap: 'wrap' }}>
              <button
                type="button"
                className="sh-btn-outline"
                onClick={() => engine?.packAllMarketingOrders()}
              >
                Pack All Pending
              </button>
              <button
                type="button"
                className="sh-btn-green"
                disabled={truckActive || readyCount === 0}
                style={{ height: 34, padding: '0 14px', fontSize: 12 }}
                onClick={() => engine?.dispatchDeliveryTruck()}
              >
                {truckActive
                  ? `Truck ${truckPhase === 'dispatch' ? 'Delivering...' : 'Returning...'}`
                  : '🚚 Load Truck & Dispatch'}
              </button>
            </div>
          </div>

          <div
            style={{
              display: 'grid',
              gridTemplateColumns: 'repeat(auto-fit, minmax(200px, 1fr))',
              gap: 8,
              marginBottom: 12,
              padding: 10,
              borderRadius: 8,
              background: '#f1f5f9',
              border: '1px solid #cbd5e1',
            }}
          >
            {MARKETING_PRESETS.map((mp) => {
              const activeCamp = gameState.activeCampaigns.find((c) => c.id === mp.id);
              return (
                <div
                  key={mp.id}
                  style={{
                    background: '#ffffff',
                    borderRadius: 7,
                    padding: 8,
                    border: activeCamp ? '1px solid #059669' : '1px solid #e2e8f0',
                    display: 'flex',
                    flexDirection: 'column',
                    gap: 4,
                  }}
                >
                  <div style={{ fontSize: 11.5, fontWeight: 800, color: '#0f172a' }}>{mp.name}</div>
                  <div style={{ fontSize: 10, color: '#64748b' }}>
                    {mp.channel} • +{mp.instantOrders} Orders • {mp.multiplier}x Traffic
                  </div>
                  <button
                    type="button"
                    className={activeCamp ? 'sh-btn-outline' : 'sh-btn-green'}
                    disabled={Boolean(activeCamp)}
                    style={{ marginTop: 2, fontSize: 10.5 }}
                    onClick={() => engine?.launchMarketingCampaign(mp.id)}
                  >
                    {activeCamp
                      ? `LIVE (${Math.ceil(activeCamp.remainingSec)}s)`
                      : `Run Ad • ${fmtPKR(mp.cost)}`}
                  </button>
                </div>
              );
            })}
          </div>

          <div
            style={{
              display: 'grid',
              gridTemplateColumns: 'repeat(auto-fill, minmax(255px, 1fr))',
              gap: 10,
            }}
          >
            {marketingOrders.map((ord) => {
              const cust = ord.customer ?? FALLBACK_ONLINE_CUST;
              const itemsText = ord.items
                .map((it) => `${PARTS_BY_ID[it.partId]?.name || it.partId} (x${it.qty})`)
                .join(', ');
              const isReady = ord.status === 'Ready to Load';
              return (
                <div
                  key={ord.id}
                  style={{
                    border: '1px solid #e2e8f0',
                    borderRadius: 10,
                    padding: 10,
                    background: '#f8fafc',
                    display: 'flex',
                    flexDirection: 'column',
                    gap: 8,
                  }}
                >
                  <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
                    <div
                      style={{
                        width: 42,
                        height: 42,
                        borderRadius: '50%',
                        background: cust.avatarBg,
                        overflow: 'hidden',
                        flexShrink: 0,
                        border: '2px solid #ffffff',
                        boxShadow: '0 2px 6px rgba(0,0,0,0.18)',
                        display: 'flex',
                        alignItems: 'center',
                        justifyContent: 'center',
                        color: '#ffffff',
                        fontSize: 13,
                        fontWeight: 800,
                      }}
                    >
                      <img
                        src={cust.avatarUrl || FALLBACK_ONLINE_CUST.avatarUrl}
                        alt={cust.name}
                        referrerPolicy="no-referrer"
                        loading="lazy"
                        style={{
                          width: '100%',
                          height: '100%',
                          objectFit: 'cover',
                          display: 'block',
                        }}
                        onError={(e) => {
                          const img = e.currentTarget;
                          img.style.display = 'none';
                          if (img.parentElement) {
                            const initials = cust.name
                              .split(' ')
                              .map((w) => w[0])
                              .slice(0, 2)
                              .join('')
                              .toUpperCase();
                            img.parentElement.textContent = initials || 'C';
                          }
                        }}
                      />
                    </div>
                    <div style={{ minWidth: 0, flex: 1 }}>
                      <div
                        style={{
                          fontSize: 12.5,
                          fontWeight: 800,
                          color: '#0f172a',
                          whiteSpace: 'nowrap',
                          overflow: 'hidden',
                          textOverflow: 'ellipsis',
                        }}
                      >
                        {cust.name}
                      </div>
                      <div style={{ fontSize: 10.5, color: '#64748b' }}>
                        {ord.id} • {cust.city}
                      </div>
                    </div>
                    <span
                      style={{
                        fontSize: 10,
                        fontWeight: 700,
                        padding: '2px 7px',
                        borderRadius: 6,
                        background: isReady ? '#dcfce7' : '#fef3c7',
                        color: isReady ? '#166534' : '#92400e',
                        whiteSpace: 'nowrap',
                      }}
                    >
                      {ord.status}
                    </span>
                  </div>
                  <div style={{ fontSize: 11.5, color: '#334155', lineHeight: 1.35 }}>
                    <b>Order:</b> {itemsText}
                  </div>
                  <div
                    style={{
                      display: 'flex',
                      justifyContent: 'space-between',
                      alignItems: 'center',
                      borderTop: '1px dashed #cbd5e1',
                      paddingTop: 6,
                      fontSize: 11.5,
                    }}
                  >
                    <span style={{ color: '#64748b' }}>COD Bill:</span>
                    <b style={{ color: '#047857', fontSize: 12.5 }}>{fmtPKR(ord.total)}</b>
                  </div>
                </div>
              );
            })}
          </div>
        </div>
      </>
    );
  }

  if (activeTab === 'pricing') {
    const q = searchQuery.trim().toLowerCase();
    const list = PARTS_CATALOG.filter(
      (p) => !q || p.name.toLowerCase().includes(q) || p.cat.toLowerCase().includes(q)
    );
    return (
      <div className="sh-card">
        <div
          style={{
            display: 'flex',
            justifyContent: 'space-between',
            alignItems: 'center',
            flexWrap: 'wrap',
            gap: 8,
            marginBottom: 10,
          }}
        >
          <div>
            <div style={{ fontSize: 13.5, fontWeight: 800 }}>
              Pricing & Margin Studio (Live Customer Price Tags)
            </div>
            <div style={{ fontSize: 11, color: '#64748b' }}>
              Note: 40% se zyada markup par customers price high dekh kar wapas ja sakte hain.
            </div>
          </div>
          <div style={{ display: 'flex', gap: 5, flexWrap: 'wrap' }}>
            <button
              type="button"
              className="sh-btn-outline"
              onClick={() => engine?.applyGlobalMarkup(15)}
            >
              +15% Volume
            </button>
            <button
              type="button"
              className="sh-btn-green"
              onClick={() => engine?.applyGlobalMarkup(30)}
            >
              +30% Optimal
            </button>
            <button
              type="button"
              className="sh-btn-outline"
              onClick={() => engine?.applyGlobalMarkup(38)}
            >
              +38% Max Safe
            </button>
            <button
              type="button"
              className="sh-btn-outline"
              onClick={() => engine?.applyGlobalMarkup('market')}
            >
              Reset MRP
            </button>
          </div>
        </div>
        <div className="sh-table-wrap">
          <table className="sh-table">
            <thead>
              <tr>
                <th>Purza</th>
                <th>Cost</th>
                <th>Market MRP</th>
                <th>Profit / Margin</th>
                <th>Your Sell Price (PKR)</th>
              </tr>
            </thead>
            <tbody>
              {list.map((p) => {
                const cur = gameState.prices[p.id] ?? p.sell;
                const unitProfit = cur - p.wholesale;
                const marginPct = Math.round((unitProfit / Math.max(1, p.wholesale)) * 100);
                const overPriced = cur > p.sell * 1.4;
                return (
                  <tr key={p.id}>
                    <td>
                      <b>{p.name}</b>
                    </td>
                    <td>{fmtPKR(p.wholesale)}</td>
                    <td style={{ color: '#64748b' }}>{fmtPKR(p.sell)}</td>
                    <td
                      style={{
                        color: overPriced ? '#dc2626' : unitProfit >= 0 ? '#047857' : '#dc2626',
                        fontWeight: 700,
                      }}
                    >
                      {fmtPKR(unitProfit)} ({marginPct}%)
                      {overPriced ? ' ⚠' : ''}
                    </td>
                    <td>
                      <div style={{ display: 'flex', alignItems: 'center', gap: 5 }}>
                        <button
                          type="button"
                          className="sh-btn-outline"
                          onClick={() => engine?.stepPartPrice(p.id, -50)}
                        >
                          -50
                        </button>
                        <input
                          type="number"
                          className="sh-price-input"
                          value={cur}
                          onChange={(e) => {
                            const val = parseFloat(e.target.value);
                            if (Number.isFinite(val)) engine?.setPartPrice(p.id, val);
                          }}
                        />
                        <button
                          type="button"
                          className="sh-btn-outline"
                          onClick={() => engine?.stepPartPrice(p.id, 50)}
                        >
                          +50
                        </button>
                      </div>
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      </div>
    );
  }

  if (activeTab === 'analytics') {
    const catMap = new Map<string, { retailVal: number; costVal: number; units: number }>();
    let totalCostVal = 0;
    let totalRetailVal = 0;
    PARTS_CATALOG.forEach((p) => {
      const q = gameState.stock[p.id] || 0;
      const sell = gameState.prices[p.id] || p.sell;
      const cVal = q * p.wholesale;
      const rVal = q * sell;
      totalCostVal += cVal;
      totalRetailVal += rVal;
      const prev = catMap.get(p.cat) || { retailVal: 0, costVal: 0, units: 0 };
      prev.retailVal += rVal;
      prev.costVal += cVal;
      prev.units += q;
      catMap.set(p.cat, prev);
    });
    const catStats = Array.from(catMap.entries()).map(([cat, v]) => ({ cat, ...v }));
    const maxRetailCat = Math.max(1, ...catStats.map((c) => c.retailVal));
    const marginPct =
      gameState.todaySales > 0
        ? ((gameState.todayProfit / gameState.todaySales) * 100).toFixed(1)
        : '0.0';

    return (
      <>
        <div className="sh-kpi-grid">
          <div className="sh-card">
            <div className="sh-kpi-label">Today Revenue</div>
            <div className="sh-kpi-val" style={{ color: '#047857' }}>
              {fmtPKR(gameState.todaySales)}
            </div>
          </div>
          <div className="sh-card">
            <div className="sh-kpi-label">Net Profit ({marginPct}%)</div>
            <div className="sh-kpi-val" style={{ color: '#0284c7' }}>
              {fmtPKR(gameState.todayProfit)}
            </div>
          </div>
          <div className="sh-card">
            <div className="sh-kpi-label">Inventory Retail Worth</div>
            <div className="sh-kpi-val">{fmtPKR(totalRetailVal)}</div>
            <div style={{ fontSize: 10.5, color: '#64748b' }}>
              Cost Basis: {fmtPKR(totalCostVal)}
            </div>
          </div>
          <div className="sh-card">
            <div className="sh-kpi-label">Served / Lost</div>
            <div className="sh-kpi-val">
              {gameState.todayCustomers} / <span style={{ color: '#dc2626' }}>{gameState.todayLost}</span>
            </div>
          </div>
        </div>

        <div className="sh-card">
          <div style={{ fontSize: 13.5, fontWeight: 800, marginBottom: 8 }}>
            Inventory Stock Value by Department
          </div>
          <svg
            viewBox="0 0 640 165"
            style={{ width: '100%', height: 155, display: 'block' }}
            aria-label="Category stock valuation chart"
          >
            {catStats.map((cs, idx) => {
              const barW = Math.max(4, Math.round((cs.retailVal / maxRetailCat) * 380));
              const y = idx * 17 + 6;
              return (
                <g key={cs.cat}>
                  <text x="4" y={y + 11} fontSize="10.5" fontWeight="700" fill="#334155">
                    {cs.cat}
                  </text>
                  <rect x="96" y={y + 1} width="380" height="12" rx="3" fill="#e2e8f0" />
                  <rect x="96" y={y + 1} width={barW} height="12" rx="3" fill="#059669" />
                  <text x="484" y={y + 11} fontSize="10" fontWeight="700" fill="#0f172a">
                    {fmtPKR(cs.retailVal)} ({cs.units}u)
                  </text>
                </g>
              );
            })}
          </svg>
        </div>

        <div className="sh-card">
          <div style={{ fontSize: 13.5, fontWeight: 800, marginBottom: 8 }}>
            Store Performance Ledger
          </div>
          <div style={{ fontSize: 12.5, color: '#334155', lineHeight: 1.7 }}>
            <div>
              Store Level: <b>Level {gameState.level}</b> ({gameState.xp} XP) • Ad Reach:{' '}
              <b>{gameState.marketingReachTotal.toLocaleString()}</b>
            </div>
            <div>
              Store Rating:{' '}
              <b style={{ color: '#b45309', display: 'inline-flex', alignItems: 'center', gap: 4 }}>
                <W11Icon name="star" size={14} /> {gameState.rating.toFixed(2)} / 5.00
              </b>
            </div>
            <div>
              Auto Cashier:{' '}
              <b>{gameState.autoCashier ? 'Active (Auto Billing)' : 'OFF (Manual)'}</b> • Auto
              Worker: <b>{gameState.autoWorker ? 'Active (Auto Shelf Fill)' : 'OFF'}</b>
            </div>
          </div>
        </div>
      </>
    );
  }

  if (activeTab === 'glb') {
    const q = searchQuery.trim().toLowerCase();
    const truckInfo = glbInfo['delivery_truck'];
    const filteredParts = PARTS_CATALOG.filter(
      (p) => !q || p.name.toLowerCase().includes(q) || p.cat.toLowerCase().includes(q)
    );

    const clipRolesMeta: Array<{ key: keyof ClipRoles; label: string }> = [
      { key: 'walk1', label: 'Walk 1' },
      { key: 'walk2', label: 'Walk 2' },
      { key: 'pick', label: 'Pick' },
      { key: 'wait', label: 'Wait' },
    ];

    return (
      <>
        <div
          className="sh-card"
          style={{
            marginBottom: 12,
            borderColor: '#d97706',
            background: '#fffbeb',
          }}
        >
          <div
            style={{
              display: 'flex',
              justifyContent: 'space-between',
              alignItems: 'center',
              flexWrap: 'wrap',
              gap: 10,
            }}
          >
            <div>
              <div style={{ fontSize: 14, fontWeight: 800, color: '#92400e' }}>
                🚚 Delivery Fleet (.GLB Vehicle Slot)
              </div>
              <div style={{ fontSize: 11.5, color: '#b45309', marginTop: 2 }}>
                Apna low-poly / Moxel Delivery Truck .GLB upload karein!{' '}
                <b>Tyre Spin Kinematics</b> har truck par automatically kaam karegi.
              </div>
            </div>
            <div style={{ display: 'flex', gap: 6, alignItems: 'center' }}>
              <button
                type="button"
                className="sh-btn-green"
                style={{ background: '#d97706' }}
                onClick={() => onPickGLBFile('delivery_truck')}
              >
                {truckInfo?.customName ? 'Replace Truck GLB' : 'Upload Truck .GLB'}
              </button>
              {truckInfo?.customName && (
                <button
                  type="button"
                  className="sh-btn-outline"
                  onClick={() => engine?.resetGLBSlot('delivery_truck')}
                >
                  Reset Default
                </button>
              )}
            </div>
          </div>
          {truckInfo?.customName && (
            <div
              style={{
                fontSize: 11,
                color: '#047857',
                fontWeight: 700,
                marginTop: 6,
                background: '#dcfce7',
                padding: '4px 8px',
                borderRadius: 6,
                display: 'inline-block',
              }}
            >
              ✓ Active: {truckInfo.customName} (Tyres Auto-Rotation Linked)
            </div>
          )}
        </div>

        <div className="sh-card">
          <div
            style={{
              display: 'flex',
              justifyContent: 'space-between',
              alignItems: 'flex-start',
              gap: 8,
              flexWrap: 'wrap',
            }}
          >
            <div>
              <div style={{ fontSize: 13.5, fontWeight: 800, marginBottom: 4 }}>
                3D Characters & Staff (.GLB Slots)
              </div>
              <div style={{ fontSize: 12, color: '#64748b', marginBottom: 8 }}>
                Har customer/staff slot par apna rigged ya static <code>.glb</code> model upload
                karein (IndexedDB mein save hota hai).
              </div>
            </div>
            <button
              type="button"
              className="sh-btn-green"
              style={{ height: 32, padding: '0 12px', fontSize: 11.5 }}
              onClick={() => engine?.addCustomerSlot()}
            >
              + Add Customer Slot
            </button>
          </div>

          <div className="sh-catalog-grid">
            {allCharSlots.map((c) => {
              const info = glbInfo[c.id];
              const customName = info?.customName;
              const isWorkerSlot = c.id === 'char_worker';
              const isExtraSlot = Boolean(c.isExtra);
              const clips = info?.clips || [];
              const roles = info?.clipRoles || {};

              return (
                <div
                  key={c.id}
                  className="sh-prod-card"
                  style={
                    customName ? { borderColor: '#008060', background: '#f0fdf4' } : undefined
                  }
                >
                  <div className="sh-prod-thumb">
                    {thumbnails[c.id] ? (
                      <img src={thumbnails[c.id]} alt={c.name} />
                    ) : (
                      <span style={{ fontSize: 11, color: '#64748b' }}>3D Rig</span>
                    )}
                  </div>
                  <div style={{ fontSize: 12.5, fontWeight: 700, color: '#0f172a' }}>{c.name}</div>
                  <div style={{ fontSize: 10.5, color: '#64748b' }}>
                    {c.role} •{' '}
                    <span
                      style={{
                        color: customName ? '#047857' : '#64748b',
                        fontWeight: customName ? 700 : 400,
                      }}
                    >
                      {customName || 'Default Rigged'}
                    </span>
                  </div>
                  <div style={{ fontSize: 10, color: '#0369a1', fontWeight: 600 }}>
                    {info?.animMode || 'Walk + Pick + Counter Wait'}
                  </div>

                  {isWorkerSlot && (
                    <button
                      type="button"
                      className={gameState.workerUseBuiltinAnim ? 'sh-btn-green' : 'sh-btn-outline'}
                      style={{ fontSize: 10.5, padding: '4px 7px' }}
                      onClick={() => engine?.toggleWorkerBuiltinAnim()}
                    >
                      {gameState.workerUseBuiltinAnim
                        ? 'Anim: Built-in Worker (Walk + Carry)'
                        : 'Anim: GLB Built-in Clips'}
                    </button>
                  )}

                  {clips.length > 0 && c.role === 'Customer' && (
                    <div
                      style={{
                        display: 'grid',
                        gridTemplateColumns: 'minmax(0, 1fr) minmax(0, 1fr)',
                        gap: 4,
                        background: '#f8fafc',
                        border: '1px solid #cbd5e1',
                        borderRadius: 6,
                        padding: 5,
                        overflow: 'hidden',
                      }}
                    >
                      {clipRolesMeta.map((r) => (
                        <label
                          key={r.key}
                          style={{
                            fontSize: 9.5,
                            color: '#475569',
                            display: 'flex',
                            flexDirection: 'column',
                            gap: 1,
                            minWidth: 0,
                          }}
                        >
                          <span>{r.label}:</span>
                          <select
                            value={roles[r.key] || ''}
                            style={{
                              width: '100%',
                              minWidth: 0,
                              fontSize: 10,
                              padding: '2px 3px',
                              border: '1px solid #cbd5e1',
                              borderRadius: 4,
                              background: '#fff',
                              color: '#0f172a',
                            }}
                            onChange={(e) =>
                              engine?.setClipRole(c.id, r.key, e.target.value)
                            }
                          >
                            <option value="">(Auto)</option>
                            {clips.map((cl) => (
                              <option key={cl.name} value={cl.name}>
                                {cl.name} ({cl.movingTracks}mv)
                              </option>
                            ))}
                          </select>
                        </label>
                      ))}
                    </div>
                  )}

                  <div style={{ display: 'flex', gap: 5, marginTop: 2 }}>
                    <button
                      type="button"
                      className="sh-btn-green"
                      style={{ flex: 1, fontSize: 11 }}
                      onClick={() => onPickGLBFile(c.id)}
                    >
                      {customName ? 'Replace' : 'Upload .GLB'}
                    </button>
                    {customName && (
                      <button
                        type="button"
                        className="sh-btn-outline"
                        style={{ fontSize: 11 }}
                        onClick={() => engine?.resetGLBSlot(c.id)}
                      >
                        Reset
                      </button>
                    )}
                    {isExtraSlot && (
                      <button
                        type="button"
                        className="sh-btn-outline"
                        style={{ fontSize: 11, color: '#dc2626', borderColor: '#fecaca' }}
                        onClick={() => engine?.deleteExtraCustomerSlot(c.id)}
                      >
                        Delete
                      </button>
                    )}
                  </div>
                </div>
              );
            })}
          </div>
        </div>

        <div className="sh-card">
          <div style={{ fontSize: 13.5, fontWeight: 800, marginBottom: 6 }}>
            3D Spare Parts (.GLB Asset Manager)
          </div>
          <div style={{ fontSize: 12, color: '#64748b', marginBottom: 10 }}>
            Upload custom <code>.glb</code> models directly from your phone or PC to replace any
            spare part on the shelves.
          </div>
          <div className="sh-catalog-grid">
            {filteredParts.map((p) => {
              const customName = glbInfo[p.id]?.customName;
              return (
                <div key={p.id} className="sh-prod-card">
                  <div className="sh-prod-thumb">
                    {thumbnails[p.id] ? (
                      <img src={thumbnails[p.id]} alt={p.name} />
                    ) : (
                      <span style={{ fontSize: 11, color: '#64748b' }}>3D</span>
                    )}
                  </div>
                  <div style={{ fontSize: 12.5, fontWeight: 700, color: '#0f172a' }}>{p.name}</div>
                  <div
                    style={{
                      fontSize: 10.5,
                      color: customName ? '#047857' : '#64748b',
                      fontWeight: customName ? 700 : 400,
                    }}
                  >
                    {customName ? `Custom: ${customName}` : 'Built-in 3D Model'}
                  </div>
                  <div style={{ display: 'flex', gap: 5, marginTop: 2 }}>
                    <button
                      type="button"
                      className="sh-btn-green"
                      style={{ flex: 1, fontSize: 11 }}
                      onClick={() => onPickGLBFile(p.id)}
                    >
                      {customName ? 'Replace' : 'Upload .GLB'}
                    </button>
                    {customName && (
                      <button
                        type="button"
                        className="sh-btn-outline"
                        style={{ fontSize: 11 }}
                        onClick={() => engine?.resetGLBSlot(p.id)}
                      >
                        Reset
                      </button>
                    )}
                  </div>
                </div>
              );
            })}
          </div>
        </div>
      </>
    );
  }

  if (activeTab === 'cctv') {
    const isQuad = cctv.selectedCam < 0;
    const zoomLabel = cctv.zoomFov < 50 ? '1.6x' : '1.0x';

    return (
      <div className="cctv-nvr-card">
        <div className="cctv-toolbar">
          <div className="cctv-btn-group">
            <button
              type="button"
              className={isQuad ? 'sh-btn-green' : 'sh-btn-outline'}
              onClick={() => engine?.setCCTVCam(-1)}
            >
              Quad 4x
            </button>
            {CCTV_SPECS.map((spec, idx) => (
              <button
                key={spec.id}
                type="button"
                className={cctv.selectedCam === idx ? 'sh-btn-green' : 'sh-btn-outline'}
                onClick={() => engine?.setCCTVCam(idx)}
              >
                {spec.id}
              </button>
            ))}
          </div>

          <div className="cctv-btn-group">
            <button
              type="button"
              className="sh-btn-outline"
              disabled={isQuad}
              onClick={() => engine?.panCCTVCam(0.18)}
            >
              ◀ Pan
            </button>
            <button
              type="button"
              className="sh-btn-outline"
              disabled={isQuad}
              onClick={() => engine?.panCCTVCam(0)}
            >
              Center
            </button>
            <button
              type="button"
              className="sh-btn-outline"
              disabled={isQuad}
              onClick={() => engine?.panCCTVCam(-0.18)}
            >
              Pan ▶
            </button>
            <button
              type="button"
              className="sh-btn-outline"
              disabled={isQuad}
              onClick={() => engine?.toggleCCTVZoom()}
            >
              Zoom {isQuad ? '1.0x' : zoomLabel}
            </button>
            <button
              type="button"
              className={cctv.autoSweep ? 'sh-btn-green' : 'sh-btn-outline'}
              onClick={() => engine?.toggleCCTVSweep()}
            >
              Auto Sweep: {cctv.autoSweep ? 'ON' : 'OFF'}
            </button>
          </div>
        </div>

        <div id="cctv-viewport" ref={cctvVpRef}>
          {isQuad ? (
            <div className="cctv-quad-grid">
              {CCTV_SPECS.map((spec, idx) => (
                <div
                  key={spec.id}
                  className="cctv-tile"
                  onClick={() => engine?.setCCTVCam(idx)}
                >
                  <div className="cctv-osd-bar">
                    <span>
                      <span className="cctv-live-dot" />
                      {spec.id} • {spec.zone}
                    </span>
                    <span id={`cctv-osd-clk-${idx}`}>{cctv.clockTag}</span>
                  </div>
                  <span className="cctv-bracket tl" />
                  <span className="cctv-bracket tr" />
                  <span className="cctv-bracket bl" />
                  <span className="cctv-bracket br" />
                </div>
              ))}
            </div>
          ) : (
            <div className="cctv-osd-single" onClick={() => engine?.setCCTVCam(-1)}>
              <div className="cctv-osd-bar">
                <span>
                  <span className="cctv-live-dot" />
                  LIVE • {cctv.camId} — {cctv.zone}
                </span>
                <span>{cctv.clockTag}</span>
              </div>
              <span className="cctv-bracket tl" />
              <span className="cctv-bracket tr" />
              <span className="cctv-bracket bl" />
              <span className="cctv-bracket br" />
              <div className="cctv-osd-foot">
                <span>
                  PTZ Pan {cctv.panDeg >= 0 ? `+${cctv.panDeg}` : cctv.panDeg}° • Zoom{' '}
                  {cctv.zoomFov < 50 ? '1.6x' : '1.0x'} • Customers: {cctv.customerCount}
                </span>
                <span>Tap Feed for 4-Cam Quad View</span>
              </div>
            </div>
          )}
        </div>
      </div>
    );
  }

  if (activeTab === 'staff') {
    return (
      <>
        <div className="sh-card">
          <div style={{ fontSize: 14, fontWeight: 800, marginBottom: 10 }}>
            Store Staff & Automation Control
          </div>
          <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(220px, 1fr))', gap: 10 }}>
            <div style={{ border: '1px solid #e2e8f0', borderRadius: 8, padding: 10 }}>
              <div style={{ fontSize: 13, fontWeight: 700 }}>Auto Cashier Staff</div>
              <div style={{ fontSize: 11.5, color: '#64748b', margin: '4px 0 8px' }}>
                Counter par customers ko khud bill aur VIP packing deta hai.
              </div>
              <button
                type="button"
                className={gameState.autoCashier ? 'sh-btn-green' : 'sh-btn-outline'}
                onClick={() => engine?.toggleAutoCashier()}
              >
                {gameState.autoCashier ? 'Auto Cashier: ON' : 'Auto Cashier: OFF'}
              </button>
            </div>
            <div style={{ border: '1px solid #e2e8f0', borderRadius: 8, padding: 10 }}>
              <div style={{ fontSize: 13, fontWeight: 700 }}>Auto Stocking Worker</div>
              <div style={{ fontSize: 11.5, color: '#64748b', margin: '4px 0 8px' }}>
                Darwaze ke bahar wale boxes utha kar shelves par set karta hai.
              </div>
              <button
                type="button"
                className={gameState.autoWorker ? 'sh-btn-green' : 'sh-btn-outline'}
                onClick={() => engine?.toggleAutoWorker()}
              >
                {gameState.autoWorker ? 'Auto Worker: ON' : 'Auto Worker: OFF'}
              </button>
            </div>
          </div>
        </div>

        <div className="sh-card">
          <div style={{ fontSize: 13.5, fontWeight: 800, marginBottom: 8 }}>
            Graphics Preset (PC Performance)
          </div>
          <div style={{ display: 'flex', gap: 8 }}>
            {(['low', 'medium', 'high'] as const).map((q) => (
              <button
                key={q}
                type="button"
                className={snapshot.quality === q ? 'sh-btn-green' : 'sh-btn-outline'}
                onClick={() => engine?.applyQuality(q)}
              >
                {q === 'low' ? 'Low' : q === 'medium' ? 'HD 50 FPS' : 'Ultra'}
              </button>
            ))}
          </div>
        </div>
      </>
    );
  }

  if (activeTab === 'calc') {
    const keys = [
      'C', '(', ')', '/',
      '7', '8', '9', '*',
      '4', '5', '6', '-',
      '1', '2', '3', '+',
      '0', '.', '⌫', '=',
    ];
    return (
      <div style={{ display: 'flex', justifyContent: 'center', padding: '12px 0' }}>
        <div className="calc-wrap" style={{ width: '100%' }}>
          <div style={{ fontSize: 11.5, color: '#94a3b8', fontWeight: 600 }}>
            Windows 11 Calculator — Purza Profit Helper
          </div>
          <div className="calc-display" id="calc-screen">
            {calcExpr}
          </div>
          <div className="calc-grid">
            {keys.map((k) => {
              const isOp = ['/', '*', '-', '+', '(', ')'].includes(k);
              const isEq = k === '=';
              return (
                <button
                  key={k}
                  type="button"
                  className={`calc-btn ${isEq ? 'eq' : isOp ? 'op' : ''}`}
                  onClick={() => handleCalcPress(k)}
                >
                  {k}
                </button>
              );
            })}
          </div>
        </div>
      </div>
    );
  }

  // notepad
  return (
    <div className="sh-card">
      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 8 }}>
        <strong style={{ fontSize: 13.5 }}>Store Notes.txt — Auto Saved</strong>
        <span style={{ fontSize: 11, color: '#047857', fontWeight: 600 }}>Saved in Browser & Server</span>
      </div>
      <textarea
        id="pc-notepad-area"
        value={notes}
        onChange={(e) => engine?.setNotes(e.target.value)}
        placeholder="Yahan dukaan ke daily notes likhein..."
      />
    </div>
  );
};

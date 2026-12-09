import React, { useEffect, useRef, useState } from 'react';
import type { PlayerMapPose, TruckTelemetry } from '../types/game';

interface GtaCargoMapProps {
  truck: TruckTelemetry;
  player: PlayerMapPose;
  pendingCount: number;
  readyCount: number;
  landscape?: boolean;
  onPackAll: () => void;
  onDispatch: () => void;
}

type CamMode = 'city' | 'truck' | 'player';

// Representative city block silhouettes aligned with purzaWorld.js roads & skyline
const CITY_BLOCKS: Array<[number, number, number, number]> = [
  [-118, 66, 36, 26],
  [-74, 66, 36, 28],
  [40, 66, 38, 26],
  [88, 66, 36, 28],
  [-118, 104, 42, 42],
  [-66, 104, 46, 40],
  [-10, 104, 44, 42],
  [44, 104, 46, 40],
  [96, 104, 30, 42],
  [-118, -108, 42, 38],
  [-64, -108, 42, 36],
  [-10, -108, 42, 36],
  [44, -108, 42, 36],
  [96, -108, 30, 38],
  [-118, -56, 38, 44],
  [-68, -56, 40, 44],
  [44, -56, 40, 44],
  [92, -56, 34, 44],
  [-118, 2, 38, 32],
  [-70, 2, 38, 32],
  [44, 2, 38, 32],
  [90, 2, 36, 32],
];

const TREES_APPROX: Array<[number, number]> = [
  [-23, 22], [-23, 30], [-23, 38],
  [23, 22], [23, 30], [23, 38],
  [-54, 40.4], [-90, 40.4], [54, 40.4], [90, 40.4],
  [-54, 55.6], [-90, 55.6], [54, 55.6], [90, 55.6],
];

export const GtaCargoMap: React.FC<GtaCargoMapProps> = ({
  truck,
  player,
  pendingCount,
  readyCount,
  landscape = false,
  onPackAll,
  onDispatch,
}) => {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const [camMode, setCamMode] = useState<CamMode>(truck.active ? 'truck' : 'city');
  const [zoomMult, setZoomMult] = useState<number>(1);
  const panOffsetRef = useRef<{ x: number; z: number }>({ x: 0, z: 0 });
  const dragRef = useRef<{ active: boolean; lastX: number; lastY: number }>({
    active: false,
    lastX: 0,
    lastY: 0,
  });

  // Live latest props for 60 FPS animation loop without re-mounting RAF
  const liveRef = useRef({ truck, player, camMode, zoomMult });
  liveRef.current = { truck, player, camMode, zoomMult };

  // Smoothly interpolated visual state for butter-smooth 60 FPS truck & camera motion
  const animStateRef = useRef({
    tx: truck.x,
    tz: truck.z,
    tyaw: truck.yaw,
    camX: 0,
    camZ: 12,
    pxPerMeter: 0.92,
    pulse: 0,
  });

  useEffect(() => {
    if (truck.active) {
      panOffsetRef.current = { x: 0, z: 0 };
      setCamMode('truck');
    }
  }, [truck.active]);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    let rafId = 0;
    let lastTs = performance.now();

    const draw = (now: number) => {
      const dt = Math.min((now - lastTs) / 1000, 0.05);
      lastTs = now;

      const dpr = Math.min(window.devicePixelRatio || 1, 2);
      const cw = canvas.clientWidth || 310;
      const ch = canvas.clientHeight || 360;
      if (canvas.width !== Math.round(cw * dpr) || canvas.height !== Math.round(ch * dpr)) {
        canvas.width = Math.round(cw * dpr);
        canvas.height = Math.round(ch * dpr);
      }

      const ctx = canvas.getContext('2d');
      if (!ctx) {
        rafId = requestAnimationFrame(draw);
        return;
      }

      const { truck: trk, player: ply, camMode: mode, zoomMult: zm } = liveRef.current;
      const st = animStateRef.current;
      st.pulse += dt * 3.2;

      // Interpolate truck pose smoothly at 60 FPS
      const smoothK = Math.min(1, dt * 12);
      st.tx += (trk.x - st.tx) * smoothK;
      st.tz += (trk.z - st.tz) * smoothK;
      const yawDelta = Math.atan2(Math.sin(trk.yaw - st.tyaw), Math.cos(trk.yaw - st.tyaw));
      st.tyaw += yawDelta * smoothK;

      // Determine camera target & base scale
      let targetX = 0;
      let targetZ = 4;
      let baseScale = Math.min(cw, ch) / 345;
      if (mode === 'truck') {
        targetX = st.tx;
        targetZ = st.tz;
        baseScale = Math.min(cw, ch) / 155;
      } else if (mode === 'player') {
        targetX = ply.x;
        targetZ = ply.z;
        baseScale = Math.min(cw, ch) / 90;
      }
      targetX += panOffsetRef.current.x;
      targetZ += panOffsetRef.current.z;

      const desiredScale = Math.max(0.55, Math.min(8.5, baseScale * zm));
      st.camX += (targetX - st.camX) * Math.min(1, dt * 7);
      st.camZ += (targetZ - st.camZ) * Math.min(1, dt * 7);
      st.pxPerMeter += (desiredScale - st.pxPerMeter) * Math.min(1, dt * 8);

      const toX = (wx: number) => cw * 0.5 + (wx - st.camX) * st.pxPerMeter;
      const toY = (wz: number) => ch * 0.5 + (wz - st.camZ) * st.pxPerMeter;
      const sc = st.pxPerMeter;

      ctx.save();
      ctx.scale(dpr, dpr);

      // 1. GTA V Los Santos Satellite / Tactical Dark Landmass Backdrop
      ctx.fillStyle = '#0d131a';
      ctx.fillRect(0, 0, cw, ch);

      // Subtle topographic contour grid (every 40m world space)
      ctx.strokeStyle = 'rgba(148, 163, 184, 0.06)';
      ctx.lineWidth = 1;
      for (let gx = -240; gx <= 240; gx += 40) {
        const sx = toX(gx);
        if (sx >= -10 && sx <= cw + 10) {
          ctx.beginPath();
          ctx.moveTo(sx, 0);
          ctx.lineTo(sx, ch);
          ctx.stroke();
        }
      }
      for (let gz = -200; gz <= 240; gz += 40) {
        const sy = toY(gz);
        if (sy >= -10 && sy <= ch + 10) {
          ctx.beginPath();
          ctx.moveTo(0, sy);
          ctx.lineTo(cw, sy);
          ctx.stroke();
        }
      }

      // Hills / mountain outer terrain rings (subtle topo boundary)
      ctx.strokeStyle = 'rgba(34, 197, 94, 0.14)';
      ctx.lineWidth = Math.max(1, sc * 1.4);
      ctx.beginPath();
      ctx.arc(toX(0), toY(0), 215 * sc, 0, Math.PI * 2);
      ctx.stroke();

      // 2. City District Blocks (exact purzaWorld zones)
      ctx.fillStyle = '#18212d';
      ctx.strokeStyle = '#253244';
      ctx.lineWidth = 1;
      for (const [bx, bz, bw, bd] of CITY_BLOCKS) {
        const x0 = toX(bx);
        const y0 = toY(bz);
        const w = bw * sc;
        const h = bd * sc;
        ctx.fillRect(x0, y0, w, h);
        ctx.strokeRect(x0, y0, w, h);
      }

      // Parkland / Trees
      ctx.fillStyle = 'rgba(22, 101, 52, 0.48)';
      for (const [tx, tz] of TREES_APPROX) {
        ctx.beginPath();
        ctx.arc(toX(tx), toY(tz), Math.max(2, 2.2 * sc), 0, Math.PI * 2);
        ctx.fill();
      }

      // 3. Arterial Highways & Streets (exact coordinates from purzaWorld.js)
      const drawRoad = (x1: number, z1: number, x2: number, z2: number, widthMeters: number) => {
        const sx1 = toX(x1);
        const sy1 = toY(z1);
        const sx2 = toX(x2);
        const sy2 = toY(z2);
        // Road casing
        ctx.strokeStyle = '#070a0f';
        ctx.lineWidth = Math.max(5, widthMeters * sc + 2.4);
        ctx.lineCap = 'butt';
        ctx.beginPath();
        ctx.moveTo(sx1, sy1);
        ctx.lineTo(sx2, sy2);
        ctx.stroke();

        // Asphalt surface
        ctx.strokeStyle = '#2e3847';
        ctx.lineWidth = Math.max(3, widthMeters * sc);
        ctx.beginPath();
        ctx.moveTo(sx1, sy1);
        ctx.lineTo(sx2, sy2);
        ctx.stroke();

        // Center divider dashes
        ctx.save();
        ctx.strokeStyle = 'rgba(234, 179, 8, 0.52)';
        ctx.lineWidth = Math.max(0.8, 0.35 * sc);
        ctx.setLineDash([Math.max(4, 6 * sc), Math.max(3, 5 * sc)]);
        ctx.beginPath();
        ctx.moveTo(sx1, sy1);
        ctx.lineTo(sx2, sy2);
        ctx.stroke();
        ctx.restore();
      };

      // North Ring (-125), South Blvd (165), Main Expressway (48), West Ave (-135), East Ave (135)
      drawRoad(-240, 48, 240, 48, 10.2);
      drawRoad(-240, -125, 240, -125, 10.6);
      drawRoad(-240, 165, 240, 165, 10.6);
      drawRoad(-135, -200, -135, 220, 10.6);
      drawRoad(135, -200, 135, 220, 10.6);

      // Purza Point Mart Parking Plaza
      ctx.fillStyle = '#242c38';
      ctx.strokeStyle = '#475569';
      ctx.lineWidth = 1;
      ctx.fillRect(toX(-28), toY(20), 56 * sc, 23 * sc);
      ctx.strokeRect(toX(-28), toY(20), 56 * sc, 23 * sc);

      // 4. Purza Point Auto Mart Building (Showroom + 1F/2F Workshop)
      const martX = toX(-15);
      const martY = toY(-20);
      const martW = 30 * sc;
      const martH = 40 * sc;
      ctx.fillStyle = '#1e293b';
      ctx.fillRect(martX, martY, martW, martH);
      // 2F Workshop Wing Tint
      ctx.fillStyle = 'rgba(245, 158, 11, 0.18)';
      ctx.fillRect(toX(3), toY(-19), 11.5 * sc, 37 * sc);
      // Showroom Turntable Rings (West Showcase)
      ctx.strokeStyle = '#38bdf8';
      ctx.lineWidth = Math.max(1, 0.4 * sc);
      for (const sz of [-12, -3.5]) {
        ctx.beginPath();
        ctx.arc(toX(-11), toY(sz), Math.max(2, 2.3 * sc), 0, Math.PI * 2);
        ctx.stroke();
      }
      // Building Amber Perimeter
      ctx.strokeStyle = '#f59e0b';
      ctx.lineWidth = 1.6;
      ctx.strokeRect(martX, martY, martW, martH);

      // Road labels when zoomed clearly
      if (sc > 0.72) {
        ctx.font = '700 8.5px Inter, system-ui, sans-serif';
        ctx.textAlign = 'center';
        ctx.fillStyle = 'rgba(203, 213, 225, 0.6)';
        ctx.fillText('PURZA EXPRESSWAY', toX(-62), toY(48) - 7);
        ctx.fillText('NORTH RING RD', toX(-68), toY(-125) - 7);
        ctx.fillStyle = '#fbbf24';
        ctx.font = '800 9.5px Inter, system-ui, sans-serif';
        ctx.fillText('PURZA MART HQ', toX(0), toY(0) - 2);
      }

      // 5. GTA V GPS Navigation Route Polyline
      const wps = trk.waypoints || [];
      if (wps.length > 1) {
        // Base full route preview
        ctx.save();
        ctx.strokeStyle = trk.active
          ? 'rgba(100, 116, 139, 0.35)'
          : 'rgba(168, 85, 247, 0.42)';
        ctx.lineWidth = Math.max(2.5, 3.2 * sc);
        ctx.lineJoin = 'round';
        ctx.lineCap = 'round';
        if (!trk.active) ctx.setLineDash([5, 5]);
        ctx.beginPath();
        ctx.moveTo(toX(wps[0].x), toY(wps[0].z));
        for (let i = 1; i < wps.length; i++) ctx.lineTo(toX(wps[i].x), toY(wps[i].z));
        ctx.stroke();
        ctx.restore();

        // Active glowing GTA V GPS route from current truck pos to remaining waypoints
        if (trk.active) {
          const idx = Math.max(0, Math.min(wps.length - 1, trk.routeIndex + 1));
          const routeGlow = trk.phase === 'return' ? 'rgba(56, 189, 248, 0.35)' : 'rgba(168, 85, 247, 0.45)';
          const routeCore = trk.phase === 'return' ? '#38bdf8' : '#fde047';

          ctx.save();
          ctx.lineJoin = 'round';
          ctx.lineCap = 'round';
          ctx.strokeStyle = routeGlow;
          ctx.lineWidth = Math.max(6, 6.5 * sc);
          ctx.beginPath();
          ctx.moveTo(toX(st.tx), toY(st.tz));
          for (let i = idx; i < wps.length; i++) ctx.lineTo(toX(wps[i].x), toY(wps[i].z));
          ctx.stroke();

          ctx.strokeStyle = routeCore;
          ctx.lineWidth = Math.max(2.6, 2.8 * sc);
          ctx.beginPath();
          ctx.moveTo(toX(st.tx), toY(st.tz));
          for (let i = idx; i < wps.length; i++) ctx.lineTo(toX(wps[i].x), toY(wps[i].z));
          ctx.stroke();
          ctx.restore();
        }
      }

      // 6. Drop-off Mission Blips (GTA Style)
      (trk.dropStops || []).forEach((stop, i) => {
        const sx = toX(stop.x);
        const sy = toY(stop.z);
        const done = trk.active
          ? trk.deliveredStops > i
          : false;

        ctx.save();
        ctx.translate(sx, sy);
        // Target outer ring for next active stop
        if (trk.active && !done && trk.deliveredStops === i) {
          const pulseR = 11 + Math.sin(st.pulse) * 3;
          ctx.strokeStyle = 'rgba(250, 204, 21, 0.72)';
          ctx.lineWidth = 1.6;
          ctx.beginPath();
          ctx.arc(0, 0, pulseR, 0, Math.PI * 2);
          ctx.stroke();
        }

        ctx.fillStyle = done ? '#10b981' : '#f59e0b';
        ctx.strokeStyle = '#090d16';
        ctx.lineWidth = 1.6;
        ctx.beginPath();
        ctx.arc(0, 0, 7.5, 0, Math.PI * 2);
        ctx.fill();
        ctx.stroke();

        ctx.fillStyle = '#090d16';
        ctx.font = '900 8.5px Inter, system-ui, sans-serif';
        ctx.textAlign = 'center';
        ctx.textBaseline = 'middle';
        ctx.fillText(done ? '✓' : String(i + 1), 0, 0.5);
        ctx.restore();

        if (sc > 0.78 && sx > -12 && sx < cw + 12) {
          const shortStop = stop.name.split(' ').slice(0, 2).join(' ');
          ctx.font = '700 8.5px Inter, system-ui, sans-serif';
          const textX = Math.max(38, Math.min(cw - 38, sx));
          ctx.textAlign = 'center';
          ctx.fillStyle = done ? '#6ee7b7' : '#fde68a';
          ctx.fillText(shortStop, textX, sy + 15);
        }
      });

      // 7. Player Blip + FOV Cone (classic GTA V white directional chevron)
      {
        const px = toX(ply.x);
        const py = toY(ply.z);
        // PurzaEngine fwd = (-sin(yaw), -cos(yaw)) -> canvas rotation from -Y up is -yaw
        const canvasHeading = -ply.yaw;
        ctx.save();
        ctx.translate(px, py);
        ctx.rotate(canvasHeading);

        // FOV vision cone
        const coneGrad = ctx.createRadialGradient(0, 0, 2, 0, -14, 26);
        coneGrad.addColorStop(0, 'rgba(56, 189, 248, 0.34)');
        coneGrad.addColorStop(1, 'rgba(56, 189, 248, 0)');
        ctx.fillStyle = coneGrad;
        ctx.beginPath();
        ctx.moveTo(0, 0);
        ctx.arc(0, 0, 26, -Math.PI / 2 - 0.45, -Math.PI / 2 + 0.45);
        ctx.closePath();
        ctx.fill();

        // White chevron arrow
        ctx.fillStyle = '#ffffff';
        ctx.strokeStyle = '#020617';
        ctx.lineWidth = 1.5;
        ctx.beginPath();
        ctx.moveTo(0, -7.5);
        ctx.lineTo(5.5, 5.5);
        ctx.lineTo(0, 2.5);
        ctx.lineTo(-5.5, 5.5);
        ctx.closePath();
        ctx.fill();
        ctx.stroke();
        ctx.restore();
      }

      // 8. Live Moving TAM 80 Flatbed Truck Sprite (rotated accurately + visible cargo crates!)
      {
        const tx = toX(st.tx);
        const ty = toY(st.tz);
        // Truck nose points (+sin(yaw), +cos(yaw)) in world (x, z) -> canvas rotation from +Y down: -st.tyaw
        const truckLenPx = Math.max(18, 6.25 * sc);
        const truckWidPx = Math.max(8.5, 2.4 * sc);

        ctx.save();
        ctx.translate(tx, ty);

        if (trk.active) {
          const rad = Math.max(15, truckLenPx * 0.85) + Math.sin(st.pulse * 1.4) * 3;
          ctx.strokeStyle =
            trk.phase === 'return' ? 'rgba(56, 189, 248, 0.72)' : 'rgba(16, 185, 129, 0.78)';
          ctx.lineWidth = 1.8;
          ctx.beginPath();
          ctx.arc(0, 0, rad, 0, Math.PI * 2);
          ctx.stroke();
        }

        ctx.save();
        // Local truck frame: +Y = front cab (+Z local), -Y = flatbed rear (-Z local)
        // Rotating clockwise by -st.tyaw aligns +Y with (sin(tyaw), cos(tyaw)) in canvas (x, y)!
        ctx.rotate(-st.tyaw);

        // Headlight beams when driving
        if (trk.active && trk.speedKmh > 3) {
          const beam = ctx.createLinearGradient(0, truckLenPx * 0.48, 0, truckLenPx * 1.25);
          beam.addColorStop(0, 'rgba(254, 240, 138, 0.55)');
          beam.addColorStop(1, 'rgba(254, 240, 138, 0)');
          ctx.fillStyle = beam;
          ctx.beginPath();
          ctx.moveTo(-truckWidPx * 0.36, truckLenPx * 0.48);
          ctx.lineTo(-truckWidPx * 0.85, truckLenPx * 1.25);
          ctx.lineTo(truckWidPx * 0.85, truckLenPx * 1.25);
          ctx.lineTo(truckWidPx * 0.36, truckLenPx * 0.48);
          ctx.closePath();
          ctx.fill();
        }

        // Flatbed rear deck
        ctx.fillStyle = '#1e3a5f';
        ctx.strokeStyle = '#090d16';
        ctx.lineWidth = 1.4;
        ctx.fillRect(-truckWidPx * 0.48, -truckLenPx * 0.48, truckWidPx * 0.96, truckLenPx * 0.65);
        ctx.strokeRect(-truckWidPx * 0.48, -truckLenPx * 0.48, truckWidPx * 0.96, truckLenPx * 0.65);

        // Visible mini boxes on the flatbed sprite
        const boxCount = trk.loadedBoxes || 0;
        if (boxCount > 0) {
          const boxW = truckWidPx * 0.34;
          const boxH = truckLenPx * 0.16;
          for (let b = 0; b < Math.min(6, boxCount); b++) {
            const col = b % 2;
            const row = Math.floor(b / 2);
            const bx = (col === 0 ? -0.22 : 0.22) * truckWidPx - boxW * 0.5;
            const by = (-0.42 + row * 0.19) * truckLenPx;
            ctx.fillStyle = '#d97706';
            ctx.fillRect(bx, by, boxW, boxH);
            ctx.strokeStyle = '#fef3c7';
            ctx.lineWidth = 0.7;
            ctx.strokeRect(bx, by, boxW, boxH);
          }
        }

        // TAM 80 Blue Cab at front (+Y in truck frame)
        ctx.fillStyle = '#38bdf8';
        ctx.strokeStyle = '#090d16';
        ctx.lineWidth = 1.4;
        ctx.fillRect(-truckWidPx * 0.44, truckLenPx * 0.17, truckWidPx * 0.88, truckLenPx * 0.31);
        ctx.strokeRect(-truckWidPx * 0.44, truckLenPx * 0.17, truckWidPx * 0.88, truckLenPx * 0.31);
        // Windshield slit
        ctx.fillStyle = '#0f172a';
        ctx.fillRect(-truckWidPx * 0.35, truckLenPx * 0.37, truckWidPx * 0.7, truckLenPx * 0.08);
        ctx.restore();

        // Crisp tactical truck callout tag
        const label = trk.active
          ? `TAM 80 · ${trk.speedKmh} KM/H`
          : `TAM 80 · ${trk.loadedBoxes}/8 BOXES`;
        ctx.font = '800 8.5px Inter, system-ui, sans-serif';
        const tw = ctx.measureText(label).width + 10;
        const tagY = -Math.max(18, truckLenPx * 0.65) - 10;
        ctx.fillStyle = 'rgba(2, 6, 23, 0.88)';
        ctx.strokeStyle = trk.active ? '#10b981' : '#f59e0b';
        ctx.lineWidth = 1;
        ctx.beginPath();
        ctx.roundRect(-tw * 0.5, tagY - 7, tw, 14, 4);
        ctx.fill();
        ctx.stroke();

        ctx.fillStyle = '#f8fafc';
        ctx.textAlign = 'center';
        ctx.textBaseline = 'middle';
        ctx.fillText(label, 0, tagY);
        ctx.restore();
      }

      ctx.restore();
      rafId = requestAnimationFrame(draw);
    };

    rafId = requestAnimationFrame(draw);
    return () => cancelAnimationFrame(rafId);
  }, []);

  const handlePointerDown = (e: React.PointerEvent<HTMLCanvasElement>) => {
    dragRef.current = { active: true, lastX: e.clientX, lastY: e.clientY };
    e.currentTarget.setPointerCapture(e.pointerId);
  };

  const handlePointerMove = (e: React.PointerEvent<HTMLCanvasElement>) => {
    if (!dragRef.current.active) return;
    const dx = e.clientX - dragRef.current.lastX;
    const dy = e.clientY - dragRef.current.lastY;
    dragRef.current.lastX = e.clientX;
    dragRef.current.lastY = e.clientY;
    const scale = animStateRef.current.pxPerMeter || 1;
    panOffsetRef.current.x -= dx / scale;
    panOffsetRef.current.z -= dy / scale;
  };

  const handlePointerUp = () => {
    dragRef.current.active = false;
  };

  const statusTag = !truck.active
    ? 'DOCKED'
    : truck.phase === 'dispatch'
      ? 'ON ROUTE'
      : 'RETURNING';

  const radarFrame = (
    <div className="gta-map-frame">
      <canvas
        ref={canvasRef}
        className="w-full h-full block cursor-grab active:cursor-grabbing"
        onPointerDown={handlePointerDown}
        onPointerMove={handlePointerMove}
        onPointerUp={handlePointerUp}
        onPointerCancel={handlePointerUp}
      />

      {/* Top-left compass north chip */}
      <div className="gta-north-indicator" aria-hidden="true">
        N
      </div>

      {/* Camera & Zoom Controls */}
      <div className="gta-map-controls">
        <button
          type="button"
          className={`gta-ctrl-btn ${camMode === 'truck' ? 'active' : ''}`}
          onClick={() => {
            panOffsetRef.current = { x: 0, z: 0 };
            setCamMode('truck');
          }}
        >
          Truck
        </button>
        <button
          type="button"
          className={`gta-ctrl-btn ${camMode === 'city' ? 'active' : ''}`}
          onClick={() => {
            panOffsetRef.current = { x: 0, z: 0 };
            setCamMode('city');
          }}
        >
          City
        </button>
        <button
          type="button"
          className={`gta-ctrl-btn ${camMode === 'player' ? 'active' : ''}`}
          onClick={() => {
            panOffsetRef.current = { x: 0, z: 0 };
            setCamMode('player');
          }}
        >
          Me
        </button>
        <button
          type="button"
          className="gta-ctrl-btn px-2"
          aria-label="Zoom In"
          onClick={() => setZoomMult((z) => Math.min(2.6, +(z + 0.35).toFixed(2)))}
        >
          +
        </button>
        <button
          type="button"
          className="gta-ctrl-btn px-2"
          aria-label="Zoom Out"
          onClick={() => setZoomMult((z) => Math.max(0.65, +(z - 0.35).toFixed(2)))}
        >
          -
        </button>
      </div>
    </div>
  );

  if (landscape) {
    return (
      <div className="flex gap-2 h-full min-h-0">
        {radarFrame}
        <div className="w-[162px] shrink-0 flex flex-col justify-between gap-1.5 min-h-0">
          <div className="gta-telemetry-bar flex-1 flex flex-col justify-between">
            <div>
              <div className="flex items-center gap-1.5">
                <span
                  className={`inline-block w-2 h-2 rounded-full ${
                    !truck.active
                      ? 'bg-amber-400'
                      : truck.phase === 'dispatch'
                        ? 'bg-emerald-400 animate-pulse'
                        : 'bg-sky-400 animate-pulse'
                  }`}
                />
                <span className="text-[11px] font-extrabold tracking-wide text-slate-100 uppercase">
                  {statusTag}
                </span>
              </div>
              <div className="text-[10.5px] font-semibold text-sky-300 mt-1 leading-tight">
                {truck.destinationName}
              </div>
            </div>
            <div className="flex flex-col gap-1 mt-2 text-[10.5px] tabular-nums text-slate-300 font-semibold border-t border-slate-800 pt-1.5">
              <div className="flex justify-between">
                <span className="text-slate-400">Speed</span>
                <strong className="text-white">{truck.speedKmh} km/h</strong>
              </div>
              <div className="flex justify-between">
                <span className="text-slate-400">Cargo</span>
                <strong className="text-amber-300">{truck.loadedBoxes}/8 Boxes</strong>
              </div>
              <div className="flex justify-between">
                <span className="text-slate-400">{truck.active ? 'ETA' : 'Floor'}</span>
                <strong className="text-emerald-300">
                  {truck.active ? `${truck.etaSec}s` : player.floor}
                </strong>
              </div>
            </div>
          </div>

          <div className="flex flex-col gap-1.5 shrink-0">
            <button
              type="button"
              disabled={pendingCount === 0}
              onClick={onPackAll}
              className="phone-action-btn bg-slate-800 text-sky-300 border border-slate-700 disabled:opacity-40"
              style={{ minHeight: 33 }}
            >
              Load Boxes ({pendingCount})
            </button>
            <button
              type="button"
              disabled={truck.active || (readyCount === 0 && pendingCount === 0)}
              onClick={onDispatch}
              className="phone-action-btn bg-emerald-500 text-slate-950 font-extrabold disabled:opacity-45"
              style={{ minHeight: 35 }}
            >
              {truck.active
                ? `${truck.deliveredStops}/${truck.totalStops} Stops`
                : `Dispatch (${Math.min(8, readyCount || pendingCount)})`}
            </button>
          </div>
        </div>
      </div>
    );
  }

  return (
    <div className="flex flex-col gap-1.5 h-full min-h-0">
      {/* GTA V Telemetry Strip */}
      <div className="gta-telemetry-bar">
        <div className="min-w-0">
          <div className="flex items-center gap-1.5">
            <span
              className={`inline-block w-2 h-2 rounded-full ${
                !truck.active
                  ? 'bg-amber-400'
                  : truck.phase === 'dispatch'
                    ? 'bg-emerald-400 animate-pulse'
                    : 'bg-sky-400 animate-pulse'
              }`}
            />
            <span className="text-[11px] font-extrabold tracking-wide text-slate-100 uppercase">
              {statusTag}
            </span>
            <span className="text-[10.5px] text-slate-400 truncate">
              · {truck.destinationName}
            </span>
          </div>
          <div className="flex items-center gap-3 mt-1 text-[10.5px] tabular-nums text-slate-300 font-semibold">
            <span>
              Speed: <strong className="text-white">{truck.speedKmh} km/h</strong>
            </span>
            <span>
              Cargo: <strong className="text-amber-300">{truck.loadedBoxes}/8</strong>
            </span>
            <span>
              {truck.active
                ? `ETA ${truck.etaSec}s`
                : `Floor ${player.floor}`}
            </span>
          </div>
        </div>
      </div>

      {radarFrame}

      {/* Bottom Cargo & Dispatch Command Bar */}
      <div className="grid grid-cols-2 gap-1.5 shrink-0">
        <button
          type="button"
          disabled={pendingCount === 0}
          onClick={onPackAll}
          className="phone-action-btn bg-slate-800 text-sky-300 border border-slate-700 disabled:opacity-40"
        >
          Load Boxes ({pendingCount})
        </button>
        <button
          type="button"
          disabled={truck.active || (readyCount === 0 && pendingCount === 0)}
          onClick={onDispatch}
          className="phone-action-btn bg-emerald-500 text-slate-950 font-extrabold disabled:opacity-45"
        >
          {truck.active
            ? `${truck.deliveredStops}/${truck.totalStops} Stops`
            : `Dispatch (${Math.min(8, readyCount || pendingCount)})`}
        </button>
      </div>
    </div>
  );
};

import React from 'react';
import * as THREE from 'three';

export interface PartVisualMeta {
  accent: string;
  bg: string;
  shortCode: string;
}

export const PART_VISUAL_META: Record<string, PartVisualMeta> = {
  oil_filter: { accent: '#f97316', bg: '#431407', shortCode: 'OIL-F' },
  air_filter: { accent: '#ef4444', bg: '#450a0a', shortCode: 'AIR-F' },
  spark_plug: { accent: '#38bdf8', bg: '#082f49', shortCode: 'PLUG' },
  brake_disc: { accent: '#94a3b8', bg: '#1e293b', shortCode: 'BRAKE' },
  shock_absorber: { accent: '#eab308', bg: '#422006', shortCode: 'SHOCK' },
  radiator: { accent: '#22d3ee', bg: '#083344', shortCode: 'RAD' },
  engine: { accent: '#f43f5e', bg: '#4c0519', shortCode: 'ENG' },
  headlight: { accent: '#fde047', bg: '#1e293b', shortCode: 'LIGHT' },
  tyre: { accent: '#cbd5e1', bg: '#0f172a', shortCode: 'TYRE' },
  alloy_rim: { accent: '#e2e8f0', bg: '#1e293b', shortCode: 'RIM' },
  battery: { accent: '#60a5fa', bg: '#172554', shortCode: '12V' },
  steering_wheel: { accent: '#a78bfa', bg: '#2e1065', shortCode: 'STEER' },
  silencer: { accent: '#9ca3af', bg: '#18181b', shortCode: 'EXH' },
  bumper: { accent: '#fb7185', bg: '#3f0f1d', shortCode: 'BMPR' },
  car_door: { accent: '#3b82f6', bg: '#172554', shortCode: 'DOOR' },
  seat: { accent: '#34d399', bg: '#022c22', shortCode: 'SEAT' },
};

/**
 * Crisp 2D Canvas vector icon drawer shared across every 3D cardboard box in Store Room,
 * FPS hands, Worker hands, and TAM 80 Flatbed cargo crates.
 */
export function drawPartIconOnCanvas(
  ctx: CanvasRenderingContext2D,
  partId: string,
  x: number,
  y: number,
  size: number
): void {
  const meta = PART_VISUAL_META[partId] || { accent: '#fbbf24', bg: '#0f172a', shortCode: 'PART' };
  ctx.save();
  ctx.translate(x, y);
  const s = size / 48;
  ctx.scale(s, s);

  // Badge background
  ctx.fillStyle = meta.bg;
  ctx.beginPath();
  ctx.roundRect(0, 0, 48, 48, 9);
  ctx.fill();
  ctx.strokeStyle = meta.accent;
  ctx.lineWidth = 2.4;
  ctx.stroke();

  ctx.strokeStyle = '#f8fafc';
  ctx.fillStyle = meta.accent;
  ctx.lineCap = 'round';
  ctx.lineJoin = 'round';

  switch (partId) {
    case 'oil_filter': {
      ctx.fillStyle = meta.accent;
      ctx.beginPath();
      ctx.roundRect(14, 13, 20, 25, 4);
      ctx.fill();
      ctx.fillStyle = '#cbd5e1';
      ctx.fillRect(13, 10, 22, 5);
      ctx.fillStyle = '#0f172a';
      ctx.fillRect(16, 22, 16, 6);
      break;
    }
    case 'air_filter': {
      ctx.fillStyle = '#dc2626';
      ctx.beginPath();
      ctx.roundRect(8, 12, 32, 24, 4);
      ctx.fill();
      ctx.fillStyle = '#fef08a';
      ctx.fillRect(11, 16, 26, 16);
      ctx.strokeStyle = '#b45309';
      ctx.lineWidth = 1.6;
      for (let px = 14; px <= 34; px += 4) {
        ctx.beginPath();
        ctx.moveTo(px, 16);
        ctx.lineTo(px, 32);
        ctx.stroke();
      }
      break;
    }
    case 'spark_plug': {
      ctx.fillStyle = '#94a3b8';
      ctx.fillRect(21, 7, 6, 6);
      ctx.fillStyle = '#f8fafc';
      ctx.fillRect(19, 13, 10, 12);
      ctx.fillStyle = '#38bdf8';
      ctx.fillRect(17, 25, 14, 5);
      ctx.fillStyle = '#94a3b8';
      ctx.fillRect(20, 30, 8, 9);
      ctx.strokeStyle = '#f8fafc';
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.moveTo(24, 39);
      ctx.lineTo(24, 43);
      ctx.lineTo(29, 43);
      ctx.stroke();
      break;
    }
    case 'brake_disc': {
      ctx.strokeStyle = '#cbd5e1';
      ctx.lineWidth = 6;
      ctx.beginPath();
      ctx.arc(24, 24, 13, 0, Math.PI * 2);
      ctx.stroke();
      ctx.fillStyle = '#475569';
      ctx.beginPath();
      ctx.arc(24, 24, 6.5, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = '#ef4444';
      ctx.beginPath();
      ctx.roundRect(29, 10, 10, 11, 3);
      ctx.fill();
      break;
    }
    case 'shock_absorber': {
      ctx.strokeStyle = '#e2e8f0';
      ctx.lineWidth = 3;
      ctx.beginPath();
      ctx.moveTo(24, 7);
      ctx.lineTo(24, 41);
      ctx.stroke();
      ctx.strokeStyle = '#eab308';
      ctx.lineWidth = 3.2;
      for (let py = 14; py <= 28; py += 5) {
        ctx.beginPath();
        ctx.moveTo(16, py);
        ctx.lineTo(32, py + 3);
        ctx.stroke();
      }
      ctx.fillStyle = '#1e293b';
      ctx.fillRect(19, 30, 10, 9);
      break;
    }
    case 'radiator': {
      ctx.fillStyle = '#334155';
      ctx.fillRect(9, 10, 30, 5);
      ctx.fillRect(9, 33, 30, 5);
      ctx.fillStyle = '#cbd5e1';
      ctx.fillRect(11, 15, 26, 18);
      ctx.strokeStyle = '#0ea5e9';
      ctx.lineWidth = 1.6;
      for (let px = 14; px <= 34; px += 4) {
        ctx.beginPath();
        ctx.moveTo(px, 15);
        ctx.lineTo(px, 33);
        ctx.stroke();
      }
      break;
    }
    case 'engine': {
      ctx.fillStyle = '#cbd5e1';
      ctx.beginPath();
      ctx.roundRect(11, 15, 26, 20, 4);
      ctx.fill();
      ctx.fillStyle = '#ef4444';
      ctx.fillRect(14, 10, 20, 6);
      ctx.fillStyle = '#334155';
      ctx.fillRect(15, 34, 18, 5);
      ctx.fillStyle = '#0f172a';
      ctx.beginPath();
      ctx.arc(34, 25, 4.5, 0, Math.PI * 2);
      ctx.fill();
      break;
    }
    case 'headlight': {
      ctx.fillStyle = '#e2e8f0';
      ctx.beginPath();
      ctx.roundRect(8, 13, 32, 22, 6);
      ctx.fill();
      ctx.fillStyle = '#facc15';
      ctx.beginPath();
      ctx.arc(18, 24, 5.5, 0, Math.PI * 2);
      ctx.arc(30, 24, 4.5, 0, Math.PI * 2);
      ctx.fill();
      break;
    }
    case 'tyre': {
      ctx.strokeStyle = '#111827';
      ctx.lineWidth = 8.5;
      ctx.beginPath();
      ctx.arc(24, 24, 13, 0, Math.PI * 2);
      ctx.stroke();
      ctx.strokeStyle = '#cbd5e1';
      ctx.lineWidth = 2.4;
      ctx.beginPath();
      ctx.arc(24, 24, 15, 0, Math.PI * 2);
      ctx.stroke();
      ctx.fillStyle = '#94a3b8';
      ctx.beginPath();
      ctx.arc(24, 24, 7.5, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = '#0f172a';
      ctx.beginPath();
      ctx.arc(24, 24, 3, 0, Math.PI * 2);
      ctx.fill();
      break;
    }
    case 'alloy_rim': {
      ctx.strokeStyle = '#f8fafc';
      ctx.lineWidth = 3.5;
      ctx.beginPath();
      ctx.arc(24, 24, 14, 0, Math.PI * 2);
      ctx.stroke();
      ctx.lineWidth = 2.6;
      for (let i = 0; i < 5; i++) {
        const a = (i / 5) * Math.PI * 2 - Math.PI / 2;
        ctx.beginPath();
        ctx.moveTo(24, 24);
        ctx.lineTo(24 + Math.cos(a) * 13, 24 + Math.sin(a) * 13);
        ctx.stroke();
      }
      ctx.fillStyle = '#ef4444';
      ctx.beginPath();
      ctx.arc(24, 24, 4, 0, Math.PI * 2);
      ctx.fill();
      break;
    }
    case 'battery': {
      ctx.fillStyle = '#2563eb';
      ctx.beginPath();
      ctx.roundRect(9, 15, 30, 23, 3);
      ctx.fill();
      ctx.fillStyle = '#ef4444';
      ctx.fillRect(13, 10, 6, 5);
      ctx.fillStyle = '#cbd5e1';
      ctx.fillRect(29, 10, 6, 5);
      ctx.strokeStyle = '#fde047';
      ctx.lineWidth = 2.5;
      ctx.beginPath();
      ctx.moveTo(26, 19);
      ctx.lineTo(21, 27);
      ctx.lineTo(26, 27);
      ctx.lineTo(22, 34);
      ctx.stroke();
      break;
    }
    case 'steering_wheel': {
      ctx.strokeStyle = '#e2e8f0';
      ctx.lineWidth = 4;
      ctx.beginPath();
      ctx.arc(24, 24, 13, 0, Math.PI * 2);
      ctx.stroke();
      ctx.lineWidth = 3.5;
      ctx.beginPath();
      ctx.moveTo(12, 24);
      ctx.lineTo(36, 24);
      ctx.moveTo(24, 24);
      ctx.lineTo(24, 36);
      ctx.stroke();
      ctx.fillStyle = '#a78bfa';
      ctx.beginPath();
      ctx.arc(24, 24, 4.5, 0, Math.PI * 2);
      ctx.fill();
      break;
    }
    case 'silencer': {
      ctx.fillStyle = '#cbd5e1';
      ctx.beginPath();
      ctx.roundRect(14, 17, 20, 14, 4);
      ctx.fill();
      ctx.strokeStyle = '#94a3b8';
      ctx.lineWidth = 4;
      ctx.beginPath();
      ctx.moveTo(7, 24);
      ctx.lineTo(14, 24);
      ctx.moveTo(34, 24);
      ctx.lineTo(41, 21);
      ctx.stroke();
      break;
    }
    case 'bumper': {
      ctx.fillStyle = '#fb7185';
      ctx.beginPath();
      ctx.roundRect(7, 17, 34, 14, 6);
      ctx.fill();
      ctx.fillStyle = '#0f172a';
      ctx.fillRect(14, 21, 20, 7);
      break;
    }
    case 'car_door': {
      ctx.fillStyle = '#3b82f6';
      ctx.beginPath();
      ctx.moveTo(10, 38);
      ctx.lineTo(38, 38);
      ctx.lineTo(38, 22);
      ctx.lineTo(28, 10);
      ctx.lineTo(10, 10);
      ctx.closePath();
      ctx.fill();
      ctx.fillStyle = '#bae6fd';
      ctx.beginPath();
      ctx.moveTo(13, 21);
      ctx.lineTo(33, 21);
      ctx.lineTo(26, 13);
      ctx.lineTo(13, 13);
      ctx.closePath();
      ctx.fill();
      ctx.fillStyle = '#f8fafc';
      ctx.fillRect(15, 25, 7, 3);
      break;
    }
    case 'seat': {
      ctx.fillStyle = '#34d399';
      ctx.beginPath();
      ctx.roundRect(15, 9, 13, 20, 4);
      ctx.fill();
      ctx.fillStyle = '#10b981';
      ctx.beginPath();
      ctx.roundRect(15, 27, 20, 10, 4);
      ctx.fill();
      ctx.fillStyle = '#0f172a';
      ctx.fillRect(18, 37, 14, 4);
      break;
    }
    default: {
      ctx.fillStyle = meta.accent;
      ctx.fillRect(12, 12, 24, 24);
      break;
    }
  }

  ctx.restore();
}

const boxStickerCache = new Map<string, THREE.CanvasTexture>();

/**
 * Generates (and caches) a crisp, high-contrast 3D box label CanvasTexture
 * featuring the Part Icon, Part Name, and exact Pieces count ("4 PCS").
 */
export function getLabeledBoxStickerTexture(
  partId: string,
  partName: string,
  qty: number,
  maxAniso = 4
): THREE.CanvasTexture {
  const key = `${partId}_${qty}`;
  const existing = boxStickerCache.get(key);
  if (existing) return existing;

  const canvas = document.createElement('canvas');
  canvas.width = 384;
  canvas.height = 192;
  const ctx = canvas.getContext('2d')!;

  const meta = PART_VISUAL_META[partId] || { accent: '#f59e0b', bg: '#0f172a', shortCode: 'PART' };

  // Clean thermal shipping sticker background
  ctx.fillStyle = '#fffbeb';
  ctx.fillRect(0, 0, canvas.width, canvas.height);

  // Top header strip
  ctx.fillStyle = '#0f172a';
  ctx.fillRect(0, 0, canvas.width, 40);
  ctx.fillStyle = meta.accent;
  ctx.fillRect(0, 40, canvas.width, 6);

  ctx.fillStyle = '#fbbf24';
  ctx.font = '800 18px system-ui, sans-serif';
  ctx.textBaseline = 'middle';
  ctx.fillText('PURZA MART • GENUINE STOCK', 16, 20);

  // Outer card frame
  ctx.strokeStyle = '#92400e';
  ctx.lineWidth = 6;
  ctx.strokeRect(3, 3, canvas.width - 6, canvas.height - 6);

  // Vector part icon badge on left
  drawPartIconOnCanvas(ctx, partId, 18, 60, 112);

  // Item Name + Piece Count on right
  ctx.fillStyle = '#0f172a';
  ctx.font = '900 30px system-ui, sans-serif';
  ctx.textBaseline = 'top';
  ctx.fillText(partName.toUpperCase(), 144, 62, 224);

  // High-contrast PCS pill tag
  ctx.fillStyle = '#047857';
  ctx.beginPath();
  ctx.roundRect(144, 108, 128, 42, 8);
  ctx.fill();
  ctx.fillStyle = '#ffffff';
  ctx.font = '900 24px system-ui, sans-serif';
  ctx.textBaseline = 'middle';
  ctx.fillText(`${qty} PCS`, 164, 129);

  // Mini barcode + code
  ctx.fillStyle = '#334155';
  ctx.font = '700 15px monospace';
  ctx.fillText(meta.shortCode, 284, 129);

  ctx.fillStyle = '#64748b';
  ctx.font = '600 13px system-ui, sans-serif';
  ctx.fillText('PICK • PLACE • LOAD', 144, 166);

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = maxAniso;
  boxStickerCache.set(key, tex);
  return tex;
}

interface PartIconProps {
  partId: string;
  size?: number;
  className?: string;
}

export const PartIcon: React.FC<PartIconProps> = React.memo(({ partId, size = 34, className = '' }) => {
  const meta = PART_VISUAL_META[partId] || { accent: '#fbbf24', bg: '#0f172a', shortCode: 'PART' };

  const renderGlyph = () => {
    switch (partId) {
      case 'oil_filter':
        return (
          <>
            <rect x="13" y="9" width="22" height="5" rx="1.5" fill="#cbd5e1" />
            <rect x="14" y="13" width="20" height="25" rx="4" fill={meta.accent} />
            <rect x="17" y="21" width="14" height="6" rx="1.5" fill="#0f172a" />
          </>
        );
      case 'air_filter':
        return (
          <>
            <rect x="8" y="12" width="32" height="24" rx="4" fill="#dc2626" />
            <rect x="11" y="16" width="26" height="16" rx="1.5" fill="#fef08a" />
            <path d="M16 16v16M21 16v16M27 16v16M32 16v16" stroke="#b45309" strokeWidth="2" />
          </>
        );
      case 'spark_plug':
        return (
          <>
            <rect x="21" y="7" width="6" height="6" fill="#94a3b8" />
            <rect x="19" y="13" width="10" height="11" rx="1.5" fill="#f8fafc" />
            <rect x="17" y="24" width="14" height="5" rx="1" fill="#38bdf8" />
            <rect x="20" y="29" width="8" height="9" fill="#94a3b8" />
            <path d="M24 38v4h5" stroke="#f8fafc" strokeWidth="2.2" fill="none" strokeLinecap="round" />
          </>
        );
      case 'brake_disc':
        return (
          <>
            <circle cx="24" cy="24" r="13" stroke="#cbd5e1" strokeWidth="5.5" fill="none" />
            <circle cx="24" cy="24" r="6" fill="#475569" />
            <rect x="29" y="10" width="10" height="11" rx="3" fill="#ef4444" />
          </>
        );
      case 'shock_absorber':
        return (
          <>
            <line x1="24" y1="7" x2="24" y2="41" stroke="#e2e8f0" strokeWidth="3" strokeLinecap="round" />
            <path d="M16 14l16 3M16 20l16 3M16 26l16 3" stroke="#eab308" strokeWidth="3" strokeLinecap="round" />
            <rect x="19" y="30" width="10" height="9" rx="1.5" fill="#1e293b" />
          </>
        );
      case 'radiator':
        return (
          <>
            <rect x="9" y="10" width="30" height="5" rx="1.5" fill="#475569" />
            <rect x="9" y="33" width="30" height="5" rx="1.5" fill="#475569" />
            <rect x="11" y="15" width="26" height="18" fill="#cbd5e1" />
            <path d="M15 15v18M21 15v18M27 15v18M33 15v18" stroke="#0ea5e9" strokeWidth="1.8" />
          </>
        );
      case 'engine':
        return (
          <>
            <rect x="14" y="10" width="20" height="6" rx="2" fill="#ef4444" />
            <rect x="11" y="15" width="26" height="20" rx="4" fill="#cbd5e1" />
            <rect x="15" y="34" width="18" height="5" rx="1.5" fill="#475569" />
            <circle cx="33" cy="25" r="4" fill="#0f172a" />
          </>
        );
      case 'headlight':
        return (
          <>
            <rect x="8" y="13" width="32" height="22" rx="6" fill="#e2e8f0" />
            <circle cx="18" cy="24" r="5.5" fill="#facc15" />
            <circle cx="30" cy="24" r="4.5" fill="#fde047" />
          </>
        );
      case 'tyre':
        return (
          <>
            <circle cx="24" cy="24" r="13" stroke="#0f172a" strokeWidth="8" fill="none" />
            <circle cx="24" cy="24" r="15" stroke="#cbd5e1" strokeWidth="2.2" fill="none" />
            <circle cx="24" cy="24" r="7" fill="#94a3b8" />
            <circle cx="24" cy="24" r="2.8" fill="#0f172a" />
          </>
        );
      case 'alloy_rim':
        return (
          <>
            <circle cx="24" cy="24" r="14" stroke="#f8fafc" strokeWidth="3.5" fill="none" />
            <path d="M24 24L24 10M24 24L37 20M24 24L32 35M24 24L16 35M24 24L11 20" stroke="#e2e8f0" strokeWidth="2.5" strokeLinecap="round" />
            <circle cx="24" cy="24" r="3.8" fill="#ef4444" />
          </>
        );
      case 'battery':
        return (
          <>
            <rect x="13" y="10" width="6" height="5" rx="1" fill="#ef4444" />
            <rect x="29" y="10" width="6" height="5" rx="1" fill="#cbd5e1" />
            <rect x="9" y="15" width="30" height="23" rx="3" fill="#2563eb" />
            <path d="M26 19l-5 8h5l-4 7" stroke="#fde047" strokeWidth="2.5" fill="none" strokeLinecap="round" strokeLinejoin="round" />
          </>
        );
      case 'steering_wheel':
        return (
          <>
            <circle cx="24" cy="24" r="13" stroke="#e2e8f0" strokeWidth="4" fill="none" />
            <path d="M12 24h24M24 24v12" stroke="#e2e8f0" strokeWidth="3.5" strokeLinecap="round" />
            <circle cx="24" cy="24" r="4.2" fill="#a78bfa" />
          </>
        );
      case 'silencer':
        return (
          <>
            <rect x="14" y="17" width="20" height="14" rx="4" fill="#cbd5e1" />
            <path d="M7 24h7M34 24l7-3" stroke="#94a3b8" strokeWidth="4" strokeLinecap="round" />
          </>
        );
      case 'bumper':
        return (
          <>
            <rect x="7" y="17" width="34" height="14" rx="6" fill="#fb7185" />
            <rect x="14" y="21" width="20" height="7" rx="2" fill="#0f172a" />
          </>
        );
      case 'car_door':
        return (
          <>
            <path d="M10 38h28V22L28 10H10v28z" fill="#3b82f6" />
            <path d="M13 21h20l-7-8H13v8z" fill="#bae6fd" />
            <rect x="15" y="25" width="7" height="3" rx="1" fill="#f8fafc" />
          </>
        );
      case 'seat':
        return (
          <>
            <rect x="15" y="9" width="13" height="20" rx="4" fill="#34d399" />
            <rect x="15" y="27" width="20" height="10" rx="4" fill="#10b981" />
            <rect x="18" y="37" width="14" height="4" rx="1" fill="#0f172a" />
          </>
        );
      default:
        return <rect x="12" y="12" width="24" height="24" rx="4" fill={meta.accent} />;
    }
  };

  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 48 48"
      className={`shrink-0 ${className}`}
      aria-hidden="true"
    >
      <rect
        x="1.5"
        y="1.5"
        width="45"
        height="45"
        rx="10"
        fill={meta.bg}
        stroke={meta.accent}
        strokeWidth="2.2"
      />
      {renderGlyph()}
    </svg>
  );
});

import * as THREE from 'three';

export function makeCanvasTex(
  width: number,
  height: number,
  drawFn: (ctx: CanvasRenderingContext2D, w: number, h: number) => void,
  anisotropy = 4,
  repeatX = 1,
  repeatY = 1
): THREE.CanvasTexture {
  const c = document.createElement('canvas');
  c.width = width;
  c.height = height;
  const ctx = c.getContext('2d');
  if (ctx) drawFn(ctx, width, height);
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.wrapS = repeatX > 1 ? THREE.RepeatWrapping : THREE.ClampToEdgeWrapping;
  tex.wrapT = repeatY > 1 ? THREE.RepeatWrapping : THREE.ClampToEdgeWrapping;
  tex.repeat.set(repeatX, repeatY);
  tex.anisotropy = anisotropy;
  tex.needsUpdate = true;
  return tex;
}

export interface SharedMaterials {
  trimGold: THREE.MeshStandardMaterial;
  steelDark: THREE.MeshStandardMaterial;
  rackBlue: THREE.MeshStandardMaterial;
  rackOrange: THREE.MeshStandardMaterial;
  aluminum: THREE.MeshStandardMaterial;
  chrome: THREE.MeshStandardMaterial;
  glass: THREE.MeshPhysicalMaterial;
  cardboard: THREE.MeshStandardMaterial;
  rubber: THREE.MeshStandardMaterial;
  redTool: THREE.MeshStandardMaterial;
  yellowPaper: THREE.MeshStandardMaterial;
  ceramic: THREE.MeshStandardMaterial;
  copper: THREE.MeshStandardMaterial;
  highlightGlow: THREE.MeshBasicMaterial;
  contactShadowTex: THREE.CanvasTexture;
  kbTex: THREE.CanvasTexture;
  vipMats: {
    bag: THREE.MeshStandardMaterial;
    gold: THREE.MeshStandardMaterial;
    tissue: THREE.MeshStandardMaterial;
    badge: THREE.MeshStandardMaterial;
  };
}

export function createSharedMaterials(maxAniso: number): SharedMaterials {
  const cardboardTex = makeCanvasTex(
    256,
    256,
    (ctx, w, h) => {
      ctx.fillStyle = '#b5895a';
      ctx.fillRect(0, 0, w, h);
      ctx.fillStyle = 'rgba(92,60,28,0.14)';
      for (let y = 0; y < h; y += 6) ctx.fillRect(0, y, w, 2);
      ctx.fillStyle = '#d9b98b';
      ctx.fillRect(0, h / 2 - 14, w, 28);
      ctx.strokeStyle = '#4a2e14';
      ctx.lineWidth = 4;
      ctx.strokeRect(18, 22, 112, 44);
      ctx.fillStyle = '#4a2e14';
      ctx.font = '800 14px system-ui, sans-serif';
      ctx.fillText('PURZACART', 26, 49);
    },
    maxAniso
  );

  const contactShadowTex = makeCanvasTex(
    128,
    128,
    (ctx, w, h) => {
      const g = ctx.createRadialGradient(w / 2, h / 2, 8, w / 2, h / 2, w / 2);
      g.addColorStop(0, 'rgba(0,0,0,0.58)');
      g.addColorStop(0.65, 'rgba(0,0,0,0.22)');
      g.addColorStop(1, 'rgba(0,0,0,0)');
      ctx.fillStyle = g;
      ctx.fillRect(0, 0, w, h);
    },
    maxAniso
  );

  const vipBadgeTex = makeCanvasTex(
    256,
    128,
    (ctx, w, h) => {
      ctx.fillStyle = '#0b1120';
      ctx.fillRect(0, 0, w, h);
      ctx.strokeStyle = '#f59e0b';
      ctx.lineWidth = 6;
      ctx.strokeRect(5, 5, w - 10, h - 10);
      ctx.fillStyle = '#fbbf24';
      ctx.font = '900 44px system-ui, sans-serif';
      ctx.textAlign = 'center';
      ctx.fillText('★ VIP ★', w / 2, 62);
      ctx.fillStyle = '#fef3c7';
      ctx.font = '800 20px system-ui, sans-serif';
      ctx.fillText('PURZABAZAAR', w / 2, 98);
    },
    maxAniso
  );

  const kbTex = makeCanvasTex(
    256,
    96,
    (ctx, w, h) => {
      ctx.fillStyle = '#111827';
      ctx.fillRect(0, 0, w, h);
      ctx.fillStyle = '#334155';
      for (let r = 0; r < 4; r++) {
        for (let c = 0; c < 13; c++) {
          ctx.fillRect(10 + c * 18, 10 + r * 19, 14, 14);
        }
      }
      ctx.fillStyle = '#38bdf8';
      ctx.fillRect(60, 72, 120, 12);
    },
    maxAniso
  );

  return {
    trimGold: new THREE.MeshStandardMaterial({ color: 0xd97706, roughness: 0.3, metalness: 0.55 }),
    steelDark: new THREE.MeshStandardMaterial({ color: 0x263140, roughness: 0.38, metalness: 0.76 }),
    rackBlue: new THREE.MeshStandardMaterial({ color: 0x1e40af, roughness: 0.42, metalness: 0.58 }),
    rackOrange: new THREE.MeshStandardMaterial({ color: 0xea580c, roughness: 0.38, metalness: 0.42 }),
    aluminum: new THREE.MeshStandardMaterial({ color: 0xcbd5e1, roughness: 0.2, metalness: 0.9 }),
    chrome: new THREE.MeshStandardMaterial({ color: 0xf8fafc, roughness: 0.12, metalness: 0.96 }),
    glass: new THREE.MeshPhysicalMaterial({
      color: 0xdbeafe,
      roughness: 0.08,
      metalness: 0.05,
      transparent: true,
      opacity: 0.32,
      depthWrite: false,
    }),
    cardboard: new THREE.MeshStandardMaterial({ map: cardboardTex, roughness: 0.85, metalness: 0.02 }),
    rubber: new THREE.MeshStandardMaterial({ color: 0x18181b, roughness: 0.86, metalness: 0.04 }),
    redTool: new THREE.MeshStandardMaterial({ color: 0xb91c1c, roughness: 0.34, metalness: 0.52 }),
    yellowPaper: new THREE.MeshStandardMaterial({ color: 0xfacc15, roughness: 0.82, metalness: 0.02 }),
    ceramic: new THREE.MeshStandardMaterial({ color: 0xf8fafc, roughness: 0.2, metalness: 0.05 }),
    copper: new THREE.MeshStandardMaterial({ color: 0xb45309, roughness: 0.3, metalness: 0.8 }),
    highlightGlow: new THREE.MeshBasicMaterial({ color: 0x10b981, transparent: true, opacity: 0.35 }),
    contactShadowTex,
    kbTex,
    vipMats: {
      bag: new THREE.MeshStandardMaterial({ color: 0x0f172a, roughness: 0.34, metalness: 0.18 }),
      gold: new THREE.MeshStandardMaterial({ color: 0xf59e0b, roughness: 0.24, metalness: 0.78 }),
      tissue: new THREE.MeshStandardMaterial({ color: 0xfef3c7, roughness: 0.72 }),
      badge: new THREE.MeshStandardMaterial({ map: vipBadgeTex, roughness: 0.3, metalness: 0.35 }),
    },
  };
}

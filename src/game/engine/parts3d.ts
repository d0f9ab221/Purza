import * as THREE from 'three';
import { PARTS_BY_ID } from '../../data/catalog';
import type { PurzaWorldInstance } from '../world/purzaWorld.js';
import { makeCanvasTex, type SharedMaterials } from './materials';

const PURZA_PART_MAP: Record<string, string> = {
  tyre: 'tyre',
  alloy_rim: 'rim',
  battery: 'battery',
  brake_disc: 'brake',
  spark_plug: 'plug',
  oil_filter: 'ofilter',
  air_filter: 'afilter',
  headlight: 'light',
  silencer: 'silencer',
  shock_absorber: 'shock',
  radiator: 'radiator',
  steering_wheel: 'wheel',
};

export function buildProceduralPart(
  partId: string,
  mats: SharedMaterials,
  purzaWorld?: PurzaWorldInstance | null
): THREE.Group {
  const mappedId = PURZA_PART_MAP[partId];
  if (mappedId && purzaWorld?.makePart) {
    const pwPart = purzaWorld.makePart(mappedId);
    pwPart.scale.setScalar(0.95);
    return pwPart;
  }

  const g = new THREE.Group();
  const addPartMesh = (
    geo: THREE.BufferGeometry,
    mat: THREE.Material,
    x = 0,
    y = 0,
    z = 0,
    rx = 0,
    ry = 0,
    rz = 0
  ) => {
    const m = new THREE.Mesh(geo, mat);
    m.position.set(x, y, z);
    m.rotation.set(rx, ry, rz);
    g.add(m);
    return m;
  };

  switch (partId) {
    case 'tyre': {
      addPartMesh(new THREE.TorusGeometry(0.18, 0.075, 10, 20), mats.rubber, 0, 0.25, 0);
      addPartMesh(new THREE.CylinderGeometry(0.125, 0.125, 0.13, 14), mats.rubber, 0, 0.25, 0, Math.PI / 2);
      for (let a = 0; a < 8; a++) {
        const ang = (a / 8) * Math.PI * 2;
        addPartMesh(
          new THREE.BoxGeometry(0.03, 0.02, 0.15),
          mats.rubber,
          Math.cos(ang) * 0.25,
          0.25 + Math.sin(ang) * 0.25,
          0,
          0,
          0,
          ang
        );
      }
      break;
    }
    case 'alloy_rim': {
      addPartMesh(new THREE.TorusGeometry(0.17, 0.025, 8, 20), mats.chrome, 0, 0.2, 0);
      addPartMesh(
        new THREE.CylinderGeometry(0.17, 0.17, 0.11, 16, 1, true),
        mats.aluminum,
        0,
        0.2,
        0,
        Math.PI / 2
      );
      addPartMesh(new THREE.CylinderGeometry(0.055, 0.055, 0.12, 10), mats.redTool, 0, 0.2, 0, Math.PI / 2);
      for (let s = 0; s < 5; s++) {
        const ang = (s / 5) * Math.PI * 2;
        addPartMesh(
          new THREE.BoxGeometry(0.028, 0.16, 0.025),
          mats.chrome,
          Math.cos(ang) * 0.09,
          0.2 + Math.sin(ang) * 0.09,
          0.03,
          0,
          0,
          ang + Math.PI / 2
        );
      }
      break;
    }
    case 'battery': {
      addPartMesh(new THREE.BoxGeometry(0.28, 0.21, 0.19), mats.rubber, 0, 0.105, 0);
      addPartMesh(new THREE.BoxGeometry(0.29, 0.035, 0.2), mats.redTool, 0, 0.215, 0);
      addPartMesh(new THREE.CylinderGeometry(0.014, 0.016, 0.04, 8), mats.redTool, -0.09, 0.245, 0.04);
      addPartMesh(new THREE.CylinderGeometry(0.014, 0.016, 0.04, 8), mats.aluminum, 0.09, 0.245, 0.04);
      addPartMesh(new THREE.BoxGeometry(0.14, 0.08, 0.01), mats.yellowPaper, 0, 0.11, 0.098);
      break;
    }
    case 'brake_disc': {
      addPartMesh(new THREE.CylinderGeometry(0.18, 0.18, 0.03, 20), mats.chrome, 0, 0.18, 0, Math.PI / 2);
      addPartMesh(new THREE.CylinderGeometry(0.075, 0.08, 0.06, 14), mats.steelDark, 0, 0.18, 0.015, Math.PI / 2);
      addPartMesh(new THREE.BoxGeometry(0.08, 0.14, 0.065), mats.redTool, 0.14, 0.22, 0.01, 0, 0, -0.35);
      break;
    }
    case 'spark_plug': {
      addPartMesh(new THREE.CylinderGeometry(0.022, 0.022, 0.07, 10), mats.steelDark, 0, 0.035, 0);
      addPartMesh(new THREE.CylinderGeometry(0.032, 0.032, 0.035, 6), mats.chrome, 0, 0.085, 0);
      addPartMesh(new THREE.CylinderGeometry(0.02, 0.024, 0.11, 10), mats.ceramic, 0, 0.155, 0);
      addPartMesh(new THREE.CylinderGeometry(0.008, 0.008, 0.03, 8), mats.copper, 0, 0.22, 0);
      break;
    }
    case 'oil_filter': {
      addPartMesh(new THREE.CylinderGeometry(0.065, 0.065, 0.16, 14), mats.rackOrange, 0, 0.08, 0);
      addPartMesh(new THREE.CylinderGeometry(0.068, 0.068, 0.025, 14), mats.steelDark, 0, 0.165, 0);
      addPartMesh(new THREE.CylinderGeometry(0.05, 0.05, 0.015, 12), mats.rubber, 0, 0.18, 0);
      addPartMesh(new THREE.BoxGeometry(0.09, 0.06, 0.01), mats.ceramic, 0, 0.08, 0.064);
      break;
    }
    case 'air_filter': {
      addPartMesh(new THREE.BoxGeometry(0.26, 0.055, 0.19), mats.rubber, 0, 0.028, 0);
      addPartMesh(new THREE.BoxGeometry(0.22, 0.06, 0.15), mats.yellowPaper, 0, 0.032, 0);
      for (let p = -0.09; p <= 0.09; p += 0.03) {
        addPartMesh(new THREE.BoxGeometry(0.012, 0.065, 0.15), mats.rackOrange, p, 0.034, 0);
      }
      break;
    }
    case 'headlight': {
      addPartMesh(new THREE.BoxGeometry(0.26, 0.14, 0.15), mats.steelDark, 0, 0.07, 0);
      addPartMesh(new THREE.CylinderGeometry(0.048, 0.035, 0.06, 12), mats.chrome, -0.055, 0.075, 0.065, Math.PI / 2);
      addPartMesh(new THREE.CylinderGeometry(0.038, 0.028, 0.06, 12), mats.chrome, 0.06, 0.075, 0.065, Math.PI / 2);
      addPartMesh(new THREE.BoxGeometry(0.25, 0.13, 0.02), mats.glass, 0, 0.07, 0.082);
      break;
    }
    case 'silencer': {
      addPartMesh(new THREE.CylinderGeometry(0.075, 0.075, 0.28, 12), mats.aluminum, 0, 0.08, 0, 0, 0, Math.PI / 2);
      addPartMesh(new THREE.CylinderGeometry(0.028, 0.028, 0.14, 10), mats.chrome, 0.19, 0.08, 0, 0, 0, Math.PI / 2);
      addPartMesh(new THREE.CylinderGeometry(0.025, 0.025, 0.12, 10), mats.steelDark, -0.18, 0.08, 0, 0, 0, Math.PI / 2);
      break;
    }
    case 'shock_absorber': {
      addPartMesh(new THREE.CylinderGeometry(0.032, 0.032, 0.19, 10), mats.rackBlue, 0, 0.1, 0);
      addPartMesh(new THREE.CylinderGeometry(0.014, 0.014, 0.18, 8), mats.chrome, 0, 0.24, 0);
      for (let c = 0; c < 5; c++) {
        addPartMesh(new THREE.TorusGeometry(0.046, 0.009, 6, 12), mats.redTool, 0, 0.14 + c * 0.036, 0, Math.PI / 2 + 0.12);
      }
      addPartMesh(new THREE.TorusGeometry(0.022, 0.008, 6, 10), mats.steelDark, 0, 0.01, 0);
      break;
    }
    case 'radiator': {
      addPartMesh(new THREE.BoxGeometry(0.32, 0.24, 0.05), mats.aluminum, 0, 0.14, 0);
      addPartMesh(new THREE.BoxGeometry(0.34, 0.04, 0.065), mats.rubber, 0, 0.27, 0);
      addPartMesh(new THREE.BoxGeometry(0.34, 0.04, 0.065), mats.rubber, 0, 0.02, 0);
      addPartMesh(new THREE.CylinderGeometry(0.022, 0.022, 0.025, 10), mats.chrome, 0.1, 0.295, 0);
      break;
    }
    case 'steering_wheel': {
      addPartMesh(new THREE.TorusGeometry(0.155, 0.022, 8, 20), mats.rubber, 0, 0.18, 0, -0.35);
      addPartMesh(new THREE.CylinderGeometry(0.05, 0.055, 0.04, 12), mats.steelDark, 0, 0.18, 0.01, Math.PI / 2 - 0.35);
      addPartMesh(new THREE.BoxGeometry(0.28, 0.028, 0.02), mats.aluminum, 0, 0.18, 0, -0.35);
      addPartMesh(new THREE.BoxGeometry(0.03, 0.13, 0.02), mats.aluminum, 0, 0.11, 0.025, -0.35);
      break;
    }
    case 'engine': {
      addPartMesh(new THREE.BoxGeometry(0.3, 0.22, 0.28), mats.aluminum, 0, 0.14, 0);
      addPartMesh(new THREE.BoxGeometry(0.26, 0.08, 0.22), mats.redTool, 0, 0.29, 0);
      addPartMesh(new THREE.BoxGeometry(0.28, 0.06, 0.24), mats.steelDark, 0, 0.03, 0);
      for (let r = -0.09; r <= 0.09; r += 0.06) {
        addPartMesh(new THREE.CylinderGeometry(0.018, 0.018, 0.12, 8), mats.chrome, r, 0.24, 0.14, 0.5);
      }
      addPartMesh(new THREE.CylinderGeometry(0.05, 0.05, 0.03, 12), mats.steelDark, 0.16, 0.14, 0, 0, 0, Math.PI / 2);
      break;
    }
    case 'bumper': {
      addPartMesh(new THREE.BoxGeometry(0.42, 0.13, 0.1), mats.redTool, 0, 0.08, 0);
      addPartMesh(new THREE.BoxGeometry(0.24, 0.07, 0.11), mats.steelDark, 0, 0.06, 0.005);
      addPartMesh(new THREE.BoxGeometry(0.06, 0.05, 0.11), mats.chrome, -0.15, 0.07, 0.005);
      addPartMesh(new THREE.BoxGeometry(0.06, 0.05, 0.11), mats.chrome, 0.15, 0.07, 0.005);
      break;
    }
    case 'car_door': {
      addPartMesh(new THREE.BoxGeometry(0.34, 0.19, 0.045), mats.rackBlue, 0, 0.1, 0);
      addPartMesh(new THREE.BoxGeometry(0.3, 0.13, 0.025), mats.glass, 0, 0.25, 0);
      addPartMesh(new THREE.BoxGeometry(0.32, 0.02, 0.04), mats.steelDark, 0, 0.32, 0);
      addPartMesh(new THREE.BoxGeometry(0.06, 0.022, 0.025), mats.chrome, -0.1, 0.15, 0.03);
      break;
    }
    case 'seat': {
      addPartMesh(new THREE.BoxGeometry(0.22, 0.07, 0.22), mats.rubber, 0, 0.06, 0.03);
      addPartMesh(new THREE.BoxGeometry(0.21, 0.24, 0.065), mats.rubber, 0, 0.2, -0.07, -0.18);
      addPartMesh(new THREE.BoxGeometry(0.11, 0.07, 0.055), mats.redTool, 0, 0.35, -0.09, -0.1);
      addPartMesh(new THREE.BoxGeometry(0.18, 0.03, 0.18), mats.steelDark, 0, 0.015, 0.02);
      break;
    }
  }
  return g;
}

export function createVIPPackingModel(mats: SharedMaterials): THREE.Group {
  const g = new THREE.Group();
  const handleGeo = new THREE.TorusGeometry(0.052, 0.0085, 8, 16, Math.PI);
  const hFront = new THREE.Mesh(handleGeo, mats.vipMats.gold);
  hFront.position.set(0, -0.048, 0.036);
  const hBack = new THREE.Mesh(handleGeo, mats.vipMats.gold);
  hBack.position.set(0, -0.048, -0.036);
  g.add(hFront, hBack);

  const body = new THREE.Mesh(new THREE.BoxGeometry(0.24, 0.25, 0.135), mats.vipMats.bag);
  body.position.set(0, -0.17, 0);
  body.castShadow = true;
  g.add(body);

  const collar = new THREE.Mesh(new THREE.BoxGeometry(0.248, 0.026, 0.142), mats.vipMats.gold);
  collar.position.set(0, -0.056, 0);
  const ribbon = new THREE.Mesh(new THREE.BoxGeometry(0.042, 0.254, 0.14), mats.vipMats.gold);
  ribbon.position.set(0, -0.17, 0);
  const tissue = new THREE.Mesh(new THREE.BoxGeometry(0.21, 0.018, 0.105), mats.vipMats.tissue);
  tissue.position.set(0, -0.04, 0);
  g.add(collar, ribbon, tissue);

  const badgeGeo = new THREE.PlaneGeometry(0.17, 0.095);
  const bFront = new THREE.Mesh(badgeGeo, mats.vipMats.badge);
  bFront.position.set(0, -0.17, 0.072);
  const bBack = new THREE.Mesh(badgeGeo, mats.vipMats.badge);
  bBack.position.set(0, -0.17, -0.072);
  bBack.rotation.y = Math.PI;
  g.add(bFront, bBack);
  return g;
}

export function createCarryBoxModel(
  partId: string,
  qty: number,
  mats: SharedMaterials,
  maxAniso = 4
): THREE.Group {
  const part = PARTS_BY_ID[partId];
  const g = new THREE.Group();
  const box = new THREE.Mesh(new THREE.BoxGeometry(0.36, 0.26, 0.32), mats.cardboard);
  box.castShadow = true;
  g.add(box);
  const lblTex = makeCanvasTex(
    256,
    64,
    (ctx, w, h) => {
      ctx.fillStyle = '#fef3c7';
      ctx.fillRect(0, 0, w, h);
      ctx.strokeStyle = '#b45309';
      ctx.lineWidth = 4;
      ctx.strokeRect(2, 2, w - 4, h - 4);
      ctx.fillStyle = '#0f172a';
      ctx.font = '800 21px system-ui, sans-serif';
      ctx.fillText(`${qty}x ${part ? part.name : 'Part'}`, 12, 40);
    },
    maxAniso
  );
  const lbl = new THREE.Mesh(
    new THREE.PlaneGeometry(0.3, 0.08),
    new THREE.MeshBasicMaterial({ map: lblTex })
  );
  lbl.position.set(0, 0.132, 0);
  lbl.rotation.x = -Math.PI / 2;
  g.add(lbl);
  return g;
}

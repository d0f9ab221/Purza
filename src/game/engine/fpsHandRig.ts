import * as THREE from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { fmtPKR } from '../../data/catalog';
import { getLabeledBoxStickerTexture } from '../../data/partIcons';
import type { GameState } from '../../types/game';

interface FingerRig {
  base: THREE.Group;
  mid: THREE.Group;
  tip: THREE.Group;
  restBaseRotX: number;
  restMidRotX: number;
  restTipRotX: number;
}

interface ArmRig {
  root: THREE.Group;
  wrist: THREE.Group;
  thumbBase: THREE.Group;
  thumbTip: THREE.Group;
  fingers: FingerRig[];
}

export interface FPSHandRigUpdateParams {
  spd: number;
  bobPhase: number;
  holdingBox: boolean;
  holdingPhone: boolean;
  interactPulse: number;
}

function createSkinTextures(): { map: THREE.CanvasTexture; roughnessMap: THREE.CanvasTexture } {
  const c = document.createElement('canvas');
  c.width = c.height = 256;
  const ctx = c.getContext('2d')!;

  const grad = ctx.createLinearGradient(0, 0, 0, 256);
  grad.addColorStop(0, '#d89b74');
  grad.addColorStop(0.55, '#d29069');
  grad.addColorStop(1, '#c8835c');
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, 256, 256);

  // Subtle warm dermal undertones & micro-pores (eliminates flat plastic look)
  let seed = 1337;
  const rnd = () => {
    seed = (seed * 16807) % 2147483647;
    return seed / 2147483647;
  };
  for (let i = 0; i < 1600; i++) {
    const x = rnd() * 256;
    const y = rnd() * 256;
    const r = 0.6 + rnd() * 1.4;
    ctx.fillStyle = rnd() > 0.5 ? 'rgba(155, 82, 54, 0.05)' : 'rgba(246, 206, 178, 0.045)';
    ctx.beginPath();
    ctx.arc(x, y, r, 0, Math.PI * 2);
    ctx.fill();
  }

  // Subtle skin crease lines
  ctx.strokeStyle = 'rgba(130, 68, 44, 0.09)';
  ctx.lineWidth = 1;
  for (let y = 32; y < 240; y += 44) {
    ctx.beginPath();
    ctx.moveTo(12, y);
    ctx.quadraticCurveTo(128, y + (rnd() - 0.5) * 10, 244, y);
    ctx.stroke();
  }

  const map = new THREE.CanvasTexture(c);
  map.colorSpace = THREE.SRGBColorSpace;
  map.wrapS = map.wrapT = THREE.RepeatWrapping;

  const rc = document.createElement('canvas');
  rc.width = rc.height = 128;
  const rctx = rc.getContext('2d')!;
  rctx.fillStyle = '#9e9e9e';
  rctx.fillRect(0, 0, 128, 128);
  for (let i = 0; i < 900; i++) {
    const v = Math.floor(135 + rnd() * 55);
    rctx.fillStyle = `rgb(${v},${v},${v})`;
    rctx.fillRect(rnd() * 128, rnd() * 128, 2, 2);
  }
  const roughnessMap = new THREE.CanvasTexture(rc);
  roughnessMap.wrapS = roughnessMap.wrapT = THREE.RepeatWrapping;

  return { map, roughnessMap };
}

function createSleeveFabricTexture(): THREE.CanvasTexture {
  const c = document.createElement('canvas');
  c.width = c.height = 128;
  const ctx = c.getContext('2d')!;
  ctx.fillStyle = '#1b2432';
  ctx.fillRect(0, 0, 128, 128);
  ctx.fillStyle = 'rgba(255,255,255,0.035)';
  for (let y = 0; y < 128; y += 4) {
    ctx.fillRect(0, y, 128, 1);
  }
  ctx.fillStyle = 'rgba(0,0,0,0.12)';
  for (let x = 0; x < 128; x += 4) {
    ctx.fillRect(x, 0, 1, 128);
  }
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.wrapS = tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(3, 3);
  return tex;
}

export class FPSHandRig {
  public readonly root: THREE.Group;
  public readonly boxAnchor: THREE.Group;

  private readonly rightArm: ArmRig;
  private readonly leftArm: ArmRig;
  private readonly phoneGroup: THREE.Group;
  private readonly phoneBodyMount: THREE.Group;
  private readonly phoneFallbackMesh: THREE.Mesh;
  private readonly phoneScreenTex: THREE.CanvasTexture;
  private readonly phoneScreenCtx: CanvasRenderingContext2D | null;
  private readonly boxStickerMat: THREE.MeshBasicMaterial;
  private lastBoxStickerKey = '';
  private lastScreenKey = '';
  private disposed = false;

  private elapsed = 0;
  private phoneHoldT = 0;
  private boxCarryT = 0;

  constructor(cardboardMat: THREE.Material) {
    this.root = new THREE.Group();
    this.root.name = 'fps_hands_rig';

    const { map: skinMap, roughnessMap: skinRoughMap } = createSkinTextures();
    const fabricTex = createSleeveFabricTexture();

    const skinMat = new THREE.MeshStandardMaterial({
      map: skinMap,
      roughnessMap: skinRoughMap,
      roughness: 0.64,
      metalness: 0.02,
    });
    const skinWarmMat = new THREE.MeshStandardMaterial({
      color: 0xf7e6dc,
      map: skinMap,
      roughnessMap: skinRoughMap,
      roughness: 0.66,
      metalness: 0.01,
    });
    const nailMat = new THREE.MeshStandardMaterial({
      color: 0xf3dfd6,
      roughness: 0.24,
      metalness: 0.03,
    });
    const sleeveMat = new THREE.MeshStandardMaterial({
      map: fabricTex,
      roughness: 0.86,
      metalness: 0.04,
    });
    const cuffTrimMat = new THREE.MeshStandardMaterial({
      color: 0x2a3648,
      map: fabricTex,
      roughness: 0.78,
      metalness: 0.06,
    });
    const watchMetalMat = new THREE.MeshStandardMaterial({
      color: 0xd8e0e8,
      roughness: 0.22,
      metalness: 0.9,
    });
    const watchStrapMat = new THREE.MeshStandardMaterial({
      color: 0x111827,
      roughness: 0.6,
      metalness: 0.12,
    });

    // Organic sculpted palm outline (narrower at wrist, wider at knuckles, angled pinky drop)
    const buildPalmGeometry = (side: 1 | -1): THREE.ExtrudeGeometry => {
      const sh = new THREE.Shape();
      // Left/right anatomical taper in XZ plane (shape XY maps to XZ once rotated)
      sh.moveTo(-0.023, 0.0);
      sh.quadraticCurveTo(-0.031 * (side === 1 ? 1.06 : 0.96), 0.026, -0.035, 0.068);
      sh.quadraticCurveTo(0, 0.078, 0.035, 0.068);
      sh.quadraticCurveTo(0.031 * (side === -1 ? 1.06 : 0.96), 0.026, 0.023, 0.0);
      sh.closePath();

      const g = new THREE.ExtrudeGeometry(sh, {
        depth: 0.012,
        bevelEnabled: true,
        bevelSize: 0.0075,
        bevelThickness: 0.0075,
        bevelSegments: 4,
        curveSegments: 14,
      });
      // Map shape +Y -> -Z (toward fingers), extrude Z -> Y (thickness)
      g.rotateX(-Math.PI / 2);
      g.translate(0, -0.006, 0);
      return g;
    };

    // Sculpted forearm lathe profile (natural elbow muscle narrowing to anatomical wrist)
    const forearmPoints = [
      new THREE.Vector2(0.024, -0.10),
      new THREE.Vector2(0.026, -0.06),
      new THREE.Vector2(0.032, 0.0),
      new THREE.Vector2(0.039, 0.06),
      new THREE.Vector2(0.043, 0.11),
    ];
    const forearmGeo = new THREE.LatheGeometry(forearmPoints, 20);
    forearmGeo.rotateX(Math.PI / 2);

    const buildArm = (side: 1 | -1, withWatch: boolean): ArmRig => {
      const armRoot = new THREE.Group();

      // Rolled shirt sleeve + cuff
      const sleeve = new THREE.Mesh(
        new THREE.CylinderGeometry(0.045, 0.053, 0.27, 18),
        sleeveMat
      );
      sleeve.rotation.x = Math.PI / 2;
      sleeve.position.set(0, -0.006, 0.21);
      armRoot.add(sleeve);

      const cuff = new THREE.Mesh(
        new THREE.CylinderGeometry(0.047, 0.047, 0.028, 18),
        cuffTrimMat
      );
      cuff.rotation.x = Math.PI / 2;
      cuff.position.set(0, -0.005, 0.088);
      armRoot.add(cuff);

      // Muscular tapered forearm
      const forearm = new THREE.Mesh(forearmGeo, skinMat);
      forearm.scale.set(0.96, 0.74, 1);
      forearm.position.set(0, -0.002, 0.05);
      armRoot.add(forearm);

      // Subtle ulnar styloid wrist bone bump on outer edge (-side * X)
      const wristBone = new THREE.Mesh(new THREE.SphereGeometry(0.0085, 10, 8), skinMat);
      wristBone.scale.set(0.9, 0.7, 1.15);
      wristBone.position.set(-side * 0.023, -0.006, -0.02);
      armRoot.add(wristBone);

      if (withWatch) {
        const strap = new THREE.Mesh(
          new THREE.CylinderGeometry(0.032, 0.032, 0.02, 20),
          watchStrapMat
        );
        strap.rotation.x = Math.PI / 2;
        strap.scale.set(1.02, 1, 0.77);
        strap.position.set(0, -0.002, 0.008);
        armRoot.add(strap);

        const bezel = new THREE.Mesh(
          new THREE.CylinderGeometry(0.017, 0.0185, 0.008, 22),
          watchMetalMat
        );
        bezel.position.set(0, -0.0255, 0.008);
        armRoot.add(bezel);

        const dial = new THREE.Mesh(
          new THREE.CylinderGeometry(0.0138, 0.0138, 0.0085, 20),
          new THREE.MeshStandardMaterial({ color: 0x0a1628, roughness: 0.18, metalness: 0.55 })
        );
        dial.position.set(0, -0.026, 0.008);
        armRoot.add(dial);
      }

      // Wrist & Sculpted Palm Pivot
      const wrist = new THREE.Group();
      wrist.position.set(0, 0, -0.028);
      armRoot.add(wrist);

      const palm = new THREE.Mesh(buildPalmGeometry(side), skinMat);
      palm.position.set(0, 0, -0.004);
      wrist.add(palm);

      // Meaty Thenar (thumb muscle) + Hypothenar (outer palm) pads
      const thenar = new THREE.Mesh(new THREE.SphereGeometry(0.019, 14, 10), skinWarmMat);
      thenar.scale.set(0.88, 0.6, 1.35);
      thenar.position.set(side * 0.02, 0.005, -0.034);
      wrist.add(thenar);

      const hypothenar = new THREE.Mesh(new THREE.SphereGeometry(0.015, 12, 10), skinWarmMat);
      hypothenar.scale.set(0.75, 0.55, 1.5);
      hypothenar.position.set(-side * 0.023, 0.004, -0.04);
      wrist.add(hypothenar);

      // 4 Articulated 3-Phalanx Fingers (Index on thumb side +side*X -> Pinky on -side*X)
      const fingerSpecs = [
        { x: side * 0.025, z: -0.075, l1: 0.03, l2: 0.021, l3: 0.017, r: 0.0082, curl: 0.68, splay: 0.05 },
        { x: side * 0.0085, z: -0.078, l1: 0.034, l2: 0.024, l3: 0.018, r: 0.0084, curl: 0.76, splay: 0.01 },
        { x: -side * 0.0085, z: -0.075, l1: 0.031, l2: 0.022, l3: 0.017, r: 0.008, curl: 0.84, splay: -0.03 },
        { x: -side * 0.024, z: -0.069, l1: 0.024, l2: 0.018, l3: 0.014, r: 0.007, curl: 0.92, splay: -0.07 },
      ];

      const fingers: FingerRig[] = fingerSpecs.map((spec) => {
        // Dorsal metacarpal tendon ridge + MCP knuckle dome
        const tendon = new THREE.Mesh(
          new THREE.CylinderGeometry(spec.r * 0.36, spec.r * 0.44, 0.046, 8),
          skinMat
        );
        tendon.rotation.x = Math.PI / 2;
        tendon.position.set(spec.x * 0.85, -0.0095, -0.046);
        wrist.add(tendon);

        const mcpKnuckle = new THREE.Mesh(new THREE.SphereGeometry(spec.r * 1.16, 10, 8), skinWarmMat);
        mcpKnuckle.scale.set(1.0, 0.88, 1.0);
        mcpKnuckle.position.set(spec.x, -0.001, spec.z + 0.003);
        wrist.add(mcpKnuckle);

        // Proximal phalanx
        const base = new THREE.Group();
        base.position.set(spec.x, 0.0, spec.z);
        base.rotation.set(spec.curl, side * spec.splay, 0);
        wrist.add(base);

        const seg1 = new THREE.Mesh(
          new THREE.CylinderGeometry(spec.r * 0.9, spec.r * 1.02, spec.l1, 12),
          skinMat
        );
        seg1.rotation.x = Math.PI / 2;
        seg1.position.set(0, 0, -spec.l1 * 0.5);
        base.add(seg1);

        const pipJoint = new THREE.Mesh(new THREE.SphereGeometry(spec.r * 0.94, 10, 8), skinMat);
        pipJoint.position.set(0, 0, -spec.l1);
        base.add(pipJoint);

        // Middle phalanx
        const mid = new THREE.Group();
        mid.position.set(0, 0, -spec.l1);
        mid.rotation.x = spec.curl * 0.92;
        base.add(mid);

        const seg2 = new THREE.Mesh(
          new THREE.CylinderGeometry(spec.r * 0.78, spec.r * 0.88, spec.l2, 12),
          skinMat
        );
        seg2.rotation.x = Math.PI / 2;
        seg2.position.set(0, 0, -spec.l2 * 0.5);
        mid.add(seg2);

        const dipJoint = new THREE.Mesh(new THREE.SphereGeometry(spec.r * 0.81, 10, 8), skinMat);
        dipJoint.position.set(0, 0, -spec.l2);
        mid.add(dipJoint);

        // Distal phalanx + rounded fingertip + curved dorsal nail
        const tip = new THREE.Group();
        tip.position.set(0, 0, -spec.l2);
        tip.rotation.x = spec.curl * 0.65;
        mid.add(tip);

        const seg3 = new THREE.Mesh(
          new THREE.CylinderGeometry(spec.r * 0.64, spec.r * 0.76, spec.l3, 12),
          skinWarmMat
        );
        seg3.rotation.x = Math.PI / 2;
        seg3.position.set(0, 0, -spec.l3 * 0.5);
        tip.add(seg3);

        const padCap = new THREE.Mesh(new THREE.SphereGeometry(spec.r * 0.65, 10, 8), skinWarmMat);
        padCap.scale.set(1.0, 0.92, 1.15);
        padCap.position.set(0, 0, -spec.l3);
        tip.add(padCap);

        const nail = new THREE.Mesh(new THREE.SphereGeometry(spec.r * 0.6, 10, 8), nailMat);
        nail.scale.set(0.96, 0.24, 1.35);
        nail.position.set(0, -spec.r * 0.62, -spec.l3 * 0.74);
        tip.add(nail);

        return {
          base,
          mid,
          tip,
          restBaseRotX: spec.curl,
          restMidRotX: spec.curl * 0.92,
          restTipRotX: spec.curl * 0.65,
        };
      });

      // Articulated Thumb (saddle joint + 2 tapered phalanges + curved thumbnail)
      const thumbBase = new THREE.Group();
      thumbBase.position.set(side * 0.032, 0.002, -0.028);
      thumbBase.rotation.set(0.24, -side * 0.42, -side * 0.24);
      wrist.add(thumbBase);

      const thumbSaddle = new THREE.Mesh(new THREE.SphereGeometry(0.011, 10, 8), skinMat);
      thumbBase.add(thumbSaddle);

      const thumbSeg1 = new THREE.Mesh(new THREE.CylinderGeometry(0.0092, 0.0108, 0.028, 12), skinMat);
      thumbSeg1.rotation.x = Math.PI / 2;
      thumbSeg1.position.set(0, 0, -0.014);
      thumbBase.add(thumbSeg1);

      const thumbJoint = new THREE.Mesh(new THREE.SphereGeometry(0.0095, 10, 8), skinMat);
      thumbJoint.position.set(0, 0, -0.028);
      thumbBase.add(thumbJoint);

      const thumbTip = new THREE.Group();
      thumbTip.position.set(0, 0, -0.028);
      thumbTip.rotation.x = 0.28;
      thumbBase.add(thumbTip);

      const thumbSeg2 = new THREE.Mesh(new THREE.CylinderGeometry(0.0072, 0.0088, 0.024, 12), skinWarmMat);
      thumbSeg2.rotation.x = Math.PI / 2;
      thumbSeg2.position.set(0, 0, -0.012);
      thumbTip.add(thumbSeg2);

      const thumbCap = new THREE.Mesh(new THREE.SphereGeometry(0.0074, 10, 8), skinWarmMat);
      thumbCap.scale.set(1.0, 0.88, 1.15);
      thumbCap.position.set(0, 0, -0.024);
      thumbTip.add(thumbCap);

      const thumbNail = new THREE.Mesh(new THREE.SphereGeometry(0.0068, 10, 8), nailMat);
      thumbNail.scale.set(0.98, 0.24, 1.32);
      thumbNail.position.set(0, -0.0066, -0.018);
      thumbTip.add(thumbNail);

      return { root: armRoot, wrist, thumbBase, thumbTip, fingers };
    };

    this.rightArm = buildArm(1, false);
    this.leftArm = buildArm(-1, true);
    this.root.add(this.rightArm.root, this.leftArm.root);

    // ---------------------------------------------------------------
    // Local 3D Smartphone Model (replaced with smartphoneBySmallbigsquare GLB) + Live OS Screen
    // ---------------------------------------------------------------
    this.phoneGroup = new THREE.Group();
    this.phoneGroup.name = 'fps_smartphone';

    this.phoneBodyMount = new THREE.Group();
    this.phoneGroup.add(this.phoneBodyMount);

    // Lightweight instant fallback chassis while async GLB parses (~15ms)
    this.phoneFallbackMesh = new THREE.Mesh(
      new THREE.BoxGeometry(0.075, 0.162, 0.0085),
      new THREE.MeshStandardMaterial({ color: 0x1e2530, roughness: 0.3, metalness: 0.85 })
    );
    this.phoneBodyMount.add(this.phoneFallbackMesh);

    // Dynamic screen canvas texture mounted onto front bezel of the 3D smartphone
    const canvas = document.createElement('canvas');
    canvas.width = 256;
    canvas.height = 512;
    this.phoneScreenCtx = canvas.getContext('2d');
    this.phoneScreenTex = new THREE.CanvasTexture(canvas);
    this.phoneScreenTex.colorSpace = THREE.SRGBColorSpace;
    const screenMat = new THREE.MeshBasicMaterial({ map: this.phoneScreenTex });

    const screenMesh = new THREE.Mesh(new THREE.PlaneGeometry(0.064, 0.144), screenMat);
    screenMesh.position.z = 0.0061;
    this.phoneGroup.add(screenMesh);

    this.phoneGroup.visible = false;
    this.rightArm.wrist.add(this.phoneGroup);

    void this.loadLocalSmartphoneModel();

    // ---------------------------------------------------------------
    // Two-Handed Held Cardboard Box
    // ---------------------------------------------------------------
    this.boxAnchor = new THREE.Group();
    this.boxAnchor.position.set(0, -0.22, -0.46);
    this.boxAnchor.visible = false;
    this.root.add(this.boxAnchor);

    const boxBody = new THREE.Mesh(new THREE.BoxGeometry(0.3, 0.21, 0.27), cardboardMat);
    this.boxAnchor.add(boxBody);

    const tape = new THREE.Mesh(
      new THREE.BoxGeometry(0.055, 0.214, 0.274),
      new THREE.MeshStandardMaterial({ color: 0xd97706, roughness: 0.42, metalness: 0.06 })
    );
    this.boxAnchor.add(tape);

    const stickerMat = new THREE.MeshBasicMaterial({ color: 0xffffff });
    this.boxStickerMat = stickerMat;

    const topSticker = new THREE.Mesh(new THREE.PlaneGeometry(0.25, 0.125), stickerMat);
    topSticker.position.set(0, 0.107, 0);
    topSticker.rotation.x = -Math.PI / 2;
    this.boxAnchor.add(topSticker);

    const frontSticker = new THREE.Mesh(new THREE.PlaneGeometry(0.24, 0.12), stickerMat);
    frontSticker.position.set(0, 0.015, 0.137);
    this.boxAnchor.add(frontSticker);

    const backSticker = new THREE.Mesh(new THREE.PlaneGeometry(0.24, 0.12), stickerMat);
    backSticker.position.set(0, 0.015, -0.137);
    backSticker.rotation.y = Math.PI;
    this.boxAnchor.add(backSticker);
  }

  public updateHeldBoxLabel(partId: string, partName: string, qty: number): void {
    const key = `${partId}_${qty}`;
    if (key === this.lastBoxStickerKey) return;
    this.lastBoxStickerKey = key;
    this.boxStickerMat.map = getLabeledBoxStickerTexture(partId, partName, qty, 4);
    this.boxStickerMat.needsUpdate = true;
  }

  private async loadLocalSmartphoneModel(): Promise<void> {
    try {
      const res = await fetch('/assets/aistudio/smartphoneBySmallbigsquare4DRZmTs3jqModel_21d78605.js');
      if (!res.ok) throw new Error(`HTTP ${res.status} while loading Smartphone asset`);
      const text = await res.text();
      if (this.disposed) return;

      const dataIdx = text.indexOf('DATA');
      if (dataIdx < 0) throw new Error('Smartphone GLB DATA payload not found');
      const eqIdx = text.indexOf('=', dataIdx);
      if (eqIdx < 0) throw new Error('Smartphone GLB DATA assignment not found');
      let qStart = eqIdx + 1;
      while (qStart < text.length && /\s/.test(text[qStart])) qStart++;
      const quote = text[qStart];
      if (quote !== '"' && quote !== "'") throw new Error('Smartphone GLB DATA quote delimiter not found');
      const b64Start = qStart + 1;
      const b64End = text.indexOf(quote, b64Start);
      if (b64End < 0) throw new Error('Smartphone GLB DATA payload unterminated');

      const binStr = atob(text.slice(b64Start, b64End));
      const bytes = new Uint8Array(binStr.length);
      for (let i = 0; i < binStr.length; i++) {
        bytes[i] = binStr.charCodeAt(i);
      }

      const gltf = await new GLTFLoader().parseAsync(bytes.buffer, '');
      if (this.disposed) return;

      const rawModel = gltf.scene;
      // Local model lies flat in XZ with front bezel facing +Y; stand upright facing +Z with camera top +Y
      rawModel.rotation.set(Math.PI / 2, 0, Math.PI);
      rawModel.updateMatrixWorld(true);

      const box = new THREE.Box3().setFromObject(rawModel);
      const dim = box.getSize(new THREE.Vector3());
      const center = box.getCenter(new THREE.Vector3());
      const targetHeight = 0.165;
      const scale = targetHeight / (Math.max(dim.x, dim.y, dim.z) || 1);

      const holder = new THREE.Group();
      rawModel.scale.setScalar(scale);
      rawModel.position.set(-center.x * scale, -center.y * scale, -center.z * scale);
      rawModel.traverse((obj) => {
        const m = obj as THREE.Mesh;
        if (!m.isMesh) return;
        m.castShadow = false;
        m.receiveShadow = false;
      });
      holder.add(rawModel);

      this.phoneFallbackMesh.visible = false;
      this.phoneBodyMount.add(holder);
    } catch (err) {
      console.error('Local 3D Smartphone load failed:', err);
    }
  }

  public updatePhoneScreen(state: GameState, readyOrdersCount: number): void {
    const hrs = String(Math.floor(state.dayTime / 60)).padStart(2, '0');
    const mins = String(Math.floor(state.dayTime % 60)).padStart(2, '0');
    const boostMult = state.activeCampaigns.reduce((m, c) => Math.max(m, c.multiplier), 1);
    const key = `${Math.round(state.cash)}_${readyOrdersCount}_${hrs}:${mins}_${boostMult}_${state.activeCampaigns.length}`;
    if (key === this.lastScreenKey || !this.phoneScreenCtx) return;
    this.lastScreenKey = key;

    const ctx = this.phoneScreenCtx;
    const grad = ctx.createLinearGradient(0, 0, 0, 512);
    grad.addColorStop(0, '#071426');
    grad.addColorStop(0.55, '#0f2342');
    grad.addColorStop(1, '#08101e');
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, 256, 512);

    ctx.fillStyle = '#f8fafc';
    ctx.font = '700 16px system-ui, sans-serif';
    ctx.fillText(`${hrs}:${mins}`, 18, 34);
    ctx.font = '600 13px system-ui, sans-serif';
    ctx.fillStyle = '#94a3b8';
    ctx.fillText('5G  98%', 186, 34);

    ctx.fillStyle = 'rgba(255,255,255,0.08)';
    ctx.fillRect(14, 56, 228, 108);
    ctx.fillStyle = '#38bdf8';
    ctx.font = '700 13px system-ui, sans-serif';
    ctx.fillText('PURZA MART OS', 26, 82);
    ctx.fillStyle = '#34d399';
    ctx.font = '800 24px system-ui, sans-serif';
    ctx.fillText(fmtPKR(state.cash), 26, 118);
    ctx.fillStyle = '#cbd5e1';
    ctx.font = '600 13px system-ui, sans-serif';
    ctx.fillText(`Sales: ${fmtPKR(state.todaySales)}`, 26, 146);

    ctx.fillStyle = boostMult > 1 ? '#b45309' : '#1e293b';
    ctx.fillRect(14, 180, 108, 92);
    ctx.fillStyle = '#0f766e';
    ctx.fillRect(134, 180, 108, 92);

    ctx.fillStyle = '#ffffff';
    ctx.font = '700 14px system-ui, sans-serif';
    ctx.fillText('Marketing', 24, 210);
    ctx.font = '800 22px system-ui, sans-serif';
    ctx.fillText(`${boostMult.toFixed(1)}x`, 24, 245);

    ctx.font = '700 14px system-ui, sans-serif';
    ctx.fillText('Orders', 144, 210);
    ctx.font = '800 22px system-ui, sans-serif';
    ctx.fillText(`${readyOrdersCount}`, 144, 245);

    const tileColors = ['#f59e0b', '#10b981', '#0284c7', '#e11d48', '#6366f1', '#14b8a6'];
    const tileLabels = ['Ads', 'Orders', 'Stats', 'Stock', 'Price', 'Show'];
    for (let i = 0; i < 6; i++) {
      const col = i % 3;
      const row = Math.floor(i / 3);
      const x = 22 + col * 74;
      const y = 296 + row * 82;
      ctx.fillStyle = tileColors[i];
      ctx.fillRect(x, y, 60, 56);
      ctx.fillStyle = '#e2e8f0';
      ctx.font = '600 12px system-ui, sans-serif';
      ctx.fillText(tileLabels[i], x + 12, y + 72);
    }

    this.phoneScreenTex.needsUpdate = true;
  }

  public update(dt: number, params: FPSHandRigUpdateParams): void {
    this.elapsed += dt;
    const { spd, bobPhase, holdingBox, holdingPhone, interactPulse } = params;

    this.phoneHoldT = THREE.MathUtils.damp(this.phoneHoldT, holdingPhone && !holdingBox ? 1 : 0, 11, dt);
    this.boxCarryT = THREE.MathUtils.damp(this.boxCarryT, holdingBox ? 1 : 0, 12, dt);

    const walkAmt = Math.min(1, spd / 4.2);
    const breath = Math.sin(this.elapsed * 2.1) * 0.0032;
    const strideY = Math.sin(bobPhase * 2) * 0.008 * walkAmt;
    const strideX = Math.cos(bobPhase) * 0.009 * walkAmt;
    const reachZ = -interactPulse * 0.055;
    const reachY = interactPulse * 0.025;

    const pT = this.phoneHoldT;
    const bT = this.boxCarryT;

    // ---------------------------------------------------------------
    // Right Hand: Idle/Walk -> Local 3D Smartphone Grip -> Box Right Grip
    // ---------------------------------------------------------------
    const idleRx = 0.275 + strideX;
    const idleRy = -0.295 + breath + strideY + reachY;
    const idleRz = -0.35 + reachZ;

    const phoneRx = 0.165 + strideX * 0.35;
    const phoneRy = -0.125 + breath * 0.4;
    const phoneRz = -0.33;

    const boxRx = 0.165 + strideX * 0.4;
    const boxRy = -0.22 + strideY * 0.6;
    const boxRz = -0.44;

    let rx = THREE.MathUtils.lerp(idleRx, phoneRx, pT);
    let ry = THREE.MathUtils.lerp(idleRy, phoneRy, pT);
    let rz = THREE.MathUtils.lerp(idleRz, phoneRz, pT);
    rx = THREE.MathUtils.lerp(rx, boxRx, bT);
    ry = THREE.MathUtils.lerp(ry, boxRy, bT);
    rz = THREE.MathUtils.lerp(rz, boxRz, bT);
    this.rightArm.root.position.set(rx, ry, rz);

    const idleRotX = -0.16 + interactPulse * 0.28 + Math.sin(bobPhase) * 0.03 * walkAmt;
    const idleRotY = -0.22;
    const idleRotZ = 1.26;

    const phoneRotX = 1.22;
    const phoneRotY = -0.2;
    const phoneRotZ = 0.14;

    const boxRotX = 0.12;
    const boxRotY = -0.06;
    const boxRotZ = 1.32;

    let rRotX = THREE.MathUtils.lerp(idleRotX, phoneRotX, pT);
    let rRotY = THREE.MathUtils.lerp(idleRotY, phoneRotY, pT);
    let rRotZ = THREE.MathUtils.lerp(idleRotZ, phoneRotZ, pT);
    rRotX = THREE.MathUtils.lerp(rRotX, boxRotX, bT);
    rRotY = THREE.MathUtils.lerp(rRotY, boxRotY, bT);
    rRotZ = THREE.MathUtils.lerp(rRotZ, boxRotZ, bT);
    this.rightArm.root.rotation.set(rRotX, rRotY, rRotZ);

    const phoneFingerT = Math.min(1, pT * 2.5);
    this.rightArm.fingers.forEach((f, idx) => {
      const micro = Math.sin(this.elapsed * 1.8 + idx * 0.35) * 0.022;
      let baseC = THREE.MathUtils.lerp(f.restBaseRotX + micro, 0.12 + idx * 0.02, phoneFingerT);
      baseC = THREE.MathUtils.lerp(baseC, 0.42, bT);
      f.base.rotation.x = baseC;

      let midC = THREE.MathUtils.lerp(f.restMidRotX, 0.16 + idx * 0.02, phoneFingerT);
      midC = THREE.MathUtils.lerp(midC, 0.44, bT);
      f.mid.rotation.x = midC;

      let tipC = THREE.MathUtils.lerp(f.restTipRotX, 0.12 + idx * 0.015, phoneFingerT);
      tipC = THREE.MathUtils.lerp(tipC, 0.35, bT);
      f.tip.rotation.x = tipC;
    });

    this.rightArm.thumbBase.rotation.set(
      THREE.MathUtils.lerp(0.24, 0.18, phoneFingerT),
      THREE.MathUtils.lerp(-0.42, -0.22, phoneFingerT),
      THREE.MathUtils.lerp(-0.24, -0.18, phoneFingerT)
    );
    this.rightArm.thumbTip.rotation.x = THREE.MathUtils.lerp(0.28, 0.24, phoneFingerT);

    // 3D Smartphone sits cleanly ABOVE palm & cradling back fingers (zero clipping)
    this.phoneGroup.visible = pT > 0.04;
    if (this.phoneGroup.visible) {
      this.phoneGroup.position.set(0.002, 0.041, -0.092);
      this.phoneGroup.rotation.set(-Math.PI / 2, 0, 0);
    }

    // ---------------------------------------------------------------
    // Left Hand (with Watch): Always visible in FPS! Balances walk -> supports phone -> holds box
    // ---------------------------------------------------------------
    this.leftArm.root.visible = true;
    const lIdleX = -0.275 - strideX;
    const lIdleY = -0.298 + breath - strideY * 0.8;
    const lIdleZ = -0.36;

    const lPhoneX = -0.24;
    const lPhoneY = -0.305 + breath * 0.5;
    const lPhoneZ = -0.375;

    const lBoxX = -0.165 + strideX * 0.4;
    const lBoxY = -0.22 + strideY * 0.6;
    const lBoxZ = -0.44;

    let lx = THREE.MathUtils.lerp(lIdleX, lPhoneX, pT);
    let ly = THREE.MathUtils.lerp(lIdleY, lPhoneY, pT);
    let lz = THREE.MathUtils.lerp(lIdleZ, lPhoneZ, pT);
    lx = THREE.MathUtils.lerp(lx, lBoxX, bT);
    ly = THREE.MathUtils.lerp(ly, lBoxY, bT);
    lz = THREE.MathUtils.lerp(lz, lBoxZ, bT);
    this.leftArm.root.position.set(lx, ly, lz);

    const lIdleRotX = -0.16 - Math.sin(bobPhase) * 0.03 * walkAmt;
    const lIdleRotY = 0.22;
    const lIdleRotZ = -1.26;

    const lBoxRotX = 0.12;
    const lBoxRotY = 0.06;
    const lBoxRotZ = -1.32;

    this.leftArm.root.rotation.set(
      THREE.MathUtils.lerp(lIdleRotX, lBoxRotX, bT),
      THREE.MathUtils.lerp(lIdleRotY, lBoxRotY, bT),
      THREE.MathUtils.lerp(lIdleRotZ, lBoxRotZ, bT)
    );

    this.leftArm.fingers.forEach((f, idx) => {
      const micro = Math.sin(this.elapsed * 1.7 + 1.1 + idx * 0.35) * 0.022;
      f.base.rotation.x = THREE.MathUtils.lerp(f.restBaseRotX + micro, 0.42, bT);
      f.mid.rotation.x = THREE.MathUtils.lerp(f.restMidRotX, 0.44, bT);
      f.tip.rotation.x = THREE.MathUtils.lerp(f.restTipRotX, 0.35, bT);
    });

    this.boxAnchor.visible = bT > 0.05;
    if (this.boxAnchor.visible) {
      this.boxAnchor.position.set(strideX * 0.4, -0.22 + strideY * 0.6, -0.46);
      this.boxAnchor.scale.setScalar(0.85 + bT * 0.15);
    }
  }

  public dispose(): void {
    this.disposed = true;
    this.phoneScreenTex.dispose();
  }
}

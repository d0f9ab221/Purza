import * as THREE from 'three';
import { fmtPKR } from '../../data/catalog';
import type { GameState } from '../../types/game';

interface FingerRig {
  base: THREE.Group;
  tip: THREE.Group;
  restBaseRotX: number;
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

export class FPSHandRig {
  public readonly root: THREE.Group;
  public readonly boxAnchor: THREE.Group;

  private readonly rightArm: ArmRig;
  private readonly leftArm: ArmRig;
  private readonly phoneGroup: THREE.Group;
  private readonly phoneScreenTex: THREE.CanvasTexture;
  private readonly phoneScreenCtx: CanvasRenderingContext2D | null;
  private lastScreenKey = '';

  private elapsed = 0;
  private phoneHoldT = 0;
  private boxCarryT = 0;

  constructor(cardboardMat: THREE.Material) {
    this.root = new THREE.Group();
    this.root.name = 'fps_hands_rig';

    const skinMat = new THREE.MeshStandardMaterial({
      color: 0xd99e77,
      roughness: 0.62,
      metalness: 0.03,
    });
    const skinShadowMat = new THREE.MeshStandardMaterial({
      color: 0xc98b63,
      roughness: 0.68,
      metalness: 0.02,
    });
    const nailMat = new THREE.MeshStandardMaterial({
      color: 0xf2d3be,
      roughness: 0.35,
      metalness: 0.05,
    });
    const sleeveMat = new THREE.MeshStandardMaterial({
      color: 0x1e293b,
      roughness: 0.85,
      metalness: 0.04,
    });
    const cuffTrimMat = new THREE.MeshStandardMaterial({
      color: 0x334155,
      roughness: 0.72,
      metalness: 0.08,
    });
    const watchMetalMat = new THREE.MeshStandardMaterial({
      color: 0xdbe2ea,
      roughness: 0.25,
      metalness: 0.88,
    });
    const watchStrapMat = new THREE.MeshStandardMaterial({
      color: 0x0f172a,
      roughness: 0.65,
      metalness: 0.1,
    });

    const buildArm = (side: 1 | -1, withWatch: boolean): ArmRig => {
      const armRoot = new THREE.Group();

      // Rolled shirt sleeve + forearm extending back toward player shoulder
      const sleeve = new THREE.Mesh(
        new THREE.CylinderGeometry(0.046, 0.054, 0.28, 16),
        sleeveMat
      );
      sleeve.rotation.x = Math.PI / 2;
      sleeve.position.set(0, -0.008, 0.22);
      armRoot.add(sleeve);

      const cuff = new THREE.Mesh(
        new THREE.CylinderGeometry(0.0475, 0.0475, 0.032, 16),
        cuffTrimMat
      );
      cuff.rotation.x = Math.PI / 2;
      cuff.position.set(0, -0.007, 0.095);
      armRoot.add(cuff);

      // Forearm skin tapering gently toward wrist with natural oval cross-section
      const forearm = new THREE.Mesh(
        new THREE.CylinderGeometry(0.031, 0.041, 0.18, 18),
        skinMat
      );
      forearm.rotation.x = Math.PI / 2;
      forearm.scale.set(0.96, 1, 0.72);
      forearm.position.set(0, -0.003, 0.055);
      armRoot.add(forearm);

      if (withWatch) {
        const strap = new THREE.Mesh(
          new THREE.CylinderGeometry(0.035, 0.035, 0.022, 18),
          watchStrapMat
        );
        strap.rotation.x = Math.PI / 2;
        strap.scale.set(1.04, 1, 0.76);
        strap.position.set(0, -0.003, 0.015);
        armRoot.add(strap);

        const bezel = new THREE.Mesh(
          new THREE.CylinderGeometry(0.017, 0.018, 0.009, 18),
          watchMetalMat
        );
        bezel.position.set(0, -0.028, 0.015);
        armRoot.add(bezel);

        const dial = new THREE.Mesh(
          new THREE.CylinderGeometry(0.0135, 0.0135, 0.0095, 16),
          new THREE.MeshStandardMaterial({ color: 0x0b1325, roughness: 0.2, metalness: 0.5 })
        );
        dial.position.set(0, -0.0285, 0.015);
        armRoot.add(dial);
      }

      // Wrist & Palm Pivot
      const wrist = new THREE.Group();
      wrist.position.set(0, 0, -0.03);
      armRoot.add(wrist);

      // Smooth wrist bridge + organic sculpted metacarpal palm (no sharp box corners)
      const wristJoint = new THREE.Mesh(new THREE.SphereGeometry(0.029, 14, 10), skinMat);
      wristJoint.scale.set(0.98, 0.54, 1.02);
      wristJoint.position.set(0, -0.001, -0.006);
      wrist.add(wristJoint);

      const palm = new THREE.Mesh(new THREE.SphereGeometry(0.041, 18, 14), skinMat);
      palm.scale.set(0.88, 0.34, 1.15);
      palm.position.set(0, 0, -0.042);
      wrist.add(palm);

      const knuckleBar = new THREE.Mesh(
        new THREE.CapsuleGeometry(0.0115, 0.044, 6, 10),
        skinMat
      );
      knuckleBar.rotation.z = Math.PI / 2;
      knuckleBar.position.set(0, 0.001, -0.075);
      wrist.add(knuckleBar);

      // Thenar pad (thumb base cushion on thumb side = +side * X when palm is +Y)
      const thenar = new THREE.Mesh(new THREE.SphereGeometry(0.018, 12, 10), skinShadowMat);
      thenar.scale.set(0.85, 0.62, 1.3);
      thenar.position.set(side * 0.022, 0.003, -0.032);
      wrist.add(thenar);

      // 4 Articulated Fingers (index on thumb side +side*X to pinky on -side*X)
      const fingerSpecs = [
        { x: side * 0.023, z: -0.076, len1: 0.034, len2: 0.028, r: 0.0084, curl: 0.56 },
        { x: side * 0.008, z: -0.079, len1: 0.038, len2: 0.031, r: 0.0085, curl: 0.62 },
        { x: -side * 0.008, z: -0.076, len1: 0.035, len2: 0.028, r: 0.0081, curl: 0.68 },
        { x: -side * 0.022, z: -0.071, len1: 0.028, len2: 0.023, r: 0.0072, curl: 0.74 },
      ];

      const fingers: FingerRig[] = fingerSpecs.map((spec) => {
        const base = new THREE.Group();
        base.position.set(spec.x, 0.001, spec.z);
        // Positive X rotation curls -Z fingertips upward (+Y) into the palm
        base.rotation.x = spec.curl;
        wrist.add(base);

        const seg1 = new THREE.Mesh(
          new THREE.CapsuleGeometry(spec.r, spec.len1 * 0.58, 5, 8),
          skinMat
        );
        seg1.rotation.x = Math.PI / 2;
        seg1.position.set(0, 0, -spec.len1 * 0.5);
        base.add(seg1);

        const tip = new THREE.Group();
        tip.position.set(0, 0, -spec.len1);
        tip.rotation.x = spec.curl * 1.15;
        base.add(tip);

        const seg2 = new THREE.Mesh(
          new THREE.CapsuleGeometry(spec.r * 0.88, spec.len2 * 0.56, 5, 8),
          skinMat
        );
        seg2.rotation.x = Math.PI / 2;
        seg2.position.set(0, 0, -spec.len2 * 0.5);
        tip.add(seg2);

        // Nail sits on dorsal (-Y) side of fingertip
        const nail = new THREE.Mesh(
          new THREE.BoxGeometry(spec.r * 1.1, 0.0022, spec.r * 1.25),
          nailMat
        );
        nail.position.set(0, -spec.r * 0.82, -spec.len2 * 0.74);
        tip.add(nail);

        return {
          base,
          tip,
          restBaseRotX: spec.curl,
          restTipRotX: spec.curl * 1.15,
        };
      });

      // Articulated Thumb on thumb side (+side * X)
      const thumbBase = new THREE.Group();
      thumbBase.position.set(side * 0.034, 0.002, -0.032);
      thumbBase.rotation.set(0.22, -side * 0.36, -side * 0.22);
      wrist.add(thumbBase);

      const thumbSeg1 = new THREE.Mesh(new THREE.CapsuleGeometry(0.01, 0.022, 5, 8), skinMat);
      thumbSeg1.rotation.x = Math.PI / 2;
      thumbSeg1.position.set(0, 0, -0.016);
      thumbBase.add(thumbSeg1);

      const thumbTip = new THREE.Group();
      thumbTip.position.set(0, 0, -0.03);
      thumbTip.rotation.x = 0.24;
      thumbBase.add(thumbTip);

      const thumbSeg2 = new THREE.Mesh(new THREE.CapsuleGeometry(0.0088, 0.018, 5, 8), skinMat);
      thumbSeg2.rotation.x = Math.PI / 2;
      thumbSeg2.position.set(0, 0, -0.013);
      thumbTip.add(thumbSeg2);

      const thumbNail = new THREE.Mesh(new THREE.BoxGeometry(0.01, 0.0022, 0.011), nailMat);
      thumbNail.position.set(0, -0.0076, -0.02);
      thumbTip.add(thumbNail);

      return { root: armRoot, wrist, thumbBase, thumbTip, fingers };
    };

    this.rightArm = buildArm(1, false);
    this.leftArm = buildArm(-1, true);
    this.root.add(this.rightArm.root, this.leftArm.root);

    // ---------------------------------------------------------------
    // Realistic 3D Smartphone fitted into Right Hand
    // ---------------------------------------------------------------
    this.phoneGroup = new THREE.Group();
    this.phoneGroup.name = 'fps_smartphone';

    const chassisMat = new THREE.MeshStandardMaterial({
      color: 0x1e2530,
      roughness: 0.28,
      metalness: 0.85,
    });
    const backGlassMat = new THREE.MeshStandardMaterial({
      color: 0x0f172a,
      roughness: 0.22,
      metalness: 0.45,
    });
    const cameraLensMat = new THREE.MeshStandardMaterial({
      color: 0x05080f,
      roughness: 0.1,
      metalness: 0.9,
    });

    const chassis = new THREE.Mesh(new THREE.BoxGeometry(0.078, 0.158, 0.0085), chassisMat);
    this.phoneGroup.add(chassis);

    const backPlate = new THREE.Mesh(new THREE.BoxGeometry(0.073, 0.153, 0.0015), backGlassMat);
    backPlate.position.z = -0.0046;
    this.phoneGroup.add(backPlate);

    const camIsland = new THREE.Mesh(new THREE.BoxGeometry(0.028, 0.028, 0.003), chassisMat);
    camIsland.position.set(-0.019, 0.056, -0.0056);
    this.phoneGroup.add(camIsland);

    for (const [lx, ly] of [
      [-0.024, 0.062],
      [-0.014, 0.05],
      [-0.024, 0.05],
    ]) {
      const lens = new THREE.Mesh(new THREE.CylinderGeometry(0.0045, 0.0045, 0.002, 12), cameraLensMat);
      lens.rotation.x = Math.PI / 2;
      lens.position.set(lx, ly, -0.0072);
      this.phoneGroup.add(lens);
    }

    // Dynamic screen canvas texture
    const canvas = document.createElement('canvas');
    canvas.width = 256;
    canvas.height = 512;
    this.phoneScreenCtx = canvas.getContext('2d');
    this.phoneScreenTex = new THREE.CanvasTexture(canvas);
    this.phoneScreenTex.colorSpace = THREE.SRGBColorSpace;
    const screenMat = new THREE.MeshBasicMaterial({ map: this.phoneScreenTex });

    const screenMesh = new THREE.Mesh(new THREE.PlaneGeometry(0.071, 0.15), screenMat);
    screenMesh.position.z = 0.0046;
    this.phoneGroup.add(screenMesh);

    const dynamicIsland = new THREE.Mesh(
      new THREE.BoxGeometry(0.022, 0.006, 0.001),
      new THREE.MeshBasicMaterial({ color: 0x05080f })
    );
    dynamicIsland.position.set(0, 0.066, 0.0052);
    this.phoneGroup.add(dynamicIsland);

    // Mount inside Right Palm
    this.phoneGroup.visible = false;
    this.rightArm.wrist.add(this.phoneGroup);

    // ---------------------------------------------------------------
    // Upgraded Two-Handed Held Cardboard Box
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

    const sticker = new THREE.Mesh(
      new THREE.PlaneGeometry(0.14, 0.07),
      new THREE.MeshBasicMaterial({ color: 0xfef3c7 })
    );
    sticker.position.set(0, 0.03, 0.137);
    this.boxAnchor.add(sticker);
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

    // Status bar
    ctx.fillStyle = '#f8fafc';
    ctx.font = '700 16px system-ui, sans-serif';
    ctx.fillText(`${hrs}:${mins}`, 18, 34);
    ctx.font = '600 13px system-ui, sans-serif';
    ctx.fillStyle = '#94a3b8';
    ctx.fillText('5G  98%', 186, 34);

    // Brand card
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

    // Marketing & Orders tiles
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

    // Quick app icons grid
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
    const breath = Math.sin(this.elapsed * 2.1) * 0.0035;
    const strideY = Math.sin(bobPhase * 2) * 0.008 * walkAmt;
    const strideX = Math.cos(bobPhase) * 0.009 * walkAmt;
    const reachZ = -interactPulse * 0.055;
    const reachY = interactPulse * 0.025;

    // ---------------------------------------------------------------
    // Right Hand: Blends smoothly Idle/Walk -> Phone Grip -> Box Right Grip
    // ---------------------------------------------------------------
    const pT = this.phoneHoldT;
    const bT = this.boxCarryT;

    // Idle position (natural lower-right FPS hand clearly visible in frame)
    const idleRx = 0.25 + strideX;
    const idleRy = -0.245 + breath + strideY + reachY;
    const idleRz = -0.35 + reachZ;

    // Raised Phone position (held naturally in right hand facing player)
    const phoneRx = 0.145 + strideX * 0.35;
    const phoneRy = -0.145 + breath * 0.5;
    const phoneRz = -0.33;

    // Box Right clasp position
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

    // Right arm orientation (natural three-quarter relaxed FPS hand in idle, facing camera when holding phone, -X when hugging box)
    const idleRotX = -0.06 + interactPulse * 0.28 + Math.sin(bobPhase) * 0.03 * walkAmt;
    const idleRotY = -0.34;
    const idleRotZ = 0.92;

    const phoneRotX = 1.18;
    const phoneRotY = -0.24;
    const phoneRotZ = 0.16;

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

    // Finger & thumb articulation on Right Hand (positive X curls fingertips into palm +Y)
    this.rightArm.fingers.forEach((f, idx) => {
      const idleCurl = f.restBaseRotX + Math.sin(this.elapsed * 1.8 + idx * 0.35) * 0.03;
      const phoneCurl = 0.18 + idx * 0.04; // support phone back, curve slightly on left edge
      const boxCurl = 0.42;
      let baseC = THREE.MathUtils.lerp(idleCurl, phoneCurl, pT);
      baseC = THREE.MathUtils.lerp(baseC, boxCurl, bT);
      f.base.rotation.x = baseC;

      let tipC = THREE.MathUtils.lerp(f.restTipRotX, 0.62 + idx * 0.05, pT);
      tipC = THREE.MathUtils.lerp(tipC, 0.44, bT);
      f.tip.rotation.x = tipC;
    });

    // Thumb rests cleanly along the lower-right side bezel of the phone without clipping the screen
    this.rightArm.thumbBase.rotation.set(
      THREE.MathUtils.lerp(0.22, 0.34, pT),
      THREE.MathUtils.lerp(-0.36, 0.12, pT),
      THREE.MathUtils.lerp(-0.22, 0.38, pT)
    );
    this.rightArm.thumbTip.rotation.x = THREE.MathUtils.lerp(0.24, 0.36, pT);

    // 3D Smartphone sits forward on the palm (z = -0.088), completely clear of the wrist/forearm
    this.phoneGroup.visible = pT > 0.04;
    if (this.phoneGroup.visible) {
      this.phoneGroup.position.set(0.001, 0.022, -0.088);
      this.phoneGroup.rotation.set(-Math.PI / 2 + 0.04, 0, 0.02);
    }

    // ---------------------------------------------------------------
    // Left Hand: Stays lowered out of frame when empty, rises cleanly to hold box
    // ---------------------------------------------------------------
    this.leftArm.root.visible = bT > 0.02;
    this.boxAnchor.visible = bT > 0.05;
    if (this.leftArm.root.visible) {
      this.leftArm.root.position.set(
        THREE.MathUtils.lerp(-0.28, -0.165 + strideX * 0.4, bT),
        THREE.MathUtils.lerp(-0.56, -0.22 + strideY * 0.6, bT),
        THREE.MathUtils.lerp(-0.28, -0.44, bT)
      );
      this.leftArm.root.rotation.set(0.12, 0.06, -1.32);
      this.leftArm.fingers.forEach((f) => {
        f.base.rotation.x = 0.42;
        f.tip.rotation.x = 0.44;
      });
    }
    if (this.boxAnchor.visible) {
      this.boxAnchor.position.set(strideX * 0.4, -0.22 + strideY * 0.6, -0.46);
      this.boxAnchor.scale.setScalar(0.85 + bT * 0.15);
    }
  }
}

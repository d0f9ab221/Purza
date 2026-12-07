import * as THREE from 'three';
import type { CharacterSlot, ClipRoles, GLBClipInfo } from '../../types/game';
import type { SharedMaterials } from './materials';

export interface BoneHelper {
  bone: THREE.Bone;
  restQ: THREE.Quaternion;
  swingForwardAxis: THREE.Vector3;
  twistAxis: THREE.Vector3;
  leanAxis: THREE.Vector3;
  dropAxis: THREE.Vector3;
  rollAxis: THREE.Vector3;
  dropRestAngle: number;
}

export interface AnalyzedRig {
  hips: BoneHelper | null;
  spine: BoneHelper | null;
  head: BoneHelper | null;
  thighL: BoneHelper | null;
  thighR: BoneHelper | null;
  shinL: BoneHelper | null;
  shinR: BoneHelper | null;
  armL: BoneHelper | null;
  armR: BoneHelper | null;
  foreArmL: BoneHelper | null;
  foreArmR: BoneHelper | null;
  handR: THREE.Bone | null;
  hipsRestX: number;
  hipsRestY: number;
  hipsRestZ: number;
  hipsScaleY: number;
}

export interface ClipMotionMeta {
  walkRootSpeed: Record<string, number>;
  walkStepProfile: Record<string, Float32Array>;
}

export interface GLBInspectInfo {
  boneCount: number;
  skinnedMeshCount: number;
  boneNames: string[];
  clips: GLBClipInfo[];
}

export interface CharacterAnimator {
  modeLabel: string;
  clipRoles: ClipRoles;
  hasTwoWalks: boolean;
  usingBoneGait: boolean;
  handR: THREE.Bone | null;
  foreArmR: THREE.Bone | null;
  getMoveSpeed: (walkStyle?: number) => number;
  getPickupDuration: () => number;
  update: (
    dt: number,
    stateName: 'walk' | 'pickup' | 'cashier_work' | 'inspect' | 'counter_wait' | 'idle',
    moveSpeed?: number,
    hasHeldItem?: boolean | 'box',
    walkStyle?: number
  ) => void;
  dispose: () => void;
}

export interface CharacterInstance {
  root: THREE.Group;
  animPivot: THREE.Group;
  handHoldAnchor: THREE.Group;
  boxCarryAnchor: THREE.Group | null;
  isCustomGLB: boolean;
  animator: CharacterAnimator;
}

interface ProcParts {
  animPivot: THREE.Group;
  torso: THREE.Group;
  headPivot: THREE.Group;
  legL: THREE.Group;
  legR: THREE.Group;
  kneeL: THREE.Group;
  kneeR: THREE.Group;
  armL: THREE.Group;
  armR: THREE.Group;
  elbowL: THREE.Group;
  elbowR: THREE.Group;
}

export function findSkeletonBone(bones: THREE.Bone[], patterns: RegExp[]): THREE.Bone | null {
  for (const rx of patterns) {
    const hit = bones.find((b) => rx.test(b.name));
    if (hit) return hit;
  }
  return null;
}

function makeBoneHelper(
  bone: THREE.Bone | null,
  charForward: THREE.Vector3,
  charUp: THREE.Vector3
): BoneHelper | null {
  if (!bone || !bone.parent) return null;
  bone.updateMatrixWorld(true);
  const parentWorldQ = bone.parent.getWorldQuaternion(new THREE.Quaternion());
  const invParentQ = parentWorldQ.clone().invert();
  const boneWorldPos = bone.getWorldPosition(new THREE.Vector3());

  const limbDir = new THREE.Vector3(0, -1, 0);
  const childBone = bone.children.find((c): c is THREE.Bone => (c as THREE.Bone).isBone);
  if (childBone) {
    const childPos = childBone.getWorldPosition(new THREE.Vector3());
    if (childPos.distanceToSquared(boneWorldPos) > 0.0001) {
      limbDir.subVectors(childPos, boneWorldPos).normalize();
    }
  }

  const worldLeft = charUp.clone().cross(charForward).normalize();
  const swingForwardAxis = new THREE.Vector3(0, -1, 0)
    .cross(charForward)
    .normalize()
    .applyQuaternion(invParentQ)
    .normalize();
  const twistAxis = charUp.clone().applyQuaternion(invParentQ).normalize();
  const leanAxis = worldLeft.clone().applyQuaternion(invParentQ).normalize();

  let dropAxis = new THREE.Vector3(0, 0, 1);
  let dropRestAngle = 0;
  const downVec = new THREE.Vector3(0, -1, 0);
  const dotDown = limbDir.dot(downVec);
  if (dotDown < 0.88) {
    const cross = limbDir.clone().cross(downVec);
    if (cross.lengthSq() > 0.0001) {
      dropAxis = cross.normalize().applyQuaternion(invParentQ).normalize();
      dropRestAngle = Math.acos(THREE.MathUtils.clamp(dotDown, -1, 1)) * 0.92;
    }
  }

  const rollAxis = charForward.clone().applyQuaternion(invParentQ).normalize();

  return {
    bone,
    restQ: bone.quaternion.clone(),
    swingForwardAxis,
    twistAxis,
    leanAxis,
    dropAxis,
    rollAxis,
    dropRestAngle,
  };
}

const _tmpQ1 = new THREE.Quaternion();
const _tmpQ2 = new THREE.Quaternion();
const _tmpTargetQ = new THREE.Quaternion();

function applyBonePose(
  helper: BoneHelper | null,
  swingAngle = 0,
  dropAngle = 0,
  twistAngle = 0,
  leanAngle = 0,
  rollAngle = 0
): void {
  if (!helper) return;
  const q = helper.bone.quaternion;
  q.copy(helper.restQ);
  if (Math.abs(dropAngle) > 0.001) {
    _tmpQ1.setFromAxisAngle(helper.dropAxis, dropAngle);
    q.premultiply(_tmpQ1);
  }
  if (Math.abs(swingAngle) > 0.001) {
    _tmpQ1.setFromAxisAngle(helper.swingForwardAxis, swingAngle);
    q.premultiply(_tmpQ1);
  }
  if (Math.abs(twistAngle) > 0.001) {
    _tmpQ2.setFromAxisAngle(helper.twistAxis, twistAngle);
    q.premultiply(_tmpQ2);
  }
  if (Math.abs(leanAngle) > 0.001) {
    _tmpQ2.setFromAxisAngle(helper.leanAxis, leanAngle);
    q.premultiply(_tmpQ2);
  }
  if (Math.abs(rollAngle) > 0.001 && helper.rollAxis) {
    _tmpQ2.setFromAxisAngle(helper.rollAxis, rollAngle);
    q.premultiply(_tmpQ2);
  }
}

function blendBonePose(
  helper: BoneHelper | null,
  alpha: number,
  swingAngle = 0,
  dropAngle = 0,
  twistAngle = 0,
  leanAngle = 0,
  rollAngle = 0
): void {
  if (!helper || alpha <= 0.001) return;
  if (alpha >= 0.998) {
    applyBonePose(helper, swingAngle, dropAngle, twistAngle, leanAngle, rollAngle);
    return;
  }
  _tmpTargetQ.copy(helper.restQ);
  if (Math.abs(dropAngle) > 0.001) {
    _tmpQ1.setFromAxisAngle(helper.dropAxis, dropAngle);
    _tmpTargetQ.premultiply(_tmpQ1);
  }
  if (Math.abs(swingAngle) > 0.001) {
    _tmpQ1.setFromAxisAngle(helper.swingForwardAxis, swingAngle);
    _tmpTargetQ.premultiply(_tmpQ1);
  }
  if (Math.abs(twistAngle) > 0.001) {
    _tmpQ2.setFromAxisAngle(helper.twistAxis, twistAngle);
    _tmpTargetQ.premultiply(_tmpQ2);
  }
  if (Math.abs(leanAngle) > 0.001) {
    _tmpQ2.setFromAxisAngle(helper.leanAxis, leanAngle);
    _tmpTargetQ.premultiply(_tmpQ2);
  }
  if (Math.abs(rollAngle) > 0.001 && helper.rollAxis) {
    _tmpQ2.setFromAxisAngle(helper.rollAxis, rollAngle);
    _tmpTargetQ.premultiply(_tmpQ2);
  }
  helper.bone.quaternion.slerp(_tmpTargetQ, alpha);
}

interface RawBoneMap {
  hips: THREE.Bone | null;
  spine: THREE.Bone | null;
  head: THREE.Bone | null;
  thighL: THREE.Bone | null;
  thighR: THREE.Bone | null;
  shinL: THREE.Bone | null;
  shinR: THREE.Bone | null;
  armL: THREE.Bone | null;
  armR: THREE.Bone | null;
  foreArmL: THREE.Bone | null;
  foreArmR: THREE.Bone | null;
  handR: THREE.Bone | null;
}

function detectBonesSpatially(bones: THREE.Bone[], mapped: RawBoneMap): RawBoneMap {
  const infos = bones.map((b) => ({
    b,
    p: b.getWorldPosition(new THREE.Vector3()),
    childBones: b.children.filter((c): c is THREE.Bone => (c as THREE.Bone).isBone),
  }));

  if (!mapped.thighL) {
    const cand = infos
      .filter((x) => x.p.x > 0.03 && x.p.y > 0.65 && x.p.y < 1.05 && x.childBones.length > 0)
      .sort((a, b) => Math.abs(b.p.y - 0.86) - Math.abs(a.p.y - 0.86));
    const pick = cand.find((x) =>
      x.childBones.some((cb) => cb.getWorldPosition(new THREE.Vector3()).y < x.p.y - 0.12)
    );
    if (pick) mapped.thighL = pick.b;
  }
  if (!mapped.thighR) {
    const cand = infos
      .filter((x) => x.p.x < -0.03 && x.p.y > 0.65 && x.p.y < 1.05 && x.childBones.length > 0)
      .sort((a, b) => Math.abs(b.p.y - 0.86) - Math.abs(a.p.y - 0.86));
    const pick = cand.find((x) =>
      x.childBones.some((cb) => cb.getWorldPosition(new THREE.Vector3()).y < x.p.y - 0.12)
    );
    if (pick) mapped.thighR = pick.b;
  }
  if (!mapped.shinL && mapped.thighL) {
    mapped.shinL = mapped.thighL.children.find((c): c is THREE.Bone => (c as THREE.Bone).isBone) || null;
  }
  if (!mapped.shinR && mapped.thighR) {
    mapped.shinR = mapped.thighR.children.find((c): c is THREE.Bone => (c as THREE.Bone).isBone) || null;
  }
  if (!mapped.armL) {
    const cand = infos
      .filter((x) => x.p.x > 0.1 && x.p.y > 1.1 && x.p.y < 1.56 && x.childBones.length > 0)
      .sort((a, b) => b.p.x - a.p.x);
    const withChain = cand.filter((x) =>
      x.childBones.some((c) => c.children.some((g) => (g as THREE.Bone).isBone))
    );
    mapped.armL = (withChain[0] || cand[0])?.b || null;
  }
  if (!mapped.armR) {
    const cand = infos
      .filter((x) => x.p.x < -0.1 && x.p.y > 1.1 && x.p.y < 1.56 && x.childBones.length > 0)
      .sort((a, b) => a.p.x - b.p.x);
    const withChain = cand.filter((x) =>
      x.childBones.some((c) => c.children.some((g) => (g as THREE.Bone).isBone))
    );
    mapped.armR = (withChain[0] || cand[0])?.b || null;
  }
  if (!mapped.foreArmL && mapped.armL) {
    mapped.foreArmL = mapped.armL.children.find((c): c is THREE.Bone => (c as THREE.Bone).isBone) || null;
  }
  if (!mapped.foreArmR && mapped.armR) {
    mapped.foreArmR = mapped.armR.children.find((c): c is THREE.Bone => (c as THREE.Bone).isBone) || null;
  }
  if (!mapped.head) {
    const top = infos
      .filter((x) => Math.abs(x.p.x) < 0.12 && x.p.y > 1.38)
      .sort((a, b) => b.p.y - a.p.y);
    mapped.head = top[0]?.b || null;
  }
  if (!mapped.spine) {
    const mid = infos
      .filter((x) => Math.abs(x.p.x) < 0.12 && x.p.y >= 0.95 && x.p.y <= 1.35)
      .sort((a, b) => a.p.y - b.p.y);
    mapped.spine = mid[0]?.b || null;
  }
  if (!mapped.handR && mapped.foreArmR) {
    mapped.handR = mapped.foreArmR.children.find((c): c is THREE.Bone => (c as THREE.Bone).isBone) || null;
  }
  return mapped;
}

export function analyzeCharacterRig(cloned: THREE.Object3D): AnalyzedRig | null {
  cloned.updateMatrixWorld(true);
  const bones: THREE.Bone[] = [];
  cloned.traverse((obj) => {
    if ((obj as THREE.Bone).isBone) bones.push(obj as THREE.Bone);
  });
  if (bones.length === 0) return null;

  const charForward = new THREE.Vector3(0, 0, 1);
  const charUp = new THREE.Vector3(0, 1, 0);

  const raw: RawBoneMap = {
    hips: findSkeletonBone(bones, [/^mixamorig.*hips$/i, /hips?|pelvis/i, /^root$/i]),
    spine: findSkeletonBone(bones, [/spine2|spine1|spine|chest|torso|upper.?body/i]),
    head: findSkeletonBone(bones, [/head\b/i, /head/i]),
    thighL: findSkeletonBone(bones, [
      /(?:left|l)[_.\s:-]*(?:up.?leg|upper.?leg|thigh|hip)/i,
      /(?:up.?leg|upper.?leg|thigh)[_.\s:-]*(?:l|left)\b/i,
    ]),
    thighR: findSkeletonBone(bones, [
      /(?:right|r)[_.\s:-]*(?:up.?leg|upper.?leg|thigh|hip)/i,
      /(?:up.?leg|upper.?leg|thigh)[_.\s:-]*(?:r|right)\b/i,
    ]),
    shinL: findSkeletonBone(bones, [
      /(?:left|l)[_.\s:-]*(?:shin|calf|lower.?leg|knee)/i,
      /(?:shin|calf|lower.?leg|knee)[_.\s:-]*(?:l|left)\b/i,
      /(?:left|l)[_.\s:-]*leg\b|leg[_.\s:-]*(?:l|left)\b/i,
    ]),
    shinR: findSkeletonBone(bones, [
      /(?:right|r)[_.\s:-]*(?:shin|calf|lower.?leg|knee)/i,
      /(?:shin|calf|lower.?leg|knee)[_.\s:-]*(?:r|right)\b/i,
      /(?:right|r)[_.\s:-]*leg\b|leg[_.\s:-]*(?:r|right)\b/i,
    ]),
    armL: findSkeletonBone(bones, [
      /(?:left|l)[_.\s:-]*(?:upper.?arm|arm\b)/i,
      /(?:upper.?arm|arm)[_.\s:-]*(?:l|left)\b/i,
    ]),
    armR: findSkeletonBone(bones, [
      /(?:right|r)[_.\s:-]*(?:upper.?arm|arm\b)/i,
      /(?:upper.?arm|arm)[_.\s:-]*(?:r|right)\b/i,
    ]),
    foreArmL: findSkeletonBone(bones, [
      /(?:left|l)[_.\s:-]*(?:fore.?arm|lower.?arm|elbow)/i,
      /(?:fore.?arm|lower.?arm|elbow)[_.\s:-]*(?:l|left)\b/i,
    ]),
    foreArmR: findSkeletonBone(bones, [
      /(?:right|r)[_.\s:-]*(?:fore.?arm|lower.?arm|elbow)/i,
      /(?:fore.?arm|lower.?arm|elbow)[_.\s:-]*(?:r|right)\b/i,
    ]),
    handR: findSkeletonBone(bones, [
      /(?:right|r)[_.\s:-]*(?:hand|wrist|palm)/i,
      /(?:hand|wrist|palm)[_.\s:-]*(?:r|right)\b/i,
      /hand[_.\s:-]*r$/i,
      /^r[_.\s:-]*hand/i,
    ]),
  };

  detectBonesSpatially(bones, raw);

  const armLHelper = makeBoneHelper(raw.armL, charForward, charUp);
  const armRHelper = makeBoneHelper(raw.armR, charForward, charUp);
  const foreArmLHelper = makeBoneHelper(raw.foreArmL, charForward, charUp);
  const foreArmRHelper = makeBoneHelper(raw.foreArmR, charForward, charUp);

  if (foreArmLHelper && armLHelper && armLHelper.dropRestAngle > 0.05 && raw.armL?.parent) {
    const armParentQ = raw.armL.parent.getWorldQuaternion(new THREE.Quaternion());
    const worldDropQ = new THREE.Quaternion().setFromAxisAngle(
      armLHelper.dropAxis.clone().applyQuaternion(armParentQ).normalize(),
      armLHelper.dropRestAngle
    );
    const droppedArmQ = worldDropQ.multiply(raw.armL.getWorldQuaternion(new THREE.Quaternion()));
    foreArmLHelper.swingForwardAxis = new THREE.Vector3(0, -1, 0)
      .cross(charForward)
      .normalize()
      .applyQuaternion(droppedArmQ.invert())
      .normalize();
  }
  if (foreArmRHelper && armRHelper && armRHelper.dropRestAngle > 0.05 && raw.armR?.parent) {
    const armParentQ = raw.armR.parent.getWorldQuaternion(new THREE.Quaternion());
    const worldDropQ = new THREE.Quaternion().setFromAxisAngle(
      armRHelper.dropAxis.clone().applyQuaternion(armParentQ).normalize(),
      armRHelper.dropRestAngle
    );
    const droppedArmQ = worldDropQ.multiply(raw.armR.getWorldQuaternion(new THREE.Quaternion()));
    foreArmRHelper.swingForwardAxis = new THREE.Vector3(0, -1, 0)
      .cross(charForward)
      .normalize()
      .applyQuaternion(droppedArmQ.invert())
      .normalize();
  }

  let hipsScaleY = 1;
  if (raw.hips?.parent) {
    const _hs = new THREE.Vector3();
    raw.hips.parent.getWorldScale(_hs);
    hipsScaleY = Math.max(Math.abs(_hs.y), 0.0001);
  }

  const mapped: AnalyzedRig = {
    hips: makeBoneHelper(raw.hips, charForward, charUp),
    spine: makeBoneHelper(raw.spine, charForward, charUp),
    head: makeBoneHelper(raw.head, charForward, charUp),
    thighL: makeBoneHelper(raw.thighL, charForward, charUp),
    thighR: makeBoneHelper(raw.thighR, charForward, charUp),
    shinL: makeBoneHelper(raw.shinL, charForward, charUp),
    shinR: makeBoneHelper(raw.shinR, charForward, charUp),
    armL: armLHelper,
    armR: armRHelper,
    foreArmL: foreArmLHelper,
    foreArmR: foreArmRHelper,
    handR: raw.handR,
    hipsRestX: raw.hips ? raw.hips.position.x : 0,
    hipsRestY: raw.hips ? raw.hips.position.y : 0,
    hipsRestZ: raw.hips ? raw.hips.position.z : 0,
    hipsScaleY,
  };

  const hasLimbs = Boolean(mapped.thighL || mapped.thighR || mapped.armL || mapped.armR);
  return hasLimbs ? mapped : null;
}

function toPlainBakedGeometry(srcGeo: THREE.BufferGeometry, matrixWorld: THREE.Matrix4): THREE.BufferGeometry {
  const g = new THREE.BufferGeometry();
  if (srcGeo.index) g.setIndex(srcGeo.index.clone());
  const pos = srcGeo.attributes.position;
  const count = pos.count;
  const posArr = new Float32Array(count * 3);
  const v = new THREE.Vector3();
  for (let i = 0; i < count; i++) {
    v.set(pos.getX(i), pos.getY(i), pos.getZ(i)).applyMatrix4(matrixWorld);
    posArr[i * 3] = v.x;
    posArr[i * 3 + 1] = v.y;
    posArr[i * 3 + 2] = v.z;
  }
  g.setAttribute('position', new THREE.BufferAttribute(posArr, 3));
  if (srcGeo.attributes.uv) {
    const uv = srcGeo.attributes.uv;
    const uvArr = new Float32Array(uv.count * 2);
    for (let i = 0; i < uv.count; i++) {
      uvArr[i * 2] = uv.getX(i);
      uvArr[i * 2 + 1] = uv.getY(i);
    }
    g.setAttribute('uv', new THREE.BufferAttribute(uvArr, 2));
  }
  if (srcGeo.attributes.color) {
    const col = srcGeo.attributes.color;
    const itemSize = col.itemSize || 3;
    const colArr = new Float32Array(col.count * itemSize);
    for (let i = 0; i < col.count; i++) {
      colArr[i * itemSize] = col.getX(i);
      colArr[i * itemSize + 1] = col.getY(i);
      colArr[i * itemSize + 2] = col.getZ(i);
      if (itemSize === 4) colArr[i * 4 + 3] = col.getW(i);
    }
    g.setAttribute('color', new THREE.BufferAttribute(colArr, itemSize));
  }
  g.groups = srcGeo.groups.map((gr) => ({ ...gr }));
  g.computeVertexNormals();
  return g;
}

export function autoRigStaticCharacter(normalizedRoot: THREE.Group): THREE.Group {
  normalizedRoot.updateMatrixWorld(true);
  const sourceMeshes: THREE.Mesh[] = [];
  normalizedRoot.traverse((o) => {
    const m = o as THREE.Mesh;
    if (m.isMesh && m.geometry && m.geometry.attributes.position) sourceMeshes.push(m);
  });
  if (sourceMeshes.length === 0) return normalizedRoot;

  const legAbsX: number[] = [];
  let maxAbsX = 0;
  const _v = new THREE.Vector3();
  sourceMeshes.forEach((m) => {
    const pos = m.geometry.attributes.position;
    const step = Math.max(1, Math.floor(pos.count / 1200));
    for (let i = 0; i < pos.count; i += step) {
      _v.set(pos.getX(i), pos.getY(i), pos.getZ(i)).applyMatrix4(m.matrixWorld);
      const ax = Math.abs(_v.x);
      if (_v.y > 0.7 && _v.y < 1.55 && ax > maxAbsX) maxAbsX = ax;
      if (_v.y > 0.35 && _v.y < 0.72) legAbsX.push(ax);
    }
  });
  legAbsX.sort((a, b) => a - b);
  const p90Leg = legAbsX.length > 0 ? legAbsX[Math.floor(legAbsX.length * 0.9)] : 0.19;
  const armStartX = THREE.MathUtils.clamp(p90Leg * 0.95, 0.14, 0.23);
  const isTPose = maxAbsX > 0.44;

  const hips = new THREE.Bone();
  hips.name = 'hips';
  hips.position.set(0, 0.88, 0);
  const spine = new THREE.Bone();
  spine.name = 'spine';
  spine.position.set(0, 0.24, 0);
  const head = new THREE.Bone();
  head.name = 'head';
  head.position.set(0, 0.34, 0);

  const thighL = new THREE.Bone();
  thighL.name = 'LeftUpLeg';
  thighL.position.set(0.095, -0.03, 0);
  const shinL = new THREE.Bone();
  shinL.name = 'LeftLeg';
  shinL.position.set(0, -0.41, 0);
  const thighR = new THREE.Bone();
  thighR.name = 'RightUpLeg';
  thighR.position.set(-0.095, -0.03, 0);
  const shinR = new THREE.Bone();
  shinR.name = 'RightLeg';
  shinR.position.set(0, -0.41, 0);

  const armL = new THREE.Bone();
  armL.name = 'LeftArm';
  armL.position.set(armStartX, 0.26, 0);
  const foreArmL = new THREE.Bone();
  foreArmL.name = 'LeftForeArm';
  foreArmL.position.set(isTPose ? 0.24 : 0.04, isTPose ? 0 : -0.26, 0);

  const armR = new THREE.Bone();
  armR.name = 'RightArm';
  armR.position.set(-armStartX, 0.26, 0);
  const foreArmR = new THREE.Bone();
  foreArmR.name = 'RightForeArm';
  foreArmR.position.set(isTPose ? -0.24 : -0.04, isTPose ? 0 : -0.26, 0);

  hips.add(spine, thighL, thighR);
  spine.add(head, armL, armR);
  thighL.add(shinL);
  thighR.add(shinR);
  armL.add(foreArmL);
  armR.add(foreArmR);

  const bones = [hips, spine, head, thighL, shinL, thighR, shinR, armL, foreArmL, armR, foreArmR];
  const wrapper = new THREE.Group();
  wrapper.add(hips);
  wrapper.updateMatrixWorld(true);
  const skeleton = new THREE.Skeleton(bones);
  skeleton.calculateInverses();

  const smooth = (edge0: number, edge1: number, x: number) => {
    const t = THREE.MathUtils.clamp((x - edge0) / (edge1 - edge0), 0, 1);
    return t * t * (3 - 2 * t);
  };

  sourceMeshes.forEach((m) => {
    const geo = toPlainBakedGeometry(m.geometry, m.matrixWorld);
    const pos = geo.attributes.position;
    const count = pos.count;
    const skinIdx = new Uint16Array(count * 4);
    const skinWt = new Float32Array(count * 4);

    for (let i = 0; i < count; i++) {
      const x = pos.getX(i);
      const y = pos.getY(i);
      const ax = Math.abs(x);
      let b0 = 0;
      let w0 = 1;
      let b1 = 0;
      let w1 = 0;

      if (y >= 0.7 && y <= 1.54 && ax > armStartX) {
        const upper = x > 0 ? 7 : 9;
        const lower = x > 0 ? 8 : 10;
        const armBlend = isTPose
          ? smooth(armStartX + 0.16, armStartX + 0.28, ax)
          : smooth(1.16, 1.04, y);
        const shoulderBlend = smooth(armStartX, armStartX + 0.06, ax);
        if (shoulderBlend < 0.99) {
          b0 = 1;
          w0 = 1 - shoulderBlend;
          b1 = upper;
          w1 = shoulderBlend;
        } else {
          b0 = upper;
          w0 = 1 - armBlend;
          b1 = lower;
          w1 = armBlend;
        }
      } else if (y < 0.87) {
        const thigh = x >= 0 ? 3 : 5;
        const shin = x >= 0 ? 4 : 6;
        const hipBlend = smooth(0.87, 0.77, y);
        if (hipBlend < 0.99) {
          b0 = 0;
          w0 = 1 - hipBlend;
          b1 = thigh;
          w1 = hipBlend;
        } else {
          const kneeBlend = smooth(0.49, 0.39, y);
          b0 = thigh;
          w0 = 1 - kneeBlend;
          b1 = shin;
          w1 = kneeBlend;
        }
      } else if (y >= 1.41 && ax <= armStartX + 0.04) {
        const hb = smooth(1.41, 1.5, y);
        b0 = 1;
        w0 = 1 - hb;
        b1 = 2;
        w1 = hb;
      } else {
        const sb = smooth(0.86, 1.08, y);
        b0 = 0;
        w0 = 1 - sb;
        b1 = 1;
        w1 = sb;
      }

      const sum = w0 + w1 || 1;
      skinIdx[i * 4] = b0;
      skinIdx[i * 4 + 1] = b1;
      skinWt[i * 4] = w0 / sum;
      skinWt[i * 4 + 1] = w1 / sum;
    }

    geo.setAttribute('skinIndex', new THREE.Uint16BufferAttribute(skinIdx, 4));
    geo.setAttribute('skinWeight', new THREE.Float32BufferAttribute(skinWt, 4));

    const skinned = new THREE.SkinnedMesh(geo, m.material);
    skinned.castShadow = true;
    skinned.receiveShadow = true;
    skinned.frustumCulled = false;
    skinned.bind(skeleton, new THREE.Matrix4());
    wrapper.add(skinned);
  });

  return wrapper;
}

export function hasTrackMotion(track: THREE.KeyframeTrack): boolean {
  const vals = track.values;
  const stride = track.getValueSize ? track.getValueSize() : 3;
  if (!vals || vals.length <= stride) return false;
  for (let i = stride; i < vals.length; i += stride) {
    for (let k = 0; k < stride; k++) {
      if (Math.abs(vals[i + k] - vals[k]) > 0.002) return true;
    }
  }
  return false;
}

export function hasRealClipMotion(clip: THREE.AnimationClip): boolean {
  if (!clip || clip.duration < 0.05 || !clip.tracks || clip.tracks.length === 0) return false;
  return clip.tracks.some(hasTrackMotion);
}

export function inspectGLBCharacter(
  root: THREE.Object3D,
  animations: THREE.AnimationClip[]
): GLBInspectInfo {
  const bones: THREE.Bone[] = [];
  const skinnedMeshes: THREE.SkinnedMesh[] = [];
  root.traverse((obj) => {
    if ((obj as THREE.Bone).isBone) bones.push(obj as THREE.Bone);
    if ((obj as THREE.SkinnedMesh).isSkinnedMesh) skinnedMeshes.push(obj as THREE.SkinnedMesh);
  });
  const clips: GLBClipInfo[] = (animations || []).map((clip) => {
    let boundTracks = 0;
    let movingTracks = 0;
    (clip.tracks || []).forEach((t) => {
      if (hasTrackMotion(t)) movingTracks++;
      const parsed = THREE.PropertyBinding.parseTrackName(t.name);
      if (!parsed?.nodeName || THREE.PropertyBinding.findNode(root, parsed.nodeName)) boundTracks++;
    });
    return {
      name: clip.name || '(unnamed)',
      duration: Number((clip.duration || 0).toFixed(2)),
      trackCount: (clip.tracks || []).length,
      boundTracks,
      movingTracks,
    };
  });
  return {
    boneCount: bones.length,
    skinnedMeshCount: skinnedMeshes.length,
    boneNames: bones.slice(0, 16).map((b) => b.name),
    clips,
  };
}

const GAIT_THIGH: Array<[number, number]> = [
  [0.0, 0.44],
  [0.14, 0.24],
  [0.3, 0.0],
  [0.5, -0.36],
  [0.66, 0.1],
  [0.82, 0.49],
  [1.0, 0.44],
];
const GAIT_KNEE: Array<[number, number]> = [
  [0.0, 0.06],
  [0.12, 0.22],
  [0.28, 0.05],
  [0.48, 0.38],
  [0.66, 0.96],
  [0.86, 0.24],
  [0.96, 0.06],
  [1.0, 0.06],
];
const GAIT_ARM: Array<[number, number]> = [
  [0.0, -0.32],
  [0.25, 0.02],
  [0.5, 0.36],
  [0.75, 0.0],
  [1.0, -0.32],
];
const GAIT_ELBOW: Array<[number, number]> = [
  [0.0, 0.18],
  [0.28, 0.3],
  [0.54, 0.56],
  [0.8, 0.28],
  [1.0, 0.18],
];

function sampleGaitCurve(keys: Array<[number, number]>, u: number): number {
  const t = ((u % 1) + 1) % 1;
  for (let i = 0; i < keys.length - 1; i++) {
    const [t0, v0] = keys[i];
    const [t1, v1] = keys[i + 1];
    if (t >= t0 && t <= t1) {
      const f = (t - t0) / Math.max(t1 - t0, 0.0001);
      const smoothF = f * f * (3 - 2 * f);
      return v0 + (v1 - v0) * smoothF;
    }
  }
  return keys[0][1];
}

const _gaitOut = {
  thighL: 0,
  thighR: 0,
  kneeL: 0,
  kneeR: 0,
  armL: 0,
  armR: 0,
  elbowL: 0,
  elbowR: 0,
  hipY: 0,
  hipX: 0,
  hipRoll: 0,
  pelvisYaw: 0,
  spineYaw: 0,
  torsoLean: 0,
};

function evalHumanGait(cycle: number) {
  const uL = ((cycle % 1) + 1) % 1;
  const uR = (uL + 0.5) % 1;
  const tau = Math.PI * 2;

  _gaitOut.thighL = sampleGaitCurve(GAIT_THIGH, uL);
  _gaitOut.thighR = sampleGaitCurve(GAIT_THIGH, uR);
  _gaitOut.kneeL = sampleGaitCurve(GAIT_KNEE, uL);
  _gaitOut.kneeR = sampleGaitCurve(GAIT_KNEE, uR);
  _gaitOut.armL = sampleGaitCurve(GAIT_ARM, uL);
  _gaitOut.armR = sampleGaitCurve(GAIT_ARM, uR);
  _gaitOut.elbowL = sampleGaitCurve(GAIT_ELBOW, uL);
  _gaitOut.elbowR = sampleGaitCurve(GAIT_ELBOW, uR);

  _gaitOut.hipY = -0.007 - Math.cos(uL * tau * 2) * 0.021;
  _gaitOut.hipX = Math.sin(uL * tau) * 0.018;
  _gaitOut.hipRoll = Math.sin(uL * tau) * 0.028;
  _gaitOut.pelvisYaw = Math.cos(uL * tau) * 0.075;
  _gaitOut.spineYaw = -Math.cos(uL * tau) * 0.085;
  _gaitOut.torsoLean = 0.045 + Math.cos(uL * tau * 2) * 0.012;
  return _gaitOut;
}

function measureClipMotion(clip: THREE.AnimationClip, boneRig: AnalyzedRig | null) {
  const lowerNames = new Set(
    [boneRig?.thighL?.bone?.name, boneRig?.thighR?.bone?.name, boneRig?.shinL?.bone?.name, boneRig?.shinR?.bone?.name]
      .filter((n): n is string => Boolean(n))
      .map((n) => THREE.PropertyBinding.sanitizeNodeName(n))
  );
  const armNames = new Set(
    [
      boneRig?.armL?.bone?.name,
      boneRig?.armR?.bone?.name,
      boneRig?.foreArmL?.bone?.name,
      boneRig?.foreArmR?.bone?.name,
      boneRig?.handR?.name,
    ]
      .filter((n): n is string => Boolean(n))
      .map((n) => THREE.PropertyBinding.sanitizeNodeName(n))
  );
  let legEnergy = 0;
  let armEnergy = 0;
  let spineEnergy = 0;
  let movingTracks = 0;

  (clip?.tracks || []).forEach((track) => {
    const vals = track.values;
    const stride = track.getValueSize ? track.getValueSize() : 3;
    if (!vals || vals.length <= stride) return;
    let maxDelta = 0;
    for (let k = 0; k < stride; k++) {
      let mn = vals[k];
      let mx = vals[k];
      for (let i = stride + k; i < vals.length; i += stride) {
        if (vals[i] < mn) mn = vals[i];
        if (vals[i] > mx) mx = vals[i];
      }
      const span = mx - mn;
      if (span > maxDelta) maxDelta = span;
    }
    if (maxDelta <= 0.002) return;
    movingTracks++;
    const parsed = THREE.PropertyBinding.parseTrackName(track.name);
    const nName = parsed?.nodeName || track.name;
    if (
      lowerNames.has(nName) ||
      /leg|thigh|shin|calf|foot|ankle|knee|upleg|femur|tibia/i.test(nName)
    ) {
      legEnergy += maxDelta;
    } else if (
      armNames.has(nName) ||
      /arm|forearm|hand|wrist|elbow|shoulder|clavicle/i.test(nName)
    ) {
      armEnergy += maxDelta;
    } else {
      spineEnergy += maxDelta;
    }
  });
  return { legEnergy, armEnergy, spineEnergy, movingTracks, totalEnergy: legEnergy + armEnergy + spineEnergy };
}

const _waitPoseOut = {
  thighL: 0,
  thighR: 0,
  kneeL: 0,
  kneeR: 0,
  armL: 0,
  armR: 0,
  elbowL: 0,
  elbowR: 0,
  hipX: 0,
  hipY: 0,
  hipRoll: 0,
  pelvisYaw: 0,
  spineYaw: 0,
  spineLean: 0,
  headYaw: 0,
  headPitch: 0,
};

function evalCounterWaitPose(
  t: number,
  phase: number,
  hasHeldItem: boolean,
  isInspect = false
) {
  const u = t * 0.56 + phase;
  const shift = Math.sin(u) * 0.7 + Math.sin(u * 0.43 + 1.2) * 0.3;
  const loadR = Math.max(0, shift);
  const loadL = Math.max(0, -shift);
  const breath = Math.sin(t * 1.9 + phase) * 0.012;
  const gaze = Math.sin(t * 0.48 + phase * 1.3) * 0.65 + Math.sin(t * 0.19 + phase * 0.8) * 0.35;
  const glanceDown = Math.max(0, Math.sin(t * 0.36 + phase * 2.1));

  if (isInspect) {
    _waitPoseOut.thighL = 0.04;
    _waitPoseOut.thighR = -0.03;
    _waitPoseOut.kneeL = 0.09;
    _waitPoseOut.kneeR = 0.06;
    _waitPoseOut.hipX = Math.sin(u * 0.8) * 0.014;
    _waitPoseOut.hipY = -0.008;
    _waitPoseOut.hipRoll = Math.sin(u * 0.8) * 0.018;
    _waitPoseOut.pelvisYaw = Math.sin(u * 0.7) * 0.035;
    _waitPoseOut.spineYaw = Math.sin(t * 0.85 + phase) * 0.06;
    _waitPoseOut.spineLean = 0.085 + breath;
    _waitPoseOut.headYaw = Math.sin(t * 1.2 + phase) * 0.22;
    _waitPoseOut.headPitch = 0.12 + Math.sin(t * 0.9 + phase) * 0.05;
    _waitPoseOut.armL = 0.08;
    _waitPoseOut.elbowL = 0.24;
    _waitPoseOut.armR = hasHeldItem ? 0.32 : 0.22 + Math.sin(t * 1.1 + phase) * 0.06;
    _waitPoseOut.elbowR = hasHeldItem ? 0.6 : 0.42;
    return _waitPoseOut;
  }

  _waitPoseOut.thighL = 0.01 + loadR * 0.055;
  _waitPoseOut.thighR = 0.01 + loadL * 0.055;
  _waitPoseOut.kneeL = 0.03 + loadR * 0.14;
  _waitPoseOut.kneeR = 0.03 + loadL * 0.14;
  _waitPoseOut.hipX = shift * 0.022;
  _waitPoseOut.hipY = -0.004 - Math.abs(shift) * 0.01;
  _waitPoseOut.hipRoll = shift * 0.03;
  _waitPoseOut.pelvisYaw = shift * 0.042;
  _waitPoseOut.spineYaw = -shift * 0.035 + gaze * 0.04;
  _waitPoseOut.spineLean = 0.02 + breath + glanceDown * 0.018;
  _waitPoseOut.headYaw = gaze * 0.22;
  _waitPoseOut.headPitch = (hasHeldItem ? 0.07 : 0.025) + glanceDown * (hasHeldItem ? 0.13 : 0.065);
  _waitPoseOut.armL = 0.03 + loadL * 0.04;
  _waitPoseOut.elbowL = 0.2 + loadL * 0.09 + Math.max(0, Math.sin(t * 0.42 + phase)) * 0.06;
  if (hasHeldItem) {
    _waitPoseOut.armR = 0.26 + breath * 1.2;
    _waitPoseOut.elbowR = 0.62 + glanceDown * 0.1;
  } else {
    _waitPoseOut.armR = 0.03 + loadR * 0.04;
    _waitPoseOut.elbowR = 0.18 + loadR * 0.09;
  }
  return _waitPoseOut;
}

export function createCharacterAnimator(
  _root: THREE.Group,
  animPivot: THREE.Group,
  animations: THREE.AnimationClip[],
  isCustomGLB: boolean,
  procParts: ProcParts | null = null,
  clipMeta: ClipMotionMeta | null = null,
  forceBuiltinGait = false,
  clipOverride: ClipRoles | null = null
): CharacterAnimator {
  let mixer: THREE.AnimationMixer | null = null;
  let idleAction: THREE.AnimationAction | null = null;
  let walkAction1: THREE.AnimationAction | null = null;
  let walkAction2: THREE.AnimationAction | null = null;
  let pickAction: THREE.AnimationAction | null = null;
  let clipMode = 'none';
  let walk1Speed = isCustomGLB ? 1.08 : 1.65;
  let walk2Speed = walk1Speed;
  let detectedPickupDur = 0.68;
  let clipRoles: ClipRoles = { walk1: null, walk2: null, pick: null, wait: null };

  const boneRig = isCustomGLB ? analyzeCharacterRig(animPivot) : null;
  const useBoneGait = Boolean(isCustomGLB && forceBuiltinGait && boneRig);
  if (useBoneGait) {
    walk1Speed = 1.52;
    walk2Speed = 1.52;
  }

  const validAnims = (animations || []).filter((clip) => {
    if (!hasRealClipMotion(clip)) return false;
    return clip.tracks.some((t) => {
      const parsed = THREE.PropertyBinding.parseTrackName(t.name);
      return !parsed?.nodeName || Boolean(THREE.PropertyBinding.findNode(animPivot, parsed.nodeName));
    });
  });

  const getClipWalkSpeed = (clip: THREE.AnimationClip | null) => {
    if (!clip) return 1.08;
    const rootSpeed = clipMeta?.walkRootSpeed?.[clip.name];
    if (rootSpeed && rootSpeed > 0.35) {
      return THREE.MathUtils.clamp(rootSpeed, 0.55, 1.65);
    }
    const dur = Math.max(clip.duration || 1.2, 0.65);
    return THREE.MathUtils.clamp(1.16 / dur, 0.78, 1.32);
  };

  if (isCustomGLB && validAnims.length > 0 && !useBoneGait) {
    mixer = new THREE.AnimationMixer(animPivot);

    const isStaticPoseName = (name?: string) =>
      /t[-_\s]?pose|bind[-_\s]?pose|a[-_\s]?pose|rest[-_\s]?pose/i.test(name || '');
    const nonPoseClips = validAnims.filter((c) => !isStaticPoseName(c.name));
    const pool = nonPoseClips.length > 0 ? nonPoseClips : validAnims;

    const stats = new Map(pool.map((c) => [c, measureClipMotion(c, boneRig)]));
    const byName = (name?: string | null) => (name ? pool.find((c) => c.name === name) || null : null);

    let pickC = byName(clipOverride?.pick);
    let waitC = byName(clipOverride?.wait);
    let walk1C = byName(clipOverride?.walk1);
    let walk2C = byName(clipOverride?.walk2);

    const pickRegex = /pick|pic|table|item|shelf|grab|reach|take|collect|work|interact|wave|hand/i;
    const waitRegex = /idle|wait|counter|queue|stand|breath|rest|calm|look|bored|chill/i;
    const walkRegex = /walk|walking|stride|gait|locomotion|stroll|casual|swagger|brisk|carry|move|march|run|jog/i;

    if (!pickC) {
      const pickNamed = pool.filter((a) => pickRegex.test(a.name));
      if (pickNamed.length > 0) pickC = pickNamed[0];
    }
    if (!waitC) {
      const waitNamed = pool.filter((a) => waitRegex.test(a.name) && !walkRegex.test(a.name) && a !== pickC);
      if (waitNamed.length > 0) waitC = waitNamed[0];
    }

    const used = () => new Set([pickC, waitC, walk1C, walk2C].filter(Boolean));

    const walkNamed = pool.filter(
      (a) => walkRegex.test(a.name) && !pickRegex.test(a.name) && a !== pickC && a !== waitC
    );
    walkNamed.sort((a, b) => {
      const aW = /walk|stride|gait|stroll|casual/i.test(a.name) ? 1 : 0;
      const bW = /walk|stride|gait|stroll|casual/i.test(b.name) ? 1 : 0;
      if (bW !== aW) return bW - aW;
      return (stats.get(b)?.legEnergy || 0) - (stats.get(a)?.legEnergy || 0);
    });

    if (!walk1C) walk1C = walkNamed.find((c) => !used().has(c)) || null;
    if (!walk2C) walk2C = walkNamed.find((c) => !used().has(c)) || null;

    if (!walk1C) {
      const legSorted = pool
        .filter((c) => !used().has(c))
        .sort((a, b) => (stats.get(b)?.legEnergy || 0) - (stats.get(a)?.legEnergy || 0));
      walk1C = legSorted.find((c) => (stats.get(c)?.legEnergy || 0) > 0.08) || legSorted[0] || null;
    }

    if (!pickC && pool.length >= 2) {
      const armCandidates = pool
        .filter((c) => !used().has(c))
        .sort((a, b) => {
          const sa = stats.get(a)!;
          const sb = stats.get(b)!;
          const ra = (sa.armEnergy + 0.01) / (sa.legEnergy + 0.05);
          const rb = (sb.armEnergy + 0.01) / (sb.legEnergy + 0.05);
          return rb - ra;
        });
      pickC =
        armCandidates.find((c) => {
          const s = stats.get(c)!;
          return s.armEnergy > s.legEnergy * 1.05 && s.armEnergy > 0.06;
        }) || null;
    }

    if (!walk2C && pool.length >= 2) {
      const extraLeg = pool
        .filter((c) => !used().has(c))
        .sort((a, b) => (stats.get(b)?.legEnergy || 0) - (stats.get(a)?.legEnergy || 0));
      const cand = extraLeg.find((c) => (stats.get(c)?.legEnergy || 0) > 0.1);
      if (cand) walk2C = cand;
    }

    if (!waitC && pool.length >= 2) {
      const calmSorted = pool
        .filter((c) => !used().has(c))
        .sort((a, b) => {
          const sa = stats.get(a)!;
          const sb = stats.get(b)!;
          return sa.legEnergy * 2 + sa.armEnergy - (sb.legEnergy * 2 + sb.armEnergy);
        });
      waitC = calmSorted[0] || null;
    }

    if (!pickC && pool.length >= 2) {
      pickC = pool.find((c) => !used().has(c)) || null;
    }

    clipRoles = {
      walk1: walk1C?.name || null,
      walk2: walk2C?.name || null,
      pick: pickC?.name || null,
      wait: waitC?.name || null,
    };

    if (walk1C) {
      walkAction1 = mixer.clipAction(walk1C);
      walkAction1.reset().play();
      walkAction1.setEffectiveTimeScale(1.0);
      walk1Speed = getClipWalkSpeed(walk1C);
    }
    if (walk2C && walk2C !== walk1C) {
      walkAction2 = mixer.clipAction(walk2C);
      walkAction2.reset().play();
      walkAction2.setEffectiveTimeScale(1.0);
      walkAction2.setEffectiveWeight(0);
      walkAction2.paused = true;
      walk2Speed = getClipWalkSpeed(walk2C);
    } else {
      walk2Speed = walk1Speed;
    }
    if (waitC) {
      idleAction = mixer.clipAction(waitC);
      idleAction.reset().play();
      idleAction.setEffectiveWeight(1);
    }

    if (walkAction1 && idleAction) clipMode = walkAction2 ? 'full' : 'dual';
    else if (walkAction1) clipMode = walkAction2 ? 'walk2_only' : 'walk_only';
    else if (idleAction) clipMode = 'idle_only';

    if (walkAction1) {
      walkAction1.setEffectiveWeight(idleAction ? 0 : 1);
      if (!idleAction) walkAction1.paused = true;
    }

    if (pickC && pickC !== walk1C && pickC !== walk2C && pickC !== waitC) {
      pickAction = mixer.clipAction(pickC);
      pickAction.setLoop(THREE.LoopOnce, 1);
      pickAction.clampWhenFinished = true;
      pickAction.play();
      pickAction.setEffectiveWeight(0);
      pickAction.paused = true;
      detectedPickupDur = THREE.MathUtils.clamp(pickC.duration || 1.2, 0.65, 3.5);
    }
  }

  let cycle = Math.random();
  let idleClock = Math.random() * 12;
  const waitPhase = Math.random() * 6.28;
  let walkWeight = 0;
  let walk1Weight = 0;
  let walk2Weight = 0;
  let pickWeight = 0;
  let waitBlendWeight = 0;
  let wasPickup = false;
  let wasCashierWork = false;

  const walkCount = (walkAction1 ? 1 : 0) + (walkAction2 ? 1 : 0);
  const modeLabel = useBoneGait
    ? 'Worker Built-in Gait'
    : isCustomGLB && walkCount === 2
      ? `2 Walks${pickAction ? ' + Pick' : ''}${idleAction ? ' + Wait' : ' + AutoWait'}`
      : clipMode === 'dual'
        ? pickAction
          ? 'Walk + Pick + Wait'
          : 'Walk + Wait'
        : clipMode === 'walk_only'
          ? pickAction
            ? 'Walk + Pick + AutoWait'
            : 'Walk + AutoWait'
          : clipMode === 'idle_only'
            ? 'Wait Clip'
            : isCustomGLB && boneRig
              ? 'Auto-Rigged (2 Walks + Wait)'
              : isCustomGLB
                ? 'GLB Static'
                : 'Default 3D';

  return {
    modeLabel,
    clipRoles,
    hasTwoWalks: Boolean(walkAction2),
    usingBoneGait: useBoneGait,
    handR: boneRig?.handR || null,
    foreArmR: boneRig?.foreArmR?.bone || null,
    getMoveSpeed(walkStyle = 0) {
      if (!isCustomGLB || useBoneGait) return walk1Speed;
      const activeWalk = walkStyle === 1 && walkAction2 ? walkAction2 : walkAction1;
      if (!activeWalk) return walk1Speed;
      const profile = clipMeta?.walkStepProfile?.[activeWalk.getClip().name];
      if (profile && profile.length > 0) {
        const dur = Math.max(activeWalk.getClip().duration || 1, 0.01);
        const u = (((activeWalk.time % dur) + dur) % dur) / dur;
        const idx = Math.min(profile.length - 1, Math.floor(u * profile.length));
        return profile[idx];
      }
      return walkStyle === 1 && walkAction2 ? walk2Speed : walk1Speed;
    },
    getPickupDuration() {
      return detectedPickupDur;
    },
    update(dt, stateName, moveSpeed = 0, hasHeldItem = false, walkStyle = 0) {
      const safeDt = Math.min(Math.max(dt || 0, 0), 0.1);
      const isWalking = stateName === 'walk' && moveSpeed > 0.1;
      const isPickup = stateName === 'pickup';
      const isCashierWork = stateName === 'cashier_work';
      const isInspect = stateName === 'inspect';
      const isCounterWait = stateName === 'counter_wait' || stateName === 'idle' || isInspect;

      walkWeight = THREE.MathUtils.damp(walkWeight, isWalking ? 1 : 0, 12, safeDt);
      pickWeight = THREE.MathUtils.damp(
        pickWeight,
        isPickup || (isCashierWork && Boolean(pickAction)) ? 1 : 0,
        14,
        safeDt
      );
      idleClock += safeDt;

      if (isCustomGLB && useBoneGait && boneRig) {
        if (isWalking || walkWeight > 0.04) {
          const cyclesPerSec = (Math.max(0.9, moveSpeed) / 1.34) * Math.max(0.55, walkWeight);
          cycle = (cycle + safeDt * cyclesPerSec) % 1;
        }
        const g = evalHumanGait(cycle);
        const wp = evalCounterWaitPose(idleClock, waitPhase, Boolean(hasHeldItem), isInspect);
        const w = walkWeight;
        const iw = 1 - w;

        applyBonePose(boneRig.thighL, g.thighL * w + wp.thighL * iw);
        applyBonePose(boneRig.thighR, g.thighR * w + wp.thighR * iw);
        applyBonePose(boneRig.shinL, -(g.kneeL * w + wp.kneeL * iw));
        applyBonePose(boneRig.shinR, -(g.kneeR * w + wp.kneeR * iw));

        const dropL = boneRig.armL ? boneRig.armL.dropRestAngle : 0;
        const dropR = boneRig.armR ? boneRig.armR.dropRestAngle : 0;

        if (hasHeldItem === 'box') {
          applyBonePose(boneRig.armL, 0.74, dropL);
          applyBonePose(boneRig.foreArmL, 0.78);
          applyBonePose(boneRig.armR, 0.74, dropR);
          applyBonePose(boneRig.foreArmR, 0.78);
        } else if (isPickup) {
          applyBonePose(boneRig.armL, g.armL * w + wp.armL * iw, dropL);
          applyBonePose(boneRig.foreArmL, wp.elbowL * iw + g.elbowL * w);
          applyBonePose(boneRig.armR, 1.15, dropR);
          applyBonePose(boneRig.foreArmR, 0.25);
        } else if (hasHeldItem) {
          applyBonePose(boneRig.armL, g.armL * w + wp.armL * iw, dropL);
          applyBonePose(boneRig.foreArmL, wp.elbowL * iw + g.elbowL * w);
          applyBonePose(boneRig.armR, 0.34 * w + wp.armR * iw + g.armR * 0.14 * w, dropR);
          applyBonePose(boneRig.foreArmR, 0.58 * w + wp.elbowR * iw);
        } else {
          applyBonePose(boneRig.armL, g.armL * w + wp.armL * iw, dropL);
          applyBonePose(boneRig.foreArmL, wp.elbowL * iw + g.elbowL * w);
          applyBonePose(boneRig.armR, g.armR * w + wp.armR * iw, dropR);
          applyBonePose(boneRig.foreArmR, wp.elbowR * iw + g.elbowR * w);
        }

        if (boneRig.hips) {
          applyBonePose(
            boneRig.hips,
            0,
            0,
            g.pelvisYaw * w + wp.pelvisYaw * iw,
            0,
            g.hipRoll * w + wp.hipRoll * iw
          );
          boneRig.hips.bone.position.x =
            boneRig.hipsRestX + (g.hipX * w + wp.hipX * iw) / (boneRig.hipsScaleY || 1);
          boneRig.hips.bone.position.y =
            boneRig.hipsRestY + (g.hipY * w + wp.hipY * iw) / (boneRig.hipsScaleY || 1);
        }
        applyBonePose(
          boneRig.spine,
          0,
          0,
          g.spineYaw * w + wp.spineYaw * iw,
          g.torsoLean * w + wp.spineLean * iw + 0.18 * pickWeight
        );
        applyBonePose(
          boneRig.head,
          0,
          0,
          -g.spineYaw * 0.5 * w + wp.headYaw * iw,
          wp.headPitch * iw
        );
        return;
      }

      if (isCustomGLB) {
        const useWalk2 = isWalking && walkStyle === 1 && Boolean(walkAction2);
        const wantW1 = isWalking && !useWalk2 && Boolean(walkAction1);
        const wantW2 = useWalk2;
        walk1Weight = THREE.MathUtils.damp(walk1Weight, wantW1 ? 1 : 0, 10, safeDt);
        walk2Weight = THREE.MathUtils.damp(walk2Weight, wantW2 ? 1 : 0, 10, safeDt);

        const needProcWait = Boolean(
          !idleAction && boneRig && ((isCounterWait && !isPickup && !isCashierWork) || (isPickup && !pickAction))
        );
        waitBlendWeight = THREE.MathUtils.damp(waitBlendWeight, needProcWait ? 1 : 0, 8.5, safeDt);

        if (mixer) {
          const wantPick = Boolean(pickAction) && (isPickup || isCashierWork);
          if (pickAction) {
            if ((isPickup && !wasPickup) || (isCashierWork && !wasCashierWork)) {
              pickAction.reset().play();
              pickAction.paused = false;
              pickAction.setEffectiveTimeScale(1.0);
            }
            if (!wantPick && pickWeight < 0.01) pickAction.paused = true;
            pickAction.setEffectiveWeight(wantPick || pickWeight > 0.01 ? pickWeight : 0);
          }

          const pW = pickAction ? (wantPick || pickWeight > 0.01 ? pickWeight : 0) : 0;
          const baseWeight = Math.max(0, 1 - pW);

          if (walkAction1) {
            walkAction1.paused = walk1Weight < 0.005;
            walkAction1.setEffectiveTimeScale(1.0);
            walkAction1.setEffectiveWeight(walk1Weight * baseWeight);
          }
          if (walkAction2) {
            walkAction2.paused = walk2Weight < 0.005;
            walkAction2.setEffectiveTimeScale(1.0);
            walkAction2.setEffectiveWeight(walk2Weight * baseWeight);
          }
          if (idleAction) {
            idleAction.paused = false;
            idleAction.setEffectiveTimeScale(1.0);
            const nonWalk = Math.max(0, 1 - Math.min(1, walk1Weight + walk2Weight));
            idleAction.setEffectiveWeight(nonWalk * baseWeight);
          }

          mixer.update(safeDt);
        }

        if (waitBlendWeight > 0.002 && boneRig) {
          const wp = evalCounterWaitPose(idleClock, waitPhase, Boolean(hasHeldItem), isInspect);
          const wb = waitBlendWeight;
          const dropL = boneRig.armL ? boneRig.armL.dropRestAngle : 0;
          const dropR = boneRig.armR ? boneRig.armR.dropRestAngle : 0;
          const pickupReach = isPickup && !pickAction;

          blendBonePose(boneRig.thighL, wb, wp.thighL);
          blendBonePose(boneRig.thighR, wb, wp.thighR);
          blendBonePose(boneRig.shinL, wb, -wp.kneeL);
          blendBonePose(boneRig.shinR, wb, -wp.kneeR);
          blendBonePose(boneRig.armL, wb, wp.armL, dropL);
          blendBonePose(boneRig.foreArmL, wb, wp.elbowL);
          blendBonePose(boneRig.armR, wb, pickupReach ? 1.08 : wp.armR, dropR);
          blendBonePose(boneRig.foreArmR, wb, pickupReach ? 0.28 : wp.elbowR);
          if (boneRig.hips) {
            blendBonePose(boneRig.hips, wb, 0, 0, wp.pelvisYaw, 0, wp.hipRoll);
            const wInv = 1 - wb;
            boneRig.hips.bone.position.x =
              boneRig.hips.bone.position.x * wInv +
              (boneRig.hipsRestX + wp.hipX / (boneRig.hipsScaleY || 1)) * wb;
            boneRig.hips.bone.position.y =
              boneRig.hips.bone.position.y * wInv +
              (boneRig.hipsRestY + wp.hipY / (boneRig.hipsScaleY || 1)) * wb;
          }
          blendBonePose(boneRig.spine, wb, 0, 0, wp.spineYaw, wp.spineLean + (pickupReach ? 0.14 : 0));
          blendBonePose(boneRig.head, wb, 0, 0, wp.headYaw, wp.headPitch);
        }

        wasPickup = isPickup;
        wasCashierWork = isCashierWork;
        if (!mixer && !boneRig) {
          animPivot.position.set(0, Math.sin(idleClock * 1.9 + waitPhase) * 0.006, 0);
          animPivot.rotation.set(0, isCounterWait ? Math.sin(idleClock * 0.55 + waitPhase) * 0.08 : 0, 0);
        } else {
          animPivot.position.set(0, 0, 0);
          animPivot.rotation.set(0, 0, 0);
        }
        return;
      }

      if (procParts) {
        if (isWalking || walkWeight > 0.04) {
          const cyclesPerSec = (Math.max(0.9, moveSpeed) / 1.34) * Math.max(0.55, walkWeight);
          cycle = (cycle + safeDt * cyclesPerSec) % 1;
        }
        const g = evalHumanGait(cycle);
        const wp = evalCounterWaitPose(idleClock, waitPhase, Boolean(hasHeldItem), isInspect);
        const w = walkWeight;
        const iw = 1 - w;

        procParts.legL.rotation.x = -(g.thighL * w + wp.thighL * iw);
        procParts.legR.rotation.x = -(g.thighR * w + wp.thighR * iw);
        procParts.kneeL.rotation.x = g.kneeL * w + wp.kneeL * iw;
        procParts.kneeR.rotation.x = g.kneeR * w + wp.kneeR * iw;

        procParts.armL.rotation.x = -(g.armL * w + wp.armL * iw) + (isCashierWork ? -0.45 : 0);
        procParts.armL.rotation.z = -0.05;
        procParts.elbowL.rotation.x = -(g.elbowL * w + wp.elbowL * iw) - (isCashierWork ? 0.45 : 0);

        if (hasHeldItem === 'box') {
          procParts.armL.rotation.x = -0.74;
          procParts.armL.rotation.z = 0.08;
          procParts.elbowL.rotation.x = -0.78;
          procParts.armR.rotation.x = -0.74;
          procParts.armR.rotation.z = -0.08;
          procParts.elbowR.rotation.x = -0.78;
        } else if (isCashierWork) {
          procParts.armR.rotation.x = -0.78 + Math.sin(idleClock * 8.2) * 0.24;
          procParts.elbowR.rotation.x = -0.65 + Math.cos(idleClock * 8.2) * 0.2;
          procParts.armR.rotation.z = 0.05;
        } else if (isPickup) {
          procParts.armR.rotation.x = -1.18;
          procParts.elbowR.rotation.x = -0.25;
          procParts.armR.rotation.z = 0.05;
        } else if (hasHeldItem) {
          procParts.armR.rotation.x = -(0.34 * w + wp.armR * iw + g.armR * 0.14 * w);
          procParts.elbowR.rotation.x = -(0.58 * w + wp.elbowR * iw);
          procParts.armR.rotation.z = 0.04;
        } else {
          procParts.armR.rotation.x = -(g.armR * w + wp.armR * iw);
          procParts.elbowR.rotation.x = -(g.elbowR * w + wp.elbowR * iw);
          procParts.armR.rotation.z = 0.05;
        }

        procParts.animPivot.position.y = g.hipY * w + wp.hipY * iw;
        procParts.animPivot.position.x = g.hipX * w + wp.hipX * iw;
        procParts.animPivot.rotation.z = g.hipRoll * w + wp.hipRoll * iw;
        procParts.animPivot.rotation.y = g.pelvisYaw * w + wp.pelvisYaw * iw;
        procParts.torso.rotation.y =
          g.spineYaw * w + wp.spineYaw * iw + (isCashierWork ? Math.sin(idleClock * 3.5) * 0.08 : 0);
        procParts.torso.rotation.x = g.torsoLean * w + wp.spineLean * iw + 0.15 * pickWeight;
        procParts.headPivot.rotation.y = -g.spineYaw * 0.5 * w + wp.headYaw * iw;
        procParts.headPivot.rotation.x = wp.headPitch * iw;
      }
    },
    dispose() {
      if (mixer) {
        mixer.stopAllAction();
        mixer.uncacheRoot(animPivot);
      }
    },
  };
}

export function createProceduralCharacterRig(
  cfg: CharacterSlot,
  mats: SharedMaterials
): CharacterInstance {
  const root = new THREE.Group();
  const animPivot = new THREE.Group();
  root.add(animPivot);

  const pantsMat = new THREE.MeshStandardMaterial({ color: 0x1e293b, roughness: 0.85 });
  const shoeMat = new THREE.MeshStandardMaterial({ color: 0x0f172a, roughness: 0.65 });
  const shirtMat = new THREE.MeshStandardMaterial({ color: cfg.shirt, roughness: 0.68 });
  const skinMat = new THREE.MeshStandardMaterial({ color: cfg.skin, roughness: 0.62 });
  const hairMat = new THREE.MeshStandardMaterial({ color: 0x18181b, roughness: 0.88 });

  const shadowDisc = new THREE.Mesh(
    new THREE.PlaneGeometry(0.75, 0.75),
    new THREE.MeshBasicMaterial({ map: mats.contactShadowTex, transparent: true, depthWrite: false })
  );
  shadowDisc.rotation.x = -Math.PI / 2;
  shadowDisc.position.y = 0.014;
  root.add(shadowDisc);

  const thighGeo = new THREE.BoxGeometry(0.145, 0.42, 0.155);
  thighGeo.translate(0, -0.21, 0);
  const shinGeo = new THREE.BoxGeometry(0.125, 0.4, 0.135);
  shinGeo.translate(0, -0.2, 0);
  const shoeGeo = new THREE.BoxGeometry(0.135, 0.08, 0.22);

  const legL = new THREE.Group();
  legL.position.set(-0.11, 0.84, 0);
  const thighL = new THREE.Mesh(thighGeo, pantsMat);
  thighL.castShadow = true;
  const kneeL = new THREE.Group();
  kneeL.position.set(0, -0.41, 0);
  const shinL = new THREE.Mesh(shinGeo, pantsMat);
  shinL.castShadow = true;
  const shoeL = new THREE.Mesh(shoeGeo, shoeMat);
  shoeL.position.set(0, -0.4, 0.04);
  kneeL.add(shinL, shoeL);
  legL.add(thighL, kneeL);

  const legR = new THREE.Group();
  legR.position.set(0.11, 0.84, 0);
  const thighR = new THREE.Mesh(thighGeo, pantsMat);
  thighR.castShadow = true;
  const kneeR = new THREE.Group();
  kneeR.position.set(0, -0.41, 0);
  const shinR = new THREE.Mesh(shinGeo, pantsMat);
  shinR.castShadow = true;
  const shoeR = new THREE.Mesh(shoeGeo, shoeMat);
  shoeR.position.set(0, -0.4, 0.04);
  kneeR.add(shinR, shoeR);
  legR.add(thighR, kneeR);

  const torso = new THREE.Group();
  torso.position.set(0, 0.86, 0);
  const chestMesh = new THREE.Mesh(new THREE.BoxGeometry(0.42, 0.56, 0.23), shirtMat);
  chestMesh.position.set(0, 0.28, 0);
  chestMesh.castShadow = true;
  torso.add(chestMesh);

  if (cfg.id === 'char_cashier') {
    const badge = new THREE.Mesh(new THREE.BoxGeometry(0.14, 0.06, 0.02), mats.trimGold);
    badge.position.set(0.11, 0.4, 0.12);
    torso.add(badge);
  } else if (cfg.id === 'char_worker') {
    const vestMat = new THREE.MeshStandardMaterial({ color: 0xfacc15, roughness: 0.48 });
    const vestF = new THREE.Mesh(new THREE.BoxGeometry(0.43, 0.08, 0.242), vestMat);
    vestF.position.set(0, 0.24, 0);
    const vestStrapL = new THREE.Mesh(new THREE.BoxGeometry(0.08, 0.565, 0.242), vestMat);
    vestStrapL.position.set(-0.12, 0.28, 0);
    const vestStrapR = new THREE.Mesh(new THREE.BoxGeometry(0.08, 0.565, 0.242), vestMat);
    vestStrapR.position.set(0.12, 0.28, 0);
    torso.add(vestF, vestStrapL, vestStrapR);
  }

  const headPivot = new THREE.Group();
  headPivot.position.set(0, 0.62, 0);
  const head = new THREE.Mesh(new THREE.SphereGeometry(0.142, 12, 10), skinMat);
  head.position.set(0, 0.08, 0);
  const hair = new THREE.Mesh(
    new THREE.SphereGeometry(0.148, 10, 8, 0, Math.PI * 2, 0, Math.PI * 0.58),
    hairMat
  );
  hair.position.set(0, 0.1, -0.01);
  headPivot.add(head, hair);
  if (cfg.id === 'char_worker') {
    const cap = new THREE.Mesh(
      new THREE.SphereGeometry(0.156, 12, 8, 0, Math.PI * 2, 0, Math.PI * 0.52),
      mats.rackOrange
    );
    cap.position.set(0, 0.12, 0);
    const brim = new THREE.Mesh(new THREE.BoxGeometry(0.2, 0.024, 0.12), mats.rackOrange);
    brim.position.set(0, 0.14, 0.13);
    headPivot.add(cap, brim);
  }
  torso.add(headPivot);

  const upperArmGeo = new THREE.BoxGeometry(0.115, 0.28, 0.115);
  upperArmGeo.translate(0, -0.14, 0);
  const foreArmGeo = new THREE.BoxGeometry(0.1, 0.26, 0.1);
  foreArmGeo.translate(0, -0.13, 0);
  const handGeo = new THREE.BoxGeometry(0.085, 0.085, 0.095);

  const armL = new THREE.Group();
  armL.position.set(-0.275, 0.51, 0);
  const uArmL = new THREE.Mesh(upperArmGeo, shirtMat);
  const elbowL = new THREE.Group();
  elbowL.position.set(0, -0.26, 0);
  const fArmL = new THREE.Mesh(foreArmGeo, skinMat);
  const handLMesh = new THREE.Mesh(handGeo, skinMat);
  handLMesh.position.set(0, -0.27, 0.015);
  elbowL.add(fArmL, handLMesh);
  armL.add(uArmL, elbowL);
  torso.add(armL);

  const armR = new THREE.Group();
  armR.position.set(0.275, 0.51, 0);
  const uArmR = new THREE.Mesh(upperArmGeo, shirtMat);
  const elbowR = new THREE.Group();
  elbowR.position.set(0, -0.26, 0);
  const fArmR = new THREE.Mesh(foreArmGeo, skinMat);
  const handRMesh = new THREE.Mesh(handGeo, skinMat);
  handRMesh.position.set(0, -0.27, 0.015);
  const handHoldAnchor = new THREE.Group();
  handHoldAnchor.position.set(0, -0.27, 0.028);
  elbowR.add(fArmR, handRMesh, handHoldAnchor);
  armR.add(uArmR, elbowR);
  torso.add(armR);

  const boxCarryAnchor = new THREE.Group();
  boxCarryAnchor.position.set(0, 0.14, 0.34);
  torso.add(boxCarryAnchor);

  animPivot.add(legL, legR, torso);

  const procParts: ProcParts = {
    animPivot,
    torso,
    headPivot,
    legL,
    legR,
    kneeL,
    kneeR,
    armL,
    armR,
    elbowL,
    elbowR,
  };
  const animator = createCharacterAnimator(root, animPivot, [], false, procParts);
  return { root, animPivot, handHoldAnchor, boxCarryAnchor, isCustomGLB: false, animator };
}

const _holdBox = new THREE.Box3();
const _holdSize = new THREE.Vector3();
const _holdCenter = new THREE.Vector3();

export function attachHeldObject(
  anchor: THREE.Object3D | null,
  obj: THREE.Object3D | null,
  targetSize = 0.21,
  gripMode: 'palm' | 'handle' = 'palm'
): THREE.Object3D | null {
  if (!anchor || !obj) return null;
  while (anchor.children.length > 0) anchor.remove(anchor.children[0]);
  obj.position.set(0, 0, 0);
  obj.rotation.set(0, 0, 0);
  obj.scale.set(1, 1, 1);
  obj.updateMatrixWorld(true);

  _holdBox.setFromObject(obj);
  _holdBox.getSize(_holdSize);
  const maxDim = Math.max(_holdSize.x, _holdSize.y, _holdSize.z, 0.001);
  const s = targetSize / maxDim;
  obj.scale.setScalar(s);
  obj.updateMatrixWorld(true);

  _holdBox.setFromObject(obj);
  _holdBox.getCenter(_holdCenter);

  if (gripMode === 'handle') {
    obj.position.set(-_holdCenter.x, -_holdBox.max.y + 0.015, -_holdCenter.z);
  } else {
    obj.position.set(-_holdCenter.x, -_holdCenter.y, -_holdCenter.z);
  }
  anchor.add(obj);
  return obj;
}

export function findStaticRightHandPos(cloned: THREE.Object3D): THREE.Vector3 {
  cloned.updateMatrixWorld(true);
  const _sv = new THREE.Vector3();
  let best: THREE.Vector3 | null = null;
  let bestScore = -Infinity;
  cloned.traverse((o) => {
    const m = o as THREE.Mesh;
    if (m.isMesh && m.geometry?.attributes?.position) {
      const p = m.geometry.attributes.position;
      const step = Math.max(1, Math.floor(p.count / 900));
      for (let i = 0; i < p.count; i += step) {
        _sv.set(p.getX(i), p.getY(i), p.getZ(i)).applyMatrix4(o.matrixWorld);
        if (_sv.x < -0.15 && _sv.y > 0.65 && _sv.y < 1.12) {
          const score = -_sv.x + _sv.z * 0.4 - Math.abs(_sv.y - 0.86) * 0.5;
          if (score > bestScore) {
            bestScore = score;
            best = _sv.clone();
          }
        }
      }
    }
  });
  return best || new THREE.Vector3(-0.26, 0.85, 0.04);
}

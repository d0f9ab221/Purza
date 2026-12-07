import * as THREE from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { PARTS_BY_ID } from '../../data/catalog';
import type { CharacterSlot, ClipRoles } from '../../types/game';
import {
  autoRigStaticCharacter,
  createCharacterAnimator,
  findSkeletonBone,
  hasRealClipMotion,
  inspectGLBCharacter,
  type ClipMotionMeta,
  type GLBInspectInfo,
} from './characterAnimator';

export interface CustomCharGLBEntry {
  scene: THREE.Group;
  animations: THREE.AnimationClip[];
  animMode: string;
  inspect: GLBInspectInfo;
  clipMeta: ClipMotionMeta;
  autoRigged: boolean;
  clipRoles: ClipRoles;
}

export interface ParsedGLBResult {
  kind: 'truck' | 'character' | 'part';
  root: THREE.Group;
  charEntry?: CustomCharGLBEntry;
}

const gltfLoader = new GLTFLoader();

export function parseAndNormalizeGLBBuffer(
  modelId: string,
  arrayBuffer: ArrayBuffer,
  charCfg: CharacterSlot | null,
  workerUseBuiltinAnim: boolean,
  savedClipRoles?: ClipRoles
): Promise<ParsedGLBResult> {
  return new Promise((resolve, reject) => {
    gltfLoader.parse(
      arrayBuffer,
      '',
      (gltf) => {
        const root = gltf.scene;
        const box = new THREE.Box3().setFromObject(root);
        const size = box.getSize(new THREE.Vector3());

        if (modelId === 'delivery_truck') {
          const maxDim = Math.max(size.x, size.y, size.z, 0.01);
          root.scale.setScalar(4.2 / maxDim);
          root.updateMatrixWorld(true);
          const scaledBox = new THREE.Box3().setFromObject(root);
          const center = scaledBox.getCenter(new THREE.Vector3());
          root.position.set(-center.x, -scaledBox.min.y, -center.z);
          resolve({ kind: 'truck', root });
          return;
        }

        if (charCfg) {
          root.updateMatrixWorld(true);
          const preSizeBox = new THREE.Box3().setFromObject(root);
          const preSize = preSizeBox.getSize(new THREE.Vector3());
          const targetH = 1.72;
          const h = Math.max(preSize.y, 0.05);
          root.scale.setScalar(targetH / h);
          root.updateMatrixWorld(true);

          const uuidMap = new Map<string, THREE.Object3D>();
          const bones: THREE.Bone[] = [];
          let unnamedCount = 0;
          root.traverse((o) => {
            uuidMap.set(o.uuid, o);
            if (!o.name) o.name = `__glb_node_${unnamedCount++}`;
            if ((o as THREE.Bone).isBone) bones.push(o as THREE.Bone);
            const m = o as THREE.Mesh;
            if (m.isMesh) {
              m.castShadow = true;
              m.receiveShadow = true;
              if ((m as THREE.SkinnedMesh).isSkinnedMesh) m.frustumCulled = false;
            }
          });

          const clipMeta: ClipMotionMeta = { walkRootSpeed: {}, walkStepProfile: {} };
          const _wsTmp = new THREE.Vector3();
          const rawClips = (gltf.animations || []).map((clip) => {
            const clonedClip = clip.clone();
            clonedClip.tracks.forEach((track) => {
              const parsed = THREE.PropertyBinding.parseTrackName(track.name);
              if (parsed?.nodeName && uuidMap.has(parsed.nodeName)) {
                const targetObj = uuidMap.get(parsed.nodeName)!;
                const cleanNode = THREE.PropertyBinding.sanitizeNodeName(targetObj.name);
                const propStart = track.name.indexOf('.');
                if (propStart >= 0) track.name = cleanNode + track.name.slice(propStart);
              }
              if (
                parsed?.propertyName === 'position' &&
                /hips?|pelvis|root|armature|rigged/i.test(parsed.nodeName || '')
              ) {
                const v = track.values;
                const times = track.times;
                if (v.length >= 6 && times.length >= 2) {
                  const targetNode = parsed.nodeName
                    ? THREE.PropertyBinding.findNode(root, parsed.nodeName)
                    : null;
                  let worldZScale = root.scale.z;
                  if (targetNode && targetNode.parent) {
                    targetNode.parent.getWorldScale(_wsTmp);
                    worldZScale = Math.abs(_wsTmp.z || root.scale.z);
                  }
                  let minX = Infinity;
                  let maxX = -Infinity;
                  let minZ = Infinity;
                  let maxZ = -Infinity;
                  let maxAbsCoord = 0;
                  for (let i = 0; i < v.length; i += 3) {
                    if (v[i] < minX) minX = v[i];
                    if (v[i] > maxX) maxX = v[i];
                    if (v[i + 2] < minZ) minZ = v[i + 2];
                    if (v[i + 2] > maxZ) maxZ = v[i + 2];
                    maxAbsCoord = Math.max(
                      maxAbsCoord,
                      Math.abs(v[i]),
                      Math.abs(v[i + 1]),
                      Math.abs(v[i + 2])
                    );
                  }
                  // Some exporters (e.g. RenderPeople/Mixamo glTF) put cm-unit translation keyframes
                  // directly on the root node that carries scale=0.01 while parent scale is ~1.0.
                  const isScaledRootWrapper =
                    Boolean(targetNode) &&
                    !(targetNode as THREE.Bone).isBone &&
                    Math.abs(targetNode!.scale.z) > 0 &&
                    Math.abs(targetNode!.scale.z) < 0.1 &&
                    worldZScale > 0.2 &&
                    maxAbsCoord > 5;
                  const unitScale = isScaledRootWrapper
                    ? worldZScale * Math.abs(targetNode!.scale.z)
                    : worldZScale;
                  const spanX = (maxX - minX) * unitScale;
                  const spanZ = (maxZ - minZ) * unitScale;
                  const totalSpan = Math.hypot(spanX, spanZ);
                  if (totalSpan > 0.25) {
                    const dur = Math.max(clonedClip.duration || times[times.length - 1] || 1, 0.05);
                    clipMeta.walkRootSpeed[clonedClip.name] = totalSpan / dur;
                    const N = 24;
                    const profile = new Float32Array(N);
                    const samplePos = (tQuery: number): [number, number] => {
                      for (let k = 0; k < times.length - 1; k++) {
                        if (tQuery >= times[k] && tQuery <= times[k + 1]) {
                          const f = (tQuery - times[k]) / Math.max(times[k + 1] - times[k], 0.0001);
                          return [
                            v[k * 3] + (v[(k + 1) * 3] - v[k * 3]) * f,
                            v[k * 3 + 2] + (v[(k + 1) * 3 + 2] - v[k * 3 + 2]) * f,
                          ];
                        }
                      }
                      const last = (times.length - 1) * 3;
                      return [v[last], v[last + 2]];
                    };
                    for (let s = 0; s < N; s++) {
                      const tA = (s / N) * dur;
                      const tB = ((s + 1) / N) * dur;
                      const [ax, az] = samplePos(tA);
                      const [bx, bz] = samplePos(tB);
                      const stepDist = Math.hypot(bx - ax, bz - az) * unitScale;
                      profile[s] = THREE.MathUtils.clamp(stepDist / Math.max(tB - tA, 0.001), 0.2, 2.2);
                    }
                    clipMeta.walkStepProfile[clonedClip.name] = profile;

                    if (isScaledRootWrapper && targetNode) {
                      const baseX = targetNode.position.x;
                      const baseY = targetNode.position.y;
                      const baseZ = targetNode.position.z;
                      const y0 = v[1];
                      const selfYScale = Math.abs(targetNode.scale.y || targetNode.scale.z);
                      for (let i = 0; i < v.length; i += 3) {
                        v[i] = baseX;
                        v[i + 1] = baseY + (v[i + 1] - y0) * selfYScale;
                        v[i + 2] = baseZ;
                      }
                    } else {
                      const x0 = v[0];
                      const z0 = v[2];
                      for (let i = 0; i < v.length; i += 3) {
                        v[i] = x0;
                        v[i + 2] = z0;
                      }
                    }
                  }
                }
              }
            });
            return clonedClip;
          });

          const bL = findSkeletonBone(bones, [
            /(?:left|l)[_.\s:-]*(?:up.?leg|upper.?leg|thigh|hip|arm)/i,
            /(?:up.?leg|upper.?leg|thigh|arm)[_.\s:-]*(?:l|left)\b/i,
          ]);
          const bR = findSkeletonBone(bones, [
            /(?:right|r)[_.\s:-]*(?:up.?leg|upper.?leg|thigh|hip|arm)/i,
            /(?:up.?leg|upper.?leg|thigh|arm)[_.\s:-]*(?:r|right)\b/i,
          ]);
          if (bL && bR) {
            const pL = bL.getWorldPosition(new THREE.Vector3());
            const pR = bR.getWorldPosition(new THREE.Vector3());
            if (pL.x - pR.x < -0.05) {
              root.rotation.y += Math.PI;
              root.updateMatrixWorld(true);
            }
          } else {
            const preBox = new THREE.Box3().setFromObject(root);
            const yMin = preBox.min.y;
            let footZ = 0;
            let footN = 0;
            let ankleZ = 0;
            let ankleN = 0;
            const _fv = new THREE.Vector3();
            root.traverse((o) => {
              const m = o as THREE.Mesh;
              if (m.isMesh && m.geometry?.attributes?.position) {
                const p = m.geometry.attributes.position;
                const step = Math.max(1, Math.floor(p.count / 600));
                for (let idx = 0; idx < p.count; idx += step) {
                  _fv.set(p.getX(idx), p.getY(idx), p.getZ(idx)).applyMatrix4(o.matrixWorld);
                  const ry = _fv.y - yMin;
                  if (ry < 0.14) {
                    footZ += _fv.z;
                    footN++;
                  } else if (ry > 0.18 && ry < 0.36) {
                    ankleZ += _fv.z;
                    ankleN++;
                  }
                }
              }
            });
            if (footN > 6 && ankleN > 6 && footZ / footN - ankleZ / ankleN < -0.025) {
              root.rotation.y += Math.PI;
              root.updateMatrixWorld(true);
            }
          }

          const scaledBox = new THREE.Box3().setFromObject(root);
          const center = scaledBox.getCenter(new THREE.Vector3());
          root.position.set(-center.x, -scaledBox.min.y, -center.z);
          const wrapper = new THREE.Group();
          wrapper.add(root);

          let finalWrapper = wrapper;
          let inspect = inspectGLBCharacter(finalWrapper, rawClips);
          let autoRigged = false;
          if ((modelId === 'char_worker' || charCfg.role === 'Customer') && inspect.boneCount === 0) {
            finalWrapper = autoRigStaticCharacter(wrapper);
            inspect = inspectGLBCharacter(finalWrapper, rawClips);
            autoRigged = true;
          }

          const validAnims = rawClips.filter(hasRealClipMotion);
          const useBuiltin = (modelId === 'char_worker' && workerUseBuiltinAnim) || autoRigged;
          const probeAnim = createCharacterAnimator(
            finalWrapper,
            finalWrapper,
            validAnims,
            true,
            null,
            clipMeta,
            useBuiltin,
            savedClipRoles || null
          );
          const animMode = `${probeAnim.modeLabel} (${inspect.boneCount} bones, ${validAnims.length} clips)`;
          const clipRoles = probeAnim.clipRoles;
          probeAnim.dispose();

          resolve({
            kind: 'character',
            root: finalWrapper,
            charEntry: {
              scene: finalWrapper,
              animations: validAnims,
              animMode,
              inspect,
              clipMeta,
              autoRigged,
              clipRoles,
            },
          });
          return;
        }

        const maxDim = Math.max(size.x, size.y, size.z, 0.01);
        const cfg = PARTS_BY_ID[modelId]?.glb || { scale: 1, rotY: 0 };
        root.scale.setScalar((0.34 / maxDim) * (cfg.scale || 1));
        root.rotation.y = cfg.rotY || 0;
        root.updateMatrixWorld(true);
        const scaledBox = new THREE.Box3().setFromObject(root);
        const center = scaledBox.getCenter(new THREE.Vector3());
        root.position.set(-center.x, -scaledBox.min.y, -center.z);
        const wrapper = new THREE.Group();
        wrapper.add(root);
        resolve({ kind: 'part', root: wrapper });
      },
      reject
    );
  });
}

export class ThumbnailStudio {
  private readonly width = 224;
  private readonly height = 144;
  private rt: THREE.WebGLRenderTarget;
  private scene: THREE.Scene;
  private cam: THREE.PerspectiveCamera;
  private pivot: THREE.Group;
  private canvas: HTMLCanvasElement;
  private ctx: CanvasRenderingContext2D;
  private pixelBuf: Uint8Array;
  private imgData: ImageData;

  constructor(environment: THREE.Texture | null) {
    this.rt = new THREE.WebGLRenderTarget(this.width, this.height, {
      type: THREE.UnsignedByteType,
      format: THREE.RGBAFormat,
    });
    this.rt.texture.colorSpace = THREE.SRGBColorSpace;

    this.scene = new THREE.Scene();
    this.scene.background = new THREE.Color(0xf1f5f9);
    this.scene.environment = environment;

    const hemi = new THREE.HemisphereLight(0xffffff, 0x94a3b8, 1.25);
    const key = new THREE.DirectionalLight(0xfff5e4, 2.0);
    key.position.set(2.5, 3.2, 2.8);
    const rim = new THREE.DirectionalLight(0xe0f2fe, 1.0);
    rim.position.set(-2.5, 1.5, -2.0);
    this.scene.add(hemi, key, rim);

    this.cam = new THREE.PerspectiveCamera(36, this.width / this.height, 0.05, 25);
    this.pivot = new THREE.Group();
    this.scene.add(this.pivot);

    this.canvas = document.createElement('canvas');
    this.canvas.width = this.width;
    this.canvas.height = this.height;
    this.ctx = this.canvas.getContext('2d')!;
    this.pixelBuf = new Uint8Array(this.width * this.height * 4);
    this.imgData = this.ctx.createImageData(this.width, this.height);
  }

  renderSnapshot(
    renderer: THREE.WebGLRenderer,
    model: THREE.Object3D,
    isChar: boolean,
    badgeText: string,
    hasCustomGLB: boolean
  ): string {
    while (this.pivot.children.length > 0) this.pivot.remove(this.pivot.children[0]);
    this.pivot.add(model);
    model.updateMatrixWorld(true);

    const box = new THREE.Box3().setFromObject(model);
    const size = box.getSize(new THREE.Vector3());
    const center = box.getCenter(new THREE.Vector3());
    model.position.sub(center);

    const maxDim = Math.max(size.x, size.y, size.z, 0.12);
    const fovRad = THREE.MathUtils.degToRad(this.cam.fov);
    const dist = (maxDim / 2 / Math.tan(fovRad / 2)) * (isChar ? 1.38 : 1.48);
    this.cam.position.set(
      isChar ? dist * 0.45 : dist * 0.78,
      isChar ? dist * 0.18 : dist * 0.54,
      dist * 0.94
    );
    this.cam.lookAt(0, 0, 0);

    const prevTarget = renderer.getRenderTarget();
    renderer.setRenderTarget(this.rt);
    renderer.clear();
    renderer.render(this.scene, this.cam);
    renderer.readRenderTargetPixels(this.rt, 0, 0, this.width, this.height, this.pixelBuf);
    renderer.setRenderTarget(prevTarget);

    const dst = this.imgData.data;
    const rowBytes = this.width * 4;
    for (let y = 0; y < this.height; y++) {
      const srcOff = (this.height - 1 - y) * rowBytes;
      const dstOff = y * rowBytes;
      for (let x = 0; x < rowBytes; x++) dst[dstOff + x] = this.pixelBuf[srcOff + x];
    }
    this.ctx.putImageData(this.imgData, 0, 0);

    this.ctx.fillStyle = 'rgba(15, 23, 42, 0.82)';
    this.ctx.fillRect(8, 8, 80, 20);
    this.ctx.fillStyle = '#fbbf24';
    this.ctx.font = '800 10px system-ui, sans-serif';
    this.ctx.fillText(badgeText, 14, 22);

    if (hasCustomGLB) {
      this.ctx.fillStyle = '#059669';
      this.ctx.fillRect(this.width - 44, 8, 36, 20);
      this.ctx.fillStyle = '#ffffff';
      this.ctx.fillText('GLB', this.width - 35, 22);
    }

    const url = this.canvas.toDataURL('image/png');
    this.pivot.remove(model);
    return url;
  }

  dispose(): void {
    this.rt.dispose();
  }
}

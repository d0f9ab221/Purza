import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';

export interface MergeStaticOptions {
  keepPredicate?: (mesh: THREE.Mesh) => boolean;
  castShadow?: boolean;
  receiveShadow?: boolean;
  frustumCulled?: boolean;
}

const _invRoot = new THREE.Matrix4();
const _relMatrix = new THREE.Matrix4();

function normalizeForMerge(
  source: THREE.BufferGeometry,
  mat: THREE.Material,
  relMatrix: THREE.Matrix4
): THREE.BufferGeometry | null {
  if (!source || !source.getAttribute('position')) return null;

  const g = source.index ? source.toNonIndexed() : source.clone();
  g.applyMatrix4(relMatrix);

  if (!g.getAttribute('normal')) {
    g.computeVertexNormals();
  }

  const posCount = g.getAttribute('position').count;
  const std = mat as THREE.MeshStandardMaterial;
  const needsUv = Boolean(
    std.map || std.normalMap || std.roughnessMap || std.metalnessMap || std.emissiveMap || std.aoMap
  );

  // Harmonize attributes so mergeGeometries never fails due to optional/extra attributes
  const attrs = Object.keys(g.attributes);
  for (const name of attrs) {
    if (name === 'position' || name === 'normal') continue;
    if (name === 'uv' && needsUv) continue;
    g.deleteAttribute(name);
  }

  if (needsUv && !g.getAttribute('uv')) {
    g.setAttribute('uv', new THREE.BufferAttribute(new Float32Array(posCount * 2), 2));
  }

  return g;
}

/**
 * Merges static non-skinned meshes inside `root` grouped by material UUID so each material renders
 * in a single WebGL draw call. Meshes matching `keepPredicate` stay untouched in local space.
 */
export function mergeStaticGroupByMaterial(
  root: THREE.Object3D,
  options: MergeStaticOptions = {}
): THREE.Object3D {
  root.updateMatrixWorld(true);
  _invRoot.copy(root.matrixWorld).invert();

  const buckets = new Map<string, { mat: THREE.Material; geos: THREE.BufferGeometry[] }>();
  const kept: THREE.Object3D[] = [];

  root.traverse((obj) => {
    const m = obj as THREE.Mesh;
    if (!m.isMesh || !m.visible) return;
    if ((m as THREE.SkinnedMesh).isSkinnedMesh) {
      kept.push(m);
      return;
    }
    if (Array.isArray(m.material)) {
      kept.push(m);
      return;
    }
    if (options.keepPredicate?.(m)) {
      _relMatrix.multiplyMatrices(_invRoot, m.matrixWorld);
      const cloneMesh = new THREE.Mesh(m.geometry.clone(), m.material);
      cloneMesh.name = m.name;
      cloneMesh.applyMatrix4(_relMatrix);
      cloneMesh.castShadow = options.castShadow ?? m.castShadow;
      cloneMesh.receiveShadow = options.receiveShadow ?? m.receiveShadow;
      cloneMesh.frustumCulled = options.frustumCulled ?? true;
      cloneMesh.geometry.computeBoundingBox();
      cloneMesh.geometry.computeBoundingSphere();
      kept.push(cloneMesh);
      return;
    }

    const mat = m.material;
    if (!mat || mat.visible === false) return;

    _relMatrix.multiplyMatrices(_invRoot, m.matrixWorld);
    const normGeo = normalizeForMerge(m.geometry, mat, _relMatrix);
    if (!normGeo) return;

    const bucket = buckets.get(mat.uuid);
    if (bucket) {
      bucket.geos.push(normGeo);
    } else {
      buckets.set(mat.uuid, { mat, geos: [normGeo] });
    }
  });

  if (buckets.size === 0 && kept.length === 0) {
    return root;
  }

  root.clear();

  for (const { mat, geos } of buckets.values()) {
    const mergedGeo = geos.length === 1 ? geos[0] : mergeGeometries(geos, false);
    if (geos.length > 1) {
      for (const g of geos) g.dispose();
    }
    if (!mergedGeo) continue;
    mergedGeo.computeBoundingBox();
    mergedGeo.computeBoundingSphere();

    const mesh = new THREE.Mesh(mergedGeo, mat);
    mesh.castShadow = options.castShadow ?? false;
    mesh.receiveShadow = options.receiveShadow ?? true;
    mesh.frustumCulled = options.frustumCulled ?? true;
    root.add(mesh);
  }

  for (const k of kept) {
    root.add(k);
  }

  return root;
}

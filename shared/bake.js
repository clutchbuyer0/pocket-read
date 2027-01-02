/* Bake people who never move (sideline players, gallery crowds) into a few combined meshes.
   Each posed person is many small meshes, and each mesh costs the graphics chip one drawing call.
   This freezes them in their current pose, converts everything to world space, and joins every part
   that uses the same material into one mesh: the same look, in a handful of drawing calls.
   Skinned bodies are posed on the CPU once, here. Call it after the people are posed and added to the scene. */
import * as THREE from '../vendor/three.bundle.js';

const mKey = m => [m.type, m.userData.bakeKey || '', m.color ? m.color.getHexString() : '', m.map ? m.map.uuid : '', m.normalMap ? m.normalMap.uuid : '',
  m.vertexColors, m.transparent, m.side, m.roughness, m.metalness, m.opacity, m.polygonOffset, m.depthWrite].join('|');

/* one mesh -> a plain (non-indexed-free) geometry in world space with the attributes we keep */
function worldGeo(o, keep){
  const src = o.geometry, n = src.attributes.position.count, pos = new Float32Array(n*3), nor = new Float32Array(n*3);
  const P = src.attributes.position, N = src.attributes.normal, v = new THREE.Vector3(), w = new THREE.Vector3(), nm = new THREE.Matrix3();
  if (o.isSkinnedMesh){
    const sk = o.skeleton; sk.update();
    const SI = src.attributes.skinIndex, SW = src.attributes.skinWeight, M = new THREE.Matrix4(), B = new THREE.Matrix4(), acc = new THREE.Matrix4();
    const bones = sk.bones.map((b, i) => new THREE.Matrix4().multiplyMatrices(b.matrixWorld, sk.boneInverses[i]));
    const toLocal = o.bindMatrixInverse, fromLocal = o.bindMatrix;
    for (let i=0;i<n;i++){
      acc.set(0,0,0,0, 0,0,0,0, 0,0,0,0, 0,0,0,0);
      for (let k=0;k<4;k++){ const wt = SW.getComponent(i, k); if (!wt) continue; const e = bones[SI.getComponent(i, k)].elements, a = acc.elements; for (let j=0;j<16;j++) a[j] += e[j]*wt; }
      /* skinned vertex = bindMatrixInverse * (sum w * bone) * bindMatrix * v, then the mesh's world matrix */
      M.multiplyMatrices(toLocal, acc).multiply(fromLocal); B.multiplyMatrices(o.matrixWorld, M);
      v.fromBufferAttribute(P, i).applyMatrix4(B); pos.set([v.x, v.y, v.z], i*3);
      if (N){ nm.getNormalMatrix(B); w.fromBufferAttribute(N, i).applyMatrix3(nm).normalize(); nor.set([w.x, w.y, w.z], i*3); }
    }
  } else {
    nm.getNormalMatrix(o.matrixWorld);
    for (let i=0;i<n;i++){ v.fromBufferAttribute(P, i).applyMatrix4(o.matrixWorld); pos.set([v.x, v.y, v.z], i*3);
      if (N){ w.fromBufferAttribute(N, i).applyMatrix3(nm).normalize(); nor.set([w.x, w.y, w.z], i*3); } }
  }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.BufferAttribute(pos, 3)); if (N) g.setAttribute('normal', new THREE.BufferAttribute(nor, 3));
  for (const k of keep){ const a = src.attributes[k]; if (a) g.setAttribute(k, a.clone()); }
  if (src.index) g.setIndex(src.index.clone());
  /* a mirrored world matrix flips triangle winding: swap two corners so faces still point out */
  if (o.matrixWorld.determinant() < 0){ const ix = g.index ? g.index.array : null; if (ix) for (let i=0;i<ix.length;i+=3){ const t = ix[i+1]; ix[i+1] = ix[i+2]; ix[i+2] = t; } }
  return g; }

function merge(geos){
  const names = Object.keys(geos[0].attributes).filter(k => geos.every(g => g.attributes[k]));
  let nv = 0, ni = 0; for (const g of geos){ nv += g.attributes.position.count; ni += g.index ? g.index.count : g.attributes.position.count; }
  const out = new THREE.BufferGeometry(), idx = new (nv > 65535 ? Uint32Array : Uint16Array)(ni);
  for (const k of names){ const it = geos[0].attributes[k].itemSize, arr = new Float32Array(nv*it); let o = 0; for (const g of geos){ arr.set(g.attributes[k].array, o); o += g.attributes[k].array.length; } out.setAttribute(k, new THREE.BufferAttribute(arr, it)); }
  let vo = 0, io = 0; for (const g of geos){ const c = g.attributes.position.count; if (g.index){ const a = g.index.array; for (let i=0;i<a.length;i++) idx[io++] = a[i] + vo; } else for (let i=0;i<c;i++) idx[io++] = i + vo; vo += c; }
  out.setIndex(new THREE.BufferAttribute(idx, 1)); out.computeBoundingSphere(); out.computeBoundingBox(); return out; }

/* roots: posed groups already in the scene. Returns a Group of merged meshes; the originals are hidden, not deleted. */
export function bakeStatic(roots, scene){
  for (const r of roots) r.updateMatrixWorld(true);
  const groups = new Map();
  for (const r of roots) r.traverseVisible(o => { if (!o.isMesh || !o.geometry || !o.geometry.attributes.position) return;
    const m = o.material; if (Array.isArray(m)) return; const k = mKey(m); let G = groups.get(k); if (!G) groups.set(k, G = {mat:m, geos:[], cast:false});
    G.geos.push(worldGeo(o, ['uv', 'color', 'surf'])); G.cast = G.cast || o.castShadow; });
  const out = new THREE.Group(); out.name = 'baked';
  for (const G of groups.values()){ const me = new THREE.Mesh(merge(G.geos), G.mat); me.castShadow = G.cast; me.receiveShadow = true; me.userData.cast = G.cast; out.add(me); G.geos.forEach(g => g.dispose()); }
  for (const r of roots) r.visible = false;
  scene.add(out); return out; }

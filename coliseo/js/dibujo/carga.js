// Trae modelos y texturas una sola vez.
import * as THREE from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { MeshoptDecoder } from 'three/addons/libs/meshopt_decoder.module.js';
import { ARMAS } from '../sim/mapas.js';

const RAIZ = new URL('../../assets2/', import.meta.url).href;
export const A = { modelos: {}, tex: {} };

export async function carga(avisa = () => {}) {
  await MeshoptDecoder.ready;
  // donde no se pueden servir .glb, vienen todos juntos en un json
  const juntos = window.CO_MODELOS && fetch(window.CO_MODELOS).then((r) => r.json());
  const gl = new GLTFLoader().setMeshoptDecoder(MeshoptDecoder), tl = new THREE.TextureLoader();
  const mods = ['gladiador', 'botas', 'short', 'barril', 'cajon', 'anfora', ...new Set(Object.values(ARMAS).map((a) => a.malla))];
  const texs = ['arena_diff', 'arena_nor', 'muro_diff', 'muro_nor', 'losa_diff', 'losa_nor', 'madera_diff', 'madera_nor', 'marmol_diff', 'marmol_nor', 'cielo_tarde', 'cielo_dia'];
  let n = 0; const total = mods.length + texs.length, listo = () => avisa(++n / total);
  const intenta = async (f, veces = 3) => { for (let k = 0; ; k++) try { return await f(); } catch (e) { if (k >= veces - 1) throw e; await new Promise((r) => setTimeout(r, 500 * (k + 1))); } };
  await Promise.all([
    ...mods.map(async (m) => { A.modelos[m] = await intenta(async () => { const j = juntos && (await juntos)[m]; return j ? gl.parseAsync(Uint8Array.from(atob(j), (c) => c.charCodeAt(0)).buffer, RAIZ) : gl.loadAsync(RAIZ + m + '.glb'); }); listo(); }),
    ...texs.map(async (t) => {
      const x = await intenta(() => tl.loadAsync(RAIZ + 'tex/' + t + '.webp'));
      if (t.startsWith('cielo')) x.mapping = THREE.EquirectangularReflectionMapping; else { x.wrapS = x.wrapT = THREE.RepeatWrapping; x.anisotropy = 8; }
      if (!t.endsWith('_nor')) x.colorSpace = THREE.SRGBColorSpace;
      A.tex[t] = x; listo();
    }),
  ]);
  return A;
}

// geometrías de un modelo, juntas en una y en metros, para poder repetirlas sin costo
export function aplana(gltf) {
  const r = []; gltf.scene.updateMatrixWorld(true);
  gltf.scene.traverse((o) => { if (o.isMesh) { const g = o.geometry.clone(); for (const k of Object.keys(g.attributes)) g.setAttribute(k, aFloat(g.attributes[k])); g.applyMatrix4(o.matrixWorld); r.push({ g, m: o.material }); } });
  return r;
}
function aFloat(a) {
  const n = a.itemSize, f = new Float32Array(a.count * n);
  const lee = ['getX', 'getY', 'getZ', 'getW'];
  for (let i = 0; i < a.count; i++) for (let k = 0; k < n; k++) f[i * n + k] = a[lee[k]](i);
  return new THREE.BufferAttribute(f, n);
}
// ruido barato para texturas dibujadas a mano
export function lienzo(w, h, pinta, repite) {
  const c = document.createElement('canvas'); c.width = w; c.height = h; pinta(c.getContext('2d'), w, h);
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 4;
  if (repite) { t.wrapS = t.wrapT = THREE.RepeatWrapping; t.repeat.set(...repite); }
  return t;
}

// El gladiador dibujado: la malla de 53 huesos sigue a los 11 cuerpos de la física, hueso por hueso.
import * as THREE from 'three';
import * as SkeletonUtils from 'three/addons/utils/SkeletonUtils.js';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { A, lienzo } from './carga.js';
import { REPOSO, S, ALTO } from '../sim/gladiador.js';
import { TIPOS_ARMA, ARMAS } from '../sim/mapas.js';
import { FL } from '../foto.js';

const v3 = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z), quat = () => new THREE.Quaternion();
const TAU = Math.PI * 2, ABAJO = v3(0, -1, 0);
// hueso -> [cuerpo, hueso siguiente (para saber hacia dónde apunta en la malla)]
const SIGUE = { pelvis: [0], spine_03: [1], head: [2], upperarm_l: [3, 'lowerarm_l'], lowerarm_l: [4, 'hand_l'], upperarm_r: [5, 'lowerarm_r'], lowerarm_r: [6, 'hand_r'], thigh_l: [7, 'calf_l'], calf_l: [8, 'foot_l'], thigh_r: [9, 'calf_r'], calf_r: [10, 'foot_r'] };
const EJE = ['getX', 'getY', 'getZ', 'getW'];
let molde = null;

function mideMolde() {
  const esc = A.modelos.gladiador.scene; esc.updateMatrixWorld(true);
  const h = {}; esc.traverse((o) => { if (o.isBone) h[o.name] = o; });
  let cuerpo = null; esc.traverse((o) => { if (o.isSkinnedMesh && (!cuerpo || o.geometry.attributes.position.count > cuerpo.geometry.attributes.position.count)) cuerpo = o; });
  const pw = {}, qw = {}, ql = {}; for (const k in h) { pw[k] = h[k].getWorldPosition(v3()); qw[k] = h[k].getWorldQuaternion(quat()); ql[k] = h[k].quaternion.clone(); }
  // vértices de cada hueso, para calzar la armadura a la medida del cuerpo
  const pts = {}, sk = cuerpo.geometry.attributes.skinIndex, sw = cuerpo.geometry.attributes.skinWeight, v = v3();
  for (let i = 0; i < sk.count; i++) { let m = 0; for (let k = 1; k < 4; k++) if (sw[EJE[k]](i) > sw[EJE[m]](i)) m = k; if (sw[EJE[m]](i) < 0.45) continue; const n = cuerpo.skeleton.bones[sk[EJE[m]](i)].name; cuerpo.getVertexPosition(i, v).applyMatrix4(cuerpo.matrixWorld); (pts[n] ||= []).push(v.clone()); }
  const centro = (n) => { const c = v3(); for (const p of pts[n]) c.add(p); return c.divideScalar(pts[n].length); };
  // giro del reposo de la física a la pose de la malla
  const giro = {}; for (const k in SIGUE) { const s = SIGUE[k][1]; giro[k] = s ? quat().setFromUnitVectors(ABAJO, pw[s].clone().sub(pw[k]).normalize()) : quat(); }
  const deCuerpo = {}; for (const k in SIGUE) deCuerpo[k] = giro[k].clone().invert().multiply(qw[k]);
  molde = { esc, pw, qw, ql, pts, centro, giro, deCuerpo };
  { const g = cuerpo.geometry, ix = g.index, tapa = new Set(), n = cuerpo.skeleton.bones.map((b) => b.name), oculto = /^(foot_|ball_|pelvis|spine_01|spine_02)/;
    for (let i = 0; i < sk.count; i++) { let w = 0; for (let k = 0; k < 4; k++) if (oculto.test(n[sk[EJE[k]](i)])) w += sw[EJE[k]](i); if (w > 0.6) tapa.add(i); }
    const q = []; for (let i = 0; i < ix.count; i += 3) { const a = ix.getX(i), b = ix.getX(i + 1), c = ix.getX(i + 2); if (!(tapa.has(a) && tapa.has(b) && tapa.has(c))) q.push(a, b, c); } g.setIndex(q); }
  molde.gear = hazArmadura();
}

// ---- armadura: toda junta en una malla de dos materiales, cada pieza atada a su hueso
const TELA = 0, METAL = 1;
function hazArmadura() {
  const { pw, pts, centro, giro } = molde, piezas = [[], []];
  const geo = (g, hueso, { p = v3(), e = [0, 0, 0], s = [1, 1, 1], q = null, col = 'bronce', mat = METAL, base = null } = {}) => {
    g = g.index ? g.toNonIndexed() : g; const m = new THREE.Matrix4().compose(p, q || quat().setFromEuler(new THREE.Euler(...e)), v3(...s));
    if (base) m.premultiply(base); g.applyMatrix4(m);
    piezas[mat].push({ g, hueso, col });
  };
  const M = (p, e = [0, 0, 0], q) => new THREE.Matrix4().compose(p, q || quat().setFromEuler(new THREE.Euler(...e)), v3(1, 1, 1));
  { // casco con cresta
    const b = M(v3(0, 1.594, 0.044), [-0.04, 0, 0]), h = 'head';
    geo(new THREE.SphereGeometry(0.117, 18, 12, 0, TAU, 0, Math.PI * 0.62), h, { base: b, p: v3(0, 0.014, -0.004), s: [0.97, 1.1, 1.14] });
    geo(new THREE.CylinderGeometry(0.112, 0.142, 0.1, 14, 1, true, Math.PI * 0.5, Math.PI), h, { base: b, p: v3(0, -0.046, -0.018) });
    geo(new THREE.TorusGeometry(0.118, 0.012, 6, 18, Math.PI), h, { base: b, p: v3(0, -0.002, 0.012), e: [Math.PI / 2 - 0.12, 0, 0], col: 'oro', s: [0.97, 1.12, 1] });
    for (const s of [-1, 1]) geo(new THREE.SphereGeometry(0.112, 10, 9, -0.45, 0.95, Math.PI * 0.42, Math.PI * 0.46), h, { base: b, p: v3(s * 0.006, -0.02, 0.009), e: [0, s * 0.52, 0], s: [0.97, 1.28, 1.14] });
    geo(new THREE.BoxGeometry(0.018, 0.07, 0.022), h, { base: b, p: v3(0, -0.028, 0.121), e: [0.14, 0, 0] });
    const n = 15, alto = 0.115; // la cresta: un abanico curvo con cuerpo
    for (let k = 0; k < n; k++) { const a = -0.62 + (k / (n - 1)) * 2.55, r = 0.13, l = alto * (0.72 + 0.4 * Math.sin((k / (n - 1)) * Math.PI)); geo(new THREE.BoxGeometry(0.034 - 0.006 * (k % 2), l, 0.034), h, { base: b, p: v3(0, 0.014 + Math.cos(a) * (r + l / 2), -0.006 - Math.sin(a) * (r + l / 2)), e: [-a, 0, 0], col: 'equipo', mat: TELA }); }
    geo(new THREE.TorusGeometry(0.128, 0.011, 5, 16, 2.5), h, { base: b, p: v3(0, 0.014, -0.006), e: [0, Math.PI / 2, 0], q: quat().setFromEuler(new THREE.Euler(0, Math.PI / 2, 0)).multiply(quat().setFromEuler(new THREE.Euler(0, 0, 0.96))), col: 'oro' });
  }
  { // coraza
    const h = 'spine_03', tp = [...(pts.spine_03 || []), ...(pts.spine_02 || [])].filter((p) => Math.abs(p.x) < 0.2 && p.y < 1.42);
    let x = 0, zF = -9, zB = 9, y0 = 9, y1 = -9; for (const p of tp) { x = Math.max(x, Math.abs(p.x)); zF = Math.max(zF, p.z); zB = Math.min(zB, p.z); y0 = Math.min(y0, p.y); y1 = Math.max(y1, p.y); }
    const mz = (zF + zB) / 2, rx = Math.min(0.215, x + 0.014), rz = (zF - zB) / 2 + 0.018, top = Math.min(1.395, y1), hh = 0.33, my = top - hh / 2, b = M(v3(0, my, mz));
    geo(new THREE.CylinderGeometry(rx * 1.0, rx * 0.84, hh, 24, 3, true), h, { base: b, s: [1, 1, rz / rx] });
    for (const s of [-1, 1]) geo(new THREE.SphereGeometry(0.09, 12, 8, 0, TAU, 0, Math.PI * 0.5), h, { base: b, p: v3(s * rx * 0.4, hh * 0.17, rz * 0.93), e: [Math.PI / 2, 0, -s * 0.42], s: [1.02, 0.16, 0.78] });
    geo(new THREE.TorusGeometry(rx * 0.86, 0.012, 5, 22), h, { base: b, p: v3(0, -hh * 0.49, 0), e: [Math.PI / 2, 0, 0], s: [1, rz / rx, 1], col: 'oro' });
    geo(new THREE.TorusGeometry(rx * 0.99, 0.012, 5, 22), h, { base: b, p: v3(0, hh * 0.49, 0), e: [Math.PI / 2, 0, 0], s: [1, rz / rx, 1], col: 'oro' });
    geo(new THREE.CylinderGeometry(0.036, 0.042, 0.02, 12), h, { base: b, p: v3(0, hh * 0.2, rz * 1.04), e: [Math.PI / 2, 0, 0], col: 'oro' });
    geo(new THREE.TorusGeometry(0.128, 0.03, 7, 18), h, { p: v3(0, 1.405, -0.012), e: [Math.PI / 2 + 0.22, 0, 0], s: [1.16, 0.86, 0.8], col: 'equipo', mat: TELA }); // pañuelo del equipo
    for (const y of [0, 1]) geo(new THREE.CylinderGeometry(rx * (0.83 - y * 0.02), rx * (0.82 - y * 0.02), 0.07, 18, 1, true), 'spine_01', { p: v3(0, top - hh - 0.02 - y * 0.055, mz * 0.8), s: [1, 1, rz / rx * 0.98], col: 'cuero', mat: TELA });
  }
  for (const [l, s] of [['l', 1], ['r', -1]]) {
    const hb = 'upperarm_' + l, p = pw[hb];
    geo(new THREE.SphereGeometry(0.098, 14, 9, 0, TAU, 0, Math.PI * 0.5), 'hombro_' + l, { p: v3(p.x + 0.012 * s, p.y + 0.02, p.z), e: [0, 0, -0.42 * s], s: [1.12, 0.84, 1.06] });
    geo(new THREE.TorusGeometry(0.1, 0.009, 5, 16), 'hombro_' + l, { p: v3(p.x + 0.012 * s, p.y + 0.02, p.z), q: quat().setFromEuler(new THREE.Euler(0, 0, -0.42 * s)).multiply(quat().setFromEuler(new THREE.Euler(Math.PI / 2, 0, 0))), s: [1.12, 1.06, 1], col: 'oro' });
    const tubo = (a, de, hasta, t, largo, k0, k1, col, extra = 0.006, mat = METAL) => { // tubo ceñido a la carne entre dos huesos
      const dir = pw[hasta].clone().sub(pw[de]), L = dir.length(); dir.normalize(); const c = pw[de].clone().addScaledVector(dir, L * t), cen = centro(a), off = cen.clone().sub(pw[de]); off.addScaledVector(dir, -off.dot(dir)); c.add(off);
      let r = 0; for (const q of pts[a]) { const w = q.clone().sub(c), al = w.dot(dir); if (Math.abs(al) < largo * 0.5) r = Math.max(r, w.addScaledVector(dir, -al).length()); }
      r = Math.min(0.1, r + extra); const up = dir.clone().negate(), fw = v3(0, 0, 1).addScaledVector(up, -up.z).normalize(), q = quat().setFromRotationMatrix(new THREE.Matrix4().makeBasis(v3().crossVectors(up, fw), up, fw));
      geo(new THREE.CylinderGeometry(r * k0, r * k1, largo, 14, 1, true), a, { p: c, q, col, mat }); return { c, q, r, up, fw };
    };
    const an = 'lowerarm_' + l, b = tubo(an, an, 'hand_' + l, 0.6, 0.15, 1.06, 0.9, 'bronce');
    for (const k of [-1, 1]) geo(new THREE.TorusGeometry(b.r * (k > 0 ? 1.07 : 0.92), 0.006, 5, 14), an, { p: b.c.clone().addScaledVector(b.up, k * 0.07), q: b.q.clone().multiply(quat().setFromEuler(new THREE.Euler(Math.PI / 2, 0, 0))), col: 'oro' });
    tubo(hb, hb, an, 0.62, 0.05, 1, 1, 'equipo', 0.008, TELA); // cinta del equipo
    const pn = 'calf_' + l, g = tubo(pn, pn, 'foot_' + l, 0.42, 0.27, 1.02, 0.78, 'bronce', 0.004);
    geo(new THREE.SphereGeometry(g.r * 0.95, 10, 7, 0, TAU, 0, Math.PI * 0.5), pn, { p: g.c.clone().addScaledVector(g.up, 0.135).addScaledVector(g.fw, g.r * 0.5), q: g.q.clone().multiply(quat().setFromEuler(new THREE.Euler(Math.PI / 2, 0, 0))), s: [0.95, 0.65, 1.05], col: 'oro' });
  }
  { // cinturón y faldón de tiras: cada tira va mitad con la pelvis, mitad con el muslo
    const c = v3(0, 0.93, 0.012), h = 'pelvis';
    geo(new THREE.CylinderGeometry(0.182, 0.196, 0.085, 20, 1, true), h, { p: c.clone().add(v3(0, 0.02, 0)), s: [1.06, 1, 0.86], col: 'cuero', mat: TELA });
    geo(new THREE.CylinderGeometry(0.044, 0.05, 0.02, 14), h, { p: c.clone().add(v3(0, 0.02, 0.165)), e: [Math.PI / 2, 0, 0], col: 'oro' });
    const N = 18; for (let i = 0; i < N; i++) { const a = (i / N) * TAU, x = Math.sin(a), z = Math.cos(a), l = 0.25, g = new THREE.BoxGeometry(0.066, l, 0.012, 1, 3, 1); g.translate(0, -l / 2, 0); geo(g, Math.abs(x) > 0.18 ? (x > 0 ? 'falda_l' : 'falda_r') : h, { p: c.clone().add(v3(x * 0.2, -0.012, z * 0.166)), q: quat().setFromEuler(new THREE.Euler(0, a, 0)).multiply(quat().setFromEuler(new THREE.Euler(-0.2, 0, 0))), col: i % 2 ? 'equipo' : 'cuero2', mat: TELA }); }
  }
  // juntar
  const nombres = []; A.modelos.gladiador.scene.traverse((o) => { if (o.isBone) nombres.push(o.name); });
  const salida = [];
  for (const mat of [TELA, METAL]) {
    const gs = piezas[mat].map(({ g, hueso, col }) => {
      const n = g.attributes.position.count, si = new Uint16Array(n * 4), sw = new Float32Array(n * 4), cc = new Uint8Array(n);
      const falda = hueso.startsWith('falda'), hom = hueso.startsWith('hombro'), a = nombres.indexOf(falda ? 'pelvis' : hom ? 'spine_03' : hueso), b = falda ? nombres.indexOf('thigh_' + hueso.slice(-1)) : hom ? nombres.indexOf('upperarm_' + hueso.slice(-1)) : a, k = COLORES.indexOf(col);
      for (let i = 0; i < n; i++) { const w = hom ? 0.4 : falda ? Math.min(0.85, Math.max(0, (0.93 - g.attributes.position.getY(i)) / 0.25)) : 0; si[i * 4] = a; si[i * 4 + 1] = b; sw[i * 4] = 1 - w; sw[i * 4 + 1] = w; cc[i] = k; }
      const r = new THREE.BufferGeometry(); r.setAttribute('position', g.attributes.position); r.setAttribute('normal', g.attributes.normal); r.setAttribute('uv', g.attributes.uv);
      r.setAttribute('skinIndex', new THREE.BufferAttribute(si, 4)); r.setAttribute('skinWeight', new THREE.BufferAttribute(sw, 4)); r.setAttribute('cual', new THREE.BufferAttribute(cc, 1)); return r;
    });
    salida.push(mergeGeometries(gs));
  }
  void giro; return salida;
}
const COLORES = ['bronce', 'oro', 'cuero', 'cuero2', 'equipo'];
const TONO = { bronce: 0xe0ad6c, oro: 0xffd070, cuero: 0x5b3a24, cuero2: 0x7a5233 };

let texs = null;
function texturas() {
  if (texs) return texs;
  const mancha = (g, s, n, r0, r1, cs) => { for (let i = 0; i < n; i++) { const x = Math.random() * s, y = Math.random() * s, r = r0 + Math.random() * (r1 - r0), q = g.createRadialGradient(x, y, 0, x, y, r); q.addColorStop(0, cs[i % cs.length]); q.addColorStop(1, 'rgba(128,128,128,0)'); g.fillStyle = q; g.fillRect(x - r, y - r, r * 2, r * 2); } };
  const raya = (g, s, n, l0, l1, cs) => { for (let i = 0; i < n; i++) { const x = Math.random() * s, y = Math.random() * s, a = Math.random() * TAU, l = l0 + Math.random() * (l1 - l0); g.strokeStyle = cs[i % cs.length]; g.lineWidth = 0.8 + Math.random(); g.beginPath(); g.moveTo(x, y); g.lineTo(x + Math.cos(a) * l, y + Math.sin(a) * l); g.stroke(); } };
  const metal = lienzo(256, 256, (g, s) => { g.fillStyle = '#d8d2c8'; g.fillRect(0, 0, s, s); mancha(g, s, 160, 6, 26, ['rgba(70,60,44,.3)', 'rgba(255,240,205,.25)', 'rgba(88,98,72,.22)']); raya(g, s, 130, 6, 34, ['rgba(255,250,230,.35)', 'rgba(50,40,28,.35)']); }, [1, 1]);
  const mBulto = lienzo(256, 256, (g, s) => { g.fillStyle = '#808080'; g.fillRect(0, 0, s, s); mancha(g, s, 260, 4, 15, ['rgba(70,70,70,.35)', 'rgba(190,190,190,.35)']); raya(g, s, 60, 8, 30, ['rgba(220,220,220,.2)']); }, [2, 2]); mBulto.colorSpace = THREE.NoColorSpace;
  const tela = lienzo(128, 128, (g, s) => { g.fillStyle = '#e8e2da'; g.fillRect(0, 0, s, s); for (let i = 0; i < s; i += 2) { g.fillStyle = `rgba(40,25,15,${0.05 + Math.random() * 0.13})`; g.fillRect(0, i, s, 1); g.fillRect(i, 0, 1, s); } mancha(g, s, 30, 8, 26, ['rgba(60,40,24,.25)']); }, [2, 2]);
  return (texs = { metal, mBulto, tela });
}
function cierra(h, l, k) { // dedos: k = 0 abiertos, 1 puño
  if (!molde.eje) { // el eje de cada falange sale de la propia mano: perpendicular al dedo y al dorso
    molde.eje = {}; for (const m of ['l', 'r']) { const an = molde.pw['pinky_01_' + m].clone().sub(molde.pw['index_01_' + m]).normalize(); for (const f of ['index', 'middle', 'ring', 'pinky']) for (const n of [1, 2, 3]) { const k = `${f}_0${n}_${m}`; molde.eje[k] = an.clone().multiplyScalar(m === 'l' ? 1 : -1).applyQuaternion(molde.qw[k].clone().invert()); } } }
  const q = quat(), X = v3(1, 0, 0), Y = v3(0, 1, 0), Z = v3(0, 0, 1), sg = l === 'r' ? 1 : -1;
  for (const f of ['index', 'middle', 'ring', 'pinky']) [1.45, 1.75, 1.2].forEach((a, i) => { const n = `${f}_0${i + 1}_${l}`; if (h[n]) h[n].quaternion.copy(molde.ql[n]).multiply(q.setFromAxisAngle(molde.eje[n], a * (0.16 + 0.84 * k))); });
  const t = [1, 2, 3].map((i) => `thumb_0${i}_${l}`);
  if (h[t[0]]) { h[t[0]].quaternion.copy(molde.ql[t[0]]).multiply(q.setFromAxisAngle(X, 0.56 * k)).multiply(q.setFromAxisAngle(Y, -sg * 0.62 * k)).multiply(q.setFromAxisAngle(Z, sg * 0.3 * k)); h[t[1]].quaternion.copy(molde.ql[t[1]]).multiply(q.setFromAxisAngle(X, 0.72 * k)); h[t[2]].quaternion.copy(molde.ql[t[2]]).multiply(q.setFromAxisAngle(X, 0.55 * k)); }
}

const PIEL = [0xd9a883, 0xb98360, 0xe6bb98, 0x8d5f43, 0xc99470, 0xa87350];
export class Muneco {
  constructor(escena, i, color) {
    if (!molde) mideMolde();
    this.escena = escena; this.i = i; this.color = new THREE.Color(color);
    this.grupo = new THREE.Group(); this.grupo.scale.setScalar(S); escena.add(this.grupo);
    const m = SkeletonUtils.clone(molde.esc); this.grupo.add(m);
    this.h = {}; let padre = m; const T = texturas();
    m.traverse((o) => { if (o.isBone) this.h[o.name] = o; });
    this.mats = [];
    const huesosDe = (o) => o.skeleton;
    m.traverse((o) => {
      if (!o.isSkinnedMesh) return; o.frustumCulled = false; o.castShadow = o.material.name === 'Skin'; o.receiveShadow = true;
      const n = o.material.name; const x = o.material.clone(); o.material = x;
      if (n === 'Skin') { x.color.set(PIEL[i % PIEL.length]).multiplyScalar(0.92); x.roughness = 0.62; x.metalness = 0; x.normalScale?.setScalar(1.6); this.mats.push(x); this.base = o; padre = o.parent; }
      else if (n === 'Cornea') o.visible = false;
      else if (n === 'Eyebrow') { x.alphaTest = 0.4; x.transparent = false; }
    });
    const ropa = (gltf, mat) => gltf.scene.traverse((o) => {
      if (!o.isSkinnedMesh) return; const s = new THREE.SkinnedMesh(o.geometry, mat); const hs = o.skeleton.bones.map((b) => this.h[b.name]);
      s.bind(new THREE.Skeleton(hs, o.skeleton.boneInverses), o.bindMatrix); s.frustumCulled = false; s.castShadow = s.receiveShadow = true; padre.add(s); s.position.copy(o.position); s.quaternion.copy(o.quaternion); s.scale.copy(o.scale);
    });
    ropa(A.modelos.short, this.mat(new THREE.MeshStandardMaterial({ map: T.tela, color: this.color.clone().multiplyScalar(0.55), roughness: 0.9 })));
    ropa(A.modelos.botas, this.mat(new THREE.MeshStandardMaterial({ map: T.tela, color: 0x5b3a24, roughness: 0.8 })));
    // armadura
    const orden = []; m.traverse((o) => { if (o.isBone) orden.push(o); });
    const esq = new THREE.Skeleton(orden, orden.map((b) => { const mm = new THREE.Matrix4().compose(molde.pw[b.name], molde.qw[b.name], v3(1, 1, 1)); return mm.invert(); }));
    const cm = this.mat(new THREE.MeshStandardMaterial({ map: T.metal, bumpMap: T.mBulto, bumpScale: 0.6, vertexColors: true, roughness: 0.34, metalness: 0.62, side: THREE.DoubleSide, envMapIntensity: 2.1 }));
    const ct = this.mat(new THREE.MeshStandardMaterial({ map: T.tela, vertexColors: true, roughness: 0.86, metalness: 0, side: THREE.DoubleSide }));
    molde.gear.forEach((g0, k) => {
      const g = g0.clone(), n = g.attributes.position.count, c = new Float32Array(n * 3), cu = g0.attributes.cual, pal = COLORES.map((x) => (x === 'equipo' ? this.color.clone() : new THREE.Color(TONO[x])));
      for (let q = 0; q < n; q++) pal[cu.getX(q)].toArray(c, q * 3); g.setAttribute('color', new THREE.BufferAttribute(c, 3)); g.deleteAttribute('cual');
      const s = new THREE.SkinnedMesh(g, k ? cm : ct); s.bind(esq, new THREE.Matrix4()); s.frustumCulled = false; s.castShadow = s.receiveShadow = true; this.grupo.add(s);
    });
    void huesosDe;
    this.orden = orden; this.w = new Map(orden.map((b) => [b, quat()])); this.ql = new Map(orden.map((b) => [b, molde.ql[b.name]]));
    for (const l of ['l', 'r']) { this.h['hand_' + l].scale.setScalar(0.86); for (const f of ['index', 'middle', 'ring', 'pinky', 'thumb']) for (const n of [1, 2, 3]) this.h[`${f}_0${n}_${l}`]?.scale.set(1, n === 1 ? 0.68 : 0.8, 1); } this.puño = [-1, -1]; this.dedos = [1, 1];
    // empuñadura: el arma apunta a donde la física dice que apunta
    this.empu = new THREE.Group(); { const d = v3(0, -0.6, 0.8).applyQuaternion(molde.giro.lowerarm_r), palma = molde.centro('hand_r'), inv = molde.qw.hand_r.clone().invert(); this.empu.position.copy(palma.sub(molde.pw.hand_r).applyQuaternion(inv)); this.empu.quaternion.copy(inv.multiply(quat().setFromUnitVectors(v3(0, 1, 0), d))); this.empu.scale.setScalar(1 / 0.86 / S); this.h.hand_r.add(this.empu); }
    this.arma = -1; this.capa = new Capa(escena, this.color, i); this.cuerpos = Array.from({ length: 11 }, quat); this.golpeT = 0; this.vivo = true; this.pos = v3(); this.vel = v3(); this.t = i * 7;
  }
  mat(m) { this.mats.push(m); return m; }
  pone(g, dt) {
    const vivo = !(g.fl & FL.eliminado); this.vivo = vivo; this.grupo.visible = this.capa.malla.visible = vivo; if (!vivo) { this.capa.nueva = true; return; }
    const B = this.cuerpos; for (let k = 0; k < 11; k++) B[k].fromArray(g.q, k * 4);
    const w = this.w, tmp = quat(), h = this.h, D = molde.deCuerpo;
    this.vel.set(g.x, g.y, g.z).sub(this.pos).divideScalar(Math.max(dt, 0.001)); this.pos.set(g.x, g.y, g.z);
    // orientaciones en el mundo, de padres a hijos
    const pel = B[0], pecho = B[1], cab = B[2];
    for (const b of this.orden) {
      const q = w.get(b), n = b.name, s = SIGUE[n], pq = b.parent.isBone ? w.get(b.parent) : null;
      if (s) q.copy(B[s[0]]).multiply(D[n]);
      else if (n === 'spine_01') q.copy(pel).slerp(pecho, 0.34).multiply(molde.qw[n]);
      else if (n === 'spine_02') q.copy(pel).slerp(pecho, 0.7).multiply(molde.qw[n]);
      else if (n === 'neck_01') q.copy(pecho).slerp(cab, 0.5).multiply(molde.qw[n]);
      else if (n === 'foot_l' || n === 'foot_r') { // el pie busca quedar plano, hasta donde da el tobillo
        const l = n === 'foot_l', pi = B[l ? 8 : 10], e = _e.setFromQuaternion(pi, 'YXZ'); tmp.setFromEuler(_e2.set(THREE.MathUtils.clamp(e.x, 0, 0), e.y, 0, 'YXZ')); const a = tmp.angleTo(pi); q.copy(pi).slerp(tmp, a > 0.001 ? Math.min(1, 0.62 / a) : 0).multiply(molde.qw[n]);
      } else if (pq) q.copy(pq).multiply(this.ql.get(b)); else q.copy(molde.qw[n]);
      if (pq) b.quaternion.copy(tmp.copy(pq).invert().multiply(q)); else { b.parent.getWorldQuaternion(tmp); b.quaternion.copy(tmp.invert().multiply(q)); }
    }
    for (const [k, l] of [[0, 'l'], [1, 'r']]) { const quiere = k === 1 && g.arma >= 0 ? 1 : g.fl & (k ? FL.agarraD : FL.agarraI) ? 0.55 : g.fl & (FL.ko | FL.carga) ? 0.3 : this.dedos[k]; const p = this.puño[k] < 0 ? quiere : this.puño[k] + (quiere - this.puño[k]) * Math.min(1, dt * 14); if (Math.abs(p - this.puño[k]) > 0.004) { this.puño[k] = p; } cierra(h, l, this.puño[k]); }
    // pelvis en su lugar
    const pb = h.pelvis; _v.copy(molde.pw.pelvis).multiplyScalar(S).sub(REPOSO[0]).applyQuaternion(pel).add(this.pos);
    pb.parent.updateWorldMatrix(true, false); pb.position.copy(pb.parent.worldToLocal(_v));
    if (this.arma !== g.arma) { this.arma = g.arma; this.empu.clear(); if (g.arma >= 0) this.empu.add(modeloArma(TIPOS_ARMA[g.arma])); }
    this.golpeT = Math.max(0, this.golpeT - dt * 5); this.t += dt;
    const parpadea = g.fl & FL.seguro ? 0.22 + 0.22 * Math.sin(this.t * 16) : 0, bl = this.golpeT * 0.9;
    for (const m of this.mats) m.emissive.setRGB(bl + parpadea * 0.5, bl * 0.75 + parpadea * 0.45, bl * 0.55 + parpadea * 0.3);
    this.grupo.updateMatrixWorld(true);
    this.capa.mueve(h.spine_03, this.vel, dt, this);
  }
  punto(n, out = v3()) { return this.h[n].getWorldPosition(out); }
  quita() { this.escena.remove(this.grupo); this.capa.quita(); this.mats.forEach((m) => m.dispose()); }
}
const _e = new THREE.Euler(), _e2 = new THREE.Euler(), _v = v3();

const hechas = {};
export function modeloArma(tipo) {
  if (!hechas[tipo]) { const s = A.modelos[ARMAS[tipo].malla].scene, c = new THREE.Box3().setFromObject(s), g = new THREE.Group(), k = tipo === 'banqueta' ? 1.1 : (ARMAS[tipo].largo * 1.12) / c.max.y, m = s.clone(); if (tipo === 'banqueta') { m.rotation.x = Math.PI; m.position.y = 0.52; } g.add(m); g.scale.setScalar(k); g.traverse((o) => { if (o.isMesh) o.castShadow = true; }); hechas[tipo] = g; }
  return hechas[tipo].clone();
}

// ---- la capa: tela de verdad, colgada de los hombros
const CX = 6, CY = 8;
class Capa {
  constructor(escena, color, i) {
    this.escena = escena; this.fase = i * 2.1; const n = CX * CY; this.p = new Float32Array(n * 3); this.a = new Float32Array(n * 3); this.nueva = true; this.resto = 0;
    const g = (this.g = new THREE.BufferGeometry()), uv = new Float32Array(n * 2), ix = [];
    for (let y = 0; y < CY; y++) for (let x = 0; x < CX; x++) { uv.set([x / (CX - 1), 1 - y / (CY - 1)], (y * CX + x) * 2); if (x < CX - 1 && y < CY - 1) { const a = y * CX + x; ix.push(a, a + CX, a + 1, a + 1, a + CX, a + CX + 1); } }
    this.attr = new THREE.BufferAttribute(new Float32Array(n * 3), 3).setUsage(THREE.DynamicDrawUsage); g.setAttribute('position', this.attr); g.setAttribute('uv', new THREE.BufferAttribute(uv, 2)); g.setIndex(ix);
    const c = color, tex = lienzo(128, 192, (k, w, h) => { k.fillStyle = '#' + c.clone().multiplyScalar(0.8).getHexString(); k.fillRect(0, 0, w, h); for (let q = 0; q < w; q += 2) { k.fillStyle = `rgba(0,0,0,${0.04 + 0.12 * Math.abs(Math.sin(q * 0.16))})`; k.fillRect(q, 0, 2, h); } k.fillStyle = '#e3b75e'; k.fillRect(0, h - 12, w, 5); k.fillRect(5, 0, 3, h); k.fillRect(w - 8, 0, 3, h); });
    this.malla = new THREE.Mesh(g, new THREE.MeshStandardMaterial({ map: tex, side: THREE.DoubleSide, roughness: 0.88 })); this.malla.frustumCulled = false; this.malla.castShadow = this.malla.receiveShadow = true; escena.add(this.malla);
    this.L = [];
    for (let y = 0; y < CY; y++) for (let x = 0; x < CX; x++) { const i0 = y * CX + x, an = (0.36 + (y / (CY - 1)) * 0.3) / (CX - 1), al = 0.125; if (x < CX - 1) this.L.push([i0, i0 + 1, an]); if (y < CY - 1) { this.L.push([i0, i0 + CX, al]); if (x < CX - 1) this.L.push([i0, i0 + CX + 1, Math.hypot(an, al)], [i0 + 1, i0 + CX, Math.hypot(an, al)]); } if (y < CY - 2) this.L.push([i0, i0 + CX * 2, al * 2]); }
    const inv = new THREE.Matrix4().compose(molde.pw.spine_03, molde.qw.spine_03, v3(1, 1, 1)).invert();
    this.pines = Array.from({ length: CX }, (_, x) => { const u = x / (CX - 1) - 0.5; return v3(-u * 0.33, 1.4 - Math.abs(u) * 0.05, -0.125 - Math.cos(u * 3) * 0.02).applyMatrix4(inv); });
    this.eje = v3(0, 0, -1).applyQuaternion(molde.qw.spine_03.clone().invert());
  }
  mueve(hueso, vel, dt, mu) {
    const { p, a } = this, n = CX * CY, P = this.pines.map((q) => _p[this.pines.indexOf(q)].copy(q).applyMatrix4(hueso.matrixWorld)), at = _at.copy(this.eje).transformDirection(hueso.matrixWorld);
    if (this.nueva || Math.hypot(P[0].x - p[0], P[0].y - p[1], P[0].z - p[2]) > 1.2) { for (let y = 0; y < CY; y++) for (let x = 0; x < CX; x++) { const k = (y * CX + x) * 3; p[k] = a[k] = P[x].x + at.x * y * 0.02; p[k + 1] = a[k + 1] = P[x].y - y * 0.12; p[k + 2] = a[k + 2] = P[x].z + at.z * y * 0.02; } this.nueva = false; }
    this.resto = Math.min(this.resto + dt, 0.05); const h = 1 / 60;
    const bola = [[mu.punto('spine_02', _b[0]), 0.2], [mu.punto('spine_03', _b[1]), 0.19], [mu.punto('pelvis', _b[2]), 0.215], [mu.punto('calf_l', _b[3]).lerp(mu.punto('thigh_l', _b[4]), 0.5), 0.14], [mu.punto('calf_r', _b[5]).lerp(mu.punto('thigh_r', _b[6]), 0.5), 0.14]];
    while (this.resto >= h) {
      this.resto -= h; const t = mu.t + this.fase, vx = Math.sin(t * 1.1) * 1.6 - vel.x * 0.5, vz = Math.cos(t * 0.9) * 1.4 - vel.z * 0.5;
      for (let k = CX * 3; k < n * 3; k += 3) { const f = 0.3 + 0.7 * (k / (n * 3)), r = 0.6 + 0.6 * Math.sin(t * 5 + k * 0.35); const x = p[k], y = p[k + 1], z = p[k + 2], c = 0.965; p[k] += Math.max(-0.16, Math.min(0.16, (x - a[k]) * c)) + vx * f * r * h * h * 2; p[k + 1] += Math.max(-0.2, Math.min(0.16, (y - a[k + 1]) * c)) - 13 * h * h; p[k + 2] += Math.max(-0.16, Math.min(0.16, (z - a[k + 2]) * c)) + vz * f * r * h * h * 2; a[k] = x; a[k + 1] = y; a[k + 2] = z; }
      for (let it = 0; it < 4; it++) {
        for (let x = 0; x < CX; x++) { p[x * 3] = P[x].x; p[x * 3 + 1] = P[x].y; p[x * 3 + 2] = P[x].z; }
        for (const [i, j, l] of this.L) { const A_ = i * 3, B_ = j * 3; let dx = p[B_] - p[A_], dy = p[B_ + 1] - p[A_ + 1], dz = p[B_ + 2] - p[A_ + 2]; const d = Math.hypot(dx, dy, dz) || 1e-6, s = (d - l) / d, fi = i < CX ? 0 : j < CX ? 1 : 0.5, fj = j < CX ? 0 : i < CX ? 1 : 0.5; dx *= s; dy *= s; dz *= s; p[A_] += dx * fi; p[A_ + 1] += dy * fi; p[A_ + 2] += dz * fi; p[B_] -= dx * fj; p[B_ + 1] -= dy * fj; p[B_ + 2] -= dz * fj; }
        for (const [c, r] of bola) for (let k = CX * 3; k < n * 3; k += 3) { const dx = p[k] - c.x, dy = p[k + 1] - c.y, dz = p[k + 2] - c.z, d = Math.hypot(dx, dy, dz); if (d < r && d > 1e-5) { // salir siempre por la espalda
          const s = (r - d); p[k] += (dx / d * 0.4 + at.x) * s; p[k + 1] += dy / d * 0.4 * s; p[k + 2] += (dz / d * 0.4 + at.z) * s; } }
      }
      const piso = mu.pos.y - ALTO + 0.03; if (mu.enSuelo) for (let k = CX * 3; k < n * 3; k += 3) if (p[k + 1] < piso) p[k + 1] = piso;
    }
    this.attr.array.set(p); this.attr.needsUpdate = true; this.g.computeVertexNormals();
  }
  quita() { this.escena.remove(this.malla); this.g.dispose(); this.malla.material.map.dispose(); this.malla.material.dispose(); }
}
const _p = Array.from({ length: CX }, () => v3()), _at = v3(), _b = Array.from({ length: 7 }, () => v3());

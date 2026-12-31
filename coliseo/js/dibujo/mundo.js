// El coliseo: tribunas, arena, y el mapa armado con las mismas piezas que usa la física.
import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { A, aplana, lienzo } from './carga.js';
import { modeloArma } from './muneco.js';
import { TIPOS_ARMA, TIPOS_COSA, ARMAS, salidaDe } from '../sim/mapas.js';

const v3 = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z), TAU = Math.PI * 2;
let sem = 7; const azar = () => { sem = (sem * 16807) % 2147483647; return sem / 2147483647; };

// caja con los cantos matados, que agarra la luz en los bordes
export function cajaBisel(hx, hy, hz, b = 0.04) {
  b = Math.min(b, hx * 0.4, hy * 0.4, hz * 0.4); const h = [hx, hy, hz], pos = [], P = (s, a) => [0, 1, 2].map((i) => s[i] * (i === a ? h[i] : h[i] - b));
  const tri = (p, q, r) => { const u = q.map((x, i) => x - p[i]), w = r.map((x, i) => x - p[i]), n = [u[1] * w[2] - u[2] * w[1], u[2] * w[0] - u[0] * w[2], u[0] * w[1] - u[1] * w[0]], c = p.map((x, i) => x + q[i] + r[i]); if (n[0] * c[0] + n[1] * c[1] + n[2] * c[2] < 0) [q, r] = [r, q]; pos.push(...p, ...q, ...r); };
  const cuad = (p, q, r, s) => { tri(p, q, r); tri(p, r, s); };
  for (let a = 0; a < 3; a++) { const [m, n] = [(a + 1) % 3, (a + 2) % 3]; for (const s of [-1, 1]) { const e = (x, y) => { const k = [0, 0, 0]; k[a] = s; k[m] = x; k[n] = y; return P(k, a); }; cuad(e(-1, -1), e(1, -1), e(1, 1), e(-1, 1)); } }
  for (let c = 0; c < 3; c++) { const a = (c + 1) % 3, d = (c + 2) % 3; for (const s of [-1, 1]) for (const t of [-1, 1]) { const e = (z, cual) => { const k = [0, 0, 0]; k[a] = s; k[d] = t; k[c] = z; return P(k, cual); }; cuad(e(-1, a), e(1, a), e(1, d), e(-1, d)); } }
  for (const x of [-1, 1]) for (const y of [-1, 1]) for (const z of [-1, 1]) tri(P([x, y, z], 0), P([x, y, z], 1), P([x, y, z], 2));
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.computeVertexNormals(); return g;
}
// coordenadas de textura según la posición, para que las piedras tengan todas el mismo tamaño
function uvCaja(g, esc) {
  g = g.index ? g.toNonIndexed() : g; const p = g.attributes.position, uv = new Float32Array(p.count * 2), a = v3(), b = v3(), c = v3(), n = v3();
  for (let i = 0; i < p.count; i += 3) {
    a.fromBufferAttribute(p, i); b.fromBufferAttribute(p, i + 1); c.fromBufferAttribute(p, i + 2); n.copy(b).sub(a).cross(c.sub(a)); const x = Math.abs(n.x), y = Math.abs(n.y), z = Math.abs(n.z);
    for (let k = 0; k < 3; k++) { const q = [p.getX(i + k), p.getY(i + k), p.getZ(i + k)]; const [u, w] = y >= x && y >= z ? [q[0], q[2]] : x >= z ? [q[2], q[1]] : [q[0], q[1]]; uv[(i + k) * 2] = u / esc; uv[(i + k) * 2 + 1] = w / esc; }
  }
  g.setAttribute('uv', new THREE.BufferAttribute(uv, 2)); return g;
}
const limpia = (g) => { g = g.index ? g.toNonIndexed() : g; for (const k of Object.keys(g.attributes)) if (!['position', 'normal', 'uv'].includes(k)) g.deleteAttribute(k); return g; };
const junta = (gs) => mergeGeometries(gs.map(limpia));

export class Mundo {
  constructor(escena, mapa, render, calidad = 2) {
    Object.assign(this, { escena, mapa, calidad }); sem = 7;
    this.g = new THREE.Group(); escena.add(this.g); this.uT = { value: 0 }; this.uE = { value: 0 }; this.animo = 0; this.desecha = [];
    this.foso = mapa.piso < 0; this.tarde = this.foso || !!mapa.lava; // foso: abajo hay lava en vez de arena
    const T = A.tex, std = (o) => new THREE.MeshStandardMaterial(o), n2 = (x) => new THREE.Vector2(x, x);
    this.mat = {
      piedra: std({ map: T.muro_diff, normalMap: T.muro_nor, normalScale: n2(1.2), roughness: 0.92, color: 0xf0dfc4 }),
      piedra2: std({ map: T.muro_diff, normalMap: T.muro_nor, normalScale: n2(1.2), roughness: 0.92, color: 0xe2b98c }),
      marmol: std({ map: T.marmol_diff, normalMap: T.marmol_nor, normalScale: n2(0.7), roughness: 0.7, color: 0xfff3dc }),
      madera: std({ map: T.madera_diff, normalMap: T.madera_nor, roughness: 0.85, color: 0xe0a56a }),
      losa: std({ map: T.losa_diff, normalMap: T.losa_nor, roughness: 0.9, color: 0xe8d8c0 }),
      arena: std({ map: T.arena_diff, normalMap: T.arena_nor, normalScale: n2(0.9), roughness: 1, color: 0xffd9a0, vertexColors: true }),
      hierro: std({ color: 0x6a6d74, roughness: 0.42, metalness: 0.85 }),
      oro: std({ color: 0xffc94d, roughness: 0.24, metalness: 1, emissive: 0x5a3500, emissiveIntensity: 0.55 }),
    };
    this.luces(render); this.tribunas(); this.piso(); this.piezas(); this.trampas(); this.cosas = new Map(); this.charcos = new Map(); this.hazCorona(); this.hazTronco(); this.hazSogas(); this.hazCampana();
  }
  pon(geo, mat, sombra = true, padre = this.g) { const m = new THREE.Mesh(geo, mat); m.castShadow = sombra; m.receiveShadow = true; padre.add(m); return m; }

  luces(render) {
    const e = this.escena, cielo = this.tarde ? A.tex.cielo_tarde : A.tex.cielo_dia;
    e.background = cielo; e.backgroundIntensity = this.tarde ? 0.75 : 1.05;
    const pm = new THREE.PMREMGenerator(render); e.environment = pm.fromEquirectangular(cielo).texture; this.env = this.tarde ? 0.45 : 0.62; pm.dispose(); this.desecha.push(e.environment);
    e.fog = new THREE.Fog(this.tarde ? 0x7a5a52 : 0xcfc4b4, 40, 130);
    const sol = (this.sol = new THREE.DirectionalLight(this.tarde ? 0xffc79a : 0xfff0d2, this.tarde ? 2.5 : 3.1)); sol.position.set(17, 26, 13); sol.castShadow = this.calidad > 0;
    sol.shadow.mapSize.setScalar(this.calidad > 1 ? 2048 : 1024); const c = sol.shadow.camera, la = this.mapa.alto > 15 ? 21 : 17; if (la > 17) { sol.position.y += 10; sol.target.position.y = 9; } c.left = c.bottom = -la; c.right = c.top = la; c.near = 2; c.far = 66; sol.shadow.bias = -0.0004; sol.shadow.normalBias = 0.035;
    this.g.add(sol, sol.target, new THREE.HemisphereLight(this.tarde ? 0xffc9a0 : 0xdfeaff, this.tarde ? 0xc8552a : 0xb98a58, this.tarde ? 0.8 : 0.75));
    if (this.tarde) { const l = (this.luzLava = new THREE.PointLight(0xff5a16, 110, 26, 1.8)); l.position.set(0, -3.4, 0); if (!this.foso) l.distance = 34; this.g.add(l); }
  }

  tribunas() {
    const R = this.mapa.radio + 0.05, fondo = this.foso ? -7 : 0, muro = this.mapa.muro || 2.7, pasos = 6, piedra = [], claro = [];
    const anillo = (r0, y0, r1, y1, n = 72) => { const pos = [], uv = []; for (let k = 0; k < n; k++) { const a = k / n * TAU, b = (k + 1) / n * TAU, P = (t, r, y) => [Math.sin(t) * r, y, Math.cos(t) * r], q = [P(a, r0, y0), P(b, r0, y0), P(b, r1, y1), P(a, r1, y1)], L = Math.hypot(r1 - r0, y1 - y0) / 3, u = [[a * r0 / 3, 0], [b * r0 / 3, 0], [b * r0 / 3, L], [a * r0 / 3, L]]; for (const i of [0, 2, 1, 0, 3, 2]) { pos.push(...q[i]); uv.push(...u[i]); } } const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2)); g.computeVertexNormals(); return g; };
    piedra.push(anillo(R, fondo, R, muro - 0.35)); claro.push(anillo(R - 0.12, muro - 0.35, R - 0.12, muro), anillo(R - 0.12, muro, R + 0.7, muro), anillo(R, muro - 0.35, R - 0.12, muro - 0.35));
    let r = R + 0.7, y = muro - 0.5; piedra.push(anillo(r, muro, r, y)); const asientos = [];
    for (let k = 0; k < pasos; k++) { const an = 1.35, al = 0.78; piedra.push(anillo(r, y, r + an, y)); asientos.push([r + an * 0.55, y]); r += an; y += al; claro.push(anillo(r, y - al, r, y)); }
    piedra.push(anillo(r, y, r + 1.4, y)); const Rc = r + 1.2;
    const mp = this.mat.piedra.clone(), mc = this.mat.marmol.clone(); mp.side = mc.side = THREE.DoubleSide; mc.color.set(0xe9d3ae); const s1 = this.pon(junta(piedra), mp, false), s2 = this.pon(junta(claro), mc, false); void s1; void s2;
    // arcos de arriba
    const N = 40, arco = (() => { const w = TAU * Rc / N, f = new THREE.Shape(); f.moveTo(-w / 2, 0); f.lineTo(w / 2, 0); f.lineTo(w / 2, 5.6); f.lineTo(-w / 2, 5.6); const h = new THREE.Path(), hw = w * 0.31; h.moveTo(-hw, 0.02); h.lineTo(-hw, 2.9); h.absarc(0, 2.9, hw, Math.PI, 0, true); h.lineTo(hw, 0.02); f.holes.push(h); return uvCaja(new THREE.ExtrudeGeometry(f, { depth: 0.9, bevelEnabled: false, curveSegments: 8 }), 3); })();
    const im = new THREE.InstancedMesh(arco, mc, N), o = new THREE.Object3D(); for (let k = 0; k < N; k++) { const a = k / N * TAU; o.position.set(Math.sin(a) * Rc, y, Math.cos(a) * Rc); o.rotation.y = a; o.updateMatrix(); im.setMatrixAt(k, o.matrix); } this.g.add(im);
    this.g.add(new THREE.Mesh(anillo(Rc - 0.25, y + 5.6, Rc - 0.25, y + 6.3), mc), new THREE.Mesh(anillo(Rc - 0.25, y + 5.6, Rc + 0.9, y + 5.6), mc));
    // público: una sola malla repetida, se mueve en la placa de video
    const b0 = new THREE.CapsuleGeometry(0.2, 0.3, 2, 7), hd = new THREE.SphereGeometry(0.13, 7, 5), br = new THREE.CapsuleGeometry(0.05, 0.3, 1, 4); b0.translate(0, 0.35, 0); hd.translate(0, 0.83, 0); const br2 = br.clone(); br.translate(0.26, 0.45, -0.05); br2.translate(-0.26, 0.45, -0.05);
    const pinta = (g, k) => { g = limpia(g); const n = g.attributes.position.count, c = new Float32Array(n).fill(k); g.setAttribute('parte', new THREE.BufferAttribute(c, 1)); return g; };
    const pg = mergeGeometries([pinta(b0, 0), pinta(hd, 1), pinta(br, 2), pinta(br2, 2)]);
    const cuantos = this.calidad > 1 ? 1100 : this.calidad ? 700 : 380, pm = new THREE.MeshLambertMaterial(); const u = this;
    pm.onBeforeCompile = (s) => { s.uniforms.uT = u.uT; s.uniforms.uE = u.uE; s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nattribute float parte; attribute vec2 fase; uniform float uT; uniform float uE; varying float vParte; varying float vTono;').replace('#include <begin_vertex>', `vec3 transformed = position; vParte = parte; vTono = fase.y;
      float sal = max(0., sin(uT * (3. + fase.y * 4.) + fase.x * 40.)); float ola = pow(max(0., cos(fase.x - uT * .8)), 24.);
      if (parte > 1.5) { float al = clamp(uE * 1.6 * step(.25, fract(fase.y * 7.)) + ola, 0., 1.); transformed.y += al * .42; transformed.x *= 1. + al * .25 * sin(uT * 9. + fase.x * 60.) * uE; }
      transformed.y += sal * (.02 + uE * .28) + ola * .22;`); s.fragmentShader = s.fragmentShader.replace('#include <common>', '#include <common>\nvarying float vParte; varying float vTono;').replace('#include <color_fragment>', 'vec3 piel = mix(vec3(.42,.24,.15), vec3(.8,.55,.4), fract(vTono * 13.)); diffuseColor.rgb = vParte > .5 ? piel : vColor.rgb;').replace('#include <color_pars_fragment>', 'varying vec3 vColor;'); };
    const pub = new THREE.InstancedMesh(pg, pm, cuantos), fase = new Float32Array(cuantos * 2), col = new THREE.Color(), tonos = [0xb5452e, 0xe0c9a0, 0x8a5a34, 0x3f5f8a, 0xd9a13b, 0x6d7f3f, 0xefe6d4, 0x7b3558];
    for (let k = 0; k < cuantos; k++) { const [rr, yy] = asientos[Math.floor(Math.pow(azar(), 0.85) * asientos.length)], a = azar() * TAU, e = 0.92 + azar() * 0.3; o.position.set(Math.sin(a) * rr, yy, Math.cos(a) * rr); o.rotation.set(0, a, 0); o.scale.set(e, e, e); o.updateMatrix(); pub.setMatrixAt(k, o.matrix); fase[k * 2] = a; fase[k * 2 + 1] = azar(); pub.setColorAt(k, col.set(tonos[Math.floor(azar() * tonos.length)]).offsetHSL(0, 0, (azar() - 0.5) * 0.12)); }
    pg.setAttribute('fase', new THREE.InstancedBufferAttribute(fase, 2)); pub.frustumCulled = false; this.g.add(pub);
    // estandartes
    const est = lienzo(128, 256, (g, w, h) => { g.fillStyle = '#8e1f1a'; g.fillRect(0, 0, w, h); g.strokeStyle = '#e3b75e'; g.lineWidth = 7; g.strokeRect(9, 9, w - 18, h - 18); g.fillStyle = '#e3b75e'; g.beginPath(); g.moveTo(30, 120); g.lineTo(26, 78); g.lineTo(46, 98); g.lineTo(64, 68); g.lineTo(82, 98); g.lineTo(102, 78); g.lineTo(98, 120); g.closePath(); g.fill(); g.fillRect(30, 126, 68, 8); g.font = 'bold 34px Georgia'; g.textAlign = 'center'; g.fillText('SPQR', 64, 186); });
    const tela = uvTela(), mt = new THREE.MeshStandardMaterial({ map: est, side: THREE.DoubleSide, roughness: 0.9 }); mt.onBeforeCompile = (s) => { s.uniforms.uT = u.uT; s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nuniform float uT;').replace('#include <begin_vertex>', 'vec3 transformed = position; { float k = -position.y / 2.; vec4 w = instanceMatrix * vec4(0., 0., 0., 1.); transformed.z += sin(uT * 2.1 + position.x * 2.4 + k * 3. + w.x) * .1 * k; }'); };
    const ne = 12, es = new THREE.InstancedMesh(tela, mt, ne); for (let k = 0; k < ne; k++) { const a = (k + 0.5) / ne * TAU; o.position.set(Math.sin(a) * (R - 0.2), muro - 0.02, Math.cos(a) * (R - 0.2)); o.rotation.set(0, a + Math.PI, 0); o.scale.setScalar(1); o.updateMatrix(); es.setMatrixAt(k, o.matrix); } this.g.add(es);
  }

  piso() {
    const R = this.mapa.radio + 0.1; if (this.tarde) this.hazLava(R);
    if (!this.foso) {
      const g = new THREE.CircleGeometry(R, 72, 0, TAU); const gg = new THREE.RingGeometry(0.01, R, 72, 14); g.dispose(); gg.rotateX(-Math.PI / 2); const p = gg.attributes.position, uv = gg.attributes.uv, c = new Float32Array(p.count * 3);
      for (let i = 0; i < p.count; i++) { const x = p.getX(i), z = p.getZ(i), r = Math.hypot(x, z); uv.setXY(i, x / 4.2, z / 4.2); const cerca = Math.max(0, 1 - Math.max(0, Math.max(Math.abs(x), Math.abs(z)) - 6.4) / 1.6), k = (0.96 + 0.1 * Math.sin(x * 0.9 + Math.cos(z * 0.7) * 2)) * (1 - 0.3 * Math.pow(r / R, 6)) * (1 - 0.25 * cerca); c.set([k, k * 0.985, k * 0.96], i * 3); }
      gg.setAttribute('color', new THREE.BufferAttribute(c, 3)); this.pon(gg, this.mat.arena, false);
    }
  }
  hazLava(R) {
    const g = new THREE.CircleGeometry(R + 0.1, 64); g.rotateX(-Math.PI / 2);
    const m = new THREE.ShaderMaterial({ uniforms: { uT: this.uT }, vertexShader: 'varying vec2 p; void main(){ p = position.xz; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.); }', fragmentShader: `uniform float uT; varying vec2 p;
      float h(vec2 q){ return fract(sin(dot(q, vec2(127.1, 311.7))) * 43758.5453); } float n(vec2 q){ vec2 i = floor(q), f = fract(q); f = f*f*(3.-2.*f); return mix(mix(h(i), h(i+vec2(1,0)), f.x), mix(h(i+vec2(0,1)), h(i+vec2(1,1)), f.x), f.y); }
      float fb(vec2 q){ float a = 0., w = .5; for (int i = 0; i < 5; i++) { a += w * n(q); q = q * 2.03 + 7.; w *= .5; } return a; }
      void main(){ vec2 q = p * .42; vec2 d = vec2(fb(q + uT * .07), fb(q + 5.2 - uT * .06)); float f = fb(q * 1.3 + d * 2.4 + uT * .03); float v = smoothstep(.4, .62, f); float g = pow(1. - abs(f - .5) * 2., 7.);
      vec3 c = mix(vec3(.95, .17, .012), vec3(.05, .012, .01), v); c += vec3(1.3, .55, .08) * g * g * .8; gl_FragColor = vec4(c, 1.);
#include <tonemapping_fragment>
#include <colorspace_fragment>
}` });
    const l = (this.lava = this.pon(g, m, false)); l.position.y = this.foso ? -4.75 : -1; l.receiveShadow = false; l.visible = this.foso;
  }

  piezas() {
    const por = {}, borde = [], cajones = [];
    for (const z of this.mapa.piezas) {
      let g; const m = new THREE.Matrix4().compose(z.p, new THREE.Quaternion().setFromEuler(new THREE.Euler(z.rx || 0, z.ry || 0, 0, 'YXZ')), v3(1, 1, 1)), mv = z.mat;
      if (mv === 'cajon') { cajones.push([z.p, z.h]); continue; }
      if (z.t === 'caja') g = cajaBisel(z.h.x, z.h.y, z.h.z, mv === 'madera' ? 0.02 : 0.05); else { g = new THREE.CylinderGeometry(z.r, z.r * (z.r > 0.5 ? 1 : 1.06), z.hh * 2, 20, 1); g = limpia(g); g.computeVertexNormals(); }
      if (mv === 'madera' && z.rx) { for (let k = 0; k < 5; k++) { const w = cajaBisel(z.h.x, 0.025, 0.05, 0.01); w.translate(0, z.h.y + 0.005, (k / 4 - 0.5) * z.h.z * 1.75); w.applyMatrix4(m); (por.madera ||= []).push(uvCaja(w, 1.6)); } }
      g.applyMatrix4(m); (por[mv] ||= []).push(uvCaja(g, mv === 'madera' ? 1.6 : mv === 'marmol' ? 2.2 : 2.6));
      // cornisa clara en los bordes trepables: se lee de lejos dónde agarrarse
      if (z.t === 'caja' && (z.h.x > 1.9 && z.h.z > 1.9 || (this.mapa.ruta && !this.mapa.niveles && mv !== 'madera' && z.h.x > 0.8 && z.h.z > 0.8))) for (const [dx, dz, lx, lz] of [[0, 1, z.h.x + 0.05, 0.07], [0, -1, z.h.x + 0.05, 0.07], [1, 0, 0.07, z.h.z + 0.05], [-1, 0, 0.07, z.h.z + 0.05]]) { const c = cajaBisel(lx, 0.1, lz, 0.025); c.translate(z.p.x + dx * (z.h.x - 0.02), z.p.y + z.h.y - 0.095, z.p.z + dz * (z.h.z - 0.02)); borde.push(uvCaja(c, 2)); }
    }
    for (const k in por) this.pon(junta(por[k]), this.mat[k]);
    if (borde.length) { const m = this.mat.marmol.clone(); m.color.set(0xffe9c4); this.pon(junta(borde), m); }
    for (const [p, h] of cajones) { const c = hazCajon(h.x, h.y, h.z, this.mat); c.position.copy(p); this.g.add(c); }
    this.choca = this.g.children.filter((o) => o.isMesh && Object.values(this.mat).includes(o.material) && o.material !== this.mat.arena);
    // baldosas del foso
    this.bald = (this.mapa.baldosas || []).map((d) => {
      const cen = d.pts.map(([x, z]) => ({ x, z, a: Math.atan2(x, z) })), orden = d.anillo ? [0, 1, 3, 5, 4, 2].map((i) => cen[i]) : cen.sort((a, b) => a.a - b.a);
      const s = new THREE.Shape(orden.map((q) => new THREE.Vector2(q.x, -q.z))), g = new THREE.ExtrudeGeometry(s, { depth: d.alto * 2 - 0.08, bevelEnabled: true, bevelSize: 0.0, bevelThickness: 0.04, bevelSegments: 1, bevelOffset: 0 }); g.rotateX(-Math.PI / 2); g.translate(0, -d.alto + 0.04, 0);
      const mm = (d.anillo === 1 ? this.mat.losa : this.mat.marmol).clone(); if (d.anillo === 2) mm.color.set(d.id % 2 ? 0xe8b88a : 0xf6e2c2); else if (d.anillo === 1) mm.color.set(d.id % 2 ? 0xffe9cc : 0xd9bd9c);
      const wx = uvMundo(uvCaja(g, 2.4), d.c); const o = this.pon(wx, mm); o.position.copy(d.c);
      if (this.mapa.columnas) { const f = new THREE.CylinderGeometry(d.r * 0.78, d.r * 0.7, 6, 18); f.translate(0, -3.5, 0); const c1 = new THREE.CylinderGeometry(d.r * 0.98, d.r * 0.8, 0.3, 18); c1.translate(0, -0.45, 0); const m2 = this.mat.piedra.clone(); o.pie = this.pon(uvCaja(junta([f, c1]), 2.2), m2, true, o); }
      return o;
    });
    if (this.mapa.modo === 'foso') { // columnas que sostienen el centro
      const g = new THREE.CylinderGeometry(1.5, 2.1, 5, 14); const c = this.pon(uvCaja(limpia(g), 2.6), this.mat.piedra); c.position.y = -3.3;
    }
  }

  trampas() {
    const m = this.mapa;
    this.pin = m.pinchos.map((p) => {
      const g = new THREE.Group(); g.position.copy(p.p); this.g.add(g); const base = this.pon(cajaBisel(p.r, 0.03, p.r, 0.015), this.mat.hierro, false, g); base.position.y = -0.012;
      const conos = []; for (let x = -2; x <= 2; x++) for (let z = -2; z <= 2; z++) { const c = new THREE.ConeGeometry(0.055, 0.62, 6); c.translate(x * p.r * 0.38, 0.31, z * p.r * 0.38); conos.push(c); const ag = new THREE.CylinderGeometry(0.075, 0.075, 0.01, 8); ag.translate(x * p.r * 0.38, 0.02, z * p.r * 0.38); (g.agujeros ||= []).push(ag); }
      this.pon(junta(g.agujeros), new THREE.MeshBasicMaterial({ color: 0x120a06 }), false, g); const k = this.pon(junta(conos), new THREE.MeshStandardMaterial({ color: 0xd3d6dc, roughness: 0.28, metalness: 0.9, emissive: 0xff2a00, emissiveIntensity: 0 }), true, g); k.position.y = -0.66; k.userData.y = -0.66; return k;
    });
    if (m.barra) {
      const b = m.barra, g = (this.barra = new THREE.Group()); g.position.copy(b.p); this.g.add(g); const L = b.r1 - b.r0, mad = [], hie = [], cen = new THREE.TorusGeometry(b.r0 + 0.1, 0.09, 8, 20); cen.rotateX(Math.PI / 2); hie.push(cen);
      for (let k = 0; k < b.brazos; k++) { const a = k / b.brazos * TAU, h = b.altos?.[k] || 0, d0 = mad.length, d1 = hie.length, t = new THREE.CylinderGeometry(0.12, 0.14, L, 12); t.rotateX(Math.PI / 2); t.translate(0, 0, b.r0 + L / 2); t.rotateY(a); mad.push(t); for (let q = 0.12; q < L; q += Math.max(0.6, L / 8)) { const an = new THREE.CylinderGeometry(0.155, 0.155, 0.09, 12); an.rotateX(Math.PI / 2); an.translate(0, 0, b.r0 + q); an.rotateY(a); hie.push(an); } const pu = new THREE.SphereGeometry(0.19, 10, 8); pu.translate(0, 0, b.r1 - 0.05); pu.rotateY(a); hie.push(pu); if (h) { for (const q of [...mad.slice(d0), ...hie.slice(d1)]) q.translate(0, h, 0); const po = new THREE.CylinderGeometry(0.2, 0.26, h + 0.5, 12); po.translate(0, h / 2 - 0.1, 0); hie.push(po); const co = new THREE.CylinderGeometry(0.08, 0.08, b.r0 + 0.3, 8); co.rotateX(Math.PI / 2); co.translate(0, h, (b.r0 + 0.3) / 2); co.rotateY(a); hie.push(co); } }
      const mr = this.mat.madera.clone(); mr.color.set(0xd2593a); this.pon(uvCaja(junta(mad), 1.4), mr, true, g); this.pon(junta(hie), this.mat.hierro, true, g);
    }
    this.cat = m.catapultas.map((c) => {
      const g = new THREE.Group(); g.position.copy(c.p); g.rotation.y = Math.atan2(c.a.x - c.p.x, c.a.z - c.p.z); this.g.add(g); const v = [];
      for (const s of [-1, 1]) { const w = cajaBisel(0.1, 0.12, 1.15, 0.02); w.translate(s * 0.78, 0.12, 0); v.push(w); const q = cajaBisel(0.08, 0.42, 0.08, 0.02); q.translate(s * 0.78, 0.5, 0.75); v.push(q); } const e = cajaBisel(0.95, 0.07, 0.07, 0.02); e.translate(0, 0.86, 0.75); v.push(e);
      this.pon(uvCaja(junta(v), 1.4), this.mat.madera, true, g); const br = new THREE.Group(); br.position.set(0, 0.07, 1.0); g.add(br); const pl = cajaBisel(0.66, 0.05, 0.66, 0.02); pl.translate(0, 0, -1.0); const pa = cajaBisel(0.12, 0.05, 0.5, 0.02); pa.translate(0, 0, -0.15);
      const mm = this.mat.madera.clone(); mm.color.set(0xf2c27a); this.pon(uvCaja(junta([pl, pa]), 1.2), mm, true, br);
      const f = lienzo(128, 128, (k) => { k.fillStyle = 'rgba(255,214,90,.95)'; k.beginPath(); k.moveTo(64, 10); k.lineTo(112, 66); k.lineTo(82, 66); k.lineTo(82, 116); k.lineTo(46, 116); k.lineTo(46, 66); k.lineTo(16, 66); k.fill(); }), fl = new THREE.Mesh(new THREE.PlaneGeometry(0.8, 0.8).rotateX(-Math.PI / 2).rotateY(Math.PI), new THREE.MeshBasicMaterial({ map: f, transparent: true, depthWrite: false })); fl.position.set(0, 0.06, -1); br.add(fl); return { br, fl };
    });
  }

  // un haz de luz para ver de lejos dónde está lo que importa
  hazHaz(alto = 16, r = 0.3, color = 0xffd26a) {
    cache.haz ||= lienzo(4, 128, (k, w, H) => { const q = k.createLinearGradient(0, 0, 0, H); q.addColorStop(0, 'rgba(255,255,255,0)'); q.addColorStop(1, 'rgba(255,255,255,.22)'); k.fillStyle = q; k.fillRect(0, 0, w, H); });
    const m = new THREE.Mesh(new THREE.CylinderGeometry(r, r, alto, 18, 1, true), new THREE.MeshBasicMaterial({ map: cache.haz, color, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, side: THREE.DoubleSide, fog: false })); m.userData.alto = alto; return m;
  }
  // la campana: dos postes, una viga y el bronce que se hamaca
  hazCampana() {
    const c = this.mapa.campana; if (!c) return; const g = new THREE.Group(); g.position.copy(c); this.g.add(g); const enX = this.mapa.modo === 'muralla', v = [], P = (x, y, z, hx, hy, hz) => { const b = cajaBisel(hx, hy, hz, 0.02); b.translate(x, y, z); v.push(uvCaja(b, 1.4)); };
    for (const s of [-1, 1]) { P(s * 1.25, 1.35, 0, 0.1, 1.35, 0.1); P(s * 1.02, 2.4, 0, 0.26, 0.05, 0.06); } P(0, 2.72, 0, 1.5, 0.1, 0.12); this.pon(junta(v), this.mat.madera, true, g); if (!enX) g.rotation.y = Math.PI / 2;
    const b = (this.campana = new THREE.Group()); b.position.y = 2.6; g.add(b); const l = new THREE.LatheGeometry([[0, 0], [0.1, -0.01], [0.17, -0.07], [0.2, -0.2], [0.23, -0.38], [0.31, -0.52], [0.38, -0.58], [0.38, -0.62], [0.33, -0.61], [0.2, -0.45], [0, -0.3]].map(([x, y]) => new THREE.Vector2(x * 1.15, y * 1.15)), 24), ba = new THREE.SphereGeometry(0.085, 10, 8); ba.translate(0, -0.7, 0); const mo = this.mat.oro.clone(); mo.color.set(0xe0a24a); mo.side = THREE.DoubleSide; this.pon(junta([l, ba]), mo, true, b);
    this.golpeC = 0; this.haz = this.hazHaz(18, 0.55); this.haz.position.set(c.x, c.y + 11.5, c.z); this.g.add(this.haz);
  }
  tocan() { this.golpeC = 1; } // campanazo
  // los círculos donde cada uno entrega sus cofres
  hazBases(gente) {
    this.bases = []; const A0 = this.mapa.aro; if (!A0) return;
    gente.forEach((d, i) => { const s = salidaDe(this.mapa, gente.length, i), col = new THREE.Color(d.color), t = lienzo(256, 256, (g) => { const css = '#' + col.getHexString(); g.translate(128, 128); g.fillStyle = css; g.globalAlpha = 0.34; g.beginPath(); g.arc(0, 0, 118, 0, TAU); g.fill(); g.globalAlpha = 1; g.strokeStyle = '#2a1408'; g.lineWidth = 16; g.beginPath(); g.arc(0, 0, 112, 0, TAU); g.stroke(); g.strokeStyle = css; g.lineWidth = 10; g.stroke(); g.setLineDash([16, 12]); g.lineWidth = 5; g.beginPath(); g.arc(0, 0, 90, 0, TAU); g.stroke(); g.setLineDash([]); g.fillStyle = css; g.strokeStyle = '#2a1408'; g.lineWidth = 7; g.beginPath(); g.moveTo(0, 46); g.lineTo(-42, 0); g.lineTo(-18, 0); g.lineTo(-18, -42); g.lineTo(18, -42); g.lineTo(18, 0); g.lineTo(42, 0); g.closePath(); g.stroke(); g.fill(); }); this.desecha.push(t);
      const m = new THREE.Mesh(new THREE.PlaneGeometry(A0 * 2, A0 * 2).rotateX(-Math.PI / 2), new THREE.MeshBasicMaterial({ map: t, transparent: true, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -2 })); m.position.set(s.x, 0.025, s.z); this.g.add(m); const h = this.hazHaz(4.2, A0 * 0.92, col.clone().offsetHSL(0, 0, 0.1)); h.position.set(s.x, 2.1, s.z); this.g.add(h); this.bases.push({ m, h, p: v3(s.x, 0, s.z) }); });
  }

  hazCorona() {
    if (this.mapa.modo !== 'corona') return; const p = [], j = [], g = (this.corona = new THREE.Group()); const a = new THREE.CylinderGeometry(0.155, 0.145, 0.07, 20, 1, true), t1 = new THREE.TorusGeometry(0.147, 0.014, 6, 22), t2 = new THREE.TorusGeometry(0.157, 0.012, 6, 22); t1.rotateX(Math.PI / 2); t1.translate(0, -0.035, 0); t2.rotateX(Math.PI / 2); t2.translate(0, 0.035, 0); p.push(a, t1, t2);
    for (let k = 0; k < 7; k++) { const an = k / 7 * TAU, c = new THREE.ConeGeometry(0.036, 0.15, 5); c.translate(0, 0.1, 0.156); c.rotateY(an); const b = new THREE.SphereGeometry(0.021, 7, 6); b.translate(0, 0.182, 0.156); b.rotateY(an); p.push(c, b); const y = new THREE.OctahedronGeometry(0.026); y.translate(0, 0, 0.158); y.rotateY(an + TAU / 14); j.push(y); }
    const mo = this.mat.oro.clone(); mo.side = THREE.DoubleSide; this.pon(junta(p), mo, true, g); this.pon(junta(j), new THREE.MeshStandardMaterial({ color: 0xff2440, emissive: 0xa00018, roughness: 0.15 }), false, g); g.scale.setScalar(1.35); this.g.add(g);
    this.haz = this.hazHaz(); this.g.add(this.haz);
  }

  // la luz del cielo rinde distinto en cada mapa (este three no tiene environmentIntensity)
  templa(raiz) { raiz.traverse((o) => { for (const m of [].concat(o.material || [])) if (m.isMeshStandardMaterial && !m.userData.templado) { m.userData.templado = 1; m.envMapIntensity *= this.env; } }); }

  // ---- cada cuadro
  pone(f, dt, munecos, cam) {
    this.uT.value += dt; this.animo = Math.max(0.05, this.animo - dt * 0.35); this.uE.value += (Math.min(1, this.animo) - this.uE.value) * Math.min(1, dt * 6);
    if (this.luzLava) this.luzLava.intensity = 100 + Math.sin(this.uT.value * 3.1) * 14 + Math.sin(this.uT.value * 7.7) * 8;
    if (this.lava && this.mapa.lava) { this.lava.visible = f.lava != null && f.lava > -0.9; if (f.lava != null) { this.lava.position.y = f.lava + 0.04 * Math.sin(this.uT.value * 1.7); this.luzLava.position.y = f.lava + 1.2; } this.luzLava.visible = this.lava.visible; }
    if (this.campana) { this.golpeC = Math.max(0, this.golpeC - dt * 0.4); this.campana.rotation.z = Math.sin(this.uT.value * 7) * 0.5 * this.golpeC * this.golpeC + Math.sin(this.uT.value * 1.3) * 0.02; this.haz.material.opacity = 0.7 + 0.25 * Math.sin(this.uT.value * 2.6); }
    this.poneBomba(f, munecos, dt);
    this.pin.forEach((k, i) => { const e = f.pinchos[i], q = e === 2 ? 0.0 : e === 1 ? -0.5 + Math.sin(this.uT.value * 50) * 0.02 : -0.68; k.position.y += (q - k.position.y) * Math.min(1, dt * (e === 2 ? 40 : 12)); k.material.emissiveIntensity = e === 1 ? 0.8 : 0; k.visible = k.position.y > -0.64; });
    if (this.barra) this.barra.rotation.y = f.barra;
    this.cat.forEach((c, i) => { const [listo, tiro, carga] = f.catas[i] || [0, 0, 0]; const q = tiro > 0 ? 0.95 : listo > 1.5 ? 0.32 : -carga * 0.06; c.br.rotation.x += (q - c.br.rotation.x) * Math.min(1, dt * (tiro > 0 ? 34 : 4)); c.fl.material.opacity = listo > 0 ? 0.15 : 0.65 + 0.35 * Math.sin(this.uT.value * 5); });
    this.bald.forEach((o, i) => { const z = f.bald[i]; if (!z) return; const t = this.uT.value; o.visible = z[0] < 3; o.position.copy(this.mapa.baldosas[i].c); o.position.y += z[1]; if (z[0] === 1) { o.position.x += Math.sin(t * 61) * 0.025; o.position.z += Math.cos(t * 53) * 0.025; o.material.emissive.setRGB(0.55 + 0.35 * Math.sin(t * 16), 0.09, 0); } else o.material.emissive.setRGB(0, 0, 0); });
    // cosas sueltas
    const vistos = new Set();
    for (const c of f.cosas) { vistos.add(c.id); let o = this.cosas.get(c.id); if (!o) { o = this.hazCosa(TIPOS_COSA[c.tipo], c.arma >= 0 ? TIPOS_ARMA[c.arma] : null); this.cosas.set(c.id, o); this.g.add(o); this.templa(o); } o.position.set(c.x, c.y, c.z); o.quaternion.set(c.q[0], c.q[1], c.q[2], c.q[3]); if (o.haz) { o.haz.position.set(c.x, c.y + 4.3, c.z); if (!o.haz.parent) this.g.add(o.haz); } if (o.chispa) { o.chispa.visible = c.mecha > 0; if (c.mecha > 0) { o.chispa.scale.setScalar(0.22 + Math.random() * 0.25); const s = 1 + (c.mecha < 0.7 ? 0.05 * Math.sin(this.uT.value * 40) : 0); o.scale.setScalar(s); o.rojo.emissiveIntensity = 0.5 + 0.5 * Math.sin(this.uT.value * (c.mecha < 0.8 ? 34 : 16)); } } }
    for (const [id, o] of this.cosas) if (!vistos.has(id)) { this.g.remove(o); if (o.haz) this.g.remove(o.haz); this.cosas.delete(id); }
    // aceite y fuego en el piso
    const hay = new Set(); for (const c of f.charcos) { hay.add(c.id); let o = this.charcos.get(c.id); if (!o || o.tipo !== c.tipo) { if (o) this.g.remove(o.m); o = { tipo: c.tipo, m: this.hazCharco(c.tipo), e: 0 }; o.m.rotation.y = c.id * 1.7; this.charcos.set(c.id, o); this.g.add(o.m); this.templa(o.m); } o.e = Math.min(1, o.e + dt * 5); o.m.position.set(c.x, c.y + 0.014 + (c.id % 7) * 0.0015, c.z); o.m.scale.setScalar(c.r * o.e * 1.12); const a = Math.min(1, c.t / 1.5); if (c.tipo === 'fuego') o.m.material.opacity = a * (0.75 + 0.2 * Math.sin(this.uT.value * 13 + c.id)); else o.m.material.opacity = a * 0.92; }
    for (const [id, o] of this.charcos) if (!hay.has(id)) { this.g.remove(o.m); o.m.material.dispose(); this.charcos.delete(id); }
    // el tronco que rueda, y la franja que avisa por dónde viene
    if (this.tronco) { const z = f.tronco, T = this.mapa.tronco; this.tronco.visible = !!z && z.est === 2; this.franja.visible = !!z && z.est === 1; if (z) { this.tronco.position.set(z.x, T.r, z.z); this.tronco.rotation.x = z.giro; this.franja.position.x = z.x; this.franja.rotation.y = z.z < 0 ? 0 : Math.PI; this.franja.material.opacity = 0.45 + 0.35 * Math.sin(this.uT.value * 14); this.franja.material.map.offset.y += dt * 1.6; } }
    this.poneSogas(f.sogas, cam?.position);
    if (this.corona && f.corona) {
      const c = f.corona, k = this.corona, t = this.uT.value;
      if (c.en === 1 && munecos[c.de]?.vivo) { const h = munecos[c.de].h.head; h.updateWorldMatrix(true, false); k.position.set(0, 0.2, 0.0).applyQuaternion(munecos[c.de].cuerpos[2]).add(munecos[c.de].punto('head')); k.quaternion.copy(munecos[c.de].cuerpos[2]); } else { k.position.set(c.x, c.y + (c.en === 0 ? 0.08 * Math.sin(t * 2) : 0), c.z); if (c.en === 0) k.rotation.set(0, t * 1.2, 0); else if (c.q) k.quaternion.set(...c.q); }
      this.haz.position.set(k.position.x, k.position.y + 8, k.position.z); this.haz.material.opacity = c.en === 1 ? 0.35 : 0.8;
    }
  }
  // sogas con nudos, colgadas de cables que cruzan de tribuna a tribuna
  hazSogas() {
    const L = this.mapa.sogas || [], N = (this.nSoga = 16), t = [], alto = 13.1 + (this.foso ? -0.1 : 0), lejos = this.mapa.radio + 9.6;
    for (const [x, y, z] of L) {
      if (this.mapa.vigas) { const a = new THREE.TorusGeometry(0.13, 0.035, 6, 12); a.translate(x, y + 0.02, z); t.push(a); continue; }
      const r = Math.hypot(x, z) || 1, dx = -z / r, dz = x / r, m = Math.sqrt(lejos * lejos - r * r), p = []; for (let k = -10; k <= 10; k++) { const u = k / 10; p.push(v3(x + dx * m * u, y + (alto - y) * Math.pow(Math.abs(u), 1.5), z + dz * m * u)); }
      t.push(new THREE.TubeGeometry(new THREE.CatmullRomCurve3(p), 40, 0.04, 5)); const a = new THREE.TorusGeometry(0.1, 0.035, 6, 12); a.translate(x, y - 0.06, z); t.push(a);
    }
    if (!L.length) return; this.pon(junta(t), new THREE.MeshStandardMaterial({ color: 0x5a4028, roughness: 0.95 }), false);
    const c = new THREE.CylinderGeometry(0.05, 0.05, 1, 8, 1, true); c.translate(0, -0.5, 0); const k = new THREE.SphereGeometry(0.1, 9, 7); k.scale(1, 0.8, 1); const mat = new THREE.MeshStandardMaterial({ color: 0xf0c884, roughness: 0.9, emissive: 0x4a2c08, emissiveIntensity: 0.5 });
    this.sogaT = new THREE.InstancedMesh(c, mat, L.length * N); this.sogaN = new THREE.InstancedMesh(k, mat, L.length * 8); for (const o of [this.sogaT, this.sogaN]) { o.castShadow = true; o.frustumCulled = false; this.g.add(o); }
  }
  poneSogas(S, ojo) { // pegada a la cámara se afina, para no tapar
    const fina = (q) => (ojo ? Math.max(0.12, Math.min(1, (q.distanceTo(ojo) - 1.2) / 3)) : 1);
    if (!this.sogaT || !S) return; const N = this.nSoga, m = new THREE.Matrix4(), q = new THREE.Quaternion(), ab = v3(0, -1, 0), d = v3(), p = v3(), uno = v3(1, 1, 1), e = v3();
    this.mapa.sogas.forEach(([x, y, z, l], i) => {
      const [ux, uz, s, est] = S[i] || [0, 0, 0, 0]; if (est === 2) { m.makeScale(0, 0, 0); for (let k = 0; k < N; k++) this.sogaT.setMatrixAt(i * N + k, m); for (let k = 0; k < 8; k++) this.sogaN.setMatrixAt(i * 8 + k, m); return; }
      const uy = -Math.sqrt(Math.max(0.05, 1 - ux * ux - uz * uz)), paso = l / N, cada = l / 8; p.set(x, y, z); let nudo = 1;
      for (let k = 0; k < N; k++) { // tensa hasta las manos; de ahí para abajo cuelga
        const a = k * paso, w = s ? Math.max(0, Math.min(1, (a - s) / 1.1)) : a / l * 0.25; d.set(ux * (1 - w), uy * (1 - w) - w, uz * (1 - w)).normalize(); q.setFromUnitVectors(ab, d); const g = fina(p); m.compose(p, q, e.set(g, paso * 1.03, g)); this.sogaT.setMatrixAt(i * N + k, m);
        while (nudo <= 8 && nudo * cada <= a + paso + 1e-4) { const o = nudo * cada - a; e.copy(p).addScaledVector(d, o); m.compose(e, q, uno.setScalar(fina(e))); this.sogaN.setMatrixAt(i * 8 + nudo - 1, m); nudo++; } p.addScaledVector(d, paso);
      }
    });
    this.sogaT.instanceMatrix.needsUpdate = this.sogaN.instanceMatrix.needsUpdate = true;
  }
  hazTronco() {
    const T = this.mapa.tronco; if (!T) return; const L = T.largo, cu = new THREE.CylinderGeometry(T.r, T.r, L * 2, 14); cu.rotateZ(Math.PI / 2); const an = []; for (const s of [-0.82, 0, 0.82]) { const a = new THREE.CylinderGeometry(T.r + 0.025, T.r + 0.025, 0.12, 14); a.rotateZ(Math.PI / 2); a.translate(s * L, 0, 0); an.push(a); }
    for (let k = 0; k < 10; k++) { const c = new THREE.ConeGeometry(0.045, 0.16, 5), a = k * 2.4; c.translate(0, T.r + 0.06, 0); c.rotateX(a); c.translate(-L * 0.7 + k * L * 0.155, 0, 0); an.push(c); }
    const g = (this.tronco = new THREE.Group()), m = this.mat.madera.clone(); m.color.set(0xb9713c); this.pon(uvCaja(cu, 1.1), m, true, g); this.pon(junta(an), this.mat.hierro, true, g); g.visible = false; this.g.add(g);
    const f = lienzo(64, 128, (k) => { k.clearRect(0, 0, 64, 128); k.fillStyle = 'rgba(255,60,20,.9)'; for (const y of [0, 64]) { k.beginPath(); k.moveTo(32, y + 54); k.lineTo(60, y + 22); k.lineTo(60, y + 4); k.lineTo(32, y + 36); k.lineTo(4, y + 4); k.lineTo(4, y + 22); k.fill(); } }); f.wrapS = f.wrapT = THREE.RepeatWrapping; f.repeat.set(1, 9); this.desecha.push(f);
    const p = new THREE.PlaneGeometry(L * 2, T.desde * 1.9); p.rotateX(-Math.PI / 2); this.franja = new THREE.Mesh(p, new THREE.MeshBasicMaterial({ map: f, transparent: true, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -2 })); this.franja.position.y = 0.03; this.franja.visible = false; this.g.add(this.franja);
  }
  hazCharco(tipo) {
    const k = 'ch' + tipo; if (!cache[k]) cache[k] = lienzo(256, 256, (g) => { // mancha con el borde irregular
      const mancha = (r0, color) => { g.beginPath(); for (let i = 0; i <= 48; i++) { const a = i / 48 * TAU, r = r0 * (0.86 + 0.07 * Math.sin(a * 3 + 1) + 0.05 * Math.sin(a * 5 + 2) + 0.03 * Math.sin(a * 9)); g.lineTo(128 + Math.cos(a) * r, 128 + Math.sin(a) * r); } g.closePath(); g.fillStyle = color; g.fill(); };
      if (tipo === 'aceite') { mancha(124, 'rgba(92,84,14,.75)'); mancha(112, 'rgba(126,116,22,.95)'); g.globalAlpha = 0.5; g.fillStyle = '#e8e08a'; for (const [x, y, w, h, r] of [[92, 84, 34, 10, -0.6], [164, 150, 26, 7, 0.4], [120, 178, 16, 5, 0.1]]) { g.save(); g.translate(x, y); g.rotate(r); g.beginPath(); g.ellipse(0, 0, w, h, 0, 0, TAU); g.fill(); g.restore(); } for (const [x, y, r] of [[30, 40, 8], [222, 66, 6], [214, 206, 9]]) { g.beginPath(); g.arc(x, y, r, 0, TAU); g.fill(); } }
      else { mancha(124, 'rgba(20,8,4,.6)'); const q = g.createRadialGradient(128, 128, 0, 128, 128, 108); q.addColorStop(0, 'rgba(255,196,70,1)'); q.addColorStop(0.55, 'rgba(255,96,16,.95)'); q.addColorStop(1, 'rgba(120,20,0,0)'); mancha(108, q); }
    });
    const geo = (cache.geoCh ||= new THREE.PlaneGeometry(2, 2).rotateX(-Math.PI / 2)), c = { map: cache[k], transparent: true, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -3 };
    return new THREE.Mesh(geo, tipo === 'fuego' ? new THREE.MeshBasicMaterial(c) : new THREE.MeshStandardMaterial({ ...c, roughness: 0.06, metalness: 0.25 }));
  }
  // la bomba caliente, sobre la cabeza del que la tiene
  poneBomba(f, munecos, dt) {
    if (this.mapa.modo !== 'papa') return; if (!this.papa) { this.papa = this.hazBombon(); this.g.add(this.papa); this.templa(this.papa); this.papa.p = v3(); this.aroP = new THREE.Mesh(new THREE.RingGeometry(0.5, 0.68, 32).rotateX(-Math.PI / 2), new THREE.MeshBasicMaterial({ color: 0xff4a1a, transparent: true, opacity: 0.8, depthWrite: false })); this.g.add(this.aroP); }
    const B = f.bomba, o = this.papa, g = B && f.g[B.de]; o.visible = this.aroP.visible = !!g; if (!g) { o.de = -1; return; } const t = this.uT.value, apuro = Math.max(0, 1 - B.t / 6), p = munecos[B.de] ? munecos[B.de].punto('head') : v3(g.x, g.y + 0.7, g.z); p.y += 0.66 + 0.05 * Math.sin(t * 5);
    if (o.de !== B.de) { o.de = B.de; o.salto = 1; } o.salto = Math.max(0, (o.salto || 0) - dt * 4.5); o.position.lerp(p, o.salto > 0 ? Math.min(1, dt * 16) : 1); o.rotation.y = t * 2; const la = Math.sin(t * (8 + apuro * 26)); o.scale.setScalar(1 + (0.04 + apuro * 0.14) * la); o.rojo.emissiveIntensity = Math.max(0, 0.06 + apuro * 0.18 + (0.08 + apuro * 0.22) * la); o.chispa.scale.setScalar(0.5 + Math.random() * 0.4 + apuro * 0.4);
    this.aroP.position.set(g.x, g.y - 0.93, g.z); this.aroP.scale.setScalar(1 + 0.12 * la); this.aroP.material.opacity = 0.55 + 0.3 * la;
  }
  hazBombon() { // bola de hierro con mecha
    const g = new THREE.Group(), b = new THREE.SphereGeometry(0.27, 24, 18), c = new THREE.CylinderGeometry(0.095, 0.11, 0.09, 14); c.translate(0, 0.28, 0); g.rojo = new THREE.MeshStandardMaterial({ color: 0x23252c, roughness: 0.32, metalness: 0.55, emissive: 0xff1c00, emissiveIntensity: 0 }); this.pon(b, g.rojo, true, g); const a = new THREE.TorusGeometry(0.1, 0.018, 6, 18); a.rotateX(Math.PI / 2); a.translate(0, 0.325, 0); this.pon(junta([c, a]), this.mat.oro, true, g);
    const m = new THREE.TubeGeometry(new THREE.CatmullRomCurve3([v3(0, 0.3, 0), v3(0.02, 0.4, 0), v3(0.09, 0.47, 0), v3(0.17, 0.47, 0)]), 12, 0.02, 6); this.pon(m, new THREE.MeshStandardMaterial({ color: 0xe9d3a0, roughness: 0.9 }), false, g);
    g.chispa = new THREE.Sprite(new THREE.SpriteMaterial({ map: brillo(), color: 0xffc040, depthWrite: false, blending: THREE.AdditiveBlending })); g.chispa.position.set(0.18, 0.48, 0); g.add(g.chispa); return g;
  }
  // a dónde hay que ir ahora: para la flecha
  meta(f, yo) {
    const M = this.mapa.modo, g = f.g[yo]; if (!g) return null; if (this.corona && f.corona) return f.corona.en === 1 && f.corona.de === yo ? null : this.corona.position; if (this.mapa.campana) return _h.copy(this.mapa.campana).setY(this.mapa.campana.y + 1.6);
    if (M === 'botin') { const mio = f.cosas.some((c) => TIPOS_COSA[c.tipo] === 'tesoro' && g.fl & 256 && Math.hypot(c.x - g.x, c.z - g.z) < 1.1 && Math.abs(c.y - g.y) < 2); if (mio && this.bases?.[yo]) return _h.copy(this.bases[yo].p).setY(1.3); let m = null, md = 1e9; for (const c of f.cosas) if (TIPOS_COSA[c.tipo] === 'tesoro') { const d = Math.hypot(c.x - g.x, (c.y - g.y) * 1.5, c.z - g.z); if (d < md) { md = d; m = c; } } return m ? _h.set(m.x, m.y + 0.4, m.z) : null; }
    if (M === 'papa' && f.bomba) { if (f.bomba.de !== yo) { const o = f.g[f.bomba.de]; return _h.set(o.x, o.y + 1.4, o.z); } let m = null, md = 1e9; f.g.forEach((o, i) => { if (i === yo || o.fl & 1) return; const d = Math.hypot(o.x - g.x, o.y - g.y, o.z - g.z); if (d < md) { md = d; m = o; } }); return m ? _h.set(m.x, m.y + 0.9, m.z) : null; }
    return null;
  }
  hazCosa(tipo, arma) {
    const g = new THREE.Group();
    if (tipo === 'brasero') {
      if (!cache.br) { const h = [], b = new THREE.LatheGeometry([[0.05, -0.1], [0.2, -0.08], [0.33, 0.06], [0.37, 0.22], [0.4, 0.24], [0.4, 0.28], [0.34, 0.28], [0.3, 0.12], [0, 0.1]].map(([x, y]) => new THREE.Vector2(x, y)), 20); h.push(b); for (let k = 0; k < 3; k++) { const p = new THREE.CylinderGeometry(0.028, 0.034, 0.56, 6); p.rotateX(0.32); p.translate(0, -0.16, 0.25); p.rotateY(k / 3 * TAU); h.push(p); } const a = new THREE.TorusGeometry(0.24, 0.018, 5, 18); a.rotateX(Math.PI / 2); a.translate(0, -0.26, 0); h.push(a); const c = []; for (let k = 0; k < 14; k++) { const o = new THREE.IcosahedronGeometry(0.07 + azar() * 0.04), x = k * 2.4, r = 0.25 * Math.sqrt(k / 14); o.translate(Math.sin(x) * r, 0.2 + azar() * 0.05, Math.cos(x) * r); c.push(o); } cache.br = [{ g: junta(h) }, { g: junta(c) }]; }
      this.pon(cache.br[0].g, (cache.mBr ||= new THREE.MeshStandardMaterial({ color: 0x8a5a34, roughness: 0.45, metalness: 0.8 })), true, g); this.pon(cache.br[1].g, (cache.mCa ||= new THREE.MeshStandardMaterial({ color: 0x2a0a04, emissive: 0xff4a10, emissiveIntensity: 1.6, roughness: 1 })), false, g);
      const s = new THREE.Sprite(new THREE.SpriteMaterial({ map: brillo(), color: 0xff8a30, transparent: true, opacity: 0.5, depthWrite: false, blending: THREE.AdditiveBlending })); s.scale.setScalar(1.7); s.position.y = 0.45; g.add(s); return g;
    }
    if (tipo === 'vino') {
      if (!cache.vi) { const b = new THREE.LatheGeometry([[0, -0.17], [0.07, -0.16], [0.14, -0.04], [0.135, 0.05], [0.06, 0.12], [0.045, 0.19], [0.065, 0.21]].map(([x, y]) => new THREE.Vector2(x, y)), 14), as = [-1, 1].map((s) => { const t = new THREE.TorusGeometry(0.06, 0.014, 5, 10); t.translate(s * 0.1, 0.1, 0); return t; }), t = new THREE.CylinderGeometry(0.045, 0.04, 0.05, 8); t.translate(0, 0.22, 0); const f = new THREE.CylinderGeometry(0.143, 0.143, 0.05, 14); f.translate(0, -0.02, 0); cache.vi = [{ g: junta([b, ...as]) }, { g: junta([t, f]) }]; }
      this.pon(cache.vi[0].g, (cache.mV1 ||= new THREE.MeshStandardMaterial({ color: 0x8c1c3a, roughness: 0.35 })), true, g); this.pon(cache.vi[1].g, (cache.mV2 ||= new THREE.MeshStandardMaterial({ color: 0xf0d9a0, roughness: 0.7 })), true, g);
      const s = new THREE.Sprite(new THREE.SpriteMaterial({ map: brillo(), color: 0xe03a78, transparent: true, opacity: 0.45, depthWrite: false, blending: THREE.AdditiveBlending })); s.scale.setScalar(1.1); g.add(s); return g;
    }
    if (tipo === 'arma') { const m = modeloArma(arma); m.rotation.x = Math.PI / 2; m.position.z = -ARMAS[arma].largo * 0.42; g.add(m); const b = new THREE.Sprite(new THREE.SpriteMaterial({ map: brillo(), color: 0xffd060, transparent: true, opacity: 0.4, depthWrite: false, blending: THREE.AdditiveBlending })); b.scale.setScalar(1.1); g.add(b); return g; }
    if (tipo === 'cajon') return hazCajon(0.36, 0.36, 0.36, this.mat);
    if (tipo === 'tesoro') { // cofre de madera con flejes de oro, y monedas que asoman
      if (!cache.co) { const cu = [uvCaja((() => { const b = cajaBisel(0.34, 0.15, 0.23, 0.02); b.translate(0, -0.1, 0); return b; })(), 0.9)], ta = new THREE.CylinderGeometry(0.23, 0.23, 0.68, 14, 1, false, 0, Math.PI); ta.rotateZ(Math.PI / 2); ta.rotateX(-Math.PI / 2 + Math.PI / 2); ta.scale(1, 0.75, 1); ta.translate(0, 0.07, 0); cu.push(uvCaja(ta, 0.9)); const fl = []; for (const x of [-0.3, 0, 0.3]) { const a = new THREE.CylinderGeometry(0.245, 0.245, 0.07, 14, 1, false, 0, Math.PI); a.rotateZ(Math.PI / 2); a.scale(1, 0.76, 1); a.translate(x, 0.075, 0); const b = cajaBisel(0.036, 0.16, 0.243, 0.01); b.translate(x, -0.1, 0); fl.push(a, b); } const bo = cajaBisel(0.352, 0.022, 0.243, 0.008); bo.translate(0, 0.06, 0); const ce = cajaBisel(0.06, 0.075, 0.02, 0.01); ce.translate(0, 0.02, 0.25); fl.push(bo, ce); cache.co = [{ g: junta(cu) }, { g: junta(fl.map((q) => uvCaja(q, 1))) }]; }
      const mm = (cache.mCo ||= Object.assign(this.mat.madera.clone(), { color: new THREE.Color(0xb4602e) })); this.pon(cache.co[0].g, mm, true, g); this.pon(cache.co[1].g, (cache.mOr ||= this.mat.oro.clone()), true, g); g.scale.setScalar(1.12);
      const s = new THREE.Sprite(new THREE.SpriteMaterial({ map: brillo(), color: 0xffc840, transparent: true, opacity: 0.6, depthWrite: false, blending: THREE.AdditiveBlending })); s.scale.setScalar(1.8); g.add(s); g.haz = this.hazHaz(8, 0.26); return g;
    }
    const mod = tipo === 'anfora' ? 'anfora' : 'barril', esc = tipo === 'anfora' ? 1.36 : 1.05, dy = tipo === 'anfora' ? -0.3 : -0.46;
    for (const { g: q, m } of (cache[mod] ||= aplana(A.modelos[mod]))) { const mm = tipo === 'bomba' ? (cache.bm ||= Object.assign(m.clone(), { color: new THREE.Color(0xff5a3c), emissive: new THREE.Color(0xff1500), emissiveIntensity: 0 })).clone() : m; const o = this.pon(q, mm, true, g); o.scale.setScalar(esc); o.position.y = dy; if (tipo === 'bomba') g.rojo = mm; }
    if (tipo === 'bomba') { const me = this.pon(new THREE.CylinderGeometry(0.02, 0.02, 0.22, 6), this.mat.madera, false, g); me.position.y = 0.54; g.chispa = new THREE.Sprite(new THREE.SpriteMaterial({ map: brillo(), color: 0xffc040, depthWrite: false, blending: THREE.AdditiveBlending })); g.chispa.position.y = 0.66; g.add(g.chispa); }
    return g;
  }
  quita() { this.escena.remove(this.g); this.g.traverse((o) => { if (o.isMesh && !Object.values(cache).some((l) => Array.isArray(l) && l.some((x) => x.g === o.geometry))) o.geometry.dispose(); }); this.desecha.forEach((t) => t.dispose()); }
}
const cache = {}, _h = new THREE.Vector3();
function uvMundo(g, c) { const p = g.attributes.position, n = g.attributes.normal, uv = g.attributes.uv; for (let i = 0; i < p.count; i++) if (Math.abs(n.getY(i)) > 0.7) uv.setXY(i, (p.getX(i) + c.x) / 2.4, (p.getZ(i) + c.z) / 2.4); return g; }
function uvTela() { const g = new THREE.PlaneGeometry(1.15, 2.1, 5, 8); g.translate(0, -1.05, 0); return g; }
let br = null;
export function brillo() { return (br ||= lienzo(64, 64, (g) => { const q = g.createRadialGradient(32, 32, 0, 32, 32, 32); q.addColorStop(0, 'rgba(255,255,255,1)'); q.addColorStop(0.35, 'rgba(255,255,255,.45)'); q.addColorStop(1, 'rgba(255,255,255,0)'); g.fillStyle = q; g.fillRect(0, 0, 64, 64); })); }
function hazCajon(x, y, z, mat) {
  const k = `caj${x},${y}`; if (!cache[k]) { const a = [], b = [uvCaja(cajaBisel(x - 0.035, y - 0.035, z - 0.035, 0.01), 0.9)], w = 0.055; for (const s of [-1, 1]) for (const t of [-1, 1]) { for (const [hx, hy, hz, px, py, pz] of [[x, w, w, 0, s * (y - w), t * (z - w)], [w, y, w, s * (x - w), 0, t * (z - w)], [w, w, z, s * (x - w), t * (y - w), 0]]) { const c = cajaBisel(hx, hy, hz, 0.012); c.translate(px, py, pz); a.push(uvCaja(c, 1.1)); } } for (const s of [-1, 1]) for (const e of [0, 1]) { const d = cajaBisel(Math.hypot(x, y) - 0.1, w * 0.8, 0.02, 0.006); d.rotateZ(Math.atan2(y, x) * s); d.translate(0, 0, z - 0.03); if (e) d.rotateY(Math.PI); a.push(uvCaja(d, 1.1)); } cache[k] = [{ g: junta(a) }, { g: junta(b) }]; }
  const g = new THREE.Group(), c1 = mat.madera, c2 = (mat.cajonOsc ||= Object.assign(mat.madera.clone(), { color: new THREE.Color(0xa86f3c) })); for (const [q, m] of [[cache[k][0].g, c1], [cache[k][1].g, c2]]) { const o = new THREE.Mesh(q, m); o.castShadow = o.receiveShadow = true; g.add(o); } return g;
}

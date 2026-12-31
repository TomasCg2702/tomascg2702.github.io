// Polvo, chispas, astillas, carteles de historieta y las estrellitas del desmayado.
import * as THREE from 'three';
import { brillo, cajaBisel } from './mundo.js';
import { lienzo } from './carga.js';
import { FL, PF } from '../foto.js';
import { TIPOS_COSA } from '../sim/mapas.js';

const N = 1400, M = 220, r = (a, b) => a + Math.random() * (b - a);
class Nube { // partículas que miran siempre a la cámara
  constructor(escena, suma) {
    this.k = 0; this.p = Array.from({ length: N }, () => ({ v: 0 })); const g = (this.g = new THREE.BufferGeometry());
    this.pos = new THREE.BufferAttribute(new Float32Array(N * 3), 3); this.col = new THREE.BufferAttribute(new Float32Array(N * 4), 4); this.tam = new THREE.BufferAttribute(new Float32Array(N), 1);
    for (const a of [this.pos, this.col, this.tam]) a.setUsage(THREE.DynamicDrawUsage); g.setAttribute('position', this.pos); g.setAttribute('color', this.col); g.setAttribute('tam', this.tam);
    this.m = new THREE.Points(g, new THREE.ShaderMaterial({ uniforms: { t: { value: brillo() }, h: { value: 700 } }, transparent: true, depthWrite: false, blending: suma ? THREE.AdditiveBlending : THREE.NormalBlending, vertexShader: 'attribute float tam; attribute vec4 color; uniform float h; varying vec4 c; void main(){ c = color; vec4 p = modelViewMatrix * vec4(position, 1.); gl_PointSize = min(420., tam * h / max(.2, -p.z)); gl_Position = projectionMatrix * p; }', fragmentShader: 'uniform sampler2D t; varying vec4 c; void main(){ float a = texture2D(t, gl_PointCoord).a * c.a; if (a < .01) discard; gl_FragColor = vec4(c.rgb, a);\n#include <colorspace_fragment>\n}' }));
    this.m.frustumCulled = false; escena.add(this.m);
  }
  tira(o) { this.k = (this.k + 1) % N; Object.assign(this.p[this.k], { g: 0, roce: 1, crece: 0, a: 1 }, o, { v: o.vida }); }
  paso(dt, alto) {
    this.m.material.uniforms.h.value = alto; let max = 0;
    for (let i = 0; i < N; i++) { const p = this.p[i]; if (p.v <= 0) { if (this.tam.array[i]) this.tam.array[i] = 0; continue; } max = i; p.v -= dt; p.vy -= p.g * dt; const f = Math.exp(-p.roce * dt); p.vx *= f; p.vy *= f; p.vz *= f; p.x += p.vx * dt; p.y += p.vy * dt; p.z += p.vz * dt; p.tam += p.crece * dt; const q = Math.max(0, p.v / p.vida); this.pos.setXYZ(i, p.x, p.y, p.z); this.col.setXYZW(i, p.c[0], p.c[1], p.c[2], p.a * Math.min(1, q * 1.6)); this.tam.array[i] = q > 0 ? p.tam : 0; }
    void max; this.pos.needsUpdate = this.col.needsUpdate = this.tam.needsUpdate = true;
  }
}
const POLVO = [0.72, 0.52, 0.33], HUMO = [0.2, 0.18, 0.17], FUEGO = [1, 0.5, 0.12], CHISPA = [1, 0.82, 0.4], PIEDRA = [0.75, 0.7, 0.62];

export class Efectos {
  constructor(escena, calidad) {
    this.s = escena; this.n = calidad ? 1 : 0.5; this.luz = new Nube(escena, true); this.humo = new Nube(escena, false); this.carteles = []; this.trozos = Array.from({ length: M }, () => ({ v: 0 })); this.kt = 0;
    this.im = new THREE.InstancedMesh(cajaBisel(0.5, 0.5, 0.5, 0.06), new THREE.MeshStandardMaterial({ roughness: 0.85 }), M); this.im.castShadow = true; this.im.frustumCulled = false; this.im.instanceMatrix.setUsage(THREE.DynamicDrawUsage); const c = new THREE.Color(1, 1, 1); for (let i = 0; i < M; i++) { this.im.setColorAt(i, c); this.im.setMatrixAt(i, CERO); } escena.add(this.im);
    this.flash = new THREE.PointLight(0xffa040, 0, 14, 1.6); escena.add(this.flash); this.estrellas = [];
  }
  polvo(p, n = 8, f = 1, c = POLVO) { for (let k = 0; k < n * this.n; k++) { const a = r(0, 6.28), v = r(0.4, 2.2) * f; this.humo.tira({ x: p.x + Math.sin(a) * 0.15, y: p.y + 0.06, z: p.z + Math.cos(a) * 0.15, vx: Math.sin(a) * v, vy: r(0.2, 1.1) * f, vz: Math.cos(a) * v, roce: 3, vida: r(0.4, 0.9), tam: r(0.25, 0.5) * f, crece: 0.9, c, a: 0.34 }); } }
  chispas(p, n = 10, f = 1, c = CHISPA) { for (let k = 0; k < n * this.n; k++) this.luz.tira({ x: p.x, y: p.y, z: p.z, vx: r(-1, 1) * 4.5 * f, vy: r(-0.3, 1) * 4.5 * f, vz: r(-1, 1) * 4.5 * f, g: 9, roce: 1.5, vida: r(0.18, 0.5), tam: r(0.05, 0.12) * (0.7 + f * 0.3), c, a: 1 }); }
  golpe(p, f = 1) { this.luz.tira({ x: p.x, y: p.y, z: p.z, vx: 0, vy: 0, vz: 0, vida: 0.12, tam: 0.7 * f, crece: 4 * f, c: [1, 0.9, 0.65], a: 0.75 }); this.chispas(p, 7 * f, 0.7 * f); }
  astillas(p, n, c, tam = 0.12, vel = 4) { for (let k = 0; k < n; k++) { this.kt = (this.kt + 1) % M; const t = this.trozos[this.kt]; Object.assign(t, { v: r(1.3, 2.4), x: p.x + r(-0.25, 0.25), y: p.y + r(-0.2, 0.3), z: p.z + r(-0.25, 0.25), vx: r(-1, 1) * vel, vy: r(0.3, 1.2) * vel, vz: r(-1, 1) * vel, ax: r(-9, 9), ay: r(-9, 9), rx: r(0, 6), ry: r(0, 6), sx: tam * r(0.3, 0.6), sy: tam * r(0.8, 2.2), sz: tam * r(0.25, 0.6), piso: p.y - 1.2 }); this.im.setColorAt(this.kt, _c.set(c).offsetHSL(0, 0, r(-0.08, 0.08))); } this.im.instanceColor.needsUpdate = true; }
  bum(p) {
    this.flash.position.set(p.x, p.y + 0.8, p.z); this.flash.intensity = 260; const n = this.n;
    for (let k = 0; k < 46 * n; k++) { const a = r(0, 6.28), b = r(-0.2, 1), v = r(2, 8); this.luz.tira({ x: p.x, y: p.y, z: p.z, vx: Math.sin(a) * v, vy: b * v, vz: Math.cos(a) * v, roce: 4, vida: r(0.25, 0.65), tam: r(0.5, 1.2), crece: 1, c: Math.random() < 0.5 ? FUEGO : [1, 0.75, 0.3], a: 0.8 }); }
    for (let k = 0; k < 24 * n; k++) { const a = r(0, 6.28), v = r(0.5, 3); this.humo.tira({ x: p.x, y: p.y + 0.3, z: p.z, vx: Math.sin(a) * v, vy: r(0.8, 3), vz: Math.cos(a) * v, roce: 1.6, vida: r(0.9, 2.1), tam: r(0.7, 1.3), crece: 1.1, c: HUMO, a: 0.42 }); }
    this.chispas(p, 40, 2.2); this.polvo({ x: p.x, y: p.y - 0.4, z: p.z }, 18, 2.2);
  }
  // una llamita: lengüeta que sube y se achica, y de vez en cuando humo
  llama(x, y, z, r0, f = 1) { const a = r(0, 6.28), q = Math.sqrt(Math.random()), d = q * r0, m = 1.25 - q * 0.6; this.luz.tira({ x: x + Math.sin(a) * d, y: y + 0.1 * f, z: z + Math.cos(a) * d, vx: r(-0.2, 0.2) - Math.sin(a) * d * 0.5, vy: r(1.2, 2.6) * f * m, vz: r(-0.2, 0.2) - Math.cos(a) * d * 0.5, roce: 0.7, vida: r(0.3, 0.65), tam: r(0.34, 0.6) * f * m, crece: -0.55 * f, c: Math.random() < 0.7 ? FUEGO : [1, 0.68, 0.22], a: 0.4 }); if (Math.random() < 0.07) this.humo.tira({ x, y: y + 0.6 * f, z, vx: r(-0.2, 0.2), vy: r(0.8, 1.5), vz: r(-0.2, 0.2), roce: 0.5, vida: r(0.8, 1.6), tam: 0.4 * f, crece: 0.6, c: HUMO, a: 0.24 }); }
  fuegos(dt, f, munecos) {
    this.debe = Math.min(3, (this.debe || 0) + dt * 60 * (this.n < 1 ? 0.5 : 1)); while (this.debe >= 1) { this.debe--;
      for (const c of f.charcos) if (c.tipo === 'fuego') for (let k = 0; k < 4; k++) if (Math.random() < Math.min(0.85, c.t * 0.6)) this.llama(c.x, c.y, c.z, c.r * 0.85, 1.25);
      for (const c of f.cosas) if (TIPOS_COSA[c.tipo] === 'brasero' && Math.random() < 0.4) this.llama(c.x, c.y + 0.2, c.z, 0.2, 0.75);
      f.g.forEach((g, i) => { if (g.fl & FL.eliminado || !munecos[i]) return;
        if (g.pf & PF.arde) for (const h of ['spine_02', 'pelvis', 'spine_03']) if (Math.random() < 0.6) { munecos[i].punto(h, _v); this.llama(_v.x, _v.y - 0.1, _v.z, 0.2, 0.9); }
        if (g.pf & PF.furia && Math.random() < 0.6) { munecos[i].punto(al(['spine_03', 'pelvis', 'head']), _v); this.luz.tira({ x: _v.x + r(-0.3, 0.3), y: _v.y + r(-0.3, 0.3), z: _v.z + r(-0.3, 0.3), vx: 0, vy: r(0.6, 1.6), vz: 0, vida: r(0.4, 0.8), tam: r(0.1, 0.22), c: [1, 0.78, 0.2], a: 0.8 }); }
        if (g.pf & PF.borracho && Math.random() < 0.09) { munecos[i].punto('head', _v); this.luz.tira({ x: _v.x + r(-0.2, 0.2), y: _v.y + 0.2, z: _v.z + r(-0.2, 0.2), vx: r(-0.2, 0.2), vy: 0.6, vz: 0, vida: 1, tam: 0.14, c: [0.9, 0.25, 0.5], a: 0.7 }); } });
      f.sogas.forEach((s, i) => { if (s[3] !== 1 || !this.sogas?.[i]) return; const [x, y, z, l] = this.sogas[i], uy = -Math.sqrt(Math.max(0, 1 - s[0] * s[0] - s[1] * s[1])); for (let k = 0; k < 2; k++) { const a = Math.random() * 1.8; void l; this.llama(x + s[0] * a, y + uy * a, z + s[1] * a, 0.12, 0.9); } });
      if (f.lava > -0.9 && Math.random() < 0.8) { const a = r(0, 6.28), d = Math.sqrt(Math.random()) * 13; this.luz.tira({ x: Math.sin(a) * d, y: f.lava + 0.1, z: Math.cos(a) * d, vx: r(-0.4, 0.4), vy: r(1.4, 4), vz: r(-0.4, 0.4), g: 0.4, roce: 0.4, vida: r(0.8, 2.2), tam: r(0.06, 0.2), c: FUEGO, a: 0.95 }); }
      if (f.tronco?.est === 2 && Math.random() < 0.7) this.polvo({ x: f.tronco.x + r(-1.1, 1.1), y: 0, z: f.tronco.z }, 1.2, 0.8);
      if (f.sismo === 2 && Math.random() < 0.5) this.polvo({ x: r(-11, 11), y: 0, z: r(-11, 11) }, 3, 1.1, PIEDRA);
    }
  }
  lava(p, y = -4.6) { const q = { x: p.x, y, z: p.z }; for (let k = 0; k < 40 * this.n; k++) { const a = r(0, 6.28), v = r(0.4, 3); this.luz.tira({ x: q.x, y: q.y, z: q.z, vx: Math.sin(a) * v, vy: r(4, 10), vz: Math.cos(a) * v, g: 11, roce: 0.3, vida: r(0.6, 1.4), tam: r(0.18, 0.5), c: FUEGO, a: 1 }); } for (let k = 0; k < 12; k++) this.humo.tira({ x: q.x + r(-0.5, 0.5), y: q.y + 0.5, z: q.z + r(-0.5, 0.5), vx: 0, vy: r(1, 3), vz: 0, roce: 0.6, vida: r(1, 2.4), tam: r(0.7, 1.3), crece: 0.8, c: HUMO, a: 0.4 }); }
  cartel(p, txt, color = '#ffd24a', esc = 1) {
    if (this.carteles.length > 7) return; const k = txt + color; const t = (letreros[k] ||= lienzo(512, 192, (g, w, h) => { g.font = '900 104px Cinzel, Georgia, serif'; g.textAlign = 'center'; g.textBaseline = 'middle'; g.lineJoin = 'round'; const f = Math.min(1, 470 / g.measureText(txt).width); g.translate(w / 2, h / 2); g.rotate(-0.06); g.scale(f, f); g.lineWidth = 24; g.strokeStyle = '#1c0d06'; g.strokeText(txt, 0, 0); g.fillStyle = color; g.fillText(txt, 0, 0); }));
    const s = new THREE.Sprite(new THREE.SpriteMaterial({ map: t, transparent: true, depthTest: false, depthWrite: false })); s.position.set(p.x, p.y + 0.5, p.z); s.renderOrder = 20; this.s.add(s); this.carteles.push({ s, t: 0, esc });
  }
  paso(dt, alto, f, munecos) {
    this.luz.paso(dt, alto); this.humo.paso(dt, alto); this.flash.intensity = Math.max(0, this.flash.intensity - dt * 900);
    for (let i = this.carteles.length - 1; i >= 0; i--) { const c = this.carteles[i]; c.t += dt; const e = c.esc * (c.t < 0.1 ? 0.5 + c.t * 8 : 1.3 - Math.min(0.3, (c.t - 0.1) * 2)); c.s.scale.set(1.7 * e, 0.64 * e, 1); c.s.position.y += dt * 0.6; c.s.material.opacity = Math.min(1, (0.95 - c.t) * 4); if (c.t > 0.95) { this.s.remove(c.s); c.s.material.dispose(); this.carteles.splice(i, 1); } }
    let algo = false;
    for (let i = 0; i < M; i++) { const t = this.trozos[i]; if (t.v <= 0) continue; algo = true; t.v -= dt; t.vy -= 15 * dt; t.x += t.vx * dt; t.y += t.vy * dt; t.z += t.vz * dt; t.rx += t.ax * dt; t.ry += t.ay * dt; if (t.y < t.piso + 0.75 && t.vy < 0 && t.piso > -1.6) { t.vy *= -0.35; t.vx *= 0.6; t.vz *= 0.6; t.ax *= 0.4; t.ay *= 0.4; t.y = t.piso + 0.75; } const e = t.v <= 0 ? 0 : Math.min(1, t.v * 3); _m.compose(_v.set(t.x, t.y, t.z), _q.setFromEuler(_e.set(t.rx, t.ry, 0)), _w.set(t.sx * e, t.sy * e, t.sz * e)); this.im.setMatrixAt(i, _m); }
    if (algo) this.im.instanceMatrix.needsUpdate = true;
    this.fuegos(dt, f, munecos);
    // estrellitas
    this.t = (this.t || 0) + dt; f.g.forEach((g, i) => { let e = this.estrellas[i]; const ko = g.fl & FL.ko && !(g.fl & FL.eliminado); if (ko && !e) { e = this.estrellas[i] = new THREE.Group(); for (let k = 0; k < 3; k++) { const s = new THREE.Sprite(new THREE.SpriteMaterial({ map: estrella(), transparent: true, depthWrite: false })); s.scale.setScalar(0.24); e.add(s); } this.s.add(e); } if (!e) return; e.visible = !!ko; if (ko) { munecos[i].punto('head', e.position); e.position.y += 0.38; e.children.forEach((s, k) => { const a = this.t * 4 + k * 2.094; s.position.set(Math.sin(a) * 0.32, Math.sin(a * 2) * 0.04, Math.cos(a) * 0.32); }); } });
  }
  // lo que se ve por cada cosa que pasa
  suceso(e, E) {
    const p = e, mio = e.a === E.yo || e.b === E.yo, sac = (x) => { if (mio) E.sacude = Math.min(1.4, Math.max(E.sacude, x)); }, anima = (x) => { E.mundo.animo = Math.min(1.3, E.mundo.animo + x); }, col = e.b >= 0 && E.m[e.b] ? E.m[e.b] : null;
    switch (e.k) {
      case 'golpe': this.golpe(p, 0.8); if (col) col.golpeT = 0.7; sac(0.35); break;
      case 'golpazo': this.golpe(p, 1.7); this.cartel(p, al(['¡PUM!', '¡ZAS!', '¡TOMÁ!', '¡PAF!']), '#ffd24a'); if (col) col.golpeT = 1; sac(0.75); anima(0.3); break;
      case 'patada': this.golpe(p, 1.6); this.cartel(p, al(['¡ESPARTA!', '¡AFUERA!', '¡PUM!']), '#ff7a3c'); if (col) col.golpeT = 1; sac(0.8); anima(0.35); break;
      case 'armazo': this.golpe(p, 1.8); this.cartel(p, al(['¡CRAC!', '¡CLONC!', '¡ZAS!']), '#ffe9b0'); if (col) col.golpeT = 1; sac(0.85); anima(0.3); break;
      case 'barra': this.golpe(p, 1.7); this.cartel(p, '¡TOING!', '#ff9a4a'); if (col) col.golpeT = 1; sac(0.9); anima(0.35); break;
      case 'pinchos': this.golpe(p, 1.2); this.cartel(p, '¡AUCH!', '#ff5a4a'); if (col) col.golpeT = 1; sac(0.8); anima(0.2); break;
      case 'quemado': if (col) col.golpeT = 1; sac(1.1); break;
      case 'tropieza': this.polvo(p, 8, 1); if (mio) sac(0.5); break;
      case 'patina': this.cartel(p, '¡RESBALÓ!', '#e6dc5a', 0.95); anima(0.15); break;
      case 'zancadilla': this.cartel(p, '¡ZANCADILLA!', '#ff9a4a', 1.1); anima(0.2); break;
      case 'pisoton': this.golpe(p, 1.4); this.polvo(p, 8, 1); this.cartel(p, '¡PISOTÓN!', '#ff7a3c', 1.05); if (col) col.golpeT = 1; sac(0.7); anima(0.3); break;
      case 'tronco': this.golpe(p, 1.8); this.cartel(p, '¡BOLICHE!', '#ff9a4a', 1.2); if (col) col.golpeT = 1; sac(1); anima(0.45); break;
      case 'saltaTronco': this.cartel(p, '¡HOP!', '#8fe07a', 1); anima(0.3); break;
      case 'sismo': E.sacude = Math.max(E.sacude, 1); anima(0.4); break;
      case 'prende': for (let k = 0; k < 22 * this.n; k++) this.llama(p.x, p.y, p.z, 1, 1.4); this.flash.position.set(p.x, p.y + 0.8, p.z); this.flash.intensity = Math.max(this.flash.intensity, 110); anima(0.2); break;
      case 'arde': this.cartel(p, '¡SE PRENDIÓ!', '#ff7a2a', 1.1); anima(0.35); sac(0.6); break;
      case 'bebe': this.cartel(p, '¡SALUD!', '#ff7aa8', 1); anima(0.3); break;
      case 'furia': this.chispas(p, 40, 1.4, [1, 0.8, 0.25]); this.cartel(p, '¡FURIA!', '#ffd24a', 1.5); this.flash.position.set(p.x, p.y + 0.6, p.z); this.flash.intensity = 140; anima(1); break;
      case 'cesar': this.chispas(p, 14, 0.7, [1, 0.85, 0.3]); break;
      case 'caida': this.polvo(p, 14, 1.4); this.cartel(p, '¡PLAF!', '#e8d2a8', 0.9); if (col) col.golpeT = 0.8; sac(0.8); anima(0.2); break;
      case 'cae': if (e.v > 4.5 && p.y > -3) { this.polvo(p, 5 + e.v * 0.6, 0.6 + e.v * 0.05); if (e.v > 8) sac(0.3); } break;
      case 'nocaut': this.cartel(p, '¡K.O.!', '#ff4a3a', 1.35); anima(0.6); sac(0.7); break;
      case 'salta': this.polvo(p, 3, 0.6); break;
      case 'manotazo': this.polvo(p, 2, 0.4, PIEDRA); break;
      case 'levanta': if (e.b >= 0) { this.cartel(p, '¡ARRIBA!', '#8fe07a', 0.9); anima(0.35); } break;
      case 'lanza': if (e.b >= 0) { this.cartel(p, '¡A VOLAR!', '#8fe07a'); anima(0.4); } break;
      case 'zafa': this.cartel(p, '¡ZAFÓ!', '#9ad0ff', 0.8); break;
      case 'metal': case 'seRompeArma': this.chispas(p, 14, 1); if (e.k === 'seRompeArma') this.astillas(p, 6, 0x8a8f98, 0.09, 3); break;
      case 'madera': this.astillas(p, 3, 0x9a6a3c, 0.08, 2.4); break;
      case 'rompe': if (e.v === 2) { this.chispas(p, 26, 1.3, FUEGO); this.astillas(p, 6, 0x6a4326, 0.1, 3); } else if (e.v === 1) { this.astillas(p, 14, 0xb9c4d8, 0.12, 3.4); this.polvo(p, 6, 0.8, PIEDRA); } else { this.astillas(p, 18, 0x9a6a3c, 0.17, 3.8); this.polvo(p, 9, 1); } break;
      case 'bum': this.bum(p); this.cartel(p, '¡BUUUM!', '#ff7a2a', 1.7); { const d = E.cam.position.distanceTo(_v.set(p.x, p.y, p.z)); E.sacude = Math.max(E.sacude, 1.3 - d * 0.06); } anima(0.7); break;
      case 'lava': { const y = E.mundo.lava ? E.mundo.lava.position.y + 0.15 : -4.6; this.lava(p, y); if (e.b >= 0) this.cartel({ x: p.x, y: y + 1.4, z: p.z }, '¡FSSS!', '#ff6a1a', 1.5); anima(0.8); sac(0.8); break; }
      case 'vuelve': this.polvo(p, 12, 1.2, [1, 0.95, 0.8]); break;
      case 'corona': this.chispas(p, 30, 0.9, [1, 0.85, 0.3]); this.cartel(p, '¡LA CORONA!', '#ffd24a', 1.2); anima(0.6); break;
      case 'coronaCae': this.chispas(p, 16, 0.9, [1, 0.85, 0.3]); anima(0.4); break;
      case 'punto': this.chispas({ x: p.x, y: p.y + 0.3, z: p.z }, 4, 0.4, [1, 0.85, 0.3]); break;
      case 'catapulta': this.polvo(p, 16, 1.7); this.cartel({ x: p.x, y: 1.4, z: p.z }, '¡FIIIU!', '#ffe27a', 1.3); sac(0.7); anima(0.5); break;
      case 'tiembla': this.polvo({ x: p.x, y: 0, z: p.z }, 10, 1, PIEDRA); break;
      case 'cayoBaldosa': this.polvo({ x: p.x, y: 0, z: p.z }, 18, 1.5, PIEDRA); { const d = E.cam.position.distanceTo(_v.set(p.x, 0, p.z)); E.sacude = Math.max(E.sacude, 0.7 - d * 0.05); } anima(0.2); break;
      case 'campana': E.mundo.tocan(); this.cartel({ x: p.x, y: p.y + 2.4, z: p.z }, '¡TOLÓN!', '#ffd24a', 1.7); this.chispas({ x: p.x, y: p.y + 2.2, z: p.z }, 36, 1.4, [1, 0.85, 0.3]); anima(0.9); break;
      case 'lavaSube': E.sacude = Math.max(E.sacude, 0.8); for (let k = 0; k < 5; k++) { const a = r(0, 6.28); this.lava({ x: Math.sin(a) * r(6, 12), z: Math.cos(a) * r(6, 12) }, 0); } anima(0.5); break;
      case 'tonel': this.polvo(p, 5, 0.9); break;
      case 'columna': this.lava(p); break;
      case 'sogaArde': case 'sogaCorta': if (e.k === 'sogaCorta') { this.cartel(p, '¡CHAC!', '#ff7a2a', 1); this.astillas(p, 8, 0xc89a5a, 0.09, 2.4); } for (let k = 0; k < 14; k++) this.llama(p.x, p.y - 0.3, p.z, 0.2, 1); break;
      case 'cofre': this.chispas({ x: p.x, y: p.y + 0.6, z: p.z }, 20, 0.9, [1, 0.85, 0.3]); break;
      case 'entrega': this.chispas(p, 40, 1.5, [1, 0.85, 0.3]); this.cartel({ x: p.x, y: p.y + 1.6, z: p.z }, '¡ADENTRO!', '#ffd24a', 1.3); anima(0.8); break;
      case 'pasaBomba': if (e.a >= 0) { this.cartel(p, al(['¡TUYA!', '¡TOMÁ!', '¡PASÁ!']), '#ff7a3c', 1.2); sac(0.6); anima(0.25); } this.chispas(p, 12, 0.9, FUEGO); break;
      case 'exploto': this.cartel(p, '¡CHAU!', '#ff4a3a', 1.6); anima(0.8); sac(1); break;
      case 'pinchosSalen': this.chispas({ x: p.x, y: p.y + 0.2, z: p.z }, 5, 0.6); break;
      case 'victoria': case 'ronda': anima(1.2); for (let k = 0; k < 5; k++) this.chispas({ x: p.x + r(-1, 1), y: p.y + r(0.6, 2), z: p.z + r(-1, 1) }, 16, 1.2, [[1, 0.8, 0.2], [1, 0.4, 0.2], [0.5, 0.8, 1]][k % 3]); break;
      default:
    }
  }
}
const al = (l) => l[Math.floor(Math.random() * l.length)], letreros = {}, CERO = new THREE.Matrix4().makeScale(0, 0, 0), _c = new THREE.Color(), _m = new THREE.Matrix4(), _v = new THREE.Vector3(), _w = new THREE.Vector3(), _q = new THREE.Quaternion(), _e = new THREE.Euler();
let est = null; const estrella = () => (est ||= lienzo(64, 64, (g) => { g.translate(32, 32); g.beginPath(); for (let k = 0; k < 10; k++) { const a = k / 10 * 6.2832 - 1.5708, q = k % 2 ? 11 : 27; g.lineTo(Math.cos(a) * q, Math.sin(a) * q); } g.closePath(); g.fillStyle = '#ffd84a'; g.strokeStyle = '#7a4a08'; g.lineWidth = 5; g.lineJoin = 'round'; g.stroke(); g.fill(); }));

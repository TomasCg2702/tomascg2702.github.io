// Junta todo: render, cámara, muñecos y mundo. Recibe fotos y eventos; no sabe si la partida es local o en línea.
import * as THREE from 'three';
import { Mundo } from './mundo.js';
import { Muneco } from './muneco.js';
import { Efectos } from './efectos.js';
import { MAPAS } from '../sim/mapas.js';
import { ALTO } from '../sim/gladiador.js';
import { FL, PF } from '../foto.js';

export class Escena {
  constructor(donde, calidad = 2) {
    this.calidad = calidad;
    const r = (this.r = new THREE.WebGLRenderer({ antialias: calidad > 0, powerPreference: 'high-performance' }));
    r.toneMapping = THREE.ACESFilmicToneMapping; r.toneMappingExposure = 0.95; r.shadowMap.enabled = calidad > 0; r.shadowMap.type = THREE.PCFSoftShadowMap; donde.appendChild(r.domElement);
    this.cam = new THREE.PerspectiveCamera(62, 1, 0.08, 260); this.s = null; this.sacude = 0; this.t = 0; this.rayo = new THREE.Raycaster(); this.dist = 4.2; this.foco = new THREE.Vector3(); this.cabeceo = 0;
    this.ajusta(); addEventListener('resize', () => this.ajusta());
  }
  ajusta() { const w = innerWidth, h = innerHeight; this.r.setPixelRatio(Math.min(devicePixelRatio, [0.75, 1, 1.5][this.calidad])); this.r.setSize(w, h); this.cam.aspect = w / h; this.cam.updateProjectionMatrix(); }
  cambiaCalidad(c) { this.calidad = c; this.r.shadowMap.enabled = c > 0; this.ajusta(); }
  arma(mapaId, gente) {
    this.limpia(); this.s = new THREE.Scene(); this.mapa = MAPAS[mapaId]; this.mundo = new Mundo(this.s, this.mapa, this.r, this.calidad); this.gente = gente; this.ef = new Efectos(this.s, this.calidad); this.ef.sogas = this.mapa.sogas; this.m = gente.map((g, i) => new Muneco(this.s, i, g.color)); this.mundo.hazBases(gente); this.mundo.templa(this.s); this.primera = true; this.fUlt = null;
  }
  limpia() { if (!this.s) return; this.m.forEach((m) => m.quita()); this.mundo.quita(); this.s = null; }
  // yo: índice del que sigue la cámara; mira: {yaw, pitch}
  dibuja(f, dt, yo, mira) {
    if (!this.s) return; this.t += dt;
    f.g.forEach((g, i) => { this.m[i].enSuelo = !(g.fl & (FL.cargado | FL.trepa)); this.m[i].pone(g, dt); });
    this.mundo.pone(f, dt, this.m, this.cam); this.camara(f, dt, yo, mira); this.ef.paso(dt, this.r.domElement.height * 0.9, f, this.m); this.r.render(this.s, this.cam);
  }
  camara(f, dt, yo, mira) {
    const c = this.cam;
    if (mira.fija) { c.position.copy(mira.p); c.lookAt(mira.q.x, mira.q.y, mira.q.z); return; }
    const g = f.g[yo] || f.g[0], flojo = g.fl & (FL.ko | FL.flojo), alto = flojo ? 0.55 : 0.78;
    _q.set(g.x, Math.max(g.y, (this.mapa.muere || -4)) + alto, g.z);
    if (this.primera || this.foco.distanceTo(_q) > 9) { this.foco.copy(_q); this.primera = false; } else { const k = 1 - Math.exp(-dt * 13), ky = 1 - Math.exp(-dt * 8); this.foco.x += (_q.x - this.foco.x) * k; this.foco.z += (_q.z - this.foco.z) * k; this.foco.y += (_q.y - this.foco.y) * ky; }
    const p = mira.pitch, y = mira.yaw, L = 4.3 + (g.fl & FL.carga ? 0.8 : 0); // atrás y un poco al costado
    _d.set(-Math.sin(y) * Math.cos(p), Math.sin(p) + 0.2, -Math.cos(y) * Math.cos(p)); const lado = 0.42; _o.copy(this.foco); _o.x -= Math.cos(y) * lado; _o.z += Math.sin(y) * lado; _d.normalize();
    this.rayo.set(_o, _d); this.rayo.far = L + 0.3; let l = L; const h = this.rayo.intersectObjects(this.mundo.choca, false)[0]; if (h) l = Math.max(0.9, h.distance - 0.25);
    const r = this.mapa.radio - 0.4; for (let k = 0; k < 6 && l > 1; k++) { _q.copy(_o).addScaledVector(_d, l); if (Math.hypot(_q.x, _q.z) > r) l *= 0.86; }
    this.dist += (l - this.dist) * (l < this.dist ? 1 : 1 - Math.exp(-dt * 5)); c.position.copy(_o).addScaledVector(_d, this.dist); c.position.y = Math.max(this.mapa.piso < 0 ? -4.2 : f.lava != null ? Math.max(0.15, f.lava + 0.5) : 0.15, c.position.y);
    if (f.sismo === 2) this.sacude = Math.max(this.sacude, 0.75);
    this.sacude = Math.max(0, this.sacude - dt * 2.4); const s = this.sacude * this.sacude * 0.22; c.position.x += Math.sin(this.t * 71) * s; c.position.y += Math.sin(this.t * 83) * s; _q.copy(_o).addScaledVector(_d, -6); c.lookAt(_q); c.rotation.z += Math.sin(this.t * 61) * s * 0.12;
    const ab = 62 + Math.min(22, Math.max(0, 1 - c.aspect) * 40) + (g.fl & FL.corre ? 7 : 0); if (Math.abs(c.fov - ab) > 0.05) { c.fov += (ab - c.fov) * (1 - Math.exp(-dt * 5)); c.updateProjectionMatrix(); } // corriendo se abre un poco
    // la cámara acompaña el equilibrio, y con vino encima da vueltas
    const cae = flojo ? 0 : g.bl || 0; this.ladeo = (this.ladeo || 0) + (cae * 0.07 + (g.pf & PF.borracho ? Math.sin(this.t * 1.7) * 0.075 : 0) - (this.ladeo || 0)) * Math.min(1, dt * 5); c.rotation.z += this.ladeo; void ALTO;
  }
}
const _q = new THREE.Vector3(), _d = new THREE.Vector3(), _o = new THREE.Vector3();

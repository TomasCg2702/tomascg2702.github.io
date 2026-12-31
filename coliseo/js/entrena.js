// Entrenamiento: una mecánica por vez, y se tacha sola cuando te sale.
import { FL } from './foto.js';
import { MAPAS } from './sim/mapas.js';
import { ALTO } from './sim/gladiador.js';
const N = MAPAS.torre.niveles, k = (t) => `<kbd>${t}</kbd>`;
const pasos = (s, g) => { const b = g.pf & 3; if ((s.a || 0) & ~b) { const l = s.a & 1 ? 0 : 1; s.n = l !== s.l ? (s.n || 0) + 1 : 0; s.l = l; } s.a = b; return s.n || 0; };
const PASOS = [
  ['Caminá pie por pie', `Tocá ${k('A')}, después ${k('D')}, después ${k('A')}… Mientras apretás, ese pie está en el aire`, { cuadro: (s, f, g) => pasos(s, g) >= 8 }],
  ['Corré', `Mantené ${k('W')} para inclinarte y seguí alternando ${k('A')} y ${k('D')}. Si caés, ${k('S')}`, { cuadro: (s, f, g, dt) => { const v = s.x == null ? 0 : Math.hypot(g.x - s.x, g.z - s.z) / Math.max(dt, 1e-3); s.x = g.x; s.z = g.z; s.v = (s.v || 0) + (v - (s.v || 0)) * Math.min(1, dt * 4); s.t = (s.t || 0) + (s.v > 2.6 && v < 12 ? dt : 0); return s.t > 1.8; } }],
  ['Dale tres piñas al muñeco', 'Toques cortos de clic izquierdo y derecho, sin parar', { ev: (e, yo) => e.k === 'golpazo' && e.a === yo }],
  ['Patealo', k('C'), { ev: (e, yo) => e.k === 'patada' && e.a === yo }],
  ['Levantalo', 'Pegate a él y mantené los dos clics', { ev: (e, yo) => e.k === 'levanta' && e.a === yo && e.b >= 0 }],
  ['Revolealo', 'Soltá los clics', { ev: (e, yo) => e.k === 'lanza' && e.a === yo && e.b >= 0 }],
  ['Agarrá un arma y pegale', `${k('F')} cerca de un arma, clic derecho para pegar`, { ev: (e, yo) => e.k === 'armazo' && e.a === yo }],
  ['Saltá el tronco', `Parate en la franja roja y levantá un pie, ${k('A')} o ${k('D')}, justo cuando llega`, { tronco: true, ev: (e, yo) => e.k === 'saltaTronco' && e.b === yo }],
  ['Trepá al segundo piso', `Subí la escalera, pegate a la pared y mantené los dos clics y ${k('W')}`, { cuadro: (s, f, g) => g.y > N.N2 + 0.6 && Math.max(Math.abs(g.x), Math.abs(g.z)) < N.R2 + 0.3 }],
  ['Ponete la corona', 'Trepá a la cima y saltá la barra cuando pase', { cuadro: (s, f, g) => !!(g.fl & FL.corona) }],
];
export class Entrena {
  constructor(el) { this.el = el; this.i = 0; this.s = {}; this.muestra(); }
  muestra() { this.el.innerHTML = PASOS.map(([t, c], i) => `<li class="${i < this.i ? 'ya' : i === this.i ? 'ahora' : ''}">${i < this.i ? '✓ ' : ''}${t}${i === this.i ? `<small>${c}</small>` : ''}</li>`).join('') + (this.i >= PASOS.length ? '<li class="ahora">¡Listo para la arena!<small>Apretá Esc y elegí Salir para jugar en serio</small></li>' : `<li><small>${k('N')} para saltear este paso</small></li>`); }
  sigue() { this.i++; this.s = {}; this.muestra(); }
  saltea() { if (this.i < PASOS.length) this.sigue(); }
  suceso(e, yo) { const p = PASOS[this.i]; if (p?.[2].ev?.(e, yo)) this.sigue(); }
  // el muñeco siempre queda a mano, sano y mirando
  acerca(P, dt) {
    const j = P.j, a = j?.g[P.yo], b = j?.g[1 - P.yo]; if (!a || !b || j.fase !== 'juego') return; const p = a.pos(), q = b.pos(), lejos = Math.hypot(p.x - q.x, p.z - q.z) > 6.5 || Math.abs(p.y - q.y) > 1.6; if (this.i > 6) return;
    this.t = !this.ya || (lejos && a.piso && !a.ko && !b.cargadoPor) ? (this.t || 0) + dt : 0; if (this.t < (this.ya ? 2.2 : 0.2)) return; this.ya = true; this.t = 0; const s = Math.sin(a.in.yaw), c = Math.cos(a.in.yaw);
    for (const [d, l] of [[2.6, 0], [2.4, 1.6], [2.4, -1.6], [0, 2.4], [0, -2.4], [-2.4, 0]]) { const x = p.x + s * d + c * l, z = p.z + c * d - s * l; if (Math.hypot(x, z) > j.mapa.radio - 1) continue; const y = j.sueloEn(x, z, p.y + 0.3); if (y == null || Math.abs(y - (p.y - ALTO)) > 0.5) continue; b.reinicia({ x, y: y + 0.03, z }, Math.atan2(p.x - x, p.z - z)); b.in.yaw = Math.atan2(p.x - x, p.z - z); j.ev('vuelve', { x, y, z }); return; }
  }
  // sin sustos: el tronco viene solo cuando toca aprenderlo, y siempre por tu lado
  azotes(P) { const j = P.j; if (!j?.tronco) return; j.sismo.t = 60; const z = j.tronco, p = j.g[P.yo].pos(); if (z.est === 0) z.t = PASOS[this.i]?.[2].tronco ? Math.min(z.t, 1) : 60; else if (z.est === 1 && z.t > 1.5) z.x = Math.sign(p.x || 1) * Math.abs(z.x); }
  pone(f, P, dt) { this.acerca(P, dt); this.azotes(P); const p = PASOS[this.i], g = f.g[P.yo]; if (g && f.fase === 'juego' && p?.[2].cuadro?.(this.s, f, g, dt)) this.sigue(); }
}

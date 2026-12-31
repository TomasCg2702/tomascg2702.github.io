// Entrenamiento: una mecánica por vez, y se tacha sola cuando te sale.
import { FL } from './foto.js';
import { MAPAS } from './sim/mapas.js';
import { ALTO } from './sim/gladiador.js';
const N = MAPAS.torre.niveles, k = (t) => `<kbd>${t}</kbd>`;
const PASOS = [
  ['Caminá', `${k('W')} ${k('A')} ${k('S')} ${k('D')} y el mouse para mirar`, { cuadro: (s, f, g, dt) => { s.n = (s.n || 0) + (Math.hypot(g.x - (s.x ?? g.x), g.z - (s.z ?? g.z)) > 0.02 ? dt : 0); s.x = g.x; s.z = g.z; return s.n > 1.2; } }],
  ['Dale tres piñas al muñeco', 'Toques cortos de clic izquierdo y derecho', { ev: (e, yo) => e.k === 'golpazo' && e.a === yo }],
  ['Patealo', k('F'), { ev: (e, yo) => e.k === 'patada' && e.a === yo }],
  ['Levantalo', 'Pegate a él y mantené los dos clics', { ev: (e, yo) => e.k === 'levanta' && e.a === yo && e.b >= 0 }],
  ['Revolealo', 'Soltá los clics', { ev: (e, yo) => e.k === 'lanza' && e.a === yo && e.b >= 0 }],
  ['Agarrá un arma y pegale', `${k('E')} cerca de un arma, clic derecho para pegar`, { ev: (e, yo) => e.k === 'armazo' && e.a === yo }],
  ['Trepá al segundo piso', `Subí la escalera, pegate a la pared y mantené los dos clics y ${k('W')}`, { cuadro: (s, f, g) => g.y > N.N2 + 0.6 && Math.max(Math.abs(g.x), Math.abs(g.z)) < N.R2 + 0.3 }],
  ['Ponete la corona', 'Trepá a la cima y saltá el tronco cuando pase', { cuadro: (s, f, g) => !!(g.fl & FL.corona) }],
];
export class Entrena {
  constructor(el) { this.el = el; this.i = 0; this.s = {}; this.muestra(); }
  muestra() { this.el.innerHTML = PASOS.map(([t, c], i) => `<li class="${i < this.i ? 'ya' : i === this.i ? 'ahora' : ''}">${i < this.i ? '✓ ' : ''}${t}${i === this.i ? `<small>${c}</small>` : ''}</li>`).join('') + (this.i >= PASOS.length ? '<li class="ahora">¡Listo para la arena!<small>Apretá Esc y elegí Salir para jugar en serio</small></li>' : `<li><small>${k('N')} para saltear este paso</small></li>`); }
  sigue() { this.i++; this.s = {}; this.muestra(); }
  saltea() { if (this.i < PASOS.length) this.sigue(); }
  suceso(e, yo) { const p = PASOS[this.i]; if (p?.[2].ev?.(e, yo)) this.sigue(); }
  // el muñeco siempre queda a mano, sano y mirando
  acerca(P, dt) {
    const j = P.j, a = j?.g[P.yo], b = j?.g[1 - P.yo]; if (!a || !b || j.fase !== 'juego') return; const p = a.pos(), q = b.pos(), lejos = Math.hypot(p.x - q.x, p.z - q.z) > 6.5 || Math.abs(p.y - q.y) > 1.6; if (this.i > 5) return;
    this.t = !this.ya || (lejos && a.piso && !a.ko && !b.cargadoPor) ? (this.t || 0) + dt : 0; if (this.t < (this.ya ? 2.2 : 0.2)) return; this.ya = true; this.t = 0; const s = Math.sin(a.in.yaw), c = Math.cos(a.in.yaw);
    for (const [d, l] of [[2.6, 0], [2.4, 1.6], [2.4, -1.6], [0, 2.4], [0, -2.4], [-2.4, 0]]) { const x = p.x + s * d + c * l, z = p.z + c * d - s * l; if (Math.hypot(x, z) > j.mapa.radio - 1) continue; const y = j.sueloEn(x, z, p.y + 0.3); if (y == null || Math.abs(y - (p.y - ALTO)) > 0.5) continue; b.reinicia({ x, y: y + 0.03, z }, Math.atan2(p.x - x, p.z - z)); b.in.yaw = Math.atan2(p.x - x, p.z - z); j.ev('vuelve', { x, y, z }); return; }
  }
  pone(f, P, dt) { this.acerca(P, dt); const p = PASOS[this.i], g = f.g[P.yo]; if (g && f.fase === 'juego' && p?.[2].cuadro?.(this.s, f, g, dt)) this.sigue(); }
}

// Entrenamiento: una mecánica por vez, y se tacha sola cuando te sale.
import { FL, PF } from './foto.js';
import { MAPAS } from './sim/mapas.js';
import { ALTO } from './sim/gladiador.js';
const N = MAPAS.torre.niveles, k = (t) => `<kbd>${t}</kbd>`;
const PASOS = [
  ['Caminá y corré un poco', `${k('W')} ${k('A')} ${k('S')} ${k('D')}, y con el mouse mirás. Mantené ${k('Shift')} para correr`, { cuadro: (s, f, g, dt) => { if (s.x != null) s.d = (s.d || 0) + Math.min(0.5, Math.hypot(g.x - s.x, g.z - s.z)); s.x = g.x; s.z = g.z; s.c = (s.c || 0) + (g.fl & FL.corre ? dt : 0); return s.d > 7 && s.c > 0.6; } }],
  ['Levantá los brazos', 'Mantené <b>los dos clics</b> y mirá para arriba: los brazos te siguen', { cuadro: (s, f, g, dt, yo) => { s.t = (s.t || 0) + (yo && yo.L && yo.R && yo.pitch > 0.35 ? dt : 0); return s.t > 0.5; } }],
  ['Dale tres piñas al muñeco', 'Toques cortos de clic izquierdo y derecho, sin parar', { ev: (e, yo) => e.k === 'golpazo' && e.a === yo }],
  ['Patealo', k('C'), { ev: (e, yo) => e.k === 'patada' && e.a === yo }],
  ['Levantalo', 'Pegate a él y mantené los dos clics', { ev: (e, yo) => e.k === 'levanta' && e.a === yo && e.b >= 0 }],
  ['Revolealo', 'Mirá al frente o arriba y soltá los clics', { ev: (e, yo) => e.k === 'lanza' && e.a === yo && e.b >= 0 }],
  ['Agarrá un arma y pegale', `${k('F')} cerca de un arma, clic derecho para pegar`, { ev: (e, yo) => e.k === 'armazo' && e.a === yo }],
  ['Saltá el tronco', `Parate en la franja roja y dale a ${k('Espacio')} justo cuando llega`, { tronco: true, ev: (e, yo) => e.k === 'saltaTronco' && e.b === yo }],
  ['Trepá al segundo piso', `Subí la escalera, saltá contra la pared con <b>los dos clics</b> apretados, y ${k('W')} o mirá para abajo`, { cuadro: (s, f, g) => g.y > N.N2 + 0.6 && Math.max(Math.abs(g.x), Math.abs(g.z)) < N.R2 + 0.3 }],
  ['Colgate de una soga y trepala', `Saltá con <b>los dos clics</b> apretados. Mirá para arriba, mantené ${k('W')}, y subí mano por mano: soltá un clic, volvé a apretarlo, y después el otro`, { cuadro: (s, f, g) => { if (!(g.pf & PF.soga)) { s.y = null; return false; } s.y = Math.min(s.y ?? g.y, g.y); return g.y > s.y + 1.3; } }],
  ['Hamacate y saltá', `Mirá derecho, ${k('W')} y ${k('S')} para tomar envión, y ${k('Espacio')} para salir volando`, { cuadro: (s, f, g) => { if (g.pf & PF.soga) s.c = f.t; else if (s.c && f.t - s.c < 0.4 && s.x != null && f.t > s.t0 && Math.hypot(g.x - s.x, g.z - s.z) / (f.t - s.t0) > 2) return true; s.x = g.x; s.z = g.z; s.t0 = f.t; return false; } }],
  ['Ponete la corona', 'Está arriba de todo. Trepá, o volá en una catapulta', { ev: (e, yo) => e.k === 'corona' && e.a === yo }],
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
  pone(f, P, dt) { this.acerca(P, dt); this.azotes(P); const p = PASOS[this.i], g = f.g[P.yo]; if (g && f.fase === 'juego' && p?.[2].cuadro?.(this.s, f, g, dt, P.j?.g[P.yo]?.in)) this.sigue(); }
}

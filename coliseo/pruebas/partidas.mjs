// Juega partidas enteras entre bots, sin gráficos, y avisa si algo se rompe.
//   node pruebas/partidas.mjs [cuántas] [mapa] [jugadores]
import R from '../vendor/rapier/rapier.js';
import { Juego } from '../js/sim/juego.js';
import { JUEGOS, MAPAS } from '../js/sim/mapas.js';
import { METAS } from '../js/sim/modos.js';
await R.init();
const [n = 6, mapa = 'todos', cuantos = 0, semilla0 = 1] = process.argv.slice(2).map((x) => (isNaN(x) ? x : +x));
let mal = 0; const total = {};
for (let s = 0; s < n; s++) {
  const mp = mapa === 'todos' ? JUEGOS[s % JUEGOS.length] : mapa, k = cuantos || [2, 3, 4, 6][(s >> 1) % 4], eq = k >= 4 && s % 3 === 0;
  const j = new Juego(R, { mapa: mp, ...METAS[mp].largo, semilla: s + semilla0 }, Array.from({ length: k }, (_, i) => ({ nom: 'B' + i, bot: true, nivel: (s + i) % 3, eq: eq ? i % 2 : -1 })));
  const ev = {}, t0 = performance.now(); let estira = 0, vmax = 0, quieto = 0;
  const lim = 900 * 60, tR = []; let r0 = 0;
  while (j.fase !== 'fin' && j.tick < lim) {
    j.paso();
    for (const e of j.eventos) { ev[e.k] = (ev[e.k] || 0) + 1; if (e.k === 'ronda' || e.k === 'victoria') { tR.push((j.t - r0 - 3).toFixed(0)); r0 = j.t + 3.6; } } j.eventos.length = 0;
    if (j.tick % 10 === 0) for (const g of j.g) if (!g.eliminado) { const d = Math.hypot(g.pos(0).x - g.pos(1).x, g.pos(0).y - g.pos(1).y, g.pos(0).z - g.pos(1).z); estira = Math.max(estira, d); vmax = Math.max(vmax, Math.hypot(...Object.values(g.vel()))); }
  }
  const ms = (performance.now() - t0) / j.tick, probs = [];
  if (j.fase !== 'fin') probs.push('NO TERMINÓ');
  if (j.rescates) probs.push('rescates ' + j.rescates);
  if (estira > 0.62) probs.push('estirado ' + estira.toFixed(2));
  if (probs.length) mal++;
  for (const x in ev) total[x] = (total[x] || 0) + ev[x];
  console.log(`${mp} x${k}${eq ? ' equipos' : ''} s${s + semilla0}: ${(j.t).toFixed(0)}s, ${ms.toFixed(2)} ms/paso, gana ${j.ganador?.i}, ${j.g.map((g) => MAPAS[mp].modo && j.modo.rondas ? g.rondas : g.puntos.toFixed(0)).join('/')} rondas de ${tR.join('/')} s, vmax ${vmax.toFixed(0)} ${probs.join(', ')} ${process.env.EV ? JSON.stringify(ev) : ''}`);
  j.destruye(); void quieto;
}
console.log(Object.entries(total).sort((a, b) => b[1] - a[1]).map(([k, v]) => k + ' ' + v).join(', '));
console.log(mal ? `MAL: ${mal} de ${n}` : `BIEN: ${n} partidas`);
process.exit(mal ? 1 : 0);

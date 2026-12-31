// Partidas por equipos entre bots, en todos los juegos: que terminen, que gane un equipo y cuánto se pegan sin querer los compañeros.
import R from '../vendor/rapier/rapier.js';
import { Juego } from '../js/sim/juego.js';
import { JUEGOS } from '../js/sim/mapas.js';
import { METAS } from '../js/sim/modos.js';
await R.init(); let mal = 0; const [n = 1, s0 = 1, ...cuales] = process.argv.slice(2);
for (const mapa of cuales.length ? cuales : JUEGOS) for (let k = 0; k < +n; k++) {
  const M = METAS[mapa].corto, total = 3 + ((k + +s0) % 4), gente = Array.from({ length: total }, (_, i) => ({ nom: 'B' + i, bot: true, nivel: 1 + (k % 2), eq: i % 2, color: 0 })), j = new Juego(R, { mapa, meta: M.meta, tiempo: M.tiempo, semilla: s0 * 100 + k }, gente); let t = 0, amigo = 0, golpes = 0;
  for (; t < 60 * 420 && j.fase !== 'fin'; t++) { j.paso(); for (const e of j.eventos) if (e.k === 'golpazo' && e.a >= 0 && e.b >= 0) { golpes++; if (gente[e.a].eq === gente[e.b].eq) amigo++; } j.eventos.length = 0; }
  const i = j.ganador?.i ?? j.ganador, ok = j.fase === 'fin' && i >= 0 && gente[i].eq >= 0; if (!ok) mal++;
  console.log(ok ? 'bien' : 'MAL', mapa, total, 'jug', (t / 60).toFixed(0) + 's', 'gana equipo', gente[i]?.eq, 'puntos', j.g.map((x) => (j.modo.rondas ? x.rondas : Math.floor(x.puntos))).join('/'), 'golpazos', golpes, 'a compañeros', amigo); j.destruye();
}
console.log(mal ? 'MAL: ' + mal : 'BIEN'); process.exit(mal ? 1 : 0);

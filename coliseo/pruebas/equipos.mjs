// Partidas por equipos entre bots: que terminen, que gane un equipo y que los compañeros no se puntúen en contra.
import R from '../vendor/rapier/rapier.js';
import { Juego } from '../js/sim/juego.js';
await R.init(); let mal = 0; const n = +(process.argv[2] || 3), s0 = +(process.argv[3] || 1);
for (const mapa of ['torre', 'foso']) for (let k = 0; k < n; k++) {
  const total = 3 + ((k + s0) % 4), gente = Array.from({ length: total }, (_, i) => ({ nom: 'B' + i, bot: true, nivel: 1 + (k % 2), eq: i % 2, color: 0 })), j = new Juego(R, { mapa, meta: mapa === 'torre' ? 12 : 2, tiempo: 300, semilla: s0 * 100 + k }, gente); let t = 0, amigo = 0, golpes = 0;
  for (; t < 60 * 420 && j.fase !== 'fin'; t++) { j.paso(); for (const e of j.eventos) if (e.k === 'golpazo' && e.a >= 0 && e.b >= 0) { golpes++; if (gente[e.a].eq === gente[e.b].eq) amigo++; } j.eventos.length = 0; }
  const g = j.ganador, i = typeof g === 'number' ? g : g?.i, puntos = j.g.map((x) => mapa === 'torre' ? x.puntos.toFixed(0) : x.rondas); const ok = j.fase === 'fin' && i >= 0; if (!ok) mal++; console.log(ok ? 'bien' : 'MAL', mapa, total, 'jug', (t / 60).toFixed(0) + 's', 'gana equipo', gente[i]?.eq, 'puntos', puntos.join('/'), 'golpazos', golpes, 'a compañeros', amigo); j.destruye();
}
console.log(mal ? 'MAL: ' + mal : 'BIEN'); process.exit(mal ? 1 : 0);

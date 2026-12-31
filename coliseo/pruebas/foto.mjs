import R from '../vendor/rapier/rapier.js';
import { Juego } from '../js/sim/juego.js';
import { JUEGOS } from '../js/sim/mapas.js';
import { saca, empaca, abre } from '../js/foto.js';
await R.init(); let mal = 0;
for (const mapa of JUEGOS) {
  const j = new Juego(R, { mapa }, Array.from({ length: 6 }, (_, i) => ({ nom: 'x' + i, bot: true, nivel: 2 }))); let max = 0, mp = 0, mq = 0;
  for (let k = 0; k < 3000; k++) {
    j.paso(); j.eventos.length = 0; if (k % 7) continue;
    const a = saca(j), b = empaca(a), c = abre(b); max = Math.max(max, b.byteLength);
    a.g.forEach((g, i) => { const h = c.g[i]; if (!g.fl || !(g.fl & 1)) mp = Math.max(mp, Math.abs(g.x - h.x), Math.abs(g.y - h.y), Math.abs(g.z - h.z)); for (let q = 0; q < 44; q += 4) { let d = 0; for (let e = 0; e < 4; e++) d += g.q[q + e] * h.q[q + e]; mq = Math.max(mq, 1 - Math.abs(d)); } if (g.fl !== h.fl || g.arma !== h.arma) mal++; });
    if ((a.lava == null) !== (c.lava == null) || Math.abs((a.lava ?? 0) - (c.lava ?? 0)) > 0.003 || a.bomba?.de !== c.bomba?.de || a.sogas.some((s, i) => s[3] !== c.sogas[i][3])) mal++;
    if (a.cosas.length !== c.cosas.length || a.fase !== c.fase || a.bald.length !== c.bald.length) mal++;
  }
  console.log(mapa, 'bytes máx', max, 'error pos', mp.toFixed(4), 'giro', mq.toFixed(6)); if (mp > 0.003 || mq > 0.0005) mal++;
}
console.log(mal ? 'MAL ' + mal : 'BIEN'); process.exit(mal ? 1 : 0);

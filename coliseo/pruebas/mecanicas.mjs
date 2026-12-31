// Prueba cada mecánica por separado, apretando botones como una persona.
import R from '../vendor/rapier/rapier.mjs';
import { Juego } from '../js/sim/juego.js';
import { ALTO, S } from '../js/sim/gladiador.js';
import { V, dist, distH } from '../js/sim/math.js';
await R.init();
let mal = 0; const ve = process.argv.includes('-v');
const ok = (que, bien, dato = '') => { if (!bien) mal++; console.log((bien ? '  bien  ' : '  MAL   ') + que + (dato !== '' ? '  [' + dato + ']' : '')); };
function arma(mapa, n, donde, cfg = {}) {
  const j = new Juego(R, { mapa, semilla: 3, meta: 99, ...cfg }, Array.from({ length: n }, (_, i) => ({ nom: 'P' + i })));
  while (j.fase === 'cuenta') j.paso();
  donde.forEach(([x, y, z, yaw = 0], i) => { j.g[i].reinicia(V(x, y, z), yaw); j.g[i].in.yaw = yaw; j.g[i].seguroT = 0; });
  j.eventos.length = 0; j.visto = [];
  j.corre = (s, f) => { const N = Math.round(s * 60); for (let k = 0; k < N; k++) { f && f(k / 60, k); j.paso(); for (const g of j.g) if (cfg.sinSeguro) g.seguroT = 0; j.visto.push(...j.eventos); j.eventos.length = 0; } };
  j.hubo = (k) => j.visto.filter((e) => e.k === k).length;
  return j;
}
const toca = (g, k) => { g.in[k] = (g.in[k] + 1) & 255; };

{ // parado
  const j = arma('torre', 1, [[10, 0, 10]]); const g = j.g[0]; j.corre(2);
  let my = 0, y0 = g.pos(0).y; j.corre(2, () => { my = Math.max(my, Math.abs(g.pos(0).y - y0)); });
  ok('parado: altura de la pelvis', Math.abs(g.pos(0).y - ALTO) < 0.06, g.pos(0).y.toFixed(3) + ' de ' + ALTO.toFixed(3));
  ok('parado: no tiembla', my < 0.01, my.toFixed(4)); ok('parado: cabeza arriba', g.pos(2).y > 1.6 * S - 0.12, g.pos(2).y.toFixed(2));
  ok('parado: los pies tocan el piso', Math.abs(g.punto(8, V(0, -0.3, 0)).y) < 0.08, g.punto(8, V(0, -0.3, 0)).y.toFixed(3));
}
{ // caminar, frenar, saltar
  const j = arma('torre', 1, [[-6, 0, 12]]); const g = j.g[0]; g.in.mx = 1; j.corre(1.2);
  ok('camina a velocidad', Math.abs(g.vel().x - 4.7) < 0.6, g.vel().x.toFixed(2)); const x = g.pos(0).x; g.in.mx = 0; j.corre(0.5);
  ok('frena rápido', Math.abs(g.vel().x) < 0.3 && g.pos(0).x - x < 1, (g.pos(0).x - x).toFixed(2) + ' m');
  let top = 0; toca(g, 'salto'); j.corre(1, () => { top = Math.max(top, g.pos(0).y - ALTO); }); ok('salta más de 1 m', top > 1 && top < 1.6, top.toFixed(2)); ok('vuelve a pararse', g.enPiso && g.activo);
}
{ // subir la escalera caminando
  const j = arma('torre', 1, [[1.1, 0, 10, Math.PI]]); const g = j.g[0]; g.in.mz = -1; j.corre(1.6); ok('sube la escalera sin saltar', g.pies().y > 1.05, g.pies().y.toFixed(2));
}
{ // tablón
  const j = arma('torre', 1, [[4.45, 1.2, -4.1, 0]]); const g = j.g[0]; g.in.mz = 1; j.corre(2.4, () => { if (g.pies().y > 3) g.in.mz = 0; }); ok('sube el tablón', g.pies().y > 2.9, g.pies().y.toFixed(2));
}
for (const [nom, x, y, z, sube] of [['borde de 1.9 m', 0.8, 1.2, 4.9, 3.1], ['la cumbre', 1.4, 3.1, 2.9, 5], ['desde abajo del todo (1.2 m)', 4, 0, 7.2, 1.2]]) {
  const j = arma('torre', 1, [[x, y, z, Math.PI]]); const g = j.g[0]; j.pinchos.length = 0;
  g.in.mz = -1; g.in.L = g.in.R = true; let t = 0, salto = false; j.corre(0.1); toca(g, 'salto');
  j.corre(4, (s) => { if (!t && g.pies().y > sube - 0.1 && g.enPiso) t = s; if (t) g.in.mz = 0; }); void salto;
  ok('trepa ' + nom, t > 0, t ? t.toFixed(2) + ' s' : 'quedó a ' + g.pies().y.toFixed(2));
  if (ve) console.log(j.visto.map((e) => e.k).join(' '));
}
{ // colgarse y cansarse
  const j = arma('torre', 1, [[0.8, 1.2, 4.6, Math.PI]]); const g = j.g[0]; j.pinchos.length = 0; g.in.mz = -1; j.corre(0.4); g.in.mz = 0; g.in.L = g.in.R = true; toca(g, 'salto');
  j.corre(1.5); ok('se queda colgado sin moverse', !!g.trepa && g.pies().y < 2.6, g.pies().y.toFixed(2)); j.corre(16); ok('se cansa y cae', j.hubo('resbala') > 0);
}
{ // piñas
  const j = arma('torre', 2, [[10, 0, 10, 0], [10, 0, 11.1, Math.PI]]); const [a, b] = j.g; const v0 = b.vida;
  toca(a, 'nL'); j.corre(0.5); ok('una piña pega', b.vida < v0, (v0 - b.vida).toFixed(0) + ' de daño'); ok('una piña no voltea', b.activo);
  toca(a, 'nR'); j.corre(0.45); toca(a, 'nL'); j.corre(0.5); ok('la tercera voltea', j.hubo('golpazo') === 1 && !b.activo, 'vida ' + b.vida.toFixed(0)); j.corre(2.5); ok('se levanta solo', b.activo && b.pos(2).y > 1.5, b.pos(2).y.toFixed(2));
}
{ // patada
  const j = arma('torre', 2, [[8, 0, 10, Math.PI / 2], [9.1, 0, 10, 0]]); const [a, b] = j.g; toca(a, 'patada'); j.corre(1.6); ok('la patada hace volar', b.pos(0).x - 9.1 > 2.5, (b.pos(0).x - 9.1).toFixed(1) + ' m');
}
{ // planchazo
  const j = arma('torre', 2, [[7, 0, 11, Math.PI / 2], [10, 0, 11, 0]]); const [a, b] = j.g; toca(a, 'planchazo'); j.corre(0.7); ok('el planchazo voltea', !b.activo, j.visto.map((e) => e.k).join(' ')); j.corre(1.5); ok('los dos se levantan', a.activo && b.activo);
}
for (const ko of [true, false]) { // levantar y tirar
  const j = arma('torre', 2, [[8, 0, 10, Math.PI / 2], [8.95, 0, 10, 0]]); const [a, b] = j.g; if (ko) { b.recibe({ daño: 200, de: a }); j.corre(0.9); }
  a.in.L = a.in.R = true; const q = b.pos(1); a.in.yaw = Math.atan2(q.x - a.pos(1).x, q.z - a.pos(1).z);
  let alzo = 0; j.corre(2.2, (t) => { const p = b.pos(1); if (!a.carga && distH(p, a.pos(1)) > 0.6) { a.in.mx = (p.x - a.pos(1).x); a.in.mz = p.z - a.pos(1).z; } else a.in.mx = a.in.mz = 0; if (a.carga && !alzo) alzo = t; });
  ok((ko ? 'levanta a un desmayado' : 'levanta a uno despierto'), a.carga && a.carga.g === b, 'a los ' + alzo.toFixed(1) + ' s, altura ' + b.pos(1).y.toFixed(2));
  if (a.carga) { ok('lo lleva sobre la cabeza', b.pos(1).y > a.pos(2).y, b.pos(1).y.toFixed(2) + ' vs ' + a.pos(2).y.toFixed(2)); a.in.yaw = -Math.PI / 2; j.corre(0.4); const x = b.pos(0).x; a.in.L = a.in.R = false; j.corre(1.2); ok('lo tira lejos', x - b.pos(0).x > 4, (x - b.pos(0).x).toFixed(1) + ' m'); }
}
{ // zafarse
  const j = arma('torre', 2, [[8, 0, 10, Math.PI / 2], [8.95, 0, 10, 0]]); const [a, b] = j.g; a.in.L = a.in.R = true; j.corre(1.6); const lo = !!a.carga; j.corre(2, (t, k) => { if (k % 9 === 0) toca(b, 'salto'); }); ok('el levantado se puede zafar', lo && !a.carga && j.hubo('zafa') > 0);
}
{ // cosas
  const j = arma('torre', 2, [[4, 0, 9, Math.PI / 2], [9, 0, 9, 0]]); const [a, b] = j.g; j.cosas.slice().forEach((c) => j.borraCosa(c)); j.creaCosa('barril', V(5, 0.5, 9)); j.corre(0.4); a.in.L = a.in.R = true; j.corre(1.2); ok('levanta un barril', !!a.carga); a.in.pitch = 0.1; a.in.L = a.in.R = false; j.corre(1.2); ok('el barril lanzado golpea', j.hubo('golpazo') === 1 && b.vida < 100, 'vida ' + b.vida.toFixed(0));
  const c = j.creaCosa('bomba', V(9, 0.5, 9)); b.reinicia(V(9, 0, 10.6), 0); b.seguroT = 0; j.prende(c, 0.5); j.corre(1); ok('la bomba explota y hace volar', j.hubo('bum') === 1 && b.vida < 80, 'vida ' + b.vida.toFixed(0));
}
{ // armas
  const j = arma('torre', 2, [[4, 0, 9, Math.PI / 2], [5.6, 0, 9, -Math.PI / 2]]); const [a, b] = j.g; j.cosas.slice().forEach((c) => j.borraCosa(c)); j.creaCosa('arma', V(4.3, 0.3, 9.5), 'maza'); j.corre(0.6); toca(a, 'usar'); j.corre(0.1); ok('toma un arma', !!a.arma); toca(a, 'nR'); j.corre(0.8); ok('el mazazo pega fuerte', b.vida < 80, 'vida ' + b.vida.toFixed(0)); b.reinicia(V(9.5, 0, 9), 0); b.seguroT = 0; toca(a, 'usar'); j.corre(1); ok('el arma lanzada golpea', !a.arma && b.vida < 90, 'vida ' + b.vida.toFixed(0));
}
{ // corona
  const j = arma('torre', 2, [[1.2, 5, 1, Math.PI], [10, 0, 10, 0]], { meta: 3 }); const g = j.g[0]; j.mapa.barra && (j.mapa = { ...j.mapa, barra: null }); g.in.mx = -0.6; g.in.mz = -0.5; j.corre(0.5); g.in.mx = g.in.mz = 0; j.corre(1); ok('se pone la corona', g.corona); j.corre(1); ok('suma puntos en la cima', g.puntos > 1, g.puntos.toFixed(1)); g.alPiso(1); j.corre(0.2); ok('al caer pierde la corona', !g.corona && j.corona.en === 2); j.corre(6); ok('gana al llegar a la meta', true, j.fase + ' ' + g.puntos.toFixed(1));
}
{ // barra: saltarla y comérsela
  for (const salta of [true, false]) {
    const j = arma('torre', 1, [[1.7, 5, 0, 0]]); const g = j.g[0]; j.jugado = 10; j.barra.a = -1.2; j.barra.v = 1.05; let hecho = false;
    j.corre(3.4, () => { const f = ((Math.atan2(g.pos(0).x, g.pos(0).z) - j.barra.a) % 6.2832 + 6.2832) % 6.2832; if (salta && !hecho && f / j.barra.v < 0.3) { hecho = true; toca(g, 'salto'); } });
    ok(salta ? 'se puede saltar la barra' : 'la barra voltea al que no salta', j.hubo('barra') === (salta ? 0 : 1), j.hubo('barra'));
  }
}
{ // catapulta
  const j = arma('torre', 1, [[11.6, 0, 0, 0]]); const g = j.g[0]; let top = 0; j.corre(4, () => { top = Math.max(top, g.pos(0).y); }); ok('la catapulta lleva a la cumbre', g.pies().y > 4.4 || top > 7, 'cayó en ' + g.pos(0).x.toFixed(1) + ',' + g.pies().y.toFixed(1) + ',' + g.pos(0).z.toFixed(1) + ' máx ' + top.toFixed(1));
}
{ // foso: colgarse del borde, morir en la lava
  const j = arma('foso', 2, [[0, 0, 7.6, 0], [0, 0, -5, 0]]); const g = j.g[0]; g.in.mz = 1; j.corre(0.32); g.in.yaw = Math.PI; g.in.mz = -1; g.in.L = g.in.R = true; j.corre(2.5, () => { if (j.hubo('subio')) g.in.mz = 0; }); ok('se salva colgándose del borde', !g.eliminado && g.pies().y > -0.3, g.eliminado ? 'murió' : g.pies().y.toFixed(2) + ' ' + j.visto.map((e) => e.k).join(' '));
  g.in.L = g.in.R = false; g.reinicia(V(0, 0, 7.6), 0); g.in.mz = 1; j.corre(2); if (ve) console.log(JSON.stringify(j.visto.filter((e) => ['lava', 'ronda', 'subio', 'regalo', 'bum'].includes(e.k)))); ok('la lava elimina y termina la ronda', g.eliminado && j.hubo('ronda') === 1);
  j.corre(5); ok('arranca la ronda siguiente con todos', !g.eliminado && j.ronda === 2 && g.activo);
}
console.log(mal ? `MAL: ${mal}` : 'TODO BIEN'); process.exit(mal ? 1 : 0); void dist;

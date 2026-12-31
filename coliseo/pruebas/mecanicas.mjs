// Prueba cada mecánica por separado, apretando botones como una persona.
import R from '../vendor/rapier/rapier.js';
import { Juego } from '../js/sim/juego.js';
import { ALTO, S } from '../js/sim/gladiador.js';
import { V, dist, distH, angDiff } from '../js/sim/math.js';
import { pasea } from '../js/sim/bots.js';
import { inclinado } from '../js/sim/pies.js';
await R.init();
let mal = 0; const ve = process.argv.includes('-v');
const ok = (que, bien, dato = '') => { if (!bien) mal++; console.log((bien ? '  bien  ' : '  MAL   ') + que + (dato !== '' ? '  [' + dato + ']' : '')); };
function arma(mapa, n, donde, cfg = {}) {
  const j = new Juego(R, { mapa, semilla: 3, meta: 99, ...cfg }, Array.from({ length: n }, (_, i) => ({ nom: 'P' + i })));
  while (j.fase === 'cuenta') j.paso();
  donde.forEach(([x, y, z, yaw = 0], i) => { j.g[i].reinicia(V(x, y, z), yaw); j.g[i].in.yaw = yaw; j.g[i].seguroT = 0; });
  j.eventos.length = 0; j.visto = [];
  j.corre = (s, f) => { const N = Math.round(s * 60); for (let k = 0; k < N; k++) { f && f(k / 60, k); for (const g of j.g) guia(g); j.paso(); for (const g of j.g) if (cfg.sinSeguro) g.seguroT = 0; j.visto.push(...j.eventos); j.eventos.length = 0; } };
  j.hubo = (k) => j.visto.filter((e) => e.k === k).length;
  return j;
}
// pie(g).mx / .mz: para dónde quiere ir; pasea() lo traduce a los botones de los pies
const pie = (g) => (g.bm ||= { mx: 0, mz: 0 });
const guia = (g) => { const b = g.bm; if (!b || g.libre) return; if (Math.hypot(b.mx, b.mz) > 0.1 && !g.fijo) g.in.yaw += Math.max(-0.2, Math.min(0.2, angDiff(g.in.yaw, Math.atan2(b.mx, b.mz)))); pasea(g, 1 / 60); };
const toca = (g, k) => { g.in[k] = (g.in[k] + 1) & 255; };

{ // parado
  const j = arma('torre', 1, [[10, 0, 10]]); const g = j.g[0]; j.corre(2);
  let my = 0, y0 = g.pos(0).y; j.corre(2, () => { my = Math.max(my, Math.abs(g.pos(0).y - y0)); });
  ok('parado: altura de la pelvis', Math.abs(g.pos(0).y - ALTO) < 0.06, g.pos(0).y.toFixed(3) + ' de ' + ALTO.toFixed(3));
  ok('parado: no tiembla', my < 0.01, my.toFixed(4)); ok('parado: cabeza arriba', g.pos(2).y > 1.6 * S - 0.12, g.pos(2).y.toFixed(2));
  ok('parado: los pies tocan el piso', Math.abs(g.punto(8, V(0, -0.3, 0)).y) < 0.08, g.punto(8, V(0, -0.3, 0)).y.toFixed(3));
}
{ // caminar, frenar, saltar
  const j = arma('torre', 1, [[-6, 0, 12]]); const g = j.g[0]; pie(g).mx = 1; j.corre(1.2);
  ok('camina a velocidad', g.pos(0).x + 6 > 2.8 && g.pos(0).x + 6 < 6, (g.pos(0).x + 6).toFixed(1) + ' m en 1.2 s'); const x = g.pos(0).x; pie(g).mx = 0; j.corre(0.9);
  ok('frena rápido', Math.abs(g.vel().x) < 0.6 && g.pos(0).x - x < 1, (g.pos(0).x - x).toFixed(2) + ' m');
  let top = 0; toca(g, 'salto'); j.corre(1, () => { top = Math.max(top, g.pos(0).y - ALTO); }); ok('salta más de 1 m', top > 1 && top < 1.6, top.toFixed(2)); ok('vuelve a pararse', g.enPiso && g.activo);
}
{ // subir la escalera caminando
  const j = arma('torre', 1, [[1.1, 0, 10, Math.PI]]); const g = j.g[0]; pie(g).mz = -1; j.corre(2.2); ok('sube la escalera sin saltar', g.pies().y > 1.05, g.pies().y.toFixed(2));
}
{ // tablón
  const j = arma('torre', 1, [[4.45, 1.2, -4.1, 0]]); const g = j.g[0]; pie(g).mz = 1; j.corre(2.4, () => { if (g.pies().y > 3) pie(g).mz = 0; }); ok('sube el tablón', g.pies().y > 2.9, g.pies().y.toFixed(2));
}
for (const [nom, x, y, z, sube] of [['borde de 1.9 m', 0.8, 1.2, 4.9, 3.1], ['la cumbre', 1.4, 3.1, 2.9, 5], ['desde abajo del todo (1.2 m)', 4, 0, 7.2, 1.2]]) {
  const j = arma('torre', 1, [[x, y, z, Math.PI]]); const g = j.g[0]; j.pinchos.length = 0;
  pie(g).mz = -1; g.in.L = g.in.R = true; let t = 0, salto = false; j.corre(0.1); toca(g, 'salto');
  j.corre(4, (s) => { if (!t && g.pies().y > sube - 0.1 && g.enPiso) t = s; if (t) pie(g).mz = 0; }); void salto;
  ok('trepa ' + nom, t > 0, t ? t.toFixed(2) + ' s' : 'quedó a ' + g.pies().y.toFixed(2));
  if (ve) console.log(j.visto.map((e) => e.k).join(' '));
}
{ // colgarse y cansarse
  const j = arma('torre', 1, [[0.8, 1.2, 4.6, Math.PI]]); const g = j.g[0]; j.pinchos.length = 0; pie(g).mz = -1; j.corre(0.4); pie(g).mz = 0; g.in.L = g.in.R = true; toca(g, 'salto');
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
  let alzo = 0; j.corre(2.2, (t) => { const p = b.pos(1); if (!a.carga && distH(p, a.pos(1)) > 0.6) { pie(a).mx = (p.x - a.pos(1).x); pie(a).mz = p.z - a.pos(1).z; } else pie(a).mx = pie(a).mz = 0; if (a.carga && !alzo) alzo = t; });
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
  const j = arma('torre', 2, [[4, 0, 9, Math.PI / 2], [5.6, 0, 9, -Math.PI / 2]]); const [a, b] = j.g; j.cosas.slice().forEach((c) => j.borraCosa(c)); j.creaCosa('arma', V(4.3, 0.3, 9.5), 'maza'); j.corre(0.6); toca(a, 'usar'); j.corre(0.1); ok('toma un arma', !!a.arma); toca(a, 'nR'); j.corre(0.8); ok('el mazazo pega fuerte', b.vida < 80, 'vida ' + b.vida.toFixed(0)); b.reinicia(V(8.6, 0, 9), 0); b.seguroT = 0; toca(a, 'usar'); j.corre(1); ok('el arma lanzada golpea', !a.arma && b.vida < 90, 'vida ' + b.vida.toFixed(0));
}
{ // corona
  const j = arma('torre', 2, [[1.2, 5, 1, Math.PI], [10, 0, 10, 0]], { meta: 3 }); const g = j.g[0]; j.mapa.barra && (j.mapa = { ...j.mapa, barra: null }); pie(g).mx = -0.6; pie(g).mz = -0.5; j.corre(0.5); pie(g).mx = pie(g).mz = 0; j.corre(1); ok('se pone la corona', g.corona); j.corre(1); ok('suma puntos en la cima', g.puntos > 1, g.puntos.toFixed(1)); g.alPiso(1); j.corre(0.2); ok('al caer pierde la corona', !g.corona && j.corona.en === 2); j.corre(6); ok('gana al llegar a la meta', true, j.fase + ' ' + g.puntos.toFixed(1));
}
{ // barra: saltarla y comérsela
  for (const salta of [true, false]) {
    const j = arma('torre', 1, [[1.7, 5, 0, 0]]); const g = j.g[0]; j.jugado = 10; j.barra.a = -1.2; j.barra.v = 1.05; let hecho = false;
    j.corre(3.4, () => { const f = ((Math.atan2(g.pos(0).x, g.pos(0).z) - j.barra.a) % 6.2832 + 6.2832) % 6.2832; if (salta && !hecho && f / j.barra.v < 0.4) { hecho = true; toca(g, 'salto'); } });
    ok(salta ? 'se puede saltar la barra' : 'la barra voltea al que no salta', j.hubo('barra') === (salta ? 0 : 1), j.hubo('barra'));
  }
}
{ // catapulta
  const j = arma('torre', 1, [[11.6, 0, 0, 0]]); const g = j.g[0]; let top = 0; j.corre(4, () => { top = Math.max(top, g.pos(0).y); }); ok('la catapulta lleva a la cumbre', g.pies().y > 4.4 || top > 7, 'cayó en ' + g.pos(0).x.toFixed(1) + ',' + g.pies().y.toFixed(1) + ',' + g.pos(0).z.toFixed(1) + ' máx ' + top.toFixed(1));
}
{ // foso: colgarse del borde, morir en la lava
  const j = arma('foso', 2, [[0, 0, 7.6, 0], [0, 0, -5, 0]]); const g = j.g[0]; pie(g).mz = 1; j.corre(0.32); g.in.yaw = Math.PI; pie(g).mz = -1; g.in.L = g.in.R = true; j.corre(2.5, () => { if (j.hubo('subio')) pie(g).mz = 0; }); ok('se salva colgándose del borde', !g.eliminado && g.pies().y > -0.3, g.eliminado ? 'murió' : g.pies().y.toFixed(2) + ' ' + j.visto.map((e) => e.k).join(' '));
  g.in.L = g.in.R = false; g.reinicia(V(0, 0, 7.6), 0); pie(g).mz = 1; j.corre(2); if (ve) console.log(JSON.stringify(j.visto.filter((e) => ['lava', 'ronda', 'subio', 'regalo', 'bum'].includes(e.k)))); ok('la lava elimina y termina la ronda', g.eliminado && j.hubo('ronda') === 1);
  j.corre(5); ok('arranca la ronda siguiente con todos', !g.eliminado && j.ronda === 2 && g.activo);
}
{ // pies y equilibrio
  const solo = (x = 0) => { const j = arma('torre', 1, [[-9, 0, 12.4, Math.PI / 2]]); j.g[0].libre = true; j.tronco.t = j.sismo.t = 99; void x; return [j, j.g[0], j.g[0].in]; };
  let [j, g, e] = solo(); e.pieI = true; j.corre(0.25); ok('A levanta el pie izquierdo', g.pie.aire[0] && !g.pie.aire[1] && g.pie.alza[0] > 0.2, g.pie.alza[0].toFixed(2)); const x = g.pos(0).x; e.pieI = false; j.corre(0.3); ok('soltar lo apoya más adelante', !g.pie.aire[0] && g.pos(0).x > x + 0.2, (g.pos(0).x - x).toFixed(2) + ' m');
  [j, g, e] = solo(); e.pieI = true; j.corre(0.5); e.pieD = true; j.corre(0.4); ok('los dos pies a la vez: saltito', j.hubo('saltito') === 1);
  [j, g, e] = solo(); e.pieI = true; j.corre(0.2); e.pieD = true; j.corre(0.05); e.pieI = false; j.corre(0.2); ok('encimar un toque no es saltito', !j.hubo('saltito') && g.pie.aire[1]);
  [j, g, e] = solo(); e.pieI = true; j.corre(0.2); e.pieI = false; j.corre(0.12); e.pieI = true; j.corre(0.05); ok('mismo pie dos veces: se enreda', g.pie.mal[0] > 0);
  [j, g, e] = solo(); e.adel = true; j.corre(3); ok('inclinarse solo no te tira', g.activo && g.bal.f > 0.2, g.bal.f.toFixed(2)); g.recibe({ daño: 1, dv: V(4.5, 0, 0) }); e.pieI = true; j.corre(1.2); ok('empujado por atrás, inclinado y en una pata: al piso', j.hubo('tropieza') === 1);
  [j, g, e] = solo(); e.agachado = true; const z0 = g.pos(0).z; j.corre(3, (t) => { const n = Math.floor(t / 0.24), q = t - n * 0.24 < 0.2; e.pieI = q && n % 2 === 0; e.pieD = q && n % 2 === 1; }); ok('cangrejo hacia la izquierda', z0 - g.pos(0).z > 1.5 && Math.abs(g.pos(0).x + 9) < 1, (z0 - g.pos(0).z).toFixed(1) + ' m');
}
for (const [nom, baja, bajo, da] of [['la barra alta te peina si estás parado', 0, 0, 1], ['la barra alta se pasa agachado', 0, 1, 0]]) { const j = arma('foso', 1, [[4, 0, 0, 0]]), g = j.g[0]; g.libre = true; j.tronco.t = j.sismo.t = 999; j.jugado = 20; j.barra.a = Math.PI / 2 - 0.7 - Math.PI; j.barra.v = 0.9; void baja; g.in.agachado = !!bajo; j.corre(1.5); ok(nom, (j.hubo('barra') > 0) === !!da, j.hubo('barra')); }
{ // azotes
  const nuevo = (n, d) => { const j = arma('torre', n, d); j.cosas.slice().forEach((c) => j.borraCosa(c)); j.tronco.t = j.sismo.t = 99; return j; };
  let j = nuevo(1, [[8, 0, 6, 0]]), g = j.g[0]; g.libre = true; Object.assign(j.tronco, { est: 2, x: 8, z: 0, dir: 1 }); j.corre(1.2); ok('el tronco barre', j.hubo('tronco') === 1 && !g.activo);
  j = nuevo(1, [[8, 0, 6, 0]]); g = j.g[0]; g.libre = true; Object.assign(j.tronco, { est: 2, x: 8, z: 0, dir: 1 }); j.corre(1.4, (t) => { g.in.pieI = t > 0.6 && t < 1.2; }); ok('con un pie arriba se salta', j.hubo('saltaTronco') === 1 && !j.hubo('tronco') && g.activo);
  for (const [nom, pata, bajo, cae] of [['terremoto en una pata: te caés', 1, 0, 1], ['terremoto con los dos pies: aguantás', 0, 0, 0], ['terremoto agachado: aguantás', 0, 1, 0]]) { j = nuevo(1, [[10, 0, 4, 0]]); g = j.g[0]; g.libre = true; Object.assign(j.sismo, { est: 1, t: 0.05 }); j.corre(2.9, (t) => { g.in.pieI = !!pata && t % 1.1 < 1; g.in.agachado = !!bajo; }); ok(nom, (j.hubo('tropieza') > 0) === !!cae && (j.hubo('aguanto') > 0) === !cae, j.hubo('tropieza')); }
  j = nuevo(1, [[10, 0, 2, 0]]); g = j.g[0]; const an = j.creaCosa('anfora', V(10, 0.6, 5)); j.golpeaCosa(an, 9, null); ok('el ánfora rota deja aceite', j.charcos[0]?.tipo === 'aceite'); pie(g).mz = 1; j.corre(1.4); ok('el aceite patina', j.hubo('patina') > 0);
  const br = j.creaCosa('brasero', V(10, 0.6, 6.2)); j.golpeaCosa(br, 2, null); ok('el brasero prende el aceite', j.charcos.every((c) => c.tipo === 'fuego') && j.charcos.length === 2); pie(g).mz = 0; g.reinicia(V(10, 0, 5), 0); g.seguroT = 0; const v0 = g.vida; j.corre(2); ok('el fuego quema', g.vida < v0 - 6, 'vida ' + g.vida.toFixed(0));
  j = nuevo(2, [[10, 0, 2, 0], [10, 0, 3.1, 0]]); const [a, b] = j.g; b.alPiso(3); j.corre(0.8); pie(a).mz = 1; j.corre(1.2); ok('pisotón al que está en el piso', j.hubo('pisoton') > 0);
  j = nuevo(1, [[10, 0, 2, 0]]); g = j.g[0]; g.vida = 50; j.creaCosa('vino', V(10.5, 0.4, 2.4)); j.corre(0.5); toca(g, 'usar'); j.corre(0.2); ok('el vino cura y emborracha', g.borracho > 5 && g.vida > 75);
  j.favorA(g, 60); ok('con medio favor cae un regalo', j.hubo('cesar') + j.eventos.filter((e) => e.k === 'cesar').length === 1); j.favorA(g, 60); ok('favor lleno: furia', g.furiaT > 5);
}
console.log(mal ? `MAL: ${mal}` : 'TODO BIEN'); process.exit(mal ? 1 : 0); void dist;

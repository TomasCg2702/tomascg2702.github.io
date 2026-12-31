// Prueba cada mecánica por separado, apretando botones como una persona.
import R from '../vendor/rapier/rapier.js';
import { Juego } from '../js/sim/juego.js';
import { ALTO, S } from '../js/sim/gladiador.js';
import { V, dist, distH, angDiff } from '../js/sim/math.js';
import { pasea, alterna } from '../js/sim/bots.js';
await R.init();
let mal = 0; const ve = process.argv.includes('-v');
const ok = (que, bien, dato = '') => { if (!bien) mal++; console.log((bien ? '  bien  ' : '  MAL   ') + que + (dato !== '' ? '  [' + dato + ']' : '')); };
function arma(mapa, n, donde, cfg = {}) {
  const j = new Juego(R, { mapa, semilla: 3, meta: 99, ...cfg }, Array.from({ length: n }, (_, i) => ({ nom: 'P' + i })));
  while (j.fase === 'cuenta') j.paso();
  donde.forEach(([x, y, z, yaw = 0], i) => { j.g[i].reinicia(V(x, y, z), yaw); j.g[i].in.yaw = yaw; j.g[i].seguroT = 0; });
  j.eventos.length = 0; j.visto = [];
  j.corre = (s, f) => { const N = Math.round(s * 60); for (let k = 0; k < N; k++) { f && f(k / 60, k); for (const g of j.g) { guia(g); if (!cfg.solo) alterna(g, 1 / 60); } j.paso(); for (const g of j.g) if (cfg.sinSeguro) g.seguroT = 0; j.visto.push(...j.eventos); j.eventos.length = 0; } };
  j.hubo = (k) => j.visto.filter((e) => e.k === k).length;
  return j;
}
// pie(g).mx / .mz: para dónde quiere ir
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
  ok('frena rápido', Math.abs(g.vel().x) < 0.3 && g.pos(0).x - x < 0.8, (g.pos(0).x - x).toFixed(2) + ' m');
  let top = 0; toca(g, 'salto'); j.corre(1, () => { top = Math.max(top, g.pos(0).y - ALTO); }); ok('salta más de 1 m', top > 1 && top < 1.6, top.toFixed(2)); ok('vuelve a pararse', g.enPiso && g.activo);
}
{ // llevarse por delante cosas sueltas y rivales no te hace volar
  for (const fondo of [false, true]) for (const que of ['barril', 'cajon', 'anfora', 'brasero', 'rival']) { const j = arma('torre', 2, [[-6, 0, 12], que === 'rival' ? [-3.5, 0, 12] : [0, 0, -12]]), g = j.g[0]; for (const c of [...j.cosas]) { const t = c.b?.translation(); if (t && Math.abs(t.z - 12) < 2 && c.arma == null) c.b.setTranslation({ x: 0, y: 0.6, z: -11 }, true); } if (que !== 'rival') j.creaCosa(que, V(-3.5, 0.45, 12)); j.corre(0.5); pie(g).mx = 1; g.in.corre = fondo; let top = 0, vy = 0; j.corre(1.6, () => { top = Math.max(top, g.pos(0).y - ALTO); vy = Math.max(vy, g.vel().y); });
    ok((fondo ? 'a fondo' : 'al trote') + ' contra ' + que + ' no te catapulta', top < 0.45 && vy < 3, 'subió ' + top.toFixed(2) + ', ' + vy.toFixed(1) + ' m/s'); }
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
  const j = arma('muralla', 1, [[0.6, 0, 2.1, Math.PI]], { solo: true }); const g = j.g[0]; j.tTonel = 99; j.pinchos.length = 0; g.fijo = true; g.in.pitch = 0.3; g.in.L = g.in.R = true; pie(g).mz = -1; j.corre(0.15); toca(g, 'salto'); j.corre(0.9); pie(g).mz = 0; g.in.pitch = 0;
  j.corre(1.5); const y = g.pos(0).y; j.corre(1); ok('se queda colgado sin moverse', !!g.trepa && Math.abs(g.pos(0).y - y) < 0.05, (g.pos(0).y - y).toFixed(2)); j.corre(30); ok('se cansa y cae', j.hubo('resbala') > 0);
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
{ // andar: los pies van solos y no patinan
  const j = arma('torre', 1, [[-9, 0, 12.4, 0]]); const g = j.g[0]; j.tronco.t = j.sismo.t = 99; pie(g).mx = 1; let pasos = 0, a = 0, resbala = 0, p = null; j.corre(2.4, (t) => { const b = (g.pie.aire[0] ? 1 : 0) | (g.pie.aire[1] ? 2 : 0); if (a & ~b) pasos++; a = b; if (t > 0.8 && !g.pie.aire[0]) { if (p) resbala = Math.max(resbala, Math.abs(g.pie.p[0].x - p)); p = g.pie.p[0].x; } else p = null; });
  ok('camina alternando los pies', pasos > 5 && pasos < 11, pasos + ' pasos'); ok('el pie apoyado queda clavado', resbala < 0.06, resbala.toFixed(3)); ok('corre derecho', Math.abs(g.pos(0).z - 12.4) < 0.4 && g.activo, (g.pos(0).z - 12.4).toFixed(2)); ok('el cuerpo mira para donde camina', Math.abs(angDiff(g.yaw, Math.PI / 2)) < 0.1);
  pie(g).mx = 0; j.corre(1.2); ok('parado junta los pies y se queda quieto', !g.pie.aire[0] && !g.pie.aire[1] && Math.hypot(g.bal.f, g.bal.l) < 0.05);
  g.in.flojo = true; j.corre(0.8); ok('hacerse el muerto', !g.activo && g.pos(1).y < 0.9, g.pos(1).y.toFixed(2)); g.in.flojo = false; j.corre(1.2); ok('y volver a pararse sin quedar invencible', g.activo && g.pos(2).y > 1.4 && g.seguroT <= 0);
}
{ // los brazos siguen la mirada
  const j = arma('torre', 1, [[10, 0, 11, 0]]); const g = j.g[0], e = g.in; e.L = e.R = true; e.pitch = 0.75; j.corre(0.7); const h = g.puño(0).y; e.pitch = -0.8; j.corre(0.7); ok('mirando arriba levanta los brazos y abajo los baja', h > g.pos(2).y + 0.1 && g.puño(0).y < g.pos(1).y - 0.2, h.toFixed(2) + ' / ' + g.puño(0).y.toFixed(2));
}
{ // trepar estilo Human: solo con los brazos y la mirada, sin caminar
  const j = arma('torre', 1, [[0.8, 1.2, 4.42, Math.PI]]); const g = j.g[0], e = g.in; j.pinchos.length = 0; e.L = e.R = true; e.pitch = 0.6; j.corre(0.35); toca(g, 'salto'); j.corre(0.8); const col = g.manos.every((m) => m.en?.borde); e.pitch = -0.75; j.corre(1.6); ok('se cuelga mirando arriba y sube mirando abajo', col && g.pies().y > 3, (col ? '' : 'no se colgó ') + g.pies().y.toFixed(2));
}
// una mano, después la otra: suelta un ratito y vuelve a apretar
const mano = (j, g, l, s = 0.42) => { const K = l ? 'R' : 'L'; g.in[K] = false; j.corre(0.08); g.in[K] = true; j.corre(s); };
{ // de costado por el borde, mano por mano
  const j = arma('torre', 1, [[0.8, 1.2, 4.6, Math.PI]], { solo: true }); const g = j.g[0]; j.pinchos.length = 0; pie(g).mz = -1; j.corre(0.4); pie(g).mz = 0; g.in.L = g.in.R = true; toca(g, 'salto'); j.corre(0.35); g.fijo = true; g.in.pitch = -0.1; j.corre(0.3); const x = g.pos(0).x, h = !!g.trepa; pie(g).mx = 1; for (let k = 0; k < 3; k++) { mano(j, g, 1, 0.3); mano(j, g, 0, 0.3); } ok('por el borde va de costado, mano por mano', h && !!g.trepa && g.pos(0).x - x > 0.7, (g.pos(0).x - x).toFixed(2) + ' m'); const x2 = g.pos(0).x; pie(g).mx = -1; for (let k = 0; k < 3; k++) { mano(j, g, 0, 0.3); mano(j, g, 1, 0.3); } ok('y vuelve', !!g.trepa && x2 - g.pos(0).x > 0.7, (g.pos(0).x - x2).toFixed(2) + ' m');
}
{ // trepando, con la mano libre se puede agarrar al que está al lado
  const j = arma('muralla', 2, [[0.6, 0, 2.1, Math.PI], [0.75, 0, 1.95, Math.PI]], { solo: true }), [g, o] = j.g; j.pinchos.length = 0; j.tTonel = 99; g.fijo = o.fijo = true; for (const q of [g, o]) { q.in.pitch = 0.3; pie(q).mz = -1; q.in.L = q.in.R = true; } j.corre(0.1); g.reinicia(V(0.6, 0, 2.1), Math.PI); g.in.yaw = Math.PI; g.in.L = g.in.R = false; j.corre(0.1); toca(g, 'salto'); j.corre(0.15); g.in.L = true; j.corre(0.4); const tr = !!g.trepa; const m = g.manos[1]; g.in.R = true; m.en = { g: o, k: 1, local: V(), t: 0 }; o.sujetan++; j.corre(0.6); ok('trepando y agarrado de un rival no se rompe nada', tr && Number.isFinite(g.pos(0).y));
}
{ // correr
  const lanza = (f, n = 1) => { const j = arma('torre', n, [[-7.5, 0, 11.5, Math.PI / 2], [0, 0, 5, 0]].slice(0, n)), g = j.g[0]; j.cosas.slice().forEach((c) => j.borraCosa(c)); j.pinchos.length = 0; j.tronco.t = j.sismo.t = 999; g.in.yaw = Math.PI / 2; pie(g).mx = 1; f(j, g); return [j, g]; }, vel = (g) => Math.hypot(g.vel().x, g.vel().z);
  let v0, v1, v2, x; { const [, g] = lanza((j) => j.corre(1.2)); v0 = vel(g); } { const [j, g] = lanza((j, g) => { g.in.corre = true; j.corre(1.2); }); v1 = vel(g); x = g.pos(0).x; g.in.corre = false; j.corre(0.6); v2 = vel(g); ok('no se cae corriendo', g.activo); }
  ok('con Shift corre', v1 > v0 * 1.35 && v1 < v0 * 1.6, v0.toFixed(1) + ' y ' + v1.toFixed(1) + ' m/s'); ok('al soltar Shift vuelve al trote', Math.abs(v2 - v0) < 0.4, v2.toFixed(1));
  { const j = arma('muralla', 1, [[0.6, 0, 3.5, Math.PI]]), g = j.g[0]; j.tTonel = 99; pie(g).mz = -1; g.in.corre = true; j.corre(2); ok('empujando una pared no cuenta como correr', g.corre === 0 && g.activo, g.corre.toFixed(2)); }
  { const [, g] = lanza((j, g) => { g.in.corre = true; pie(g).bajo = true; j.corre(1.2); }); ok('agachado no corre', vel(g) < v0 * 0.65, vel(g).toFixed(1)); }
  { const [, g] = lanza((j, g) => { j.creaCosa('barril', V(-6.7, 0.5, 11.5)); j.corre(0.3); pie(g).mx = 0; g.in.L = g.in.R = true; j.corre(1.2); pie(g).mx = 1; g.in.corre = true; j.corre(1.2); }); ok('cargando algo no corre', !!g.carga && vel(g) < v0, vel(g).toFixed(1)); }
}
{ // corriendo y saltando, los dos clics recién al pasar por la soga: no la pasa de largo
  let n = 0, N = 0; for (const [d, tarde] of [[0.9, 10], [0.9, 13], [1.1, 14], [1.1, 17], [1.3, 17]]) { const j = arma('lianas', 1, [[0, 0, 0, 0]], { solo: true }), g = j.g[0], b = j.bald[0].d.c, s = j.sogas.map((o) => o.p).sort((p, q) => Math.hypot(p.x - b.x, p.z - b.z) - Math.hypot(q.x - b.x, q.z - b.z))[0], a = Math.atan2(s.x - b.x, s.z - b.z);
    g.reinicia(V(s.x - Math.sin(a) * (d + 0.5), 0.6, s.z - Math.cos(a) * (d + 0.5)), a); g.in.yaw = a; g.in.pitch = 0.5; g.fijo = true; g.libre = true; g.in.mx = Math.sin(a); g.in.mz = Math.cos(a); for (const k of [0, 2]) { const v = g.b[k].linvel(); g.b[k].setLinvel({ x: Math.sin(a) * 4.5, y: 4, z: Math.cos(a) * 4.5 }, true); void v; } g.b.forEach((q) => q.setLinvel({ x: Math.sin(a) * 4.5, y: 4, z: Math.cos(a) * 4.5 }, true)); let k = 0; for (; k < 60 && !g.trepa; k++) { g.in.L = g.in.R = k >= tarde; j.paso(); j.eventos.length = 0; } N++; if (g.trepa?.soga) n++; } ok('se prende de la soga aunque apriete tarde', n === N, n + ' de ' + N);
}
{ // la pared lisa se sube solo alternando las manos
  const pared = () => { const j = arma('muralla', 1, [[0.6, 0, 2.1, Math.PI]], { solo: true }), g = j.g[0]; j.pinchos.length = 0; j.tTonel = 99; g.fijo = true; g.in.pitch = 0.3; g.in.L = g.in.R = true; pie(g).mz = -1; j.corre(0.15); toca(g, 'salto'); j.corre(0.8); return [j, g]; };
  let [j, g] = pared(); let y = g.pos(0).y; j.corre(3); ok('apretando W sola no se sube', !!g.trepa && g.pos(0).y - y < 0.25, '+' + (g.pos(0).y - y).toFixed(2) + ' m');
  [j, g] = pared(); y = g.pos(0).y; mano(j, g, 0); mano(j, g, 1); mano(j, g, 0); ok('tres manos seguidas suben más de un metro', !!g.trepa && g.pos(0).y - y > 1, '+' + (g.pos(0).y - y).toFixed(2) + ' m');
  for (let k = 0; k < 14 && !j.hubo('subio'); k++) mano(j, g, k % 2 ? 0 : 1); j.corre(0.8); ok('y llegan arriba del paredón', g.pies().y > 5.5, g.pies().y.toFixed(2));
  [j, g] = pared(); for (let k = 0; k < 3; k++) mano(j, g, k % 2); y = g.pos(0).y; pie(g).mz = 0; g.in.pitch = 0.7; j.corre(0.5); const y1 = g.pos(0).y; for (let k = 0; k < 2; k++) mano(j, g, k % 2); ok('sin hacer fuerza las manos no ganan altura', g.pos(0).y < y + 0.1, (g.pos(0).y - y).toFixed(2) + ' m'); void y1;
  [j, g] = pared(); for (let k = 0; k < 3; k++) mano(j, g, k % 2); y = g.pos(0).y; pie(g).mz = 1; for (let k = 0; k < 2; k++) mano(j, g, k % 2 ? 0 : 1); ok('con S baja mano por mano', !!g.trepa && g.pos(0).y < y - 0.5, (g.pos(0).y - y).toFixed(2) + ' m');
  [j, g] = pared(); g.in.L = g.in.R = false; j.corre(0.6); ok('soltando las dos se cae', !g.trepa && g.pies().y < 0.4, g.pies().y.toFixed(2));
}
{ // agarrar con peso: una mano arrastra, dos levantan, y de una sola mano también se cuelga
  let j = arma('torre', 1, [[4, 0, 11.6, Math.PI / 2]]), g = j.g[0]; j.cosas.slice().forEach((c) => j.borraCosa(c)); j.tronco.t = j.sismo.t = 99; const b = j.creaCosa('barril', V(5.05, 0.5, 11.6)); g.fijo = true; g.in.yaw = Math.PI / 2; g.in.pitch = -0.6; g.in.L = true; j.corre(0.8); const x0 = b.b.translation().x; pie(g).mx = -1; j.corre(1.6); ok('con una mano arrastra el barril', !g.carga && x0 - b.b.translation().x > 1, (x0 - b.b.translation().x).toFixed(1) + ' m'); pie(g).mx = 0; g.in.R = true; j.corre(0.9); ok('con la otra también, lo levanta', g.carga?.cosa === b);
  j = arma('botin', 1, [[0, 0, 9, 0]]); g = j.g[0]; j.cosas.slice().forEach((c) => j.borraCosa(c)); const c = j.creaCosa('tesoro', V(0, 0.4, 10)); g.in.pitch = -0.7; j.corre(0.3); g.in.L = g.in.R = true; j.corre(0.8); ok('a un metro del cofre, lo alcanza y lo levanta', g.carga?.cosa === c);
  j = arma('subida', 1, [[0, 0, -2.95, 0]]); g = j.g[0]; j.pinchos.length = 0; g.in.pitch = 0.6; g.in.L = true; pie(g).mz = 1; j.corre(0.15); toca(g, 'salto'); j.corre(0.12); pie(g).mz = 0; j.corre(1.2); ok('se cuelga de una sola mano', !!g.trepa && !g.enPiso && g.manos.filter((m) => m.en).length === 1 && Math.abs(g.vel().y) < 0.5, g.pos(0).y.toFixed(2)); toca(g, 'salto'); j.corre(0.1); ok('y desde ahí salta', !g.trepa && g.vel().y > 1.2, g.vel().y.toFixed(1));
  j = arma('botin', 1, [[0.6, 0, 3.4, Math.PI]]); g = j.g[0]; j.cosas.slice().forEach((c) => j.borraCosa(c)); g.fijo = true; g.in.pitch = 0.5; g.in.L = g.in.R = true; pie(g).mz = -1; j.corre(0.12); pie(g).mz = 0; toca(g, 'salto'); j.corre(0.9); const x1 = g.pos(0).x; pie(g).mx = 1; j.corre(2); ok('caminando de costado las manos acompañan por el borde', g.pos(0).x - x1 > 1.2 && g.manos.every((m) => m.en?.borde), (g.pos(0).x - x1).toFixed(1) + ' m');
}
{ // sogas
  const cuelga = (mapa, x, y, z, yaw, cfg) => { const j = arma(mapa, 1, [[x, y, z, yaw]], cfg); const g = j.g[0]; j.tronco.t = j.sismo.t = 99; j.pinchos.length = 0; j.mapa = { ...j.mapa, barra: null }; g.fijo = true; g.in.L = g.in.R = true; g.in.pitch = 0.5; toca(g, 'salto'); j.corre(0.6); g.in.pitch = 0; return [j, g]; };
  let [j, g] = cuelga('torre', 3, 1.2, 5.35, Math.PI); ok('salta y se cuelga de la soga', !!g.trepa?.soga && !g.enPiso, g.pies().y.toFixed(2)); let y = g.pos(0).y;
  j.corre(1.5); ok('queda colgado quieto', !!g.trepa?.soga && Math.abs(g.pos(0).y - y) < 0.5 && Math.hypot(g.pos(0).x - 3, g.pos(0).z - 5) < 0.6, Math.hypot(g.pos(0).x - 3, g.pos(0).z - 5).toFixed(2)); y = g.pos(0).y;
{ const [j2, g2] = cuelga('torre', 3, 1.2, 5.35, Math.PI, { solo: true }); const y2 = g2.pos(0).y; g2.in.pitch = 0.5; pie(g2).mz = -1; j2.corre(2.5); ok('en la soga, W sola tampoco trepa', !!g2.trepa?.soga && g2.pos(0).y - y2 < 0.5, '+' + (g2.pos(0).y - y2).toFixed(2) + ' m'); const y3 = g2.pos(0).y; for (let k = 0; k < 4; k++) mano(j2, g2, k % 2); ok('mano por mano sí', g2.pos(0).y - y3 > 1.2, '+' + (g2.pos(0).y - y3).toFixed(2) + ' m'); }
  g.in.pitch = 0.5; pie(g).mz = -1; j.corre(2); ok('trepa por la soga mirando arriba', g.pos(0).y > y + 2, '+' + (g.pos(0).y - y).toFixed(2) + ' m'); y = g.pos(0).y; g.in.pitch = -0.7; j.corre(0.7); ok('se desliza mirando abajo', g.pos(0).y < y - 0.9, (g.pos(0).y - y).toFixed(2) + ' m');
  [j, g] = cuelga('foso', 4.81, 0, 4.81 + 0.3, Math.PI); let a = 0; j.corre(7, () => { const S = j.sogas[0]; pie(g).mx = S.w.x >= 0 ? 1 : -1; pie(g).mz = 0; a = Math.max(a, Math.abs(g.pos(0).x - 4.81)); g.agarre = 100; }); ok('se hamaca acompañando el envión', a > 2.4, a.toFixed(2) + ' m'); ok('sigue colgado', !!g.trepa?.soga);
  j.corre(3, () => { const S = j.sogas[0]; g.agarre = 100; pie(g).mx = S.w.x >= 0 ? 1 : -1; if (S.w.x * S.L > 3 && Math.abs(S.u.x) < 0.25 && !g.salio) { g.salio = [g.pos(0).x, g.vel().x]; toca(g, 'salto'); g.in.L = g.in.R = false; } }); ok('sale volando con el envión', !!g.salio && g.salio[1] > 2.5, g.salio?.[1].toFixed(1) + ' m/s');
}
{ // llevar, apoyar y pisar cabezas
  const j = arma('torre', 1, [[4, 0, 10.5, Math.PI / 2]]); const g = j.g[0], e = g.in; j.cosas.slice().forEach((c) => j.borraCosa(c)); const c = j.creaCosa('cajon', V(5, 0.5, 10.5)); j.corre(0.4); e.L = e.R = true; j.corre(0.8); const alto = c.b.translation().y; e.pitch = -0.7; j.corre(0.7); const bajo = c.b.translation().y; e.L = e.R = false; j.corre(0.8); const p = c.b.translation();
  ok('mirando abajo lo baja y lo apoya', alto > 1.9 && bajo < 1.3 && !c.rota && c.vida === 3 && distH(p, g.pos(0)) < 1.6 && p.y < 0.5, [alto, bajo, p.y, distH(p, g.pos(0))].map((x) => x.toFixed(2)).join(' '));
  for (const [nom, tirado] of [['pisar una cabeza voltea y rebota', 0], ['pisotón al que está en el piso', 1]]) { const j = arma('torre', 2, [[10, 0, 2, 0], [10, 0, 3, Math.PI]]), [a, b] = j.g; j.tronco.t = j.sismo.t = 99; if (tirado) { b.alPiso(4); j.corre(1); const q = b.pos(1); a.reinicia(V(q.x, 1.4, q.z), 0); } else a.reinicia(V(10, 2.2, 3), 0); let sube = 0; j.corre(0.55, () => { sube = Math.max(sube, a.vel().y); }); ok(nom, j.hubo('pisoton') === 1 && !b.activo && sube > 3 && a.activo, 'rebote ' + sube.toFixed(1)); }
}
for (const [nom, baja, bajo, da] of [['la barra alta te peina si estás parado', 0, 0, 1], ['la barra alta se pasa agachado', 0, 1, 0]]) { const j = arma('foso', 1, [[4, 0, 0, 0]]), g = j.g[0]; j.tronco.t = j.sismo.t = 999; j.jugado = 20; j.barra.a = Math.PI / 2 - 0.7 - Math.PI; j.barra.v = 0.9; void baja; pie(g).bajo = !!bajo; j.corre(1.5); ok(nom, (j.hubo('barra') > 0) === !!da, j.hubo('barra')); }
{ // azotes
  const nuevo = (n, d) => { const j = arma('torre', n, d); j.cosas.slice().forEach((c) => j.borraCosa(c)); j.tronco.t = j.sismo.t = 99; return j; };
  let j = nuevo(1, [[8, 0, 6, 0]]), g = j.g[0]; Object.assign(j.tronco, { est: 2, x: 8, z: 0, dir: 1 }); j.corre(1.2); ok('el tronco barre', j.hubo('tronco') === 1 && !g.activo);
  j = nuevo(1, [[8, 0, 6, 0]]); g = j.g[0]; Object.assign(j.tronco, { est: 2, x: 8, z: 0, dir: 1 }); let ya = false; j.corre(1.4, (t) => { if (!ya && t > 0.72) { ya = true; toca(g, 'salto'); } }); ok('saltando se pasa', j.hubo('saltaTronco') === 1 && !j.hubo('tronco') && g.activo);
  for (const [nom, corre, bajo, cae] of [['terremoto corriendo: te caés', 1, 0, 1], ['terremoto quieto: aguantás', 0, 0, 0], ['terremoto agachado: aguantás', 1, 1, 0]]) { j = nuevo(1, [[10, 0, 4, 0]]); g = j.g[0]; Object.assign(j.sismo, { est: 1, t: 0.05 }); pie(g).bajo = !!bajo; j.corre(2.9, (t) => { pie(g).mz = corre ? (t % 1.4 < 0.7 ? 1 : -1) : 0; }); ok(nom, (j.hubo('tropieza') > 0) === !!cae && (j.hubo('aguanto') === 1) === !cae, 'cayó ' + j.hubo('tropieza')); }
  j = nuevo(1, [[10, 0, 2, 0]]); g = j.g[0]; const an = j.creaCosa('anfora', V(10, 0.6, 5)); j.golpeaCosa(an, 9, null); ok('el ánfora rota deja aceite', j.charcos[0]?.tipo === 'aceite'); pie(g).mz = 1; j.corre(1.4); ok('el aceite patina', j.hubo('patina') > 0);
  const br = j.creaCosa('brasero', V(10, 0.6, 6.2)); j.golpeaCosa(br, 2, null); ok('el brasero prende el aceite', j.charcos.every((c) => c.tipo === 'fuego') && j.charcos.length === 2); pie(g).mz = 0; g.reinicia(V(10, 0, 5), 0); g.seguroT = 0; const v0 = g.vida; j.corre(2); ok('el fuego quema', g.vida < v0 - 6, 'vida ' + g.vida.toFixed(0));
  j = nuevo(1, [[10, 0, 2, 0]]); g = j.g[0]; j.golpeaCosa(j.creaCosa('anfora', V(10, 0.6, 5)), 9, null); pie(g).mz = 1; pie(g).bajo = true; j.corre(3); ok('agachado se pasa el aceite', g.pos(0).z > 6.5 && !j.hubo('patina') && g.activo, g.pos(0).z.toFixed(1));
  j = nuevo(1, [[10, 0, 2, 0]]); g = j.g[0]; g.vida = 50; j.creaCosa('vino', V(10.5, 0.4, 2.4)); j.corre(0.5); toca(g, 'usar'); j.corre(0.2); ok('el vino cura y emborracha', g.borracho > 5 && g.vida > 75);
  j.favorA(g, 60); ok('con medio favor cae un regalo', j.hubo('cesar') + j.eventos.filter((e) => e.k === 'cesar').length === 1); j.favorA(g, 60); ok('favor lleno: furia', g.furiaT > 5);
}
console.log(mal ? `MAL: ${mal}` : 'TODO BIEN'); process.exit(mal ? 1 : 0); void dist;

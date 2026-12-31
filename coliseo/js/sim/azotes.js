// Los azotes de la arena. Todos juegan con lo mismo: los pies y el equilibrio.
// Aceite que patina y se prende, braseros, el tronco (se salta con un pie en el aire), el terremoto (se aguanta con los dos apoyados o agachado), el vino y el favor de Roma.
import { V, add, mul, mad, distH, clamp, fwdOf, dist } from './math.js';
import { inclinado } from './pies.js';
import { ALTO } from './gladiador.js';

const RADIO = { aceite: 1.15, fuego: 1.05 }, DURA = { aceite: 18, fuego: 7 };
// cuánto le gusta a la tribuna
const GUSTA = { golpe: 3, golpazo: 8, patada: 8, armazo: 9, barra: 6, pinchos: 14, caida: 9, quemado: 9, tronco: 10, pisoton: 9 };

export function reparteAzotes(j) {
  j.charcos = []; j.idCharco = 1;
  j.tronco = { est: 0, t: 15 + j.azar() * 5, x: 0, z: 0, dir: 1, giro: 0, dio: new Set() };
  j.sismo = { est: 0, t: 30 + j.azar() * 8 };
  for (const g of j.g) { g.favor = 0; g.regalado = false; }
}

// ---- charcos
export function charco(j, tipo, p, de = null, r = RADIO[tipo]) {
  const y = j.sueloEn(p.x, p.z, p.y + 0.4); if (y == null) return;
  const c = { id: j.idCharco++, tipo, p: V(p.x, y, p.z), r, t: tipo === 'fuego' ? Math.min(DURA.fuego, 3 + r * 4) : DURA.aceite, de: de ? de.i : -1, m: 0 };
  if (tipo === 'aceite' && j.charcos.some((o) => o.tipo === 'fuego' && toca(o, c))) return prendeCharco(j, c, de);
  j.charcos.push(c); while (j.charcos.length > 9) j.charcos.shift();
  if (tipo === 'fuego') for (const o of j.charcos) if (o.tipo === 'aceite' && toca(o, c)) prendeCharco(j, o, de);
}
const toca = (a, b) => distH(a.p, b.p) < a.r + b.r + 0.25 && Math.abs(a.p.y - b.p.y) < 0.6;
function prendeCharco(j, c, de) {
  if (!j.charcos.includes(c)) j.charcos.push(c);
  c.tipo = 'fuego'; c.t = DURA.fuego + 1.5; c.r = RADIO.aceite + 0.25; if (de) c.de = de.i; j.ev('prende', c.p, { a: c.de });
  for (const o of j.charcos) if (o !== c && o.tipo === 'aceite' && toca(o, c)) prendeCharco(j, o, de);
}
export const encimaDe = (c, g, mas = 0) => { const q = g.pies(); return distH(q, c.p) < c.r + mas && Math.abs(q.y - c.p.y) < 0.55; };
export function quema(j, g, de) {
  if (g.eliminado || g.seguroT > 0) return;
  if (g.arde <= 0) { j.ev('arde', g.pos(1), { b: g.i, a: de ? de.i : -1 }); if (de && de !== g) { g.ultimoDe = de.i; g.ultimoDeT = 5; j.favorA(de, 10); } }
  g.arde = Math.max(g.arde, 2.4);
}

// ---- lo que pasa cuando un pie se apoya
export function pisada(j, g, l, p, fuerte) {
  if (j.fase !== 'juego') return;
  for (const c of j.charcos) if (c.tipo === 'aceite' && distH(c.p, p) < c.r && Math.abs(c.p.y - p.y) < 0.3) { patina(j, g); break; }
  for (const o of j.g) { // pisotón en la cara al que está en el piso
    if (o === g || o.eliminado || o.activo || o.cargadoPor || !(o.pisadoT < j.t) || (g.eq >= 0 && g.eq === o.eq)) continue;
    const k = [2, 1, 0].find((n) => { const q = o.pos(n); return distH(q, p) < 0.34 && q.y - p.y < 0.6 && q.y > p.y - 0.2; }); if (k == null) continue;
    o.pisadoT = j.t + 0.5; const f = fwdOf(g.yaw);
    o.recibe({ daño: fuerte ? 13 : 8, dv: V(f.x * 0.8, 1.6, f.z * 0.8), piso: 0.55, de: g, tipo: 'pisoton', en: o.pos(k), parte: k }); g.bal.vf += 0.5; break;
  }
}
function patina(j, g) {
  if (g.patinoT > j.t) return; g.patinoT = j.t + 0.7;
  const b = g.bal, s = Math.sign(b.l || (j.azar() - 0.5)) || 1, fw = fwdOf(g.yaw), iz = V(fw.z, 0, -fw.x), k = g.in.agachado ? 0.45 : 1, m = g.in.atras ? -1 : 1;
  g.pie.pat = 0.55; for (const p of g.pie.p) { p.x += fw.x * 0.25 * m; p.z += fw.z * 0.25 * m; }
  g.empuja(add(mul(fw, 2.6 * m * k), mul(iz, 1.7 * s * k))); b.vl += s * 2.3 * k; b.vf -= 1.5 * k * m;
  j.ev('patina', g.pies(), { b: g.i });
}

// ---- favor de Roma
export function favorA(j, g, n) {
  if (!g || g.eliminado || j.fase !== 'juego' || !(n > 0)) return;
  if (g.furiaT > 0) { g.furiaT = Math.min(10, g.furiaT + n * 0.05); return; }
  g.favor = clamp(g.favor + n, 0, 100);
  if (g.favor >= 50 && !g.regalado) { g.regalado = true; regala(j, g); }
  if (g.favor >= 100) { g.furiaT = 9; j.ev('furia', g.pos(1), { a: g.i }); }
}
export const gustaGolpe = (j, de, tipo) => favorA(j, de, GUSTA[tipo] || 0);
function regala(j, g) { // el César tira algo cerca
  const p = g.pos(0), f = fwdOf(g.yaw);
  for (const d of [1.5, 0.8, 0]) { const q = mad(p, f, d), y = j.sueloEn(q.x, q.z, p.y); if (y == null || Math.abs(y - (p.y - ALTO)) > 0.6) continue; const vino = g.arma || j.azar() < 0.45; j.creaCosa(vino ? 'vino' : 'arma', V(q.x, y + 7, q.z), vino ? undefined : j.armaAlAzar()); j.ev('cesar', V(q.x, y + 6, q.z), { a: g.i }); return; }
}
export function bebe(j, g) {
  if (g.carga || !g.activo) return false; const p = g.pos(0);
  const c = j.cosas.find((x) => x.tipo === 'vino' && x.b && distH(x.b.translation(), p) < 1.5 && Math.abs(x.b.translation().y - p.y) < 1.5); if (!c) return false;
  j.borraCosa(c); g.borracho = 11; g.vida = Math.min(100, g.vida + 30); j.ev('bebe', g.pos(2), { a: g.i }); favorA(j, g, 6); return true;
}

// ---- cada paso
export function pasoAzotes(j, dt) {
  for (const g of j.g) {
    if (g.eliminado) continue;
    if (g.furiaT > 0) { g.furiaT -= dt; g.favor = Math.max(0, g.furiaT / 9 * 100); if (g.furiaT <= 0) { g.favor = 0; g.regalado = false; } } else g.favor = Math.max(0, g.favor - 1.4 * dt);
    if (g.borracho > 0) g.borracho -= dt;
    if (g.arde > 0) {
      g.arde -= dt; if (!g.ko) { g.vida -= 5 * dt; g.sinDaño = 0; if (g.vida <= 0) { g.vida = 0; g.nocaut(g.ultimoDeT > 0 ? j.g[g.ultimoDe] : null); } }
      if (g.activo && g.enPiso) g.bal.vl += Math.sin(j.t * 21 + g.i) * 5 * dt; // baila
    }
  }
  charcos(j, dt); tronco(j, dt); sismo(j, dt);
}
function charcos(j, dt) {
  for (let i = j.charcos.length - 1; i >= 0; i--) {
    const c = j.charcos[i]; c.t -= dt; c.m -= dt;
    if (c.m <= 0) { c.m = 0.4; const y = j.sueloEn(c.p.x, c.p.z, c.p.y + 0.3); if (y == null || y < c.p.y - 0.12) c.t = 0; } // se cayó la baldosa
    if (c.t <= 0) { j.charcos.splice(i, 1); continue; }
    for (const g of j.g) {
      if (g.eliminado || g.cargadoPor || !encimaDe(c, g, c.tipo === 'fuego' ? 0.05 : 0.3)) continue;
      if (c.tipo === 'fuego') quema(j, g, c.de >= 0 && c.de !== g.i ? j.g[c.de] : null); else if (g.arde > 0) { prendeCharco(j, c, null); break; }
    }
    if (c.tipo === 'fuego') for (const o of j.cosas) if (o.tipo === 'bomba' && o.b && !o.mecha && distH(o.b.translation(), c.p) < c.r + 0.3 && Math.abs(o.b.translation().y - c.p.y) < 0.9) j.prende(o, 0.9);
  }
}
function tronco(j, dt) {
  const T = j.mapa.tronco, z = j.tronco; if (!T) return;
  z.t -= dt;
  if (z.est === 0) { if (z.t <= 0 && j.sismo.est === 0) { z.est = 1; z.t = 1.7; z.dir = j.azar() < 0.5 ? 1 : -1; z.x = (j.azar() < 0.5 ? 1 : -1) * T.x; z.z = -z.dir * T.desde; z.dio.clear(); j.ev('troncoAviso', V(z.x, 0.3, z.z), { v: z.dir }); } return; }
  if (z.est === 1) { if (z.t <= 0) { z.est = 2; j.ev('troncoSale', V(z.x, 0.3, z.z)); } return; }
  const paso = T.vel * z.dir * dt; z.z += paso; z.giro += paso / T.r;
  if (Math.abs(z.z) > T.desde + 0.3) { z.est = 0; z.t = 14 + j.azar() * 8; j.ev('rompe', V(z.x, 0.3, z.z), { a: -1, v: 0 }); return; }
  for (const g of j.g) {
    if (g.eliminado || g.cargadoPor || z.dio.has(g)) continue;
    const p = g.pos(0), y = g.activo ? Math.max(p.y - ALTO, 0) : p.y - 0.25; if (Math.abs(p.x - z.x) > T.largo + 0.18 || Math.abs(p.z - z.z) > 0.55 || y > 2 * T.r + 0.1) continue;
    z.dio.add(g);
    if (g.activo && (!g.enPiso ? y > 0.3 : Math.max(g.pie.alza[0], g.pie.alza[1]) > 0.2)) { // tenía el pie arriba: lo salta
      if (g.enPiso) { g.empuja(V(0, 4.6 - g.vel().y, 0)); g.saltoT = 0.2; g.enPiso = false; } g.bal.vl += j.azar() < 0.5 ? -1.2 : 1.2; j.ev('saltaTronco', p, { b: g.i }); j.favorA(g, 14);
    } else g.recibe({ daño: 15, dv: V((j.azar() - 0.5) * 2, 4.4, z.dir * 5), piso: 0.9, tipo: 'tronco', de: g.ultimoDeT > 0 ? j.g[g.ultimoDe] : null, parte: 0 });
  }
  for (const c of [...j.cosas]) { // y se lleva puesto lo que encuentra
    if (!c.b || c.enMano || c.cargada || z.dio.has(c)) continue; const p = c.b.translation(); if (Math.abs(p.x - z.x) > T.largo + c.radio || Math.abs(p.z - z.z) > 0.3 + c.radio || p.y > 1.1) continue;
    z.dio.add(c); c.b.setLinvel(V((p.x - z.x) * 2, 4, z.dir * 7), true); if (c.tipo !== 'arma' && c.tipo !== 'vino') j.golpeaCosa(c, 2, null);
  }
}
function sismo(j, dt) {
  const z = j.sismo; z.t -= dt;
  if (z.est === 0) { if (z.t <= 0 && j.tronco.est === 0) { z.est = 1; z.t = 1.5; j.ev('sismoAviso', V()); } return; }
  if (z.est === 1) { if (z.t <= 0) { z.est = 2; z.t = 2.6; z.cayo = new Set(); j.ev('sismo', V()); } return; }
  for (const g of j.g) {
    if (g.eliminado) continue; if (!g.activo) { z.cayo.add(g); continue; }
    if (g.trepa) { const n = g.manos.filter((m) => m.en).length; if (n < 2 && !g.sube) g.sueltaManos(0.6); else g.agarre -= 13 * dt; continue; }
    if (!g.enPiso) continue;
    const q = g.pie, pata = q.aire[0] ? 1 : q.aire[1] ? -1 : 0, k = g.in.agachado ? 0.1 : pata ? 1 : 0.3;
    g.bal.vl += ((pata || Math.sin(j.t * 6 + g.i)) * 8.5 + Math.sin(j.t * 37 + g.i) * 14) * k * dt; g.bal.vf += Math.cos(j.t * 5 + g.i * 2) * 7 * k * dt;
  }
  for (const c of j.cosas) if (c.b && !c.enMano && !c.cargada && j.azar() < dt * 2.2 && Math.abs(c.b.linvel().y) < 0.5) c.b.setLinvel(V((j.azar() - 0.5) * 1.6, 1.8, (j.azar() - 0.5) * 1.6), true);
  if (z.t <= 0) { z.est = 0; z.t = 32 + j.azar() * 14; for (const g of j.g) if (g.activo && !z.cayo.has(g)) { j.favorA(g, 12); j.ev('aguanto', g.pos(1), { b: g.i }); } }
}
void dist; void inclinado;

// Las reglas de cada minijuego. rondas: gana la ronda el último en pie (o el primero en llegar); si no, se juega por puntos.
// mata: caerse es quedar afuera hasta la próxima. Todo lo demás (física, golpes, trepar) es igual en todos.
import { V, dist, distH, clamp, qz } from './math.js';
import { ALTO } from './gladiador.js';

const vivos = (j) => j.g.filter((g) => !g.eliminado), bando = (g) => (g.eq < 0 ? 'x' + g.i : g.eq);

// ---- ganar
export function ganaRonda(j, gana) {
  for (const o of j.g) if (o === gana || (gana.eq >= 0 && o.eq === gana.eq)) o.rondas++;
  if (gana.rondas >= j.cfg.meta) { j.termina(gana); return; }
  j.fase = 'finRonda'; j.faseT = 3.6; j.ganador = { i: gana.i, eq: gana.eq }; j.ev('ronda', gana.pos(1), { a: gana.i });
}
function ultimo(j) { // queda un solo bando
  const v = vivos(j); if (new Set(v.map(bando)).size > 1 || j.g.length < 2) return; const g = v[0] || j.ultimoEnCaer; if (g) ganaRonda(j, g);
}
function porTiempo(j) { // se acabó: gana el que va primero. Con empate se sigue hasta que alguien pase adelante
  if (j.jugado <= j.cfg.tiempo) return; let m = j.g[0]; for (const g of j.g) if (j.puntosDe(g) > j.puntosDe(m)) m = g;
  if (!j.g.some((o) => (o.eq < 0 ? o !== m : o.eq !== m.eq) && Math.floor(j.puntosDe(o)) === Math.floor(j.puntosDe(m)))) j.termina(m);
}
function suma(j, g, p) { g.puntos++; j.ev('punto', p, { a: g.i, v: g.puntos }); if (j.puntosDe(g) >= metaDe(j, g)) j.termina(g); }
// en equipo suman entre todos: hay que juntar más
export const metaEquipo = (modo, meta, n) => (n < 1 || modo === 'corona' || MODOS[modo].rondas ? meta : Math.ceil(meta * (1 + n) / 2));
export const metaDe = (j, g) => metaEquipo(j.mapa.modo, j.cfg.meta, g.eq < 0 ? 0 : j.g.filter((o) => o.eq === g.eq).length);
const tocaCampana = (j, g) => { const c = j.mapa.campana, p = g.pos(0); return g.activo && p.y > c.y + 0.4 && p.y < c.y + 2.4 && distH(p, c) < 1.05; };

// del mejor al peor, para el torneo: [{ i, lugar }]. Los empatados comparten lugar
export function puestos(j) {
  const nota = (g) => (j.modo.rondas ? g.rondas * 1000 + (g.eliminado ? g.cayo : 100 + Math.max(0, g.pos(0).y)) : Math.floor(g.puntos * 10)), gana = j.ganador?.i ?? -1;
  const l = j.g.map((g) => ({ i: g.i, n: g.i === gana ? 1e9 : nota(g) })).sort((a, b) => b.n - a.n); l.forEach((x, k) => { x.lugar = k && l[k - 1].n === x.n ? l[k - 1].lugar : k; x.nada = !j.modo.rondas && x.i !== gana && j.g[x.i].puntos < 0.5; }); return l;
}

// hasta cuánto se juega: partida larga, corta, y una sola vuelta adentro del torneo. El tiempo solo corre en los que van por puntos
const M = (l, c, t, tl = 240, tc = 180, tt = 100) => ({ largo: { meta: l, tiempo: tl }, corto: { meta: c, tiempo: tc }, torneo: { meta: t, tiempo: tt } });
export const METAS = { torre: M(20, 12, 8, 300, 240, 110), foso: M(3, 2, 1), subida: M(3, 2, 1), muralla: M(6, 4, 3, 240, 180, 110), lianas: M(3, 2, 1), botin: M(4, 3, 2, 300, 200, 120), papa: M(2, 1, 1) };

export const MODOS = {
  corona: { reglas: porTiempo },
  foso: { rondas: true, mata: true, reglas: ultimo },

  // ---- la lava sube; el que toca la campana gana la ronda
  subida: {
    rondas: true, mata: true,
    arranca(j) { j.lava = { y: -1.2, v: 0 }; },
    paso(j, dt) {
      const L = j.lava, D = j.mapa.lava; if (j.fase !== 'juego') return; if (j.jugado > D.desde) { if (!L.v) j.ev('lavaSube', V(0, 0, 0)); const v = vivos(j), medio = v.reduce((n, g) => n + g.pos(0).y - ALTO, 0) / (v.length || 1); L.v = clamp(D.vel + D.sigue * (medio - L.y - D.a), D.vel, D.max); /* corre más si todos van lejos: siempre se la siente cerca */ L.y = Math.min(j.mapa.alto + 1, L.y + (L.y < 0 ? 0.5 : L.v) * dt); }
      for (const c of [...j.cosas]) if (c.b && !c.enMano && c.b.translation().y < L.y) { if (c.tipo === 'bomba') j.explota(c); else j.borraCosa(c); }
      for (const c of j.charcos) if (c.p.y < L.y) c.t = 0;
    },
    reglas(j) { let m = null; for (const g of j.g) if (!g.eliminado && tocaCampana(j, g) && (!m || distH(g.pos(0), j.mapa.campana) < distH(m.pos(0), j.mapa.campana))) m = g; if (m) { j.ev('campana', j.mapa.campana, { a: m.i }); ganaRonda(j, m); return; } ultimo(j); },
  },

  // ---- cada campanazo es un punto, y de vuelta al pie. Caen barriles
  muralla: {
    arranca(j) { j.tTonel = 4.5; },
    paso(j, dt) {
      if (j.fase !== 'juego') return; const T = j.mapa.toneles; j.tTonel -= dt;
      if (j.tTonel <= 0 && j.cosas.length < 14) {
        j.tTonel = Math.max(0.9, 2 - j.jugado * 0.01) * (0.7 + j.azar() * 0.6);
        const c = j.creaCosa(j.azar() < 0.16 ? 'bomba' : 'barril', V((j.azar() - 0.5) * (j.mapa.ancho * 2 - 2.2), T.y, T.z)); c.b.setRotation(qz(Math.PI / 2), true); c.vida = 14; c.fugaz = 8; c.aviso = 0.7; j.ev('tonel', c.b.translation());
      }
      for (const c of [...j.cosas]) if (c.fugaz) { if (c.aviso > 0 && (c.aviso -= dt) <= 0 && c.b && !c.cargada) { c.b.setLinvel(V((j.azar() - 0.5) * 1.4, 1.6, T.vel), true); c.b.setAngvel(V(5, 0, 0), true); c.lanzadaT = 7; c.lanzadaPor = -1; if (c.tipo === 'bomba') j.prende(c, 2 + j.azar()); } if (!c.cargada && (c.fugaz -= dt) <= 0) j.rompe(c, null); }
    },
    reglas(j) {
      for (const g of j.g) if (tocaCampana(j, g)) { j.ev('campana', j.mapa.campana, { a: g.i }); j.favorA(g, 25); const s = g.salida; suma(j, g, g.pos(1)); if (j.fase !== 'juego') return; const vida = g.vida, arma = g.arma; if (arma) g.tiraArma(false); g.reinicia(V(s.x, s.y + 0.02, s.z), Math.PI); g.vida = Math.max(vida, 60); j.ev('vuelve', g.pos(1), { b: g.i }); }
      porTiempo(j);
    },
  },

  // ---- columnas que se hunden por turnos y vuelven, cada vez menos; después se queman las sogas
  lianas: {
    rondas: true, mata: true,
    arranca(j) { j.vuelta = { n: 0, t: 5 }; },
    paso(j, dt) {
      const Z = j.vuelta; if (j.fase !== 'juego') return; Z.t -= dt;
      for (const z of j.bald) if (z.est === 3 && z.sube > 0 && (z.sube -= dt) <= 0) { z.est = 0; z.y = -4.4; j.ev('columna', z.d.c, { v: z.d.id }); }
      if (Z.t > 0) return; Z.n++; const N = j.bald.length, quedan = Z.n > 11 ? 0 : [4, 4, 3, 3, 2, 2, 2, 1][Math.min(Z.n - 1, 7)]; Z.t = Math.max(5.2, 8 - Z.n * 0.3);
      // no se repite siempre la misma: las que venían firmes tienen más chance de hundirse
      const orden = j.bald.map((z) => ({ z, k: j.azar() + (z.est === 0 ? 0.35 : 0) })).sort((a, b) => a.k - b.k).map((x) => x.z), firmes = new Set(orden.filter((z) => z.est === 0).slice(0, Math.max(1, quedan >> 1))); if (!quedan) firmes.clear();
      for (const z of orden) { if (firmes.size >= quedan) break; firmes.add(z); }
      for (const z of j.bald) { if (firmes.has(z)) { if (z.est === 3) z.sube = 0.4; } else if (z.est === 0) { z.est = 1; z.t = 2.4; j.ev('tiembla', z.d.c, { v: z.d.id }); } else z.sube = 0; }
      if (Z.n >= 5) { const v = j.sogas.filter((s) => !s.est); for (let k = 0; k < (Z.n > 9 ? 3 : 1) && v.length; k++) { const s = v.splice(Math.floor(j.azar() * v.length), 1)[0]; s.est = 1; s.t = 4; j.ev('sogaArde', s.p, { v: j.sogas.indexOf(s) }); } } void N;
    },
    reglas: ultimo,
  },

  // ---- cofres arriba, círculos abajo
  botin: {
    arranca(j) { j.tCofre = 0.1; j.sitio = null; },
    paso(j, dt) {
      if (j.fase === 'finRonda' || j.fase === 'fin') return; const hay = j.cosas.filter((c) => c.tipo === 'tesoro'); j.tCofre -= dt;
      if (hay.length < (j.g.length > 3 ? 3 : 2) && j.tCofre <= 0) { j.tCofre = 1.8; const s = j.mapa.sitios.filter((p) => p !== j.sitio && !hay.some((c) => c.b && dist(c.b.translation(), p) < 2.6)), p = s[Math.floor(j.azar() * s.length)]; if (p) { j.sitio = p; j.creaCosa('tesoro', V(p.x, p.y + 1.2, p.z)); j.ev('cofre', p); } }
    },
    reglas(j) {
      for (const c of [...j.cosas]) if (c.tipo === 'tesoro' && c.b) { const p = c.b.translation(); for (const g of j.g) if (distH(p, g.salida) < j.mapa.aro && p.y < 2.9 && (c.cargada ? c.cargada === g : p.y < 0.7)) { j.borraCosa(c); j.tCofre = Math.max(j.tCofre, 1.2); j.favorA(g, 25); j.ev('entrega', V(g.salida.x, 0.5, g.salida.z), { a: g.i }); suma(j, g, g.pos(1)); break; } if (j.fase !== 'juego') return; }
      porTiempo(j);
    },
  },

  // ---- el que tiene la bomba la pasa tocando a otro
  papa: {
    rondas: true,
    arranca(j) { j.bomba = { de: -1, t: 0, total: 1, espera: 2.2, n: 0 }; },
    paso(j, dt) {
      const Z = j.bomba; for (const g of j.g) g.apuro = 0; if (j.fase !== 'juego') return; const v = vivos(j); if (v.length < 2) return;
      if (Z.de < 0) { if ((Z.espera -= dt) > 0) return; const c = v.filter((g) => g.activo), l = c.length ? c : v; const g = l[Math.floor(j.azar() * l.length)]; Z.n++; Z.total = Z.t = Math.max(6, 14 - Z.n - j.g.length * 0.7) + j.azar() * 4; toma(j, g, -1); return; }
      const g = j.g[Z.de]; if (g.eliminado) { Z.de = -1; Z.espera = 2; return; } g.apuro = 1.12; const seg = Math.ceil(Z.t); Z.t -= dt; Z.libre -= dt; if (Math.ceil(Z.t) !== seg && Z.t < 5) j.ev('mecha', g.pos(2), { b: g.i });
      if (Z.t <= 0) { const p = g.pos(1); Z.de = -1; Z.espera = 2; j.estalla(p, null, g); j.elimina(g, 'exploto'); return; }
      if (Z.libre > 0 || !g.activo) return; let m = null, md = 0.82;
      for (const o of v) { if (o === g || !g.esRival(o) || o.noBomba > j.t) continue; const d = Math.min(dist(o.pos(1), g.pos(1)), dist(o.pos(0), g.pos(1)), dist(o.pos(1), g.puño(0)) + 0.25, dist(o.pos(1), g.puño(1)) + 0.25, g.carga?.g === o ? 0 : 9); if (d < md) { md = d; m = o; } }
      if (m) { g.noBomba = j.t + 1.6; toma(j, m, g.i); }
    },
    reglas: ultimo,
  },
};
function toma(j, g, de) { const Z = j.bomba; Z.de = g.i; Z.libre = 0.45; if (de >= 0) { const o = j.g[de]; g.ultimoDe = de; g.ultimoDeT = 5; g.bal.vl += j.azar() < 0.5 ? -1.6 : 1.6; g.tambaleo = Math.min(1, g.tambaleo + 0.5); j.favorA(o, 12); if (g.trepa) g.sueltaManos(0.3); } j.ev('pasaBomba', g.pos(2), { a: de, b: g.i }); }


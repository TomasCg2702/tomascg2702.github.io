// Los bots aprietan los mismos botones que una persona: no hacen trampa con la física.
import { V, add, sub, mul, norm, dist, distH, clamp, angDiff, fwdOf } from './math.js';
import { ALTO } from './gladiador.js';
import { MENTES, tapado, vacio, manotea } from './mentes.js';

const NIVEL = [ // torpe: cada cuánto se le enredan las patas
  { torpe: 0.3, react: 0.5, puño: 0.62, falla: 0.5, zafa: 2.2, ataca: 0.55, salta: 0.55 },
  { torpe: 0.12, react: 0.3, puño: 0.42, falla: 0.25, zafa: 3.6, ataca: 0.75, salta: 0.82 },
  { torpe: 0.03, react: 0.17, puño: 0.31, falla: 0.08, zafa: 5.5, ataca: 0.95, salta: 0.96 },
];
const mas = (g, k) => { g.in[k] = (g.in[k] + 1) & 255; };

// de "quiero ir para allá" a la palanca. Lo usan los bots y las pruebas
export function pasea(g, dt, torpe = 0) {
  const e = g.in, b = g.bm, az = g.juego.azar, m = Math.hypot(b.mx, b.mz), k = m > 1 ? 1 / m : 1; e.mx = b.mx * k; e.mz = b.mz * k; e.agachado = !!b.bajo;
  if (b.bajo && b.quieto) e.mx = e.mz = 0;
  if (torpe && m > 0.6 && g.enPiso && (b.tTorpe = (b.tTorpe ?? 3) - dt) <= 0) { b.tTorpe = (2 + az() * 4) / (torpe * 3 + 0.1); g.bal.vl += (az() < 0.5 ? -1 : 1) * (2 + az() * 3.2); g.bal.vf += az() * 2; }
}

// trepar mano por mano, apretando los clics como cualquiera: suelta la de abajo, vuelve a apretar y se agarra más arriba. Lo usan los bots y las pruebas
export function alterna(g, dt, ritmo = 0.12) {
  const e = g.in, q = g.mm ||= { l: -1, t: 0, esp: 0 }, tr = g.trepa, K = ['L', 'R'];
  if (q.l >= 0) { const l = q.l; if (!e[K[1 - l]] || !tr) { q.l = -1; if (tr || e[K[1 - l]]) e[K[l]] = true; return; } if ((q.t -= dt) > 0) { e[K[l]] = false; return; } e[K[l]] = true; q.l = -1; q.esp = ritmo; return; }
  if (!tr || g.sube || !e.L || !e.R || !g.manos.every((m) => m.en && (m.en.v ?? 1) >= 1)) return;
  const fw = fwdOf(e.yaw), sube = tr.soga ? e.pitch > 0.2 && e.mx * fw.x + e.mz * fw.z > 0.3 : -(e.mx * tr.n.x + e.mz * tr.n.z) > 0.25;
  if (!sube || !(tr.toca >= 0) || (q.esp -= dt) > 0) return; q.l = tr.toca; q.t = 0.07; e[K[q.l]] = false;
}

// correr: solo derecho, con piso firme y nada raro adelante. El torpe tarda en animarse
export function apura(j, g, dt) {
  const e = g.in, b = g.bm, n = clamp(g.nivel | 0, 0, 2); if (!b) return; const m = Math.hypot(e.mx, e.mz), a = Math.atan2(e.mx, e.mz);
  if (m < 0.85 || e.agachado || g.trepa || g.sube || g.carga || g.borracho > 0 || j.sismo?.est || j.mapa.modo === 'lianas' || j.fase !== 'juego') { b.tR = 0; e.corre = false; return; }
  if (!g.enPiso) return; // en el aire, como venía
  if (Math.abs(angDiff(b.aR ?? a, a)) > 0.45) b.tR = 0; b.aR = a; b.tR = (b.tR || 0) + dt; if (b.tR < [0.9, 0.4, 0.2][n]) { e.corre = false; return; }
  if ((b.tL = (b.tL || 0) - dt) > 0) return; b.tL = 0.1; const p = g.pos(0), pie = p.y - ALTO, x = e.mx / m, z = e.mz / m, B = j.mapa.barra, r = b.modo === 'pelear' && b.rival;
  e.corre = !(r && distH(r.pos(0), p) < 2) && !(B && Math.hypot(p.x - B.p.x, p.z - B.p.z) < B.r1 + 1.2)
    && [0.8, 1.6, 2.5].every((s) => { const y = j.sueloEn(p.x + x * s, p.z + z * s, pie + 0.7); return y != null && Math.abs(y - pie) < 0.35; })
    && ![...j.pinchos, ...j.charcos].some((t) => { const dx = t.p.x - p.x, dz = t.p.z - p.z, l = dx * x + dz * z; return Math.abs(t.p.y - pie) < 0.7 && l > -0.3 && l < 3 && Math.abs(dx * z - dz * x) < (t.r || 0.6) + 0.5; });
}

function grafo(m) {
  if (m.grafo) return m.grafo;
  const n = m.ruta.nodos, k = Object.keys(n), g = { k, p: {}, v: {} };
  for (const a of k) { g.p[a] = V(...n[a]); g.v[a] = []; }
  for (const l of m.ruta.lados) { const [a, b] = l.split(/[->]/); g.v[a].push(b); if (l.includes('-')) g.v[b].push(a); }
  return (m.grafo = g);
}
function camino(gr, a, b) {
  const costo = { [a]: 0 }, de = {}, cola = [a], visto = new Set();
  while (cola.length) {
    cola.sort((x, y) => costo[x] - costo[y]);
    const u = cola.shift(); if (u === b) break; if (visto.has(u)) continue; visto.add(u);
    for (const v of gr.v[u]) { const c = costo[u] + dist(gr.p[u], gr.p[v]); if (!(v in costo) || c < costo[v]) { costo[v] = c; de[v] = u; cola.push(v); } }
  }
  if (!(b in costo)) return null;
  const r = [b]; while (r[0] !== a) r.unshift(de[r[0]]); return r;
}
const cercano = (gr, p, pie) => { // nodo alcanzable más cercano: no vale uno que esté más arriba
  let m = null, md = 1e9;
  for (const k of gr.k) { const q = gr.p[k], dy = q.y - pie; if (dy > 0.55) continue; const d = distH(p, q) + Math.abs(dy) * 4; if (d < md) { md = d; m = k; } }
  return m;
};

export function piensa(j, g, dt) {
  const e = g.in, m = j.mapa, N = NIVEL[clamp(g.nivel | 0, 0, 2)], az = j.azar;
  const b = g.bm || (g.bm = { t: 0, tG: 0, tZ: 0, modo: 'ir', obj: null, ruta: null, atasco: 0, pa: g.pos(0), giro: 0, tS: 0, tP: az() * 3, hold: 0, mx: 0, mz: 0 });
  b.t -= dt; b.tG -= dt; b.tP -= dt; b.tS -= dt;
  if (j.fase !== 'juego') { b.mx = b.mz = 0; e.L = e.R = false; pasea(g, dt); return; }
  // en el piso o en brazos ajenos: patalear
  if (!g.activo) {
    b.mx = b.mz = 0; e.L = e.R = false;
    b.tZ -= dt; if (b.tZ <= 0) { b.tZ = 1 / N.zafa * (0.6 + az() * 0.8); mas(g, 'salto'); }
    b.ruta = null; pasea(g, dt); return;
  }
  const yo = g.pos(1), p0 = g.pos(0), pie = p0.y - ALTO, ME = MENTES[m.modo];
  e.pitch = 0; b.bajo = false;
  if (b.soga != null) { if (porSoga(j, g, b, dt, pie)) { pasea(g, dt); return; } b.soga = null; e.L = e.R = false; }

  // ---- decidir
  if (b.t <= 0) { b.t = N.react * (0.7 + az() * 0.8); decide(j, g, b, N); }
  const manda = ME?.manda && !g.carga ? ME.manda(j, g, b, dt, N) : false; if (manda === true) { pasea(g, dt, N.torpe * 0.3); return; }
  let ir = null, mira = null, puedeCaer = false;
  const r = b.rival && !b.rival.eliminado ? b.rival : null;

  if (g.carga) { // tengo a alguien (o algo) en alto: al borde y a volar
    e.L = e.R = true;
    b.tCarga = (b.tCarga || 0) + dt;
    let tiro = null;
    if (g.carga.cosa?.tipo === 'tesoro') { ir = porRuta(j, g, b, V(g.salida.x, ALTO, g.salida.z), pie, dt); mira = ir; b.trepar = false; if (b.tCarga > 14) { tiro = true; b.tCarga = 0; } }
    else if (g.carga.g) {
      const bo = bordeCerca(j, p0);
      ir = bo.p; mira = bo.p;
      tiro = distH(p0, bo.p) < bo.margen || b.tCarga > 2.6;
      e.pitch = 0.1;
    } else {
      const o = masCerca(j, g, 14);
      if (o) { mira = o.pos(1); const d = distH(mira, p0); e.pitch = clamp(d * 0.035 - 0.12 + (mira.y - yo.y) * 0.06, -0.3, 0.7); tiro = b.tCarga > 0.5 && (d < 8 || b.tCarga > 2); if (d > 6) ir = mira; } else tiro = b.tCarga > 0.6;
    }
    if (mira) girar(g, mira, dt, 9);
    const alineado = !mira || Math.abs(angDiff(e.yaw, Math.atan2(mira.x - p0.x, mira.z - p0.z))) < 0.35;
    if (tiro && alineado) { e.L = e.R = false; b.tCarga = 0; b.t = 0.3; }
    andar(j, g, b, ir, dt, false);
    esquivaBarra(j, g, b, N);
    pasea(g, dt, N.torpe);
    return;
  }
  b.tCarga = 0;

  if (b.modo === 'pelear' && r) {
    const q = r.pos(1), d = distH(q, yo), dy = q.y - yo.y;
    mira = q;
    if (r.ko || (r.flojoT > 0.5 && d < 1.6)) { // desmayado: agarrarlo con las dos manos
      const suelo = r.pos(1);
      ir = d > 0.55 ? suelo : null;
      e.L = e.R = d < 1.25 && b.tG < 0;
      if (e.L) { b.hold += dt; if (b.hold > 2) { b.hold = 0; b.tG = 0.8; e.L = e.R = false; } }
    } else {
      e.L = e.R = false; b.hold = 0;
      const quiero = g.arma ? 0.9 + g.arma.datos.largo * 0.5 : 0.95;
      if (d > quiero) ir = V(q.x + b.giro * 0.4, q.y, q.z); else if (d < 0.6) ir = add(yo, mul(norm(V(yo.x - q.x, 0, yo.z - q.z)), 0.6));
      else ir = add(yo, V((q.z - yo.z) * b.giro, 0, -(q.x - yo.x) * b.giro));
      if (Math.abs(dy) < 0.9 && b.tG <= 0 && Math.abs(angDiff(e.yaw, Math.atan2(q.x - yo.x, q.z - yo.z))) < 0.5) {
        if (d < quiero + 0.35) {
          b.tG = N.puño * (0.75 + az() * 0.7);
          if (az() < N.falla) b.tG += 0.35;
          const haciaBorde = peligroDetras(j, yo, q);
          if (g.frenoPatada <= 0 && az() < (haciaBorde ? 0.7 : 0.12)) mas(g, 'patada');
          else if (g.arma && az() < 0.85) mas(g, 'nR');
          else mas(g, (b.lado = !b.lado) ? 'nL' : 'nR');
        } else if (d > 2 && d < 3.8 && g.frenoPlancha <= 0 && b.tP <= 0 && az() < 0.4 && !peligroDetras(j, yo, q)) { b.tP = 5 + az() * 6; b.tG = 0.6; mas(g, 'planchazo'); }
        else if (g.arma && d > 4 && d < 9 && b.tP <= 0 && az() < 0.15) { b.tP = 5; mas(g, 'usar'); }
      }
    }
  } else if (b.modo === 'arma' && b.cosa && b.cosa.b && !b.cosa.enMano && !g.arma) {
    ir = b.cosa.b.translation(); mira = ir; e.L = e.R = false;
    if (distH(ir, p0) < 1.1) { mas(g, 'usar'); b.modo = 'ir'; b.t = 0; }
  } else if (b.modo === 'vino' && b.cosa && b.cosa.b) {
    ir = b.cosa.b.translation(); mira = ir; e.L = e.R = false;
    if (distH(ir, p0) < 1.1) { mas(g, 'usar'); b.modo = 'ir'; b.t = 0; }
  } else if (b.modo === 'cosa' && b.cosa && b.cosa.b && !b.cosa.cargada && !b.cosa.rota) {
    ir = b.cosa.b.translation(); mira = ir;
    const d = distH(ir, p0); e.L = e.R = d < 1.2; if (d < 0.6) ir = null;
    b.hold += dt; if (b.hold > 4) { b.modo = 'ir'; b.hold = 0; }
  } else { e.L = e.R = false; b.hold = 0; ir = b.obj; }

  if (m.ruta) ir = porRuta(j, g, b, ir, pie, dt);
  else if (ir) ir = sobreBaldosas(j, g, ir);
  else if (m.modo === 'foso') { const z = baldosa(j, p0); if (!z || z.est !== 0) ir = sobreBaldosas(j, g, V(0, 0, 0)); }

  girar(g, mira || ir, dt, 5 + g.nivel * 3);
  andar(j, g, b, ir, dt, b.trepar);
  esquivaBarra(j, g, b, N);
  esquivaPinchos(j, g, ir);
  esquivaAzotes(j, g, b, N, pie);
  ME?.reflejo?.(j, g, b, N);
  if (manda === 'suelto') { const c = norm(V(-(p0.x - (b.firme?.d.c.x ?? 0)), 0, -(p0.z - (b.firme?.d.c.z ?? 0)))); b.mx = c.x; b.mz = c.z; }
  if (m.nucleo || m.toneles) manotea(j, g, b, N, pie); else salvarse(j, g, b, N, pie);
  pasea(g, dt, N.torpe);
}

function masCerca(j, g, max) {
  let r = null, md = max; const y = g.pos(1);
  for (const o of j.g) if (g.esRival(o)) { const d = dist(o.pos(1), y) + (o.corona ? -2.5 : 0) + Math.abs(o.pos(1).y - y.y) * 1.5; if (d < md) { md = d; r = o; } }
  return r;
}
function decide(j, g, b, N) {
  const m = j.mapa, az = j.azar, yo = g.pos(1);
  b.giro = az() < 0.5 ? (az() - 0.5) * 1.6 : 0;
  const r = masCerca(j, g, 60), dr = r ? dist(r.pos(1), yo) : 99;
  const arma = !g.arma && !g.corona && j.cosas.find((c) => c.tipo === 'arma' && !c.enMano && c.b && c.lanzadaT <= 0 && distH(c.b.translation(), yo) < 4.5 && Math.abs(c.b.translation().y - (yo.y - 1.2)) < 0.7 && pisable(j, c.b.translation()));
  const vino = g.vida < 75 && !g.corona && j.cosas.find((c) => c.tipo === 'vino' && c.b && distH(c.b.translation(), yo) < 4 && Math.abs(c.b.translation().y - (yo.y - 1.2)) < 0.7 && pisable(j, c.b.translation()));
  if (vino && !g.trepa && dr > 1.6) { b.rival = r; b.modo = 'vino'; b.cosa = vino; return; }
  const cosa = !g.arma && !g.corona && dr < 9 && az() < 0.25 && j.cosas.find((c) => c.tipo !== 'arma' && c.tipo !== 'vino' && c.b && !c.cargada && !c.mecha && distH(c.b.translation(), yo) < 2.6 && Math.abs(c.b.translation().y - (yo.y - 0.9)) < 0.7 && pisable(j, c.b.translation()));
  b.rival = r;
  if (MENTES[m.modo]) { MENTES[m.modo].decide(j, g, b, N, { r, dr }); return; }
  if (m.modo === 'foso') {
    if (r && (r.ko || r.flojoT > 0.6) && dr < 4) { b.modo = 'pelear'; return; }
    if (arma && dr > 1.8) { b.modo = 'arma'; b.cosa = arma; return; }
    if (cosa && dr > 2.5) { b.modo = 'cosa'; b.cosa = cosa; b.hold = 0; return; }
    if (r && az() < N.ataca + 0.2) { b.modo = 'pelear'; return; }
    b.modo = 'ir'; const a = az() * 6.28; b.obj = V(Math.sin(a) * 3.5, 0, Math.cos(a) * 3.5); return;
  }
  const c = j.corona, arriba = j.enCima(g);
  if (g.corona) {
    b.modo = r && dr < 1.7 && arriba && az() < 0.8 ? 'pelear' : 'ir';
    b.obj = arriba ? V(c.p.x > 0 ? 1 : -1, m.niveles.N3, (Math.floor(j.t / 3) % 2 ? 1 : -1) * 0.7) : V(0, m.niveles.N3, 0);
    return;
  }
  const quien = c.en === 1 ? j.g[c.de] : null;
  if (r && dr < (r.corona ? 3 : 1.9) && (az() < N.ataca || r.corona) && !g.trepa) { b.modo = 'pelear'; return; }
  if (r && r.ko && dr < 3 && az() < 0.7) { b.modo = 'pelear'; return; }
  if (arma && dr > 2.2 && az() < 0.8) { b.modo = 'arma'; b.cosa = arma; return; }
  if (cosa) { b.modo = 'cosa'; b.cosa = cosa; b.hold = 0; return; }
  b.modo = 'ir';
  b.obj = quien ? quien.pos(1) : c.p;
  if (quien && !g.esRival(quien)) b.obj = r && dr < 9 ? r.pos(1) : c.p;
  const so = b.obj.y > 4 && yo.y < 3 && !b.cata && !g.trepa && az() < 0.22 ? j.sogas.findIndex((S) => distH(S.p, yo) < 3.2 && Math.abs(S.p.y - S.l - yo.y) < 1.6 && !S.n) : -1; if (so >= 0) { b.soga = so; b.tSoga = 14; b.colgo = b.arriba = false; b.ruta = null; return; }
  // la catapulta, si está lista y vale la pena
  if (yo.y < 2 && b.obj.y > 4 && !b.cata && az() < 0.12) { const k = j.catas.find((x) => x.listo <= 0 && distH(x.p, yo) < 11); if (k) b.cata = k; }
}
// subir por una soga: ir hasta abajo, saltar, trepar, hamacarse hacia la torre y soltarse en el aire
function porSoga(j, g, b, dt, pie) {
  const S = j.sogas[b.soga], e = g.in, p = g.pos(0), n = j.mapa.niveles; b.tSoga -= dt; if (b.tSoga < 0 || g.corona || g.sube) return false;
  const c = norm(V(-S.p.x, 0, -S.p.z)); e.yaw += clamp(angDiff(e.yaw, Math.atan2(c.x, c.z)), -6 * dt, 6 * dt);
  if (!g.trepa) {
    if (b.colgo) { b.mx = c.x; b.mz = c.z; e.L = e.R = !g.enPiso; return !g.enPiso; } // ya saltó: a llegar al borde
    const d = V(S.p.x - p.x, 0, S.p.z - p.z), l = Math.hypot(d.x, d.z); e.pitch = 0.5; b.mx = l > 0.25 ? d.x / l * Math.min(1, l) : 0; b.mz = l > 0.25 ? d.z / l * Math.min(1, l) : 0; e.L = e.R = l < 0.7;
    if (l < 0.45 && g.enPiso && b.tS <= 0) { b.tS = 0.8; mas(g, 'salto'); } return l < 4.5;
  }
  if (!g.trepa.soga) return false; b.colgo = true; e.L = e.R = true;
  if (!b.arriba) { e.pitch = 0.5; b.mx = Math.sin(e.yaw); b.mz = Math.cos(e.yaw); if (pie > (g.nivel ? n.N3 + 0.35 : n.N2 + 0.6) || g.agarre < 45) b.arriba = true; return true; }
  const w = S.w.x * c.x + S.w.z * c.z, u = S.u.x * c.x + S.u.z * c.z, k = w >= 0 ? 1 : -1; b.mx = c.x * k; b.mz = c.z * k;
  if ((w * S.L > 3.2 && u > 0.12 && u < 0.5) || g.agarre < 9) { b.mx = c.x; b.mz = c.z; mas(g, 'salto'); }
  return true;
}
function pisable(j, p) { if (j.mapa.modo !== 'foso') return true; const z = baldosa(j, p); return !!z && z.est === 0; }

// ---- moverse
function girar(g, q, dt, vel) {
  if (!q) return;
  const p = g.pos(0); if (distH(p, q) < 0.15) return;
  const d = angDiff(g.in.yaw, Math.atan2(q.x - p.x, q.z - p.z));
  g.in.yaw += clamp(d, -vel * dt * 1.6, vel * dt * 1.6);
}
function andar(j, g, b, q, dt, trepar) {
  const e = g.in, p = g.pos(0);
  if (!q || distH(p, q) < 0.18) { b.mx = b.mz = 0; b.atasco = 0; if (!trepar) return; }
  if (q) { const d = norm(V(q.x - p.x, 0, q.z - p.z)), k = distH(p, q) < 0.7 ? 0.5 : 1; b.mx = d.x * k; b.mz = d.z * k; } // cerca, pasitos
  // si no avanza, probar otra cosa: saltar, correrse, o cambiar de ruta
  if (dist(p, b.pa) > 0.35) { b.pa = p; b.atasco = 0; } else b.atasco += dt;
  if (!g.trepa && !g.sube && b.atasco > 0.55 && b.tS <= 0) { b.tS = 0.7; mas(g, 'salto'); }
  if (b.atasco > 1.6 && !g.trepa) { const s = Math.sin(j.t * 3 + g.i) > 0 ? 1 : -1; const x = b.mx; b.mx = b.mz * s; b.mz = -x * s; }
  if (b.atasco > 3) { b.ruta = null; b.cata = null; b.atasco = 0; b.modo = 'ir'; }
  if (trepar) {
    e.L = e.R = true;
    if (g.enPiso && b.tS <= 0 && b.atasco > 0.12) { b.tS = 0.75; mas(g, 'salto'); }
  }
}
function porRuta(j, g, b, q, pie, dt) {
  b.trepar = false;
  if (!q) return null;
  const p = g.pos(0), m = j.mapa, gr = grafo(m);
  if (g.trepa || g.sube) { // mientras trepa, siempre hacia la pared
    b.trepar = true; const n = (g.trepa || g.sube).n; return V(p.x - n.x, p.y, p.z - n.z);
  }
  if (b.cata) {
    const c = b.cata; if (c.listo > 0 || pie > 1) b.cata = null; else {
      if (distH(p, c.p) < 0.4) return null;
      const al = Math.hypot(p.x, p.z); if (!m.niveles && !tapado(j, g, p, c.p, pie)) return c.p; // rodear la torre si hace falta
      if (al > 8.6 && Math.sign(p.x) === Math.sign(c.p.x)) return c.p;
      const a = Math.atan2(p.x, p.z), s = Math.sign(angDiff(a, Math.atan2(c.p.x, 0.001))) || 1;
      return V(Math.sin(a + s * 0.5) * 11, 0, Math.cos(a + s * 0.5) * 11);
    }
  }
  const dy = q.y - (pie + ALTO);
  if (Math.abs(dy) < 0.85 && (distH(p, q) < 3 || Math.abs(pie) < 0.3) && !(m.niveles ? cruzaTorre(p, q, pie) : tapado(j, g, p, q, pie))) { b.ruta = null; return q; }
  b.tR = (b.tR || 0) - dt;
  if (!b.ruta || b.tR <= 0) {
    const a = cercano(gr, p, pie), z = cercano(gr, q, q.y - 0.4);
    b.ruta = a && z ? camino(gr, a, z) : null; b.tR = 2.5; b.paso = 0;
    if (b.ruta && b.ruta.length > 1) { const u = gr.p[b.ruta[0]], v = gr.p[b.ruta[1]]; if (Math.abs(u.y - pie) < 0.3 && distH(p, v) < distH(u, v)) b.paso = 1; }
  }
  if (!b.ruta) return q;
  let u = gr.p[b.ruta[b.paso]];
  if (u && distH(p, u) < 0.6 && Math.abs(u.y - pie) < 0.5) { b.paso++; b.tR = 3; u = gr.p[b.ruta[b.paso]]; }
  if (!u) { b.ruta = null; return q; }
  const sube = u.y - pie;
  const escal = b.ruta[b.paso] === 'n1' || b.ruta[b.paso] === 's1' || b.ruta[b.paso] === 'te' || b.ruta[b.paso] === 'to';
  if (sube > 0.5 && !escal) { b.trepar = distH(p, u) < 3.4; }
  return u;
}
const cruzaTorre = (p, q, pie) => { // ¿la línea recta pasa por adentro de un nivel más alto?
  const r = pie < 0.8 ? 6.6 : pie < 2.8 ? 4.1 : pie < 4.6 ? 2.2 : 0;
  if (!r) return false;
  for (let k = 1; k < 6; k++) { const x = p.x + (q.x - p.x) * k / 6, z = p.z + (q.z - p.z) * k / 6; if (Math.abs(x) < r && Math.abs(z) < r) return true; }
  return false;
};

// ---- el foso
function baldosa(j, p) {
  const r = Math.hypot(p.x, p.z), a = (Math.atan2(p.x, p.z) + Math.PI * 2) % (Math.PI * 2);
  for (const z of j.bald) { const d = z.d; if (d.anillo === 0 ? r < d.r1 : r >= d.r0 && r < d.r1 && a >= d.a0 && a <= d.a1) return z.est < 2 ? z : null; }
  return null;
}
function sobreBaldosas(j, g, q) {
  const p = g.pos(0), aca = baldosa(j, p);
  const segura = () => { let m = null, md = 1e9; for (const z of j.bald) if (z.est === 0) { const d = distH(p, z.d.c) + z.d.anillo * 0.4; if (d < md) { md = d; m = z; } } return m ? V(m.d.c.x, 0, m.d.c.z) : V(0, 0, 0); };
  if (!aca || aca.est === 1) return segura();
  const d = norm(V(q.x - p.x, 0, q.z - p.z)), l = Math.min(1.1, distH(p, q));
  const sig = baldosa(j, add(p, mul(d, l))), cerca = baldosa(j, add(p, mul(d, 0.5)));
  if (sig && sig.est === 0 && cerca) return q;
  // rodear el hueco pasando por el centro
  const c = V(-p.x * 0.6 + d.z, 0, -p.z * 0.6 - d.x), dd = norm(c), s2 = baldosa(j, add(p, mul(dd, 1)));
  return s2 && s2.est === 0 ? add(p, mul(dd, 1.2)) : V(aca.d.c.x, 0, aca.d.c.z);
}
function bordeCerca(j, p) {
  if (j.mapa.modo === 'foso') { // el vacío más cercano, mirando en 16 direcciones
    let m = null, md = 1e9;
    for (let k = 0; k < 16; k++) { const a = k / 16 * Math.PI * 2, d = fwdOf(a); for (let l = 0.4; l < 9; l += 0.35) if (!baldosa(j, add(p, mul(d, l)))) { if (l < md) { md = l; m = add(p, mul(d, l + 0.6)); } break; } }
    return { p: m || V(9, 0, 0), margen: 1.75 };
  }
  if (!j.mapa.niveles) return { p: vacio(j, p) || add(p, mul(fwdOf(Math.atan2(p.x, p.z)), 2)), margen: 1.5 };
  const n = j.mapa.niveles, y = p.y - ALTO, r = y > n.N3 - 0.4 ? n.R3 : y > n.N2 - 0.4 ? n.R2 : y > n.N1 - 0.4 ? n.R1 : 0;
  if (!r) { const d = fwdOf(Math.atan2(p.x, p.z)); return { p: add(p, mul(d, 2)), margen: 5 }; }
  const dx = r - Math.abs(p.x), dz = r - Math.abs(p.z);
  return { p: dx < dz ? V(Math.sign(p.x || 1) * (r + 0.8), p.y, p.z) : V(p.x, p.y, Math.sign(p.z || 1) * (r + 0.8)), margen: 1.6 };
}
function peligroDetras(j, yo, q) { // ¿si lo empujo, se cae?
  const d = norm(V(q.x - yo.x, 0, q.z - yo.z)), l = add(q, mul(d, 2.2));
  if (j.mapa.modo === 'foso') return !baldosa(j, l);
  if (!j.mapa.niveles) { const y = j.sueloEn(l.x, l.z, q.y - ALTO); return y == null || y < q.y - ALTO * 2 - 0.6; }
  const n = j.mapa.niveles, y = q.y - ALTO - 0.3, r = y > n.N3 - 0.5 ? n.R3 : y > n.N2 - 0.5 ? n.R2 : y > n.N1 - 0.5 ? n.R1 : 99;
  return Math.max(Math.abs(l.x), Math.abs(l.z)) > r;
}

// ---- reflejos
function esquivaAzotes(j, g, b, N, pie) {
  const p = g.pos(0), T = j.mapa.tronco, t = j.tronco, s = j.sismo;
  if (T && t.est && pie < 0.6 && !g.trepa && !g.sube) {
    const eta = (p.z - t.z) * t.dir / T.vel, dx = p.x - t.x;
    if (Math.abs(dx) < T.largo + 0.35 && eta > -0.05) {
      if (t.est === 2 && eta < 0.3) { if (b.tr !== t.dio) { b.tr = t.dio; b.trN = -1; } if (b.trN !== j.tronco.dir * 9 + t.x) { b.trN = j.tronco.dir * 9 + t.x; if (j.azar() < N.salta) mas(g, 'salto'); } }
      else if (g.nivel > 0 && eta < 1.6) { b.mx = Math.sign(dx || 1); b.mz *= 0.3; } // correrse
    } else if (eta < 0) b.trN = -1;
  }
  if (s.est && (s.est === 2 || s.t < 0.4)) { if (!b.enSis) { b.enSis = true; b.calma = j.azar() < N.salta; } if (b.calma) { b.bajo = b.quieto = true; b.mx = b.mz = 0; } } else { b.enSis = false; b.quieto = false; }
  for (const c of j.charcos) if ((c.tipo === 'fuego' || g.nivel > 1) && Math.abs(c.p.y - pie) < 0.6) { const dx = p.x - c.p.x, dz = p.z - c.p.z, d = Math.hypot(dx, dz) || 1; if (d < c.r + 0.75) { const k = d < c.r + 0.2 ? 1.5 : 0.8; b.mx += dx / d * k + dz / d * 0.4; b.mz += dz / d * k - dx / d * 0.4; } }
}
function esquivaBarra(j, g, b, N) {
  const z = j.mapa.barra; if (!z || j.barra.v < 0.3 || !g.enPiso) return;
  const p = g.pos(0), dy = p.y - ALTO - z.p.y + 0.44, r = Math.hypot(p.x - z.p.x, p.z - z.p.z);
  if (Math.abs(dy) > 0.5 || r > z.r1 + 0.4) return;
  const f = Math.atan2(p.x - z.p.x, p.z - z.p.z);
  for (let k = 0; k < z.brazos; k++) {
    const a = j.barra.a + k / z.brazos * Math.PI * 2;
    const falta = (((f - a) % (Math.PI * 2)) + Math.PI * 2) % (Math.PI * 2) / j.barra.v;
    if (z.altos?.[k]) { if (falta < 0.5 || falta > Math.PI * 2 / j.barra.v - 0.2) { if (b.cede !== k + Math.floor(j.t / 2) * 9) { b.cede = k + Math.floor(j.t / 2) * 9; b.agacha = j.azar() < N.salta; } if (b.agacha) b.bajo = true; } continue; }
    if (falta < 0.36 && falta > 0.12 && b.barra !== Math.floor(j.t)) { b.barra = Math.floor(j.t); if (j.azar() < N.salta) mas(g, 'salto'); }
  }
}
function esquivaPinchos(j, g, ir) {
  const p = g.pos(0);
  for (const t of j.pinchos) {
    if (Math.abs(p.y - ALTO - t.p.y) > 0.6) continue;
    const dx = p.x - t.p.x, dz = p.z - t.p.z, d = Math.max(Math.abs(dx), Math.abs(dz));
    if (d < t.r + 0.55) { const s = Math.abs(dx) > Math.abs(dz) ? V(Math.sign(dx || 1), 0, 0) : V(0, 0, Math.sign(dz || 1)); const k = d < t.r + 0.15 ? 1.4 : 0.7; g.bm.mx += s.x * k; g.bm.mz += s.z * k; if (d < t.r && !ir) { g.bm.mx = s.x; g.bm.mz = s.z; } }
  }
}
function salvarse(j, g, b, N, pie) { // cayendo del borde: ¡agarrate!
  if (j.mapa.modo !== 'foso') return;
  if (g.trepa || g.sube) { const n = (g.trepa || g.sube).n; g.in.L = g.in.R = true; g.bm.mx = -n.x; g.bm.mz = -n.z; g.in.yaw = Math.atan2(-n.x, -n.z); return; }
  if (g.enPiso || pie > -0.15) { b.salva = null; return; }
  if (b.salva == null) b.salva = j.azar() < N.salta * 0.8;
  if (!b.salva) return;
  const p = g.pos(0); let m = null, md = 9;
  for (const z of j.bald) if (z.est === 0) { const d = distH(p, z.d.c); if (d < md) { md = d; m = z.d.c; } }
  if (!m) return;
  const d = norm(V(m.x - p.x, 0, m.z - p.z));
  g.bm.mx = d.x; g.bm.mz = d.z; g.in.yaw = Math.atan2(d.x, d.z); g.in.L = g.in.R = true;
}
void sub;

// Agarrarse, colgarse y trepar. Las manos se pegan donde tocan y el cuerpo cuelga de ellas con todo su peso:
// los brazos son dos sogas que se acortan (tirar) y después empujan para abajo (pasar el borde). Cuánto tiran lo dice la mirada, o W.
// Subir es mano por mano y lo hace el que juega: suelta una, hace fuerza con la otra, y al apretar de nuevo esa mano se agarra más arriba.
import { V, add, sub, mul, mad, dot, len, lenH, norm, dist, clamp, lerp, smooth, fwdOf, angDiff, qrot, qinv } from './math.js';
import { G, ALTO, LARGO_BRAZO, RAYO_MUNDO } from './gladiador.js';
import { enSoga } from './sogas.js';
import { juntaPies } from './pies.js';

const CERCA = 0.05, L0 = 0.6; // hombros casi a la altura de las manos; brazo estirado (LARGO_BRAZO menos un pelo)
const DOS = 0.24, UNA = 0.02, ALCANCE = 0.56; // con las dos agarradas cuelga con los codos doblados; con una sola, ese brazo lo levanta del todo y la otra llega más lejos

// ---- dónde está una mano: apoyada, o viajando hacia su próximo agarre
export const puntoMuro = (en) => (en.muro ? add(en.muro.translation(), qrot(en.muro.rotation(), en.local)) : en.p);
export function dondeMano(en) {
  const q = puntoMuro(en); if (en.v >= 1) return q;
  const u = smooth(en.v), k = Math.sin(u * Math.PI); return V(lerp(en.de.x, q.x, u) + en.n.x * 0.12 * k, lerp(en.de.y, q.y, u) + 0.05 * k, lerp(en.de.z, q.z, u) + en.n.z * 0.12 * k);
}
export function ponMano(g, m, ap, T = 0.12) {
  const de = m.en && m.en.n ? dondeMano(m.en) : g.puño(m.lado);
  m.en = { muro: ap.cuerpo, p: ap.p, local: ap.local, n: ap.n, nn: ap.nn, borde: ap.borde, piso: ap.piso, de, v: 0, T, t: 0 }; m.busca = null;
}

// ---- buscar de dónde agarrarse
function apoyo(hit, p, n, borde, fuera, piso = false) {
  const cuerpo = hit.collider.parent(); if (cuerpo && cuerpo.isDynamic()) return null;
  const mueve = cuerpo && !cuerpo.isFixed() ? cuerpo : null;
  return { cuerpo: mueve, p, local: mueve ? qrot(qinv(cuerpo.rotation()), sub(p, cuerpo.translation())) : null, n: fuera, borde, nn: n, piso };
}
const cuanto = (h) => h.timeOfImpact ?? h.toi;
// h: el hombro. Primero un borde al alcance; si no, la pared a la altura de la mano
// o: { sep: corrimiento al costado, y: altura exacta en la pared, liso: no buscar bordes }
export function buscaApoyo(g, h, lado, subir = 0, elev = 0.55, hacia = null, o = {}) {
  const { R, w } = g, f = hacia || fwdOf(g.in.yaw), lado1 = V(f.z, 0, -f.x), sep = o.sep ?? (lado ? -0.2 : 0.2), cos = g.pos(0), ox = cos.x + lado1.x * sep, oz = cos.z + lado1.z * sep;
  const pared = w.castRayAndGetNormal(new R.Ray(V(ox, h.y + subir, oz), f), 0.95, true, undefined, RAYO_MUNDO);
  const bajo = pared || w.castRayAndGetNormal(new R.Ray(V(cos.x, cos.y - 0.1, cos.z), f), 0.95, true, undefined, RAYO_MUNDO);
  if (!bajo || Math.abs(bajo.normal.y) > 0.6) return null;
  const t1 = cuanto(bajo), fuera = norm(V(bajo.normal.x, 0, bajo.normal.z)), px = ox + f.x * (t1 + 0.12), pz = oz + f.z * (t1 + 0.12), arriba = h.y + 0.62 + subir;
  const tope = o.liso ? null : w.castRayAndGetNormal(new R.Ray(V(px, arriba, pz), V(0, -1, 0)), 1.35, false, undefined, RAYO_MUNDO);
  if (tope) {
    const y = arriba - cuanto(tope);
    if (tope.normal.y > 0.7 && y > cos.y - ALTO + 0.85 && y < arriba - 0.02 && !w.castRay(new R.Ray(V(px, y + 0.1, pz), V(0, 1, 0)), 0.8, true, undefined, RAYO_MUNDO)) return apoyo(tope, V(px - f.x * 0.08, y + 0.02, pz - f.z * 0.08), tope.normal, true, fuera);
  }
  if (!pared) return null;
  const t2 = cuanto(pared), p = V(ox + f.x * (t2 - 0.03), o.y ?? h.y + (subir ? 0.36 + subir : clamp(Math.sin(elev) * 0.56, -0.12, 0.54)), oz + f.z * (t2 - 0.03));
  const alta = w.castRayAndGetNormal(new R.Ray(V(p.x - f.x * 0.4, p.y, p.z - f.z * 0.4), f), 0.8, true, undefined, RAYO_MUNDO);
  return alta ? apoyo(alta, V(p.x + f.x * (cuanto(alta) - 0.4 - 0), p.y, p.z + f.z * (cuanto(alta) - 0.4)), pared.normal, false, fuera) : null;
}
// lo que toque la palma, sea lo que sea: piso, viga, columna, techo
function palma(g, h, dir) {
  const r = g.w.castRayAndGetNormal(new g.R.Ray(h, dir), LARGO_BRAZO + 0.06, true, undefined, RAYO_MUNDO); if (!r || cuanto(r) < 0.05) return null;
  const n = r.normal, f = fwdOf(g.in.yaw), chato = Math.abs(n.y) > 0.6; return apoyo(r, mad(mad(h, dir, cuanto(r)), n, 0.03), n, false, chato ? mul(f, -1) : norm(V(n.x, 0, n.z)), n.y > 0.6);
}
// dirección al borde agarrable más cercano, si lo tengo adelante
export function bordeCerca(g) {
  const { R, w } = g, f = fwdOf(g.in.yaw), p = g.pos(0);
  // dos rayos, uno por hombro: así ninguno se cuela por la rendija entre dos baldosas
  for (const s of [0.17, -0.17]) for (const dy of [-0.5, -0.1, 0.4, 0.95]) {
    const y = p.y + dy, ox = p.x + f.z * s, oz = p.z - f.x * s, h = w.castRay(new R.Ray(V(ox, y, oz), f), 1.75, true, undefined, RAYO_MUNDO); if (!h) continue;
    const t = cuanto(h) + 0.12, x = ox + f.x * t, z = oz + f.z * t, a = w.castRayAndGetNormal(new R.Ray(V(x, y + 0.75, z), V(0, -1, 0)), 0.8, false, undefined, RAYO_MUNDO);
    if (a && a.normal.y > 0.7) return f;
  }
  return null;
}
// colgado de una mano, la otra busca más arriba: hasta donde llegue el hombro. Por eso primero hay que hacer fuerza
function siguiente(g, m, h) {
  const f = mul(g.trepa.n, -1), iz = V(f.z, 0, -f.x), e = g.in, hacia = e.mx * f.x + e.mz * f.z, costado = e.mx * iz.x + e.mz * iz.z, s = m.lado ? -1 : 1, va = Math.abs(costado) > 0.35 ? Math.sign(costado) : 0, sep = 0.2 * s + (va === s ? 0.32 * s : 0);
  if (hacia < -0.25) return buscaApoyo(g, h, m.lado, 0, 0, f, { sep, y: h.y - 0.05, liso: true }); // S: más abajo
  const otra = g.manos.find((x) => x !== m && x.en && x.en.n)?.en; if (va && hacia <= 0.25 && otra) return buscaApoyo(g, h, m.lado, 0.16, 0.55, f, { sep, y: puntoMuro(otra).y }); // A o D: a la misma altura
  return buscaApoyo(g, h, m.lado, 0.16, 0.55, f, { sep, y: h.y + ALCANCE });
}
// la mano va para donde miro y se pega a lo que toca
export function agarraMundo(g, m, h, puño) {
  if (g.trepa) { const ap = siguiente(g, m, h); if (ap) ponMano(g, m, ap, 0.16); return; }
  const camina = Math.hypot(g.in.mx, g.in.mz) > 0.3, mio = g.elev; if (g.enPiso && !(m.t > 0.12 && camina) && !(m.t > 0.3)) return;
  const ap = buscaApoyo(g, h, m.lado, 0, g.enPiso && !camina ? mio : Math.max(mio, 0.55)) || (!g.enPiso || g.in.pitch < -0.5 || g.in.pitch > 0.35 ? palma(g, h, g.brazo()) : null);
  if (!ap || (ap.piso && g.enPiso && (m.t < 0.4 || camina))) return;
  m.busca = ap.p; const d = dist(puño, ap.p); // cayendo se prende rápido; si todavía sube, que aproveche el salto
  if (d < 0.32 || (m.t > (g.enPiso || g.vel().y > 1 ? 0.2 : 0.08) && dist(h, ap.p) < LARGO_BRAZO + 0.16)) ponMano(g, m, ap, clamp(d / 5.5, 0.05, 0.13));
}

// ---- los brazos como sogas: más allá del largo no hay quien estire
function amarra(g, A, H, L, vm) {
  const d = sub(H, A), l = len(d); if (l <= L) return l; const u = mul(d, 1 / l), vn = dot(sub(g.vel(), vm), u), q = -vn - Math.min((l - L) * 14, 4.5);
  if (q < 0) g.empuja(mul(u, Math.max(q, -2.6))); return l;
}

// ---- colgarse, trepar y subir. Devuelve true si el cuerpo está en el aire, sostenido por las manos
export function escalar(g, dt) {
  const e = g.in, an = g.antes, j = g.juego;
  if (g.sube) return empujaArriba(g, dt);
  const so = g.manos.filter((x) => x.en && x.en.soga != null); if (so.length) { for (const x of g.manos) if (x.en && x.en.n) g.suelta(x, 0.1); return enSoga(g, so, dt); }
  const m = g.manos.filter((x) => x.en && x.en.n), descansa = () => { g.trepa = null; g.agarre = Math.min(100, g.agarre + dt * (g.enPiso ? 45 : 8)); return false; };
  for (const x of m) { x.en.t += dt; if (x.en.v < 1 && (x.en.v += dt / x.en.T) >= 1) { x.en.v = 1; j.ev('manotazo', puntoMuro(x.en), { a: g.i }); } }
  const s = m.filter((x) => x.en.v >= 0.7); if (!s.length) return m.length && g.trepa ? true : descansa();
  let A = V(), H = V(), n = V(), vm = V(); const k = 1 / s.length;
  for (const x of s) { const q = puntoMuro(x.en); if (x.en.muro) vm = x.en.muro.velocityAtPoint(q); A = mad(A, q, k); H = mad(H, g.hombro(x.lado), k); n = add(n, x.en.n); }
  n = norm(n); const lat = V(n.z, 0, -n.x), hacia = -(e.mx * n.x + e.mz * n.z), costado = e.mx * lat.x + e.mz * lat.z, jala = clamp((-e.pitch - 0.2) / 0.36, 0, 1), v = g.vel(), pa = g.pos(0);

  // con los pies en el piso las manos solo sujetan: se camina hasta donde da el brazo
  const pisa = g.piso && g.saltoT <= 0 && g.piso.d < ALTO + (g.trepa ? 0.08 : 0.22), enPiso = s.every((x) => x.en.piso);
  if (pisa && (enPiso || (hacia <= 0.25 && jala < 0.05))) {
    if ((enPiso ? Math.hypot(e.mx, e.mz) > 0.3 : hacia < -0.25) && (g.tiraT = (g.tiraT || 0) + dt) > 0.22) { g.tiraT = 0; g.sueltaManos(0.35); return descansa(); } if (hacia >= -0.25 && !enPiso) g.tiraT = 0;
    const q = g.manosPie ||= { paso: 0 }; q.paso = Math.max(0, q.paso - dt); // caminando de costado, las manos acompañan por el borde
    if (!enPiso && q.paso <= 0 && Math.abs(costado) > 0.35 && m.length === 2 && m.every((x) => x.en.v >= 1)) costea(g, m, n, lat, Math.sign(costado), q);
    amarra(g, A, H, L0 + 0.06, vm); return descansa();
  }
  if (!g.trepa || g.trepa.soga) { g.trepa = { n, t: 0, paso: 0, tira: clamp(1 - (A.y - H.y) / L0, 0, 0.8), f: 0, l: 0 }; g.golpe = null; }
  const tr = g.trepa; tr.t += dt; tr.n = n; tr.paso = Math.max(0, tr.paso - dt);
  g.agarre -= dt * (m.length === 1 ? 7 : 3.6) * (hacia > 0.3 || jala > 0.1 ? 1.25 : 1) * (g.corona ? 1.2 : 1);
  if (g.agarre <= 0) { g.agarre = 12; g.sueltaManos(1.1); j.ev('resbala', pa, { b: g.i }); return false; }
  if (e.salto !== an.salto || e.planchazo !== an.planchazo) { // salto de pared, con el envión que traía
    const lejos = hacia < -0.2 || Math.abs(costado) > 0.35, atras = hacia < -0.2 ? 4.5 : 0.6; g.sueltaManos(lejos ? 0.28 : 0.42); g.agarre = Math.max(4, g.agarre - 12); // derecho para arriba es un manotón: no reemplaza a las manos
    g.empuja(V(n.x * atras + lat.x * costado * 3.5 - v.x * 0.6, (lejos ? 6.2 : 3.5) - v.y, n.z * atras + lat.z * costado * 3.5 - v.z * 0.6)); g.saltoT = 0.25; j.ev('salta', g.pies(), { b: g.i }); return true;
  }

  // cuánto tiran los brazos: W es a fondo, S es aflojar; si no, la mirada. Arriba cuelga estirado, derecho se sostiene, abajo se levanta
  const quiere = hacia > 0.25 ? 1 : hacia < -0.25 ? 0 : clamp((0.3 - e.pitch) / 0.8, 0, 1);
  tr.tira += clamp(quiere - tr.tira, -2.4 * dt, 3.4 * dt); const t = smooth(tr.tira), tope = Math.max(...s.map((x) => puntoMuro(x.en).y)), quieta = m.length === 2 && m.every((x) => x.en.v >= 1), bordes = quieta && m.every((x) => x.en.borde);
  const meta = lerp(A.y, tope, 0.9 * t) - lerp(L0, bordes ? CERCA : m.length === 1 ? UNA : DOS, t); // se levanta hasta la mano de más arriba
  const vt = clamp((meta - H.y) * 8, -2.2, bordes ? 2.35 : 1.75) + vm.y, dvy = G * dt + clamp((vt - v.y) * 0.3, -G * dt, 0.5), fr = dt * (0.9 + 3 * t), cola = (dot(A, lat) - dot(H, lat)) * 5 * t;
  const dl = costado * 7 * dt + clamp((cola - dot(sub(v, vm), lat)) * 0.14 * t, -0.3, 0.3), hondo = (pa.x - A.x) * n.x + (pa.z - A.z) * n.z, vn = dot(sub(v, vm), n), dn = hacia < -0.25 ? 3 * dt : clamp((clamp((0.31 - hondo) * 7, -1.2, 1.6) - vn) * (hondo < 0.31 ? 0.16 : 0.1 * t), -0.25, 0.3); // apenas separado de la pared: que entren las piernas
  g.empuja(V(lat.x * dl + n.x * dn - (v.x - vm.x) * fr, t > 0.02 ? dvy : 0, lat.z * dl + n.z * dn - (v.z - vm.z) * fr));
  if (amarra(g, A, g.hombroMedio(s), L0, vm) > 1.25) { g.sueltaManos(0.4); return false; }
  // el torso cuelga de las manos: se inclina para el lado del que lo sostienen
  const fw = fwdOf(g.yaw), ax = A.x - pa.x, az = A.z - pa.z, alto = Math.max(0.35, A.y - pa.y); tr.f = lerp(tr.f, clamp((ax * fw.x + az * fw.z) / alto, -0.5, 0.5) * (1 - 0.6 * t), 0.12); tr.l = lerp(tr.l, clamp((ax * -fw.z + az * fw.x) / alto, -0.6, 0.6), 0.12);

  const falta = tope - g.hombroMedio(s).y;
  if (bordes && ((hacia > 0.25 && falta < 0.26) || (jala > 0.9 && falta < 0.16))) { g.sube = { t: 0, y: A.y, n, A, u: 0 }; return empujaArriba(g, dt); } // las dos en el borde, a la altura del pecho: arriba
  // ¿cuál va ahora? La que quedó más abajo, cuando el cuerpo ya subió
  tr.toca = !quieta || bordes || falta > 0.36 ? -1 : m[0].en.borde !== m[1].en.borde ? (m[0].en.borde ? m[1] : m[0]).lado : puntoMuro(m[1].en).y < puntoMuro(m[0].en).y - 0.03 ? m[1].lado : m[0].lado;
  const [mi, md] = g.manos, yi = mi.en?.n ? puntoMuro(mi.en).y : tope + 0.4, yd = md.en?.n ? puntoMuro(md.en).y : tope + 0.4; tr.x = lerp(tr.x || 0, clamp((yd - yi) * 4, -1, 1), 0.13); // la mano derecha arriba, la rodilla izquierda arriba
  g.yaw += clamp(angDiff(g.yaw, Math.atan2(-n.x, -n.z)), -6 * dt, 6 * dt); g.enPiso = false; g.caidaV = 0; g.camina = 0;
  return true;
}
// colgado, de costado: una mano avanza y la otra la alcanza
function costea(g, m, n, lat, s, tr) {
  const pos = (x) => dot(puntoMuro(x.en), lat) * s, orden = [...m].sort((a, b) => pos(b) - pos(a)), [guia, cola] = orden, sep = cola ? pos(guia) - pos(cola) : 0;
  const x = !cola || sep < 0.46 ? guia : cola, paso = !cola || x === guia ? 0.36 : Math.min(0.4, sep - 0.24), { w, R } = g, p = mad(puntoMuro(x.en), lat, s * paso); tr.paso = 0.05; if (!cola) return;
  let ap = null;
  if (x.en.borde) { const o = V(p.x - n.x * 0.05, p.y + 0.35, p.z - n.z * 0.05), h = w.castRayAndGetNormal(new R.Ray(o, V(0, -1, 0)), 0.6, false, undefined, RAYO_MUNDO); if (h && h.normal.y > 0.7) ap = apoyo(h, V(p.x, o.y - cuanto(h) + 0.02, p.z), h.normal, true, x.en.n); }
  else { const h = w.castRayAndGetNormal(new R.Ray(mad(p, n, 0.35), mul(n, -1)), 0.6, true, undefined, RAYO_MUNDO); if (h && Math.abs(h.normal.y) < 0.6) ap = apoyo(h, mad(mad(p, n, 0.35), n, -(cuanto(h) - 0.03)), h.normal, false, norm(V(h.normal.x, 0, h.normal.z))); }
  if (ap) ponMano(g, x, ap, 0.17); else tr.paso = 0.2;
}
// pasar el borde: las manos quedan clavadas y empujan para abajo, el pecho se va por encima, sube una rodilla y se para
function empujaArriba(g, dt) {
  const s = g.sube, pa = g.pos(0), v = g.vel(), j = g.juego; s.t += dt;
  const en = g.manos.find((x) => x.en && x.en.n)?.en, vm = en?.muro ? en.muro.velocityAtPoint(s.A) : V(); if (en) s.y = puntoMuro(en).y;
  const sobre = pa.y - s.y, adentro = (s.A.x - pa.x) * s.n.x + (s.A.z - pa.z) * s.n.z; s.u = clamp((sobre + 0.5) / 1.08, 0, 1);
  const up = sobre < 0.62 ? 2.35 : 0.3, ad = sobre > 0.16 ? 2.5 : 0.35, vq = V(-s.n.x * ad + vm.x, up + vm.y, -s.n.z * ad + vm.z);
  g.empuja(V((vq.x - v.x) * 0.24, (vq.y - v.y) * 0.24 + G * dt, (vq.z - v.z) * 0.24));
  if (sobre > 0.42) for (const m of g.manos) if (m.en && m.en.n) g.suelta(m, 0.35);
  if (sobre > 0.55 && adentro > 0.14) { g.sube = null; g.sueltaManos(0.35); g.hunde = 0.85; g.bal.vf += 0.7; g.enPiso = true; g.saltoT = 0; g.caidaV = 0; juntaPies(g); j.ev('subio', V(pa.x, s.y, pa.z), { b: g.i }); j.favorA(g, 3); return false; }
  if (s.t > 1.3) { g.sube = null; g.sueltaManos(0.35); }
  g.yaw += clamp(angDiff(g.yaw, Math.atan2(-s.n.x, -s.n.z)), -6 * dt, 6 * dt); g.enPiso = false; g.caidaV = 0; g.camina = 0;
  return true;
}
void lenH;

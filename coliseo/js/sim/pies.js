// El corazón del juego: cada pie es una tecla. Apretás y se levanta, soltás y se apoya; en el medio, a no caerse.
// El cuerpo no "camina": lo arrastran los pies, que quedan clavados donde los pusiste.
import { V, mad, sub, mul, lenH, dot, clamp, lerp, smooth, fwdOf, norm, clampLen } from './math.js';
import { ALTO, RAYO_MUNDO } from './gladiador.js';

const VUELO = 0.2, MINIMO = 0.1, COLGADO = 1.25, CAIDA = 1.3; // s que tarda la zancada, toque más corto, máximo en una pata, inclinación que te tira
const LEJOS = 0.86;

export const nuevosPies = (pos, yaw) => {
  const iz = V(Math.cos(yaw), 0, -Math.sin(yaw)), p = [mad(pos, iz, 0.16), mad(pos, iz, -0.16)];
  return { p, de: [...p], a: [...p], aire: [false, false], t: [0, 0], alza: [0, 0], ult: 1, mal: [0, 0], era: [false, false], doble: 0, pend: 0, golpe: 0, cae: [false, false], pat: 0, junta: false };
};
export const nuevoBal = () => ({ f: 0, l: 0, vf: 0, vl: 0, fase: 0 });
export const inclinado = (g) => Math.hypot(g.bal.f, g.bal.l);
// ¿está firme? los dos pies en el piso y derecho
export const firme = (g) => g.enPiso && !g.pie.aire[0] && !g.pie.aire[1] && inclinado(g) < 0.6;

// pies debajo del cuerpo: al aterrizar, al levantarse
export function juntaPies(g) {
  const era = g.pie.era, ult = g.pie.ult, q = nuevosPies(g.pies(), g.yaw);
  q.era = era; q.ult = ult; g.pie = q;
}
// un golpe no solo empuja: saca de eje. En una pata, mucho más
export function desequilibra(g, dv, k = 1) {
  const b = g.bal, fw = fwdOf(g.yaw), iz = V(fw.z, 0, -fw.x), q = (g.pie.aire[0] || g.pie.aire[1] ? 1.45 : 1) * k * (g.furiaT > 0 ? 0.5 : 1);
  b.vf = clamp(b.vf + dot(dv, fw) * q, -5, 5); b.vl = clamp(b.vl + dot(dv, iz) * q, -5, 5);
}

function sueloDe(g, x, z) { // altura del piso bajo un pie, o null si pisó en el aire
  const p = g.pos(0), y = p.y - 0.28, h = g.w.castRay(new g.R.Ray(V(x, y, z), V(0, -1, 0)), 1.35, true, undefined, RAYO_MUNDO);
  return h ? y - (h.timeOfImpact ?? h.toi) : null;
}
function hastaPared(g, x, z) { // la zancada no atraviesa paredes
  const p = g.pos(0), d = V(x - p.x, 0, z - p.z), l = lenH(d); if (l < 0.05) return [x, z];
  const n = mul(d, 1 / l), h = g.w.castRay(new g.R.Ray(V(p.x, p.y - 0.42, p.z), n), l + 0.16, true, undefined, RAYO_MUNDO);
  const q = h ? Math.max(0.1, Math.min(l, (h.timeOfImpact ?? h.toi) - 0.16)) : l;
  return [p.x + n.x * q, p.z + n.z * q];
}

function levanta(g, l, e, inst) {
  const q = g.pie, b = g.bal, s = l ? -1 : 1, v = g.vel();
  q.aire[l] = true; q.t[l] = 0; q.de[l] = { ...q.p[l] }; q.corto = 1; q.junta = false;
  if (e.agachado) { // de costado, como un cangrejo: un pie abre y el otro junta
    const iz = V(Math.cos(g.yaw), 0, -Math.sin(g.yaw)), otro = q.p[1 - l], yo = q.p[l];
    q.junta = Math.abs((yo.x - otro.x) * iz.x + (yo.z - otro.z) * iz.z) > 0.5;
  } else if (q.ult === l && lenH(v) > 0.35) { // dos veces el mismo pie: se enreda
    q.mal[l] = 0.45; q.corto = 0.64; b.vl += s * 0.92 * inst;
  }
  b.vl += s * 0.42 * inst; // el peso se va para el lado que quedó sin apoyo
}

function destino(g, l, e, quieto) {
  const q = g.pie, b = g.bal, s = l ? -1 : 1, p = g.pos(0), fw = fwdOf(g.yaw), iz = V(fw.z, 0, -fw.x);
  let ad, la;
  if (quieto) { ad = 0; la = s * 0.18; }
  else if (e.agachado) {
    if (q.junta) { const o = q.p[1 - l]; return hastaPared(g, o.x + iz.x * s * 0.2, o.z + iz.z * s * 0.2); }
    ad = 0.05 + (e.adel ? 0.3 : e.atras ? -0.3 : 0); la = s * 0.8;
  } else { ad = e.atras ? -0.74 : e.adel ? 1.04 + clamp(b.f * 0.4, 0, 0.28) : 0.8 + clamp(b.f * 0.3, -0.18, 0.22); la = s * 0.19; }
  const k = q.corto * (g.carga ? 0.84 : 1);
  return hastaPared(g, p.x + fw.x * ad * k + iz.x * la, p.z + fw.z * ad * k + iz.z * la);
}

function apoya(g, l, e, inst, solo) {
  const j = g.juego, q = g.pie, b = g.bal, s = l ? -1 : 1, p = g.pos(0), v = g.vel(), vp = g.piso.v;
  q.aire[l] = false; q.alza[l] = 0; q.ult = l; q.golpe = solo ? 0.11 : 0.07;
  const y = sueloDe(g, q.p[l].x, q.p[l].z); q.cae[l] = y == null; q.p[l].y = y ?? p.y - g.piso.d - 0.35;
  // empujón hacia el pie nuevo
  const d = V(q.p[l].x - p.x, 0, q.p[l].z - p.z), largo = lenH(d);
  if (largo > 0.08) {
    let k = (e.adel ? 6.2 : 4.9) * clamp(largo / 0.85, 0.35, 1.35) * 0.65 * g.fuerza;
    if (g.carga) k *= 0.76; if (g.sujetan > 0) k *= 0.55; if (g.manos.some((m) => m.en && m.en.g)) k *= 0.75; if (g.furiaT > 0) k *= 1.12;
    g.empuja(V((v.x - vp.x) * -0.65 + d.x / largo * k, 0, (v.z - vp.z) * -0.65 + d.z / largo * k));
  }
  // apoyar atrapa la caída
  if (b.l * s > -0.1) { b.l *= 0.24; b.vl *= 0.15; } else { b.l *= 0.56; b.vl *= 0.35; }
  if (e.atras && b.f > 0) { b.f *= 0.34; b.vf *= 0.22; } else if (e.atras && b.f < -0.2) { b.f *= 0.62; b.vf *= 0.5; } else if (!e.atras && Math.abs(b.f) > 0.12) { b.f *= 0.38; b.vf *= 0.24; }
  if (solo) b.vl += s * 0.75;
  j.pisada?.(g, l, q.p[l], largo > 0.72 || e.adel || solo);
}

// Un paso de simulación con los pies en el piso. Aplica los empujones y devuelve false si se cayó.
export function camina(g, dt, f, e, quieto) {
  const j = g.juego, q = g.pie, b = g.bal, t = j.t;
  const inst = (g.carga ? 1.2 : 1) * (g.arma && g.arma.datos.empuje > 9 ? 1.08 : 1) * (e.agachado ? 0.6 : 1) * (g.furiaT > 0 ? 0.45 : 1);
  const patea = g.golpe && g.golpe.tipo === 'patada';
  q.golpe *= Math.exp(-12 * dt); q.pat = Math.max(0, q.pat - dt); q.mal[0] = Math.max(0, q.mal[0] - dt); q.mal[1] = Math.max(0, q.mal[1] - dt);
  if (e.adel) b.vf += 2.2 * dt; if (e.atras) b.vf -= 2.2 * dt;

  if (q.doble > 0) { // tocó el otro pie antes de bajar el primero: un ratito de gracia y si no, saltito
    q.doble -= dt; const l = q.pend;
    if (!(l ? e.pieD : e.pieI)) q.doble = 0; else if (!q.aire[1 - l]) { q.doble = 0; levanta(g, l, e, inst); } else if (q.doble <= 0) { g.saltito(); return true; }
  }
  for (const l of [0, 1]) {
    const ap = !!(l ? e.pieD : e.pieI), s = l ? -1 : 1, recien = ap && !q.era[l]; q.era[l] = ap;
    if (patea && g.golpe.lado === l) continue;
    if (recien && !q.aire[l]) { if (q.aire[1 - l]) { q.doble = 0.12; q.pend = l; } else levanta(g, l, e, inst); }
    if (!q.aire[l]) continue;
    q.t[l] += dt; const T = q.t[l], u = clamp(T / VUELO, 0, 1), [x, z] = destino(g, l, e, quieto);
    if (T <= dt * 1.5) q.a[l] = V(x, 0, z); else if (u < 1) { const k = 1 - Math.exp(-14 * dt); q.a[l].x += (x - q.a[l].x) * k; q.a[l].z += (z - q.a[l].z) * k; } else { const k = 1 - Math.exp(-5 * dt); q.p[l].x += (x - q.p[l].x) * k; q.p[l].z += (z - q.p[l].z) * k; }
    if (u < 1) { const k = smooth(u); q.p[l].x = lerp(q.de[l].x, q.a[l].x, k); q.p[l].z = lerp(q.de[l].z, q.a[l].z, k); }
    q.alza[l] = Math.sin(u * Math.PI * 0.62) * 0.38 + (T > 0.5 ? Math.sin(T * 18) * 0.035 : 0);
    const y = sueloDe(g, q.p[l].x, q.p[l].z), base = g.pos(0).y - g.piso.d; q.p[l].y = Math.max(base, y ?? base);
    // en una pata: tambaleo de flamenco, cada vez peor
    b.vl += (s * (0.95 + Math.max(0, T - 0.75) * 3.2) + Math.sin(t * 9 + b.fase) * 0.68) * inst * dt; if (e.adel) b.vf += 0.85 * dt;
    if ((!ap && T >= MINIMO) || T > COLGADO) apoya(g, l, e, inst, T > COLGADO);
  }

  // péndulo: con los dos pies te enderezás solo; en uno, te vas
  const dos = !q.aire[0] && !q.aire[1] && !patea, pat = q.pat > 0;
  if (g.borracho > 0) { b.vl += Math.sin(t * 3.8 + b.fase) * 1.65 * dt; b.vf += Math.cos(t * 2.9 + b.fase) * 1.05 * dt; }
  if (g.carga) b.vl += Math.sin(t * 4.8 + b.fase) * 0.65 * dt;
  if (dos && !pat) {
    b.vl += (Math.abs(b.l) > 0.78 ? Math.sign(b.l) * (Math.abs(b.l) - 0.72) * 2.6 * inst : -b.l * 5.8) * dt;
    b.vf += (Math.abs(b.f) > 0.8 ? Math.sign(b.f) * (Math.abs(b.f) - 0.74) * 2.6 * inst : -b.f * 5.5) * dt;
  } else { b.vl += Math.sin(b.l) * 1.65 * inst * dt; b.vf += Math.sin(b.f) * 1.5 * inst * dt; }
  // cuesta arriba te tira para atrás, cuesta abajo te embala
  const n = g.piso.n, fw = fwdOf(g.yaw), iz = V(fw.z, 0, -fw.x);
  if (n && Math.abs(n.y) < 0.995 && Math.abs(n.y) > 0.6) { const c = -(n.x * fw.x + n.z * fw.z) / n.y; b.vf += (c > 0 ? -c * 1.2 : -c * 1.8) * dt; }
  const am = Math.exp(-(dos ? 5.4 : 3.1) * dt); b.vl *= am; b.vf *= am;
  b.l = clamp(b.l + b.vl * dt, -1.45, 1.45); b.f = clamp(b.f + b.vf * dt, -1.45, 1.45);

  // el cuerpo va detrás de los pies
  const p = g.pos(0), v = sub(g.vel(), g.piso.v), medio = mul(V(q.p[0].x + q.p[1].x, 0, q.p[0].z + q.p[1].z), 0.5);
  const tira = pat ? 1.2 : dos ? 5.4 : 3.2, roce = Math.exp(-(pat ? 0.9 : dos ? 8.4 : 3) * dt), I = 1.45;
  const qx = (medio.x - p.x) * tira + (fw.x * b.f + iz.x * b.l) * I, qz = (medio.z - p.z) * tira + (fw.z * b.f + iz.z * b.l) * I;
  let dv = V((qx - v.x) * (1 - roce), 0, (qz - v.z) * (1 - roce));
  const av = g.golpe && g.golpe.av && g.golpe.t < g.golpe.pega ? g.golpe.av : null; // el paso adelante de la piña: los pies acompañan
  if (av) { dv = clampLen(V(av.x + qx * 0.4 - v.x, 0, av.z + qz * 0.4 - v.z), 34 * dt); for (const l of [0, 1]) { q.p[l].x += v.x * dt * 0.9; q.p[l].z += v.z * dt * 0.9; } }
  g.empuja(mul(dv, f)); g.dvPie = dv;

  // los pies que quedaron atrás se arrastran, los cruzados se acomodan y el que pisó el vacío te chupa
  for (const l of [0, 1]) {
    const s = l ? -1 : 1, a = q.p[l], dx = a.x - p.x, dz = a.z - p.z, d = Math.hypot(dx, dz), max = q.aire[l] ? 1.02 : LEJOS;
    if (d > max) { a.x = p.x + dx / d * max; a.z = p.z + dz / d * max; if (!q.aire[l]) b.vl -= s * 0.52 * dt; }
    if (q.aire[l] || e.agachado) { if (!q.aire[l]) pisoDe(g, l, dt, b, s, false); continue; }
    if ((dx * iz.x + dz * iz.z) * s < -0.14) { a.x += iz.x * s * 0.08; a.z += iz.z * s * 0.08; b.vl += s * 1.25 * dt; }
    pisoDe(g, l, dt, b, s, dos);
  }
  if (g.seguroT > 0) { b.f = clamp(b.f, -0.9, 0.9); b.l = clamp(b.l, -0.9, 0.9); }
  const m = Math.hypot(b.f * 1.02, b.l);
  if (m > CAIDA && !(g.seguroT > 0)) { g.tropieza(norm(V(fw.x * b.f + iz.x * b.l, 0, fw.z * b.f + iz.z * b.l))); return false; }
  return true;
}
function pisoDe(g, l, dt, b, s, dos) {
  const q = g.pie, a = q.p[l], base = g.pos(0).y - g.piso.d, y = sueloDe(g, a.x, a.z), cae = y == null || y < base - 0.4;
  q.cae[l] = cae; a.y = cae ? base - 0.3 : y;
  if (cae && dos) { b.vl += s * 2.1 * dt; b.vf += 0.7 * dt; }
}
// cuánto tiene que bajar la cadera para que los dos pies lleguen al piso
export function altoCadera(g) {
  const p = g.pos(0), q = g.pie, base = p.y - (g.piso ? g.piso.d : ALTO); let h = ALTO;
  for (const l of [0, 1]) { if (q.aire[l] || q.cae[l]) continue; const d = Math.max(0, Math.hypot(q.p[l].x - p.x, q.p[l].z - p.z) - 0.05); h = Math.min(h, Math.sqrt(Math.max(0.2, 0.925 - d * d)) + 0.03 + Math.min(0, q.p[l].y - base)); }
  return Math.max(0.68, h - q.golpe * 0.5);
}

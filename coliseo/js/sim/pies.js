// El andar. WASD dice para dónde y los pies van solos: cada uno queda clavado donde pisó hasta que le toca el paso siguiente.
// Arriba el cuerpo es medio de goma: se hamaca al correr, al frenar y cuando le pegan.
import { V, mad, sub, dot, clamp, lerp, smooth, lenH, fwdOf, norm, clampLen, add, mul } from './math.js';
import { ALTO, RAYO_MUNDO } from './gladiador.js';

export const VEL = 4.7;                 // m/s corriendo
const LEJOS = 0.84, CAIDA = 0.8, RIGIDO = 30, FRENO = 4.6; // hasta dónde llega una pierna, inclinación que te tira, resorte y freno del bamboleo

export const nuevosPies = (pos, yaw) => {
  const iz = V(Math.cos(yaw), 0, -Math.sin(yaw)), p = [mad(pos, iz, 0.15), mad(pos, iz, -0.15)];
  return { p, de: [{ ...p[0] }, { ...p[1] }], aire: [false, false], t: [0, 0], T: [0.2, 0.2], alza: [0, 0], ult: 1, golpe: 0, cae: [false, false], pat: 0 };
};
export const nuevoBal = () => ({ f: 0, l: 0, vf: 0, vl: 0, fase: 0 });
export const inclinado = (g) => Math.hypot(g.bal.f, g.bal.l);
export function juntaPies(g) { const ult = g.pie.ult; g.pie = nuevosPies(g.pies(), g.yaw); g.pie.ult = ult; }
// un golpe no solo empuja: te deja bamboleando. Corriendo o en el aire, más; agachado, casi nada
export function desequilibra(g, dv, k = 1) {
  const b = g.bal, fw = fwdOf(g.yaw), iz = V(fw.z, 0, -fw.x), q = k * (g.in.agachado && g.enPiso ? 0.45 : !g.enPiso || lenH(g.vel()) > 3 ? 1.4 : 1) * (g.furiaT > 0 ? 0.5 : 1);
  b.vf = clamp(b.vf + dot(dv, fw) * q, -6, 6); b.vl = clamp(b.vl + dot(dv, iz) * q, -6, 6);
}
// el resorte que lo vuelve a enderezar
export function hamaca(g, dt) {
  const b = g.bal, am = Math.exp(-FRENO * dt);
  if (g.borracho > 0) { b.vl += Math.sin(g.juego.t * 3.1 + b.fase) * 7 * dt; b.vf += Math.cos(g.juego.t * 2.3 + b.fase) * 4 * dt; }
  b.vl = (b.vl - b.l * RIGIDO * dt) * am; b.vf = (b.vf - b.f * RIGIDO * dt) * am;
  b.l = clamp(b.l + b.vl * dt, -1.1, 1.1); b.f = clamp(b.f + b.vf * dt, -1.1, 1.1);
}

function sueloDe(g, x, z) { // altura del piso bajo un pie, o null si es el vacío
  const p = g.pos(0), y = p.y - 0.28, h = g.w.castRay(new g.R.Ray(V(x, y, z), V(0, -1, 0)), 1.35, true, undefined, RAYO_MUNDO);
  return h ? y - (h.timeOfImpact ?? h.toi) : null;
}
function hastaPared(g, x, z) { // la zancada no atraviesa paredes
  const p = g.pos(0), d = V(x - p.x, 0, z - p.z), l = lenH(d); if (l < 0.05) return [x, z];
  const n = mul(d, 1 / l), h = g.w.castRay(new g.R.Ray(V(p.x, p.y - 0.42, p.z), n), l + 0.16, true, undefined, RAYO_MUNDO), q = h ? Math.max(0.1, Math.min(l, (h.timeOfImpact ?? h.toi) - 0.16)) : l;
  return [p.x + n.x * q, p.z + n.z * q];
}

// Un paso de simulación con los pies en el piso. vq: velocidad buscada; ac: con cuántas ganas. Devuelve false si se cayó.
export function camina(g, dt, f, vq, ac) {
  const j = g.juego, q = g.pie, b = g.bal, vp = g.piso.v, v = sub(g.vel(), vp), fw = fwdOf(g.yaw), iz = V(fw.z, 0, -fw.x), p = g.pos(0);
  q.golpe *= Math.exp(-12 * dt); q.pat = Math.max(0, q.pat - dt);
  const dv = clampLen(V(vq.x - v.x, 0, vq.z - v.z), (q.pat > 0 ? 2.5 : ac) * dt * f); // en aceite no hay con qué frenar
  g.empuja(dv); g.dvPie = dv;
  hamaca(g, dt); if (g.carga) b.vl += Math.sin(j.t * 4.8 + b.fase) * 1.6 * dt;

  // los pies
  const sp = lenH(v), k = clamp(sp / VEL, 0, 1.15), an = sp > 0.45, dir = an ? norm(V(v.x, 0, v.z)) : fw, medio = an ? clamp(sp * 0.115, 0.1, 0.5) : 0, ancho = g.in.agachado ? 0.24 : 0.15;
  const patea = g.golpe && g.golpe.tipo === 'patada' ? g.golpe.lado : -1;
  for (const l of [0, 1]) {
    const s = l ? -1 : 1, a = q.p[l]; a.x += vp.x * dt; a.z += vp.z * dt; if (patea === l) { q.aire[l] = false; q.alza[l] = 0; continue; }
    if (!q.aire[l]) {
      const cx = p.x + iz.x * s * ancho, cz = p.z + iz.z * s * ancho, dx = a.x - cx, dz = a.z - cz, atras = -(dx * dir.x + dz * dir.z), d = Math.hypot(dx, dz), otro = q.aire[1 - l];
      if ((an ? atras > medio * 0.88 || d > 0.62 : d > 0.13) && (!otro || q.t[1 - l] / q.T[1 - l] > 0.82) && (q.ult !== l || d > 0.5 || !an)) { q.aire[l] = true; q.t[l] = 0; q.T[l] = lerp(0.27, 0.175, Math.min(1, k)); q.de[l] = { ...a }; }
    }
    if (q.aire[l]) {
      q.t[l] += dt; const T = q.T[l], u = clamp(q.t[l] / T, 0, 1), falta = Math.max(0, T - q.t[l]), [x, z] = hastaPared(g, p.x + iz.x * s * ancho + v.x * falta + dir.x * medio, p.z + iz.z * s * ancho + v.z * falta + dir.z * medio), m = smooth(u);
      a.x = lerp(q.de[l].x, x, m); a.z = lerp(q.de[l].z, z, m); q.alza[l] = Math.sin(u * Math.PI) * lerp(0.1, 0.34, Math.min(1, k)); // rodillas arriba, de muñeco
      const base = p.y - g.piso.d; a.y = Math.max(base, sueloDe(g, a.x, a.z) ?? base);
      if (u >= 1) { q.aire[l] = false; q.alza[l] = 0; q.ult = l; q.golpe = 0.05 * k; b.vl += s * 0.75 * k; b.vf += 0.25 * k; if (g.borracho > 0) b.vl += (j.azar() - 0.5) * 2; }
    }
    // el que quedó muy atrás se arrastra; el que pisó el vacío cuelga
    const ex = a.x - p.x, ez = a.z - p.z, d = Math.hypot(ex, ez); if (d > LEJOS) { a.x = p.x + ex / d * LEJOS; a.z = p.z + ez / d * LEJOS; }
    if (!q.aire[l]) { const base = p.y - g.piso.d, y = sueloDe(g, a.x, a.z), cae = y == null || y < base - 0.4; q.cae[l] = cae; a.y = cae ? base - 0.3 : y; }
  }
  if (Math.hypot(b.f, b.l) > CAIDA && !(g.seguroT > 0)) { g.tropieza(norm(add(mul(fw, b.f), mul(iz, b.l)))); return false; }
  return true;
}
// cuánto tiene que bajar la cadera para que los dos pies lleguen al piso
export function altoCadera(g) {
  const p = g.pos(0), q = g.pie, base = p.y - (g.piso ? g.piso.d : ALTO); let h = ALTO;
  for (const l of [0, 1]) { if (q.aire[l] || q.cae[l]) continue; const d = Math.max(0, Math.hypot(q.p[l].x - p.x, q.p[l].z - p.z) - 0.05); h = Math.min(h, Math.sqrt(Math.max(0.2, 0.925 - d * d)) + 0.03 + Math.min(0, q.p[l].y - base)); }
  return Math.max(0.72, h - q.golpe * 0.5);
}

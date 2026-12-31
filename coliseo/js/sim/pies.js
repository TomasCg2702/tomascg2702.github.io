// El andar. WASD dice para dónde y los pies van solos, con un compás: uno apoya y queda clavado mientras el otro viaja. Cuanto más rápido, más larga la zancada (no más pasitos).
// Arriba el cuerpo es medio de goma: se hamaca al arrancar, al frenar y cuando le pegan. Lo que cuelga (brazos, piernas en el aire) llega un poco tarde.
import { V, mad, sub, dot, clamp, lerp, smooth, lenH, fwdOf, norm, clampLen, add, mul } from './math.js';
import { ALTO, RAYO_MUNDO } from './gladiador.js';

export const VEL = 4.7, CORRE = 0.45;   // m/s al trote, y cuánto más rápido va corriendo a fondo
const LEJOS = 0.86, CAIDA = 0.8, RIGIDO = 30, FRENO = 5.4, TAU = Math.PI * 2; // hasta dónde llega una pierna, inclinación que te tira, resorte y freno del bamboleo

export const nuevosPies = (pos, yaw) => {
  const iz = V(Math.cos(yaw), 0, -Math.sin(yaw)), p = [mad(pos, iz, 0.15), mad(pos, iz, -0.15)];
  return { p, de: [{ ...p[0] }, { ...p[1] }], aire: [false, false], t: [0, 0], T: [0.24, 0.24], alza: [0, 0], ult: 1, golpe: 0, cae: [false, false], pat: 0, fase: 0, anda: false, vaiven: 0 };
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

// las piernas en el aire y los brazos sueltos son un péndulo que cuelga del cuerpo: si el cuerpo arranca, quedan atrás; si frena, siguen de largo
export const nuevoPen = () => ({ x: 0, z: 0, vx: 0, vz: 0, v: null });
export function pendula(g, dt) {
  const c = g.pen, v = g.vel(), a = c.v || v, w2 = g.enPiso || g.trepa ? 26 : 13, fr = g.trepa ? 1.7 : 3.2;
  for (const e of ['x', 'z']) { const ac = clamp((v[e] - a[e]) / dt, -45, 45), k = 'v' + e; c[k] += (-w2 * c[e] - fr * c[k] - ac * 0.62) * dt; c[e] = clamp(c[e] + c[k] * dt, -0.85, 0.85); }
  c.v = { x: v.x, y: v.y, z: v.z };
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
  if (inclinado(g) < 0.4) { b.vf -= dot(dv, fw) * 0.24; b.vl -= dot(dv, iz) * 0.24; } // el torso tiene peso: al arrancar se queda, al frenar se va
  hamaca(g, dt); if (g.carga) b.vl += Math.sin(j.t * 4.8 + b.fase) * 1.1 * dt;

  // el compás: qué parte del ciclo apoya cada pie, y cuánto se estira la zancada
  const sp = lenH(v), k = clamp(sp / VEL, 0, 1), an = sp > (q.anda ? 0.45 : 0.6), dir = an ? norm(V(v.x, 0, v.z)) : fw, ancho = g.in.agachado ? 0.24 : lerp(0.15, 0.1, k);
  const ad = dot(dir, fw), rec = 0.5 + 0.5 * ad; // de costado o para atrás, pasos más cortos y sin levantar talones
  const r = clamp((sp / VEL - 1.02) / CORRE, 0, 1); // a fondo: apoya menos, pisa más seguido y vuela entre paso y paso
  const T = lerp(0.94, 0.62, k) * lerp(0.72, 1, rec) * lerp(1, 0.84, r), apoya = lerp(0.62, 0.42, k) * lerp(1, 0.78, r), delante = sp * T * apoya * lerp(0.5, 0.4, k);
  const centro = (l) => { const s = l ? -ancho : ancho; return V(p.x + iz.x * s, 0, p.z + iz.z * s); }, atras = (l) => { const c = centro(l); return -((q.p[l].x - c.x) * dir.x + (q.p[l].z - c.z) * dir.z); };
  if (an && !q.anda) { const d = atras(0) - atras(1), l = Math.abs(d) < 0.03 ? 1 - q.ult : d > 0 ? 0 : 1; q.fase = (apoya + 1 - l * 0.5) % 1; } // arranca con el que quedó atrás
  q.anda = an; if (an) q.fase = (q.fase + dt / T) % 1;
  q.vaiven = lerp(q.vaiven, an ? Math.cos(TAU * (q.fase - apoya / 2)) * k : 0, 0.2); // el peso pasa de una pierna a la otra
  const patea = g.golpe && g.golpe.tipo === 'patada' ? g.golpe.lado : -1;
  for (const l of [0, 1]) {
    const a = q.p[l], c = centro(l); a.x += vp.x * dt; a.z += vp.z * dt; if (patea === l) { q.aire[l] = false; q.alza[l] = 0; continue; }
    if (!q.aire[l]) {
      const u = (q.fase + l * 0.5) % 1, d = Math.hypot(a.x - c.x, a.z - c.z), at = atras(l), otro = q.aire[1 - l], quedo = an && (at > 0.76 || d > 0.8);
      if (an ? quedo || (u >= apoya && u < apoya + 0.3 && at > -0.04) : d > (q.ult === l ? 0.3 : 0.12) && !otro) { q.aire[l] = true; q.t[l] = 0; q.T[l] = an ? (1 - apoya) * T : 0.24; q.de[l] = { ...a, h: q.alza[l] }; if (quedo) q.fase = (apoya + 1 - l * 0.5) % 1; }
    }
    if (q.aire[l]) {
      q.t[l] += dt; const u = clamp(q.t[l] / q.T[l], 0, 1), falta = Math.max(0, q.T[l] - q.t[l]), [x, z] = hastaPared(g, c.x + v.x * falta + dir.x * (an ? delante : 0), c.z + v.z * falta + dir.z * (an ? delante : 0)), m = smooth(u);
      a.x = lerp(q.de[l].x, x, m); a.z = lerp(q.de[l].z, z, m); q.alza[l] = (q.de[l].h || 0) * (1 - m) + Math.sin(u * Math.PI) * lerp(0.07, 0.13, k) + Math.sin(Math.min(1, u / 0.62) * Math.PI) * 0.13 * k * Math.max(0, ad); // corriendo, primero el talón va para atrás
      const base = p.y - g.piso.d; a.y = Math.max(base, sueloDe(g, a.x, a.z) ?? base);
      if (u >= 1) { q.aire[l] = false; q.alza[l] = 0; q.ult = l; q.golpe = 0.035 * k; if (g.borracho > 0) b.vl += (j.azar() - 0.5) * 2; }
    }
    // el que quedó muy atrás se arrastra; el que pisó el vacío cuelga
    const ex = a.x - p.x, ez = a.z - p.z, d = Math.hypot(ex, ez); if (d > LEJOS) { a.x = p.x + ex / d * LEJOS; a.z = p.z + ez / d * LEJOS; }
    if (!q.aire[l]) { const base = p.y - g.piso.d, y = sueloDe(g, a.x, a.z), cae = y == null || y < base - 0.4; q.cae[l] = cae; a.y = cae ? base - 0.3 : y; q.alza[l] = an ? clamp((atras(l) - 0.26) * 0.55, 0, 0.2) * Math.max(0, ad) : q.alza[l] * 0.8; } // al final del apoyo despega el talón
  }
  if (Math.hypot(b.f, b.l) > CAIDA && !(g.seguroT > 0)) { g.tropieza(norm(add(mul(fw, b.f), mul(iz, b.l)))); return false; }
  return true;
}
// cuánto tiene que bajar la cadera para que los dos pies lleguen al piso. Corriendo sube y baja apenas, con el compás
export function altoCadera(g) {
  const p = g.pos(0), q = g.pie, base = p.y - (g.piso ? g.piso.d : ALTO), k = g.piso ? clamp(lenH(sub(g.vel(), g.piso.v)) / VEL, 0, 1) : 0, bote = q.anda ? Math.cos(2 * TAU * (q.fase - 0.46)) * 0.022 * k - 0.03 * k : 0; let h = ALTO;
  for (const l of [0, 1]) { if (q.aire[l] || q.cae[l]) continue; const d = Math.max(0, Math.hypot(q.p[l].x - p.x, q.p[l].z - p.z) - 0.05); h = Math.min(h, Math.sqrt(Math.max(0.2, 0.925 - d * d)) + 0.03 + q.alza[l] + Math.min(0, q.p[l].y - base)); }
  return Math.max(0.74, h + bote - q.golpe * 0.5);
}

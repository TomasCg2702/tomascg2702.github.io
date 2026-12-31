// Las sogas que cuelgan de los cables del velario. Cada una es un péndulo: el que se cuelga lo hamaca con WASD, trepa mirando para arriba y salta con el envión.
import { V, add, sub, mul, mad, dot, lenH, len, norm, clamp, clampLen, fwdOf, angDiff } from './math.js';
import { G, LARGO_BRAZO } from './gladiador.js';

const ARRIBA = 1.3; // hasta dónde se puede trepar, medido desde el cable
export const nuevasSogas = (m) => (m.sogas || []).map(([x, y, z, l]) => ({ p: V(x, y, z), l, u: V(0, -1, 0), w: V(), f: V(), L: 0, n: 0, s: 0, est: 0, t: 0 })); // est: 0 sana, 1 quemándose, 2 cortada
export const puntoSoga = (S, s) => mad(S.p, S.u, s);

export function pasoSogas(j, dt) {
  for (const S of j.sogas) {
    if (S.est === 1 && (S.t -= dt) <= 0) { S.est = 2; j.ev('sogaCorta', S.p, { v: j.sogas.indexOf(S) }); for (const g of j.g) if (g.manos.some((m) => m.en && m.en.soga === j.sogas.indexOf(S))) g.sueltaManos(0.4); }
    if (S.est === 2) continue;
    const L = S.n ? S.L : S.l * 0.72, u = S.u, g = V(0, -G, 0), tg = mad(g, u, -dot(g, u));
    let w = add(S.w, mul(add(tg, S.f), dt / L)); w = mad(w, u, -dot(w, u)); w = clampLen(mul(w, Math.exp(-(S.n ? 0.14 : 0.8) * dt)), 9.5 / L);
    let q = norm(add(u, mul(w, dt))); if (q.y > -0.36) { const h = Math.hypot(q.x, q.z) || 1, r = Math.sqrt(1 - 0.36 * 0.36); q = V(q.x / h * r, -0.36, q.z / h * r); w = mul(w, 0.4); }
    S.u = q; S.w = w; S.f = V(); S.n = 0; S.L = 0; S.s = 0; // se vuelven a llenar con los que siguen colgados
  }
}
// ¿hay una soga a mano? devuelve cuál y a qué altura agarrarla
export function buscaSoga(g, h, alto) {
  let r = null, md = LARGO_BRAZO + 0.27; const fw = fwdOf(g.in.yaw);
  g.juego.sogas.forEach((S, k) => {
    if (S.est === 2) return;
    const s = clamp((h.y + alto - S.p.y) / S.u.y, ARRIBA, S.l - 0.06), p = puntoSoga(S, s), v = sub(p, h), d = len(v), c = (v.x * fw.x + v.z * fw.z) / (lenH(v) || 1);
    if (d < md && (c > -0.1 || lenH(v) < 0.4)) { md = d; r = { k, s, p }; }
  });
  return r;
}
// colgado: hamacarse, trepar, deslizarse o soltarse con el envión
export function enSoga(g, m, dt) {
  const j = g.juego, e = g.in, an = g.antes, S = j.sogas[m[0].en.soga]; for (const x of m) if (x.en.soga !== m[0].en.soga) { g.suelta(x, 0.2); return true; }
  const pa = g.pos(0), v = g.vel(), s = m.reduce((n, x) => n + x.en.s, 0) / m.length;
  if (!g.trepa?.soga) {
    g.trepa = { soga: true, k: m[0].en.soga, n: V(), tira: 0, f: 0, l: 0, off: clamp(dot(sub(pa, S.p), S.u) - s, 0.5, 1), t: 0, paso: 0 }; g.golpe = null;
    const L = s + g.trepa.off, vt = mad(v, S.u, -dot(v, S.u)); S.w = add(mul(S.w, 0.35), mul(vt, 0.9 / L)); // el envión que traía pasa a la soga
  }
  const tr = g.trepa; tr.t += dt; for (const x of m) { x.en.t += dt; const q = x.en.sv ?? x.en.s; x.en.sv = q + clamp(x.en.s - q, -4.2 * dt, 4.2 * dt); }
  g.agarre -= dt * (m.length === 1 ? 14 : 5) * (g.corona ? 1.2 : 1);
  if (g.agarre <= 0) { g.agarre = 12; g.sueltaManos(1.1); j.ev('resbala', pa, { b: g.i }); return false; }
  if (e.salto !== an.salto || e.planchazo !== an.planchazo) {
    g.sueltaManos(0.45); g.empuja(V(e.mx * 2.2, Math.max(4.6 - Math.max(0, v.y) * 0.4, 2.4), e.mz * 2.2)); g.saltoT = 0.25; j.ev('salta', g.pies(), { b: g.i }); return true;
  }
  // W va para donde mirás: arriba trepa, abajo se desliza, derecho hamaca
  const fw = fwdOf(e.yaw), ad = e.mx * fw.x + e.mz * fw.z, sube = Math.abs(ad) < 0.3 ? 0 : e.pitch > 0.2 ? Math.sign(ad) : e.pitch < -0.42 ? -Math.sign(ad) : 0; let nuevo = s;
  tr.off = clamp(tr.off + clamp(0.72 - tr.off, -0.6 * dt, 0.6 * dt), 0.5, 1);
  if (sube) {
    tr.paso -= dt;
    if (sube > 0) { if (tr.paso <= 0 && s > ARRIBA + 0.1) { tr.paso = 0.19; const baja = m.length === 2 && m[1].en.s > m[0].en.s ? m[1] : m[0]; baja.en.s = Math.max(ARRIBA, baja.en.s - (m.length === 2 ? 0.58 : 0.29)); tr.off = Math.min(1.05, tr.off + 0.29); g.agarre -= 0.9; j.ev('manotazo', puntoSoga(S, baja.en.s), { a: g.i }); } tr.off = Math.max(0.52, tr.off - 1.55 * dt); }
    else for (const x of m) x.en.s = Math.min(S.l - 0.06, x.en.s + 2.6 * dt);
    nuevo = m.reduce((n, x) => n + x.en.s, 0) / m.length;
  } else if (Math.hypot(e.mx, e.mz) > 0.2) { const f = V(e.mx, 0, e.mz), favor = dot(S.w, f) >= -0.02; S.f = add(S.f, mul(f, favor ? 6.4 : 2.2)); }
  const L = nuevo + tr.off; S.n++; S.L = Math.max(S.L, L); S.s = Math.max(S.s, nuevo);
  const q = puntoSoga(S, L), d = sub(q, pa), vq = add(clampLen(mul(d, 9), 4.5), mul(S.w, L));
  g.empuja(V((vq.x - v.x) * 0.38, (vq.y - v.y) * 0.38 + G * dt, (vq.z - v.z) * 0.38));
  if (len(d) > 0.5) { S.w = mul(S.w, 0.82); S.u = norm(add(mul(S.u, 0.75), mul(norm(sub(pa, S.p)), 0.25))); if (len(d) > 1.5) g.sueltaManos(0.5); } // chocó contra algo: la soga lo sigue
  g.yaw += clamp(angDiff(g.yaw, e.yaw), -7 * dt, 7 * dt); g.enPiso = false; g.caidaV = 0; g.camina = 0;
  return true;
}

// Matemática mínima para la simulación (objetos planos {x,y,z} y {x,y,z,w}, como usa Rapier).
export const V = (x = 0, y = 0, z = 0) => ({ x, y, z });
export const add = (a, b) => V(a.x + b.x, a.y + b.y, a.z + b.z);
export const sub = (a, b) => V(a.x - b.x, a.y - b.y, a.z - b.z);
export const mul = (a, s) => V(a.x * s, a.y * s, a.z * s);
export const mad = (a, b, s) => V(a.x + b.x * s, a.y + b.y * s, a.z + b.z * s);
export const dot = (a, b) => a.x * b.x + a.y * b.y + a.z * b.z;
export const cross = (a, b) => V(a.y * b.z - a.z * b.y, a.z * b.x - a.x * b.z, a.x * b.y - a.y * b.x);
export const len = (a) => Math.hypot(a.x, a.y, a.z);
export const lenH = (a) => Math.hypot(a.x, a.z);
export const dist = (a, b) => Math.hypot(a.x - b.x, a.y - b.y, a.z - b.z);
export const distH = (a, b) => Math.hypot(a.x - b.x, a.z - b.z);
export const norm = (a) => { const l = len(a); return l > 1e-6 ? mul(a, 1 / l) : V(0, 0, 0); };
export const clampLen = (a, m) => { const l = len(a); return l > m ? mul(a, m / l) : a; };
export const clamp = (v, a, b) => (v < a ? a : v > b ? b : v);
export const lerp = (a, b, t) => a + (b - a) * t;
export const smooth = (t) => { t = clamp(t, 0, 1); return t * t * (3 - 2 * t); };
export const fwdOf = (yaw) => V(Math.sin(yaw), 0, Math.cos(yaw));
export const angDiff = (a, b) => { let d = (b - a) % (Math.PI * 2); if (d > Math.PI) d -= Math.PI * 2; if (d < -Math.PI) d += Math.PI * 2; return d; };

export const Q = (x = 0, y = 0, z = 0, w = 1) => ({ x, y, z, w });
export const qmul = (a, b) => Q(
  a.w * b.x + a.x * b.w + a.y * b.z - a.z * b.y,
  a.w * b.y - a.x * b.z + a.y * b.w + a.z * b.x,
  a.w * b.z + a.x * b.y - a.y * b.x + a.z * b.w,
  a.w * b.w - a.x * b.x - a.y * b.y - a.z * b.z);
export const qinv = (q) => Q(-q.x, -q.y, -q.z, q.w);
export const qrot = (q, v) => {
  const tx = 2 * (q.y * v.z - q.z * v.y), ty = 2 * (q.z * v.x - q.x * v.z), tz = 2 * (q.x * v.y - q.y * v.x);
  return V(v.x + q.w * tx + q.y * tz - q.z * ty, v.y + q.w * ty + q.z * tx - q.x * tz, v.z + q.w * tz + q.x * ty - q.y * tx);
};
export const qx = (a) => Q(Math.sin(a / 2), 0, 0, Math.cos(a / 2));
export const qy = (a) => Q(0, Math.sin(a / 2), 0, Math.cos(a / 2));
export const qz = (a) => Q(0, 0, Math.sin(a / 2), Math.cos(a / 2));
export const qnorm = (q) => { const l = Math.hypot(q.x, q.y, q.z, q.w) || 1; return Q(q.x / l, q.y / l, q.z / l, q.w / l); };
// Base ortonormal (columnas x,y,z) -> cuaternión
export function qbasis(x, y, z) {
  const t = x.x + y.y + z.z;
  if (t > 0) { const s = Math.sqrt(t + 1) * 2; return Q((y.z - z.y) / s, (z.x - x.z) / s, (x.y - y.x) / s, s / 4); }
  if (x.x > y.y && x.x > z.z) { const s = Math.sqrt(1 + x.x - y.y - z.z) * 2; return Q(s / 4, (y.x + x.y) / s, (z.x + x.z) / s, (y.z - z.y) / s); }
  if (y.y > z.z) { const s = Math.sqrt(1 + y.y - x.x - z.z) * 2; return Q((y.x + x.y) / s, s / 4, (z.y + y.z) / s, (z.x - x.z) / s); }
  const s = Math.sqrt(1 + z.z - x.x - y.y) * 2; return Q((z.x + x.z) / s, (z.y + y.z) / s, s / 4, (x.y - y.x) / s);
}
// Orienta un hueso (que en reposo cuelga hacia -Y) para que apunte a `d`; `u` = hacia dónde dobla el codo/rodilla.
export function limb(d, u) {
  const y = mul(d, -1);
  let z = mad(u, y, -dot(u, y));
  if (len(z) < 1e-3) z = Math.abs(y.y) < 0.9 ? V(0, 1, 0) : V(0, 0, 1), z = mad(z, y, -dot(z, y));
  z = norm(z);
  return qbasis(cross(y, z), y, z);
}
// Distancia punto-segmento
export function segDist(p, a, b) {
  const ab = sub(b, a), l2 = dot(ab, ab);
  const t = l2 < 1e-8 ? 0 : clamp(dot(sub(p, a), ab) / l2, 0, 1);
  return dist(p, mad(a, ab, t));
}
export function rng(seed) { // mulberry32
  let s = seed >>> 0;
  return () => { s = (s + 0x6d2b79f5) | 0; let t = Math.imul(s ^ (s >>> 15), 1 | s); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
}

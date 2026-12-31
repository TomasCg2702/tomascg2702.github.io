// La "foto" de la partida: lo único que ve el dibujo, tanto en solitario como en línea. Acá se saca, se empaqueta y se mezcla.
import { TIPOS_ARMA, TIPOS_COSA } from './sim/mapas.js';
import { N_PARTES } from './sim/gladiador.js';

const FASES = ['cuenta', 'juego', 'finRonda', 'fin'];
export const FL = { eliminado: 1, ko: 2, flojo: 4, corona: 8, agarraI: 16, agarraD: 32, trepa: 64, cargado: 128, carga: 256, seguro: 512, bot: 1024, cima: 2048, tapado: 4096 };

export function saca(j) {
  const f = { tick: j.tick, t: j.t, fase: j.fase, faseT: j.faseT, ronda: j.ronda, jugado: j.jugado, barra: j.barra.a, g: [], cosas: [], pinchos: j.pinchos.map((p) => p.est), catas: j.catas.map((c) => [Math.max(0, c.listo), Math.max(0, c.tiro), c.carga]), bald: j.bald.map((b) => [b.est, b.y]), gana: j.ganador ? j.ganador.i : -1 };
  for (const g of j.g) {
    const p = g.pos(0), q = new Float32Array(N_PARTES * 4);
    for (let k = 0; k < N_PARTES; k++) { const r = g.b[k].rotation(); q[k * 4] = r.x; q[k * 4 + 1] = r.y; q[k * 4 + 2] = r.z; q[k * 4 + 3] = r.w; }
    const [i, d] = g.manos;
    f.g.push({
      x: p.x, y: p.y, z: p.z, q, vida: g.vida, agarre: g.agarre, puntos: g.puntos, rondas: g.rondas, arma: g.arma ? TIPOS_ARMA.indexOf(g.arma.arma) : -1, usos: g.arma ? g.arma.usos : 0,
      fl: (g.eliminado ? 1 : 0) | (g.ko ? 2 : 0) | (g.flojoT > 0 ? 4 : 0) | (g.corona ? 8 : 0) | (i.en ? 16 : 0) | (d.en ? 32 : 0) | (g.trepa || g.sube ? 64 : 0) | (g.cargadoPor ? 128 : 0) | (g.carga ? 256 : 0) | (g.seguroT > 0.2 ? 512 : 0) | (g.bot ? 1024 : 0) | (g.corona && j.mapa.niveles && j.enCima(g) ? 2048 : 0),
      escape: g.cargadoPor ? g.escape : g.ko ? Math.max(0, 1 - g.koT / 5) : 0,
    });
  }
  for (const c of j.cosas) {
    if (!c.b || c.enMano) continue;
    const p = c.b.translation(), r = c.b.rotation();
    f.cosas.push({ id: c.id, tipo: TIPOS_COSA.indexOf(c.tipo), arma: c.arma ? TIPOS_ARMA.indexOf(c.arma) : -1, x: p.x, y: p.y, z: p.z, q: [r.x, r.y, r.z, r.w], mecha: c.mecha > 0 ? c.mecha : 0 });
  }
  const c = j.corona;
  f.corona = c ? { en: c.en, de: c.de, x: c.p.x, y: c.p.y, z: c.p.z, q: c.b ? Object.values(c.b.rotation()) : null } : null;
  return f;
}

// ---- binario para la red: ~60 bytes por gladiador
const cm = (v) => Math.max(-32767, Math.min(32767, Math.round(v * 800)));
// los tres componentes más chicos del cuaternión, a 10 bits
function ponQ(v, o, x, y, z, w) {
  const a = [x, y, z, w]; let m = 0; for (let i = 1; i < 4; i++) if (Math.abs(a[i]) > Math.abs(a[m])) m = i;
  const s = a[m] < 0 ? -1 : 1; let n = m;
  for (let i = 0; i < 4; i++) if (i !== m) n = (n << 10) | (Math.max(0, Math.min(1023, Math.round((a[i] * s * 0.7072 + 0.5) * 1023))));
  v.setUint32(o, n >>> 0);
}
function sacaQ(v, o, q, p) {
  const n = v.getUint32(o), m = n >>> 30; let s = 0, k = 20;
  for (let i = 0; i < 4; i++) if (i !== m) { const x = (((n >>> k) & 1023) / 1023 - 0.5) / 0.7072; q[p + i] = x; s += x * x; k -= 10; }
  q[p + m] = Math.sqrt(Math.max(0, 1 - s));
}
const bytesG = 6 + N_PARTES * 4 + 2 + 1 + 1 + 2 + 1 + 1 + 1 + 1;
export function empaca(f, buf0 = 0) {
  const n = buf0 + 24 + f.g.length * bytesG + 1 + f.cosas.length * 14 + 1 + f.pinchos.length + 1 + f.catas.length * 3 + 1 + f.bald.length * 3 + 13;
  const b = new ArrayBuffer(n), v = new DataView(b); let o = buf0;
  v.setUint32(o, f.tick); v.setFloat32(o + 4, f.t); v.setUint8(o + 8, FASES.indexOf(f.fase)); v.setInt16(o + 9, Math.round(f.faseT * 100)); v.setUint8(o + 11, f.ronda); v.setUint16(o + 12, Math.min(65535, f.jugado * 10)); v.setFloat32(o + 14, f.barra); v.setInt8(o + 18, f.gana); v.setUint8(o + 19, f.g.length); o += 24;
  for (const g of f.g) {
    v.setInt16(o, cm(g.x)); v.setInt16(o + 2, cm(g.y)); v.setInt16(o + 4, cm(g.z)); o += 6;
    for (let k = 0; k < N_PARTES; k++) { ponQ(v, o, g.q[k * 4], g.q[k * 4 + 1], g.q[k * 4 + 2], g.q[k * 4 + 3]); o += 4; }
    v.setUint16(o, g.fl); v.setUint8(o + 2, Math.round(g.vida * 2)); v.setUint8(o + 3, Math.round(g.agarre * 2)); v.setUint16(o + 4, Math.round(g.puntos * 100)); v.setUint8(o + 6, g.rondas); v.setInt8(o + 7, g.arma); v.setUint8(o + 8, g.usos); v.setUint8(o + 9, Math.round(Math.max(0, Math.min(1, g.escape)) * 255)); o += 10;
  }
  v.setUint8(o++, f.cosas.length);
  for (const c of f.cosas) { v.setUint16(o, c.id); v.setUint8(o + 2, (c.tipo << 4) | (c.arma + 1)); v.setInt16(o + 3, cm(c.x)); v.setInt16(o + 5, cm(c.y)); v.setInt16(o + 7, cm(c.z)); ponQ(v, o + 9, ...c.q); v.setUint8(o + 13, Math.min(255, c.mecha * 50)); o += 14; }
  v.setUint8(o++, f.pinchos.length); for (const p of f.pinchos) v.setUint8(o++, p);
  v.setUint8(o++, f.catas.length); for (const c of f.catas) { v.setUint8(o, c[0] * 20); v.setUint8(o + 1, c[1] * 200); v.setUint8(o + 2, c[2] * 200); o += 3; }
  v.setUint8(o++, f.bald.length); for (const z of f.bald) { v.setUint8(o, z[0]); v.setInt16(o + 1, cm(Math.max(-30, z[1]))); o += 3; }
  const c = f.corona; v.setUint8(o, c ? c.en : 255);
  if (c) { v.setInt8(o + 1, c.de); v.setInt16(o + 2, cm(c.x)); v.setInt16(o + 4, cm(c.y)); v.setInt16(o + 6, cm(c.z)); ponQ(v, o + 8, ...(c.q || [0, 0, 0, 1])); }
  return b;
}
export function abre(b, buf0 = 0) {
  const v = new DataView(b); let o = buf0; const m = 1 / 800;
  const f = { tick: v.getUint32(o), t: v.getFloat32(o + 4), fase: FASES[v.getUint8(o + 8)], faseT: v.getInt16(o + 9) / 100, ronda: v.getUint8(o + 11), jugado: v.getUint16(o + 12) / 10, barra: v.getFloat32(o + 14), gana: v.getInt8(o + 18), g: [], cosas: [], pinchos: [], catas: [], bald: [] };
  const n = v.getUint8(o + 19); o += 24;
  for (let i = 0; i < n; i++) {
    const g = { x: v.getInt16(o) * m, y: v.getInt16(o + 2) * m, z: v.getInt16(o + 4) * m, q: new Float32Array(N_PARTES * 4) }; o += 6;
    for (let k = 0; k < N_PARTES; k++) { sacaQ(v, o, g.q, k * 4); o += 4; }
    g.fl = v.getUint16(o); g.vida = v.getUint8(o + 2) / 2; g.agarre = v.getUint8(o + 3) / 2; g.puntos = v.getUint16(o + 4) / 100; g.rondas = v.getUint8(o + 6); g.arma = v.getInt8(o + 7); g.usos = v.getUint8(o + 8); g.escape = v.getUint8(o + 9) / 255; o += 10;
    f.g.push(g);
  }
  let k = v.getUint8(o++);
  while (k--) { const a = v.getUint8(o + 2), q = [0, 0, 0, 1]; sacaQ(v, o + 9, q, 0); f.cosas.push({ id: v.getUint16(o), tipo: a >> 4, arma: (a & 15) - 1, x: v.getInt16(o + 3) * m, y: v.getInt16(o + 5) * m, z: v.getInt16(o + 7) * m, q, mecha: v.getUint8(o + 13) / 50 }); o += 14; }
  k = v.getUint8(o++); while (k--) f.pinchos.push(v.getUint8(o++));
  k = v.getUint8(o++); while (k--) { f.catas.push([v.getUint8(o) / 20, v.getUint8(o + 1) / 200, v.getUint8(o + 2) / 200]); o += 3; }
  k = v.getUint8(o++); while (k--) { f.bald.push([v.getUint8(o), v.getInt16(o + 1) * m]); o += 3; }
  const en = v.getUint8(o);
  if (en === 255) f.corona = null; else { const q = [0, 0, 0, 1]; sacaQ(v, o + 8, q, 0); f.corona = { en, de: v.getInt8(o + 1), x: v.getInt16(o + 2) * m, y: v.getInt16(o + 4) * m, z: v.getInt16(o + 6) * m, q: en === 2 ? q : null }; }
  return f;
}

// ---- mezcla de dos fotos (k de 0 a 1) para que se vea fluido a cualquier cantidad de cuadros
const l = (a, b, k) => a + (b - a) * k;
function mezclaQ(a, b, k, s) {
  for (let i = 0; i < a.length; i += 4) {
    const d = a[i] * b[i] + a[i + 1] * b[i + 1] + a[i + 2] * b[i + 2] + a[i + 3] * b[i + 3], g = d < 0 ? -1 : 1;
    let x = l(a[i], b[i] * g, k), y = l(a[i + 1], b[i + 1] * g, k), z = l(a[i + 2], b[i + 2] * g, k), w = l(a[i + 3], b[i + 3] * g, k);
    const n = 1 / (Math.hypot(x, y, z, w) || 1); s[i] = x * n; s[i + 1] = y * n; s[i + 2] = z * n; s[i + 3] = w * n;
  }
  return s;
}
export function mezcla(a, b, k) {
  if (!a || a === b || k >= 1) return b;
  const f = { ...b, t: l(a.t, b.t, k), faseT: b.faseT + (b.t - a.t) * (1 - k), barra: Math.abs(b.barra - a.barra) < 1 ? l(a.barra, b.barra, k) : b.barra };
  f.g = b.g.map((g, i) => {
    const h = a.g[i]; if (!h || Math.hypot(g.x - h.x, g.y - h.y, g.z - h.z) > 2.5) return g; // reapareció: no estirar
    return { ...g, x: l(h.x, g.x, k), y: l(h.y, g.y, k), z: l(h.z, g.z, k), q: mezclaQ(h.q, g.q, k, new Float32Array(g.q.length)) };
  });
  const de = new Map(a.cosas.map((c) => [c.id, c]));
  f.cosas = b.cosas.map((c) => { const h = de.get(c.id); return h ? { ...c, x: l(h.x, c.x, k), y: l(h.y, c.y, k), z: l(h.z, c.z, k), q: mezclaQ(h.q, c.q, k, [0, 0, 0, 1]) } : c; });
  f.bald = b.bald.map((z, i) => (a.bald[i] && a.bald[i][0] === z[0] ? [z[0], l(a.bald[i][1], z[1], k)] : z));
  if (b.corona && a.corona && a.corona.en === b.corona.en) f.corona = { ...b.corona, x: l(a.corona.x, b.corona.x, k), y: l(a.corona.y, b.corona.y, k), z: l(a.corona.z, b.corona.z, k) };
  return f;
}

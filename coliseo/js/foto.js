// La "foto" de la partida: lo único que ve el dibujo, tanto en solitario como en línea. Acá se saca, se empaqueta y se mezcla.
import { TIPOS_ARMA, TIPOS_COSA } from './sim/mapas.js';
import { N_PARTES } from './sim/gladiador.js';

const FASES = ['cuenta', 'juego', 'finRonda', 'fin'];
export const FL = { eliminado: 1, ko: 2, flojo: 4, corona: 8, agarraI: 16, agarraD: 32, trepa: 64, cargado: 128, carga: 256, seguro: 512, bot: 1024, cima: 2048, muro: 4096, tocaI: 8192, tocaD: 16384, corre: 32768 };
// trepando: qué mano va ahora. La que está suelta o, si ya hizo fuerza, la que quedó más abajo
const vaMano = (g) => { if (!g.trepa || g.sube) return 0; const [i, d] = g.manos, l = i.en && d.en ? g.trepa.toca : i.en ? 1 : d.en ? 0 : -1; return l === 0 ? 8192 : l === 1 ? 16384 : 0; };
// el segundo grupo: qué hacen los pies y en qué estado viene
export const PF = { aireI: 1, aireD: 2, soga: 4, muerto: 8, aire: 16, furia: 32, borracho: 64, arde: 128 };
const CHARCOS = ['aceite', 'fuego'];

export function saca(j) {
  const f = { tick: j.tick, t: j.t, fase: j.fase, faseT: j.faseT, ronda: j.ronda, jugado: j.jugado, barra: j.barra.a, g: [], cosas: [], pinchos: j.pinchos.map((p) => p.est), catas: j.catas.map((c) => [Math.max(0, c.listo), Math.max(0, c.tiro), c.carga]), bald: j.bald.map((b) => [b.est, b.y]), gana: j.ganador ? j.ganador.i : -1,
    charcos: j.charcos.map((c) => ({ id: c.id & 255, tipo: c.tipo, x: c.p.x, y: c.p.y, z: c.p.z, r: c.r, t: c.t })), tronco: j.tronco.est ? { est: j.tronco.est, x: j.tronco.x, z: j.tronco.z, giro: j.tronco.giro } : null, sismo: j.sismo.est, sogas: j.sogas.map((s) => [s.u.x, s.u.z, s.s, s.est]),
    lava: j.lava ? j.lava.y : null, bomba: j.bomba && j.bomba.de >= 0 ? { de: j.bomba.de, t: Math.max(0, j.bomba.t) } : null };
  for (const g of j.g) {
    const p = g.pos(0), q = new Float32Array(N_PARTES * 4);
    for (let k = 0; k < N_PARTES; k++) { const r = g.b[k].rotation(); q[k * 4] = r.x; q[k * 4 + 1] = r.y; q[k * 4 + 2] = r.z; q[k * 4 + 3] = r.w; }
    const [i, d] = g.manos;
    f.g.push({
      x: p.x, y: p.y, z: p.z, q, vida: g.vida, agarre: g.agarre, puntos: g.puntos, rondas: g.rondas, arma: g.arma ? TIPOS_ARMA.indexOf(g.arma.arma) : -1, usos: g.arma ? g.arma.usos : 0,
      fl: (g.eliminado ? 1 : 0) | (g.ko ? 2 : 0) | (g.flojoT > 0 ? 4 : 0) | (g.corona ? 8 : 0) | (i.en ? 16 : 0) | (d.en ? 32 : 0) | (i.en?.n || d.en?.n ? 4096 : 0) | vaMano(g) | (g.trepa || g.sube ? 64 : 0) | (g.cargadoPor ? 128 : 0) | (g.carga ? 256 : 0) | (g.seguroT > 0.2 ? 512 : 0) | (g.bot ? 1024 : 0) | (g.corona && j.mapa.niveles && j.enCima(g) ? 2048 : 0) | (g.corre > 0.5 && !g.trepa && !g.sube && g.activo ? 32768 : 0),
      bl: g.bal.l, bf: g.bal.f, favor: g.favor,
      pf: (g.pie.aire[0] ? 1 : 0) | (g.pie.aire[1] ? 2 : 0) | (g.trepa?.soga ? 4 : 0) | (g.muerto ? 8 : 0) | (g.activo && !g.enPiso ? 16 : 0) | (g.furiaT > 0 ? 32 : 0) | (g.borracho > 0 ? 64 : 0) | (g.arde > 0 ? 128 : 0),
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
const bytesG = 6 + N_PARTES * 4 + 2 + 1 + 1 + 2 + 1 + 1 + 1 + 1 + 4;
export function empaca(f, buf0 = 0) {
  const n = buf0 + 24 + f.g.length * bytesG + 1 + f.cosas.length * 14 + 1 + f.pinchos.length + 1 + f.catas.length * 3 + 1 + f.bald.length * 3 + 13 + 1 + f.charcos.length * 10 + 6 + 1 + f.sogas.length * 6;
  const b = new ArrayBuffer(n), v = new DataView(b); let o = buf0;
  v.setUint32(o, f.tick); v.setFloat32(o + 4, f.t); v.setUint8(o + 8, FASES.indexOf(f.fase)); v.setInt16(o + 9, Math.round(f.faseT * 100)); v.setUint8(o + 11, f.ronda); v.setUint16(o + 12, Math.min(65535, f.jugado * 10)); v.setFloat32(o + 14, f.barra); v.setInt8(o + 18, f.gana); v.setUint8(o + 19, f.g.length); v.setInt16(o + 20, f.lava == null ? -32768 : cm(f.lava)); v.setInt8(o + 22, f.bomba ? f.bomba.de : -1); v.setUint8(o + 23, f.bomba ? Math.min(255, Math.round(f.bomba.t * 12)) : 0); o += 24;
  for (const g of f.g) {
    v.setInt16(o, cm(g.x)); v.setInt16(o + 2, cm(g.y)); v.setInt16(o + 4, cm(g.z)); o += 6;
    for (let k = 0; k < N_PARTES; k++) { ponQ(v, o, g.q[k * 4], g.q[k * 4 + 1], g.q[k * 4 + 2], g.q[k * 4 + 3]); o += 4; }
    v.setUint16(o, g.fl); v.setUint8(o + 2, Math.round(g.vida * 2)); v.setUint8(o + 3, Math.round(g.agarre * 2)); v.setUint16(o + 4, Math.round(g.puntos * 100)); v.setUint8(o + 6, g.rondas); v.setInt8(o + 7, g.arma); v.setUint8(o + 8, g.usos); v.setUint8(o + 9, Math.round(Math.max(0, Math.min(1, g.escape)) * 255)); v.setInt8(o + 10, Math.round(g.bl * 85)); v.setInt8(o + 11, Math.round(g.bf * 85)); v.setUint8(o + 12, g.pf); v.setUint8(o + 13, Math.round(g.favor * 2)); o += 14;
  }
  v.setUint8(o++, f.cosas.length);
  for (const c of f.cosas) { v.setUint16(o, c.id); v.setUint8(o + 2, (c.tipo << 4) | (c.arma + 1)); v.setInt16(o + 3, cm(c.x)); v.setInt16(o + 5, cm(c.y)); v.setInt16(o + 7, cm(c.z)); ponQ(v, o + 9, ...c.q); v.setUint8(o + 13, Math.min(255, c.mecha * 50)); o += 14; }
  v.setUint8(o++, f.pinchos.length); for (const p of f.pinchos) v.setUint8(o++, p);
  v.setUint8(o++, f.catas.length); for (const c of f.catas) { v.setUint8(o, c[0] * 20); v.setUint8(o + 1, c[1] * 200); v.setUint8(o + 2, c[2] * 200); o += 3; }
  v.setUint8(o++, f.bald.length); for (const z of f.bald) { v.setUint8(o, z[0]); v.setInt16(o + 1, cm(Math.max(-30, z[1]))); o += 3; }
  const c = f.corona; v.setUint8(o, c ? c.en : 255);
  if (c) { v.setInt8(o + 1, c.de); v.setInt16(o + 2, cm(c.x)); v.setInt16(o + 4, cm(c.y)); v.setInt16(o + 6, cm(c.z)); ponQ(v, o + 8, ...(c.q || [0, 0, 0, 1])); } o += 13;
  v.setUint8(o++, f.charcos.length); for (const c of f.charcos) { v.setUint8(o, c.id); v.setUint8(o + 1, CHARCOS.indexOf(c.tipo)); v.setInt16(o + 2, cm(c.x)); v.setInt16(o + 4, cm(c.y)); v.setInt16(o + 6, cm(c.z)); v.setUint8(o + 8, c.r * 100); v.setUint8(o + 9, Math.min(255, c.t * 10)); o += 10; }
  const T = f.tronco; v.setUint8(o, (T ? T.est : 0) | (f.sismo << 4)); if (T) { v.setInt16(o + 1, cm(T.x)); v.setInt16(o + 3, cm(T.z)); v.setInt8(o + 5, Math.round(Math.atan2(Math.sin(T.giro), Math.cos(T.giro)) * 40)); } o += 6;
  v.setUint8(o++, f.sogas.length); for (const s of f.sogas) { v.setInt16(o, Math.round(s[0] * 32000)); v.setInt16(o + 2, Math.round(s[1] * 32000)); v.setUint8(o + 4, Math.round(s[2] * 20)); v.setUint8(o + 5, s[3]); o += 6; }
  return b;
}
export function abre(b, buf0 = 0) {
  const v = new DataView(b); let o = buf0; const m = 1 / 800;
  const f = { tick: v.getUint32(o), t: v.getFloat32(o + 4), fase: FASES[v.getUint8(o + 8)], faseT: v.getInt16(o + 9) / 100, ronda: v.getUint8(o + 11), jugado: v.getUint16(o + 12) / 10, barra: v.getFloat32(o + 14), gana: v.getInt8(o + 18), g: [], cosas: [], pinchos: [], catas: [], bald: [] };
  const n = v.getUint8(o + 19), la = v.getInt16(o + 20), bo = v.getInt8(o + 22); f.lava = la === -32768 ? null : la * m; f.bomba = bo < 0 ? null : { de: bo, t: v.getUint8(o + 23) / 12 }; o += 24;
  for (let i = 0; i < n; i++) {
    const g = { x: v.getInt16(o) * m, y: v.getInt16(o + 2) * m, z: v.getInt16(o + 4) * m, q: new Float32Array(N_PARTES * 4) }; o += 6;
    for (let k = 0; k < N_PARTES; k++) { sacaQ(v, o, g.q, k * 4); o += 4; }
    g.fl = v.getUint16(o); g.vida = v.getUint8(o + 2) / 2; g.agarre = v.getUint8(o + 3) / 2; g.puntos = v.getUint16(o + 4) / 100; g.rondas = v.getUint8(o + 6); g.arma = v.getInt8(o + 7); g.usos = v.getUint8(o + 8); g.escape = v.getUint8(o + 9) / 255; g.bl = v.getInt8(o + 10) / 85; g.bf = v.getInt8(o + 11) / 85; g.pf = v.getUint8(o + 12); g.favor = v.getUint8(o + 13) / 2; o += 14;
    f.g.push(g);
  }
  let k = v.getUint8(o++);
  while (k--) { const a = v.getUint8(o + 2), q = [0, 0, 0, 1]; sacaQ(v, o + 9, q, 0); f.cosas.push({ id: v.getUint16(o), tipo: a >> 4, arma: (a & 15) - 1, x: v.getInt16(o + 3) * m, y: v.getInt16(o + 5) * m, z: v.getInt16(o + 7) * m, q, mecha: v.getUint8(o + 13) / 50 }); o += 14; }
  k = v.getUint8(o++); while (k--) f.pinchos.push(v.getUint8(o++));
  k = v.getUint8(o++); while (k--) { f.catas.push([v.getUint8(o) / 20, v.getUint8(o + 1) / 200, v.getUint8(o + 2) / 200]); o += 3; }
  k = v.getUint8(o++); while (k--) { f.bald.push([v.getUint8(o), v.getInt16(o + 1) * m]); o += 3; }
  const en = v.getUint8(o);
  if (en === 255) f.corona = null; else { const q = [0, 0, 0, 1]; sacaQ(v, o + 8, q, 0); f.corona = { en, de: v.getInt8(o + 1), x: v.getInt16(o + 2) * m, y: v.getInt16(o + 4) * m, z: v.getInt16(o + 6) * m, q: en === 2 ? q : null }; }
  o += 13; f.charcos = []; k = v.getUint8(o++); while (k--) { f.charcos.push({ id: v.getUint8(o), tipo: CHARCOS[v.getUint8(o + 1)], x: v.getInt16(o + 2) * m, y: v.getInt16(o + 4) * m, z: v.getInt16(o + 6) * m, r: v.getUint8(o + 8) / 100, t: v.getUint8(o + 9) / 10 }); o += 10; }
  const est = v.getUint8(o); f.sismo = est >> 4; f.tronco = est & 15 ? { est: est & 15, x: v.getInt16(o + 1) * m, z: v.getInt16(o + 3) * m, giro: v.getInt8(o + 5) / 40 } : null; o += 6;
  f.sogas = []; k = v.getUint8(o++); while (k--) { f.sogas.push([v.getInt16(o) / 32000, v.getInt16(o + 2) / 32000, v.getUint8(o + 4) / 20, v.getUint8(o + 5)]); o += 6; }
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
    return { ...g, x: l(h.x, g.x, k), y: l(h.y, g.y, k), z: l(h.z, g.z, k), bl: l(h.bl, g.bl, k), bf: l(h.bf, g.bf, k), q: mezclaQ(h.q, g.q, k, new Float32Array(g.q.length)) };
  });
  const de = new Map(a.cosas.map((c) => [c.id, c]));
  f.cosas = b.cosas.map((c) => { const h = de.get(c.id); return h ? { ...c, x: l(h.x, c.x, k), y: l(h.y, c.y, k), z: l(h.z, c.z, k), q: mezclaQ(h.q, c.q, k, [0, 0, 0, 1]) } : c; });
  f.bald = b.bald.map((z, i) => (a.bald[i] && a.bald[i][0] === z[0] ? [z[0], l(a.bald[i][1], z[1], k)] : z));
  f.sogas = b.sogas.map((s, i) => { const h = a.sogas[i]; return h ? [l(h[0], s[0], k), l(h[1], s[1], k), s[2] && h[2] ? l(h[2], s[2], k) : s[2], s[3]] : s; });
  if (a.lava != null && b.lava != null && Math.abs(b.lava - a.lava) < 1) f.lava = l(a.lava, b.lava, k);
  if (a.tronco && b.tronco && Math.abs(a.tronco.z - b.tronco.z) < 2 && a.tronco.x === b.tronco.x) f.tronco = { ...b.tronco, z: l(a.tronco.z, b.tronco.z, k) };
  if (b.corona && a.corona && a.corona.en === b.corona.en) f.corona = { ...b.corona, x: l(a.corona.x, b.corona.x, k), y: l(a.corona.y, b.corona.y, k), z: l(a.corona.z, b.corona.z, k) };
  return f;
}

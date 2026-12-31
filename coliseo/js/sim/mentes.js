// Cómo piensan los bots en cada minijuego. Lo de caminar, pelear, trepar y esquivar está en bots.js.
import { V, add, sub, mul, norm, dist, distH, clamp, angDiff } from './math.js';
import { ALTO } from './gladiador.js';
import { RAYO_MUNDO } from './gladiador.js';

const mas = (g, k) => { g.in[k] = (g.in[k] + 1) & 255; };
const cerca = (l, f) => { let m = null, md = 1e9; for (const x of l) { const d = f(x); if (d < md) { md = d; m = x; } } return m; };
const apunta = (g, d, dt, v = 7) => { g.in.yaw += clamp(angDiff(g.in.yaw, Math.atan2(d.x, d.z)), -v * dt, v * dt); };

// ¿hay una pared en el medio, o se corta el piso?
export function tapado(j, g, p, q, pie) {
  const b = g.bm; if (b.tTapa > j.t && b.qTapa && distH(b.qTapa, q) < 0.8) return b.tapa; b.tTapa = j.t + 0.2; b.qTapa = V(q.x, q.y, q.z);
  const l = distH(p, q); if (l < 0.3) return (b.tapa = false); const d = V((q.x - p.x) / l, 0, (q.z - p.z) / l);
  for (const y of [0.45, 1.2]) if (j.w.castRay(new j.R.Ray(V(p.x, pie + y, p.z), d), Math.max(0.1, l - 0.45), true, undefined, RAYO_MUNDO)) return (b.tapa = true);
  if (pie > 0.5) for (let s = 0.5; s < l; s += 0.5) { const y = j.sueloEn(p.x + d.x * s, p.z + d.z * s, pie + 0.4); if (y == null || y < pie - 0.7) return (b.tapa = true); }
  return (b.tapa = false);
}
// el borde más cercano, mirando en ocho direcciones
export function vacio(j, p) {
  const pie = p.y - ALTO; let m = null, md = 5;
  for (let k = 0; k < 8; k++) { const a = k / 8 * Math.PI * 2, x = Math.sin(a), z = Math.cos(a); for (let l = 0.5; l < md; l += 0.4) { const y = j.sueloEn(p.x + x * l, p.z + z * l, pie + 0.5); if (y == null || y < pie - 0.8) { md = l; m = V(p.x + x * (l + 0.6), p.y, p.z + z * (l + 0.6)); break; } } }
  return m;
}
export const colAt = (j, p, mas = 0.1) => j.bald.find((z) => distH(p, z.d.c) < z.d.r + mas && z.est < 2 && z.y > -0.6) || null;

export const MENTES = {
  subida: {
    decide(j, g, b, N, { r, dr }) {
      const yo = g.pos(0), L = j.lava?.y ?? -9, aire = yo.y - L; b.obj = j.mapa.campana; b.modo = 'ir';
      if (r && !g.trepa && dr < 1.5 && Math.abs(r.pos(0).y - yo.y) < 0.6 && aire > 3.4 && j.azar() < N.ataca * 0.3) { b.modo = 'pelear'; b.t = 0.7; return; }
      if (yo.y < 1.6 && L < -0.5 && !b.cata && j.azar() < 0.1) { const c = j.catas.find((x) => x.listo <= 0 && distH(x.p, yo) < 8); if (c) b.cata = c; }
    },
  },
  muralla: {
    decide(j, g, b, N, { r, dr }) {
      const yo = g.pos(0); b.obj = V(j.mapa.campana.x, j.mapa.campana.y, j.mapa.campana.z); b.modo = 'ir';
      if (r && !g.trepa && dr < 1.4 && Math.abs(r.pos(0).y - yo.y) < 0.6 && j.azar() < N.ataca * 0.2) { b.modo = 'pelear'; b.t = 0.6; }
    },
    // barril a la vista: correrse
    reflejo(j, g, b, N) {
      if (g.trepa || g.sube || !g.enPiso) return; const p = g.pos(0);
      for (const c of j.cosas) { if (!c.fugaz || !c.b || c.cargada || c.lanzadaT <= 0) continue; const q = c.b.translation(), dx = p.x - q.x, dz = p.z - q.z; if (Math.abs(dx) > 0.95 || dz < -0.3 || dz > 3.6 || q.y < p.y - 0.7) continue; if (c.visto !== g.i) { c.visto = g.i; b.vio = j.azar() < N.salta; } if (b.vio) { b.mx = Math.sign(dx || (g.i % 2 ? 1 : -1)); b.mz *= 0.2; } return; }
    },
  },
  lianas: {
    decide(j, g, b, N, { r, dr }) {
      const p = g.pos(0), aca = colAt(j, p); b.firme = cerca(j.bald.filter((z) => z.est === 0), (z) => distH(p, z.d.c) + (z.y < -1 ? 1.5 : 0) + j.g.filter((o) => o !== g && !o.eliminado && distH(o.pos(0), z.d.c) < z.d.r).length * (g.nivel ? 0.7 : 0.2)); b.modo = 'ir';
      if (aca && aca.est === 0 && r && dr < 1.9 && colAt(j, r.pos(0)) === aca && j.azar() < N.ataca) { b.modo = 'pelear'; b.t = 0.4; }
    },
    // devuelve true si ya se ocupó de todo
    manda(j, g, b, dt, N) {
      const e = g.in, p = g.pos(0), pie = p.y - ALTO, aca = colAt(j, p), quieto = () => { b.mx = b.mz = 0; }, hacia = (q, k = 1) => { const d = norm(V(q.x - p.x, 0, q.z - p.z)); b.mx = d.x * k; b.mz = d.z * k; return d; };
      const F = b.firme && b.firme.est === 0 ? b.firme : (b.firme = cerca(j.bald.filter((z) => z.est === 0), (z) => distH(p, z.d.c)));
      if (g.trepa && !g.trepa.soga || g.sube) { const n = (g.trepa || g.sube).n; e.L = e.R = true; b.mx = -n.x; b.mz = -n.z; e.yaw = Math.atan2(-n.x, -n.z); return true; } // subiendo a una columna
      if (g.trepa) { // colgado: esperar una columna firme cerca y soltarse con el envión
        e.L = e.R = true; const S = j.sogas[g.manos.find((m) => m.en && m.en.soga != null)?.en.soga]; if (!S) return true; const q = F && distH(S.p, F.d.c) < 3.1 && F.y > -0.9 ? F.d.c : null;
        if (pie < 0.25 && g.agarre > 30) { e.pitch = 0.5; b.mx = Math.sin(e.yaw); b.mz = Math.cos(e.yaw); return true; } e.pitch = 0;
        if (!q) { // ninguna a mano: columpiarse hacia la firme y agarrar otra soga
          if (F && g.agarre > 14) { const o = cerca(j.sogas.filter((x) => x !== S && x.est !== 2 && distH(x.p, S.p) < 3.2), (x) => distH(x.p, F.d.c)); if (o && distH(o.p, F.d.c) < distH(S.p, F.d.c) - 0.5) { const d = apuntaA(g, o.p, dt), w = S.w.x * d.x + S.w.z * d.z, u = S.u.x * d.x + S.u.z * d.z, k = w >= 0 ? 1 : -1; b.mx = d.x * k; b.mz = d.z * k; if (w * S.L > 2.6 && u > 0.08) { b.mx = d.x; b.mz = d.z; b.salto = o; mas(g, 'salto'); } return true; } }
          quieto(); return true;
        }
        const d = apuntaA(g, q, dt), w = S.w.x * d.x + S.w.z * d.z, u = S.u.x * d.x + S.u.z * d.z, k = w >= 0 ? 1 : -1; b.mx = d.x * k; b.mz = d.z * k; b.salto = null; if ((w * S.L > 1.5 && u > 0.07) || g.agarre < 8) { b.mx = d.x; b.mz = d.z; mas(g, 'salto'); }
        return true;
      }
      if (!g.enPiso || !aca) { // en el aire: a la columna, o a la soga que venía buscando
        const S = b.salto && b.salto.est !== 2 ? b.salto : null, t = S ? V(S.p.x, 0, S.p.z) : F ? F.d.c : null; e.L = e.R = b.manotea ?? (b.manotea = j.azar() < N.salta); if (!t) return true; const d = hacia(t); apunta(g, d, dt, 12); e.pitch = S ? 0.5 : 0.1; return true;
      }
      b.manotea = null;
      if (aca.est === 0 && aca.y > -0.3) { if (b.modo === 'pelear') { const l = distH(p, aca.d.c); if (l > aca.d.r - 0.35) { hacia(aca.d.c); return 'suelto'; } return false; } e.L = e.R = false; b.salto = null; if (distH(p, aca.d.c) > 0.4) hacia(aca.d.c, 0.7); else quieto(); const h = cerca(j.g.filter((o) => g.esRival(o)), (o) => dist(o.pos(1), g.pos(1))); if (h) apunta(g, sub(h.pos(1), p), dt, 4); return true; }
      // se está por hundir
      if (b.tHuye == null || b.colHuye !== aca) { b.colHuye = aca; b.tHuye = j.t + N.react * (1 + j.azar() * 1.5); } if (j.t < b.tHuye) { quieto(); return true; }
      const so = (z) => cerca(j.sogas.filter((s) => s.est !== 2 && distH(s.p, aca.d.c) < 3.1), (s) => (z ? distH(s.p, z.d.c) : 0) + s.n * 0.8);
      let meta; if (F && distH(F.d.c, aca.d.c) < 5 && F.y > -0.8) { const s = so(F); if (s && distH(s.p, F.d.c) < 3 && j.azar() < 0.9) { b.salto = s; } else b.salto = null; } else b.salto = so(F);
      meta = b.salto ? V(b.salto.p.x + b.salto.u.x * 6, 0, b.salto.p.z + b.salto.u.z * 6) : F ? F.d.c : null; if (!meta) { quieto(); return true; }
      const d = hacia(meta); apunta(g, d, dt, 12); e.L = e.R = true; e.pitch = b.salto ? 0.5 : 0.1; const fuera = Math.hypot(p.x + d.x * 0.5 - aca.d.c.x, p.z + d.z * 0.5 - aca.d.c.z); if (fuera > aca.d.r - 0.05 && b.tS <= 0) { b.tS = 0.6; mas(g, 'salto'); }
      return true;
    },
  },
  botin: {
    decide(j, g, b, N, { r, dr }) {
      const p = g.pos(0), lleva = cerca(j.g.filter((o) => g.esRival(o) && o.carga?.cosa?.tipo === 'tesoro'), (o) => dist(o.pos(0), p)); b.modo = 'ir'; b.obj = null;
      const c = cerca(j.cosas.filter((x) => x.tipo === 'tesoro' && x.b && !x.cargada), (x) => { const q = x.b.translation(); return distH(p, q) + Math.max(0, q.y - p.y) * 2 + j.g.filter((o) => g.esRival(o) && !o.eliminado && distH(o.pos(0), q) < distH(p, q) - 1.5).length * 3; });
      const dl = lleva ? dist(lleva.pos(0), p) : 99, dc = c ? dist(c.b.translation(), p) : 99;
      if (r && !g.trepa && dr < 1.5 && Math.abs(r.pos(0).y - p.y) < 0.7 && j.azar() < N.ataca * 0.45) { b.modo = 'pelear'; b.t = 0.6; return; }
      if (lleva && dl < dc + 1.5) { b.rival = lleva; b.modo = 'pelear'; b.t = 0.35; return; }
      if (c) { b.modo = 'cosa'; if (b.cosa !== c) b.hold = 0; b.cosa = c; return; }
      if (lleva) { b.rival = lleva; b.modo = 'pelear'; return; } b.obj = j.mapa.sitios[(g.i + Math.floor(j.t / 6)) % j.mapa.sitios.length]; b.obj = V(b.obj.x * 0.8, 0, b.obj.z * 0.8 + 3);
    },
  },
  papa: {
    decide(j, g, b, N, { r }) {
      const Z = j.bomba, p = g.pos(0), n = j.mapa.ruta.nodos; if (Z.de === g.i) { const o = cerca(j.g.filter((x) => g.esRival(x) && !(x.noBomba > j.t)), (x) => dist(x.pos(0), p) + Math.max(0, x.pos(0).y - p.y) * 2); b.rival = o || r; b.modo = 'pelear'; b.t = 0.3; return; }
      const h = Z.de >= 0 && g.esRival(j.g[Z.de]) ? j.g[Z.de].pos(0) : null; b.modo = 'ir'; b.t = 0.35 + N.react;
      if (!h || dist(h, p) > 8) { if (!b.obj || distH(b.obj, p) < 1.2 || j.azar() < 0.1) { const k = Object.values(n)[Math.floor(j.azar() * Object.keys(n).length)]; b.obj = V(...k); } return; }
      const f = norm(V(p.x - h.x, 0, p.z - h.z)); b.obj = V(...cerca(Object.values(n), (q) => { const dx = q[0] - p.x, dz = q[2] - p.z, l = Math.hypot(dx, dz) || 1; return -Math.hypot(q[0] - h.x, q[2] - h.z, (q[1] - h.y) * 1.5) + l * 0.45 - ((dx * f.x + dz * f.z) / l) * 3 + (l < 1.5 ? 3 : 0) + (q[1] > p.y ? 1.2 : 0); }));
    },
  },
};
function apuntaA(g, q, dt) { const p = g.pos(0), d = norm(V(q.x - p.x, 0, q.z - p.z)); apunta(g, d, dt); return d; }
// cayendo al lado de una pared: manotear
export function manotea(j, g, b, N, pie) {
  const m = j.mapa; if (g.trepa || g.sube || g.carga) return; if (g.enPiso || g.caidaV > -3.2 || pie < 0.8) { b.salva = null; return; } if (b.salva == null) b.salva = j.azar() < N.salta * 0.75; if (!b.salva) return;
  const p = g.pos(0), c = m.nucleo ? V(clamp(p.x, -m.nucleo, m.nucleo), 0, clamp(p.z, -m.nucleo, m.nucleo)) : V(p.x, 0, p.z - 3), d = norm(V(c.x - p.x, 0, c.z - p.z)); b.mx = d.x; b.mz = d.z; g.in.yaw = Math.atan2(d.x, d.z); g.in.L = g.in.R = true;
}
void add; void mul;

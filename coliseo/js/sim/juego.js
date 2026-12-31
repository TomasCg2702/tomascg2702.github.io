// La partida: reglas, cosas, trampas y puntaje. No sabe nada de gráficos ni de red: corre igual en el navegador y en las pruebas.
import { V, Q, add, sub, mul, mad, len, lenH, dist, distH, norm, clamp, lerp, fwdOf, qrot, qy, qx, qmul, rng } from './math.js';
import { Gladiador, G, ALTO, B, grupo, P, N_PARTES, RAYO_MUNDO } from './gladiador.js';
import { MAPAS, ARMAS, TIPOS_ARMA, COSAS } from './mapas.js';
import { piensa } from './bots.js';
import { reparteAzotes, pasoAzotes, charco, quema, pisotea, favorA, bebe } from './azotes.js';
import { nuevasSogas, pasoSogas } from './sogas.js';

export const DT = 1 / 60;
const TODOS = 0xfc;
export const DURA = { cuenta: 3.4, finRonda: 3.6 };

export class Juego {
  // cfg: { mapa, meta, tiempo, equipos, semilla }. gente: [{ nom, eq, bot, nivel, color }]
  constructor(R, cfg, gente) {
    this.R = R;
    this.cfg = { mapa: 'torre', meta: 20, tiempo: 300, semilla: 1, ...cfg };
    this.azar = rng(this.cfg.semilla);
    this.mapa = MAPAS[this.cfg.mapa];
    this.w = new R.World(V(0, -G, 0));
    this.w.timestep = DT;
    this.w.numSolverIterations = 6;
    this.t = 0; this.tick = 0; this.fase = 'cuenta'; this.faseT = DURA.cuenta; this.ronda = 1; this.jugado = 0;
    this.eventos = []; this.cosas = []; this.idCosa = 1; this.ganador = null;
    this.armaMapa();
    this.g = [];
    gente.forEach((d, i) => this.g.push(new Gladiador(this, i, { nom: d.nom, eq: d.eq ?? -1, bot: !!d.bot, nivel: d.nivel ?? 1, color: d.color ?? i, id: d.id })));
    this.reparte();
  }
  ev(k, p, d = {}) { if (this.eventos.length < 200) this.eventos.push({ k, x: p.x, y: p.y, z: p.z, ...d }); }

  armaMapa() {
    const { R, w, mapa } = this, cd = R.ColliderDesc, gr = grupo(B.FIJO, 0xffff);
    const pon = (d, p, q) => w.createCollider(d.setTranslation(p.x, p.y, p.z).setRotation(q || Q()).setFriction(0.8).setCollisionGroups(gr));
    if (mapa.piso === 0) pon(cd.cuboid(24, 0.5, 24), V(0, -0.5, 0));
    for (const z of mapa.piezas) {
      const q = qmul(qy(z.ry || 0), qx(z.rx || 0));
      pon(z.t === 'caja' ? cd.cuboid(z.h.x, z.h.y, z.h.z) : cd.cylinder(z.hh, z.r), z.p, q);
    }
    const n = 28, r = mapa.radio + 0.5;
    for (let k = 0; k < n; k++) { const a = k / n * Math.PI * 2; pon(cd.cuboid(r * Math.tan(Math.PI / n) + 0.05, 14, 0.5), V(Math.sin(a) * r, 6, Math.cos(a) * r), qy(a)); }
    // barra giratoria
    if (mapa.barra) {
      const b = mapa.barra;
      this.barraB = w.createRigidBody(R.RigidBodyDesc.kinematicPositionBased().setTranslation(b.p.x, b.p.y, b.p.z));
      for (let k = 0; k < b.brazos; k++) {
        const a = k / b.brazos * Math.PI * 2, m = (b.r0 + b.r1) / 2;
        w.createCollider(cd.capsule((b.r1 - b.r0) / 2, 0.13).setTranslation(Math.sin(a) * m, b.altos?.[k] || 0, Math.cos(a) * m).setRotation(qmul(qy(a), qx(Math.PI / 2))).setFriction(0.2).setCollisionGroups(grupo(B.FIJO << 10, TODOS | B.COSA)), this.barraB);
      }
    }
    this.bald = (mapa.baldosas || []).map((d) => {
      const pts = new Float32Array(d.pts.length * 6);
      d.pts.forEach(([x, z], i) => pts.set([x, d.alto, z, x, -d.alto, z], i * 6));
      const b = w.createRigidBody(R.RigidBodyDesc.kinematicPositionBased().setTranslation(d.c.x, d.c.y, d.c.z));
      w.createCollider(cd.convexHull(pts).setFriction(0.8).setCollisionGroups(gr), b);
      return { d, b, est: 0, t: 0, y: 0 };
    });
  }

  // ---- arranque de cada ronda
  reparte() {
    const m = this.mapa;
    reparteAzotes(this); this.sogas = nuevasSogas(m);
    this.barra = { a: this.azar() * 6, v: 0 };
    if (this.barraB) this.barraB.setNextKinematicRotation(qy(this.barra.a));
    for (const c of [...this.cosas]) this.borraCosa(c);
    this.jugado = 0; this.tArma = 0; this.tCosa = 0;
    for (const z of this.bald) { z.est = 0; z.t = 0; z.y = 0; z.b.setTranslation(z.d.c, true); z.b.setNextKinematicTranslation(z.d.c); }
    this.tBald = 24;
    this.pinchos = m.pinchos.map((p) => ({ ...p, t: p.fase, est: 0 }));
    this.catas = m.catapultas.map((c) => ({ ...c, listo: 0, carga: 0, tiro: 0 }));
    this.w.propagateModifiedBodyPositionsToColliders();
    // equipos enfrentados, o repartidos en ronda
    const orden = this.g.map((x) => x.i);
    const giro = this.ronda - 1, n = m.salidas.length;
    const uso = this.g.length <= 2 ? [0, m.modo === 'foso' ? 3 : 1] : this.g.length === 3 ? (m.modo === 'foso' ? [0, 2, 4] : [0, 3, 5]) : [0, 1, 2, 3, 4, 5];
    orden.forEach((i, k) => {
      const g = this.g[i];
      const s = m.salidas[uso[(k + giro) % uso.length] % n];
      g.eliminado = false;
      for (const b of g.b) b.setEnabled(true);
      g.arma = null; g.corona = false;
      const a = Math.atan2(-s.x, -s.z);
      g.reinicia(V(s.x, s.y + 0.02, s.z), a);
      g.in.yaw = a; g.antes = { ...g.in }; g.bm = null;
    });
    if (m.modo === 'corona') { if (this.corona?.b) this.w.removeRigidBody(this.corona.b); this.corona = { en: 0, de: -1, b: null, t: 0, p: m.corona }; }
    for (const [tipo, x, y, z] of m.cosas) this.creaCosa(tipo, V(x, y + 0.5, z));
    const nA = m.modo === 'foso' ? 2 : 4;
    const lug = [...m.armas].sort(() => this.azar() - 0.5).slice(0, nA);
    for (const p of lug) this.creaCosa('arma', V(p.x, p.y + 0.6, p.z), this.armaAlAzar());
    this.fase = 'cuenta'; this.faseT = DURA.cuenta; this.ganador = null;
    this.ev('cuenta', V(), { v: this.ronda });
  }
  pisotea(g) { pisotea(this, g); }
  favorA(g, n) { favorA(this, g, n); }
  armaAlAzar() { return TIPOS_ARMA[Math.floor(this.azar() * TIPOS_ARMA.length)]; }

  creaCosa(tipo, p, arma) {
    const { R, w } = this, D = COSAS[tipo], cd = R.ColliderDesc;
    const b = w.createRigidBody(R.RigidBodyDesc.dynamic().setTranslation(p.x, p.y, p.z).setRotation(qy(this.azar() * 6)).setAngularDamping(0.6).setLinearDamping(0.08).setCcdEnabled(tipo === 'arma' || tipo === 'anfora' || tipo === 'vino'));
    const d = tipo === 'barril' || tipo === 'bomba' ? cd.roundCylinder(0.42, 0.33, 0.04) : tipo === 'cajon' ? cd.cuboid(0.36, 0.36, 0.36) : tipo === 'anfora' ? cd.capsule(0.13, 0.17) : tipo === 'brasero' ? cd.roundCylinder(0.38, 0.24, 0.03) : tipo === 'vino' ? cd.capsule(0.07, 0.09) : cd.cuboid(0.07, 0.05, Math.max(0.16, ARMAS[arma].largo / 2));
    w.createCollider(d.setMass(D.masa).setFriction(0.7).setRestitution(0.15).setCollisionGroups(grupo(B.COSA, B.FIJO | B.COSA | (tipo === 'arma' || tipo === 'vino' ? 0 : TODOS) | (B.FIJO << 10))), b);
    const c = { id: this.idCosa++, tipo, b, radio: D.radio, vida: D.vida, arma, datos: arma ? ARMAS[arma] : null, usos: arma ? ARMAS[arma].usos : 0, enMano: null, cargada: null, mecha: 0, lanzadaT: 0, lanzadaPor: -1, reagrupa: 0, vAntes: V() };
    this.cosas.push(c);
    return c;
  }
  borraCosa(c) {
    c.rota = true;
    if (c.cargada) c.cargada.sueltaCarga(false);
    if (c.enMano) { c.enMano.arma = null; c.enMano = null; }
    if (c.b) { this.w.removeRigidBody(c.b); c.b = null; }
    const i = this.cosas.indexOf(c); if (i >= 0) this.cosas.splice(i, 1);
  }
  golpeaCosa(c, fuerza, de, patada) {
    if (c.tipo === 'arma' || c.tipo === 'vino' || !c.b) return;
    c.vida -= fuerza;
    const p = c.b.translation();
    this.ev('madera', p, { a: de ? de.i : -1, v: fuerza });
    if (patada) { c.lanzadaT = 1.2; c.lanzadaPor = de.i; }
    if (c.tipo === 'bomba') this.prende(c, c.vida <= 0 ? 0.12 : 1.7);
    else if (c.vida <= 0) this.rompe(c, de);
  }
  rompe(c, de) {
    const p = c.b.translation(), v = c.b.linvel(), t = c.tipo;
    this.borraCosa(c);
    this.ev('rompe', p, { a: de ? de.i : -1, v: t === 'anfora' ? 1 : t === 'brasero' ? 2 : 0 });
    if (t === 'anfora') charco(this, 'aceite', p, de); else if (t === 'brasero') { charco(this, 'fuego', p, de); this.ev('prende', p, { a: de ? de.i : -1 }); }
    if ((t === 'barril' || t === 'cajon') && this.azar() < 0.55 && this.cosas.filter((x) => x.tipo === 'arma').length < 7) {
      const n = this.creaCosa('arma', V(p.x, p.y + 0.3, p.z), this.armaAlAzar());
      n.b.setLinvel(V(v.x * 0.2, 5, v.z * 0.2), true); n.b.setAngvel(V(3, 6, 2), true);
    }
  }
  prende(c, t) { if (c.tipo !== 'bomba') return; if (!c.mecha) { c.mecha = t; this.ev('mecha', c.b.translation()); } else c.mecha = Math.min(c.mecha, t); }
  explota(c) {
    const p = c.b.translation(), de = c.lanzadaPor >= 0 ? this.g[c.lanzadaPor] : null;
    this.borraCosa(c);
    this.ev('bum', p, { a: de ? de.i : -1 });
    charco(this, 'fuego', p, de, 0.85);
    const RAD = 4.4;
    for (const g of this.g) {
      if (g.eliminado) continue;
      const q = g.pos(1), d = dist(p, q);
      if (d > RAD) continue;
      const k = 1 - (d / RAD) ** 1.5, h = norm(V(q.x - p.x, 0, q.z - p.z));
      if (g.cargadoPor) g.cargadoPor.sueltaCarga(false);
      g.recibe({ daño: 62 * k, dv: V(h.x * 12 * k, 4 + 5 * k, h.z * 12 * k), piso: 1.1, de, tipo: 'quemado', parte: 1 });
    }
    for (const o of [...this.cosas]) {
      if (!o.b || o.enMano) continue;
      const q = o.b.translation(), d = dist(p, q);
      if (d > RAD) continue;
      const k = 1 - d / RAD, h = norm(sub(q, p));
      o.b.setLinvel(V(h.x * 10 * k, 5 * k + 2, h.z * 10 * k), true);
      if (o.tipo === 'bomba') this.prende(o, 0.25); else if (o.tipo !== 'arma' && o.tipo !== 'vino') { o.vida -= 3 * k; if (o.vida <= 0) this.rompe(o, de); }
    }
  }

  // ---- armas
  usar(g) {
    if (this.fase !== 'juego') return;
    if (bebe(this, g)) return;
    if (g.arma) { this.sueltaArma(g, true); return; }
    const c = this.armaCerca(g);
    if (!c) return;
    c.enMano = g; g.arma = c; c.b.setEnabled(false); c.lanzadaT = 0;
    this.ev('toma', g.pos(1), { a: g.i });
  }
  armaCerca(g) {
    if (g.arma || g.carga || !g.activo) return null;
    let m = null, md = 1.75; const p = g.pos(0);
    for (const c of this.cosas) if (c.tipo === 'arma' && !c.enMano && c.b && c.lanzadaT <= 0) { const q = c.b.translation(), d = distH(p, q); if (d < md && Math.abs(q.y - p.y) < 1.5) { md = d; m = c; } }
    return m;
  }
  sueltaArma(g, lanza) {
    const c = g.arma; if (!c) return;
    g.arma = null; c.enMano = null;
    const y = fwdOf(g.in.yaw), p = add(g.pecho, add(mul(y, 0.55), V(0, 0.25, 0)));
    c.b.setEnabled(true);
    c.b.setTranslation(lanza ? p : add(g.puño(1), V(0, 0.1, 0)), true);
    c.b.setRotation(qy(g.in.yaw), true);
    if (lanza) {
      const m = g.mira();
      const o = g.objetivo(11, 0.93);
      let d = V(m.x, m.y + 0.1, m.z);
      if (o) { const q = o.pos(1), D = Math.max(0.5, distH(q, p)); d = norm(V(q.x - p.x, q.y - p.y + D * D * 0.03, q.z - p.z)); }
      c.b.setLinvel(mul(d, 17), true); c.b.setAngvel(qrot(qy(g.in.yaw), V(13, 0, 0)), true);
      c.lanzadaT = 1.1; c.lanzadaPor = g.i; g.tiroT = 0.25; g.apuntaT = 0.5;
      this.ev('lanza', p, { a: g.i, b: -1 });
    } else { c.b.setLinvel(add(g.vel(), V(0, 2.5, 0)), true); c.b.setAngvel(V(3, 5, 2), true); }
  }
  gastaArma(g, en) {
    const c = g.arma; if (!c) return;
    if (--c.usos <= 0) { this.ev('seRompeArma', en, { a: g.i }); g.arma = null; c.enMano = null; this.borraCosa(c); }
  }

  // ---- corona
  pierdeCorona(g) {
    if (!g.corona) return;
    g.corona = false;
    const c = this.corona, { R, w } = this, p = g.pos(2);
    c.en = 2; c.de = -1; c.t = 0;
    c.b = w.createRigidBody(R.RigidBodyDesc.dynamic().setTranslation(p.x, p.y + 0.35, p.z).setLinvel((this.azar() - 0.5) * 4, 5.5, (this.azar() - 0.5) * 4).setAngvel(V(2, 5, 3)).setAngularDamping(0.5));
    w.createCollider(R.ColliderDesc.cylinder(0.08, 0.16).setMass(2).setRestitution(0.45).setFriction(0.6).setCollisionGroups(grupo(B.SUELTO, B.FIJO | B.COSA)), c.b);
    this.ev('coronaCae', p, { b: g.i });
  }
  pasoCorona(dt) {
    const c = this.corona, m = this.mapa; if (!c) return;
    c.t += dt;
    if (c.en === 1) {
      const g = this.g[c.de];
      if (!g || !g.corona) { c.en = 0; return; }
      c.p = g.pos(2);
      if (g.enLaCima = this.enCima(g)) {
        const antes = Math.floor(g.puntos);
        g.puntos += dt;
        if (Math.floor(g.puntos) > antes) this.ev('punto', c.p, { a: g.i, v: Math.floor(g.puntos) });
        if (this.puntosDe(g) >= this.cfg.meta) this.termina(g);
      }
      return;
    }
    if (c.en === 2) {
      c.p = c.b.translation();
      if (c.t > 9 || c.p.y < -3 || !Number.isFinite(c.p.y)) { this.w.removeRigidBody(c.b); c.b = null; c.en = 0; c.t = 0; c.p = m.corona; this.ev('coronaVuelve', m.corona); }
    } else c.p = m.corona;
    if (c.t < 0.7) return;
    let mejor = null, md = c.en === 0 ? 1.25 : 1.05;
    for (const g of this.g) {
      if (!g.activo || g.fuerza < 0.6 || g.carga) continue;
      const q = g.pos(1), d = c.en === 0 ? distH(q, c.p) + Math.max(0, Math.abs(q.y - c.p.y) - 0.9) * 3 : Math.min(dist(q, c.p), dist(g.pos(0), c.p), dist(g.pies(), c.p));
      if (d < md) { md = d; mejor = g; }
    }
    if (mejor) {
      if (c.b) { this.w.removeRigidBody(c.b); c.b = null; }
      c.en = 1; c.de = mejor.i; c.t = 0; mejor.corona = true;
      this.ev('corona', mejor.pos(2), { a: mejor.i }); favorA(this, mejor, 10);
    }
  }
  enCima(g) { const n = this.mapa.niveles, p = g.pos(0); return p.y > n.N3 + 0.3 && Math.abs(p.x) < n.R3 + 0.2 && Math.abs(p.z) < n.R3 + 0.2; }
  puntosDe(g) { return g.eq < 0 ? g.puntos : this.g.reduce((s, o) => s + (o.eq === g.eq ? o.puntos : 0), 0); }

  termina(g) { // fin de la partida
    if (this.fase === 'fin') return;
    this.fase = 'fin'; this.faseT = 0; this.ganador = { i: g ? g.i : -1, eq: g ? g.eq : -1 };
    this.ev('victoria', g ? g.pos(1) : V(), { a: g ? g.i : -1 });
  }

  // ---- un paso
  paso() {
    const dt = DT;
    this.t += dt; this.tick++;
    this.faseT -= dt;
    if (this.fase === 'cuenta') {
      const s = Math.ceil(this.faseT - 0.4);
      if (s !== this.seg && s > 0 && s <= 3) this.ev('tic', V(), { v: s });
      this.seg = s;
      if (this.faseT <= 0.4) { this.fase = 'juego'; this.ev('empieza', V()); }
    } else if (this.fase === 'juego') this.jugado += dt;
    else if (this.fase === 'finRonda' && this.faseT <= 0) { this.ronda++; this.reparte(); }

    for (const g of this.g) if (g.bot && !g.eliminado) piensa(this, g, dt);
    this.trampas(dt); pasoSogas(this, dt);
    for (const g of this.g) g.paso(dt);
    for (const c of this.cosas) if (c.b && !c.enMano) c.vAntes = c.b.linvel();
    this.w.step();
    this.choques(dt);
    this.pasoCosas(dt);
    if (this.fase === 'juego') { this.pasoCorona(dt); this.reglas(); }
    this.cuida(dt);
  }

  reglas() {
    if (this.mapa.modo === 'corona') {
      if (this.jugado > this.cfg.tiempo) {
        let m = this.g[0]; for (const g of this.g) if (this.puntosDe(g) > this.puntosDe(m)) m = g;
        const empate = this.g.some((o) => (o.eq < 0 ? o !== m : o.eq !== m.eq) && Math.floor(this.puntosDe(o)) === Math.floor(this.puntosDe(m)));
        if (!empate) this.termina(m); // si hay empate se sigue hasta que alguien pase adelante
      }
      return;
    }
    const vivos = this.g.filter((g) => !g.eliminado);
    const bandos = new Set(vivos.map((g) => (g.eq < 0 ? 'x' + g.i : g.eq)));
    if (bandos.size > 1 || this.g.length < 2) return;
    let gana = vivos[0] || this.ultimoEnCaer;
    if (!gana) return;
    for (const o of this.g) if (o === gana || (gana.eq >= 0 && o.eq === gana.eq)) o.rondas++;
    if (gana.rondas >= this.cfg.meta) { this.termina(gana); return; }
    this.fase = 'finRonda'; this.faseT = DURA.finRonda; this.ganador = { i: gana.i, eq: gana.eq };
    this.ev('ronda', gana.pos(1), { a: gana.i });
  }
  elimina(g) {
    g.sueltaTodo(); g.tiraArma(false); this.pierdeCorona(g);
    const p = g.pos(1), de = g.ultimoDeT > 0 ? g.ultimoDe : -1;
    this.ev('lava', p, { a: de, b: g.i });
    if (de >= 0) { this.g[de].stats.ko++; favorA(this, this.g[de], 30); }
    g.eliminado = true; this.ultimoEnCaer = g;
    for (const b of g.b) { b.setLinvel(V(), false); b.setEnabled(false); }
  }

  // ---- red de seguridad: nada puede quedar roto o afuera
  cuida() {
    const m = this.mapa;
    for (const g of this.g) {
      if (g.eliminado) continue;
      const p = g.pos(0), q = g.pos(1);
      for (const b of g.b) { const v = b.linvel(), l = len(v); if (l > 24) b.setLinvel(mul(v, 24 / l), true); }
      const roto = !Number.isFinite(p.x + p.y + p.z + q.x + q.y + q.z) || dist(p, q) > 1.3;
      if (roto) this.rescates = (this.rescates || 0) + 1;
      if (m.modo === 'foso' && p.y < m.muere && !roto) { if (this.fase === 'juego') this.elimina(g); else this.reubica(g); } else if (roto || p.y < m.muere || lenH(p) > m.radio + 3 || p.y > 40) this.reubica(g);
    }
    for (const c of [...this.cosas]) if (c.b && !c.enMano) { const p = c.b.translation(); if (!(p.y > -9) || lenH(p) > m.radio + 4) this.borraCosa(c); }
  }
  reubica(g) {
    g.sueltaTodo(); g.tiraArma(false); this.pierdeCorona(g);
    const s = this.mapa.salidas[Math.floor(this.azar() * 6) % this.mapa.salidas.length];
    const v = g.vida; g.reinicia(V(s.x, s.y + 0.1, s.z), Math.atan2(-s.x, -s.z)); g.vida = Math.max(50, v || 50);
    this.ev('vuelve', g.pos(1), { b: g.i });
  }

  // ---- cuerpos y cosas voladoras
  choques() {
    if (this.fase === 'cuenta') return;
    for (const g of this.g) {
      if (g.eliminado || g.lanzadoT <= 0 || g.cargadoPor) continue;
      const v = g.vel(); if (len(v) < 5) continue;
      for (const o of this.g) {
        if (o === g || o.eliminado || o.i === g.lanzadoPor || o.cargadoPor || !o.activo) continue;
        if (dist(o.pos(1), g.pos(1)) < 0.72 || dist(o.pos(0), g.pos(1)) < 0.62) { // bowling
          const d = norm(V(v.x, 0, v.z));
          o.recibe({ daño: 14, dv: V(d.x * 5.5, 2.6, d.z * 5.5), piso: 1, de: this.g[g.lanzadoPor] || g, tipo: 'golpazo', parte: 1 });
          g.lanzadoT = 0.3;
        }
      }
    }
  }
  pasoCosas(dt) {
    const m = this.mapa;
    for (const c of [...this.cosas]) {
      if (!c.b || c.rota) continue;
      if (c.mecha > 0) { c.mecha -= dt; if (c.mecha <= 0) { this.explota(c); continue; } }
      if (c.enMano) continue;
      if (c.tipo === 'brasero' && !c.cargada && c.lanzadaT <= 0 && qrot(c.b.rotation(), V(0, 1, 0)).y < 0.6) { this.rompe(c, this.g[c.lanzadaPor] || null); continue; } // se volcó
      if (c.reagrupa > 0 && (c.reagrupa -= dt) <= 0) c.b.collider(0).setCollisionGroups(grupo(B.COSA, B.FIJO | B.COSA | (c.tipo === 'arma' || c.tipo === 'vino' ? 0 : TODOS) | (B.FIJO << 10)));
      if (c.lanzadaT <= 0 || c.cargada) continue;
      c.lanzadaT -= dt;
      const v = c.b.linvel(), p = c.b.translation(), D = COSAS[c.tipo], rap = len(c.vAntes);
      // le pegó a alguien
      let dio = false;
      if (rap > 4.5) for (const o of this.g) {
        if (o.eliminado || (o.i === c.lanzadaPor && c.lanzadaT > 0.5) || o.cargadoPor) continue;
        if (Math.min(dist(o.pos(1), p), dist(o.pos(0), p), dist(o.pos(2), p)) > c.radio + 0.32) continue;
        const d = norm(V(c.vAntes.x, 0, c.vAntes.z)), de = this.g[c.lanzadaPor] || null;
        const daño = c.tipo === 'arma' ? c.datos.daño * 1.15 : D.daño, emp = c.tipo === 'arma' ? 5.5 : D.empuje;
        o.recibe({ daño, dv: V(d.x * emp, 2.4, d.z * emp), piso: c.tipo === 'arma' ? 0.6 : 0.9, de, tipo: c.tipo === 'arma' ? 'armazo' : 'golpazo', en: p, parte: 1 });
        if (c.tipo === 'brasero') quema(this, o, de);
        dio = true; break;
      }
      const freno = len(sub(v, c.vAntes));
      if (dio || (freno > 6 && rap > 5)) {
        if (c.tipo === 'arma') { c.lanzadaT = 0; if (dio) c.b.setLinvel(V(-v.x * 0.15, 2.5, -v.z * 0.15), true); this.ev('metal', p); if (dio && --c.usos <= 0) { this.ev('seRompeArma', p); this.borraCosa(c); } }
        else if (c.tipo === 'bomba') this.prende(c, 0.05);
        else { c.vida -= c.tipo === 'anfora' || c.tipo === 'brasero' ? 9 : 2; c.lanzadaT = dio ? 0 : Math.min(c.lanzadaT, 0.5); if (dio) c.b.setLinvel(V(-c.vAntes.x * 0.2, 2.5, -c.vAntes.z * 0.2), true); if (c.vida <= 0) this.rompe(c, this.g[c.lanzadaPor]); else this.ev('madera', p, { v: 2 }); }
      }
    }
    if (this.fase !== 'juego') return;
    // reposición: armas y barriles caen del cielo, regalo del César
    const armas = this.cosas.filter((c) => c.tipo === 'arma').length, otras = this.cosas.length - armas;
    this.tArma += dt; this.tCosa += dt;
    if (this.tArma > (m.modo === 'foso' ? 11 : 9)) { this.tArma = 0; if (armas < (m.modo === 'foso' ? 3 : 5)) this.llueve('arma'); }
    if (this.tCosa > (m.modo === 'foso' ? 9 : 11)) { this.tCosa = 0; if (otras < m.cosas.length) this.llueve(this.azar() < 0.45 ? 'bomba' : ['barril', 'anfora', 'anfora', 'brasero', 'vino'][Math.floor(this.azar() * 5)]); }
  }
  llueve(tipo) {
    const m = this.mapa;
    let p;
    if (m.modo === 'foso') {
      const v = this.bald.filter((b) => b.est === 0); if (!v.length) return;
      const z = v[Math.floor(this.azar() * v.length)]; p = V(z.d.c.x || 1.6, 0, z.d.c.z || 1.6);
    } else if (tipo === 'arma') p = m.armas[Math.floor(this.azar() * m.armas.length)];
    else { const c = m.cosas[Math.floor(this.azar() * m.cosas.length)]; p = V(c[1], c[2], c[3]); }
    this.creaCosa(tipo, V(p.x, p.y + 9, p.z), tipo === 'arma' ? this.armaAlAzar() : undefined);
    this.ev('regalo', V(p.x, p.y + 9, p.z));
  }

  // ---- trampas
  trampas(dt) {
    const m = this.mapa, juega = this.fase === 'juego';
    if (m.barra) {
      const b = m.barra, z = this.barra;
      const meta = juega && this.jugado > b.desde ? Math.min(b.max || 9, b.vel + b.acel * (this.jugado - b.desde)) : 0;
      z.v += clamp(meta - z.v, -dt * 0.8, dt * 0.8);
      z.a += z.v * dt;
      this.barraB.setNextKinematicRotation(qy(z.a));
      if (z.v > 0.2) for (const g of this.g) {
        if (g.eliminado || g.cargadoPor || g.barraT > this.t) continue;
        const p = g.pos(0), r = Math.hypot(p.x - b.p.x, p.z - b.p.z);
        if (r < b.r0 * 0.6 || r > b.r1 + 0.15) continue;
        const pies = Math.min(g.pos(8).y, g.pos(10).y) - 0.3, cab = g.pos(2).y + 0.15;
        for (let k = 0; k < b.brazos; k++) { // la baja se salta, la alta se pasa agachado
          const by = b.p.y + (b.altos?.[k] || 0);
          if (g.activo && !g.trepa && !g.sube && (Math.max(pies, p.y - ALTO) > by + 0.02 || cab < by - 0.13)) continue;
          if (!g.activo && Math.abs(p.y - by) > 0.4) continue;
          if ((g.trepa || g.sube) && Math.abs(g.pos(1).y - by) > 0.5) continue;
          const a = z.a + k / b.brazos * Math.PI * 2;
          const dx = Math.sin(a), dz = Math.cos(a), rx = p.x - b.p.x, rz = p.z - b.p.z;
          const al = rx * dx + rz * dz, lat = rx * dz - rz * dx; // lateral: + hacia donde gira
          if (al < b.r0 * 0.5 || Math.abs(lat) > 0.34) continue;
          const vt = clamp(z.v * r, 2, 9), tx = dz, tz = -dx, fx = rx / (r || 1), fz = rz / (r || 1);
          g.barraT = this.t + 0.7;
          g.recibe({ daño: 9, dv: V(tx * (3 + vt * 0.55) + fx * 2.4, 3.4, tz * (3 + vt * 0.55) + fz * 2.4), piso: 0.75, tipo: 'barra', de: g.ultimoDeT > 0 ? this.g[g.ultimoDe] : null, parte: 0 });
          break;
        }
      }
    }
    if (juega) pasoAzotes(this, dt);
    for (const p of this.pinchos) {
      // 0 guardados (3 s) -> 1 avisan (0.8) -> 2 arriba (0.9)
      if (!juega) { p.est = 0; continue; }
      p.t += dt;
      const c = p.t % 5.2, est = c < 3.4 ? 0 : c < 4.3 ? 1 : 2;
      if (est !== p.est) { p.est = est; if (est) this.ev(est === 1 ? 'pinchosAviso' : 'pinchosSalen', p.p); }
      if (est === 2) for (const g of this.g) {
        if (g.eliminado || g.cargadoPor || g.pinchoT > this.t) continue;
        const q = g.pos(0);
        if (Math.abs(q.x - p.p.x) > p.r || Math.abs(q.z - p.p.z) > p.r || q.y - p.p.y > ALTO + 0.25 || q.y < p.p.y) continue;
        g.pinchoT = this.t + 1;
        g.recibe({ daño: 26, dv: V((this.azar() - 0.5) * 5, 8, (this.azar() - 0.5) * 5), piso: 1, tipo: 'pinchos', de: g.ultimoDeT > 0 ? this.g[g.ultimoDe] : null, parte: 0 });
      }
    }
    for (const c of this.catas) {
      if (c.listo > 0) c.listo -= dt;
      if (c.tiro > 0) c.tiro -= dt;
      if (!juega) continue;
      let quien = null;
      for (const g of this.g) if (!g.eliminado && !g.cargadoPor && distH(g.pos(0), c.p) < 0.85 && g.pos(0).y < 1.9) quien = g;
      if (quien && c.listo <= 0) {
        c.carga += dt;
        if (c.carga > 0.55) {
          c.carga = 0; c.listo = 9; c.tiro = 0.5;
          const p = quien.pos(0), T = 1.55;
          quien.sueltaManos(0.3); quien.sueltaCarga(false);
          const v = V((c.a.x - p.x) / T, (c.a.y + 0.5 - p.y + 0.5 * G * T * T) / T, (c.a.z - p.z) / T);
          quien.ponVel(v); quien.saltoT = 0.4; quien.enPiso = false; quien.coyote = 0; quien.lanzadoT = 1.9; quien.lanzadoPor = quien.i;
          quien.golpe = { tipo: 'plancha', t: -0.9, ini: 0.02, pega: 1.4, fin: 1.4, yaw: Math.atan2(v.x, v.z), tocados: new Set() };
          this.ev('catapulta', c.p, { a: quien.i });
        }
      } else c.carga = 0;
    }
    // baldosas
    if (this.bald.length) {
      if (juega) {
        this.tBald -= dt;
        if (this.tBald <= 0) {
          const v = this.bald.filter((b) => b.est === 0), an = Math.max(...v.map((b) => b.d.anillo), 0);
          const cand = v.filter((b) => b.d.anillo === an);
          const n = an === 0 ? 1 : Math.min(cand.length, this.g.length > 3 ? 2 : 2);
          for (let k = 0; k < n && cand.length; k++) { const z = cand.splice(Math.floor(this.azar() * cand.length), 1)[0]; z.est = 1; z.t = an === 0 ? 3 : 1.9; this.ev('tiembla', z.d.c, { v: z.d.id }); }
          this.tBald = v.length <= 1 ? 999 : an === 2 ? 5.5 : an === 1 && cand.length ? 6 : 14;
        }
      }
      for (const z of this.bald) {
        if (z.est === 1) {
          z.t -= dt;
          z.b.setNextKinematicTranslation(V(z.d.c.x + Math.sin(this.t * 61) * 0.02, z.d.c.y + Math.sin(this.t * 47) * 0.015, z.d.c.z + Math.cos(this.t * 53) * 0.02));
          if (z.t <= 0) { z.est = 2; z.v = 0; this.ev('cayoBaldosa', z.d.c, { v: z.d.id }); }
        } else if (z.est === 2) {
          z.v += 14 * dt; z.y -= z.v * dt;
          if (z.y < -12) { z.est = 3; z.y = -30; }
          z.b.setNextKinematicTranslation(V(z.d.c.x, z.d.c.y + z.y, z.d.c.z));
        }
      }
    }
  }
  // altura del piso debajo de un punto, o null si no hay
  sueloEn(x, z, y) { const h = this.w.castRay(new this.R.Ray(V(x, y, z), V(0, -1, 0)), 3, true, undefined, RAYO_MUNDO); return h ? y - (h.timeOfImpact ?? h.toi) : null; }
  destruye() { this.w.free(); }
}
void lerp; void P; void N_PARTES;
